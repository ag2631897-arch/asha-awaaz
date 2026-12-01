// Pure reducer for the voice-session state machine (TRD §5, UML §8).
// Zero browser APIs here so every transition and TC-01..TC-12 can be unit-tested directly.

import {
  emptyFields,
  hasValue,
  type FieldKey,
  type Lang,
  type ParseResult,
  type VisitFields,
  type VisitRecord,
} from './types';
import {
  classifyConfirmResponse,
  computeFieldStatus,
  mergeWithLlm,
  parseFieldAnswer,
  parseTranscript,
  prepareTokens,
} from './parser/extract';
import { canonicalText } from './parser/normalise';
import { validateRanges } from './rules/ranges';
import { computeMissing } from './rules/required';
import { evaluateDanger } from './rules/danger';

export type SessionPhase =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'retry'
  | 'fallback_input'
  | 'asking_missing'
  | 'confirming'
  | 'awaiting_answer'
  | 'saved'
  | 'error';

export type SessionNotice =
  | null
  | 'silence'
  | 'low_confidence'
  | 'too_short'
  | 'nothing_parsed'
  | 'quiet_spot'
  | 'answer_unclear'
  | 'confirm_unclear'
  | 'ask_correction'
  | 'mic_denied'
  | 'unsupported'
  | 'network_error'
  | 'mic_silent'
  | 'stt_busy';

export interface SessionState {
  phase: SessionPhase;
  failCount: number;
  interimText: string;
  transcript: string;
  confidence: number | null;
  draft: ParseResult | null;
  skippedFields: FieldKey[];
  activeQuestion: FieldKey | null;
  focusedField: FieldKey | null;
  /** When set, Confirming reads back ONLY the updated field(s) (TC-04 + multi-field correction). */
  lastChangedField: FieldKey | null;
  lastChangedFields: FieldKey[];
  notice: SessionNotice;
  /** Draft record ready to persist when phase === 'saved'. */
  savedPreview: VisitFields | null;
}

export type SessionEvent =
  | { type: 'MIC_TAP' }
  | { type: 'INTERIM_RESULT'; text: string }
  | { type: 'SILENCE_TIMEOUT' }
  | { type: 'FINAL_RESULT'; transcript: string; confidence: number | null; today: string }
  | { type: 'SAMPLE_PHRASE'; transcript: string; confidence: number | null; today: string }
  | { type: 'RETRY_TAP' }
  | { type: 'OPEN_FALLBACK' }
  | { type: 'MANUAL_SUBMIT'; fields: VisitFields; today: string }
  | { type: 'MISSING_ANSWER'; transcript: string; today: string }
  | { type: 'SKIP_MISSING'; today: string }
  | { type: 'READBACK_DONE' }
  | { type: 'CONFIRM_VOICE_RESPONSE'; transcript: string; today: string }
  | { type: 'CONFIRM_YES' }
  | { type: 'CONFIRM_NO' }
  | { type: 'FOCUS_FIELD'; field: FieldKey | null }
  | { type: 'PATCH_FIELD'; field: FieldKey; patch: Partial<VisitFields>; today: string }
  | { type: 'LLM_MERGED'; llmFields: Partial<VisitFields>; today: string }
  | { type: 'SPEECH_ERROR'; code: 'mic_denied' | 'unsupported' | 'network_error' | 'mic_silent' | 'stt_busy' }
  | { type: 'CANCEL' }
  | { type: 'RESET' };

export const CONFIDENCE_THRESHOLD = 0.6;
export const MIN_WORD_COUNT = 3;
export const MAX_FAILURES_BEFORE_FALLBACK = 2;

export function initialSessionState(): SessionState {
  return {
    phase: 'idle',
    failCount: 0,
    interimText: '',
    transcript: '',
    confidence: null,
    draft: null,
    skippedFields: [],
    activeQuestion: null,
    focusedField: null,
    lastChangedField: null,
    lastChangedFields: [],
    notice: null,
    savedPreview: null,
  };
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function hasAnyParsedContent(r: ParseResult): boolean {
  const f = r.fields;
  return (
    f.patient_name != null ||
    f.visit_type != null ||
    f.pregnancy_month != null ||
    f.hbnc_day != null ||
    f.child_age_months != null ||
    f.bp_systolic != null ||
    f.temperature_c != null ||
    f.weight_kg != null ||
    f.medicines_given.length > 0 ||
    f.advice != null ||
    f.next_visit_date != null ||
    r.danger_flags.length > 0 ||
    r.invalid_fields.length > 0
  );
}

function recomputeDraft(
  base: ParseResult,
  nextFieldsRaw: VisitFields,
  transcript: string,
  skipped: FieldKey[],
  invalidCarry: FieldKey[] = [],
): ParseResult {
  const { fields, invalid } = validateRanges(nextFieldsRaw);
  const allInvalid = [...new Set([...invalidCarry.filter((k) => !hasValue(fields, k)), ...invalid])];
  const missing = computeMissing(fields, allInvalid, skipped);
  const danger = evaluateDanger(fields, canonicalText(prepareTokens(transcript)));
  const status = computeFieldStatus(fields, missing);
  return {
    ...base,
    fields,
    field_status: status,
    missing_fields: missing,
    invalid_fields: allInvalid,
    danger_flags: danger.flags,
    danger_terms: danger.terms,
  };
}

function handleCapturedTranscript(
  state: SessionState,
  transcript: string,
  confidence: number | null,
  today: string,
): SessionState {
  const trimmed = transcript.trim();
  const words = countWords(trimmed);
  // Chrome sometimes returns 0 on final results to mean "unknown" (TRD §10).
  const lowConfidence = confidence != null && confidence > 0 && confidence < CONFIDENCE_THRESHOLD;
  const tooShort = words < MIN_WORD_COUNT;

  if (lowConfidence || tooShort) {
    const failCount = state.failCount + 1;
    if (failCount >= MAX_FAILURES_BEFORE_FALLBACK) {
      return {
        ...state,
        phase: 'fallback_input',
        failCount,
        interimText: '',
        transcript: trimmed,
        confidence,
        notice: 'quiet_spot',
      };
    }
    return {
      ...state,
      phase: 'retry',
      failCount,
      interimText: '',
      transcript: trimmed,
      confidence,
      notice: lowConfidence ? 'low_confidence' : 'too_short',
    };
  }

  const parsed = parseTranscript(trimmed, today, []);
  if (!hasAnyParsedContent(parsed)) {
    const failCount = state.failCount + 1;
    if (failCount >= MAX_FAILURES_BEFORE_FALLBACK) {
      return {
        ...state,
        phase: 'fallback_input',
        failCount,
        interimText: '',
        transcript: trimmed,
        confidence,
        notice: 'quiet_spot',
      };
    }
    return {
      ...state,
      phase: 'retry',
      failCount,
      interimText: '',
      transcript: trimmed,
      confidence,
      notice: 'nothing_parsed',
    };
  }

  const nextStateBase: SessionState = {
    ...state,
    failCount: 0,
    interimText: '',
    transcript: trimmed,
    confidence,
    draft: parsed,
    skippedFields: [],
    focusedField: null,
    lastChangedField: null,
    lastChangedFields: [],
    notice: null,
  };

  if (parsed.missing_fields.length > 0) {
    return {
      ...nextStateBase,
      phase: 'asking_missing',
      activeQuestion: parsed.missing_fields[0],
    };
  }

  return {
    ...nextStateBase,
    phase: 'confirming',
    activeQuestion: null,
  };
}

export function sessionReducer(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case 'MIC_TAP':
      return {
        ...state,
        phase: 'listening',
        interimText: '',
        notice: null,
        failCount: state.phase === 'idle' ? 0 : state.failCount,
      };

    case 'RETRY_TAP':
      return {
        ...state,
        phase: 'listening',
        interimText: '',
        notice: null,
      };

    case 'OPEN_FALLBACK':
      return {
        ...state,
        phase: 'fallback_input',
        interimText: '',
        notice: 'quiet_spot',
      };

    case 'INTERIM_RESULT':
      if (state.phase !== 'listening') return state;
      return { ...state, interimText: event.text };

    case 'SILENCE_TIMEOUT':
      if (state.phase !== 'listening') return state;
      return {
        ...initialSessionState(),
        notice: 'silence',
      };

    case 'FINAL_RESULT':
      return handleCapturedTranscript(state, event.transcript, event.confidence, event.today);

    case 'SAMPLE_PHRASE':
      return handleCapturedTranscript(
        { ...state, phase: 'listening', interimText: '' },
        event.transcript,
        event.confidence,
        event.today,
      );

    case 'MANUAL_SUBMIT': {
      const { fields, invalid } = validateRanges(event.fields);
      const missing = computeMissing(fields, invalid, []);
      const danger = evaluateDanger(fields, '');
      const status = computeFieldStatus(fields, missing);
      const draft: ParseResult = {
        fields,
        field_status: status,
        missing_fields: missing,
        invalid_fields: invalid,
        danger_flags: danger.flags,
        danger_terms: danger.terms,
        parser_source: 'manual',
        notes: ['manual_fallback'],
      };
      return {
        ...state,
        phase: 'confirming',
        failCount: 0,
        draft,
        transcript: state.transcript || '[manual input]',
        activeQuestion: null,
        lastChangedField: null,
        lastChangedFields: [],
        notice: null,
      };
    }

    case 'MISSING_ANSWER': {
      if (state.phase !== 'asking_missing' || !state.draft || !state.activeQuestion) return state;
      const patch = parseFieldAnswer(state.activeQuestion, event.transcript, event.today, state.draft.fields);
      if (!patch) {
        return { ...state, notice: 'answer_unclear' };
      }
      const combinedTranscript = `${state.transcript} ${event.transcript}`.trim();
      const updatedFields: VisitFields = { ...state.draft.fields, ...patch };
      const remainingInvalid = state.draft.invalid_fields.filter((k) => k !== state.activeQuestion);
      const nextDraft = recomputeDraft(state.draft, updatedFields, combinedTranscript, state.skippedFields, remainingInvalid);

      if (nextDraft.missing_fields.length > 0) {
        return {
          ...state,
          phase: 'asking_missing',
          transcript: combinedTranscript,
          draft: nextDraft,
          activeQuestion: nextDraft.missing_fields[0],
          notice: null,
        };
      }
      return {
        ...state,
        phase: 'confirming',
        transcript: combinedTranscript,
        draft: nextDraft,
        activeQuestion: null,
        lastChangedField: null,
        lastChangedFields: [],
        notice: null,
      };
    }

    case 'SKIP_MISSING': {
      if (state.phase !== 'asking_missing' || !state.draft || !state.activeQuestion) return state;
      const skippedFields = [...state.skippedFields, state.activeQuestion];
      const remainingInvalid = state.draft.invalid_fields.filter((k) => k !== state.activeQuestion);
      const nextDraft = recomputeDraft(state.draft, state.draft.fields, state.transcript, skippedFields, remainingInvalid);
      // Explicitly keep skipped field marked missing (yellow) in field_status
      nextDraft.field_status = { ...nextDraft.field_status, [state.activeQuestion]: 'missing' };

      if (nextDraft.missing_fields.length > 0) {
        return {
          ...state,
          phase: 'asking_missing',
          skippedFields,
          draft: nextDraft,
          activeQuestion: nextDraft.missing_fields[0],
          notice: null,
        };
      }
      return {
        ...state,
        phase: 'confirming',
        skippedFields,
        draft: nextDraft,
        activeQuestion: null,
        lastChangedField: null,
        lastChangedFields: [],
        notice: null,
      };
    }

    case 'READBACK_DONE':
      if (state.phase !== 'confirming') return state;
      return { ...state, phase: 'awaiting_answer', notice: null };

    case 'FOCUS_FIELD':
      return { ...state, focusedField: event.field, notice: null };

    case 'PATCH_FIELD': {
      if (!state.draft) return state;
      const updatedFields: VisitFields = { ...state.draft.fields, ...event.patch };
      const remainingInvalid = state.draft.invalid_fields.filter((k) => k !== event.field);
      const skipped = state.skippedFields.filter((k) => k !== event.field);
      const nextDraft = recomputeDraft(state.draft, updatedFields, state.transcript, skipped, remainingInvalid);

      if (state.phase === 'asking_missing' && nextDraft.missing_fields.length > 0) {
        return {
          ...state,
          phase: 'asking_missing',
          skippedFields: skipped,
          draft: nextDraft,
          activeQuestion: nextDraft.missing_fields[0],
          focusedField: null,
          notice: null,
        };
      }
      return {
        ...state,
        phase: 'confirming',
        skippedFields: skipped,
        draft: nextDraft,
        activeQuestion: null,
        focusedField: null,
        lastChangedField: state.phase === 'asking_missing' ? null : event.field,
        lastChangedFields: state.phase === 'asking_missing' ? [] : [event.field],
        notice: null,
      };
    }

    case 'CONFIRM_VOICE_RESPONSE': {
      if ((state.phase !== 'confirming' && state.phase !== 'awaiting_answer') || !state.draft) return state;
      const res = classifyConfirmResponse(event.transcript, state.draft.fields, event.today, state.focusedField);
      if (res.kind === 'yes') {
        return {
          ...state,
          phase: 'saved',
          savedPreview: state.draft.fields,
          notice: null,
        };
      }
      if (res.kind === 'no') {
        // First "no" / "nahin" asks what to change instead of throwing away the whole visit!
        // A second "no" while already in ask_correction discards cleanly.
        if (state.notice === 'ask_correction') {
          return initialSessionState();
        }
        return {
          ...state,
          phase: 'awaiting_answer',
          notice: 'ask_correction',
        };
      }
      if (res.kind === 'correction') {
        const updatedFields: VisitFields = { ...state.draft.fields, ...res.patch };
        const skipped = state.skippedFields.filter((k) => !res.fields.includes(k));
        const nextDraft = recomputeDraft(state.draft, updatedFields, state.transcript, skipped);
        return {
          ...state,
          phase: 'confirming',
          skippedFields: skipped,
          draft: nextDraft,
          focusedField: null,
          lastChangedField: res.field,
          lastChangedFields: res.fields,
          notice: null,
        };
      }
      return { ...state, phase: 'awaiting_answer', notice: 'confirm_unclear' };
    }

    case 'CONFIRM_YES':
      if ((state.phase !== 'confirming' && state.phase !== 'awaiting_answer') || !state.draft) return state;
      return {
        ...state,
        phase: 'saved',
        savedPreview: state.draft.fields,
        notice: null,
      };

    case 'CONFIRM_NO':
      if (state.notice === 'ask_correction') {
        return initialSessionState();
      }
      return {
        ...state,
        phase: 'awaiting_answer',
        notice: 'ask_correction',
      };

    case 'LLM_MERGED': {
      if (!state.draft) return state;
      const merged = mergeWithLlm(state.draft, event.llmFields, state.transcript, state.skippedFields);
      return { ...state, draft: merged };
    }

    case 'SPEECH_ERROR':
      return {
        ...state,
        phase: 'idle',
        interimText: '',
        notice: event.code,
      };

    case 'CANCEL':
    case 'RESET':
      return initialSessionState();
  }
}

/** Materialise a saved `VisitRecord` from the current confirmed session. */
export function buildVisitRecord(
  state: SessionState,
  opts: { workerId: string; lang: Lang; nowIso?: string; id?: string },
): VisitRecord {
  const now = opts.nowIso ?? new Date().toISOString();
  const draft = state.draft;
  const f = draft?.fields ?? emptyFields();
  return {
    id: opts.id ?? (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    created_at: now,
    updated_at: now,
    worker_id: opts.workerId,
    ...f,
    danger_flags: draft?.danger_flags ?? [],
    missing_fields: draft?.missing_fields ?? [],
    field_status: draft?.field_status ?? {},
    transcript: state.transcript,
    confidence: state.confidence,
    parser_source: draft?.parser_source ?? 'rules',
    sync_status: 'pending',
    language: opts.lang,
  };
}
