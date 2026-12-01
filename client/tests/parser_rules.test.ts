import { describe, expect, it } from 'vitest';
import {
  buildReadbackText,
  classifyConfirmResponse,
  mergeWithLlm,
  parseFieldAnswer,
  parseTranscript,
} from '../src/core/parser/extract';
import { emptyFields } from '../src/core/types';
import { computeDashboard, isOverdue, nextDue } from '../src/core/schedule';
import { buildSeedRecords } from '../src/db/seed';

const TODAY = '2026-11-27';

describe('Parser, validation & danger rules (TC-01..TC-04, TC-11)', () => {
  it('TC-01: parses clean Hinglish ANC visit with high BP danger flag', () => {
    const t0 = performance.now();
    const r = parseTranscript(
      'Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh',
      TODAY,
    );
    const elapsed = performance.now() - t0;

    expect(elapsed).toBeLessThan(100); // NFR-01
    expect(r.fields.patient_name).toBe('Sunita');
    expect(r.fields.patient_honorific).toBe('ben');
    expect(r.fields.visit_type).toBe('ANC');
    expect(r.fields.pregnancy_month).toBe(7);
    expect(r.fields.bp_systolic).toBe(150);
    expect(r.fields.bp_diastolic).toBe(95);
    expect(r.fields.medicines_given).toEqual(['iron']);
    expect(r.fields.next_visit_date).toBe('2026-12-15');
    expect(r.danger_flags).toContain('DR-BP');
    expect(r.missing_fields).toEqual([]);
  });

  it('TC-02: parses Devanagari transcript with Hindi number words (dedh sau)', () => {
    const r = parseTranscript(
      'कविता दीदी, पांचवां महीना, बीपी डेढ़ सौ बाय पचानवे, कैल्शियम की गोली दी, अगली विज़िट 20 तारीख',
      TODAY,
    );
    expect(r.fields.patient_name).toBe('कविता');
    expect(r.fields.visit_type).toBe('ANC');
    expect(r.fields.pregnancy_month).toBe(5);
    expect(r.fields.bp_systolic).toBe(150);
    expect(r.fields.bp_diastolic).toBe(95);
    expect(r.fields.medicines_given).toEqual(['calcium']);
    expect(r.fields.next_visit_date).toBe('2026-12-20');
    expect(r.danger_flags).toContain('DR-BP');
  });

  it('TC-03: flags missing next_visit_date instead of guessing', () => {
    const r = parseTranscript('Asha devi, chautha mahina, BP 118 by 76, iron ki goli di', TODAY);
    expect(r.fields.patient_name).toBe('Asha');
    expect(r.fields.next_visit_date).toBeNull();
    expect(r.missing_fields).toEqual(['next_visit_date']);
    expect(r.field_status.next_visit_date).toBe('missing');
    expect(r.danger_flags).toEqual([]);
  });

  it('TC-04: classifies single-field and multi-field corrections cleanly', () => {
    const r = parseTranscript(
      'Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh',
      TODAY,
    );
    const c1 = classifyConfirmResponse('nahin, 140', r.fields, TODAY);
    expect(c1).toEqual({ kind: 'correction', field: 'bp', fields: ['bp'], patch: { bp_systolic: 140 } });

    const c2 = classifyConfirmResponse('BP 130 tha', r.fields, TODAY);
    expect(c2).toEqual({ kind: 'correction', field: 'bp', fields: ['bp'], patch: { bp_systolic: 130 } });

    const cMulti = classifyConfirmResponse('nahin, BP 140 by 85 aur 20 tarikh', r.fields, TODAY);
    expect(cMulti).toEqual({
      kind: 'correction',
      field: 'bp',
      fields: ['bp', 'next_visit_date'],
      patch: { bp_systolic: 140, bp_diastolic: 85, next_visit_date: '2026-12-20' },
    });

    expect(classifyConfirmResponse('haan', r.fields, TODAY)).toEqual({ kind: 'yes' });
    expect(classifyConfirmResponse('nahin', r.fields, TODAY)).toEqual({ kind: 'no' });
  });

  it('TC-11: treats out-of-range BP "BP 900" as missing and asks again', () => {
    const r = parseTranscript('Pooja ben, aathvaan mahina, BP 900, agli visit 10 tarikh', TODAY);
    expect(r.fields.bp_systolic).toBeNull();
    expect(r.fields.bp_diastolic).toBeNull();
    expect(r.invalid_fields).toContain('bp');
    expect(r.missing_fields).toContain('bp');
  });

  it('parses HBNC and HBYC visits, advice, temperature conversion and respects danger negation', () => {
    const hbnc = parseTranscript(
      'Rita ben, navjaat bachcha din 7, vajan 3.1 kilo, bukhar nahin hai, doodh pilane ki salah di, agli visit 7 din baad',
      TODAY,
    );
    expect(hbnc.fields.patient_name).toBe('Rita');
    expect(hbnc.fields.visit_type).toBe('HBNC');
    expect(hbnc.fields.hbnc_day).toBe(7);
    expect(hbnc.fields.weight_kg).toBe(3.1);
    expect(hbnc.fields.advice).toBe('doodh pilane');
    expect(hbnc.fields.next_visit_date).toBe('2026-12-04');
    expect(hbnc.danger_flags).toEqual([]); // negated bukhar!

    const dangerNewborn = parseTranscript(
      'Suman ben, navjaat bachcha din 3, doodh nahi pi raha aur saans tez hai, 102 degree bukhar, agli visit kal',
      TODAY,
    );
    expect(dangerNewborn.fields.temperature_c).toBe(38.9);
    expect(dangerNewborn.danger_flags).toEqual(expect.arrayContaining(['DR-TEMP', 'DR-NOFEED', 'DR-BREATH']));
  });

  it('merges optional LLM output and marks conflicting fields uncertain (FR-17)', () => {
    const base = parseTranscript('Sunita ben, saatvaan mahina, BP 150 by 95, agli visit 15 tarikh', TODAY);
    const merged = mergeWithLlm(
      base,
      { bp_systolic: 140, bp_diastolic: 90, weight_kg: 55 },
      'Sunita ben, saatvaan mahina, BP 150 by 95, agli visit 15 tarikh',
    );
    expect(merged.parser_source).toBe('merged');
    expect(merged.fields.weight_kg).toBe(55); // filled empty field
    expect(merged.fields.bp_systolic).toBe(150); // rules baseline kept
    expect(merged.field_status.bp).toBe('uncertain'); // conflict marked yellow
  });

  it('reads back whole numbers and keeps honorific in read-back (FR-14, FR-31)', () => {
    const r = parseTranscript(
      'Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh',
      TODAY,
    );
    const spoken = buildReadbackText(r.fields, 'hi', { dangerFlags: r.danger_flags });
    expect(spoken).toContain('Sunita बेन');
    expect(spoken).toContain('सातवां महीना');
    expect(spoken).toContain('एक सौ पचास बाई पचानवे');
    expect(spoken).toContain('सही है?');
  });

  it('recognizes "Other visit" across English, Hindi, Marathi, Bengali & Whisper Devanagari spellings', () => {
    const empty = emptyFields();
    for (const reply of [
      'other visit',
      'other',
      'अदर विज़िट',
      'आदर विजिट',
      'इधर विज़िट',
      'अन्य विज़िट',
      'दूसरी विज़िट',
      'general visit',
      'इतर भेट',
      'অন্য ভিজিট',
    ]) {
      expect(parseFieldAnswer('visit_type', reply, TODAY, empty)).toEqual({ visit_type: 'OTHER' });
    }

    const full = parseTranscript('Ramesh ji, other visit, BP 130 by 80, paracetamol di', TODAY);
    expect(full.fields.patient_name).toBe('Ramesh');
    expect(full.fields.visit_type).toBe('OTHER');
    expect(full.missing_fields).toEqual([]);
  });

  it('handles special pregnancy cases: 10th-month post-term (DR-POSTTERM) & premature/preterm (DR-PRETERM)', () => {
    // 10th month / post-term special case
    const postTermHi = parseTranscript('Meena ben, dasvaan mahina, BP 124 by 80, agli visit kal', TODAY);
    expect(postTermHi.fields.visit_type).toBe('ANC');
    expect(postTermHi.fields.pregnancy_month).toBe(10);
    expect(postTermHi.fields.special_pregnancy).toBe('post_term');
    expect(postTermHi.danger_flags).toContain('DR-POSTTERM');
    expect(postTermHi.missing_fields).toEqual([]);
    expect(buildReadbackText(postTermHi.fields, 'hi', { dangerFlags: postTermHi.danger_flags })).toContain('दसवाँ महीना');

    const postTermEn = parseTranscript('Sita didi, 10th month pregnancy, BP 120 by 80, agli visit kal', TODAY);
    expect(postTermEn.fields.pregnancy_month).toBe(10);
    expect(postTermEn.danger_flags).toContain('DR-POSTTERM');

    // Out-of-range month (> 10, e.g. 15) is still rejected
    const badMonth = parseTranscript('Pooja ben, pregnant 15 mahina, agli visit kal', TODAY);
    expect(badMonth.fields.pregnancy_month).toBeNull();
    expect(badMonth.invalid_fields).toContain('pregnancy_month');

    // Premature / preterm pregnancy
    const pretermAnc = parseTranscript(
      'Sunita ben, premature pregnancy, 7th mahina, paani ki thaili fati, agli visit kal',
      TODAY,
    );
    expect(pretermAnc.fields.visit_type).toBe('ANC');
    expect(pretermAnc.fields.pregnancy_month).toBe(7);
    expect(pretermAnc.fields.special_pregnancy).toBe('premature');
    expect(pretermAnc.danger_flags).toContain('DR-PRETERM');

    // Premature newborn (HBNC) triggers BOTH DR-PRETERM and DR-LBW
    const pretermNb = parseTranscript('Rita ben, premature newborn day 1, vajan 1.9 kilo, agli visit kal', TODAY);
    expect(pretermNb.fields.visit_type).toBe('HBNC');
    expect(pretermNb.fields.hbnc_day).toBe(1);
    expect(pretermNb.danger_flags).toEqual(expect.arrayContaining(['DR-PRETERM', 'DR-LBW']));

    // Negated premature does not false-trigger
    const negated = parseTranscript('Kavita ben, 7th mahina, premature nahin hai, agli visit kal', TODAY);
    expect(negated.danger_flags).not.toContain('DR-PRETERM');
  });
});

describe('HBNC/HBYC Schedule & Supervisor dashboard (FR-51, FR-54)', () => {
  it('computes next scheduled HBNC & HBYC steps', () => {
    expect(nextDue('HBNC', 1)?.next_step).toBe(3);
    expect(nextDue('HBNC', 7, TODAY)).toMatchObject({ next_step: 14, suggested_date: '2026-12-04' });
    expect(nextDue('HBNC', 42)).toBeNull();
    expect(nextDue('HBYC', 9)?.next_step).toBe(12);
    expect(nextDue('HBYC', 15)).toBeNull();
  });

  it('seeds demo records with overdue, danger cases and HBNC/HBYC incentive progress', () => {
    const seeds = buildSeedRecords(TODAY);
    expect(seeds.length).toBeGreaterThanOrEqual(8);
    const dash = computeDashboard(seeds, TODAY);
    expect(dash.totalVisits).toBe(seeds.length);
    expect(dash.overdueVisits.length).toBeGreaterThanOrEqual(3);
    expect(dash.dangerVisits.length).toBeGreaterThanOrEqual(2);
    expect(dash.incentives.length).toBeGreaterThanOrEqual(4);
    expect(dash.incentives.some((i) => i.visit_type === 'HBNC' && i.total === 6)).toBe(true);
    expect(dash.incentives.some((i) => i.visit_type === 'HBYC' && i.total === 5)).toBe(true);
    expect(isOverdue(dash.overdueVisits[0], TODAY)).toBe(true);
  });
});
