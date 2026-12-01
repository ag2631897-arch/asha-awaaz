import { describe, expect, it } from 'vitest';
import { buildReadbackText, classifyConfirmResponse, mergeWithLlm, parseTranscript } from '../src/core/parser/extract';
import {
  compareWithPreviousBp,
  findMatchingPatients,
  getPatientHistory,
  matchPatientDisambiguationByVoice,
} from '../src/core/patients';
import { formatDueBadge, isCreatedToday, isoToLocalDate } from '../src/core/schedule';
import { computeWer } from '../src/core/wer';
import { buildSeedPatients, buildSeedRecords } from '../src/db/seed';
import {
  decryptSyncBundle,
  encryptSyncBundle,
  recordsToEkavachJson,
  recordsToRchAnmolCsv,
} from '../src/db/exports';

const TODAY = '2026-11-27';

describe('Regional languages (Marathi, Bengali) & dialects', () => {
  it('parses Marathi ANC utterance & Marathi confirmation/read-back', () => {
    const r = parseTranscript(
      'सुनीता ताई सातवा महिना बीपी दीडशे बाय नव्वद आयर्नची गोळी दिली पुढची भेट 15 तारीख',
      TODAY,
    );
    expect(r.fields.patient_name).toBe('सुनीता');
    expect(r.fields.visit_type).toBe('ANC');
    expect(r.fields.pregnancy_month).toBe(7);
    expect(r.fields.bp_systolic).toBe(150);
    expect(r.fields.bp_diastolic).toBe(90);
    expect(r.fields.medicines_given).toEqual(['iron']);
    expect(r.danger_flags).toContain('DR-BP');

    expect(classifyConfirmResponse('होय', r.fields, TODAY)).toEqual({ kind: 'yes' });
    const rb = buildReadbackText(r.fields, 'mr', { dangerFlags: r.danger_flags });
    expect(rb).toContain('बरोबर आहे का?');
  });

  it('parses Bengali HBNC utterance with Bengali digits & read-back', () => {
    const r = parseTranscript('রীতা দিদি নবজাতক শিশু দিন ৭ ওজন ৩.২ কেজি পরের ভিজিট আগামী সপ্তাহে', TODAY);
    expect(r.fields.patient_name).toBe('রীতা');
    expect(r.fields.visit_type).toBe('HBNC');
    expect(r.fields.hbnc_day).toBe(7);
    expect(r.fields.weight_kg).toBe(3.2);
    expect(r.fields.next_visit_date).toBe('2026-12-04');

    expect(classifyConfirmResponse('হ্যাঁ', r.fields, TODAY)).toEqual({ kind: 'yes' });
    const rb = buildReadbackText(r.fields, 'bn');
    expect(rb).toContain('ঠিক আছে?');
  });
  it('parses rural health idioms (paon bhari, pasli chal rahi, safed/khoon goli, sadhe teen kg, swelling) & South/West scripts', () => {
    const slangAnc = parseTranscript(
      'बबीता भौजी पाँव भारी है सातवाँ महिनवा बीपी 150 बटे 95 हाथ पाँव फूल गए खून की गोली और सफ़ेद गोली दी अगली विज़िट 15 तारीख',
      TODAY,
    );
    expect(slangAnc.fields.patient_name).toBe('बबीता');
    expect(slangAnc.fields.visit_type).toBe('ANC');
    expect(slangAnc.fields.pregnancy_month).toBe(7);
    expect(slangAnc.fields.medicines_given).toEqual(['iron', 'calcium']);
    expect(slangAnc.danger_flags).toEqual(expect.arrayContaining(['DR-BP', 'DR-SWELL']));

    const slangNb = parseTranscript(
      'चमेली काकी नवजात बच्चवा दिन 3 वजन साढ़े तीन किलो पसली चल रही है और बदन गरम है अगली विज़िट कल',
      TODAY,
    );
    expect(slangNb.fields.weight_kg).toBe(3.5);
    expect(slangNb.danger_flags).toEqual(expect.arrayContaining(['DR-BREATH', 'DR-FEVER']));

    const telugu = parseTranscript('లక్ష్మి అక్క గర్భిణి 7 నెల బీపీ 145 బై 90 ఐరన్ మాత్ర ఇచ్చాము తదుపరి విజిట్ 15 తేదీ', TODAY);
    expect(telugu.fields.patient_name).toBe('లక్ష్మి');
    expect(telugu.fields.visit_type).toBe('ANC');
    expect(telugu.fields.bp_systolic).toBe(145);
    expect(telugu.danger_flags).toContain('DR-BP');
  });

  it('understands heavy cross-language code-mixing, glued suffixes & phonetic typos without getting confused', () => {
    const mix1 = parseTranscript(
      'Sunita tai, garodar aahe 7th mahinwa, BP deedshe bate 95, calshium aur laal goli dili, pudhchi visit 15 tarikh',
      TODAY,
    );
    expect(mix1.fields.patient_name).toBe('Sunita');
    expect(mix1.fields.visit_type).toBe('ANC');
    expect(mix1.fields.pregnancy_month).toBe(7);
    expect(mix1.fields.bp_systolic).toBe(150);
    expect(mix1.fields.bp_diastolic).toBe(95);
    expect(mix1.fields.medicines_given).toEqual(['calcium', 'iron']);
    expect(mix1.fields.next_visit_date).toBe('2026-12-15');
    expect(mix1.danger_flags).toContain('DR-BP');
    expect(mix1.detected_languages?.length).toBeGreaterThanOrEqual(3);
    expect(mix1.codemix_resolutions?.some((r) => r.raw === 'calshium' && r.resolved === 'calcium')).toBe(true);

    const mix2 = parseTranscript(
      'Rita boudi, nabjaat bachcha day 7, bajan sadhe teen kg, ironchi goli di, porer bhet agamikal',
      TODAY,
    );
    expect(mix2.fields.patient_name).toBe('Rita');
    expect(mix2.fields.visit_type).toBe('HBNC');
    expect(mix2.fields.hbnc_day).toBe(7);
    expect(mix2.fields.weight_kg).toBe(3.5);
    expect(mix2.fields.medicines_given).toEqual(['iron']);
    expect(mix2.fields.next_visit_date).toBe('2026-11-28');
    expect(mix2.codemix_resolutions?.map((r) => r.method)).toEqual(
      expect.arrayContaining(['phonetic', 'suffix']),
    );
  });
});

describe('Longitudinal patient profiles & duplicate-name disambiguation', () => {
  const patients = buildSeedPatients(TODAY);
  const visits = buildSeedRecords(TODAY);

  it('matches cross-script "Sunita" to BOTH Sunitas by name', () => {
    const matches = findMatchingPatients('Sunita', patients);
    expect(matches).toHaveLength(2);
    expect(matches.map((p) => p.rch_id)).toEqual(['RCH-DEMO-101', 'RCH-DEMO-102']);
  });

  it('disambiguates duplicate patient names hands-free by voice (husband, hamlet, RCH, ordinal, new)', () => {
    const matches = findMatchingPatients('Sunita', patients);
    expect(matchPatientDisambiguationByVoice('रमेश वाली', matches)).toMatchObject({ id: 'pat-sunita-1' });
    expect(matchPatientDisambiguationByVoice('पूर्वी टोला', matches)).toMatchObject({ id: 'pat-sunita-1' });
    expect(matchPatientDisambiguationByVoice('पहली', matches)).toMatchObject({ id: 'pat-sunita-1' });
    expect(matchPatientDisambiguationByVoice('Suresh paschimi tola', matches)).toMatchObject({ id: 'pat-sunita-2' });
    expect(matchPatientDisambiguationByVoice('दूसरी', matches)).toMatchObject({ id: 'pat-sunita-2' });
    expect(matchPatientDisambiguationByVoice('102 वाली', matches)).toMatchObject({ id: 'pat-sunita-2' });
    expect(matchPatientDisambiguationByVoice('नया मरीज़', matches)).toBe('__new__');
  });

  it('computes longitudinal BP upward trend for Sunita (Ramesh)', () => {
    const sunita1 = patients.find((p) => p.id === 'pat-sunita-1')!;
    const hist = getPatientHistory(sunita1, visits);
    expect(hist.visits.length).toBeGreaterThanOrEqual(2);
    expect(hist.latestBpTrend?.direction).toBe('rising');
    expect(hist.latestBpTrend?.prevSys).toBe(134);

    const draftCmp = compareWithPreviousBp(sunita1, visits, 158, 98);
    expect(draftCmp?.direction).toBe('rising');
  });
});

describe('WER calculator, State RCH/e-Kavach exports & AES-256-GCM encryption', () => {
  it('computes accurate Word Error Rate (WER)', () => {
    const exact = computeWer('Sunita ben saatvaan mahina', 'Sunita ben saatvaan mahina');
    expect(exact.werPct).toBe(0);
    const partial = computeWer('Sunita ben saatvaan mahina', 'Sunita ben aathvaan mahina');
    expect(partial.werPct).toBe(25);
  });

  it('exports RCH/ANMOL CSV, e-Kavach JSON, and encrypts/decrypts AES-256-GCM sync bundle', async () => {
    const patients = buildSeedPatients(TODAY);
    const visits = buildSeedRecords(TODAY);

    const rchCsv = recordsToRchAnmolCsv(visits, patients);
    expect(rchCsv).toContain('RCH_ID_DEMO');
    expect(rchCsv).toContain('RCH-DEMO-101');
    expect(rchCsv).toContain('DEMO_MOCK_DATA_VERIFY_STATE_RCH_SCHEMA');

    const ekavach = JSON.parse(recordsToEkavachJson(visits, patients));
    expect(ekavach.schema_status).toContain('VERIFY');
    expect(ekavach.visits.length).toBe(visits.length);

    const bundle = await encryptSyncBundle(visits, patients, 'demo-passphrase-2026');
    expect(bundle.alg).toBe('AES-256-GCM');
    expect(bundle.kdf).toBe('PBKDF2-SHA256');
    expect(bundle.ciphertext_b64.length).toBeGreaterThan(100);

    const decrypted = await decryptSyncBundle(bundle, 'demo-passphrase-2026');
    expect(decrypted.visits.length).toBe(visits.length);
    expect(decrypted.patients.length).toBe(patients.length);
  });

  it('extracts MoHFW MCP fields (Hb, IFA count, vaccines, fetal movement, cord, breastfeeding, MUAC) & danger rules', () => {
    const anc = parseTranscript(
      'Seema didi 7th mahina BP 126 by 82 Hb 6.5 30 iron ki goli di TD 1 tika laga bachche ki harkat kam hai agli visit kal',
      TODAY,
    );
    expect(anc.fields.hemoglobin_gdl).toBe(6.5);
    expect(anc.fields.ifa_tablets_count).toBe(30);
    expect(anc.fields.vaccines_given).toEqual(['td_1']);
    expect(anc.fields.fetal_movement).toBe('reduced');
    expect(anc.danger_flags).toEqual(expect.arrayContaining(['DR-HB', 'DR-FMOVE']));
    expect(buildReadbackText(anc.fields, 'hi')).toContain('हीमोग्लोबिन');

    // Out-of-range Hb 45 is rejected cleanly (never-guess guard)
    const badHb = parseTranscript('Pooja ben 6 mahina Hb 45 agli visit kal', TODAY);
    expect(badHb.fields.hemoglobin_gdl).toBeNull();
    expect(badHb.invalid_fields).toContain('hemoglobin_gdl');

    // HBNC LBW + infected cord + jaundice + birth vaccines
    const hbnc = parseTranscript(
      'Rani ben navjaat bachcha din 3 vajan 2.2 kilo naabhi mein mavaad hai aankhen peeli hain BCG aur polio ki boond pilai agli visit kal',
      TODAY,
    );
    expect(hbnc.fields.cord_status).toBe('infected');
    expect(hbnc.fields.vaccines_given).toEqual(expect.arrayContaining(['bcg', 'opv']));
    expect(hbnc.danger_flags).toEqual(expect.arrayContaining(['DR-LBW', 'DR-CORD', 'DR-JAUNDICE']));

    // HBYC MUAC SAM alert + vaccines + RCH export includes new columns
    const hbyc = parseTranscript('Rina ji 9 mahine ka bachcha MUAC 11.1 penta aur khasra ka tika agli visit kal', TODAY);
    expect(hbyc.fields.muac_cm).toBe(11.1);
    expect(hbyc.danger_flags).toContain('DR-MUAC');
    expect(hbyc.fields.vaccines_given).toEqual(expect.arrayContaining(['penta', 'mr']));

    const corr = classifyConfirmResponse('नहीं, Hb 9.5 था', anc.fields, TODAY);
    expect(corr).toMatchObject({ kind: 'correction', patch: { hemoglobin_gdl: 9.5 } });
  });

  it('merges extended MoHFW fields from LLM, exports Special_Pregnancy, and guards duplicate unlinked history + local dates', () => {
    // 1. mergeWithLlm merges newer MoHFW clinical fields & recomputes danger flags
    const base = parseTranscript('Meena ben 7th mahina BP 120 by 80 agli visit kal', TODAY);
    const merged = mergeWithLlm(
      base,
      {
        hemoglobin_gdl: 6.4,
        ifa_tablets_count: 30,
        vaccines_given: ['td_1'],
        fetal_movement: 'reduced',
        special_pregnancy: 'premature',
      },
      'Meena ben 7th mahina BP 120 by 80 agli visit kal',
    );
    expect(merged.fields.hemoglobin_gdl).toBe(6.4);
    expect(merged.fields.ifa_tablets_count).toBe(30);
    expect(merged.fields.vaccines_given).toEqual(['td_1']);
    expect(merged.fields.special_pregnancy).toBe('premature');
    expect(merged.danger_flags).toEqual(expect.arrayContaining(['DR-HB', 'DR-FMOVE', 'DR-PRETERM']));

    // 2. RCH CSV & e-Kavach JSON include Special_Pregnancy
    const patients = buildSeedPatients(TODAY);
    const visits = buildSeedRecords(TODAY);
    visits[0].special_pregnancy = 'post_term';
    expect(recordsToRchAnmolCsv(visits, patients)).toContain('Special_Pregnancy');
    expect(recordsToRchAnmolCsv(visits, patients)).toContain('post_term');
    expect(JSON.parse(recordsToEkavachJson(visits, patients)).visits[0].encounter.special_pregnancy).toBe('post_term');

    // 3. Duplicate-name unlinked visit does NOT leak into both Sunitas
    const sunita2 = patients.find((p) => p.id === 'pat-sunita-2')!;
    const unlinkedSunita = { ...visits[0], id: 'unlinked-sunita', patient_id: null };
    const hist2 = getPatientHistory(sunita2, [...visits, unlinkedSunita], patients);
    expect(hist2.visits.some((v) => v.id === 'unlinked-sunita')).toBe(false);

    // 4. Local calendar date check matches local time & Marathi/Bengali overdue labels work
    const localMidday = new Date(2026, 10, 27, 0, 30, 0); // 00:30 local time
    expect(isoToLocalDate(localMidday.toISOString())).toBe('2026-11-27');
    expect(isCreatedToday({ ...visits[0], created_at: localMidday.toISOString() }, '2026-11-27')).toBe(true);
    const overdueRec = { ...visits[0], next_visit_date: '2026-11-25' };
    expect(formatDueBadge(overdueRec, TODAY, 'mr')).toBe('2 दिवस उशीर');
    expect(formatDueBadge(overdueRec, TODAY, 'bn')).toBe('2 দিন দেরি');
  });
});
