// Script-aware text normalisation.
// Chrome's hi-IN recogniser returns mostly Devanagari (even for English words like बीपी, आयरन)
// and often digits, so everything here must handle Devanagari, Roman and mixed text.

import keywords from '../../data/keywords.json';
import numbers from '../../data/numbers.json';
import regional from '../../data/regional-packs.json';
import { buildFuzzyIndex, resolveCodeMixWord } from './codemix';

export interface Token {
  /** Original surface form (as spoken/transcribed, punctuation removed). */
  raw: string;
  /** Canonical form after synonym / code-mix mapping (e.g. "बीपी" → "bp", "nabjaat" → "hbnc_kw"). */
  t: string;
  /** Numeric value when the token is a (collapsed) number phrase. */
  num?: number;
  /** Ordinal value (e.g. सातवाँ → 7). */
  ord?: number;
  /** Populated when code-mix suffix/phonetic/fuzzy recovery rescued this token. */
  resolvedBy?: 'suffix' | 'phonetic' | 'fuzzy';
}

const SCRIPT_ZERO_CODES = [
  0x0966, // Devanagari ०-९ (Hindi, Marathi, Bhojpuri, Maithili, Rajasthani)
  0x09e6, // Bengali / Assamese ০-৯
  0x0ae6, // Gujarati ૦-૯
  0x0b66, // Odia ୦-୯
  0x0be6, // Tamil ௦-௯
  0x0c66, // Telugu ౦-౯
  0x0ce6, // Kannada ೦-೯
  0x0d66, // Malayalam ൦-൯
];

function foldIndicDigits(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    let mapped = false;
    for (const base of SCRIPT_ZERO_CODES) {
      if (code >= base && code <= base + 9) {
        out += String(code - base);
        mapped = true;
        break;
      }
    }
    if (!mapped) out += s[i];
  }
  return out;
}

/** Fold a string for dictionary lookups: lower-case, NFC, no nukta, chandrabindu → anusvara, ASCII digits (8 Indic scripts). */
export function fold(s: string): string {
  let out = s.normalize('NFC').toLowerCase();
  out = out.replace(/[\u200B-\u200D\uFEFF]/g, '');
  // Decompose precomposed nukta letters (क़ ख़ ग़ ज़ ड़ ढ़ फ़ य़) then drop the nukta sign.
  out = out.normalize('NFD').replace(/\u093C/g, '').normalize('NFC');
  out = out.replace(/\u0901/g, '\u0902'); // ँ → ं
  out = foldIndicDigits(out);
  return out;
}

function stripDots(token: string): string {
  if (/^\d+(\.\d+)?$/.test(token)) return token;
  return token.replace(/\./g, '');
}

// ---- Synonym and phrase tables (built once) ----

const synonymMap = new Map<string, string>();
for (const source of [
  keywords.synonyms as Record<string, string[]>,
  regional.synonyms as Record<string, string[]>,
]) {
  for (const [canon, forms] of Object.entries(source)) {
    for (const f of forms) {
      const k = stripDots(fold(f));
      if (!k.includes(' ') && !synonymMap.has(k)) synonymMap.set(k, canon);
    }
  }
}

const allPhrases: Record<string, string> = {
  ...(keywords.phrases as Record<string, string>),
  ...(regional.phrases as Record<string, string>),
};

const phraseList: Array<[RegExp, string]> = Object.entries(allPhrases)
  .map(([from, to]) => [fold(from), to] as [string, string])
  .sort((a, b) => b[0].length - a[0].length)
  .map(([from, to]) => [new RegExp(`(^|\\s)${escapeRe(from)}(?=\\s|$)`, 'g'), ` ${to} `]);

export function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function canonical(word: string): string {
  const f = stripDots(fold(word));
  return synonymMap.get(f) ?? f;
}

/** Ordinal suffixes that may be glued to digits ("7वां", "7th"). */
const ORD_SUFFIXES = new Set((numbers.ordinal_suffixes as string[]).map((s) => fold(s)));

export function isOrdinalSuffix(s: string): boolean {
  return ORD_SUFFIXES.has(fold(s));
}

/**
 * Clean and canonicalise a transcript into tokens (numbers are NOT collapsed yet; see numbers.ts).
 */
export function tokenize(text: string): Token[] {
  let s = fold(text);
  // Punctuation to spaces (keep '.' for decimals and '/' for BP).
  s = s.replace(/[।॥,;:!?"'“”‘’()[\]{}…|_*#~`<>=+-]/g, ' ');
  // "150/95" → "150 by 95"
  s = s.replace(/(\d)\s*\/\s*(\d)/g, '$1 by $2');
  s = s.replace(/\//g, ' ');
  // "150by95" / "150बाय95"
  s = s.replace(/(\d)\s*(by|बाय|बाई)\s*(\d)/g, '$1 by $3');
  // Stray dots not part of decimals: "visit." → "visit "
  s = s.replace(/(\D)\.(?=\s|$)/g, '$1 ');
  s = s.replace(/\s\.(?=\D)/g, ' ');
  // Multi-word phrases → canonical
  s = ` ${s.replace(/\s+/g, ' ').trim()} `;
  for (const [re, to] of phraseList) s = s.replace(re, `$1${to}`);

  const out: Token[] = [];
  for (const part of s.split(/\s+/).filter(Boolean)) {
    // Pure integer or decimal number — keep intact ("3.1", "38.5", "150")
    if (/^\d+(?:\.\d+)?$/.test(part)) {
      pushWord(out, part);
      continue;
    }
    // Preserve canonical underscore tokens produced by phrase replacement (e.g. "td_1", "td_2", "hep_b")
    if (/^[a-z]+_[a-z0-9_]+$/.test(part)) {
      out.push({ raw: part, t: part });
      continue;
    }
    // Split digits glued to letters: "15तारीख", "7वां" (ordinal kept)
    const m = part.match(/^(\d+(?:\.\d+)?)([^\d.].*)$/);
    if (m) {
      if (isOrdinalSuffix(m[2])) {
        out.push({ raw: part, t: part, ord: Number(m[1]) });
        continue;
      }
      pushWord(out, m[1]);
      pushWord(out, m[2]);
      continue;
    }
    const m2 = part.match(/^([^\d.]+?)(\d+(?:\.\d+)?)$/);
    if (m2 && !/^[a-z]$/.test(m2[1])) {
      pushWord(out, m2[1]);
      pushWord(out, m2[2]);
      continue;
    }
    pushWord(out, part);
  }
  return out;
}

const fuzzyIndex = buildFuzzyIndex(synonymMap);

// Protect numbers, ordinals, months & honorifics from phonetic/fuzzy keyword fallback
const PROTECTED_WORDS = new Set<string>();
for (const forms of Object.values(numbers.units as Record<string, string[]>)) {
  for (const w of forms) PROTECTED_WORDS.add(fold(w));
}
for (const forms of Object.values(numbers.ordinals as Record<string, string[]>)) {
  for (const w of forms) PROTECTED_WORDS.add(fold(w));
}
for (const forms of Object.values(regional.numbers as Record<string, string[]>)) {
  for (const w of forms) PROTECTED_WORDS.add(fold(w));
}
for (const forms of Object.values(regional.ordinals as Record<string, string[]>)) {
  for (const w of forms) PROTECTED_WORDS.add(fold(w));
}
for (const forms of Object.values(keywords.month_names as Record<string, string[]>)) {
  for (const w of forms) PROTECTED_WORDS.add(fold(w));
}
for (const forms of Object.values(regional.month_names as Record<string, string[]>)) {
  for (const w of forms) PROTECTED_WORDS.add(fold(w));
}
for (const w of [...(keywords.honorifics as string[]), ...(regional.honorifics as string[])]) {
  PROTECTED_WORDS.add(fold(w));
}

function pushWord(out: Token[], word: string) {
  const raw = stripDots(word);
  if (!raw) return;
  const f = stripDots(fold(raw));
  const exact = synonymMap.get(f);
  if (exact) {
    out.push({ raw, t: exact });
    return;
  }
  // Never fuzzily rewrite digits, known numbers/ordinals/months/honorifics, or the leading patient name token
  if (out.length > 0 && !PROTECTED_WORDS.has(f)) {
    const recovered = resolveCodeMixWord(f, synonymMap, fuzzyIndex, true);
    if (recovered) {
      out.push({ raw, t: recovered.resolved, resolvedBy: recovered.method });
      return;
    }
  }
  out.push({ raw, t: f });
}

/** Canonical text, used for keyword and danger-term matching. */
export function canonicalText(tokens: Token[]): string {
  return tokens.map((tk) => (tk.num != null ? String(tk.num) : tk.ord != null ? `${tk.ord}th` : tk.t)).join(' ');
}

/** Normalise a free phrase (e.g. a danger term) the same way as transcripts. */
export function normalisePhrase(phrase: string): string {
  return tokenize(phrase)
    .map((t) => t.t)
    .join(' ');
}
