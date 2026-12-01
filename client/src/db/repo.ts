// Visit & Patient repository with Dexie (IndexedDB) + private-mode in-memory fallback (TRD §7.2, §12).

import { db } from './dexie';
import { buildSeedPatients, buildSeedRecords } from './seed';
import type { PatientProfile, VisitRecord } from '../core/types';

let usingMemoryFallback = false;
let memVisits: VisitRecord[] = [];
let memPatients: PatientProfile[] = [];
const memSettings = new Map<string, string>();
let initPromise: Promise<void> | null = null;

export function isStorageFallback(): boolean {
  return usingMemoryFallback;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function initRepo(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const today = todayISO();
    try {
      const seededV2 = await db.settings.get('demo_seeded_v2');
      const visitCount = await db.visits.count();
      const patientCount = await db.patients.count();
      if (!seededV2 || patientCount === 0) {
        if (visitCount === 0) {
          await db.visits.bulkPut(buildSeedRecords(today));
        } else {
          // Backfill patient_id on any existing v1 seed rows + add Month-6 trend record
          const freshVisits = buildSeedRecords(today);
          const existingIds = new Set((await db.visits.toArray()).map((v) => v.id));
          const toPut = freshVisits.filter((v) => v.id === 'demo-seed-09' || !existingIds.has(v.id));
          if (toPut.length) await db.visits.bulkPut(toPut);
          for (const seed of freshVisits) {
            if (seed.patient_id && existingIds.has(seed.id)) {
              await db.visits.update(seed.id, { patient_id: seed.patient_id });
            }
          }
        }
        if (patientCount === 0) {
          await db.patients.bulkPut(buildSeedPatients(today));
        }
        await db.settings.put({ key: 'demo_seeded_v2', value: 'true' });
      }
    } catch {
      usingMemoryFallback = true;
      if (memVisits.length === 0) memVisits = buildSeedRecords(today);
      if (memPatients.length === 0) memPatients = buildSeedPatients(today);
    }
  })();
  return initPromise;
}

// ---- Visits ----

export async function listAllVisits(): Promise<VisitRecord[]> {
  await initRepo();
  if (usingMemoryFallback) {
    return [...memVisits].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  try {
    const all = await db.visits.toArray();
    return all.sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch {
    usingMemoryFallback = true;
    return [...memVisits];
  }
}

export async function saveVisit(record: VisitRecord): Promise<VisitRecord> {
  await initRepo();
  if (usingMemoryFallback) {
    memVisits = [record, ...memVisits.filter((v) => v.id !== record.id)];
    return record;
  }
  try {
    await db.visits.put(record);
    return record;
  } catch {
    usingMemoryFallback = true;
    memVisits = [record, ...memVisits.filter((v) => v.id !== record.id)];
    return record;
  }
}

export async function updateVisit(id: string, patch: Partial<VisitRecord>): Promise<VisitRecord | null> {
  await initRepo();
  const updated_at = new Date().toISOString();
  if (usingMemoryFallback) {
    const idx = memVisits.findIndex((v) => v.id === id);
    if (idx < 0) return null;
    memVisits[idx] = { ...memVisits[idx], ...patch, updated_at };
    return memVisits[idx];
  }
  try {
    const existing = await db.visits.get(id);
    if (!existing) return null;
    const next = { ...existing, ...patch, updated_at };
    await db.visits.put(next);
    return next;
  } catch {
    return null;
  }
}

export async function deleteVisit(id: string): Promise<void> {
  await initRepo();
  if (usingMemoryFallback) {
    memVisits = memVisits.filter((v) => v.id !== id);
    return;
  }
  try {
    await db.visits.delete(id);
  } catch {
    memVisits = memVisits.filter((v) => v.id !== id);
  }
}

export async function syncAllPendingVisits(): Promise<number> {
  await initRepo();
  const updated_at = new Date().toISOString();
  if (usingMemoryFallback) {
    let n = 0;
    memVisits = memVisits.map((v) => {
      if (v.sync_status === 'pending') {
        n++;
        return { ...v, sync_status: 'synced', updated_at };
      }
      return v;
    });
    return n;
  }
  try {
    const pending = await db.visits.where('sync_status').equals('pending').toArray();
    if (pending.length === 0) return 0;
    await db.visits.bulkPut(pending.map((v) => ({ ...v, sync_status: 'synced' as const, updated_at })));
    return pending.length;
  } catch {
    return 0;
  }
}

// ---- Longitudinal Patient Profiles (ANM Roster + ASHA Voice Quick-Add) ----

export async function listAllPatients(): Promise<PatientProfile[]> {
  await initRepo();
  if (usingMemoryFallback) {
    return [...memPatients].sort((a, b) => a.name.localeCompare(b.name));
  }
  try {
    const all = await db.patients.toArray();
    return all.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    usingMemoryFallback = true;
    return [...memPatients];
  }
}

export async function savePatient(profile: PatientProfile): Promise<PatientProfile> {
  await initRepo();
  if (usingMemoryFallback) {
    memPatients = [profile, ...memPatients.filter((p) => p.id !== profile.id)];
    return profile;
  }
  try {
    await db.patients.put(profile);
    return profile;
  } catch {
    usingMemoryFallback = true;
    memPatients = [profile, ...memPatients.filter((p) => p.id !== profile.id)];
    return profile;
  }
}

export async function updatePatient(id: string, patch: Partial<PatientProfile>): Promise<PatientProfile | null> {
  await initRepo();
  if (usingMemoryFallback) {
    const idx = memPatients.findIndex((p) => p.id === id);
    if (idx < 0) return null;
    memPatients[idx] = { ...memPatients[idx], ...patch };
    return memPatients[idx];
  }
  try {
    const existing = await db.patients.get(id);
    if (!existing) return null;
    const next = { ...existing, ...patch };
    await db.patients.put(next);
    return next;
  } catch {
    return null;
  }
}

export async function resetDemoData(): Promise<{ visits: VisitRecord[]; patients: PatientProfile[] }> {
  const today = todayISO();
  const freshVisits = buildSeedRecords(today);
  const freshPatients = buildSeedPatients(today);
  if (usingMemoryFallback) {
    memVisits = freshVisits;
    memPatients = freshPatients;
    return { visits: freshVisits, patients: freshPatients };
  }
  try {
    await db.visits.clear();
    await db.patients.clear();
    await db.visits.bulkPut(freshVisits);
    await db.patients.bulkPut(freshPatients);
    await db.settings.put({ key: 'demo_seeded_v2', value: 'true' });
    return { visits: freshVisits, patients: freshPatients };
  } catch {
    usingMemoryFallback = true;
    memVisits = freshVisits;
    memPatients = freshPatients;
    return { visits: freshVisits, patients: freshPatients };
  }
}

export async function getSetting(key: string): Promise<string | null> {
  if (usingMemoryFallback) return memSettings.get(key) ?? null;
  try {
    const row = await db.settings.get(key);
    return row?.value ?? null;
  } catch {
    return memSettings.get(key) ?? null;
  }
}

export async function setSetting(key: string, value: string): Promise<void> {
  memSettings.set(key, value);
  if (usingMemoryFallback) return;
  try {
    await db.settings.put({ key, value });
  } catch {
    // fallback in memory already updated
  }
}

/** Build a UTF-8 CSV (with BOM so Excel displays Devanagari/Bengali cleanly) for export (SRS FR-53). */
export function recordsToCsv(records: VisitRecord[]): string {
  const headers = [
    'id',
    'patient_id',
    'created_at',
    'worker_id',
    'patient_name',
    'visit_type',
    'pregnancy_month',
    'special_pregnancy',
    'hbnc_day',
    'child_age_months',
    'bp_systolic',
    'bp_diastolic',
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
    'danger_flags',
    'sync_status',
    'parser_source',
    'transcript',
  ];
  const esc = (v: unknown): string => {
    const s = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = records.map((r) => headers.map((h) => esc((r as unknown as Record<string, unknown>)[h])).join(','));
  return `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
}
