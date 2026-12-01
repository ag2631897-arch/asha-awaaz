// Full-screen overlay handling S2 Listening, S3 Confirm card, S4 Missing-field question,
// S5 Retry & Fallback, and S6 Saved (UI/UX §5).

import { useState } from 'react';
import {
  HBNC_DAYS,
  emptyFields,
  type FieldKey,
  type HbncDay,
  type Lang,
  type PatientProfile,
  type VisitFields,
  type VisitRecord,
  type VisitType,
} from '../core/types';
import { compareWithPreviousBp, findMatchingPatients, matchPatientDisambiguationByVoice } from '../core/patients';
import type { SessionEvent, SessionState } from '../core/session';
import {
  ALL_MEDICINES,
  ALL_VACCINES,
  COPY,
  FIELD_LABELS,
  MISSING_QUESTIONS,
  formatBreastfeeding,
  formatCordStatus,
  formatFetalMovement,
  formatMedicines,
  formatShortDate,
  formatSpecialPregnancy,
  formatVaccines,
  medicineLabel,
  vaccineLabel,
  visitTypeLabel,
} from '../app/i18n';
import {
  BigButton,
  DangerBanner,
  DebugPanel,
  FieldRow,
  MicButton,
  NumberPad,
  StatusBadge,
} from '../components/Common';
import { BackIcon, CheckIcon, MicIcon, SpeakerIcon } from '../components/Icons';

export function VoiceFlowOverlay({
  lang,
  today,
  state,
  readbackText,
  audioLevel,
  micStatus = 'on',
  noisyRoom = false,
  listenSeconds = 0,
  isSpeaking,
  isListeningSub,
  isTranscribingSub = false,
  subMicHint = null,
  hasHindiVoice,
  micSupported,
  isOnline,
  showDebug,
  patients,
  allVisits,
  selectedPatientId,
  onSelectPatient,
  dispatch,
  onStopListening,
  onStartSubListen,
  onReplayReadback,
  onOpenOutput,
}: {
  lang: Lang;
  today: string;
  state: SessionState;
  readbackText: string;
  audioLevel: number;
  micStatus?: 'starting' | 'on' | 'hearing' | 'quiet' | 'transcribing';
  noisyRoom?: boolean;
  listenSeconds?: number;
  isSpeaking: boolean;
  isListeningSub: boolean;
  isTranscribingSub?: boolean;
  subMicHint?: string | null;
  hasHindiVoice: boolean;
  micSupported: boolean;
  isOnline: boolean;
  showDebug: boolean;
  patients: PatientProfile[];
  allVisits: VisitRecord[];
  selectedPatientId: string | null;
  onSelectPatient: (id: string | null) => void;
  dispatch: (e: SessionEvent) => void;
  onStopListening: () => void;
  onStartSubListen: (mode: 'missing' | 'confirm') => void;
  onReplayReadback: () => void;
  onOpenOutput: (target: 'home' | 'register' | 'form' | 'supervisor') => void;
}) {
  const c = COPY[lang];

  if (state.phase === 'listening') {
    const bars = [0.45, 0.8, 1, 0.75, 0.45];
    const isTranscribing = micStatus === 'transcribing';
    const timerLabel = `0:${String(Math.min(59, Math.max(0, listenSeconds))).padStart(2, '0')}`;
    return (
      <div className="space-y-4 py-5 flex flex-col items-center text-center">
        <MicButton
          state={isTranscribing ? 'disabled' : 'listening'}
          onClick={onStopListening}
          label={c.stop_listening}
          size={124}
        />
        <h2 className="text-[24px] font-bold text-ink">
          {isTranscribing ? c.processing : c.listening}
        </h2>

        {/* Live mic level visualizer (5 bars with explicit px heights driven by real RMS above noise floor) */}
        <div aria-hidden="true" className="h-10 flex items-center justify-center gap-2">
          {bars.map((weight, idx) => {
            const px = isTranscribing
              ? 14
              : Math.max(8, Math.min(40, Math.round(8 + audioLevel * weight * 32)));
            return (
              <span
                key={idx}
                className={`w-2.5 rounded-full transition-[height] duration-75 ${
                  isTranscribing ? 'bg-amber-500 animate-pulse' : 'bg-primary'
                }`}
                style={{ height: `${px}px` }}
              />
            );
          })}
        </div>

        {/* Live mic status + elapsed timer */}
        <p
          role="status"
          className={`text-[15px] font-semibold rounded-full px-4 py-1.5 ${
            micStatus === 'quiet' || isTranscribing
              ? 'bg-warnbg text-warntext border border-amber-400'
              : micStatus === 'hearing'
                ? 'bg-teal-50 text-primary border border-primary/40'
                : 'bg-surface text-muted border border-slate-200'
          }`}
        >
          {micStatus === 'starting'
            ? c.mic_starting
            : isTranscribing
              ? c.mic_transcribing
              : micStatus === 'hearing'
                ? `${c.mic_hearing} · ${timerLabel}`
                : micStatus === 'quiet'
                  ? c.mic_quiet_warn
                  : `${c.mic_on} · ${timerLabel}`}
        </p>

        {noisyRoom && !isTranscribing && (
          <p className="w-full rounded-xl bg-warnbg text-warntext border border-amber-400 px-3 py-2 text-[14px] font-bold">
            {c.mic_noisy_warn}
          </p>
        )}

        <div
          aria-live="polite"
          className="w-full min-h-[110px] rounded-2xl bg-surface border-2 border-primary p-4 text-left text-[21px] font-semibold text-ink flex flex-col justify-between gap-2"
        >
          {state.interimText ? (
            <div>
              <span>{state.interimText}</span>
              {isTranscribing && (
                <span className="ml-2 inline-block text-[14px] font-bold text-amber-700 animate-pulse">
                  ⏳
                </span>
              )}
            </div>
          ) : isTranscribing ? (
            <span className="text-primary font-semibold text-[18px] animate-pulse">{c.mic_transcribing}</span>
          ) : micStatus === 'hearing' ? (
            <span className="text-primary/80 font-medium text-[17px]">{c.speech_box_hearing}</span>
          ) : (
            <span className="text-muted font-normal text-[17px]">{c.speech_box_placeholder}</span>
          )}
        </div>

        <p className="text-[14px] text-muted">{c.listening_pause_tip}</p>
        <p className="text-[13px] text-muted">{c.offline_note}</p>

        <div className="w-full flex gap-3">
          <BigButton
            variant="primary"
            className="flex-1"
            onClick={onStopListening}
            disabled={isTranscribing}
          >
            {c.stop_listening}
          </BigButton>
          <BigButton variant="ghost" className="flex-1" onClick={() => dispatch({ type: 'CANCEL' })}>
            {c.cancel}
          </BigButton>
        </div>
      </div>
    );
  }

  if (state.phase === 'retry') {
    const msg =
      state.notice === 'nothing_parsed' ? c.nothing_parsed : c.low_conf;
    return (
      <div className="space-y-5 py-8 text-center">
        <div className="rounded-2xl bg-warnbg text-warntext border-2 border-amber-400 p-6 space-y-2">
          <h2 className="text-[24px] font-bold">{msg}</h2>
          {state.transcript && (
            <p className="text-[16px] opacity-90">“{state.transcript}”</p>
          )}
        </div>
        <div className="space-y-3">
          <BigButton className="w-full" onClick={() => dispatch({ type: 'RETRY_TAP' })} disabled={!micSupported || !isOnline}>
            <MicIcon className="w-6 h-6" /> {c.retry}
          </BigButton>
          <BigButton variant="secondary" className="w-full" onClick={() => dispatch({ type: 'OPEN_FALLBACK' })}>
            {c.fallback_title}
          </BigButton>
          <BigButton variant="ghost" className="w-full" onClick={() => dispatch({ type: 'CANCEL' })}>
            {c.cancel}
          </BigButton>
        </div>
        {showDebug && <DebugPanel transcript={state.transcript} confidence={state.confidence} draft={state.draft} />}
      </div>
    );
  }

  if (state.phase === 'fallback_input') {
    return <FallbackInputView lang={lang} today={today} dispatch={dispatch} />;
  }

  if (state.phase === 'asking_missing' && state.draft && state.activeQuestion) {
    return (
      <MissingFieldView
        lang={lang}
        today={today}
        state={state}
        field={state.activeQuestion}
        isListeningSub={isListeningSub}
        isTranscribingSub={isTranscribingSub}
        subMicHint={subMicHint}
        micSupported={micSupported}
        isOnline={isOnline}
        showDebug={showDebug}
        dispatch={dispatch}
        onStartSubListen={() => onStartSubListen('missing')}
      />
    );
  }

  if ((state.phase === 'confirming' || state.phase === 'awaiting_answer') && state.draft) {
    return (
      <ConfirmCardView
        lang={lang}
        today={today}
        state={state}
        readbackText={readbackText}
        isSpeaking={isSpeaking}
        isListeningSub={isListeningSub}
        isTranscribingSub={isTranscribingSub}
        subMicHint={subMicHint}
        hasHindiVoice={hasHindiVoice}
        micSupported={micSupported}
        isOnline={isOnline}
        showDebug={showDebug}
        patients={patients}
        allVisits={allVisits}
        selectedPatientId={selectedPatientId}
        onSelectPatient={onSelectPatient}
        dispatch={dispatch}
        onStartSubListen={() => onStartSubListen('confirm')}
        onReplayReadback={onReplayReadback}
      />
    );
  }

  if (state.phase === 'saved') {
    return (
      <div className="py-10 flex flex-col items-center text-center gap-4">
        <div className="w-24 h-24 rounded-full bg-success text-white flex items-center justify-center shadow-lg">
          <CheckIcon className="w-14 h-14" />
        </div>
        <h2 className="text-[28px] font-bold text-success">{c.saved}</h2>
        <StatusBadge tone="warn">{c.sync_pending}</StatusBadge>
        <p className="text-[15px] text-muted max-w-xs">{c.offline_save_ok}</p>

        {/* 1 Voice -> 3 Outputs Ready payoff */}
        <div className="w-full mt-2 rounded-2xl bg-surface border-2 border-primary/30 p-4 space-y-3">
          <div className="text-[16px] font-extrabold text-primary">{c.outputs_ready_title}</div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onOpenOutput('register')}
              className="min-h-[64px] px-2 py-2 rounded-xl bg-white hover:bg-teal-50 border border-line font-bold text-[14px] text-ink flex flex-col items-center justify-center gap-1"
            >
              <span className="text-success font-extrabold">✓</span>
              <span>{c.out_register}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenOutput('form')}
              className="min-h-[64px] px-2 py-2 rounded-xl bg-white hover:bg-teal-50 border border-line font-bold text-[14px] text-ink flex flex-col items-center justify-center gap-1"
            >
              <span className="text-success font-extrabold">✓</span>
              <span>{c.out_form}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenOutput('supervisor')}
              className="min-h-[64px] px-2 py-2 rounded-xl bg-white hover:bg-teal-50 border border-line font-bold text-[14px] text-ink flex flex-col items-center justify-center gap-1"
            >
              <span className="text-success font-extrabold">✓</span>
              <span>{c.out_dashboard}</span>
            </button>
          </div>
          <BigButton variant="ghost" className="w-full" onClick={() => onOpenOutput('home')}>
            {c.back_home}
          </BigButton>
        </div>
      </div>
    );
  }

  return null;
}

// ---- S4: Missing-field targeted question ----

function MissingFieldView({
  lang,
  today,
  state,
  field,
  isListeningSub,
  isTranscribingSub,
  subMicHint,
  micSupported,
  isOnline,
  showDebug,
  dispatch,
  onStartSubListen,
}: {
  lang: Lang;
  today: string;
  state: SessionState;
  field: FieldKey;
  isListeningSub: boolean;
  isTranscribingSub: boolean;
  subMicHint: string | null;
  micSupported: boolean;
  isOnline: boolean;
  showDebug: boolean;
  dispatch: (e: SessionEvent) => void;
  onStartSubListen: () => void;
}) {
  const c = COPY[lang];
  const prompt = MISSING_QUESTIONS[lang][field];
  const [padVal, setPadVal] = useState('');
  const [textVal, setTextVal] = useState('');
  const [dateVal, setDateVal] = useState(today);
  const [simVal, setSimVal] = useState('');

  const submitManual = () => {
    if (field === 'patient_name' && textVal.trim()) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { patient_name: textVal.trim() }, today });
    } else if (field === 'next_visit_date' && dateVal) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { next_visit_date: dateVal }, today });
    } else if (field === 'bp') {
      const parts = padVal.split('/').map(Number);
      if (parts.length === 2 && !parts.some(Number.isNaN)) {
        dispatch({ type: 'PATCH_FIELD', field, patch: { bp_systolic: parts[0], bp_diastolic: parts[1] }, today });
      }
    } else if (field === 'pregnancy_month' && padVal) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { pregnancy_month: Number(padVal) }, today });
    } else if (field === 'child_age_months' && padVal) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { child_age_months: Number(padVal) }, today });
    } else if (field === 'temperature_c' && padVal) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { temperature_c: Number(padVal) }, today });
    } else if (field === 'weight_kg' && padVal) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { weight_kg: Number(padVal) }, today });
    } else if (field === 'hemoglobin_gdl' && padVal) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { hemoglobin_gdl: Number(padVal) }, today });
    } else if (field === 'ifa_tablets_count' && padVal) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { ifa_tablets_count: Number(padVal) }, today });
    } else if (field === 'muac_cm' && padVal) {
      dispatch({ type: 'PATCH_FIELD', field, patch: { muac_cm: Number(padVal) }, today });
    }
  };

  return (
    <div className="space-y-5 py-3">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => dispatch({ type: 'CANCEL' })}
          className="min-h-[48px] px-3 rounded-xl text-primary font-bold inline-flex items-center gap-1"
        >
          <BackIcon className="w-5 h-5" /> {c.back}
        </button>
        <span className="text-[14px] font-semibold text-muted">{FIELD_LABELS[lang][field]}</span>
      </div>

      {/* Show danger banner FIRST even while a required field is missing (UI/UX §10) */}
      {state.draft && state.draft.danger_flags.length > 0 && (
        <DangerBanner flags={state.draft.danger_flags} lang={lang} />
      )}

      <div className="rounded-3xl bg-surface border border-line p-6 flex flex-col items-center text-center gap-3">
        <h2 className="text-[26px] font-bold text-ink">{prompt.q}</h2>
        <p className="text-[16px] text-muted">{prompt.example}</p>

        <MicButton
          state={isListeningSub ? 'listening' : micSupported && isOnline ? 'idle' : 'disabled'}
          onClick={onStartSubListen}
          label={isListeningSub ? c.stop_listening : c.mic_hint}
          size={104}
        />

        {isTranscribingSub ? (
          <p className="text-[14px] font-bold text-warntext bg-warnbg px-3.5 py-1.5 rounded-full border border-amber-400 animate-pulse">
            {c.mic_transcribing}
          </p>
        ) : isListeningSub ? (
          <p className="text-[14px] font-bold text-primary bg-teal-50 px-3.5 py-1.5 rounded-full border border-primary/40">
            {lang === 'en'
              ? '🟢 Listening… speak now (tap red button when done)'
              : '🟢 सुन रहे हैं… अब बोलिए (बोलकर लाल बटन दबाएँ)'}
          </p>
        ) : null}

        {subMicHint && !isListeningSub && (
          <p role="status" className="text-[14px] font-bold text-warntext bg-warnbg px-3 py-1.5 rounded-xl border border-amber-400">
            {subMicHint}
          </p>
        )}

        {state.notice === 'answer_unclear' && (
          <p className="text-[15px] font-bold text-warntext bg-warnbg px-3 py-1.5 rounded-xl border border-amber-400">
            {c.answer_unclear}
          </p>
        )}
      </div>

      {/* Quick tap fallback for the exact field being asked */}
      <div className="rounded-2xl bg-white border border-line p-4 space-y-3">
        {field === 'visit_type' && (
          <div className="grid grid-cols-1 gap-2">
            {(['ANC', 'HBNC', 'HBYC', 'OTHER'] as VisitType[]).map((vt) => (
              <BigButton
                key={vt}
                variant="secondary"
                onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'visit_type', patch: { visit_type: vt }, today })}
              >
                {visitTypeLabel(vt, lang)}
              </BigButton>
            ))}
          </div>
        )}

        {field === 'pregnancy_month' && (
          <div className="space-y-2">
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'pregnancy_month', patch: { pregnancy_month: m }, today })}
                  className="min-h-[56px] rounded-xl bg-surface hover:bg-teal-50 border-2 border-primary font-bold text-[20px]"
                >
                  {m}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'PATCH_FIELD',
                    field: 'pregnancy_month',
                    patch: { pregnancy_month: 10, special_pregnancy: 'post_term' },
                    today,
                  })
                }
                className="min-h-[56px] rounded-xl bg-dangerbg hover:bg-red-100 border-2 border-red-600 font-bold text-[16px] text-dangertext"
              >
                10 ⚠
              </button>
            </div>
            <p className="text-[12.5px] text-muted text-center">
              {lang === 'en'
                ? 'Tap 10 ⚠ for post-term / overdue pregnancy (> 9 months — alerts ANM)'
                : '10 ⚠ = तय तारीख़ पार (9 महीने पूरे — ANM को तुरंत सूचना)'}
            </p>
          </div>
        )}

        {field === 'hbnc_day' && (
          <div className="grid grid-cols-4 gap-2">
            {HBNC_DAYS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'hbnc_day', patch: { hbnc_day: d as HbncDay }, today })}
                className="min-h-[56px] rounded-xl bg-surface hover:bg-teal-50 border-2 border-primary font-bold text-[20px]"
              >
                {d}
              </button>
            ))}
          </div>
        )}

        {field === 'next_visit_date' && (
          <div className="flex gap-2">
            <input
              type="date"
              value={dateVal}
              onChange={(e) => setDateVal(e.target.value)}
              className="flex-1 min-h-[56px] px-3 rounded-xl border-2 border-line text-[18px] font-bold"
            />
            <BigButton onClick={submitManual}>{c.done}</BigButton>
          </div>
        )}

        {field === 'patient_name' && (
          <div className="flex gap-2">
            <input
              type="text"
              value={textVal}
              onChange={(e) => setTextVal(e.target.value)}
              placeholder={c.manual_name_placeholder}
              className="flex-1 min-h-[56px] px-3 rounded-xl border-2 border-line text-[18px]"
            />
            <BigButton onClick={submitManual} disabled={!textVal.trim()}>
              {c.done}
            </BigButton>
          </div>
        )}

        {['child_age_months', 'bp', 'temperature_c', 'weight_kg', 'hemoglobin_gdl', 'ifa_tablets_count', 'muac_cm'].includes(field) && (
          <div className="space-y-3">
            <div className="min-h-[52px] px-4 py-2 rounded-xl bg-surface border border-line text-[24px] font-bold text-center">
              {padVal || (field === 'bp' ? '120/80' : '—')}
            </div>
            <NumberPad
              value={padVal}
              onChange={setPadVal}
              allowSlash={field === 'bp'}
              allowDot={['temperature_c', 'weight_kg', 'hemoglobin_gdl', 'muac_cm'].includes(field)}
            />
            <BigButton className="w-full" onClick={submitManual} disabled={!padVal}>
              {c.done}
            </BigButton>
          </div>
        )}

        {/* Voice-answer simulator when mic unavailable or debug enabled */}
        {(!micSupported || !isOnline || showDebug) && (
          <form
            className="pt-2 border-t border-line flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!simVal.trim()) return;
              dispatch({ type: 'MISSING_ANSWER', transcript: simVal.trim(), today });
              setSimVal('');
            }}
          >
            <input
              type="text"
              value={simVal}
              onChange={(e) => setSimVal(e.target.value)}
              placeholder={prompt.example}
              className="flex-1 min-h-[48px] px-3 rounded-xl border border-line text-[15px]"
            />
            <button type="submit" className="min-h-[48px] px-4 rounded-xl bg-surface border border-line font-bold text-[15px]">
              {c.send}
            </button>
          </form>
        )}
      </div>

      <BigButton variant="ghost" className="w-full" onClick={() => dispatch({ type: 'SKIP_MISSING', today })}>
        {c.skip}
      </BigButton>

      {showDebug && <DebugPanel transcript={state.transcript} confidence={state.confidence} draft={state.draft} />}
    </div>
  );
}

// ---- S5b: Large-button fallback after two consecutive failures ----

function FallbackInputView({
  lang,
  today,
  dispatch,
}: {
  lang: Lang;
  today: string;
  dispatch: (e: SessionEvent) => void;
}) {
  const c = COPY[lang];
  const [name, setName] = useState('');
  const [visitType, setVisitType] = useState<VisitType>('ANC');
  const [numField, setNumField] = useState<'stage' | 'bp'>('stage');
  const [stageVal, setStageVal] = useState('');
  const [bpVal, setBpVal] = useState('');
  const [nextDate, setNextDate] = useState(today);

  const handleSubmit = () => {
    const f = emptyFields();
    f.patient_name = name.trim() || null;
    f.visit_type = visitType;
    if (visitType === 'ANC' && stageVal) f.pregnancy_month = Number(stageVal);
    if (visitType === 'HBNC' && stageVal) f.hbnc_day = Number(stageVal) as HbncDay;
    if (visitType === 'HBYC' && stageVal) f.child_age_months = Number(stageVal);
    if (bpVal.includes('/')) {
      const [s, d] = bpVal.split('/').map(Number);
      if (!Number.isNaN(s) && !Number.isNaN(d)) {
        f.bp_systolic = s;
        f.bp_diastolic = d;
      }
    }
    f.next_visit_date = nextDate || null;
    dispatch({ type: 'MANUAL_SUBMIT', fields: f, today });
  };

  return (
    <div className="space-y-4 py-3">
      <div className="rounded-2xl bg-warnbg text-warntext border-2 border-amber-400 p-4 font-bold text-[18px]">
        {c.quiet_spot}
      </div>

      <div className="space-y-2">
        <label className="block font-bold text-[16px]">{c.manual_type_label}</label>
        <div className="grid grid-cols-2 gap-2">
          {(['ANC', 'HBNC', 'HBYC', 'OTHER'] as VisitType[]).map((vt) => (
            <button
              key={vt}
              type="button"
              onClick={() => {
                setVisitType(vt);
                setStageVal('');
              }}
              className={`min-h-[56px] px-3 py-2 rounded-xl border-2 font-bold text-[16px] ${
                visitType === vt ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
              }`}
            >
              {visitTypeLabel(vt, lang)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block font-bold text-[16px]">{c.manual_name_label}</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={c.manual_name_placeholder}
          className="w-full min-h-[56px] px-4 rounded-xl border-2 border-line text-[19px]"
        />
      </div>

      {visitType === 'HBNC' ? (
        <div className="space-y-1.5">
          <label className="block font-bold text-[16px]">{c.manual_day_label}</label>
          <div className="grid grid-cols-4 gap-2">
            {HBNC_DAYS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setStageVal(String(d))}
                className={`min-h-[56px] rounded-xl border-2 font-bold text-[19px] ${
                  stageVal === String(d) ? 'bg-primary text-white border-primary' : 'bg-surface border-line'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {visitType !== 'OTHER' && (
              <button
                type="button"
                onClick={() => setNumField('stage')}
                className={`min-h-[56px] px-3 rounded-xl border-2 text-left ${
                  numField === 'stage' ? 'border-primary bg-teal-50' : 'border-line bg-white'
                }`}
              >
                <div className="text-[12px] text-muted font-bold">
                  {visitType === 'ANC' ? c.manual_month_label : c.manual_age_label}
                </div>
                <div className="text-[22px] font-bold">{stageVal || '—'}</div>
              </button>
            )}
            <button
              type="button"
              onClick={() => setNumField('bp')}
              className={`min-h-[56px] px-3 rounded-xl border-2 text-left ${
                numField === 'bp' ? 'border-primary bg-teal-50' : 'border-line bg-white'
              }`}
            >
              <div className="text-[12px] text-muted font-bold">{c.manual_bp_label}</div>
              <div className="text-[22px] font-bold">{bpVal || '—'}</div>
            </button>
          </div>
          <NumberPad
            value={numField === 'stage' ? stageVal : bpVal}
            onChange={numField === 'stage' ? setStageVal : setBpVal}
            allowSlash={numField === 'bp'}
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block font-bold text-[16px]">{c.manual_date_label}</label>
        <input
          type="date"
          value={nextDate}
          onChange={(e) => setNextDate(e.target.value)}
          className="w-full min-h-[56px] px-4 rounded-xl border-2 border-line text-[18px] font-bold"
        />
      </div>

      <div className="flex gap-3 pt-2">
        <BigButton className="flex-1" onClick={handleSubmit}>
          {c.fallback_continue}
        </BigButton>
        <BigButton variant="ghost" onClick={() => dispatch({ type: 'CANCEL' })}>
          {c.cancel}
        </BigButton>
      </div>
    </div>
  );
}

// ---- S3: Confirmation card + visual read-back + one-field voice/tap correction ----

function ConfirmCardView({
  lang,
  today,
  state,
  readbackText,
  isSpeaking,
  isListeningSub,
  isTranscribingSub,
  subMicHint,
  hasHindiVoice,
  micSupported,
  isOnline,
  showDebug,
  patients,
  allVisits,
  selectedPatientId,
  onSelectPatient,
  dispatch,
  onStartSubListen,
  onReplayReadback,
}: {
  lang: Lang;
  today: string;
  state: SessionState;
  readbackText: string;
  isSpeaking: boolean;
  isListeningSub: boolean;
  isTranscribingSub: boolean;
  subMicHint: string | null;
  hasHindiVoice: boolean;
  micSupported: boolean;
  isOnline: boolean;
  showDebug: boolean;
  patients: PatientProfile[];
  allVisits: VisitRecord[];
  selectedPatientId: string | null;
  onSelectPatient: (id: string | null) => void;
  dispatch: (e: SessionEvent) => void;
  onStartSubListen: () => void;
  onReplayReadback: () => void;
}) {
  const c = COPY[lang];
  const draft = state.draft!;
  const f = draft.fields;
  const [editValue, setEditValue] = useState('');
  const [editMeds, setEditMeds] = useState<string[]>([]);
  const [editVax, setEditVax] = useState<string[]>([]);
  const [simReply, setSimReply] = useState('');

  const matches = findMatchingPatients(f.patient_name, patients);
  const linkedPatient =
    (selectedPatientId ? matches.find((p) => p.id === selectedPatientId) : null) ??
    (matches.length === 1 ? matches[0] : null);
  const bpTrend = linkedPatient
    ? compareWithPreviousBp(linkedPatient, allVisits, f.bp_systolic, f.bp_diastolic, patients)
    : null;

  const toggleVaccineQuick = (code: string) => {
    const cur = f.vaccines_given ?? [];
    const next = cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code];
    dispatch({ type: 'PATCH_FIELD', field: 'vaccines_given', patch: { vaccines_given: next }, today });
  };
  const toggleMedQuick = (code: string) => {
    const cur = f.medicines_given;
    const next = cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code];
    dispatch({ type: 'PATCH_FIELD', field: 'medicines_given', patch: { medicines_given: next }, today });
  };

  const openEditor = (field: FieldKey) => {
    dispatch({ type: 'FOCUS_FIELD', field });
    if (field === 'patient_name') setEditValue(f.patient_name ?? '');
    else if (field === 'bp') setEditValue(f.bp_systolic != null && f.bp_diastolic != null ? `${f.bp_systolic}/${f.bp_diastolic}` : '');
    else if (field === 'pregnancy_month') setEditValue(f.pregnancy_month != null ? String(f.pregnancy_month) : '');
    else if (field === 'hbnc_day') setEditValue(f.hbnc_day != null ? String(f.hbnc_day) : '');
    else if (field === 'child_age_months') setEditValue(f.child_age_months != null ? String(f.child_age_months) : '');
    else if (field === 'temperature_c') setEditValue(f.temperature_c != null ? String(f.temperature_c) : '');
    else if (field === 'weight_kg') setEditValue(f.weight_kg != null ? String(f.weight_kg) : '');
    else if (field === 'hemoglobin_gdl') setEditValue(f.hemoglobin_gdl != null ? String(f.hemoglobin_gdl) : '');
    else if (field === 'ifa_tablets_count') setEditValue(f.ifa_tablets_count != null ? String(f.ifa_tablets_count) : '');
    else if (field === 'muac_cm') setEditValue(f.muac_cm != null ? String(f.muac_cm) : '');
    else if (field === 'next_visit_date') setEditValue(f.next_visit_date ?? today);
    else if (field === 'medicines_given') setEditMeds([...f.medicines_given]);
    else if (field === 'vaccines_given') setEditVax([...(f.vaccines_given ?? [])]);
    else if (field === 'advice') setEditValue(f.advice ?? '');
    else setEditValue('');
  };

  const applyInlineEdit = (field: FieldKey) => {
    let patch: Partial<VisitFields> | null = null;
    if (field === 'patient_name' && editValue.trim()) patch = { patient_name: editValue.trim() };
    else if (field === 'bp') {
      const [s, d] = editValue.split('/').map(Number);
      if (!Number.isNaN(s) && !Number.isNaN(d)) patch = { bp_systolic: s, bp_diastolic: d };
    } else if (field === 'pregnancy_month' && editValue) patch = { pregnancy_month: Number(editValue) };
    else if (field === 'hbnc_day' && editValue) patch = { hbnc_day: Number(editValue) as HbncDay };
    else if (field === 'child_age_months' && editValue) patch = { child_age_months: Number(editValue) };
    else if (field === 'temperature_c' && editValue) patch = { temperature_c: Number(editValue) };
    else if (field === 'weight_kg' && editValue) patch = { weight_kg: Number(editValue) };
    else if (field === 'hemoglobin_gdl' && editValue) patch = { hemoglobin_gdl: Number(editValue) };
    else if (field === 'ifa_tablets_count' && editValue) patch = { ifa_tablets_count: Number(editValue) };
    else if (field === 'muac_cm' && editValue) patch = { muac_cm: Number(editValue) };
    else if (field === 'next_visit_date' && editValue) patch = { next_visit_date: editValue };
    else if (field === 'medicines_given') patch = { medicines_given: editMeds };
    else if (field === 'vaccines_given') patch = { vaccines_given: editVax };
    else if (field === 'advice') patch = { advice: editValue.trim() || null };
    if (patch) dispatch({ type: 'PATCH_FIELD', field, patch, today });
    else dispatch({ type: 'FOCUS_FIELD', field: null });
  };

  // Build visible rows relevant to this visit
  const rows: Array<{ key: FieldKey; value: string | null }> = [
    { key: 'patient_name', value: f.patient_name },
    { key: 'visit_type', value: f.visit_type ? visitTypeLabel(f.visit_type, lang) : null },
  ];
  if (f.visit_type === 'ANC' || f.pregnancy_month != null) {
    rows.push({
      key: 'pregnancy_month',
      value:
        f.pregnancy_month != null
          ? f.pregnancy_month === 10
            ? lang === 'en'
              ? '10 (Post-term ⚠)'
              : '10 (तय तारीख़ पार ⚠)'
            : String(f.pregnancy_month)
          : null,
    });
  }
  if (f.special_pregnancy) {
    rows.push({ key: 'special_pregnancy', value: formatSpecialPregnancy(f.special_pregnancy, lang) });
  }
  if (f.visit_type === 'HBNC' || f.hbnc_day != null) {
    rows.push({ key: 'hbnc_day', value: f.hbnc_day != null ? String(f.hbnc_day) : null });
  }
  if (f.visit_type === 'HBYC' || f.child_age_months != null) {
    rows.push({ key: 'child_age_months', value: f.child_age_months != null ? `${f.child_age_months}` : null });
  }
  if (f.bp_systolic != null || f.bp_diastolic != null || f.visit_type === 'ANC' || draft.field_status.bp) {
    rows.push({
      key: 'bp',
      value: f.bp_systolic != null && f.bp_diastolic != null ? `${f.bp_systolic} / ${f.bp_diastolic}` : null,
    });
  }
  if (f.hemoglobin_gdl != null || draft.field_status.hemoglobin_gdl) {
    rows.push({ key: 'hemoglobin_gdl', value: f.hemoglobin_gdl != null ? `${f.hemoglobin_gdl} g/dL` : null });
  }
  if (f.temperature_c != null) rows.push({ key: 'temperature_c', value: `${f.temperature_c} °C` });
  if (f.weight_kg != null) rows.push({ key: 'weight_kg', value: `${f.weight_kg} kg` });
  if (f.muac_cm != null || draft.field_status.muac_cm) {
    rows.push({ key: 'muac_cm', value: f.muac_cm != null ? `${f.muac_cm} cm` : null });
  }
  if (f.fetal_movement) rows.push({ key: 'fetal_movement', value: formatFetalMovement(f.fetal_movement, lang) });
  if (f.breastfeeding_ok != null) rows.push({ key: 'breastfeeding_ok', value: formatBreastfeeding(f.breastfeeding_ok, lang) });
  if (f.cord_status) rows.push({ key: 'cord_status', value: formatCordStatus(f.cord_status, lang) });
  if (f.medicines_given.length > 0) {
    rows.push({ key: 'medicines_given', value: formatMedicines(f.medicines_given, lang) });
  }
  if (f.ifa_tablets_count != null) {
    rows.push({ key: 'ifa_tablets_count', value: `${f.ifa_tablets_count}` });
  }
  if ((f.vaccines_given?.length ?? 0) > 0) {
    rows.push({ key: 'vaccines_given', value: formatVaccines(f.vaccines_given, lang) });
  }
  if (f.advice) rows.push({ key: 'advice', value: f.advice });
  rows.push({
    key: 'next_visit_date',
    value: f.next_visit_date ? formatShortDate(f.next_visit_date, lang) : null,
  });

  return (
    <div className="space-y-4 py-2 pb-8">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => dispatch({ type: 'CANCEL' })}
          className="min-h-[48px] px-3 rounded-xl text-primary font-bold inline-flex items-center gap-1"
        >
          <BackIcon className="w-5 h-5" /> {c.back}
        </button>
        <h2 className="text-[22px] font-bold text-ink">{c.confirm_title}</h2>
        <button
          type="button"
          onClick={onReplayReadback}
          aria-label={c.repeat_audio}
          className="min-h-[48px] min-w-[48px] rounded-xl bg-surface border border-line flex items-center justify-center text-primary hover:bg-teal-50"
        >
          <SpeakerIcon className="w-6 h-6" />
        </button>
      </div>

      {/* Danger banner shown prominently */}
      <DangerBanner flags={draft.danger_flags} lang={lang} />

      {/* Duplicate-Name Disambiguation when 2+ women share this name in the village roster */}
      {matches.length >= 2 && (
        <div className="rounded-2xl bg-warnbg border-2 border-amber-500 p-4 space-y-2.5">
          <div className="font-bold text-[16px] text-warntext">
            {lang === 'hi'
              ? `गाँव में "${f.patient_name}" नाम की ${matches.length} महिलाएँ हैं — सही चुनें:`
              : lang === 'mr'
                ? `गावात "${f.patient_name}" नावाच्या ${matches.length} महिला आहेत — योग्य निवडा:`
                : lang === 'bn'
                  ? `গ্রামে "${f.patient_name}" নামে ${matches.length} জন আছেন — সঠিক জন বাছুন:`
                  : `${matches.length} patients named "${f.patient_name}" in village roster — pick one:`}
          </div>
          <div className="space-y-1.5">
            {matches.map((p) => {
              const active = selectedPatientId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPatient(p.id)}
                  className={`w-full min-h-[52px] px-3.5 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 ${
                    active ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-amber-300'
                  }`}
                >
                  <div>
                    <div className="font-bold text-[16px]">
                      {p.name} · {lang === 'en' ? 'W/o' : 'पति:'} {p.husband_or_guardian}
                    </div>
                    <div className={`text-[13px] ${active ? 'text-teal-100' : 'text-muted'}`}>
                      {p.hamlet} · {p.rch_id ?? 'No RCH ID'}
                    </div>
                  </div>
                  <span className="font-bold text-[15px]">{active ? '✓' : '○'}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onSelectPatient('__new__')}
              className={`w-full min-h-[44px] px-3 rounded-xl border text-[14px] font-bold ${
                selectedPatientId === '__new__'
                  ? 'bg-primary text-white border-primary'
                  : 'bg-white/80 text-warntext border-amber-400'
              }`}
            >
              + {lang === 'en' ? 'Add as new patient (pending ANM verify)' : 'नया मरीज़ जोड़ें (ANM सत्यापन बाकी)'}
            </button>
          </div>
          <p className="text-[13px] text-warntext font-semibold">
            🎤{' '}
            {lang === 'en'
              ? `Or say "${matches[0].husband_or_guardian.split(' ')[0]}", "${matches[1].husband_or_guardian.split(' ')[0]}", "first" or "second"`
              : `या बोलें: "${matches[0].husband_or_guardian.split(' ')[0]}", "${matches[1].husband_or_guardian.split(' ')[0]}", "पहली" या "दूसरी"`}
          </p>
        </div>
      )}

      {/* Longitudinal Patient Link + BP Trend Banner */}
      {linkedPatient && (
        <div className="rounded-xl bg-teal-50 border border-primary/40 px-3.5 py-2.5 text-[14px] space-y-1">
          <div className="font-bold text-primary flex items-center justify-between gap-2">
            <span>
              🪪 {linkedPatient.name} ({linkedPatient.husband_or_guardian} · {linkedPatient.hamlet})
            </span>
            <span className="text-[12px] font-mono">{linkedPatient.rch_id ?? 'NEW'}</span>
          </div>
          {bpTrend && (
            <div className={`font-bold text-[14px] ${bpTrend.direction === 'rising' ? 'text-dangertext' : 'text-ink'}`}>
              {lang === 'en' ? 'Previous BP' : 'पिछली विज़िट BP'}: {bpTrend.prevSys}/{bpTrend.prevDia} ({bpTrend.prevDate}) →{' '}
              {f.bp_systolic}/{f.bp_diastolic}{' '}
              {bpTrend.direction === 'rising' ? `(+${bpTrend.deltaSys} ↗)` : bpTrend.direction === 'falling' ? `(${bpTrend.deltaSys} ↘)` : '(→)'}
            </div>
          )}
        </div>
      )}

      {/* Visual spoken read-back cue (makes video & silent/no-Hindi-voice use crystal clear) */}
      {readbackText && (
        <div
          aria-live="polite"
          className={`rounded-2xl p-3.5 border-2 flex items-start gap-3 ${
            isSpeaking ? 'bg-teal-50 border-primary' : 'bg-surface border-line'
          }`}
        >
          <SpeakerIcon className={`w-6 h-6 shrink-0 mt-0.5 ${isSpeaking ? 'text-primary animate-pulse' : 'text-muted'}`} />
          <div className="space-y-1">
            {isSpeaking && <div className="text-[13px] font-bold text-primary">{c.reading_back}</div>}
            <p className="text-[16px] font-semibold text-ink leading-snug">“{readbackText}”</p>
            {lang === 'hi' && !hasHindiVoice && (
              <p className="text-[13px] text-warntext">{c.no_hindi_voice_note}</p>
            )}
          </div>
        </div>
      )}

      {/* Code-Mix & Phonetic Recovery Badge (shown when 2+ languages/dialects or fuzzy/phonetic repairs were understood) */}
      {((draft.detected_languages && draft.detected_languages.length >= 2) ||
        (draft.codemix_resolutions && draft.codemix_resolutions.length > 0)) && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-300 px-3.5 py-2.5 text-[13.5px] text-indigo-950 space-y-1.5">
          <div className="font-bold flex flex-wrap items-center gap-1.5">
            <span>
              🌐 {lang === 'en' ? 'Code-Mix understood:' : 'मिश्रित भाषा/बोली समझी गई:'}
            </span>
            {(draft.detected_languages ?? []).map((l) => (
              <span key={l} className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-[12px] font-bold">
                {l}
              </span>
            ))}
          </div>
          {draft.codemix_resolutions && draft.codemix_resolutions.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[12px]">
              {draft.codemix_resolutions.map((r, i) => (
                <span key={`${r.raw}-${i}`} className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-semibold">
                  “{r.raw}” → {r.resolved} ({r.method})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Structured fields */}
      <div className="space-y-2">
        {rows.map((row) => (
          <FieldRow
            key={row.key}
            label={FIELD_LABELS[lang][row.key]}
            value={row.value}
            status={draft.field_status[row.key]}
            missingText={c.missing_placeholder}
            uncertainBadge={c.uncertain_badge}
            highlighted={
              state.lastChangedFields.includes(row.key) ||
              state.lastChangedField === row.key ||
              state.focusedField === row.key
            }
            onClick={() => openEditor(row.key)}
          />
        ))}
      </div>

      {/* 1-Tap MoHFW Clinical Quick-Checks (fast tap to record key ASHA questions) */}
      {(f.visit_type === 'ANC' || f.visit_type === 'HBNC' || f.visit_type === 'HBYC') && (
        <div className="rounded-2xl bg-surface border border-line p-3 space-y-2">
          <div className="text-[12px] font-bold text-muted uppercase">
            📋{' '}
            {lang === 'en'
              ? `Quick ${f.visit_type} Clinical Checks (1-tap)`
              : `त्वरित ${f.visit_type} जाँच (1-टैप में दर्ज करें)`}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {f.visit_type === 'ANC' && (
              <>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'fetal_movement', patch: { fetal_movement: 'normal' }, today })}
                  className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                    f.fetal_movement === 'normal' ? 'bg-success text-white border-success' : 'bg-white text-ink border-line'
                  }`}
                >
                  ✓ {lang === 'en' ? 'Movement OK' : 'हरकत ठीक'}
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'fetal_movement', patch: { fetal_movement: 'reduced' }, today })}
                  className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                    f.fetal_movement === 'reduced' ? 'bg-red-700 text-white border-red-700' : 'bg-white text-dangertext border-red-300'
                  }`}
                >
                  ⚠ {lang === 'en' ? 'Movement low' : 'हरकत कम'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'PATCH_FIELD',
                      field: 'special_pregnancy',
                      patch: { special_pregnancy: f.special_pregnancy === 'premature' ? null : 'premature' },
                      today,
                    })
                  }
                  className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                    f.special_pregnancy === 'premature'
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-white text-dangertext border-red-300'
                  }`}
                >
                  ⚠ {lang === 'en' ? 'Premature / Preterm' : 'प्रीमेच्योर / समय से पहले'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'PATCH_FIELD',
                      field: 'pregnancy_month',
                      patch:
                        f.pregnancy_month === 10
                          ? { pregnancy_month: 9, special_pregnancy: null }
                          : { pregnancy_month: 10, special_pregnancy: 'post_term' },
                      today,
                    })
                  }
                  className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                    f.pregnancy_month === 10 || f.special_pregnancy === 'post_term'
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-white text-dangertext border-red-300'
                  }`}
                >
                  ⚠ {lang === 'en' ? '10th Mo / Post-term' : '10वाँ महीना (तारीख़ पार)'}
                </button>
                {(['td_1', 'td_2'] as const).map((vx) => {
                  const active = (f.vaccines_given ?? []).includes(vx);
                  return (
                    <button
                      key={vx}
                      type="button"
                      onClick={() => toggleVaccineQuick(vx)}
                      className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                        active ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                      }`}
                    >
                      💉 {vaccineLabel(vx, lang)}
                    </button>
                  );
                })}
              </>
            )}
            {f.visit_type === 'HBNC' && (
              <>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'breastfeeding_ok', patch: { breastfeeding_ok: true }, today })}
                  className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                    f.breastfeeding_ok === true ? 'bg-success text-white border-success' : 'bg-white text-ink border-line'
                  }`}
                >
                  ✓ {lang === 'en' ? 'Feeding OK' : 'दूध ठीक'}
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'breastfeeding_ok', patch: { breastfeeding_ok: false }, today })}
                  className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                    f.breastfeeding_ok === false ? 'bg-red-700 text-white border-red-700' : 'bg-white text-dangertext border-red-300'
                  }`}
                >
                  ⚠ {lang === 'en' ? 'Not feeding' : 'दूध नहीं'}
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'cord_status', patch: { cord_status: 'clean' }, today })}
                  className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                    f.cord_status === 'clean' ? 'bg-success text-white border-success' : 'bg-white text-ink border-line'
                  }`}
                >
                  ✓ {lang === 'en' ? 'Cord dry/clean' : 'नाभि साफ़'}
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'cord_status', patch: { cord_status: 'infected' }, today })}
                  className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                    f.cord_status === 'infected' ? 'bg-red-700 text-white border-red-700' : 'bg-white text-dangertext border-red-300'
                  }`}
                >
                  ⚠ {lang === 'en' ? 'Cord pus/red' : 'नाभि मवाद'}
                </button>
                {(['bcg', 'opv'] as const).map((vx) => {
                  const active = (f.vaccines_given ?? []).includes(vx);
                  return (
                    <button
                      key={vx}
                      type="button"
                      onClick={() => toggleVaccineQuick(vx)}
                      className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                        active ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                      }`}
                    >
                      💉 {vaccineLabel(vx, lang)}
                    </button>
                  );
                })}
              </>
            )}
            {f.visit_type === 'HBYC' && (
              <>
                {(['penta', 'mr', 'opv'] as const).map((vx) => {
                  const active = (f.vaccines_given ?? []).includes(vx);
                  return (
                    <button
                      key={vx}
                      type="button"
                      onClick={() => toggleVaccineQuick(vx)}
                      className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                        active ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                      }`}
                    >
                      💉 {vaccineLabel(vx, lang)}
                    </button>
                  );
                })}
                {(['ors', 'zinc'] as const).map((med) => {
                  const active = f.medicines_given.includes(med);
                  return (
                    <button
                      key={med}
                      type="button"
                      onClick={() => toggleMedQuick(med)}
                      className={`min-h-[38px] px-2.5 rounded-full text-[13px] font-bold border ${
                        active ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                      }`}
                    >
                      💊 {medicineLabel(med, lang)}
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}

      {/* Quick + Add pills for optional fields not yet present */}
      {(['hemoglobin_gdl', 'ifa_tablets_count', 'vaccines_given', 'muac_cm', 'medicines_given', 'weight_kg', 'temperature_c', 'advice'] as FieldKey[]).some(
        (k) => !rows.some((r) => r.key === k),
      ) && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="text-[13px] font-bold text-muted">{c.add_optional}</span>
          {(
            (f.visit_type === 'ANC'
              ? ['hemoglobin_gdl', 'ifa_tablets_count', 'vaccines_given', 'weight_kg', 'medicines_given', 'advice']
              : f.visit_type === 'HBYC'
                ? ['muac_cm', 'vaccines_given', 'medicines_given', 'weight_kg', 'temperature_c', 'advice']
                : ['vaccines_given', 'weight_kg', 'temperature_c', 'medicines_given', 'advice']) as FieldKey[]
          )
            .filter((k) => !rows.some((r) => r.key === k))
            .map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => openEditor(k)}
                className="min-h-[38px] px-3 py-1 rounded-full bg-surface hover:bg-teal-50 border border-line text-[13px] font-bold text-primary"
              >
                + {FIELD_LABELS[lang][k]}
              </button>
            ))}
        </div>
      )}
      <p className="text-[14px] text-muted text-center">{c.tap_to_correct}</p>

      {/* Inline editor when a row is tapped */}
      {state.focusedField && (
        <div className="rounded-2xl bg-teal-50 border-2 border-primary p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[17px] text-primary">
              {FIELD_LABELS[lang][state.focusedField]}
            </span>
            <button
              type="button"
              onClick={() => dispatch({ type: 'FOCUS_FIELD', field: null })}
              className="text-[14px] font-bold text-muted px-2 py-1"
            >
              ✕
            </button>
          </div>
          {state.focusedField === 'visit_type' ? (
            <div className="grid grid-cols-2 gap-2">
              {(['ANC', 'HBNC', 'HBYC', 'OTHER'] as VisitType[]).map((vt) => (
                <BigButton
                  key={vt}
                  variant="secondary"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'visit_type', patch: { visit_type: vt }, today })}
                >
                  {visitTypeLabel(vt, lang)}
                </BigButton>
              ))}
            </div>
          ) : state.focusedField === 'pregnancy_month' ? (
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'PATCH_FIELD',
                      field: 'pregnancy_month',
                      patch: { pregnancy_month: m, ...(f.special_pregnancy === 'post_term' ? { special_pregnancy: null } : {}) },
                      today,
                    })
                  }
                  className="min-h-[52px] rounded-xl bg-white border-2 border-primary font-bold text-[19px]"
                >
                  {m}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  dispatch({
                    type: 'PATCH_FIELD',
                    field: 'pregnancy_month',
                    patch: { pregnancy_month: 10, special_pregnancy: 'post_term' },
                    today,
                  })
                }
                className="min-h-[52px] rounded-xl bg-dangerbg border-2 border-red-600 font-bold text-[15px] text-dangertext"
              >
                10 ⚠
              </button>
            </div>
          ) : state.focusedField === 'special_pregnancy' ? (
            <div className="grid grid-cols-1 gap-2">
              <BigButton
                variant="danger"
                onClick={() =>
                  dispatch({ type: 'PATCH_FIELD', field: 'special_pregnancy', patch: { special_pregnancy: 'premature' }, today })
                }
              >
                {formatSpecialPregnancy('premature', lang)}
              </BigButton>
              <BigButton
                variant="danger"
                onClick={() =>
                  dispatch({
                    type: 'PATCH_FIELD',
                    field: 'special_pregnancy',
                    patch: { pregnancy_month: 10, special_pregnancy: 'post_term' },
                    today,
                  })
                }
              >
                {formatSpecialPregnancy('post_term', lang)}
              </BigButton>
              <BigButton
                variant="ghost"
                onClick={() =>
                  dispatch({ type: 'PATCH_FIELD', field: 'special_pregnancy', patch: { special_pregnancy: null }, today })
                }
              >
                {lang === 'en' ? 'Clear special case' : 'सामान्य स्थिति (हटाएँ)'}
              </BigButton>
            </div>
          ) : state.focusedField === 'hbnc_day' ? (
            <div className="grid grid-cols-4 gap-2">
              {HBNC_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'hbnc_day', patch: { hbnc_day: d as HbncDay }, today })}
                  className="min-h-[52px] rounded-xl bg-white border-2 border-primary font-bold text-[19px]"
                >
                  {d}
                </button>
              ))}
            </div>
          ) : state.focusedField === 'medicines_given' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {ALL_MEDICINES.map((med) => {
                  const active = editMeds.includes(med);
                  return (
                    <button
                      key={med}
                      type="button"
                      onClick={() =>
                        setEditMeds((prev) => (prev.includes(med) ? prev.filter((x) => x !== med) : [...prev, med]))
                      }
                      className={`min-h-[48px] px-3.5 py-2 rounded-xl border-2 font-bold text-[15px] ${
                        active ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {medicineLabel(med, lang)}
                    </button>
                  );
                })}
              </div>
              <BigButton className="w-full" onClick={() => applyInlineEdit('medicines_given')}>
                {c.done}
              </BigButton>
            </div>
          ) : state.focusedField === 'vaccines_given' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {ALL_VACCINES.map((vx) => {
                  const active = editVax.includes(vx);
                  return (
                    <button
                      key={vx}
                      type="button"
                      onClick={() =>
                        setEditVax((prev) => (prev.includes(vx) ? prev.filter((x) => x !== vx) : [...prev, vx]))
                      }
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl border-2 font-bold text-[14px] ${
                        active ? 'bg-primary text-white border-primary' : 'bg-white text-ink border-line'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {vaccineLabel(vx, lang)}
                    </button>
                  );
                })}
              </div>
              <BigButton className="w-full" onClick={() => applyInlineEdit('vaccines_given')}>
                {c.done}
              </BigButton>
            </div>
          ) : state.focusedField === 'fetal_movement' ? (
            <div className="grid grid-cols-2 gap-2">
              <BigButton
                variant="secondary"
                onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'fetal_movement', patch: { fetal_movement: 'normal' }, today })}
              >
                ✓ {formatFetalMovement('normal', lang)}
              </BigButton>
              <BigButton
                variant="danger"
                onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'fetal_movement', patch: { fetal_movement: 'reduced' }, today })}
              >
                {formatFetalMovement('reduced', lang)}
              </BigButton>
            </div>
          ) : state.focusedField === 'breastfeeding_ok' ? (
            <div className="grid grid-cols-2 gap-2">
              <BigButton
                variant="secondary"
                onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'breastfeeding_ok', patch: { breastfeeding_ok: true }, today })}
              >
                ✓ {formatBreastfeeding(true, lang)}
              </BigButton>
              <BigButton
                variant="danger"
                onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'breastfeeding_ok', patch: { breastfeeding_ok: false }, today })}
              >
                {formatBreastfeeding(false, lang)}
              </BigButton>
            </div>
          ) : state.focusedField === 'cord_status' ? (
            <div className="grid grid-cols-2 gap-2">
              <BigButton
                variant="secondary"
                onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'cord_status', patch: { cord_status: 'clean' }, today })}
              >
                ✓ {formatCordStatus('clean', lang)}
              </BigButton>
              <BigButton
                variant="danger"
                onClick={() => dispatch({ type: 'PATCH_FIELD', field: 'cord_status', patch: { cord_status: 'infected' }, today })}
              >
                {formatCordStatus('infected', lang)}
              </BigButton>
            </div>
          ) : state.focusedField === 'next_visit_date' ? (
            <div className="flex gap-2">
              <input
                type="date"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                className="flex-1 min-h-[52px] px-3 rounded-xl border border-line bg-white text-[18px]"
              />
              <BigButton onClick={() => applyInlineEdit('next_visit_date')}>{c.done}</BigButton>
            </div>
          ) : ['bp', 'pregnancy_month', 'child_age_months', 'temperature_c', 'weight_kg', 'hemoglobin_gdl', 'ifa_tablets_count', 'muac_cm'].includes(state.focusedField) ? (
            <div className="space-y-2">
              <div className="min-h-[48px] px-3 py-2 rounded-xl bg-white border border-line text-[22px] font-bold text-center">
                {editValue || '—'}
              </div>
              <NumberPad
                value={editValue}
                onChange={setEditValue}
                allowSlash={state.focusedField === 'bp'}
                allowDot={['temperature_c', 'weight_kg', 'hemoglobin_gdl', 'muac_cm'].includes(state.focusedField)}
              />
              <BigButton className="w-full" onClick={() => applyInlineEdit(state.focusedField!)}>
                {c.done}
              </BigButton>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                className="flex-1 min-h-[52px] px-3 rounded-xl border border-line bg-white text-[18px]"
              />
              <BigButton onClick={() => applyInlineEdit(state.focusedField!)}>{c.done}</BigButton>
            </div>
          )}
        </div>
      )}

      {/* Confirmation prompt + big Yes / No buttons */}
      <div className="rounded-2xl bg-surface border border-line p-4 space-y-3 text-center">
        <p className="text-[22px] font-bold text-ink">{c.confirm_q}</p>

        {state.notice === 'ask_correction' && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-teal-50 text-ink border-2 border-primary p-3 space-y-2 text-left"
          >
            <p className="text-[15px] font-bold text-primary">✏️ {c.ask_correction_banner}</p>
            <button
              type="button"
              onClick={() => dispatch({ type: 'CANCEL' })}
              className="min-h-[40px] px-3 rounded-lg bg-white border border-line text-[13px] font-bold text-dangertext hover:bg-dangerbg"
            >
              🗑️ {c.discard_redo}
            </button>
          </div>
        )}

        {state.notice === 'confirm_unclear' && (
          <p className="text-[15px] font-semibold text-warntext bg-warnbg px-3 py-1.5 rounded-xl border border-amber-400">
            {c.confirm_unclear}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <BigButton variant="primary" onClick={() => dispatch({ type: 'CONFIRM_YES' })}>
            <CheckIcon className="w-6 h-6" /> {c.yes}
          </BigButton>
          <BigButton variant="secondary" onClick={() => dispatch({ type: 'CONFIRM_NO' })}>
            {c.no}
          </BigButton>
        </div>

        <button
          type="button"
          disabled={!micSupported || !isOnline || isTranscribingSub}
          onClick={onStartSubListen}
          className={`w-full min-h-[56px] px-4 py-2 rounded-xl border-2 font-bold text-[16px] inline-flex items-center justify-center gap-2 disabled:opacity-50 ${
            isListeningSub
              ? 'bg-red-700 text-white border-red-700'
              : 'bg-white text-primary border-primary hover:bg-teal-50'
          }`}
        >
          <MicIcon className="w-5 h-5" />
          {isTranscribingSub ? c.mic_transcribing : isListeningSub ? c.listening_confirm : c.speak_one_change}
        </button>

        {subMicHint && !isListeningSub && (
          <p role="status" className="text-[14px] font-semibold text-warntext bg-warnbg px-3 py-1.5 rounded-xl border border-amber-400">
            {subMicHint}
          </p>
        )}

        {/* Keyboard voice-reply tester (for evaluators testing "nahin, 140", "Suresh", or "haan" without a mic) */}
        <form
          className="pt-2 border-t border-line flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!simReply.trim()) return;
            const trimmed = simReply.trim();
            if (matches.length >= 2) {
              const picked = matchPatientDisambiguationByVoice(trimmed, matches);
              if (picked) {
                onSelectPatient(picked === '__new__' ? '__new__' : picked.id);
                setSimReply('');
                return;
              }
            }
            dispatch({ type: 'CONFIRM_VOICE_RESPONSE', transcript: trimmed, today });
            setSimReply('');
          }}
        >
          <input
            type="text"
            value={simReply}
            onChange={(e) => setSimReply(e.target.value)}
            placeholder={c.type_voice_placeholder}
            aria-label={c.type_voice_sim}
            className="flex-1 min-h-[48px] px-3 rounded-xl bg-white border border-line text-[15px]"
          />
          <button
            type="submit"
            className="min-h-[48px] px-4 rounded-xl bg-white border border-primary text-primary font-bold text-[15px]"
          >
            {c.send}
          </button>
        </form>
      </div>

      {showDebug && <DebugPanel transcript={state.transcript} confidence={state.confidence} draft={draft} />}
    </div>
  );
}
