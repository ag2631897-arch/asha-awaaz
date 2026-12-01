// Client for optional server endpoints:
//  - GET  /api/health
//  - POST /api/extract     (optional LLM extraction assist)
//  - POST /api/transcribe  (optional browser-independent, DPDP-compliant Indic STT)

import type { VisitFields } from '../core/types';

export interface HealthInfo {
  status: 'ok' | 'offline';
  llm_configured: boolean;
  stt_configured: boolean;
  stt_provider: string | null;
  stt_residency: string | null;
}

export async function fetchHealth(): Promise<HealthInfo> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch('/api/health', { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) {
      return { status: 'offline', llm_configured: false, stt_configured: false, stt_provider: null, stt_residency: null };
    }
    const data = (await res.json()) as Partial<HealthInfo>;
    return {
      status: data.status === 'ok' ? 'ok' : 'offline',
      llm_configured: Boolean(data.llm_configured),
      stt_configured: Boolean(data.stt_configured),
      stt_provider: data.stt_provider ?? null,
      stt_residency: data.stt_residency ?? null,
    };
  } catch {
    return { status: 'offline', llm_configured: false, stt_configured: false, stt_provider: null, stt_residency: null };
  }
}

export type ExtractResponse =
  | { ok: true; fields: Partial<VisitFields> }
  | { ok: false; error: 'LLM_KEY_NOT_SET' | 'OFFLINE' | 'FAILED' };

export async function requestLlmExtract(
  transcript: string,
  locale: string,
  today: string,
): Promise<ExtractResponse> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8500);
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript, locale, today }),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (res.status === 501) return { ok: false, error: 'LLM_KEY_NOT_SET' };
    if (!res.ok) return { ok: false, error: 'FAILED' };
    const data = (await res.json()) as { fields?: Partial<VisitFields> };
    if (!data.fields) return { ok: false, error: 'FAILED' };
    return { ok: true, fields: data.fields };
  } catch {
    return { ok: false, error: 'OFFLINE' };
  }
}

export type TranscribeResponse =
  | { ok: true; transcript: string; confidence: number; provider: string; residency: string }
  | { ok: false; error: 'STT_KEY_NOT_SET' | 'OFFLINE' | 'EMPTY' | 'RATE_LIMITED' | 'FAILED' };

export async function requestServerTranscribe(
  audioBase64: string,
  mimeType: string,
  languageCode: 'hi-IN' | 'mr-IN' | 'bn-IN' | 'en-IN',
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<TranscribeResponse> {
  const ctrl = new AbortController();
  const timeoutMs = options?.timeoutMs ?? 16000;
  const onParentAbort = () => ctrl.abort();
  if (options?.signal) {
    if (options.signal.aborted) return { ok: false, error: 'FAILED' };
    options.signal.addEventListener('abort', onParentAbort, { once: true });
  }
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: audioBase64,
        mime_type: mimeType,
        language_code: languageCode,
      }),
      signal: ctrl.signal,
    });
    if (res.status === 501) return { ok: false, error: 'STT_KEY_NOT_SET' };
    if (res.status === 429) return { ok: false, error: 'RATE_LIMITED' };
    if (!res.ok) return { ok: false, error: 'FAILED' };
    const data = (await res.json()) as {
      transcript?: string;
      confidence?: number;
      empty?: boolean;
      provider?: string;
      residency?: string;
    };
    const transcript = (data.transcript ?? '').trim();
    if (data.empty || !transcript) return { ok: false, error: 'EMPTY' };
    return {
      ok: true,
      transcript,
      confidence: typeof data.confidence === 'number' ? data.confidence : 0.9,
      provider: data.provider ?? 'server-stt',
      residency: data.residency ?? 'india',
    };
  } catch {
    return { ok: false, error: 'OFFLINE' };
  } finally {
    clearTimeout(t);
    options?.signal?.removeEventListener('abort', onParentAbort);
  }
}
