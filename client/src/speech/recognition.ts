// Browser Web Speech API — SpeechRecognition wrapper (TRD §10, SRS FR-02, FR-03, FR-07)
//
// Reliability features:
//  • Does NOT open a second getUserMedia stream while recognising (Android Chrome gives the mic
//    to only one consumer, which made SpeechRecognition hear silence).
//  • Tracks engine lifecycle (audiostart / soundstart / speechstart) so failures can be told apart:
//      - speech service never started  → 'network_error'  (in-app/IDE webviews, Brave, offline)
//      - mic opened but zero sound     → 'mic_silent'     (muted / wrong input device)
//      - sound but nothing recognised  → onSilence()
//  • Auto-restarts when Chrome ends a session early (common on Android & after short pauses),
//    keeping the transcript collected so far.
//  • De-duplicates Android Chrome's cumulative "continuous" results.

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
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onsoundend: (() => void) | null;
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

export type RecognitionErrorCode = 'mic_denied' | 'unsupported' | 'network_error' | 'mic_silent' | 'stt_busy';

/** Live microphone/engine state for UI feedback. */
export type RecognitionActivity = 'starting' | 'audio' | 'sound' | 'speech' | 'transcribing' | 'ended';

export interface RecognitionCallbacks {
  lang?: string;
  /** Keep listening across brief mid-sentence pauses (true for visit notes, false for short replies). */
  continuous?: boolean;
  /** Initial silence timeout before any speech is heard (default 8000 ms, SRS FR-03). */
  silenceMs?: number;
  /** Trailing silence after speech begins (default 2500 ms). */
  trailingSilenceMs?: number;
  onInterim?: (text: string) => void;
  onActivity?: (activity: RecognitionActivity) => void;
  /** Real-time normalized voice level above ambient noise floor (0..1) when audio RMS is available. */
  onLevel?: (level: number) => void;
  /** Notifies UI when elevated background chatter/fan noise is detected. */
  onNoisyEnvironment?: (noisy: boolean) => void;
  onFinal: (transcript: string, confidence: number | null) => void;
  onSilence: () => void;
  onError: (code: RecognitionErrorCode) => void;
}

/**
 * Merge recogniser result chunks into one clean transcript.
 * Android Chrome in continuous mode often returns cumulative chunks
 * ("sunita", "sunita ben", "sunita ben saatvaan") — keep only the longest.
 */
export function mergeTranscriptChunks(chunks: string[]): string {
  let out = '';
  for (const raw of chunks) {
    const chunk = (raw ?? '').trim().replace(/\s+/g, ' ');
    if (!chunk) continue;
    if (!out) {
      out = chunk;
      continue;
    }
    const lo = out.toLowerCase();
    const lc = chunk.toLowerCase();
    if (lc.startsWith(lo)) {
      out = chunk; // cumulative repeat — replace with the longer version
      continue;
    }
    if (lo.endsWith(lc)) continue; // exact trailing duplicate
    out += ' ' + chunk;
  }
  return out.trim();
}

const NOOP_HANDLE: RecognitionHandle = { stop: () => {}, abort: () => {} };
const MAX_RESTARTS = 8;

export function startRecognition(cb: RecognitionCallbacks): RecognitionHandle {
  const Ctor = getCtor();
  if (!Ctor) {
    cb.onError('unsupported');
    return NOOP_HANDLE;
  }

  const continuous = cb.continuous ?? false;
  const initialSilenceMs = cb.silenceMs ?? 8000;
  const trailingSilenceMs = cb.trailingSilenceMs ?? 2500;
  const startedAt = Date.now();

  let finished = false;
  let userStopped = false;
  let rec: SpeechRecognitionLike | null = null;
  let restarts = 0;
  let audioStarted = false;
  let soundDetected = false;
  let heardSpeech = false;

  let committed = ''; // text from earlier engine sessions (before an auto-restart)
  let sessionText = ''; // text from the current engine session
  let committedConfSum = 0;
  let committedConfCount = 0;
  let sessionConfSum = 0;
  let sessionConfCount = 0;
  let latestConfidence: number | null = null;

  let timer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = () => {
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const fullTranscript = () => mergeTranscriptChunks([committed, sessionText]);
  const avgConfidence = () => {
    const n = committedConfCount + sessionConfCount;
    return n > 0 ? (committedConfSum + sessionConfSum) / n : latestConfidence;
  };
  const remainingInitial = () => Math.max(1500, initialSilenceMs - (Date.now() - startedAt));

  const killEngine = () => {
    const r = rec;
    rec = null;
    if (!r) return;
    try {
      r.abort();
    } catch {
      // ignore
    }
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimer();
    const text = fullTranscript();
    const conf = avgConfidence();
    killEngine();
    cb.onActivity?.('ended');
    if (text) {
      cb.onFinal(text, conf);
    } else if (!audioStarted) {
      // The browser's speech service never opened the mic (in-app/IDE webviews, Brave, offline).
      cb.onError('network_error');
    } else if (!soundDetected) {
      // Mic opened but delivered no sound at all — muted or wrong input device.
      cb.onError('mic_silent');
    } else {
      cb.onSilence();
    }
  };

  const fail = (code: RecognitionErrorCode) => {
    if (finished) return;
    finished = true;
    clearTimer();
    killEngine();
    cb.onActivity?.('ended');
    cb.onError(code);
  };

  const armTimer = (ms: number) => {
    clearTimer();
    timer = setTimeout(finish, ms);
  };

  const startEngine = (isRestart: boolean) => {
    const r = new Ctor();
    rec = r;
    r.lang = cb.lang ?? 'hi-IN';
    r.interimResults = true;
    r.continuous = continuous;
    r.maxAlternatives = 1;
    sessionText = '';
    sessionConfSum = 0;
    sessionConfCount = 0;

    const isCurrent = () => rec === r && !finished;

    r.onaudiostart = () => {
      if (!isCurrent()) return;
      audioStarted = true;
      cb.onActivity?.(heardSpeech ? 'speech' : 'audio');
    };
    r.onsoundstart = () => {
      if (!isCurrent()) return;
      audioStarted = true;
      soundDetected = true;
      cb.onActivity?.('sound');
    };
    r.onspeechstart = () => {
      if (!isCurrent()) return;
      audioStarted = true;
      soundDetected = true;
      cb.onActivity?.('speech');
    };
    r.onsoundend = () => {
      if (!isCurrent()) return;
      cb.onActivity?.('audio');
    };

    r.onresult = (e) => {
      if (!isCurrent()) return;
      const chunks: string[] = [];
      let hasFinal = false;
      sessionConfSum = 0;
      sessionConfCount = 0;

      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res || !res[0]) continue;
        chunks.push(res[0].transcript);
        if (res.isFinal) {
          hasFinal = true;
          const conf = res[0].confidence;
          if (typeof conf === 'number') {
            latestConfidence = conf;
            if (conf > 0) {
              sessionConfSum += conf;
              sessionConfCount++;
            }
          }
        }
      }

      sessionText = mergeTranscriptChunks(chunks);
      const text = fullTranscript();
      if (text) {
        heardSpeech = true;
        audioStarted = true;
        soundDetected = true;
        cb.onInterim?.(text);
        cb.onActivity?.('speech');
      }

      if ((userStopped || !continuous) && hasFinal && text) {
        finish();
        return;
      }
      if (userStopped) {
        armTimer(500);
        return;
      }
      armTimer(heardSpeech ? trailingSilenceMs : remainingInitial());
    };

    r.onerror = (e) => {
      if (!isCurrent()) return;
      const err = e.error;
      if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
        fail('mic_denied');
      } else if (err === 'network') {
        if (fullTranscript()) finish();
        else fail('network_error');
      } else if (err === 'language-not-supported') {
        fail('unsupported');
      }
      // 'no-speech', 'aborted' and others: onend follows and decides (restart or finish).
    };

    r.onend = () => {
      if (!isCurrent()) return;
      // Commit whatever this engine session heard
      if (sessionText) {
        committed = mergeTranscriptChunks([committed, sessionText]);
        committedConfSum += sessionConfSum;
        committedConfCount += sessionConfCount;
        sessionText = '';
        sessionConfSum = 0;
        sessionConfCount = 0;
      }
      rec = null;

      if (userStopped) {
        finish();
        return;
      }

      const canRestart = audioStarted && restarts < MAX_RESTARTS;
      if (heardSpeech) {
        // Chrome stopped after a pause — keep listening until our trailing-silence timer fires.
        if (continuous && canRestart) {
          restarts++;
          launch(true);
          return;
        }
        finish();
        return;
      }
      // Nothing heard yet: Chrome often ends early (esp. Android) — retry inside the initial window.
      if (canRestart && Date.now() - startedAt < initialSilenceMs - 800) {
        restarts++;
        launch(true);
        return;
      }
      finish();
    };

    try {
      r.start();
    } catch {
      rec = null;
      if (isRestart) finish();
      else fail('mic_denied');
    }
  };

  const launch = (isRestart: boolean) => {
    if (finished) return;
    startEngine(isRestart);
  };

  cb.onActivity?.('starting');
  armTimer(initialSilenceMs);
  launch(false);

  return {
    stop: () => {
      if (finished) return;
      userStopped = true;
      if (fullTranscript()) {
        finish();
        return;
      }
      // Give the browser recogniser a brief flush window via rec.stop() so speech
      // spoken right before tapping Stop is not discarded by an immediate abort().
      if (rec && audioStarted) {
        armTimer(1500);
        try {
          rec.stop();
        } catch {
          finish();
        }
        return;
      }
      finish();
    },
    abort: () => {
      if (finished) return;
      finished = true;
      clearTimer();
      killEngine();
    },
  };
}

/**
 * Lightweight optional Web Audio mic volume meter (0..1).
 * NOTE: only use when no SpeechRecognition session is active — on Android a second
 * getUserMedia stream steals the microphone from the speech recogniser.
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
