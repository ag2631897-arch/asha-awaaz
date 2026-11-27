// S10: Settings — 4 Indian languages, DPDP-compliant Indic STT adapter, sample phrases,
// live human audio WER benchmark, voice test, optional LLM status, debug panel, about.

import { Suspense, lazy, useState } from 'react';
import type { Lang } from '../core/types';
import type { VoiceStatus } from '../speech/synthesis';
import type { SpeechProviderMode } from '../speech/adapter';
import type { HealthInfo } from '../services/extractClient';
import { COPY, LANG_OPTIONS } from '../app/i18n';
import { BigButton, StatusBadge } from '../components/Common';
import { SpeakerIcon } from '../components/Icons';
import samples from '../data/samples.json';
import regional from '../data/regional-packs.json';

const LiveBenchPanel = lazy(() =>
  import('../components/LiveBenchPanel').then((m) => ({ default: m.LiveBenchPanel })),
);

interface SampleItem {
  id: string;
  tag_hi: string;
  tag_en: string;
  transcript: string;
  confidence: number;
}

export function SettingsScreen({
  lang,
  onLangChange,
  voiceStatus,
  health,
  speechMode,
  onSpeechModeChange,
  useLlm,
  onToggleLlm,
  showDebug,
  onToggleDebug,
  handsFree,
  onToggleHandsFree,
  storageFallback,
  onVoiceTest,
  onSampleSelect,
  onResetDemo,
}: {
  lang: Lang;
  onLangChange: (l: Lang) => void;
  voiceStatus: VoiceStatus;
  health: HealthInfo;
  speechMode: SpeechProviderMode;
  onSpeechModeChange: (m: SpeechProviderMode) => void;
  useLlm: boolean;
  onToggleLlm: (v: boolean) => void;
  showDebug: boolean;
  onToggleDebug: (v: boolean) => void;
  handsFree: boolean;
  onToggleHandsFree: (v: boolean) => void;
  storageFallback: boolean;
  onVoiceTest: () => void;
  onSampleSelect: (transcript: string, confidence: number) => void;
  onResetDemo: () => Promise<void>;
}) {
  const c = COPY[lang];
  const [resetMsg, setResetMsg] = useState(false);

  return (
    <div className="space-y-5 pb-8">
      <h2 className="text-[24px] font-bold">{c.settings_title}</h2>

      {storageFallback && (
        <div className="rounded-xl bg-warnbg text-warntext border border-amber-400 p-3 text-[15px] font-semibold">
          {c.storage_fallback_warn}
        </div>
      )}

      {/* 4 Indian Languages + Data-Driven Regional Roadmap */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[18px] font-bold">{c.language_label}</h3>
          <StatusBadge tone="success">4 Active</StatusBadge>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {LANG_OPTIONS.map((opt) => (
            <BigButton
              key={opt.code}
              variant={lang === opt.code ? 'primary' : 'secondary'}
              onClick={() => onLangChange(opt.code)}
            >
              {opt.label}
            </BigButton>
          ))}
        </div>
        <div className="rounded-xl bg-surface border border-line p-3 text-[12.5px] text-muted space-y-1">
          <div className="font-bold text-ink">Parser Coverage (Pan-India Rural Dialects &amp; Scripts):</div>
          {(regional.parser_languages_and_dialects as string[]).map((line) => (
            <div key={line}>• {line}</div>
          ))}
        </div>
      </section>

      {/* DPDP-Compliant / Browser-Independent Indic STT Adapter */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[18px] font-bold">
            {lang === 'en' ? 'Speech Adapter (DPDP Indic STT)' : 'स्पीच एडाप्टर (DPDP Indic STT)'}
          </h3>
          <StatusBadge tone={health.stt_configured ? 'success' : 'neutral'}>
            {health.stt_configured ? `${health.stt_provider} (${health.stt_residency})` : 'Web Speech (keyless)'}
          </StatusBadge>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['auto', 'Auto'],
              ['web-speech', 'Web Speech'],
              ['server-stt', 'DPDP Server STT'],
            ] as Array<[SpeechProviderMode, string]>
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              disabled={mode === 'server-stt' && !health.stt_configured}
              onClick={() => onSpeechModeChange(mode)}
              className={`min-h-[48px] px-2 rounded-xl border-2 text-[13px] font-bold disabled:opacity-45 ${
                speechMode === mode ? 'bg-primary text-white border-primary' : 'bg-surface text-ink border-line'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {!health.stt_configured ? (
          <p className="text-[13px] text-warntext bg-warnbg px-3 py-2 rounded-xl border border-amber-400">
            <strong>Server STT key not set</strong> — default uses keyless Chrome Web Speech. Set{' '}
            <code>STT_PROVIDER</code> (<code>sarvam</code> / <code>whisper</code> / <code>on-prem</code>) &amp;{' '}
            <code>STT_BASE_URL</code> in <code>.env</code> to enable browser-independent MediaRecorder →{' '}
            <code>POST /api/transcribe</code> (DPDP Act 2023 India-resident / on-prem audio).
          </p>
        ) : (
          <p className="text-[13px] text-success font-semibold">
            ✓ Connected to {health.stt_provider} ({health.stt_residency}) — works across Chrome, Firefox, Safari &amp; Brave.
          </p>
        )}
      </section>

      {/* Hands-free voice loop */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-2">
        <h3 className="text-[18px] font-bold">{c.hands_free_section}</h3>
        <label className="flex items-center justify-between gap-3 min-h-[48px] cursor-pointer">
          <span className="text-[16px]">{c.hands_free_toggle}</span>
          <input
            type="checkbox"
            checked={handsFree}
            onChange={(e) => onToggleHandsFree(e.target.checked)}
            className="w-6 h-6 accent-primary shrink-0"
          />
        </label>
      </section>

      {/* Live Human Audio & WER Benchmark Kit */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <div>
          <h3 className="text-[18px] font-bold">
            {lang === 'en' ? 'Live Human Audio & WER Benchmark' : 'लाइव ऑडियो व WER बेंचमार्क टूल'}
          </h3>
          <p className="text-[13px] text-muted">
            {lang === 'en'
              ? 'Test with 3–5 real speakers (accents + fan/street noise) to measure real spoken WER % & confirmation time (< 30 s).'
              : '3–5 लोगों की असली आवाज़ (शोर/बोली के साथ) पर WER % और समय (< 30 सेकंड) मापें और JSON डाउनलोड करें।'}
          </p>
        </div>
        <Suspense fallback={<p className="text-[14px] text-muted">Loading benchmark tool…</p>}>
          <LiveBenchPanel lang={lang} speechMode={speechMode} sttConfigured={health.stt_configured} />
        </Suspense>
      </section>

      {/* Sample phrases */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <div>
          <h3 className="text-[18px] font-bold">{c.sample_section}</h3>
          <p className="text-[14px] text-muted">{c.sample_desc}</p>
        </div>
        <div className="space-y-2">
          {(samples as SampleItem[]).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSampleSelect(s.transcript, s.confidence)}
              className="w-full min-h-[56px] p-3 rounded-xl bg-surface hover:bg-teal-50 border border-line text-left"
            >
              <div className="text-[14px] font-bold text-primary">
                {s.id} · {lang === 'en' ? s.tag_en : s.tag_hi}
              </div>
              <div className="text-[15px] text-ink mt-0.5">“{s.transcript}”</div>
            </button>
          ))}
        </div>
      </section>

      {/* Voice test */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[18px] font-bold">{c.voice_test_section}</h3>
          <StatusBadge tone={voiceStatus.hasHindiVoice ? 'success' : 'warn'}>
            {voiceStatus.hasHindiVoice ? c.voice_hi_ok : 'Visual'}
          </StatusBadge>
        </div>
        <p className="text-[14px] text-muted">
          {voiceStatus.hasHindiVoice
            ? `${voiceStatus.hindiVoiceName} (${voiceStatus.totalVoices} voices)`
            : c.voice_hi_missing}
        </p>
        <BigButton variant="secondary" className="w-full" onClick={onVoiceTest}>
          <SpeakerIcon className="w-5 h-5" /> {c.voice_test_btn}
        </BigButton>
      </section>

      {/* Optional LLM extraction (FR-61: shows "key not set" when keyless) */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[18px] font-bold">{c.llm_section}</h3>
          <StatusBadge tone={health.llm_configured ? 'success' : 'neutral'}>
            {health.llm_configured ? 'ON' : 'key not set'}
          </StatusBadge>
        </div>
        {!health.llm_configured ? (
          <p className="text-[15px] text-warntext bg-warnbg px-3 py-2 rounded-xl border border-amber-400 font-semibold">
            {c.key_not_set}
          </p>
        ) : (
          <label className="flex items-center justify-between min-h-[48px] cursor-pointer">
            <span className="text-[16px]">{c.llm_toggle}</span>
            <input
              type="checkbox"
              checked={useLlm}
              onChange={(e) => onToggleLlm(e.target.checked)}
              className="w-6 h-6 accent-primary"
            />
          </label>
        )}
      </section>

      {/* Debug panel toggle + Demo reset */}
      <section className="rounded-2xl bg-white border border-line p-4 space-y-3">
        <h3 className="text-[18px] font-bold">{c.debug_section}</h3>
        <label className="flex items-center justify-between min-h-[48px] cursor-pointer">
          <span className="text-[16px]">{c.debug_toggle}</span>
          <input
            type="checkbox"
            checked={showDebug}
            onChange={(e) => onToggleDebug(e.target.checked)}
            className="w-6 h-6 accent-primary"
          />
        </label>
        <BigButton
          variant="ghost"
          className="w-full"
          onClick={async () => {
            await onResetDemo();
            setResetMsg(true);
            setTimeout(() => setResetMsg(false), 2500);
          }}
        >
          {c.reset_demo}
        </BigButton>
        {resetMsg && <p className="text-[14px] font-bold text-success text-center">{c.reset_done}</p>}
      </section>

      {/* About & honesty notes */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-2 text-[14px] text-muted">
        <h3 className="text-[17px] font-bold text-ink">{c.about_section}</h3>
        <p>{c.about_text}</p>
        <p>{c.privacy_note}</p>
        <p className="font-semibold text-ink">{c.not_medical_advice}</p>
      </section>
    </div>
  );
}
