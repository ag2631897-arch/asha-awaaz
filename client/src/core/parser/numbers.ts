// Number words → digits (and back to whole spoken words for read-back).
// Hindi 0–99 is irregular, so values come from a lookup table (data/numbers.json),
// composed with multipliers (sau, hazaar) and fractions (dedh, dhai, sava, paune).

import numbers from '../../data/numbers.json';
import regional from '../../data/regional-packs.json';
import { fold, isOrdinalSuffix, type Token } from './normalise';

const unitMap = new Map<string, number>();
const englishWords = new Set<string>();
const devanagariForm = new Map<number, string>();
const englishForm = new Map<number, string>();

const isDev = (s: string) => /[\u0900-\u097F]/.test(s);

for (const [value, forms] of Object.entries(numbers.units as Record<string, string[]>)) {
  const v = Number(value);
  for (const form of forms) {
    const f = fold(form);
    if (!unitMap.has(f)) unitMap.set(f, v);
    if (isDev(form) && !devanagariForm.has(v)) devanagariForm.set(v, form);
  }
}
for (const [value, forms] of Object.entries(regional.numbers as Record<string, string[]>)) {
  const v = Number(value);
  for (const form of forms) {
    const f = fold(form);
    if (!f.includes(' ') && !unitMap.has(f)) unitMap.set(f, v);
  }
}
const EN_UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
EN_UNITS.forEach((w, i) => {
  englishWords.add(w);
  englishForm.set(i, w);
  unitMap.set(w, i);
});
for (const [w, v] of Object.entries(numbers.english_teens_tens.tens as Record<string, number>)) {
  englishWords.add(w);
  unitMap.set(w, v);
  if (!englishForm.has(v)) englishForm.set(v, w);
}

const multiplierMap = new Map<string, number>();
for (const [value, forms] of Object.entries(numbers.multipliers as Record<string, string[]>)) {
  for (const form of forms) multiplierMap.set(fold(form), Number(value));
}
/** Multipliers that may stand alone (without a preceding number). "so" may not: it is also a common word. */
const STANDALONE_MULT = new Set(['sau', fold('सौ'), 'hundred']);

interface Fraction {
  kind: 'set' | 'add';
  value: number;
}
const fractionMap = new Map<string, Fraction>();
for (const [key, def] of Object.entries(numbers.fractions as Record<string, unknown>)) {
  if (key.startsWith('_')) continue;
  const d = def as { kind: 'set' | 'add'; value: number; forms: string[] };
  for (const form of d.forms) fractionMap.set(fold(form), { kind: d.kind, value: d.value });
}

const ordinalMap = new Map<string, number>();
const hindiOrdinal = new Map<number, string>();
for (const [value, forms] of Object.entries(numbers.ordinals as Record<string, string[]>)) {
  for (const form of forms) {
    ordinalMap.set(fold(form), Number(value));
    if (isDev(form) && !hindiOrdinal.has(Number(value))) hindiOrdinal.set(Number(value), form);
  }
}
for (const [value, forms] of Object.entries(regional.ordinals as Record<string, string[]>)) {
  for (const form of forms) {
    if (!ordinalMap.has(fold(form))) ordinalMap.set(fold(form), Number(value));
  }
}

const DIGITS = /^\d+(\.\d+)?$/;

/** Value of a single number word (0–99) or null. */
export function wordValue(word: string): number | null {
  const f = fold(word);
  if (DIGITS.test(f)) return Number(f);
  return unitMap.get(f) ?? null;
}

export function ordinalValue(word: string): number | null {
  return ordinalMap.get(fold(word)) ?? null;
}

/**
 * Try to read a number phrase starting at index i.
 * Supports digits, 0–99 words, "ek sau pachas", "dedh sau", "paune do sau", "do hazaar paanch sau",
 * English "forty five" and Indian-English "one forty" (=140).
 */
export function readNumberAt(tokens: Token[], i: number): { value: number; end: number } | null {
  let total = 0;
  let current: number | null = null;
  let currentEnglish = false;
  let frac: Fraction | null = null;
  let consumed = 0;
  let j = i;

  for (; j < tokens.length; j++) {
    const tk = tokens[j];
    if (tk.num != null || tk.ord != null) break;
    const f = fold(tk.raw);

    if (DIGITS.test(f)) {
      if (current != null || (frac !== null && frac.kind === 'set')) break;
      const addOffset = frac !== null && frac.kind === 'add' ? frac.value : 0;
      current = Number(f) + addOffset;
      if (addOffset !== 0) frac = null;
      currentEnglish = false;
      consumed++;
      continue;
    }

    const unit = unitMap.get(f);
    if (unit != null && !(f === 'saath' && j > 0 && tokens[j - 1].t === 'ka')) {
      const english = englishWords.has(f);
      if (current != null) {
        // "forty five"
        if (currentEnglish && english && current >= 20 && current % 10 === 0 && unit > 0 && unit < 10) {
          current += unit;
          consumed++;
          continue;
        }
        // "one forty" → 140, "one fifty" → 150
        if (currentEnglish && english && current >= 1 && current <= 9 && unit >= 10) {
          current = current * 100 + unit;
          consumed++;
          continue;
        }
        break;
      }
      if (frac?.kind === 'set') break;
      current = unit + (frac?.kind === 'add' ? frac.value : 0);
      if (frac?.kind === 'add') frac = null;
      currentEnglish = english;
      consumed++;
      continue;
    }

    const mult = multiplierMap.get(f);
    if (mult != null) {
      if (current == null && frac == null && !STANDALONE_MULT.has(f)) break;
      let base: number;
      if (current == null && frac?.kind === 'set') base = frac.value;
      else if (current == null && frac?.kind === 'add') base = 1 + frac.value;
      else base = current ?? 1;
      total += base * mult;
      current = null;
      frac = null;
      currentEnglish = false;
      consumed++;
      continue;
    }

    const fr = fractionMap.get(f);
    if (fr) {
      if (current != null || frac != null) break;
      frac = fr;
      consumed++;
      continue;
    }
    break;
  }

  if (consumed === 0) return null;
  if (frac?.kind === 'add' && current == null && total === 0) return null; // lone "sava"
  let value = total + (current ?? 0);
  if (frac?.kind === 'set' && current == null) value += frac.value; // "dedh" alone = 1.5
  return { value: Math.round(value * 100) / 100, end: j };
}

/** Spoken decimal words ("teen point do" → 3.2, "अड़तीस दशमलव पांच" → 38.5). */
const DECIMAL_WORDS = new Set(['point', 'dashamlav', 'dashmalav', fold('पॉइंट'), fold('प्वॉइंट'), fold('पॉइन्ट'), fold('दशमलव')]);

/** Collapse number phrases, spoken decimals and ordinals into single tokens with `num` / `ord`. */
export function collapseNumbers(tokens: Token[]): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tk = tokens[i];
    if (tk.ord != null || tk.num != null) {
      out.push(tk);
      i++;
      continue;
    }
    const ord = ordinalValue(tk.raw);
    if (ord != null) {
      out.push({ ...tk, ord });
      i++;
      continue;
    }
    const n = readNumberAt(tokens, i);
    if (n) {
      const raw = tokens
        .slice(i, n.end)
        .map((t) => t.raw)
        .join(' ');
      // "7 वां" / "7 th" → ordinal
      const next = tokens[n.end];
      if (next && Number.isInteger(n.value) && isOrdinalSuffix(next.raw)) {
        out.push({ raw: `${raw} ${next.raw}`, t: raw, ord: n.value });
        i = n.end + 1;
        continue;
      }
      out.push({ raw, t: String(n.value), num: n.value });
      i = n.end;
      continue;
    }
    out.push(tk);
    i++;
  }

  // Merge spoken decimals: [integer, "point"/"दशमलव", 0..9] → float
  const merged: Token[] = [];
  for (let k = 0; k < out.length; k++) {
    const cur = out[k];
    const sep = out[k + 1];
    const frac = out[k + 2];
    if (
      cur.num != null &&
      Number.isInteger(cur.num) &&
      sep &&
      DECIMAL_WORDS.has(fold(sep.raw)) &&
      frac?.num != null &&
      Number.isInteger(frac.num) &&
      frac.num >= 0 &&
      frac.num <= 9
    ) {
      const val = Number(`${cur.num}.${frac.num}`);
      merged.push({ raw: `${cur.raw} ${sep.raw} ${frac.raw}`, t: String(val), num: val });
      k += 2;
      continue;
    }
    merged.push(cur);
  }
  return merged;
}

// ---- Digits → whole spoken words (read-back). Never digit by digit. ----

export function toHindiWords(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (!Number.isInteger(n)) {
    const [int, dec] = String(Math.round(n * 10) / 10).split('.');
    return `${toHindiWords(Number(int))} दशमलव ${dec
      .split('')
      .map((d) => devanagariForm.get(Number(d)))
      .join(' ')}`;
  }
  if (n < 0) return `माइनस ${toHindiWords(-n)}`;
  if (n < 100) return devanagariForm.get(n) ?? String(n);
  const parts: string[] = [];
  let rest = n;
  if (rest >= 100000) return String(n);
  if (rest >= 1000) {
    parts.push(`${toHindiWords(Math.floor(rest / 1000))} हज़ार`);
    rest %= 1000;
  }
  if (rest >= 100) {
    parts.push(`${devanagariForm.get(Math.floor(rest / 100))} सौ`);
    rest %= 100;
  }
  if (rest > 0) parts.push(devanagariForm.get(rest) ?? String(rest));
  return parts.join(' ');
}

export function toEnglishWords(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (!Number.isInteger(n)) {
    const [int, dec] = String(Math.round(n * 10) / 10).split('.');
    return `${toEnglishWords(Number(int))} point ${dec
      .split('')
      .map((d) => englishForm.get(Number(d)))
      .join(' ')}`;
  }
  if (n < 20) return englishForm.get(n) ?? String(n);
  if (n < 100) {
    const tens = Math.floor(n / 10) * 10;
    const unit = n % 10;
    return unit ? `${englishForm.get(tens)} ${englishForm.get(unit)}` : englishForm.get(tens)!;
  }
  if (n < 1000) {
    const rest = n % 100;
    return `${englishForm.get(Math.floor(n / 100))} hundred${rest ? ` ${toEnglishWords(rest)}` : ''}`;
  }
  if (n < 100000) {
    const rest = n % 1000;
    return `${toEnglishWords(Math.floor(n / 1000))} thousand${rest ? ` ${toEnglishWords(rest)}` : ''}`;
  }
  return String(n);
}

export function hindiOrdinalWord(n: number): string {
  return hindiOrdinal.get(n) ?? `${toHindiWords(n)}वाँ`;
}

export function englishOrdinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}
