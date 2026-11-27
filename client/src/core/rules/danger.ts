// Configurable danger-prompt rules (data/danger-rules.json).
// [VERIFY] thresholds against current MoHFW guidance. These are prompts to contact the ANM — never a diagnosis.

import rulesData from '../../data/danger-rules.json';
import regional from '../../data/regional-packs.json';
import { escapeRe, normalisePhrase } from '../parser/normalise';
import type { VisitFields } from '../types';

interface BpRule {
  id: string;
  type: 'bp';
  visit_types: string[];
  systolic_gte: number;
  diastolic_gte: number;
}
interface TempRule {
  id: string;
  type: 'temperature';
  temperature_c_gte: number;
}
interface KeywordRule {
  id: string;
  type: 'keyword';
  terms: string[];
  negation_inside?: boolean;
}
type Rule = BpRule | TempRule | KeywordRule;

interface CompiledKeyword {
  id: string;
  negationInside: boolean;
  patterns: Array<{ term: string; re: RegExp }>;
}

export const RULES = rulesData.rules as Rule[];

const regionalDanger = regional.danger_terms as Record<string, string[]>;

const compiled: CompiledKeyword[] = RULES.filter((r): r is KeywordRule => r.type === 'keyword').map((r) => ({
  id: r.id,
  negationInside: !!r.negation_inside,
  patterns: [...new Set([...r.terms, ...(regionalDanger[r.id] ?? [])].map((t) => normalisePhrase(t)))].map((term) => ({
    term,
    re: new RegExp(`(^|\\s)${escapeRe(term)}(?=\\s|$)`),
  })),
}));

/** "bukhar nahin hai" / "no bleeding" → negated, so not flagged. */
function isNegated(text: string, index: number, term: string): boolean {
  const before = text.slice(0, index).trim().split(' ').slice(-1);
  const after = text
    .slice(index + term.length + 1)
    .trim()
    .split(' ')
    .slice(0, 3);
  return before.includes('nahin') || after.includes('nahin');
}

export interface DangerResult {
  flags: string[];
  terms: string[];
}

/** @param canonical canonical transcript text from normalise.canonicalText() */
export function evaluateDanger(fields: VisitFields, canonical: string): DangerResult {
  const flags: string[] = [];
  const terms: string[] = [];
  for (const rule of RULES) {
    if (rule.type === 'bp') {
      if (!fields.visit_type || !rule.visit_types.includes(fields.visit_type)) continue;
      const s = fields.bp_systolic;
      const d = fields.bp_diastolic;
      if ((s != null && s >= rule.systolic_gte) || (d != null && d >= rule.diastolic_gte)) {
        flags.push(rule.id);
        terms.push(`BP ${s ?? '?'}/${d ?? '?'}`);
      }
    } else if (rule.type === 'temperature') {
      if (fields.temperature_c != null && fields.temperature_c >= rule.temperature_c_gte) {
        flags.push(rule.id);
        terms.push(`${fields.temperature_c} °C`);
      }
    }
  }
  const text = ` ${canonical} `;
  for (const rule of compiled) {
    // A measured normal temperature overrides the bare word "bukhar".
    if (rule.id === 'DR-FEVER' && (flags.includes('DR-TEMP') || (fields.temperature_c != null && fields.temperature_c < 37.5))) continue;
    for (const { term, re } of rule.patterns) {
      const m = re.exec(text);
      if (!m) continue;
      const idx = m.index + m[1].length;
      if (!rule.negationInside && isNegated(text, idx, term)) continue;
      flags.push(rule.id);
      terms.push(term);
      break;
    }
  }
  return { flags, terms };
}
