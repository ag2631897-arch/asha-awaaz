import { describe, expect, it } from 'vitest';
import {
  buildVisitRecord,
  initialSessionState,
  sessionReducer,
  type SessionState,
} from '../src/core/session';
import { emptyFields } from '../src/core/types';

const TODAY = '2026-11-27';

function run(events: Parameters<typeof sessionReducer>[1][]): SessionState {
  return events.reduce(sessionReducer, initialSessionState());
}

describe('Voice session state machine (TRD §5, TC-03..TC-07, TC-12)', () => {
  it('happy path: mic → transcript → confirm → "haan" → saved', () => {
    const s = run([
      { type: 'MIC_TAP' },
      {
        type: 'FINAL_RESULT',
        transcript: 'Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh',
        confidence: 0.92,
        today: TODAY,
      },
      { type: 'READBACK_DONE' },
      { type: 'CONFIRM_VOICE_RESPONSE', transcript: 'haan', today: TODAY },
    ]);
    expect(s.phase).toBe('saved');
    const rec = buildVisitRecord(s, { workerId: 'Kamla', lang: 'hi', nowIso: `${TODAY}T10:00:00Z` });
    expect(rec.patient_name).toBe('Sunita');
    expect(rec.sync_status).toBe('pending');
    expect(rec.danger_flags).toContain('DR-BP');
  });

  it('TC-03: asks targeted missing-field question and completes after spoken answer', () => {
    let s = run([
      { type: 'MIC_TAP' },
      {
        type: 'FINAL_RESULT',
        transcript: 'Asha devi, chautha mahina, BP 118 by 76, iron ki goli di',
        confidence: 0.9,
        today: TODAY,
      },
    ]);
    expect(s.phase).toBe('asking_missing');
    expect(s.activeQuestion).toBe('next_visit_date');

    s = sessionReducer(s, { type: 'MISSING_ANSWER', transcript: '15 tarikh', today: TODAY });
    expect(s.phase).toBe('confirming');
    expect(s.draft?.fields.next_visit_date).toBe('2026-12-15');
  });

  it('TC-04: "nahin, 140" patches only BP systolic and sets lastChangedField for targeted read-back', () => {
    let s = run([
      {
        type: 'SAMPLE_PHRASE',
        transcript: 'Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh',
        confidence: 0.95,
        today: TODAY,
      },
      { type: 'READBACK_DONE' },
    ]);
    expect(s.phase).toBe('awaiting_answer');

    s = sessionReducer(s, { type: 'CONFIRM_VOICE_RESPONSE', transcript: 'nahin, 140', today: TODAY });
    expect(s.phase).toBe('confirming');
    expect(s.lastChangedField).toBe('bp');
    expect(s.draft?.fields.bp_systolic).toBe(140);
    expect(s.draft?.fields.bp_diastolic).toBe(95);
    expect(s.draft?.fields.patient_name).toBe('Sunita');
  });

  it('TC-05: rejects transcript with fewer than 3 words without saving', () => {
    const s = run([
      { type: 'MIC_TAP' },
      { type: 'FINAL_RESULT', transcript: 'hello bp', confidence: 0.9, today: TODAY },
    ]);
    expect(s.phase).toBe('retry');
    expect(s.failCount).toBe(1);
    expect(s.draft).toBeNull();
  });

  it('TC-06: rejects confidence 0.4 without saving, but accepts Chrome unknown confidence 0 with >= 3 words', () => {
    const low = run([
      { type: 'MIC_TAP' },
      {
        type: 'FINAL_RESULT',
        transcript: 'Sunita ben saatvaan mahina agli visit kal',
        confidence: 0.4,
        today: TODAY,
      },
    ]);
    expect(low.phase).toBe('retry');
    expect(low.draft).toBeNull();

    const chromeZero = run([
      { type: 'MIC_TAP' },
      {
        type: 'FINAL_RESULT',
        transcript: 'Sunita ben saatvaan mahina agli visit 15 tarikh',
        confidence: 0,
        today: TODAY,
      },
    ]);
    expect(chromeZero.phase).toBe('confirming');
  });

  it('TC-07: silence timeout returns to idle with gentle prompt notice', () => {
    const s = run([{ type: 'MIC_TAP' }, { type: 'SILENCE_TIMEOUT' }]);
    expect(s.phase).toBe('idle');
    expect(s.notice).toBe('silence');
  });

  it('TC-12: two consecutive failures enter fallback_input and manual submit still confirms before saving', () => {
    let s = run([
      { type: 'MIC_TAP' },
      { type: 'FINAL_RESULT', transcript: 'noise', confidence: 0.3, today: TODAY },
      { type: 'RETRY_TAP' },
      { type: 'FINAL_RESULT', transcript: 'two words', confidence: 0.9, today: TODAY },
    ]);
    expect(s.phase).toBe('fallback_input');
    expect(s.failCount).toBe(2);
    expect(s.notice).toBe('quiet_spot');

    const manual = { ...emptyFields(), patient_name: 'Meera', visit_type: 'ANC' as const, pregnancy_month: 6, next_visit_date: '2026-12-10' };
    s = sessionReducer(s, { type: 'MANUAL_SUBMIT', fields: manual, today: TODAY });
    expect(s.phase).toBe('confirming'); // Never saved until confirmed!
  });

  it('supports multi-field voice correction ("nahin, BP 135 by 85 aur 20 tarikh") in one turn', () => {
    let s = run([
      {
        type: 'SAMPLE_PHRASE',
        transcript: 'Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh',
        confidence: 0.95,
        today: TODAY,
      },
      { type: 'READBACK_DONE' },
    ]);
    s = sessionReducer(s, {
      type: 'CONFIRM_VOICE_RESPONSE',
      transcript: 'nahin, BP 135 by 85 aur 20 tarikh',
      today: TODAY,
    });
    expect(s.phase).toBe('confirming');
    expect(s.lastChangedFields).toEqual(['bp', 'next_visit_date']);
    expect(s.draft?.fields.bp_systolic).toBe(135);
    expect(s.draft?.fields.bp_diastolic).toBe(85);
    expect(s.draft?.fields.next_visit_date).toBe('2026-12-20');
    expect(s.draft?.danger_flags).toEqual([]); // BP normalized -> danger cleared!
  });

  it('saying bare "nahin" asks what to change first, accepts follow-up fix, and discards on second "nahin"', () => {
    let s = run([
      {
        type: 'SAMPLE_PHRASE',
        transcript: 'Sunita ben, saatvaan mahina, BP 150 by 95, agli visit 15 tarikh',
        confidence: 0.9,
        today: TODAY,
      },
      { type: 'READBACK_DONE' },
      { type: 'CONFIRM_VOICE_RESPONSE', transcript: 'no', today: TODAY },
    ]);
    // 1st "no" stays on confirm card and prompts what to change
    expect(s.phase).toBe('awaiting_answer');
    expect(s.notice).toBe('ask_correction');
    expect(s.draft?.fields.patient_name).toBe('Sunita');

    // Speaking the fix right after ("140") patches BP cleanly
    const fixed = sessionReducer(s, { type: 'CONFIRM_VOICE_RESPONSE', transcript: '140', today: TODAY });
    expect(fixed.phase).toBe('confirming');
    expect(fixed.draft?.fields.bp_systolic).toBe(140);
    expect(fixed.draft?.fields.bp_diastolic).toBe(95);

    // Saying "nahin" a 2nd time while in ask_correction discards cleanly
    s = sessionReducer(s, { type: 'CONFIRM_VOICE_RESPONSE', transcript: 'nahin', today: TODAY });
    expect(s.phase).toBe('idle');
    expect(s.draft).toBeNull();
  });
});
