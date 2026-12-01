// Request & LLM-output Zod schemas with strict clinical-range checks (TRD §8, SRS FR-16, FR-20).

import { z } from 'zod';

export const ExtractRequestSchema = z.object({
  transcript: z.string().trim().min(1).max(1000),
  locale: z.string().trim().max(16).optional().default('hi-IN'),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const HBNC_ALLOWED = new Set([1, 3, 7, 14, 21, 28, 42]);

export const LlmFieldsSchema = z.object({
  patient_name: z.string().trim().min(1).max(80).nullable().optional().default(null),
  visit_type: z.enum(['ANC', 'HBNC', 'HBYC', 'OTHER']).nullable().optional().default(null),
  hbnc_day: z
    .number()
    .int()
    .refine((v) => HBNC_ALLOWED.has(v))
    .nullable()
    .optional()
    .default(null),
  pregnancy_month: z.number().int().min(1).max(10).nullable().optional().default(null),
  special_pregnancy: z.enum(['premature', 'post_term']).nullable().optional().default(null),
  child_age_months: z.number().int().min(0).max(60).nullable().optional().default(null),
  bp_systolic: z.number().min(60).max(260).nullable().optional().default(null),
  bp_diastolic: z.number().min(30).max(160).nullable().optional().default(null),
  hemoglobin_gdl: z.number().min(3).max(20).nullable().optional().default(null),
  ifa_tablets_count: z.number().int().min(1).max(180).nullable().optional().default(null),
  temperature_c: z.number().min(34).max(43).nullable().optional().default(null),
  weight_kg: z.number().min(0.5).max(150).nullable().optional().default(null),
  muac_cm: z.number().min(6).max(25).nullable().optional().default(null),
  medicines_given: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
  vaccines_given: z.array(z.string().trim().min(1).max(32)).max(10).optional().default([]),
  fetal_movement: z.enum(['normal', 'reduced']).nullable().optional().default(null),
  breastfeeding_ok: z.boolean().nullable().optional().default(null),
  cord_status: z.enum(['clean', 'infected']).nullable().optional().default(null),
  advice: z.string().trim().max(240).nullable().optional().default(null),
  next_visit_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .default(null),
});

/** Validate and sanitise LLM output; ensures BP systolic > diastolic if present. */
export function validateLlmFields(raw) {
  const parsed = LlmFieldsSchema.safeParse(raw);
  if (!parsed.success) return null;
  const f = { ...parsed.data };
  if (f.bp_systolic != null || f.bp_diastolic != null) {
    if (f.bp_systolic == null || f.bp_diastolic == null || f.bp_systolic <= f.bp_diastolic) {
      f.bp_systolic = null;
      f.bp_diastolic = null;
    }
  }
  return f;
}
