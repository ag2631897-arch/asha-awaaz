// Range checks. Out-of-range values are treated as missing and asked again (SRS FR-20).

import { HBNC_DAYS, type FieldKey, type VisitFields } from '../types';

export const RANGES = {
  bp_systolic: [60, 260],
  bp_diastolic: [30, 160],
  pregnancy_month: [1, 9],
  child_age_months: [0, 60],
  temperature_c: [34, 43],
  weight_kg: [0.5, 150],
} as const;

export function inRange(key: keyof typeof RANGES, v: number | null | undefined): boolean {
  if (v == null || !Number.isFinite(v)) return false;
  const [lo, hi] = RANGES[key];
  return v >= lo && v <= hi;
}

/** Returns a copy with invalid values cleared, and the logical fields that were invalid. */
export function validateRanges(input: VisitFields): { fields: VisitFields; invalid: FieldKey[] } {
  const f: VisitFields = { ...input, medicines_given: [...input.medicines_given] };
  const invalid: FieldKey[] = [];

  const bpMentioned = f.bp_systolic != null || f.bp_diastolic != null;
  if (bpMentioned) {
    const ok =
      inRange('bp_systolic', f.bp_systolic) &&
      inRange('bp_diastolic', f.bp_diastolic) &&
      (f.bp_systolic as number) > (f.bp_diastolic as number);
    if (!ok) {
      f.bp_systolic = null;
      f.bp_diastolic = null;
      invalid.push('bp');
    }
  }
  if (f.pregnancy_month != null && !(Number.isInteger(f.pregnancy_month) && inRange('pregnancy_month', f.pregnancy_month))) {
    f.pregnancy_month = null;
    invalid.push('pregnancy_month');
  }
  if (f.hbnc_day != null && !(HBNC_DAYS as readonly number[]).includes(f.hbnc_day)) {
    f.hbnc_day = null;
    invalid.push('hbnc_day');
  }
  if (f.child_age_months != null && !(Number.isInteger(f.child_age_months) && inRange('child_age_months', f.child_age_months))) {
    f.child_age_months = null;
    invalid.push('child_age_months');
  }
  if (f.temperature_c != null && !inRange('temperature_c', f.temperature_c)) {
    f.temperature_c = null;
    invalid.push('temperature_c');
  }
  if (f.weight_kg != null && !inRange('weight_kg', f.weight_kg)) {
    f.weight_kg = null;
    invalid.push('weight_kg');
  }
  return { fields: f, invalid };
}

/** Convert °F to °C when the value is clearly Fahrenheit (e.g. 102 bukhar). */
export function toCelsius(v: number): number {
  if (v > 50) return Math.round((((v - 32) * 5) / 9) * 10) / 10;
  return v;
}
