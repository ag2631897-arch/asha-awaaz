// Domain types shared by the parser, rules engine, session and UI.
// Mirrors the logical model in docs/03_SRS.md §5.1 and docs/04_TRD.md §7.1.

export type VisitType = 'ANC' | 'HBNC' | 'HBYC' | 'OTHER';
export type FieldStatus = 'confirmed' | 'missing' | 'uncertain';
export type ParserSource = 'rules' | 'llm' | 'merged' | 'manual';
export type SyncStatus = 'pending' | 'synced';
export type Lang = 'hi' | 'mr' | 'bn' | 'en';

/** Longitudinal village beneficiary profile (managed by ANM roster or ASHA voice quick-add). */
export interface PatientProfile {
  id: string;
  name: string;
  husband_or_guardian: string;
  hamlet: string;
  rch_id: string | null;
  active_program: VisitType;
  worker_id: string;
  status: 'active' | 'closed';
  verification_status: 'verified' | 'pending_anm';
  created_at: string;
}

export const HBNC_DAYS = [1, 3, 7, 14, 21, 28, 42] as const;
export type HbncDay = (typeof HBNC_DAYS)[number];
export const HBYC_MONTHS = [3, 6, 9, 12, 15] as const;

/** Fields the parser can fill. */
export interface VisitFields {
  patient_name: string | null;
  patient_honorific: string | null; // kept only for read-back
  visit_type: VisitType | null;
  hbnc_day: HbncDay | null;
  pregnancy_month: number | null;
  special_pregnancy?: 'premature' | 'post_term' | null;
  child_age_months: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  temperature_c: number | null;
  weight_kg: number | null;
  hemoglobin_gdl?: number | null;
  ifa_tablets_count?: number | null;
  muac_cm?: number | null;
  medicines_given: string[];
  vaccines_given?: string[];
  fetal_movement?: 'normal' | 'reduced' | null;
  breastfeeding_ok?: boolean | null;
  cord_status?: 'clean' | 'infected' | null;
  advice: string | null;
  next_visit_date: string | null; // ISO date (YYYY-MM-DD)
}

/** Logical field names used for status, missing lists and questions. `bp` covers both BP numbers. */
export type FieldKey =
  | 'patient_name'
  | 'visit_type'
  | 'hbnc_day'
  | 'pregnancy_month'
  | 'special_pregnancy'
  | 'child_age_months'
  | 'bp'
  | 'temperature_c'
  | 'weight_kg'
  | 'hemoglobin_gdl'
  | 'ifa_tablets_count'
  | 'muac_cm'
  | 'medicines_given'
  | 'vaccines_given'
  | 'fetal_movement'
  | 'breastfeeding_ok'
  | 'cord_status'
  | 'advice'
  | 'next_visit_date';

export const FIELD_ORDER: FieldKey[] = [
  'patient_name',
  'visit_type',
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

export const NUMERIC_FIELDS: FieldKey[] = [
  'pregnancy_month',
  'hbnc_day',
  'child_age_months',
  'bp',
  'hemoglobin_gdl',
  'ifa_tablets_count',
  'temperature_c',
  'weight_kg',
  'muac_cm',
];

export interface ParseResult {
  fields: VisitFields;
  field_status: Partial<Record<FieldKey, FieldStatus>>;
  /** Required fields that are still empty, plus mentioned-but-invalid fields (e.g. "BP 900"). */
  missing_fields: FieldKey[];
  /** Fields that were spoken but failed range checks. */
  invalid_fields: FieldKey[];
  danger_flags: string[];
  /** Danger keywords matched, for display. */
  danger_terms: string[];
  parser_source: ParserSource;
  /** Languages/dialects detected inside this single utterance (e.g. ["Marathi", "Rural Dialect", "English"]). */
  detected_languages?: string[];
  /** Phonetic/suffix/fuzzy repairs applied to understand mixed or accented words. */
  codemix_resolutions?: Array<{ raw: string; resolved: string; method: 'suffix' | 'phonetic' | 'fuzzy' }>;
  /** Notes for the debug panel (e.g. "agle hafte assumed +7 days"). */
  notes: string[];
}

export interface VisitRecord extends VisitFields {
  id: string;
  patient_id?: string | null;
  created_at: string;
  updated_at: string;
  worker_id: string;
  danger_flags: string[];
  missing_fields: FieldKey[];
  field_status: Partial<Record<FieldKey, FieldStatus>>;
  transcript: string;
  confidence: number | null;
  parser_source: ParserSource;
  sync_status: SyncStatus;
  language: Lang;
  seeded?: boolean;
}

export function emptyFields(): VisitFields {
  return {
    patient_name: null,
    patient_honorific: null,
    visit_type: null,
    hbnc_day: null,
    pregnancy_month: null,
    special_pregnancy: null,
    child_age_months: null,
    bp_systolic: null,
    bp_diastolic: null,
    temperature_c: null,
    weight_kg: null,
    hemoglobin_gdl: null,
    ifa_tablets_count: null,
    muac_cm: null,
    medicines_given: [],
    vaccines_given: [],
    fetal_movement: null,
    breastfeeding_ok: null,
    cord_status: null,
    advice: null,
    next_visit_date: null,
  };
}

/** True when a logical field has a value. */
export function hasValue(fields: VisitFields, key: FieldKey): boolean {
  switch (key) {
    case 'bp':
      return fields.bp_systolic != null && fields.bp_diastolic != null;
    case 'medicines_given':
      return fields.medicines_given.length > 0;
    case 'vaccines_given':
      return (fields.vaccines_given?.length ?? 0) > 0;
    default:
      return (fields as unknown as Record<string, unknown>)[key] != null;
  }
}
