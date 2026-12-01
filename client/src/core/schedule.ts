// HBNC & HBYC visit schedule and due/overdue calculation (SRS FR-51, TRD §6.7).
// Based on MoHFW home-visit job aid:
// - HBNC: days 3, 7, 14, 21, 28, 42 (+ day 1 for home births)
// - HBYC: months 3, 6, 9, 12, 15

import { HBNC_DAYS, HBYC_MONTHS, type Lang, type VisitRecord, type VisitType } from './types';
import { addDays, addMonths, daysBetween } from './parser/dates';

export interface NextDueInfo {
  label_hi: string;
  label_en: string;
  next_step: number;
  suggested_date: string | null;
}

/**
 * Given a visit type and the recorded day or month, return the next scheduled step in the
 * HBNC/HBYC series, or null if completed or not a fixed-step schedule.
 */
export function nextDue(
  visitType: VisitType | null,
  lastDayOrAge: number | null,
  visitDateIso?: string,
): NextDueInfo | null {
  if (lastDayOrAge == null) return null;

  if (visitType === 'HBNC') {
    const next = HBNC_DAYS.find((d) => d > lastDayOrAge);
    if (next == null) return null;
    return {
      label_hi: `दिन ${next}`,
      label_en: `Day ${next}`,
      next_step: next,
      suggested_date: visitDateIso ? addDays(visitDateIso, next - lastDayOrAge) : null,
    };
  }

  if (visitType === 'HBYC') {
    const next = HBYC_MONTHS.find((m) => m > lastDayOrAge);
    if (next == null) return null;
    return {
      label_hi: `${next} महीने`,
      label_en: `${next} months`,
      next_step: next,
      suggested_date: visitDateIso ? addMonths(visitDateIso, next - lastDayOrAge) : null,
    };
  }

  return null;
}

export function isOverdue(record: VisitRecord, today: string): boolean {
  if (!record.next_visit_date) return false;
  return record.next_visit_date < today;
}

/** Positive = overdue by N days, 0 = due today, negative = upcoming in |N| days, null = no date. */
export function overdueDays(record: VisitRecord, today: string): number | null {
  if (!record.next_visit_date) return null;
  return daysBetween(record.next_visit_date, today);
}

export function isDueToday(record: VisitRecord, today: string): boolean {
  return record.next_visit_date === today;
}

/** Convert an ISO timestamp (UTC or local) into local calendar YYYY-MM-DD so IST 00:00–05:29 matches todayISO(). */
export function isoToLocalDate(iso: string): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isCreatedToday(record: VisitRecord, today: string): boolean {
  return isoToLocalDate(record.created_at) === today;
}

export function formatDueBadge(record: VisitRecord, today: string, lang: Lang): string | null {
  const diff = overdueDays(record, today);
  if (diff == null) return null;
  if (diff > 0) {
    if (lang === 'hi') return `${diff} दिन देर`;
    if (lang === 'mr') return `${diff} दिवस उशीर`;
    if (lang === 'bn') return `${diff} দিন দেরি`;
    return `${diff}d overdue`;
  }
  if (diff === 0) {
    if (lang === 'hi') return 'आज बाकी';
    if (lang === 'mr') return 'आज बाकी';
    if (lang === 'bn') return 'আজ বাকি';
    return 'Due today';
  }
  return null;
}

export interface DashboardSummary {
  totalVisits: number;
  overdueVisits: VisitRecord[];
  dueTodayVisits: VisitRecord[];
  dangerVisits: VisitRecord[];
  byWorker: Array<{ worker_id: string; count: number }>;
  incentives: IncentiveProgress[];
}

export interface IncentiveProgress {
  key: string;
  patient_name: string;
  worker_id: string;
  visit_type: 'HBNC' | 'HBYC';
  completed: number;
  total: number;
  latest_step_hi: string;
  latest_step_en: string;
  latest_record_id: string;
}

const HBNC_STANDARD = [3, 7, 14, 21, 28, 42] as const;

export function recordIncentiveProgress(r: VisitRecord): { completed: number; total: number } | null {
  if (r.visit_type === 'HBNC' && r.hbnc_day != null) {
    const idx = HBNC_STANDARD.indexOf(r.hbnc_day as (typeof HBNC_STANDARD)[number]);
    const completed = idx >= 0 ? idx + 1 : 1; // Day 1 (home birth) counts as step 1
    return { completed, total: 6 };
  }
  if (r.visit_type === 'HBYC' && r.child_age_months != null) {
    const passed = HBYC_MONTHS.filter((m) => m <= r.child_age_months!).length;
    return { completed: Math.max(1, passed), total: 5 };
  }
  return null;
}

export function computeIncentiveProgress(records: VisitRecord[]): IncentiveProgress[] {
  const map = new Map<string, { rec: VisitRecord; completed: number; total: number; maxStep: number }>();

  for (const r of records) {
    if (r.visit_type !== 'HBNC' && r.visit_type !== 'HBYC') continue;
    const prog = recordIncentiveProgress(r);
    if (!prog) continue;
    const name = r.patient_name ?? '—';
    const key = `${r.visit_type}:${name.toLowerCase()}`;
    const stepVal = r.visit_type === 'HBNC' ? (r.hbnc_day ?? 0) : (r.child_age_months ?? 0);
    const existing = map.get(key);
    if (!existing || stepVal > existing.maxStep) {
      map.set(key, { rec: r, completed: prog.completed, total: prog.total, maxStep: stepVal });
    }
  }

  return [...map.entries()]
    .map(([key, v]) => ({
      key,
      patient_name: v.rec.patient_name ?? '—',
      worker_id: v.rec.worker_id,
      visit_type: v.rec.visit_type as 'HBNC' | 'HBYC',
      completed: v.completed,
      total: v.total,
      latest_step_hi: v.rec.visit_type === 'HBNC' ? `दिन ${v.maxStep}` : `${v.maxStep} माह`,
      latest_step_en: v.rec.visit_type === 'HBNC' ? `Day ${v.maxStep}` : `${v.maxStep} mo`,
      latest_record_id: v.rec.id,
    }))
    .sort((a, b) => b.completed / b.total - a.completed / a.total);
}

export function computeDashboard(records: VisitRecord[], today: string): DashboardSummary {
  const overdueVisits = records
    .filter((r) => isOverdue(r, today))
    .sort((a, b) => (a.next_visit_date ?? '').localeCompare(b.next_visit_date ?? ''));

  const dueTodayVisits = records.filter((r) => isDueToday(r, today));
  const dangerVisits = records.filter((r) => r.danger_flags.length > 0);

  const workerCounts = new Map<string, number>();
  for (const r of records) {
    const w = r.worker_id || 'Kamla';
    workerCounts.set(w, (workerCounts.get(w) ?? 0) + 1);
  }
  const byWorker = [...workerCounts.entries()]
    .map(([worker_id, count]) => ({ worker_id, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalVisits: records.length,
    overdueVisits,
    dueTodayVisits,
    dangerVisits,
    byWorker,
    incentives: computeIncentiveProgress(records),
  };
}
