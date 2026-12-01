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
interface HbRule {
  id: string;
  type: 'hb_low';
  hemoglobin_lt: number;
}
interface LbwRule {
  id: string;
  type: 'lbw';
  visit_types: string[];
  weight_lt: number;
}
interface MuacRule {
  id: string;
  type: 'muac_low';
  muac_lt: number;
}
interface PostTermRule {
  id: string;
  type: 'post_term';
  visit_types: string[];
  month_gte: number;
}
interface KeywordRule {
  id: string;
  type: 'keyword';
  terms: string[];
  negation_inside?: boolean;
}
type Rule = BpRule | TempRule | HbRule | LbwRule | MuacRule | PostTermRule | KeywordRule;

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
    } else if (rule.type === 'hb_low') {
      if (fields.hemoglobin_gdl != null && fields.hemoglobin_gdl < rule.hemoglobin_lt) {
        flags.push(rule.id);
        terms.push(`Hb ${fields.hemoglobin_gdl} g/dL`);
      }
    } else if (rule.type === 'lbw') {
      if (
        fields.visit_type &&
        rule.visit_types.includes(fields.visit_type) &&
        fields.weight_kg != null &&
        fields.weight_kg < rule.weight_lt
      ) {
        flags.push(rule.id);
        terms.push(`${fields.weight_kg} kg (< 2.5 kg)`);
      }
    } else if (rule.type === 'muac_low') {
      if (fields.muac_cm != null && fields.muac_cm < rule.muac_lt) {
        flags.push(rule.id);
        terms.push(`MUAC ${fields.muac_cm} cm`);
      }
    } else if (rule.type === 'post_term') {
      if (
        (fields.visit_type &&
          rule.visit_types.includes(fields.visit_type) &&
          fields.pregnancy_month != null &&
          fields.pregnancy_month >= rule.month_gte) ||
        fields.special_pregnancy === 'post_term'
      ) {
        flags.push(rule.id);
        terms.push(fields.pregnancy_month != null ? `Month ${fields.pregnancy_month} (post-term)` : 'post-term');
      }
    }
  }

  // Structured clinical danger checks (set by voice or 1-tap Confirm quick-checks)
  if (fields.special_pregnancy === 'premature' && !flags.includes('DR-PRETERM')) {
    flags.push('DR-PRETERM');
    terms.push('premature / preterm');
  }
  if (fields.fetal_movement === 'reduced') {
    flags.push('DR-FMOVE');
    terms.push('reduced fetal movement');
  }
  if (fields.cord_status === 'infected') {
    flags.push('DR-CORD');
    terms.push('infected umbilical cord');
  }
  if (fields.breastfeeding_ok === false && !flags.includes('DR-NOFEED')) {
    flags.push('DR-NOFEED');
    terms.push('not feeding');
  }

  const text = ` ${canonical} `;
  for (const rule of compiled) {
    // A measured normal temperature overrides the bare word "bukhar".
    if (rule.id === 'DR-FEVER' && (flags.includes('DR-TEMP') || (fields.temperature_c != null && fields.temperature_c < 37.5))) continue;
    // Explicit breastfeeding_ok = true overrides keyword DR-NOFEED; already-added flags skip duplicates
    if (rule.id === 'DR-NOFEED' && (fields.breastfeeding_ok === true || flags.includes('DR-NOFEED'))) continue;
    if (flags.includes(rule.id)) continue;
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
