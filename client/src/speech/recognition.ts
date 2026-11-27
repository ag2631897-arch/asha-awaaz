// Browser Web Speech API — SpeechRecognition wrapper (TRD §10, SRS FR-02, FR-03, FR-07)
// Supports pause-tolerant continuous listening (2.5 s trailing silence after speech starts,
// 8 s initial silence timeout) and an optional Web Audio API mic level meter.

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      length: number;
      [alt: number]: { transcript: string; confidence: number };
    };
  };
}

interface SpeechRecognitionErrorLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as SpeechRecognitionCtor | null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getCtor() !== null;
}

export interface RecognitionHandle {
  stop: () => void;
  abort: () => void;
}

export interface RecognitionCallbacks {
  lang?: string;
  /** Keep listening across brief mid-sentence pauses (true for visit notes, false for short replies). */
  continuous?: boolean;
  /** Initial silence timeout before any speech is heard (default 8000 ms, SRS FR-03). */
  silenceMs?: number;
  /** Trailing silence after speech begins in continuous mode (default 2500 ms). */
  trailingSilenceMs?: number;
  onInterim?: (text: string) => void;
  onFinal: (transcript: string, confidence: number | null) => void;
  onSilence: () => void;
  onError: (code: 'mic_denied' | 'unsupported' | 'network_error') => void;
}

export function startRecognition(cb: RecognitionCallbacks): RecognitionHandle {
  const Ctor = getCtor();
  if (!Ctor) {
    cb.onError('unsupported');
    return { stop: () => {}, abort: () => {} };
  }

  const continuous = cb.continuous ?? false;
  const rec = new Ctor();
  rec.lang = cb.lang ?? 'hi-IN';
  rec.interimResults = true;
  rec.continuous = continuous;
  rec.maxAlternatives = 1;

  const initialSilenceMs = cb.silenceMs ?? 8000;
  const trailingSilenceMs = cb.trailingSilenceMs ?? 2500;
  let finished = false;
  let heardSpeech = false;
  let latestTranscript = '';
  let latestConfidence: number | null = null;
  let confSum = 0;
  let confCount = 0;

  let timer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = () => {
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const finishWithTranscript = () => {
    if (finished) return;
    finished = true;
    clearTimer();
    try {
      rec.stop();
    } catch {
      // ignore
    }
    const finalConf = confCount > 0 ? confSum / confCount : latestConfidence;
    if (latestTranscript.trim().length > 0) {
      cb.onFinal(latestTranscript.trim(), finalConf);
    } else {
      cb.onSilence();
    }
  };

  const armTimer = (ms: number) => {
    clearTimer();
    timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try {
        rec.abort();
      } catch {
        // ignore
      }
      const finalConf = confCount > 0 ? confSum / confCount : latestConfidence;
      if (latestTranscript.trim().length > 0) {
        cb.onFinal(latestTranscript.trim(), finalConf);
      } else {
        cb.onSilence();
      }
    }, ms);
  };

  rec.onresult = (e) => {
    if (finished) return;
    let combined = '';
    let hasFinal = false;
    confSum = 0;
    confCount = 0;

    for (let i = 0; i < e.results.length; i++) {
      const res = e.results[i];
      if (!res || !res[0]) continue;
      const chunk = res[0].transcript.trim();
      if (chunk) combined += (combined ? ' ' : '') + chunk;
      if (res.isFinal) {
        hasFinal = true;
        if (typeof res[0].confidence === 'number') {
          latestConfidence = res[0].confidence;
          if (res[0].confidence > 0) {
            confSum += res[0].confidence;
            confCount++;
          }
        }
      }
    }

    latestTranscript = combined.trim();
    if (latestTranscript.length > 0) {
      heardSpeech = true;
      cb.onInterim?.(latestTranscript);
    }

    if (continuous) {
      // Allow brief mid-sentence pauses; auto-submit after trailingSilenceMs of quiet
      armTimer(heardSpeech ? trailingSilenceMs : initialSilenceMs);
    } else {
      armTimer(initialSilenceMs);
      if (hasFinal && latestTranscript.length > 0) {
        finishWithTranscript();
      }
    }
  };

  rec.onerror = (e) => {
    if (finished) return;
    // In continuous mode, if speech was already captured before no-speech, submit it cleanly
    if (e.error === 'no-speech' && latestTranscript.trim().length > 0) {
      finishWithTranscript();
      return;
    }
    finished = true;
    clearTimer();
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
      cb.onError('mic_denied');
    } else if (e.error === 'no-speech') {
      cb.onSilence();
    } else if (e.error === 'network') {
      cb.onError('network_error');
    } else if (e.error !== 'aborted') {
      cb.onSilence();
    }
  };

  rec.onend = () => {
    if (finished) return;
    finished = true;
    clearTimer();
    const finalConf = confCount > 0 ? confSum / confCount : latestConfidence;
    if (latestTranscript.trim().length > 0) {
      cb.onFinal(latestTranscript.trim(), finalConf);
    } else {
      cb.onSilence();
    }
  };

  armTimer(initialSilenceMs);
  try {
    rec.start();
  } catch {
    finished = true;
    clearTimer();
    cb.onError('mic_denied');
  }

  return {
    stop: () => {
      clearTimer();
      if (finished) return;
      if (latestTranscript.trim().length > 0) {
        finishWithTranscript();
      } else {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
    },
    abort: () => {
      finished = true;
      clearTimer();
      try {
        rec.abort();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Lightweight optional Web Audio mic volume meter (0..1) for live visual feedback while listening.
 * Gracefully no-ops if getUserMedia or AudioContext is unavailable or blocked.
 */
export function startAudioMeter(onLevel: (level: number) => void): () => void {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return () => {};
  }

  let stopped = false;
  let rafId = 0;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;

  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((s) => {
      if (stopped) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      ctx = new Ctx();
      const source = ctx.createMediaStreamSource(s);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (stopped) return;
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buf.length);
        onLevel(Math.min(1, rms * 4.5));
        rafId = requestAnimationFrame(tick);
      };
      tick();
    })
    .catch(() => {
      // Silently ignore — visual meter is purely an enhancement
    });

  return () => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
    onLevel(0);
  };
}
