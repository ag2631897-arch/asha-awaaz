// Date phrases → ISO dates, relative to `today` (YYYY-MM-DD). All maths in UTC to avoid timezone drift.

import keywords from '../../data/keywords.json';
import regional from '../../data/regional-packs.json';
import { fold, type Token } from './normalise';

const monthNameMap = new Map<string, number>();
for (const src of [
  keywords.month_names as Record<string, string[]>,
  regional.month_names as Record<string, string[]>,
]) {
  for (const [m, forms] of Object.entries(src)) {
    for (const f of forms) monthNameMap.set(fold(f), Number(m));
  }
}

const WEEKDAYS: Record<string, number> = {};
[
  ['raviwar', 'ravivar', 'itwar', 'itvar', 'sunday', 'रविवार', 'इतवार'],
  ['somvar', 'somwar', 'monday', 'सोमवार'],
  ['mangalvar', 'mangalwar', 'tuesday', 'मंगलवार'],
  ['budhvar', 'budhwar', 'wednesday', 'बुधवार'],
  ['guruvar', 'guruwar', 'brihaspativar', 'thursday', 'गुरुवार', 'बृहस्पतिवार'],
  ['shukravar', 'shukrawar', 'friday', 'शुक्रवार'],
  ['shanivar', 'shaniwar', 'saturday', 'शनिवार'],
].forEach((forms, day) => forms.forEach((f) => (WEEKDAYS[fold(f)] = day)));

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}
export function addMonths(iso: string, n: number): string {
  const d = parseISO(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toISO(d);
}
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((parseISO(toIso).getTime() - parseISO(fromIso).getTime()) / 86400000);
}
export function weekdayOf(iso: string): number {
  return parseISO(iso).getUTCDay();
}

/** Next occurrence of day-of-month N on or after today (rolls into later months if needed). */
export function nextDayOfMonth(today: string, day: number): string | null {
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  const t = parseISO(today);
  for (let k = 0; k < 13; k++) {
    const y = t.getUTCFullYear();
    const m = t.getUTCMonth() + k;
    const candidate = new Date(Date.UTC(y, m, day));
    if (candidate.getUTCDate() !== day) continue; // e.g. 31 in a 30-day month
    if (candidate.getTime() >= t.getTime()) return toISO(candidate);
  }
  return null;
}

function dateInMonth(today: string, day: number, month: number): string | null {
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  const t = parseISO(today);
  for (let y = t.getUTCFullYear(); y <= t.getUTCFullYear() + 1; y++) {
    const c = new Date(Date.UTC(y, month - 1, day));
    if (c.getUTCDate() !== day) return null;
    if (c.getTime() >= t.getTime()) return toISO(c);
  }
  return null;
}

export interface DateMatch {
  date: string;
  start: number;
  end: number; // exclusive
  note?: string;
}

/**
 * Find a date expression in tokens[from, to).
 * `relaxed` (inside an "agli visit" phrase or when answering "Agli visit kab hai?") also allows
 * kal / parso / aaj / weekdays / "N din" without "baad".
 */
export function findDate(tokens: Token[], today: string, from = 0, to = tokens.length, relaxed = false): DateMatch | null {
  for (let i = from; i < to; i++) {
    const tk = tokens[i];
    const next = tokens[i + 1];
    const next2 = tokens[i + 2];
    const prev = tokens[i - 1];

    // "15 tarikh" / "tarikh 15"
    if (tk.num != null && next?.t === 'tarikh' && i + 1 < to) {
      const d = nextDayOfMonth(today, tk.num);
      if (d) return { date: d, start: i, end: i + 2 };
    }
    if (tk.t === 'tarikh' && next?.num != null && i + 1 < to) {
      const d = nextDayOfMonth(today, next.num);
      if (d) return { date: d, start: i, end: i + 2 };
    }
    // "15 december" / "december 15" / "15 tarikh december" handled by first rule
    if (tk.num != null && next && monthNameMap.has(fold(next.raw)) && i + 1 < to) {
      const d = dateInMonth(today, tk.num, monthNameMap.get(fold(next.raw))!);
      if (d) return { date: d, start: i, end: i + 2 };
    }
    if (monthNameMap.has(fold(tk.raw)) && next?.num != null && i + 1 < to && (relaxed || prev?.t === 'agli')) {
      const d = dateInMonth(today, next.num, monthNameMap.get(fold(tk.raw))!);
      if (d) return { date: d, start: i, end: i + 2 };
    }
    // "N din baad" / "N din mein"
    if (tk.num != null && next?.t === 'din' && (next2?.t === 'baad' || next2?.t === 'mein') && Number.isInteger(tk.num)) {
      return { date: addDays(today, tk.num), start: i, end: i + 3 };
    }
    // "N hafte baad"
    if (tk.num != null && next?.t === 'hafta' && (next2?.t === 'baad' || next2?.t === 'mein' || relaxed)) {
      return { date: addDays(today, 7 * tk.num), start: i, end: next2?.t === 'baad' || next2?.t === 'mein' ? i + 3 : i + 2 };
    }
    // "N mahine baad"
    if (tk.num != null && next?.t === 'mahina' && (next2?.t === 'baad' || next2?.t === 'mein')) {
      return { date: addMonths(today, tk.num), start: i, end: i + 3 };
    }
    // "agle hafte" / "ek hafte baad" / "hafte baad"
    if (tk.t === 'agli' && next?.t === 'hafta') {
      return { date: addDays(today, 7), start: i, end: i + 2, note: 'agle_hafte_plus_7' };
    }
    if (tk.t === 'hafta' && next?.t === 'baad') {
      return { date: addDays(today, 7), start: i, end: i + 2, note: 'agle_hafte_plus_7' };
    }
    if (tk.t === 'agli' && next?.t === 'mahina' && relaxed) {
      return { date: addMonths(today, 1), start: i, end: i + 2, note: 'agle_mahine_plus_1m' };
    }
    if (relaxed) {
      if (tk.t === 'kal') return { date: addDays(today, 1), start: i, end: i + 1 };
      if (tk.t === 'parso') return { date: addDays(today, 2), start: i, end: i + 1 };
      if (tk.t === 'aaj') return { date: today, start: i, end: i + 1 };
      const wd = WEEKDAYS[fold(tk.raw)];
      if (wd != null) {
        let diff = (wd - weekdayOf(today) + 7) % 7;
        if (diff === 0) diff = 7;
        return { date: addDays(today, diff), start: i, end: i + 1 };
      }
      if (tk.num != null && next?.t === 'din') return { date: addDays(today, tk.num), start: i, end: i + 2 };
    }
  }
  // A bare day number as an answer: "15" → next 15th (only when answering the date question).
  if (relaxed) {
    const nums = tokens.slice(from, to).filter((t) => t.num != null);
    if (nums.length === 1 && Number.isInteger(nums[0].num) && nums[0].num! >= 1 && nums[0].num! <= 31) {
      const d = nextDayOfMonth(today, nums[0].num!);
      const idx = tokens.indexOf(nums[0]);
      if (d) return { date: d, start: idx, end: idx + 1, note: 'bare_day_number' };
    }
  }
  return null;
}
