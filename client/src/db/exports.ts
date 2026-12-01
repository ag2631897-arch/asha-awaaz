// State RCH / ANMOL CSV, e-Kavach JSON, and real Web Crypto AES-256-GCM Encrypted Sync Bundles.
// [VERIFY] Column mappings against target state RCH / ANMOL / e-Kavach specifications before real use.

import type { PatientProfile, VisitRecord } from '../core/types';

function csvEscape(v: unknown): string {
  const s = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RCH / ANMOL register-style CSV export (marked [VERIFY] for state schema review). */
export function recordsToRchAnmolCsv(records: VisitRecord[], patients: PatientProfile[]): string {
  const byId = new Map(patients.map((p) => [p.id, p]));
  const headers = [
    'RCH_ID_DEMO',
    'Beneficiary_Name',
    'Husband_Or_Guardian',
    'Hamlet_Mohalla',
    'Service_Category',
    'Visit_Date',
    'ANC_Month',
    'Special_Pregnancy',
    'HBNC_Day',
    'HBYC_Age_Months',
    'BP_Systolic',
    'BP_Diastolic',
    'Hemoglobin_gdl',
    'Temp_C',
    'Weight_Kg',
    'MUAC_cm',
    'IFA_Or_Meds',
    'IFA_Tablets_Count',
    'Vaccines_Given',
    'Fetal_Movement',
    'Breastfeeding_OK',
    'Cord_Status',
    'High_Risk_Alert',
    'Next_Due_Date',
    'ASHA_Worker',
    'Verification_Status',
    'Schema_Notice',
  ];

  const rows = records.map((r) => {
    const p = r.patient_id ? byId.get(r.patient_id) : undefined;
    return [
      p?.rch_id ?? 'UNASSIGNED',
      r.patient_name ?? '',
      p?.husband_or_guardian ?? '',
      p?.hamlet ?? '',
      r.visit_type ?? '',
      r.created_at.slice(0, 10),
      r.pregnancy_month ?? '',
      r.special_pregnancy ?? '',
      r.hbnc_day ?? '',
      r.child_age_months ?? '',
      r.bp_systolic ?? '',
      r.bp_diastolic ?? '',
      r.hemoglobin_gdl ?? '',
      r.temperature_c ?? '',
      r.weight_kg ?? '',
      r.muac_cm ?? '',
      r.medicines_given.join('; '),
      r.ifa_tablets_count ?? '',
      (r.vaccines_given ?? []).join('; '),
      r.fetal_movement ?? '',
      r.breastfeeding_ok == null ? '' : r.breastfeeding_ok ? 'YES' : 'NO',
      r.cord_status ?? '',
      r.danger_flags.length ? r.danger_flags.join('; ') : 'NONE',
      r.next_visit_date ?? '',
      r.worker_id,
      p?.verification_status ?? 'pending_anm',
      'DEMO_MOCK_DATA_VERIFY_STATE_RCH_SCHEMA',
    ]
      .map(csvEscape)
      .join(',');
  });

  return `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
}

/** State e-Kavach / ABDM-ready structured JSON payload (marked [VERIFY] & mock-data only). */
export function recordsToEkavachJson(records: VisitRecord[], patients: PatientProfile[]): string {
  const byId = new Map(patients.map((p) => [p.id, p]));
  const payload = {
    schema: 'ASHA_AWAAZ_EKAVACH_DRAFT_V1',
    schema_status: 'VERIFY_AGAINST_STATE_OFFICIAL_SPEC_BEFORE_PRODUCTION',
    demo_data_only: true,
    exported_at: new Date().toISOString(),
    beneficiaries_count: patients.length,
    visits_count: records.length,
    visits: records.map((r) => {
      const p = r.patient_id ? byId.get(r.patient_id) : undefined;
      return {
        visit_uuid: r.id,
        beneficiary: {
          local_id: p?.id ?? null,
          rch_id: p?.rch_id ?? null,
          name: r.patient_name,
          husband_or_guardian: p?.husband_or_guardian ?? null,
          hamlet: p?.hamlet ?? null,
          anm_verified: p?.verification_status === 'verified',
        },
        encounter: {
          date: r.created_at.slice(0, 10),
          program: r.visit_type,
          anc_month: r.pregnancy_month,
          special_pregnancy: r.special_pregnancy ?? null,
          hbnc_day: r.hbnc_day,
          hbyc_age_months: r.child_age_months,
          vitals: {
            bp_systolic: r.bp_systolic,
            bp_diastolic: r.bp_diastolic,
            hemoglobin_gdl: r.hemoglobin_gdl ?? null,
            temperature_c: r.temperature_c,
            weight_kg: r.weight_kg,
            muac_cm: r.muac_cm ?? null,
          },
          clinical_checks: {
            fetal_movement: r.fetal_movement ?? null,
            breastfeeding_ok: r.breastfeeding_ok ?? null,
            cord_status: r.cord_status ?? null,
          },
          medicines_given: r.medicines_given,
          ifa_tablets_count: r.ifa_tablets_count ?? null,
          vaccines_given: r.vaccines_given ?? [],
          counseling_note: r.advice,
          next_visit_due: r.next_visit_date,
          danger_prompts_non_diagnostic: r.danger_flags,
        },
        audit: {
          asha_worker: r.worker_id,
          parser_source: r.parser_source,
          sync_status: r.sync_status,
        },
      };
    }),
  };
  return JSON.stringify(payload, null, 2);
}

// ---- Real Web Crypto AES-256-GCM Encrypted Sync Envelope (DPDP privacy-by-design) ----

export interface EncryptedSyncBundle {
  version: 'asha-awaaz-e2ee-v1';
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt_b64: string;
  iv_b64: string;
  ciphertext_b64: string;
  record_count: number;
  patient_count: number;
  created_at: string;
  dpdp_notice: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptSyncBundle(
  records: VisitRecord[],
  patients: PatientProfile[],
  passphrase: string,
): Promise<EncryptedSyncBundle> {
  const iterations = 100_000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, iterations);

  const plaintext = new TextEncoder().encode(
    JSON.stringify({ demo_data_only: true, patients, visits: records }),
  );
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

  return {
    version: 'asha-awaaz-e2ee-v1',
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt_b64: bytesToBase64(salt),
    iv_b64: bytesToBase64(iv),
    ciphertext_b64: bytesToBase64(new Uint8Array(encrypted)),
    record_count: records.length,
    patient_count: patients.length,
    created_at: new Date().toISOString(),
    dpdp_notice: 'Client-side AES-256-GCM encrypted payload (demo mock data only; ready for DPDP-compliant backend sync).',
  };
}

export async function decryptSyncBundle(
  bundle: EncryptedSyncBundle,
  passphrase: string,
): Promise<{ demo_data_only: boolean; patients: PatientProfile[]; visits: VisitRecord[] }> {
  const salt = base64ToBytes(bundle.salt_b64);
  const iv = base64ToBytes(bundle.iv_b64);
  const cipher = base64ToBytes(bundle.ciphertext_b64);
  const key = await deriveAesKey(passphrase, salt, bundle.iterations);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    cipher as BufferSource,
  );
  return JSON.parse(new TextDecoder().decode(plainBuf));
}
