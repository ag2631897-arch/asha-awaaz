// Dexie IndexedDB setup (TRD §7.2 + v2 longitudinal patient profiles).

import Dexie, { type Table } from 'dexie';
import type { PatientProfile, VisitRecord } from '../core/types';

export interface SettingRow {
  key: string;
  value: string;
}

export class AshaAwaazDb extends Dexie {
  visits!: Table<VisitRecord, string>;
  patients!: Table<PatientProfile, string>;
  settings!: Table<SettingRow, string>;

  constructor() {
    super('asha_awaaz_db');
    this.version(1).stores({
      visits: 'id, created_at, next_visit_date, visit_type, sync_status, worker_id',
      settings: 'key',
    });
    this.version(2).stores({
      visits: 'id, patient_id, created_at, next_visit_date, visit_type, sync_status, worker_id',
      patients: 'id, name, worker_id, active_program, status',
      settings: 'key',
    });
  }
}

export const db = new AshaAwaazDb();
