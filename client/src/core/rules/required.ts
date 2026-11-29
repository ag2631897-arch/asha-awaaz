// Required fields by visit type (SRS §5.2) and the order of missing-field questions (TRD §6.5).

import { hasValue, type FieldKey, type VisitFields, type VisitType } from '../types';

export const REQUIRED: Record<VisitType, FieldKey[]> = {
  ANC: ['patient_name', 'visit_type', 'pregnancy_month', 'next_visit_date'],
  HBNC: ['patient_name', 'visit_type', 'hbnc_day', 'next_visit_date'],
  HBYC: ['patient_name', 'visit_type', 'child_age_months', 'next_visit_date'],
  OTHER: ['patient_name', 'visit_type'],
};

/** Question priority: patient name → visit type → month/day/age → vitals/clinical → next visit date. */
const QUESTION_ORDER: FieldKey[] = [
  'patient_name',
  'visit_type',
  'pregnancy_month',
  'hbnc_day',
  'child_age_months',
  'bp',
  'hemoglobin_gdl',
  'temperature_c',
  'weight_kg',
  'muac_cm',
  'next_visit_date',
];

export function requiredFor(visitType: VisitType | null): FieldKey[] {
  return visitType ? REQUIRED[visitType] : ['patient_name', 'visit_type'];
}

/**
 * Required fields still empty, plus spoken-but-invalid optional fields, in question order.
 * Fields the worker explicitly skipped are excluded.
 */
export function computeMissing(fields: VisitFields, invalid: FieldKey[] = [], skipped: FieldKey[] = []): FieldKey[] {
  const req = requiredFor(fields.visit_type);
  const missing = new Set<FieldKey>();
  for (const k of req) if (!hasValue(fields, k)) missing.add(k);
  for (const k of invalid) if (!hasValue(fields, k)) missing.add(k);
  return QUESTION_ORDER.filter((k) => missing.has(k) && !skipped.includes(k));
}
