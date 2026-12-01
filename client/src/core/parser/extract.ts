// Rule-based Hinglish & Devanagari visit-note parser, correction classifier,
// LLM merge logic, and whole-number spoken read-back builder.
// Pure functions only — unit tested without a browser.

import keywords from '../../data/keywords.json';
import regional from '../../data/regional-packs.json';
import {
  FIELD_ORDER,
  HBNC_DAYS,
  emptyFields,
  hasValue,
  type FieldKey,
  type FieldStatus,
  type HbncDay,
  type Lang,
  type ParseResult,
  type VisitFields,
  type VisitType,
} from '../types';
import { canonicalText, fold, tokenize, type Token } from './normalise';
import { detectLanguagesInUtterance, type CodeMixResolution } from './codemix';
import { collapseNumbers, englishOrdinal, hindiOrdinalWord, toEnglishWords, toHindiWords } from './numbers';
import { findDate } from './dates';
import { inRange, toCelsius, validateRanges } from '../rules/ranges';
import { computeMissing } from '../rules/required';
import { evaluateDanger } from '../rules/danger';

const HONORIFIC_SET = new Set([
  ...(keywords.honorifics as string[]).map((h) => fold(h)),
  ...(regional.honorifics as string[]).map((h) => fold(h)),
]);
const NAME_FILLER_SET = new Set((keywords.name_fillers as string[]).map((w) => fold(w)));
const MEDICINE_SET = new Set(keywords.medicines as string[]);
const VACCINE_SET = new Set((keywords.vaccines as string[]) ?? []);
const FAHRENHEIT_SET = new Set((keywords.fahrenheit_hint as string[]).map((w) => fold(w)));

const BOUNDARY_CANON = new Set([
  'bp',
  'by',
  'hb',
  'muac',
  'naabhi',
  'harkat',
  'mahina',
  'din',
  'saal',
  'hafta',
  'baad',
  'tarikh',
  'agli',
  'visit',
  'kal',
  'parso',
  'aaj',
  'anc_kw',
  'hbnc_kw',
  'hbyc_kw',
  'child',
  'other_kw',
  'teeka',
  'goli',
  'di',
  'salah',
  'degree',
  'bukhar',
  'kg',
  'vajan',
  'naam',
  'nahin',
  'galat',
  'haan',
  'sahi',
  'theek',
  'bleeding',
  'khoon',
  'doodh',
  'saans',
  'jhatke',
  'daura',
  'badbu',
  'premature',
  'preterm',
  'postterm',
  'overdue',
  fold('प्रीमेच्योर'),
  fold('प्रीमैच्योर'),
  fold('प्रीटर्म'),
  ...MEDICINE_SET,
  ...VACCINE_SET,
]);

const NON_NAME_WORDS = new Set([
  'main',
  'mein',
  'hum',
  'aap',
  'unhe',
  'unko',
  'usko',
  'kuch',
  'hello',
  'hi',
  'hey',
  'test',
  'testing',
  'ok',
  'hai',
  'tha',
  'ka',
  'ko',
  'ne',
  'aur',
  'se',
  'par',
  'pe',
  'bhi',
  'to',
  'toh',
  'ab',
  'abhi',
  'ek',
  'do',
  'teen',
]);

const PRETTY_HONORIFIC_HI: Record<string, string> = {
  ben: 'बेन',
  behen: 'बहन',
  bahan: 'बहन',
  behan: 'बहन',
  bahen: 'बहन',
  didi: 'दीदी',
  ji: 'जी',
  devi: 'देवी',
  bai: 'बाई',
  bhabhi: 'भाभी',
  aunty: 'आंटी',
  maa: 'माँ',
};

const MEDICINE_HI: Record<string, string> = {
  iron: 'आयरन की गोली',
  calcium: 'कैल्शियम की गोली',
  folic_acid: 'फोलिक एसिड',
  ors: 'ओ आर एस',
  zinc: 'ज़िंक',
  paracetamol: 'पैरासिटामोल',
  albendazole: 'एल्बेंडाजोल',
  vitamin_a: 'विटामिन ए',
};

const MEDICINE_EN: Record<string, string> = {
  iron: 'iron tablets',
  calcium: 'calcium tablets',
  folic_acid: 'folic acid',
  ors: 'ORS',
  zinc: 'zinc',
  paracetamol: 'paracetamol',
  albendazole: 'albendazole',
  vitamin_a: 'vitamin A',
};

const VACCINE_HI: Record<string, string> = {
  td_1: 'टीडी 1 टीका',
  td_2: 'टीडी 2 टीका',
  td_booster: 'टीडी बूस्टर टीका',
  td: 'टीडी टीका',
  bcg: 'बीसीजी',
  opv: 'पोलियो बूँद',
  hep_b: 'हेपेटाइटिस बी',
  penta: 'पेंटावेलेंट',
  rota: 'रोटावायरस',
  mr: 'खसरा एमआर',
};

const VACCINE_EN: Record<string, string> = {
  td_1: 'TD-1',
  td_2: 'TD-2',
  td_booster: 'TD Booster',
  td: 'TD/TT',
  bcg: 'BCG',
  opv: 'OPV (Polio)',
  hep_b: 'Hep-B',
  penta: 'Pentavalent',
  rota: 'Rotavirus',
  mr: 'Measles/MR',
};

const MONTHS_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function isLatin(s: string): boolean {
  return /^[a-zA-Z]+$/.test(s);
}

function titleCase(s: string): string {
  return isLatin(s) ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;
}

function isHonorific(tk: Token): boolean {
  return HONORIFIC_SET.has(fold(tk.raw));
}

function isBoundary(tk: Token): boolean {
  if (tk.num != null || tk.ord != null) return true;
  if (BOUNDARY_CANON.has(tk.t)) return true;
  if (BOUNDARY_CANON.has(fold(tk.raw))) return true;
  return false;
}

function markSpan(used: Set<number>, start: number, end: number) {
  for (let i = start; i < end; i++) used.add(i);
}

/** Extract tokens collapsed with numbers/ordinals. */
export function prepareTokens(transcript: string): Token[] {
  return collapseNumbers(tokenize(transcript));
}

/** Build `field_status` map from fields and any invalid/uncertain overrides. */
export function computeFieldStatus(
  fields: VisitFields,
  missing: FieldKey[],
  uncertain: FieldKey[] = [],
): Partial<Record<FieldKey, FieldStatus>> {
  const status: Partial<Record<FieldKey, FieldStatus>> = {};
  for (const k of FIELD_ORDER) {
    if (uncertain.includes(k)) status[k] = 'uncertain';
    else if (hasValue(fields, k)) status[k] = 'confirmed';
    else if (missing.includes(k)) status[k] = 'missing';
  }
  return status;
}

/**
 * Main rule-based parser (SRS FR-10..FR-15, FR-20..FR-22).
 * Never guesses: uncertain or out-of-range fields remain null and appear in `missing_fields`.
 */
export function parseTranscript(
  transcript: string,
  today: string,
  skipped: FieldKey[] = [],
): ParseResult {
  const tokens = prepareTokens(transcript);
  const fields = emptyFields();
  const used = new Set<number>();
  const notes: string[] = [];

  // 1. Next visit date (extract FIRST so "7 din baad" doesn't collide with HBNC day 7).
  let nextVisitStart = -1;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].t === 'agli' && tokens[i + 1]?.t === 'visit') {
      nextVisitStart = i;
      const m = findDate(tokens, today, i + 2, Math.min(tokens.length, i + 8), true);
      if (m) {
        fields.next_visit_date = m.date;
        markSpan(used, i, m.end);
        if (m.note) notes.push(m.note);
      } else {
        markSpan(used, i, i + 2);
      }
      break;
    }
    if (tokens[i].t === 'agli' && tokens[i + 1]?.t !== 'hafta' && tokens[i + 1]?.t !== 'mahina') {
      const m = findDate(tokens, today, i + 1, Math.min(tokens.length, i + 6), true);
      if (m) {
        fields.next_visit_date = m.date;
        markSpan(used, i, m.end);
        if (m.note) notes.push(m.note);
        break;
      }
    }
  }
  if (!fields.next_visit_date) {
    // Also check "visit <date>" when "agli" was dropped
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].t === 'visit' && !used.has(i)) {
        const m = findDate(tokens, today, i + 1, Math.min(tokens.length, i + 6), true);
        if (m) {
          fields.next_visit_date = m.date;
          markSpan(used, i, m.end);
          if (m.note) notes.push(m.note);
          break;
        }
      }
    }
  }
  if (!fields.next_visit_date) {
    const m = findDate(tokens, today, 0, tokens.length, false);
    if (m) {
      fields.next_visit_date = m.date;
      markSpan(used, m.start, m.end);
      if (m.note) notes.push(m.note);
    }
  }
  void nextVisitStart;

  // 2. Blood Pressure: "BP 150 by 95", "150 by 95", "BP 150 95", or invalid "BP 900"
  let bpInvalidMentioned = false;
  for (let i = 0; i < tokens.length; i++) {
    if (used.has(i)) continue;
    // Pattern: num by num (optionally preceded by bp)
    if (tokens[i].num != null && tokens[i + 1]?.t === 'by' && tokens[i + 2]?.num != null && !used.has(i + 2)) {
      fields.bp_systolic = tokens[i].num!;
      fields.bp_diastolic = tokens[i + 2].num!;
      markSpan(used, i, i + 3);
      if (i > 0 && tokens[i - 1].t === 'bp') used.add(i - 1);
      else if (i > 1 && tokens[i - 2].t === 'bp' && ['ka', 'hai', 'tha'].includes(tokens[i - 1].t)) {
        used.add(i - 2);
        used.add(i - 1);
      }
      break;
    }
  }
  if (fields.bp_systolic == null) {
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].t !== 'bp' || used.has(i)) continue;
      let j = i + 1;
      while (j < tokens.length && ['ka', 'hai', 'tha'].includes(tokens[j].t)) j++;
      if (j < tokens.length && !used.has(j) && tokens[j].num != null) {
        const n1 = tokens[j].num!;
        const after = tokens[j + 1];
        const after2 = tokens[j + 2];
        // "BP 150 95" (STT dropped "by")
        if (
          after &&
          !used.has(j + 1) &&
          after.num != null &&
          !['tarikh', 'mahina', 'din', 'saal', 'kg', 'degree'].includes(after2?.t ?? '')
        ) {
          fields.bp_systolic = n1;
          fields.bp_diastolic = after.num;
          markSpan(used, i, j + 2);
        } else {
          // Single number after BP (e.g. "BP 900") — record so range validation flags it missing
          fields.bp_systolic = n1;
          bpInvalidMentioned = true;
          markSpan(used, i, j + 1);
        }
        break;
      }
    }
  }
  void bpInvalidMentioned;

  // 3. Temperature: "101 degree", "temperature 38.5", "bukhar 102"
  const DEGREE_UNIT_WORDS = new Set(['degree', 'degrees', 'digree', fold('डिग्री')]);
  for (let i = 0; i < tokens.length; i++) {
    if (used.has(i)) continue;
    const tk = tokens[i];
    if (tk.t === 'degree' || tk.t === 'bukhar') {
      const isUnitAfter = DEGREE_UNIT_WORDS.has(fold(tk.raw));
      // Unit word ("101 degree", "38.5 डिग्री"): look immediately BEFORE
      if (isUnitAfter && i > 0 && !used.has(i - 1) && tokens[i - 1].num != null) {
        const rawVal = tokens[i - 1].num!;
        const c = toCelsius(rawVal);
        if (rawVal > 50) notes.push(`temp_f_to_c:${rawVal}->${c}`);
        fields.temperature_c = c;
        markSpan(used, i - 1, i + 1);
        break;
      }
      // Label word ("temperature 38.5", "bukhar 101", "तापमान 39"): look AFTER
      let j = i + 1;
      while (j < tokens.length && ['hai', 'tha', 'ka'].includes(tokens[j].t)) j++;
      if (j < tokens.length && !used.has(j) && tokens[j].num != null) {
        const nextUnit = tokens[j + 1]?.t;
        if (!['tarikh', 'din', 'mahina', 'kg', 'by'].includes(nextUnit ?? '')) {
          const rawVal = tokens[j].num!;
          const c = toCelsius(rawVal);
          if (rawVal > 50) notes.push(`temp_f_to_c:${rawVal}->${c}`);
          fields.temperature_c = c;
          markSpan(used, i, j + 1);
          if (tokens[j + 1] && (DEGREE_UNIT_WORDS.has(fold(tokens[j + 1].raw)) || FAHRENHEIT_SET.has(fold(tokens[j + 1].raw)))) {
            used.add(j + 1);
          }
          break;
        }
      }
    }
  }

  // 4. Weight: "3.1 kilo", "vajan 52", "weight 8 kg"
  for (let i = 0; i < tokens.length; i++) {
    if (used.has(i)) continue;
    if (tokens[i].num != null && tokens[i + 1]?.t === 'kg' && !used.has(i + 1)) {
      fields.weight_kg = tokens[i].num!;
      markSpan(used, i, i + 2);
      if (i > 0 && tokens[i - 1].t === 'vajan') used.add(i - 1);
      break;
    }
    if (tokens[i].t === 'vajan') {
      let j = i + 1;
      while (j < tokens.length && ['hai', 'tha', 'ka'].includes(tokens[j].t)) j++;
      if (j < tokens.length && !used.has(j) && tokens[j].num != null) {
        fields.weight_kg = tokens[j].num!;
        markSpan(used, i, j + 1);
        if (tokens[j + 1]?.t === 'kg') used.add(j + 1);
        break;
      }
    }
  }

  // 4b. Hemoglobin (Hb g/dL): "Hb 9.5", "hemoglobin 6.8", "हीमोग्लोबिन 8"
  for (let i = 0; i < tokens.length; i++) {
    if (used.has(i) || tokens[i].t !== 'hb') continue;
    let j = i + 1;
    while (j < tokens.length && ['ka', 'hai', 'tha'].includes(tokens[j].t)) j++;
    if (j < tokens.length && !used.has(j) && tokens[j].num != null) {
      fields.hemoglobin_gdl = tokens[j].num!;
      markSpan(used, i, j + 1);
      const unitAfter = tokens[j + 1]?.raw ? fold(tokens[j + 1].raw) : '';
      if (['g', 'gm', 'gram', 'gdl', 'ग्राम'].includes(unitAfter)) used.add(j + 1);
      break;
    }
  }

  // 4c. MUAC arm tape (cm): "MUAC 11.2", "बाँह की माप 12.5 cm"
  for (let i = 0; i < tokens.length; i++) {
    if (used.has(i) || tokens[i].t !== 'muac') continue;
    let j = i + 1;
    while (j < tokens.length && ['ka', 'hai', 'tha'].includes(tokens[j].t)) j++;
    if (j < tokens.length && !used.has(j) && tokens[j].num != null) {
      fields.muac_cm = tokens[j].num!;
      markSpan(used, i, j + 1);
      const unitAfter = tokens[j + 1]?.raw ? fold(tokens[j + 1].raw) : '';
      if (['cm', 'cms', 'सेंमी', 'सेमी'].includes(unitAfter)) used.add(j + 1);
      break;
    }
  }

  // 5. Visit type + pregnancy_month / hbnc_day / child_age_months + special pregnancy (10th mo post-term / premature)
  const canonEarly = ` ${canonicalText(tokens)} `;
  const hasPretermCue =
    /(?:premature|preterm|pre term|प्रीमेच्योर|प्रीमैच्योर|प्रीटर्म|samay se pehle|samay se pahle|समय से पहले|adhure mahine|अधूरे महीने|paani ki thaili|pani ki thaili|पानी की थैली|paani chhoot|pani chhoot|पानी छूट|water broke|leaking fluid|labor pain|labour pain|लेबर पेन|प्रसव पीड़ा|प्रसव दर्द|कच्चा दर्द|वेळेआधी प्रसूती|সময়ের আগে প্রসব)/.test(
      canonEarly,
    ) && !/(?:premature|preterm|प्रीमेच्योर|समय से पहले|पानी की थैली|water broke)\s+(?:nahin|nahi|नहीं)/.test(canonEarly);
  const hasPostTermCue =
    /(?:post term|postterm|overdue|edd cross|edd passed|tarikh nikal|तारीख निकल|तारीख पार|9 mahine poore|नौ महीने पूरे|महीने पूरे हो गए)/.test(
      canonEarly,
    );

  const hasHbncKw = tokens.some((t, i) => !used.has(i) && t.t === 'hbnc_kw');
  const hasHbycKw = tokens.some((t, i) => !used.has(i) && t.t === 'hbyc_kw');
  // Ignore "bachche" when it's part of fetal movement ("bachche ki harkat")
  const hasChildKw = tokens.some(
    (t, i) =>
      !used.has(i) &&
      t.t === 'child' &&
      !(tokens[i + 1]?.t === 'harkat' || (tokens[i + 1]?.t === 'ka' && tokens[i + 2]?.t === 'harkat')),
  );
  const hasAncKw =
    tokens.some((t, i) => !used.has(i) && (t.t === 'anc_kw' || t.t === 'harkat')) ||
    hasPostTermCue ||
    (hasPretermCue && !hasHbncKw && !hasChildKw && !hasHbycKw);
  const hasTeekaKw = tokens.some((t, i) => !used.has(i) && t.t === 'teeka');
  const hasOtherKw = tokens.some((t, i) => !used.has(i) && t.t === 'other_kw');

  // Scan month / day / year numeric expressions
  let ordMonth: { val: number; start: number; end: number } | null = null;
  let cardMonth: { val: number; start: number; end: number } | null = null;
  let dayExpr: { val: number; start: number; end: number } | null = null;
  let yearExpr: { val: number; start: number; end: number } | null = null;

  for (let i = 0; i < tokens.length; i++) {
    if (used.has(i)) continue;
    const tk = tokens[i];
    const next = tokens[i + 1];

    // Ordinal + mahina ("saatvaan mahina", "7वां महीना")
    if (tk.ord != null && next?.t === 'mahina' && !used.has(i + 1) && !ordMonth) {
      ordMonth = { val: tk.ord, start: i, end: i + 2 };
      continue;
    }
    // Cardinal + mahina ("9 mahine ka bachcha", "7 mahina")
    if (tk.num != null && next?.t === 'mahina' && !used.has(i + 1) && !cardMonth) {
      cardMonth = { val: tk.num, start: i, end: i + 2 };
      continue;
    }
    // "mahina 7"
    if (tk.t === 'mahina' && (next?.num != null || next?.ord != null) && !used.has(i + 1) && !cardMonth && !ordMonth) {
      cardMonth = { val: (next.num ?? next.ord)!, start: i, end: i + 2 };
      continue;
    }
    // "din 7" / "7 din" / "saatvaan din"
    if ((tk.num != null || tk.ord != null) && next?.t === 'din' && !used.has(i + 1) && !dayExpr) {
      dayExpr = { val: (tk.num ?? tk.ord)!, start: i, end: i + 2 };
      continue;
    }
    if (tk.t === 'din' && (next?.num != null || next?.ord != null) && !used.has(i + 1) && !dayExpr) {
      dayExpr = { val: (next.num ?? next.ord)!, start: i, end: i + 2 };
      continue;
    }
    // "1 saal" (child age)
    if (tk.num != null && next?.t === 'saal' && !used.has(i + 1) && !yearExpr) {
      yearExpr = { val: tk.num, start: i, end: i + 2 };
      continue;
    }
  }

  // Decide visit_type cleanly without guessing on ambiguity
  if (hasHbncKw || (hasChildKw && dayExpr && !hasHbycKw && !hasAncKw)) {
    fields.visit_type = 'HBNC';
  } else if (hasHbycKw || (hasChildKw && (cardMonth || yearExpr || hasTeekaKw) && !hasAncKw)) {
    fields.visit_type = 'HBYC';
  } else if (hasAncKw || (ordMonth && !hasChildKw)) {
    fields.visit_type = 'ANC';
  } else if (dayExpr && !hasChildKw && !cardMonth && !ordMonth) {
    fields.visit_type = 'HBNC';
  } else if (cardMonth && !hasChildKw && !hasTeekaKw && cardMonth.val >= 1 && cardMonth.val <= 10) {
    fields.visit_type = 'ANC';
  } else if (
    fields.bp_systolic != null &&
    !hasChildKw &&
    !hasHbncKw &&
    !hasHbycKw &&
    !hasOtherKw &&
    (tokens.some((t, i) => !used.has(i) && (t.t === 'mahina' || t.t === 'iron' || t.t === 'calcium' || t.t === 'folic_acid')))
  ) {
    fields.visit_type = 'ANC';
  } else if (hasOtherKw) {
    fields.visit_type = 'OTHER';
  }

  // Assign the matched numeric slot according to visit_type
  if (fields.visit_type === 'ANC') {
    const m = ordMonth ?? cardMonth;
    if (m) {
      fields.pregnancy_month = m.val;
      markSpan(used, m.start, m.end);
    }
    if (fields.pregnancy_month === 10 || hasPostTermCue) {
      fields.special_pregnancy = 'post_term';
    } else if (hasPretermCue) {
      fields.special_pregnancy = 'premature';
    }
  } else if (fields.visit_type === 'HBNC') {
    if (dayExpr) {
      fields.hbnc_day = dayExpr.val as HbncDay; // range-checked below
      markSpan(used, dayExpr.start, dayExpr.end);
    }
    if (hasPretermCue) {
      fields.special_pregnancy = 'premature';
    }
  } else if (fields.visit_type === 'HBYC') {
    let months = 0;
    let found = false;
    if (yearExpr) {
      months += Math.round(yearExpr.val * 12);
      markSpan(used, yearExpr.start, yearExpr.end);
      found = true;
    }
    if (cardMonth) {
      months += cardMonth.val;
      markSpan(used, cardMonth.start, cardMonth.end);
      found = true;
    }
    if (found) fields.child_age_months = months;
  }

  // 6. Medicines (skip negated ones like "iron ki goli nahin di") + optional IFA tablet count
  const meds: string[] = [];
  let ironTokenIdx = -1;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].t;
    if (!MEDICINE_SET.has(t)) continue;
    const windowAfter = tokens.slice(i + 1, i + 5).map((x) => x.t);
    const prev = tokens[i - 1]?.t;
    if (prev === 'nahin' || windowAfter.includes('nahin')) continue;
    if (!meds.includes(t)) meds.push(t);
    if (t === 'iron' && ironTokenIdx === -1) ironTokenIdx = i;
    used.add(i);
  }
  fields.medicines_given = meds;

  // IFA tablet count: "30 iron ki goli", "iron ki 60 goli", "100 IFA"
  if (ironTokenIdx >= 0) {
    const candidates = [ironTokenIdx - 1, ironTokenIdx + 1, ironTokenIdx + 2];
    for (const idx of candidates) {
      if (idx < 0 || idx >= tokens.length || used.has(idx)) continue;
      const n = tokens[idx].num;
      if (n != null && Number.isInteger(n) && n >= 1 && n <= 180) {
        const nextT = tokens[idx + 1]?.t;
        if (['mahina', 'din', 'tarikh', 'by', 'kg', 'degree'].includes(nextT ?? '')) continue;
        fields.ifa_tablets_count = n;
        used.add(idx);
        break;
      }
    }
  }

  // 6b. Vaccines (TD-1, TD-2, TD Booster, BCG, OPV, Hep-B, Penta, Rota, MR — skip negated)
  const vax: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    let t = tokens[i].t;
    if (!VACCINE_SET.has(t)) continue;
    const windowAfter = tokens.slice(i + 1, i + 5).map((x) => x.t);
    const prev = tokens[i - 1]?.t;
    if (prev === 'nahin' || windowAfter.includes('nahin')) continue;
    if (t === 'td') {
      const nextN = tokens[i + 1]?.num ?? tokens[i + 1]?.ord;
      if (nextN === 1 && !used.has(i + 1)) {
        t = 'td_1';
        used.add(i + 1);
      } else if (nextN === 2 && !used.has(i + 1)) {
        t = 'td_2';
        used.add(i + 1);
      }
    }
    if (!vax.includes(t)) vax.push(t);
    used.add(i);
  }
  fields.vaccines_given = vax;

  // 6c. Structured clinical checks: fetal movement, umbilical cord, breastfeeding
  const canonAll = ` ${canonicalText(tokens)} `;
  if (
    /\b(harkat kam|harkat nahin|kam harkat|kam hil|nahin hil|movement kam|movement nahin|reduced movement|no movement|hil nahin|halchal kam|halchal nahin)\b/.test(
      canonAll,
    )
  ) {
    fields.fetal_movement = 'reduced';
  } else if (
    /\b(harkat theek|harkat sahi|harkat normal|harkat achhi|harkat acchi|hil raha|hil rahi|movement normal|movement theek|movement ok|halchal theek)\b/.test(
      canonAll,
    )
  ) {
    fields.fetal_movement = 'normal';
  }

  if (/\bnaabhi\b/.test(canonAll)) {
    const naabhiIdx = canonAll.indexOf('naabhi');
    const win = canonAll.slice(Math.max(0, naabhiIdx - 20), Math.min(canonAll.length, naabhiIdx + 55));
    if (/\b(laal|lal|mavaad|mawad|pas|pus|sooj|sujan|badbu|gila|infected|khoon|लाल|मवाद|सूजन|पस|गंदा)\b/.test(win)) {
      fields.cord_status = 'infected';
    } else if (/\b(sukhi|sookhi|saaf|saf|theek|sahi|clean|dry|normal|सूखी|साफ|साफ़)\b/.test(win)) {
      fields.cord_status = 'clean';
    }
  }

  if (/(?:doodh|दूध|stanpan|स्तनपान|not feeding|feed nahin|chhati se nahin)\s*nahin|not feeding|feed nahin|chhati se nahin/.test(canonAll)) {
    fields.breastfeeding_ok = false;
  } else if (
    /(?:doodh|दूध|stanpan|स्तनपान|breastfeeding)\s+(?:theek|sahi|achhe|ache|achha|अच्छे|पी\s+रहा|पी\s+रही|pi\s+raha|pee\s+raha|ok|well|normal)/.test(
      canonAll,
    )
  ) {
    fields.breastfeeding_ok = true;
  }

  // 7. Advice (supports both "salah: <text>" and Hindi SOV "<text> ki salah di")
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].t !== 'salah') continue;
    // Try tokens after "salah" until next boundary
    const after: Token[] = [];
    for (let j = i + 1; j < tokens.length; j++) {
      if (used.has(j) || isBoundary(tokens[j])) break;
      after.push(tokens[j]);
    }
    const cleanAfter = trimAdviceTokens(after);
    if (cleanAfter.length >= 2) {
      fields.advice = cleanAfter.map((x) => x.raw).join(' ');
      break;
    }
    // Try tokens before "salah" back to previous boundary/used token
    const before: Token[] = [];
    for (let j = i - 1; j >= 0 && before.length < 7; j--) {
      if (used.has(j)) break;
      const tk = tokens[j];
      if (tk.num != null || tk.ord != null) break;
      if (['bp', 'mahina', 'din', 'anc_kw', 'hbnc_kw', 'hbyc_kw', 'goli', 'di', 'tarikh', 'agli', 'visit', 'kg', 'vajan', 'degree', 'bukhar', 'hai', 'tha', 'nahin'].includes(tk.t)) {
        break;
      }
      if (isHonorific(tk)) break;
      before.unshift(tk);
    }
    const cleanBefore = trimAdviceTokens(before);
    if (cleanBefore.length >= 2) {
      fields.advice = cleanBefore.map((x) => x.raw).join(' ');
    }
    break;
  }

  // 8. Patient name (explicit "naam ..." or tokens before the first keyword)
  const extracted = extractPatientName(tokens, used);
  if (extracted) {
    fields.patient_name = extracted.name;
    fields.patient_honorific = extracted.honorific;
  }

  // 9. Range checks, missing fields, danger rules & code-mix telemetry
  const { fields: validated, invalid } = validateRanges(fields);
  const missing = computeMissing(validated, invalid, skipped);
  const danger = evaluateDanger(validated, canonicalText(tokens));
  const field_status = computeFieldStatus(validated, missing);
  const detected_languages = detectLanguagesInUtterance(
    transcript,
    tokens.map((tk) => fold(tk.raw)),
  );
  const codemix_resolutions: CodeMixResolution[] = tokens
    .filter((tk): tk is Token & { resolvedBy: 'suffix' | 'phonetic' | 'fuzzy' } => Boolean(tk.resolvedBy))
    .map((tk) => ({ raw: tk.raw, resolved: tk.t, method: tk.resolvedBy }));

  return {
    fields: validated,
    field_status,
    missing_fields: missing,
    invalid_fields: invalid,
    danger_flags: danger.flags,
    danger_terms: danger.terms,
    parser_source: 'rules',
    detected_languages,
    codemix_resolutions,
    notes,
  };
}

function trimAdviceTokens(tks: Token[]): Token[] {
  const drop = new Set(['ka', 'ko', 'hai', 'tha', 'di', 'ne', 'ki', 'ke']);
  let start = 0;
  let end = tks.length;
  while (start < end && drop.has(tks[start].t)) start++;
  while (end > start && drop.has(tks[end - 1].t)) end--;
  return tks.slice(start, end);
}

function extractPatientName(
  tokens: Token[],
  used: Set<number>,
): { name: string; honorific: string | null } | null {
  // Check explicit "naam <X>" first
  const naamIdx = tokens.findIndex((t) => t.t === 'naam');
  if (naamIdx >= 0) {
    let start = naamIdx + 1;
    while (start < tokens.length && ['hai', 'ka', 'tha'].includes(tokens[start].t)) start++;
    const slice = collectNameTokens(tokens, start, used);
    const cleaned = splitNameAndHonorific(slice);
    if (cleaned) return cleaned;
  }

  // Otherwise, leading tokens before the first keyword/number/used token
  let start = 0;
  while (start < tokens.length && NAME_FILLER_SET.has(fold(tokens[start].raw))) start++;
  const slice = collectNameTokens(tokens, start, used);
  return splitNameAndHonorific(slice);
}

function collectNameTokens(tokens: Token[], start: number, used: Set<number>): Token[] {
  const out: Token[] = [];
  for (let i = start; i < tokens.length && out.length < 4; i++) {
    if (used.has(i)) break;
    const tk = tokens[i];
    if (NAME_FILLER_SET.has(fold(tk.raw))) continue;
    // Allow honorific (even "bai" whose canonical is "by") if we already have at least one name word
    if (isHonorific(tk)) {
      if (out.length > 0) {
        out.push(tk);
        break; // honorific ends the name phrase ("Sunita ben, ...")
      }
      continue;
    }
    if (isBoundary(tk)) break;
    if (['ka', 'ko', 'ne', 'hai', 'tha', 'aur'].includes(tk.t)) break;
    out.push(tk);
  }
  return out;
}

function splitNameAndHonorific(slice: Token[]): { name: string; honorific: string | null } | null {
  if (slice.length === 0) return null;
  let honorific: string | null = null;
  const nameTokens: Token[] = [];
  for (const tk of slice) {
    if (isHonorific(tk)) {
      honorific = tk.raw;
    } else if (!NON_NAME_WORDS.has(tk.t) && !NON_NAME_WORDS.has(fold(tk.raw)) && tk.raw.length >= 2) {
      nameTokens.push(tk);
    }
  }
  if (nameTokens.length === 0) return null;
  const name = nameTokens.slice(0, 2).map((t) => titleCase(t.raw)).join(' ');
  return { name, honorific };
}

// ---- Single-field answer parsing (for asking_missing & targeted row correction) ----

export function parseFieldAnswer(
  field: FieldKey,
  transcript: string,
  today: string,
  current: VisitFields,
): Partial<VisitFields> | null {
  const tokens = prepareTokens(transcript);
  if (tokens.length === 0) return null;

  switch (field) {
    case 'patient_name': {
      const cleaned = extractPatientName(tokens, new Set());
      if (cleaned) return { patient_name: cleaned.name, patient_honorific: cleaned.honorific };
      // Fallback: accept 1–2 non-numeric words directly when explicitly asked for name
      const words = tokens.filter((t) => t.num == null && t.ord == null && !NAME_FILLER_SET.has(fold(t.raw)) && !['naam', 'hai', 'ka'].includes(t.t));
      const direct = splitNameAndHonorific(words);
      return direct ? { patient_name: direct.name, patient_honorific: direct.honorific } : null;
    }

    case 'visit_type': {
      const vt = extractVisitTypeOnly(tokens);
      return vt ? { visit_type: vt } : null;
    }

    case 'pregnancy_month': {
      const v = firstNumberOrOrd(tokens);
      if (v != null && Number.isInteger(v) && inRange('pregnancy_month', v)) {
        return {
          pregnancy_month: v,
          visit_type: current.visit_type ?? 'ANC',
          ...(v === 10 ? { special_pregnancy: 'post_term' as const } : {}),
        };
      }
      return null;
    }

    case 'special_pregnancy': {
      const p = parseTranscript(transcript, today);
      return p.fields.special_pregnancy ? { special_pregnancy: p.fields.special_pregnancy } : null;
    }

    case 'hbnc_day': {
      const v = firstNumberOrOrd(tokens);
      if (v != null && (HBNC_DAYS as readonly number[]).includes(v)) {
        return { hbnc_day: v as HbncDay, visit_type: current.visit_type ?? 'HBNC' };
      }
      return null;
    }

    case 'child_age_months': {
      const hasYear = tokens.some((t) => t.t === 'saal');
      const nums = tokens.filter((t) => t.num != null).map((t) => t.num!);
      if (nums.length === 0) return null;
      const val = hasYear ? Math.round(nums[0] * 12) + (nums[1] ?? 0) : nums[0];
      if (Number.isInteger(val) && inRange('child_age_months', val)) {
        return { child_age_months: val, visit_type: current.visit_type ?? 'HBYC' };
      }
      return null;
    }

    case 'bp': {
      const nums = tokens.filter((t) => t.num != null).map((t) => t.num!);
      if (nums.length >= 2) {
        if (inRange('bp_systolic', nums[0]) && inRange('bp_diastolic', nums[1]) && nums[0] > nums[1]) {
          return { bp_systolic: nums[0], bp_diastolic: nums[1] };
        }
        return null;
      }
      if (nums.length === 1 && current.bp_diastolic != null) {
        if (inRange('bp_systolic', nums[0]) && nums[0] > current.bp_diastolic) {
          return { bp_systolic: nums[0] };
        }
      }
      return null;
    }

    case 'temperature_c': {
      const v = firstNumberOrOrd(tokens);
      if (v == null) return null;
      const c = toCelsius(v);
      return inRange('temperature_c', c) ? { temperature_c: c } : null;
    }

    case 'weight_kg': {
      const v = firstNumberOrOrd(tokens);
      return v != null && inRange('weight_kg', v) ? { weight_kg: v } : null;
    }

    case 'hemoglobin_gdl': {
      const v = firstNumberOrOrd(tokens);
      return v != null && inRange('hemoglobin_gdl', v) ? { hemoglobin_gdl: v } : null;
    }

    case 'ifa_tablets_count': {
      const v = firstNumberOrOrd(tokens);
      return v != null && Number.isInteger(v) && inRange('ifa_tablets_count', v) ? { ifa_tablets_count: v } : null;
    }

    case 'muac_cm': {
      const v = firstNumberOrOrd(tokens);
      return v != null && inRange('muac_cm', v) ? { muac_cm: v } : null;
    }

    case 'next_visit_date': {
      const m = findDate(tokens, today, 0, tokens.length, true);
      return m ? { next_visit_date: m.date } : null;
    }

    case 'medicines_given': {
      const meds = tokens.map((t) => t.t).filter((t) => MEDICINE_SET.has(t));
      return meds.length > 0 ? { medicines_given: [...new Set(meds)] } : null;
    }

    case 'vaccines_given': {
      const vax = tokens.map((t) => t.t).filter((t) => VACCINE_SET.has(t));
      return vax.length > 0 ? { vaccines_given: [...new Set(vax)] } : null;
    }

    case 'fetal_movement': {
      const p = parseTranscript(transcript, today);
      return p.fields.fetal_movement ? { fetal_movement: p.fields.fetal_movement } : null;
    }

    case 'breastfeeding_ok': {
      const p = parseTranscript(transcript, today);
      return p.fields.breastfeeding_ok != null ? { breastfeeding_ok: p.fields.breastfeeding_ok } : null;
    }

    case 'cord_status': {
      const p = parseTranscript(transcript, today);
      return p.fields.cord_status ? { cord_status: p.fields.cord_status } : null;
    }

    case 'advice': {
      const clean = transcript.trim();
      return clean.length >= 2 ? { advice: clean } : null;
    }
  }
}

function firstNumberOrOrd(tokens: Token[]): number | null {
  for (const tk of tokens) {
    if (tk.num != null) return tk.num;
    if (tk.ord != null) return tk.ord;
  }
  return null;
}

const OTHER_VISIT_FOLLOWUP_HINTS = new Set([
  'other_kw',
  'other',
  'others',
  'another',
  'general',
  'normal',
  'regular',
  'routine',
  'misc',
  'alag',
  'dusra',
  'dusri',
  'doosra',
  'doosri',
  'adar',
  'aadar',
  'odar',
  'adhar',
  'idhar',
  'udhar',
  'athar',
  fold('अदर'),
  fold('आदर'),
  fold('ऑदर'),
  fold('ओदर'),
  fold('औदर'),
  fold('अधर'),
  fold('इधर'),
  fold('उधर'),
  fold('आधार'),
  fold('अथर'),
  fold('अन्य'),
  fold('इतर'),
  fold('অন্য'),
  fold('सामान्य'),
  fold('साधारण'),
  fold('जनरल'),
  fold('नॉर्मल'),
  fold('अलग'),
  fold('दूसरा'),
  fold('दूसरी'),
  fold('दुसरा'),
  fold('दुसरी'),
]);

function extractVisitTypeOnly(tokens: Token[]): VisitType | null {
  const set = new Set(tokens.map((t) => t.t));
  if (set.has('hbnc_kw') || (set.has('child') && set.has('din'))) return 'HBNC';
  if (set.has('hbyc_kw') || set.has('teeka') || (set.has('child') && (set.has('mahina') || set.has('saal')))) return 'HBYC';
  if (set.has('anc_kw') || set.has('mahina')) return 'ANC';
  if (tokens.some((tk) => OTHER_VISIT_FOLLOWUP_HINTS.has(tk.t) || OTHER_VISIT_FOLLOWUP_HINTS.has(fold(tk.raw)))) {
    return 'OTHER';
  }
  if (set.has('child')) return 'HBYC';
  return null;
}

// ---- Confirmation & single/multi-field correction classifier (SRS FR-32, FR-33, TC-04) ----

export type ConfirmResponse =
  | { kind: 'yes' }
  | { kind: 'no' }
  | { kind: 'correction'; field: FieldKey; fields: FieldKey[]; patch: Partial<VisitFields> }
  | { kind: 'unknown' };

export function classifyConfirmResponse(
  transcript: string,
  draft: VisitFields,
  today: string,
  focusedField: FieldKey | null = null,
): ConfirmResponse {
  const tokens = prepareTokens(transcript);
  if (tokens.length === 0) return { kind: 'unknown' };

  const hasYes = tokens.some((t) => ['haan', 'sahi', 'theek'].includes(t.t));
  const hasNo = tokens.some((t) => ['nahin', 'galat'].includes(t.t));

  // Pure "haan" / "sahi hai" / "theek hai" (no "nahin" and no numbers)
  const hasNumber = tokens.some((t) => t.num != null || t.ord != null);
  if (hasYes && !hasNo && !hasNumber && tokens.length <= 4) {
    return { kind: 'yes' };
  }

  // Strip leading/filler negation words to inspect any correction payload
  const payload = tokens.filter((t) => !['nahin', 'galat', 'tha', 'hai', 'ka', 'nahi'].includes(t.t));

  // Pure "nahin" / "galat" with nothing else → discard & redo
  if (hasNo && payload.length === 0) {
    return { kind: 'no' };
  }

  const payloadText = payload.map((x) => x.raw).join(' ');
  const hasToken = (t: string) => payload.some((x) => x.t === t);

  // Multi-field keyword-driven extraction (e.g. "nahin, BP 140 by 85 aur 20 tarikh", "naam Kavita aur 8 mahina")
  const combinedPatch: Partial<VisitFields> = {};
  const matched: FieldKey[] = [];
  const addField = (key: FieldKey, patch: Partial<VisitFields>) => {
    Object.assign(combinedPatch, patch);
    if (!matched.includes(key)) matched.push(key);
  };

  const parsed = parseTranscript(payloadText, today);

  // 1. BP (full pair from parser, OR single-number systolic update "BP 140 tha" when diastolic exists)
  if (parsed.fields.bp_systolic != null && parsed.fields.bp_diastolic != null) {
    addField('bp', { bp_systolic: parsed.fields.bp_systolic, bp_diastolic: parsed.fields.bp_diastolic });
  } else if (hasToken('bp') && draft.bp_diastolic != null) {
    const bpIdx = payload.findIndex((x) => x.t === 'bp');
    const nextNum = payload[bpIdx + 1]?.num;
    if (nextNum != null && inRange('bp_systolic', nextNum) && nextNum > draft.bp_diastolic) {
      addField('bp', { bp_systolic: nextNum });
    }
  }

  // 2. Patient name (only when explicitly signalled with "naam")
  if (hasToken('naam') && parsed.fields.patient_name) {
    addField('patient_name', {
      patient_name: parsed.fields.patient_name,
      patient_honorific: parsed.fields.patient_honorific,
    });
  }

  // 3. Next visit date (full date from parser, or relaxed date if date cue word present)
  if (parsed.fields.next_visit_date) {
    addField('next_visit_date', { next_visit_date: parsed.fields.next_visit_date });
  } else if (hasToken('agli') || hasToken('visit') || hasToken('tarikh') || hasToken('kal') || hasToken('parso') || hasToken('hafta')) {
    const patch = parseFieldAnswer('next_visit_date', payloadText, today, draft);
    if (patch) addField('next_visit_date', patch);
  }

  // 4. Month / HBNC day / Child age / Special pregnancy
  if (parsed.fields.pregnancy_month != null && draft.visit_type !== 'HBYC') {
    addField('pregnancy_month', {
      pregnancy_month: parsed.fields.pregnancy_month,
      ...(parsed.fields.pregnancy_month === 10 ? { special_pregnancy: 'post_term' as const } : {}),
    });
  } else if (parsed.fields.child_age_months != null) {
    addField('child_age_months', { child_age_months: parsed.fields.child_age_months });
  } else if (hasToken('mahina') || payload.some((x) => x.ord != null)) {
    const target: FieldKey = draft.visit_type === 'HBYC' ? 'child_age_months' : 'pregnancy_month';
    const patch = parseFieldAnswer(target, payloadText, today, draft);
    if (patch) addField(target, patch);
  }
  if (parsed.fields.special_pregnancy && !matched.includes('pregnancy_month')) {
    addField('special_pregnancy', { special_pregnancy: parsed.fields.special_pregnancy });
  }

  if (parsed.fields.hbnc_day != null) {
    addField('hbnc_day', { hbnc_day: parsed.fields.hbnc_day });
  } else if (hasToken('din') && !matched.includes('next_visit_date')) {
    const patch = parseFieldAnswer('hbnc_day', payloadText, today, draft);
    if (patch) addField('hbnc_day', patch);
  }

  // 5. Temperature, weight, hemoglobin, IFA count, MUAC, medicines, vaccines & clinical checks
  if (parsed.fields.temperature_c != null) {
    addField('temperature_c', { temperature_c: parsed.fields.temperature_c });
  }
  if (parsed.fields.weight_kg != null) {
    addField('weight_kg', { weight_kg: parsed.fields.weight_kg });
  }
  if (parsed.fields.hemoglobin_gdl != null) {
    addField('hemoglobin_gdl', { hemoglobin_gdl: parsed.fields.hemoglobin_gdl });
  }
  if (parsed.fields.ifa_tablets_count != null) {
    addField('ifa_tablets_count', { ifa_tablets_count: parsed.fields.ifa_tablets_count });
  }
  if (parsed.fields.muac_cm != null) {
    addField('muac_cm', { muac_cm: parsed.fields.muac_cm });
  }
  if (parsed.fields.medicines_given.length > 0) {
    addField('medicines_given', { medicines_given: parsed.fields.medicines_given });
  }
  if ((parsed.fields.vaccines_given?.length ?? 0) > 0) {
    addField('vaccines_given', { vaccines_given: parsed.fields.vaccines_given });
  }
  if (parsed.fields.fetal_movement) {
    addField('fetal_movement', { fetal_movement: parsed.fields.fetal_movement });
  }
  if (parsed.fields.cord_status) {
    addField('cord_status', { cord_status: parsed.fields.cord_status });
  }
  if (parsed.fields.breastfeeding_ok != null) {
    addField('breastfeeding_ok', { breastfeeding_ok: parsed.fields.breastfeeding_ok });
  }

  if (matched.length > 0) {
    return { kind: 'correction', field: matched[0], fields: matched, patch: combinedPatch };
  }

  // Focused field (e.g. user tapped a field or just heard a numeric field read back)
  if (focusedField) {
    const patch = parseFieldAnswer(focusedField, payloadText, today, draft);
    if (patch) return { kind: 'correction', field: focusedField, fields: [focusedField], patch };
  }

  // Bare number correction (TC-04: "nahin, 140" → patch pending numeric field, prioritising BP systolic)
  const nums = payload.filter((x) => x.num != null).map((x) => x.num!);
  if (nums.length >= 1) {
    const n = nums[0];
    if (nums.length >= 2 && inRange('bp_systolic', nums[0]) && inRange('bp_diastolic', nums[1]) && nums[0] > nums[1]) {
      return { kind: 'correction', field: 'bp', fields: ['bp'], patch: { bp_systolic: nums[0], bp_diastolic: nums[1] } };
    }
    if (draft.bp_systolic != null && draft.bp_diastolic != null && inRange('bp_systolic', n) && n > draft.bp_diastolic) {
      return { kind: 'correction', field: 'bp', fields: ['bp'], patch: { bp_systolic: n } };
    }
    if (draft.pregnancy_month != null && Number.isInteger(n) && inRange('pregnancy_month', n)) {
      return { kind: 'correction', field: 'pregnancy_month', fields: ['pregnancy_month'], patch: { pregnancy_month: n } };
    }
    if (draft.hbnc_day != null && (HBNC_DAYS as readonly number[]).includes(n)) {
      return { kind: 'correction', field: 'hbnc_day', fields: ['hbnc_day'], patch: { hbnc_day: n as HbncDay } };
    }
    if (draft.child_age_months != null && Number.isInteger(n) && inRange('child_age_months', n)) {
      return { kind: 'correction', field: 'child_age_months', fields: ['child_age_months'], patch: { child_age_months: n } };
    }
    if (draft.weight_kg != null && inRange('weight_kg', n)) {
      return { kind: 'correction', field: 'weight_kg', fields: ['weight_kg'], patch: { weight_kg: n } };
    }
    if (draft.temperature_c != null && inRange('temperature_c', toCelsius(n))) {
      return { kind: 'correction', field: 'temperature_c', fields: ['temperature_c'], patch: { temperature_c: toCelsius(n) } };
    }
  }

  if (hasNo) return { kind: 'no' };
  return { kind: 'unknown' };
}

// ---- Optional LLM merge (SRS FR-16, FR-17) ----

/**
 * Merge rule-based result with validated LLM fields.
 * - Rule-based result is the baseline.
 * - LLM fills empty fields only if range-valid.
 * - Conflicting values are marked `uncertain` (yellow) for user confirmation.
 */
export function mergeWithLlm(
  ruleResult: ParseResult,
  llmRaw: Partial<VisitFields> | null | undefined,
  transcript: string,
  skipped: FieldKey[] = [],
): ParseResult {
  if (!llmRaw) return ruleResult;
  const candidate: VisitFields = {
    ...emptyFields(),
    ...llmRaw,
    medicines_given: Array.isArray(llmRaw.medicines_given) ? llmRaw.medicines_given : [],
    vaccines_given: Array.isArray(llmRaw.vaccines_given) ? llmRaw.vaccines_given : [],
  };
  const { fields: llm } = validateRanges(candidate);

  const merged: VisitFields = {
    ...ruleResult.fields,
    medicines_given: [...ruleResult.fields.medicines_given],
    vaccines_given: [...(ruleResult.fields.vaccines_given ?? [])],
  };
  const uncertain: FieldKey[] = [];
  let usedLlm = false;

  const mergeScalar = <K extends keyof VisitFields>(key: K, fieldKey: FieldKey) => {
    const rVal = merged[key];
    const lVal = llm[key];
    if (lVal == null || lVal === '') return;
    if (rVal == null) {
      (merged as unknown as Record<string, unknown>)[key] = lVal;
      usedLlm = true;
    } else if (String(rVal).toLowerCase() !== String(lVal).toLowerCase()) {
      if (!uncertain.includes(fieldKey)) uncertain.push(fieldKey);
      usedLlm = true;
    }
  };

  mergeScalar('patient_name', 'patient_name');
  mergeScalar('visit_type', 'visit_type');
  mergeScalar('pregnancy_month', 'pregnancy_month');
  mergeScalar('special_pregnancy', 'special_pregnancy');
  mergeScalar('hbnc_day', 'hbnc_day');
  mergeScalar('child_age_months', 'child_age_months');
  mergeScalar('hemoglobin_gdl', 'hemoglobin_gdl');
  mergeScalar('ifa_tablets_count', 'ifa_tablets_count');
  mergeScalar('temperature_c', 'temperature_c');
  mergeScalar('weight_kg', 'weight_kg');
  mergeScalar('muac_cm', 'muac_cm');
  mergeScalar('fetal_movement', 'fetal_movement');
  mergeScalar('breastfeeding_ok', 'breastfeeding_ok');
  mergeScalar('cord_status', 'cord_status');
  mergeScalar('advice', 'advice');
  mergeScalar('next_visit_date', 'next_visit_date');

  // BP pair
  if (llm.bp_systolic != null && llm.bp_diastolic != null) {
    if (merged.bp_systolic == null || merged.bp_diastolic == null) {
      merged.bp_systolic = llm.bp_systolic;
      merged.bp_diastolic = llm.bp_diastolic;
      usedLlm = true;
    } else if (merged.bp_systolic !== llm.bp_systolic || merged.bp_diastolic !== llm.bp_diastolic) {
      uncertain.push('bp');
      usedLlm = true;
    }
  }

  // Medicines & vaccines fill when empty
  if (llm.medicines_given.length > 0 && merged.medicines_given.length === 0) {
    merged.medicines_given = llm.medicines_given;
    usedLlm = true;
  }
  if ((llm.vaccines_given?.length ?? 0) > 0 && (merged.vaccines_given?.length ?? 0) === 0) {
    merged.vaccines_given = llm.vaccines_given;
    usedLlm = true;
  }

  if (!usedLlm) return ruleResult;

  const missing = computeMissing(merged, ruleResult.invalid_fields, skipped);
  const danger = evaluateDanger(merged, canonicalText(prepareTokens(transcript)));
  const field_status = computeFieldStatus(merged, missing, uncertain);

  return {
    fields: merged,
    field_status,
    missing_fields: missing,
    invalid_fields: ruleResult.invalid_fields,
    danger_flags: danger.flags,
    danger_terms: danger.terms,
    parser_source: 'merged',
    notes: [...ruleResult.notes, ...(uncertain.length ? [`llm_conflict:${uncertain.join(',')}`] : ['llm_merged'])],
  };
}

// ---- Spoken read-back script (SRS FR-31, UI/UX §9) — whole numbers only ----

const MONTHS_MR = ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'];
const MONTHS_BN = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];

function formatDateSpoken(iso: string, lang: Lang): string {
  const [, mStr, dStr] = iso.split('-');
  const day = Number(dStr);
  const month = Number(mStr);
  if (lang === 'hi') return `${toHindiWords(day)} ${MONTHS_HI[month - 1] ?? ''} तारीख`.replace(/\s+/g, ' ');
  if (lang === 'mr') return `${day} ${MONTHS_MR[month - 1] ?? ''} तारीख`.replace(/\s+/g, ' ');
  if (lang === 'bn') return `${day} ${MONTHS_BN[month - 1] ?? ''} তারিখ`.replace(/\s+/g, ' ');
  return `${toEnglishWords(day)} ${MONTHS_EN[month - 1] ?? ''}`.trim();
}

function formatHonorific(hon: string | null, lang: Lang): string {
  if (!hon) return '';
  if (lang === 'hi') return PRETTY_HONORIFIC_HI[fold(hon)] ?? hon;
  return hon;
}

export function buildFieldReadback(fields: VisitFields, field: FieldKey, lang: Lang): string {
  if (lang === 'mr') {
    switch (field) {
      case 'patient_name':
        return fields.patient_name ? (fields.patient_honorific ? `${fields.patient_name} ${fields.patient_honorific}` : fields.patient_name) : '';
      case 'visit_type':
        return fields.visit_type === 'ANC' ? 'गरोदर तपासणी' : fields.visit_type === 'HBNC' ? 'नवजात तपासणी' : fields.visit_type === 'HBYC' ? 'बाळ तपासणी' : fields.visit_type ? 'इतर भेट' : '';
      case 'pregnancy_month':
        return fields.pregnancy_month != null
          ? fields.pregnancy_month === 10
            ? '10वा महिना (तारीख ओलांडली)'
            : `${fields.pregnancy_month}वा महिना`
          : '';
      case 'special_pregnancy':
        return fields.special_pregnancy === 'premature'
          ? 'वेळेआधी प्रसूती (प्रीमेच्योर)'
          : fields.special_pregnancy === 'post_term'
            ? 'तारीख ओलांडली (पोस्ट-टर्म)'
            : '';
      case 'hbnc_day':
        return fields.hbnc_day != null ? `दिवस ${fields.hbnc_day}` : '';
      case 'child_age_months':
        return fields.child_age_months != null ? `${fields.child_age_months} महिन्यांचे बाळ` : '';
      case 'bp':
        return fields.bp_systolic != null && fields.bp_diastolic != null ? `बीपी ${fields.bp_systolic} बाय ${fields.bp_diastolic}` : '';
      case 'temperature_c':
        return fields.temperature_c != null ? `तापमान ${fields.temperature_c} अंश` : '';
      case 'weight_kg':
        return fields.weight_kg != null ? `वजन ${fields.weight_kg} किलो` : '';
      case 'hemoglobin_gdl':
        return fields.hemoglobin_gdl != null ? `हिमोग्लोबिन ${fields.hemoglobin_gdl}` : '';
      case 'ifa_tablets_count':
        return fields.ifa_tablets_count != null ? `${fields.ifa_tablets_count} आयर्न गोळ्या` : '';
      case 'muac_cm':
        return fields.muac_cm != null ? `बाहू माप ${fields.muac_cm} सेमी` : '';
      case 'medicines_given':
        return fields.medicines_given.length > 0 ? `${fields.medicines_given.map((m) => MEDICINE_HI[m] ?? m).join(' आणि ')} दिली` : '';
      case 'vaccines_given':
        return (fields.vaccines_given?.length ?? 0) > 0 ? `लस: ${(fields.vaccines_given ?? []).map((v) => VACCINE_HI[v] ?? v).join(', ')}` : '';
      case 'fetal_movement':
        return fields.fetal_movement === 'reduced' ? 'बाळाची हालचाल कमी' : fields.fetal_movement === 'normal' ? 'बाळाची हालचाल ठीक' : '';
      case 'breastfeeding_ok':
        return fields.breastfeeding_ok === false ? 'बाळ दूध पीत नाही' : fields.breastfeeding_ok === true ? 'स्तनपान ठीक' : '';
      case 'cord_status':
        return fields.cord_status === 'infected' ? 'नाळेला संसर्ग' : fields.cord_status === 'clean' ? 'नाळ कोरडी व स्वच्छ' : '';
      case 'advice':
        return fields.advice ? `सल्ला: ${fields.advice}` : '';
      case 'next_visit_date':
        return fields.next_visit_date ? `पुढची भेट ${formatDateSpoken(fields.next_visit_date, 'mr')}` : '';
    }
  }
  if (lang === 'bn') {
    switch (field) {
      case 'patient_name':
        return fields.patient_name ? (fields.patient_honorific ? `${fields.patient_name} ${fields.patient_honorific}` : fields.patient_name) : '';
      case 'visit_type':
        return fields.visit_type === 'ANC' ? 'গর্ভবতী পরীক্ষা' : fields.visit_type === 'HBNC' ? 'নবজাতক পরীক্ষা' : fields.visit_type === 'HBYC' ? 'শিশু পরীক্ষা' : fields.visit_type ? 'অন্য ভিজিট' : '';
      case 'pregnancy_month':
        return fields.pregnancy_month != null
          ? fields.pregnancy_month === 10
            ? '১০ম মাস (নির্ধারিত তারিখ পার)'
            : `${fields.pregnancy_month} মাস`
          : '';
      case 'special_pregnancy':
        return fields.special_pregnancy === 'premature'
          ? 'সময়ের আগে প্রসব (প্রিম্যাচিউর)'
          : fields.special_pregnancy === 'post_term'
            ? 'নির্ধারিত তারিখ পার (পোস্ট-টার্ম)'
            : '';
      case 'hbnc_day':
        return fields.hbnc_day != null ? `দিন ${fields.hbnc_day}` : '';
      case 'child_age_months':
        return fields.child_age_months != null ? `${fields.child_age_months} মাসের শিশু` : '';
      case 'bp':
        return fields.bp_systolic != null && fields.bp_diastolic != null ? `বিপি ${fields.bp_systolic} বাই ${fields.bp_diastolic}` : '';
      case 'temperature_c':
        return fields.temperature_c != null ? `তাপমাত্রা ${fields.temperature_c} ডিগ্রি` : '';
      case 'weight_kg':
        return fields.weight_kg != null ? `ওজন ${fields.weight_kg} কেজি` : '';
      case 'hemoglobin_gdl':
        return fields.hemoglobin_gdl != null ? `হিমোগ্লোবিন ${fields.hemoglobin_gdl}` : '';
      case 'ifa_tablets_count':
        return fields.ifa_tablets_count != null ? `${fields.ifa_tablets_count}টি আয়রন বড়ি` : '';
      case 'muac_cm':
        return fields.muac_cm != null ? `MUAC ${fields.muac_cm} সেমি` : '';
      case 'medicines_given':
        return fields.medicines_given.length > 0 ? `${fields.medicines_given.map((m) => MEDICINE_EN[m] ?? m).join(' ও ')} দেওয়া হয়েছে` : '';
      case 'vaccines_given':
        return (fields.vaccines_given?.length ?? 0) > 0 ? `টিকা: ${(fields.vaccines_given ?? []).map((v) => VACCINE_EN[v] ?? v).join(', ')}` : '';
      case 'fetal_movement':
        return fields.fetal_movement === 'reduced' ? 'বাচ্চার নড়াচড়া কম' : fields.fetal_movement === 'normal' ? 'বাচ্চার নড়াচড়া ঠিক আছে' : '';
      case 'breastfeeding_ok':
        return fields.breastfeeding_ok === false ? 'শিশু দুধ খাচ্ছে না' : fields.breastfeeding_ok === true ? 'স্তন্যপান ঠিক আছে' : '';
      case 'cord_status':
        return fields.cord_status === 'infected' ? 'নাভিতে সংক্রমণ' : fields.cord_status === 'clean' ? 'নাভি শুকনো ও পরিষ্কার' : '';
      case 'advice':
        return fields.advice ? `পরামর্শ: ${fields.advice}` : '';
      case 'next_visit_date':
        return fields.next_visit_date ? `পরের ভিজিট ${formatDateSpoken(fields.next_visit_date, 'bn')}` : '';
    }
  }
  if (lang === 'hi') {
    switch (field) {
      case 'patient_name': {
        if (!fields.patient_name) return '';
        const h = formatHonorific(fields.patient_honorific, 'hi');
        return h ? `${fields.patient_name} ${h}` : fields.patient_name;
      }
      case 'visit_type':
        return fields.visit_type === 'ANC'
          ? 'गर्भवती जाँच'
          : fields.visit_type === 'HBNC'
            ? 'नवजात जाँच'
            : fields.visit_type === 'HBYC'
              ? 'छोटे बच्चे की जाँच'
              : fields.visit_type === 'OTHER'
                ? 'अन्य विज़िट'
                : '';
      case 'pregnancy_month':
        return fields.pregnancy_month != null
          ? fields.pregnancy_month === 10
            ? 'दसवाँ महीना, तय तारीख़ पार'
            : `${hindiOrdinalWord(fields.pregnancy_month)} महीना`
          : '';
      case 'special_pregnancy':
        return fields.special_pregnancy === 'premature'
          ? 'समय से पहले प्रसव या प्रीमेच्योर'
          : fields.special_pregnancy === 'post_term'
            ? 'तय तारीख़ पार, पोस्ट-टर्म'
            : '';
      case 'hbnc_day':
        return fields.hbnc_day != null ? `दिन ${toHindiWords(fields.hbnc_day)}` : '';
      case 'child_age_months':
        return fields.child_age_months != null ? `${toHindiWords(fields.child_age_months)} महीने का बच्चा` : '';
      case 'bp':
        return fields.bp_systolic != null && fields.bp_diastolic != null
          ? `बीपी ${toHindiWords(fields.bp_systolic)} बाई ${toHindiWords(fields.bp_diastolic)}`
          : '';
      case 'temperature_c':
        return fields.temperature_c != null ? `तापमान ${toHindiWords(fields.temperature_c)} डिग्री` : '';
      case 'weight_kg':
        return fields.weight_kg != null ? `वज़न ${toHindiWords(fields.weight_kg)} किलो` : '';
      case 'hemoglobin_gdl':
        return fields.hemoglobin_gdl != null ? `हीमोग्लोबिन ${toHindiWords(fields.hemoglobin_gdl)}` : '';
      case 'ifa_tablets_count':
        return fields.ifa_tablets_count != null ? `${toHindiWords(fields.ifa_tablets_count)} आयरन गोली` : '';
      case 'muac_cm':
        return fields.muac_cm != null ? `बाँह की माप ${toHindiWords(fields.muac_cm)} सेंटीमीटर` : '';
      case 'medicines_given':
        return fields.medicines_given.length > 0
          ? `${fields.medicines_given.map((m) => MEDICINE_HI[m] ?? m).join(' और ')} दी`
          : '';
      case 'vaccines_given':
        return (fields.vaccines_given?.length ?? 0) > 0
          ? `टीका ${(fields.vaccines_given ?? []).map((v) => VACCINE_HI[v] ?? v).join(' और ')}`
          : '';
      case 'fetal_movement':
        return fields.fetal_movement === 'reduced' ? 'बच्चे की हरकत कम' : fields.fetal_movement === 'normal' ? 'बच्चे की हरकत ठीक' : '';
      case 'breastfeeding_ok':
        return fields.breastfeeding_ok === false ? 'बच्चा दूध नहीं पी रहा' : fields.breastfeeding_ok === true ? 'स्तनपान ठीक है' : '';
      case 'cord_status':
        return fields.cord_status === 'infected' ? 'नाभि में संक्रमण' : fields.cord_status === 'clean' ? 'नाभि सूखी व साफ़' : '';
      case 'advice':
        return fields.advice ? `सलाह: ${fields.advice}` : '';
      case 'next_visit_date':
        return fields.next_visit_date ? `अगली विज़िट ${formatDateSpoken(fields.next_visit_date, 'hi')}` : '';
    }
  } else {
    switch (field) {
      case 'patient_name': {
        if (!fields.patient_name) return '';
        return fields.patient_honorific ? `${fields.patient_name} ${fields.patient_honorific}` : fields.patient_name;
      }
      case 'visit_type':
        return fields.visit_type ? `${fields.visit_type} visit` : '';
      case 'pregnancy_month':
        return fields.pregnancy_month != null
          ? fields.pregnancy_month === 10
            ? '10th month, post-term'
            : `${englishOrdinal(fields.pregnancy_month)} month`
          : '';
      case 'special_pregnancy':
        return fields.special_pregnancy === 'premature'
          ? 'premature pregnancy alert'
          : fields.special_pregnancy === 'post_term'
            ? 'post-term overdue pregnancy'
            : '';
      case 'hbnc_day':
        return fields.hbnc_day != null ? `day ${toEnglishWords(fields.hbnc_day)}` : '';
      case 'child_age_months':
        return fields.child_age_months != null ? `child ${toEnglishWords(fields.child_age_months)} months` : '';
      case 'bp':
        return fields.bp_systolic != null && fields.bp_diastolic != null
          ? `BP ${toEnglishWords(fields.bp_systolic)} by ${toEnglishWords(fields.bp_diastolic)}`
          : '';
      case 'temperature_c':
        return fields.temperature_c != null ? `temperature ${toEnglishWords(fields.temperature_c)} degrees` : '';
      case 'weight_kg':
        return fields.weight_kg != null ? `weight ${toEnglishWords(fields.weight_kg)} kg` : '';
      case 'hemoglobin_gdl':
        return fields.hemoglobin_gdl != null ? `hemoglobin ${fields.hemoglobin_gdl}` : '';
      case 'ifa_tablets_count':
        return fields.ifa_tablets_count != null ? `${toEnglishWords(fields.ifa_tablets_count)} IFA tablets` : '';
      case 'muac_cm':
        return fields.muac_cm != null ? `MUAC ${fields.muac_cm} cm` : '';
      case 'medicines_given':
        return fields.medicines_given.length > 0
          ? `${fields.medicines_given.map((m) => MEDICINE_EN[m] ?? m).join(' and ')} given`
          : '';
      case 'vaccines_given':
        return (fields.vaccines_given?.length ?? 0) > 0
          ? `vaccines ${(fields.vaccines_given ?? []).map((v) => VACCINE_EN[v] ?? v).join(' and ')}`
          : '';
      case 'fetal_movement':
        return fields.fetal_movement === 'reduced' ? 'reduced fetal movement' : fields.fetal_movement === 'normal' ? 'normal fetal movement' : '';
      case 'breastfeeding_ok':
        return fields.breastfeeding_ok === false ? 'baby not feeding' : fields.breastfeeding_ok === true ? 'breastfeeding well' : '';
      case 'cord_status':
        return fields.cord_status === 'infected' ? 'umbilical cord infected' : fields.cord_status === 'clean' ? 'umbilical cord clean' : '';
      case 'advice':
        return fields.advice ? `advice: ${fields.advice}` : '';
      case 'next_visit_date':
        return fields.next_visit_date ? `next visit ${formatDateSpoken(fields.next_visit_date, 'en')}` : '';
    }
  }
}

export function buildReadbackText(
  fields: VisitFields,
  lang: Lang,
  opts: { onlyField?: FieldKey; onlyFields?: FieldKey[]; dangerFlags?: string[]; includeQuestion?: boolean } = {},
): string {
  const { onlyField, onlyFields, dangerFlags = [], includeQuestion = true } = opts;
  const sep = lang === 'en' ? '. ' : '। ';
  const parts: string[] = [];

  const targetFields = onlyFields && onlyFields.length > 0 ? onlyFields : onlyField ? [onlyField] : null;

  if (targetFields) {
    for (const k of targetFields) {
      const seg = buildFieldReadback(fields, k, lang);
      if (seg) parts.push(seg);
    }
  } else {
    // Always include patient name and every present numeric/key field
    const order: FieldKey[] = [
      'patient_name',
      'pregnancy_month',
      'special_pregnancy',
      'hbnc_day',
      'child_age_months',
      'bp',
      'hemoglobin_gdl',
      'temperature_c',
      'weight_kg',
      'muac_cm',
      'fetal_movement',
      'breastfeeding_ok',
      'cord_status',
      'medicines_given',
      'ifa_tablets_count',
      'vaccines_given',
      'advice',
      'next_visit_date',
    ];
    // Include visit_type explicitly if month/day/age isn't already making it obvious
    if (fields.visit_type && fields.pregnancy_month == null && fields.hbnc_day == null && fields.child_age_months == null) {
      order.splice(1, 0, 'visit_type');
    }
    for (const k of order) {
      if (k === 'special_pregnancy' && fields.pregnancy_month === 10 && fields.special_pregnancy === 'post_term') continue;
      const seg = buildFieldReadback(fields, k, lang);
      if (seg) parts.push(seg);
    }
  }

  if (dangerFlags.length > 0) {
    if (lang === 'hi') {
      parts.push(
        dangerFlags.includes('DR-BP')
          ? 'सावधान: बीपी ज़्यादा है। तुरंत एएनएम को बताएँ'
          : 'सावधान: ख़तरे का संकेत है। तुरंत एएनएम को बताएँ',
      );
    } else if (lang === 'mr') {
      parts.push(
        dangerFlags.includes('DR-BP')
          ? 'सावधान: बीपी जास्त आहे। तात्काळ एएनएमला कळवा'
          : 'सावधान: धोक्याचे लक्षण आहे। तात्काळ एएनएमला कळवा',
      );
    } else if (lang === 'bn') {
      parts.push(
        dangerFlags.includes('DR-BP')
          ? 'সতর্কতা: বিপি বেশি। অবিলম্বে এএনএম-কে জানান'
          : 'সতর্কতা: বিপদের লক্ষণ আছে। অবিলম্বে এএনএম-কে জানান',
      );
    } else {
      parts.push(
        dangerFlags.includes('DR-BP')
          ? 'Warning: BP is high. Tell the ANM immediately'
          : 'Warning: possible danger sign. Tell the ANM immediately',
      );
    }
  }

  if (includeQuestion) {
    parts.push(
      lang === 'hi'
        ? 'सही है?'
        : lang === 'mr'
          ? 'बरोबर आहे का?'
          : lang === 'bn'
            ? 'ঠিক আছে?'
            : 'Is this correct?',
    );
  }

  return parts.join(sep);
}
