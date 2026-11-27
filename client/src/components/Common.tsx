// Shared accessible UI components (UI/UX §6 & §7).
// All interactive buttons are >= 56px tall; states always pair colour with an icon and text.

import type { ReactNode } from 'react';
import type { FieldStatus, Lang, ParseResult } from '../core/types';
import { COPY, dangerMessage, formatDangerTags } from '../app/i18n';
import { AlertIcon, CheckIcon, MicIcon, StopIcon } from './Icons';

export function BigButton({
  children,
  onClick,
  variant = 'primary',
  disabled = false,
  className = '',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}) {
  const styles: Record<string, string> = {
    primary: 'bg-primary text-white hover:bg-primary-dark border-2 border-primary',
    secondary: 'bg-white text-ink hover:bg-surface border-2 border-primary',
    danger: 'bg-dangerbg text-dangertext hover:bg-red-200 border-2 border-red-800',
    ghost: 'bg-surface text-ink hover:bg-slate-200 border border-line',
  };
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[56px] px-5 py-3 rounded-2xl font-bold text-[19px] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${styles[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function MicButton({
  state,
  onClick,
  label,
  size = 120,
}: {
  state: 'idle' | 'listening' | 'disabled';
  onClick: () => void;
  label: string;
  size?: number;
}) {
  const isListening = state === 'listening';
  return (
    <div className="relative inline-flex items-center justify-center">
      {isListening && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-primary/30 animate-pulsering pointer-events-none"
        />
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={state === 'disabled'}
        aria-label={label}
        style={{ width: size, height: size }}
        className={`relative rounded-full shadow-lg flex items-center justify-center transition-transform active:scale-95 disabled:opacity-50 ${
          isListening
            ? 'bg-red-700 text-white ring-4 ring-red-200'
            : 'bg-primary text-white hover:bg-primary-dark ring-4 ring-teal-100'
        }`}
      >
        {isListening ? <StopIcon className="w-12 h-12" /> : <MicIcon className="w-14 h-14" />}
      </button>
    </div>
  );
}

export function StatusBadge({
  tone,
  children,
}: {
  tone: 'warn' | 'danger' | 'success' | 'neutral';
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    warn: 'bg-warnbg text-warntext border-amber-400',
    danger: 'bg-dangerbg text-dangertext border-red-400',
    success: 'bg-emerald-50 text-success border-emerald-300',
    neutral: 'bg-surface text-muted border-line',
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[13px] font-bold border ${styles[tone]}`}>
      {children}
    </span>
  );
}

export function DangerBanner({ flags, lang }: { flags: string[]; lang: Lang }) {
  if (!flags.length) return null;
  const c = COPY[lang];
  const tags = formatDangerTags(flags, lang);
  return (
    <div
      role="alert"
      className="rounded-2xl bg-dangerbg text-dangertext border-2 border-red-700 p-4 flex items-start gap-3"
    >
      <AlertIcon className="w-7 h-7 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p className="font-bold text-[19px] leading-snug">{dangerMessage(flags, lang)}</p>
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span key={t} className="px-2 py-0.5 rounded-md bg-white/80 text-dangertext text-[14px] font-semibold border border-red-300">
              {t}
            </span>
          ))}
        </div>
        <p className="text-[13px] opacity-90">{c.not_medical_advice}</p>
      </div>
    </div>
  );
}

export function FieldRow({
  label,
  value,
  status,
  missingText,
  uncertainBadge,
  highlighted = false,
  onClick,
}: {
  label: string;
  value: string | null;
  status: FieldStatus | undefined;
  missingText: string;
  uncertainBadge: string;
  highlighted?: boolean;
  onClick?: () => void;
}) {
  const isWarn = status === 'missing' || status === 'uncertain' || !value;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full min-h-[60px] px-4 py-3 rounded-xl border-2 text-left flex items-center justify-between gap-3 transition-colors ${
        highlighted
          ? 'border-primary bg-teal-50'
          : isWarn
            ? 'border-amber-400 bg-warnbg text-warntext'
            : 'border-line bg-white hover:bg-surface'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          aria-hidden="true"
          className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center font-bold text-[16px] ${
            isWarn ? 'bg-amber-600 text-white' : 'bg-success text-white'
          }`}
        >
          {isWarn ? '!' : <CheckIcon className="w-5 h-5" />}
        </span>
        <div className="min-w-0">
          <div className="text-[14px] font-semibold text-muted flex items-center gap-2">
            <span>{label}</span>
            {status === 'uncertain' && (
              <span className="px-1.5 py-0.2 rounded bg-amber-200 text-warntext text-[12px] font-bold">
                {uncertainBadge}
              </span>
            )}
          </div>
          <div className={`text-[21px] font-bold truncate ${isWarn ? 'text-warntext' : 'text-ink'}`}>
            {value || missingText}
          </div>
        </div>
      </div>
      <span className="text-[13px] font-semibold text-primary shrink-0">✎</span>
    </button>
  );
}

export function NumberPad({
  value,
  onChange,
  allowSlash = false,
  allowDot = false,
}: {
  value: string;
  onChange: (next: string) => void;
  allowSlash?: boolean;
  allowDot?: boolean;
}) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', allowSlash ? '/' : allowDot ? '.' : '', '0', '⌫'];
  const tap = (k: string) => {
    if (!k) return;
    if (k === '⌫') onChange(value.slice(0, -1));
    else if (k === '/' && value.includes('/')) return;
    else if (k === '.' && value.includes('.')) return;
    else if (value.length < 10) onChange(value + k);
  };
  return (
    <div className="grid grid-cols-3 gap-2">
      {keys.map((k, idx) =>
        k ? (
          <button
            key={k}
            type="button"
            onClick={() => tap(k)}
            className="h-16 rounded-xl bg-surface hover:bg-slate-200 active:bg-slate-300 border border-line text-[24px] font-bold text-ink"
          >
            {k}
          </button>
        ) : (
          <div key={`empty-${idx}`} />
        ),
      )}
    </div>
  );
}

export function DebugPanel({
  transcript,
  confidence,
  draft,
}: {
  transcript: string;
  confidence: number | null;
  draft: ParseResult | null;
}) {
  return (
    <details className="no-print rounded-xl border border-slate-400 bg-slate-900 text-slate-100 p-3 text-[13px] font-mono" open>
      <summary className="cursor-pointer font-bold text-teal-300 select-none">
        Debug · source={draft?.parser_source ?? '—'} · conf={confidence != null ? confidence.toFixed(2) : 'n/a'}
      </summary>
      <div className="mt-2 space-y-2 overflow-x-auto">
        <div>
          <span className="text-slate-400">transcript: </span>
          <span className="text-white">{transcript || '(empty)'}</span>
        </div>
        {draft && (
          <pre className="whitespace-pre-wrap break-words text-[12px] text-emerald-200 bg-slate-950 p-2 rounded">
            {JSON.stringify(
              {
                fields: draft.fields,
                missing_fields: draft.missing_fields,
                danger_flags: draft.danger_flags,
                field_status: draft.field_status,
                detected_languages: draft.detected_languages,
                codemix_resolutions: draft.codemix_resolutions,
                notes: draft.notes,
              },
              null,
              2,
            )}
          </pre>
        )}
      </div>
    </details>
  );
}
