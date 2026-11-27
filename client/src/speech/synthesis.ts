// Browser Web Speech API — SpeechSynthesis wrapper + subtle audio cues (TRD §10, UI/UX §7, §9).

import type { Lang } from '../core/types';

export interface VoiceStatus {
  supported: boolean;
  hasHindiVoice: boolean;
  hindiVoiceName: string | null;
  totalVoices: number;
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesInitialised = false;

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  cachedVoices = window.speechSynthesis.getVoices();
  return cachedVoices;
}

export function initVoices(onUpdate?: (status: VoiceStatus) => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return () => {};
  refreshVoices();
  const handler = () => {
    refreshVoices();
    onUpdate?.(getVoiceStatus());
  };
  if (!voicesInitialised) {
    voicesInitialised = true;
  }
  window.speechSynthesis.addEventListener?.('voiceschanged', handler);
  onUpdate?.(getVoiceStatus());
  return () => {
    window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
  };
}

export function pickVoice(lang: Lang, preferredName?: string | null): SpeechSynthesisVoice | null {
  const voices = cachedVoices.length > 0 ? cachedVoices : refreshVoices();
  if (voices.length === 0) return null;
  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }
  const target = lang === 'mr' ? 'mr-in' : lang === 'bn' ? 'bn-in' : lang === 'en' ? 'en-in' : 'hi-in';
  const prefix = target.slice(0, 2);
  return (
    voices.find((v) => v.lang.toLowerCase() === target) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
    (lang === 'mr' ? voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ?? null : null)
  );
}

export function getVoiceStatus(): VoiceStatus {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, hasHindiVoice: false, hindiVoiceName: null, totalVoices: 0 };
  }
  const voices = cachedVoices.length > 0 ? cachedVoices : refreshVoices();
  const hi = pickVoice('hi');
  return {
    supported: true,
    hasHindiVoice: hi !== null,
    hindiVoiceName: hi?.name ?? null,
    totalVoices: voices.length,
  };
}

export function cancelSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

/**
 * Speak text aloud. Resolves `true` if spoken, `false` if unavailable or no Hindi voice exists.
 * Always resolves (safety timeout guards against Chrome mobile missing `onend`).
 */
export function speak(text: string, lang: Lang, rate = 0.9): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    return Promise.resolve(false);
  }
  const voice = pickVoice(lang);
  if (lang !== 'en' && !voice) {
    // If no Indic voice exists, skip garbled English TTS and rely on visual read-back.
    return Promise.resolve(false);
  }

  cancelSpeech();

  return new Promise((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      resolve(ok);
    };

    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'mr' ? 'mr-IN' : lang === 'bn' ? 'bn-IN' : lang === 'en' ? 'en-IN' : 'hi-IN';
    u.rate = rate;
    if (voice) u.voice = voice;
    u.onend = () => done(true);
    u.onerror = () => done(false);

    const estMs = Math.max(4500, Math.min(20000, text.length * 140));
    const guard = setTimeout(() => done(true), estMs);

    try {
      window.speechSynthesis.speak(u);
    } catch {
      done(false);
    }
  });
}

// ---- Subtle Web Audio chimes + danger vibration (UI/UX §7) ----

let audioCtx: AudioContext | null = null;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function playChime(kind: 'start' | 'stop' | 'saved'): void {
  if (typeof window === 'undefined') return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') void audioCtx.resume();

    const now = audioCtx.currentTime;
    const notes =
      kind === 'start' ? [523.25, 659.25] : kind === 'stop' ? [523.25, 440] : [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = now + idx * 0.08;
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  } catch {
    // non-fatal
  }
}

export function vibrateDanger(): void {
  if (typeof navigator === 'undefined' || prefersReducedMotion()) return;
  try {
    navigator.vibrate?.([180, 90, 180]);
  } catch {
    // ignore
  }
}
