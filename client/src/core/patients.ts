// Pure helpers for longitudinal Patient Profiles, cross-script name matching,
// duplicate-name disambiguation, and BP trend detection.

import type { PatientProfile, VisitRecord } from './types';
import { fold } from './parser/normalise';

/** Cross-script equivalences so spoken "Sunita" matches roster entry "सुनीता" (and vice versa). */
const NAME_ALIASES: Record<string, string> = {
  sunita: 'sunita',
  'सुनीता': 'sunita',
  'सুনীতা': 'sunita',
  'সুনীতা': 'sunita',
  rita: 'rita',
  reeta: 'rita',
  'रीता': 'rita',
  'রীতা': 'rita',
  meena: 'meena',
  mina: 'meena',
  'मीना': 'meena',
  'মীনা': 'meena',
  geeta: 'geeta',
  gita: 'geeta',
  'गीता': 'geeta',
  'গীতা': 'geeta',
  kavita: 'kavita',
  'कविता': 'kavita',
  suman: 'suman',
  'सुमन': 'suman',
  pooja: 'pooja',
  puja: 'pooja',
  'पूजा': 'pooja',
  anita: 'anita',
  'अनीता': 'anita',
  asha: 'asha',
  'आशा': 'asha',
  radha: 'radha',
  'राधा': 'radha',
  savita: 'savita',
  'सविता': 'savita',
};

export function canonicalNameKey(name: string | null | undefined): string {
  if (!name) return '';
  const first = fold(name).trim().split(/\s+/)[0] ?? '';
  return NAME_ALIASES[first] ?? first;
}

/**
 * Find active village roster profiles matching a spoken patient name.
 * - 0 matches → new beneficiary (ASHA voice quick-add, flagged pending_anm)
 * - 1 match   → auto-link to longitudinal card
 * - 2+ matches → duplicate-name disambiguation required (show husband + hamlet!)
 */
export function findMatchingPatients(
  spokenName: string | null,
  patients: PatientProfile[],
): PatientProfile[] {
  const key = canonicalNameKey(spokenName);
  if (!key) return [];
  const fullFold = fold(spokenName ?? '').trim();
  const active = patients.filter((p) => p.status === 'active');

  // Exact multi-word match takes precedence (e.g. "Sunita Ramesh")
  const exactFull = active.filter((p) => fold(p.name).trim() === fullFold);
  if (exactFull.length > 0) return exactFull;

  return active.filter((p) => canonicalNameKey(p.name) === key);
}

export interface BpTrendInfo {
  prevSys: number;
  prevDia: number;
  prevDate: string;
  direction: 'rising' | 'falling' | 'stable';
  deltaSys: number;
}

/** Chronological visit history + longitudinal BP trend for a beneficiary. */
export function getPatientHistory(
  patient: PatientProfile,
  allVisits: VisitRecord[],
  allPatients?: PatientProfile[],
): { visits: VisitRecord[]; latestBpTrend: BpTrendInfo | null } {
  const key = canonicalNameKey(patient.name);
  const hasDuplicateName = allPatients
    ? allPatients.filter((p) => p.status === 'active' && canonicalNameKey(p.name) === key).length >= 2
    : false;
  const visits = allVisits
    .filter(
      (v) =>
        v.patient_id === patient.id ||
        (!v.patient_id && !hasDuplicateName && canonicalNameKey(v.patient_name) === key),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const bpVisits = visits.filter((v) => v.bp_systolic != null && v.bp_diastolic != null);
  let latestBpTrend: BpTrendInfo | null = null;
  if (bpVisits.length >= 2) {
    const latest = bpVisits[0];
    const prev = bpVisits[1];
    const deltaSys = (latest.bp_systolic ?? 0) - (prev.bp_systolic ?? 0);
    latestBpTrend = {
      prevSys: prev.bp_systolic!,
      prevDia: prev.bp_diastolic!,
      prevDate: prev.created_at.slice(0, 10),
      deltaSys,
      direction: deltaSys >= 8 ? 'rising' : deltaSys <= -8 ? 'falling' : 'stable',
    };
  }
  return { visits, latestBpTrend };
}

/** Previous BP for a candidate patient against a draft reading (shown on Confirm card!). */
export function compareWithPreviousBp(
  patient: PatientProfile,
  allVisits: VisitRecord[],
  draftSys: number | null,
  draftDia: number | null,
  allPatients?: PatientProfile[],
): BpTrendInfo | null {
  if (draftSys == null || draftDia == null) return null;
  const { visits } = getPatientHistory(patient, allVisits, allPatients);
  const prev = visits.find((v) => v.bp_systolic != null && v.bp_diastolic != null);
  if (!prev) return null;
  const deltaSys = draftSys - prev.bp_systolic!;
  return {
    prevSys: prev.bp_systolic!,
    prevDia: prev.bp_diastolic!,
    prevDate: prev.created_at.slice(0, 10),
    deltaSys,
    direction: deltaSys >= 8 ? 'rising' : deltaSys <= -8 ? 'falling' : 'stable',
  };
}

/**
 * Hands-free voice disambiguation when 2+ women share a first name in the village roster.
 * Recognises husband/guardian name ("Ramesh wali", "सुरेश"), hamlet ("पूर्वी टोला", "पश्चिमी"),
 * RCH suffix ("101", "102"), ordinals ("पहली" / "दूसरी" / "first" / "second"), or "नया" / "new".
 */
export function matchPatientDisambiguationByVoice(
  transcript: string,
  candidates: PatientProfile[],
): PatientProfile | '__new__' | null {
  if (candidates.length < 2) return null;
  const norm = fold(transcript).replace(/[।॥,;:!?()[\]]/g, ' ').trim();
  if (!norm) return null;
  const words = norm.split(/\s+/).filter(Boolean);

  // Explicit "new patient"
  if (words.some((w) => ['naya', 'nayi', 'new', 'नया', 'नई', 'नवीन', 'নতুন'].includes(w))) {
    return '__new__';
  }

  // Ordinal choice ("पहली" / "first" / "एक" / "1" vs "दूसरी" / "second" / "दो" / "2")
  if (words.some((w) => ['pehli', 'pahli', 'pehla', 'first', '1', 'पहली', 'पहला', 'पहिले', 'প্রথম'].includes(w))) {
    return candidates[0];
  }
  if (
    candidates.length >= 2 &&
    words.some((w) => ['doosri', 'dusri', 'doosra', 'dusra', 'second', '2', 'दूसरी', 'दूसरा', 'दुसरी', 'দ্বিতীয়'].includes(w))
  ) {
    return candidates[1];
  }

  // Match against each candidate's husband/guardian tokens, hamlet tokens, or RCH ID digits
  const scored = candidates.map((p) => {
    const hay = fold(`${p.husband_or_guardian} ${p.hamlet} ${p.rch_id ?? ''}`)
      .replace(/[()/-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    let score = 0;
    for (const w of words) {
      if (w.length < 3) continue;
      if (hay.some((h) => h === w || (w.length >= 4 && h.startsWith(w)) || (h.length >= 4 && w.startsWith(h)))) {
        score++;
      }
    }
    return { p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  if (scored[0].score > 0 && scored[0].score > (scored[1]?.score ?? 0)) {
    return scored[0].p;
  }
  return null;
}
