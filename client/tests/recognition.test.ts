import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdaptiveVad,
  isServerSttInCooldown,
  markServerSttBusy,
  resetServerSttCooldown,
  startSpeechAdapter,
} from '../src/speech/adapter';
import { mergeTranscriptChunks, startRecognition, type RecognitionErrorCode } from '../src/speech/recognition';

/** Minimal fake of the browser SpeechRecognition engine. */
class FakeRec {
  static instances: FakeRec[] = [];
  lang = '';
  interimResults = false;
  continuous = false;
  maxAlternatives = 1;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onaudiostart: (() => void) | null = null;
  onsoundstart: (() => void) | null = null;
  onspeechstart: (() => void) | null = null;
  onsoundend: (() => void) | null = null;
  started = false;
  constructor() {
    FakeRec.instances.push(this);
  }
  start() {
    this.started = true;
  }
  stop() {
    this.onend?.();
  }
  abort() {
    /* no-op */
  }
  emit(texts: string[], final = true) {
    const results = texts.map((t) => Object.assign([{ transcript: t, confidence: 0.9 }], { isFinal: final }));
    this.onresult?.({ resultIndex: 0, results: Object.assign(results, { length: results.length }) });
  }
}

function setup(continuous = true) {
  const out: { final?: string; error?: RecognitionErrorCode; silence?: boolean } = {};
  const handle = startRecognition({
    continuous,
    silenceMs: 8000,
    trailingSilenceMs: 2500,
    onFinal: (t) => (out.final = t),
    onSilence: () => (out.silence = true),
    onError: (c) => (out.error = c),
  });
  return { out, handle, rec: () => FakeRec.instances[FakeRec.instances.length - 1] };
}

describe('Speech recognition reliability', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeRec.instances = [];
    (globalThis as unknown as { window: unknown }).window = { webkitSpeechRecognition: FakeRec };
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('merges Android cumulative / duplicated continuous chunks cleanly', () => {
    expect(mergeTranscriptChunks(['sunita', 'sunita ben', 'sunita ben saatvaan mahina'])).toBe('sunita ben saatvaan mahina');
    expect(mergeTranscriptChunks(['sunita ben', 'BP 150 by 95'])).toBe('sunita ben BP 150 by 95');
    expect(mergeTranscriptChunks(['iron di', 'iron di'])).toBe('iron di');
  });

  it('reports network_error when the speech service never opens the mic (in-app / IDE webviews)', () => {
    const { out, rec } = setup();
    rec().onend?.(); // engine ends immediately, no audiostart
    expect(out.error).toBe('network_error');
  });

  it('reports mic_silent when the mic opens but no sound ever arrives (muted / wrong mic)', () => {
    const { out, rec } = setup();
    rec().onaudiostart?.();
    vi.advanceTimersByTime(8100);
    expect(out.error).toBe('mic_silent');
  });

  it('auto-restarts when Chrome ends early and keeps the transcript collected so far', () => {
    const { out, rec } = setup();
    const first = rec();
    first.onaudiostart?.();
    first.onspeechstart?.();
    first.emit(['Sunita ben saatvaan mahina']);
    first.onend?.(); // Chrome stopped after a pause
    expect(FakeRec.instances.length).toBe(2); // restarted
    const second = rec();
    second.onaudiostart?.();
    second.emit(['BP 150 by 95 iron ki goli di']);
    vi.advanceTimersByTime(2600); // trailing silence
    expect(out.final).toBe('Sunita ben saatvaan mahina BP 150 by 95 iron ki goli di');
  });

  it('maps permission errors to mic_denied and submits on user Stop', () => {
    const a = setup();
    a.rec().onerror?.({ error: 'not-allowed' });
    expect(a.out.error).toBe('mic_denied');

    const b = setup(false);
    b.rec().onaudiostart?.();
    b.rec().emit(['haan sahi hai'], false);
    b.handle.stop();
    expect(b.out.final).toBe('haan sahi hai');
  });

  it('flushes buffered audio via rec.stop() when user taps Stop before first result arrives', () => {
    const { out, handle, rec } = setup(true);
    const inst = rec();
    inst.onaudiostart?.();
    inst.onsoundstart?.();
    // Simulate Chrome delivering final result during rec.stop() flush before onend
    inst.stop = () => {
      inst.emit(['Sunita ben saatvaan mahina'], true);
      inst.onend?.();
    };
    handle.stop();
    expect(out.final).toBe('Sunita ben saatvaan mahina');
  });
});

describe('Adaptive noise-floor VAD (noisy-room end-of-speech)', () => {
  it('detects speech and auto-stops after trailing silence in a quiet room', () => {
    const vad = createAdaptiveVad({
      continuous: true,
      startedAt: 0,
      trailingSilenceMs: 2000,
      calibrationMs: 400,
    });
    // Calibrate in quiet room
    for (let t = 100; t <= 400; t += 100) {
      const s = vad.update(0.003, t);
      expect(s.heardVoice).toBe(false);
      expect(s.noisyRoom).toBe(false);
    }
    // ASHA speaks for 2 seconds (requires >= 2 consecutive ticks = 200ms to confirm real voice)
    let peakLevel = 0;
    for (let t = 500; t <= 2500; t += 100) {
      const s = vad.update(0.065, t);
      if (t >= 600) expect(s.heardVoice).toBe(true);
      expect(s.shouldStop).toBe(false);
      peakLevel = Math.max(peakLevel, s.level);
    }
    expect(peakLevel).toBeGreaterThan(0.6);

    // Silence resumes -> auto-stops cleanly at 2000 ms after last voice (t=4500)
    let stoppedAt = 0;
    let reason: string | null = null;
    for (let t = 2600; t <= 5000; t += 100) {
      const s = vad.update(0.003, t);
      if (s.shouldStop) {
        stoppedAt = t;
        reason = s.stopReason;
        break;
      }
    }
    expect(reason).toBe('trailing_silence');
    expect(stoppedAt).toBe(4500);
  });

  it('auto-stops cleanly in a noisy room even when background people keep talking', () => {
    const vad = createAdaptiveVad({
      continuous: true,
      startedAt: 0,
      trailingSilenceMs: 2000,
      calibrationMs: 400,
    });
    // Calibrate with noisy background crowd chatter (~0.04 RMS, well above old 0.008 threshold!)
    for (let t = 100; t <= 500; t += 100) {
      const s = vad.update(0.04, t);
      expect(s.heardVoice).toBe(false);
    }
    // Continued background chatter at 0.045–0.055 should not false-trigger
    for (let t = 600; t <= 1000; t += 100) {
      const s = vad.update(0.05, t);
      expect(s.noisyRoom).toBe(true);
      expect(s.heardVoice).toBe(false);
    }
    // Near-mic ASHA speaks clearly at 0.16 RMS for 2.5 seconds
    for (let t = 1100; t <= 3500; t += 100) {
      const s = vad.update(0.16, t);
      if (t >= 1200) expect(s.heardVoice).toBe(true);
      expect(s.shouldStop).toBe(false);
    }
    // ASHA stops, while people in the room KEEP talking at 0.04–0.055 + one brief 1-tick 0.08 clatter
    let stoppedAt = 0;
    let reason: string | null = null;
    for (let t = 3600; t <= 6000; t += 100) {
      const bg = t === 4200 ? 0.08 : t % 200 === 0 ? 0.052 : 0.04;
      const s = vad.update(bg, t);
      if (s.shouldStop) {
        stoppedAt = t;
        reason = s.stopReason;
        break;
      }
    }
    expect(reason).toBe('trailing_silence');
    expect(stoppedAt).toBeLessThanOrEqual(5300);
  });

  it('auto-stops even when background chatter starts AFTER a quiet start, and enforces maxSpeechMs', () => {
    // 1. Quiet start -> ASHA speaks at 0.14 -> background chatter begins at 0.035 when she stops
    const vad1 = createAdaptiveVad({ continuous: true, startedAt: 0, trailingSilenceMs: 2000, calibrationMs: 400 });
    for (let t = 100; t <= 400; t += 100) vad1.update(0.003, t);
    for (let t = 500; t <= 2000; t += 100) vad1.update(0.14, t);
    let stoppedReason: string | null = null;
    for (let t = 2100; t <= 4500; t += 100) {
      const s = vad1.update(0.035, t);
      if (s.shouldStop) {
        stoppedReason = s.stopReason;
        break;
      }
    }
    expect(stoppedReason).toBe('trailing_silence');

    // 2. Extreme continuous crowd yelling equally loudly -> capped cleanly by maxSpeechMs
    const vad2 = createAdaptiveVad({
      continuous: false,
      startedAt: 0,
      maxSpeechMs: 5500,
      calibrationMs: 400,
    });
    for (let t = 100; t <= 400; t += 100) vad2.update(0.02, t);
    let capReason: string | null = null;
    for (let t = 500; t <= 7000; t += 100) {
      const s = vad2.update(0.18, t);
      if (s.shouldStop) {
        capReason = s.stopReason;
        break;
      }
    }
    expect(capReason).toBe('max_speech');
  });

  it('auto-falls back to keyless Browser Web Speech during 60s cooldown after a Server STT 429', () => {
    vi.useFakeTimers();
    FakeRec.instances = [];
    (globalThis as unknown as { window: unknown }).window = { webkitSpeechRecognition: FakeRec };
    resetServerSttCooldown();
    try {
      expect(isServerSttInCooldown()).toBe(false);
      markServerSttBusy(60_000);
      expect(isServerSttInCooldown()).toBe(true);

      const handle = startSpeechAdapter({
        mode: 'auto',
        sttConfigured: true,
        bcp47: 'hi-IN',
        onFinal: () => {},
        onSilence: () => {},
        onError: () => {},
      });
      // Should have bypassed MediaRecorder/Server STT and instantiated Browser SpeechRecognition!
      expect(FakeRec.instances.length).toBe(1);
      handle.abort();

      vi.advanceTimersByTime(61_000);
      expect(isServerSttInCooldown()).toBe(false);
    } finally {
      resetServerSttCooldown();
      vi.useRealTimers();
      delete (globalThis as unknown as { window?: unknown }).window;
    }
  });

  it('ignores single-tick mouse clicks and stops with initial_timeout + heardVoice=false on silence', () => {
    const vad = createAdaptiveVad({
      continuous: true,
      startedAt: 0,
      initialSilenceMs: 4000,
      calibrationMs: 400,
    });
    // Mouse click spike at t=100ms, another single bump at t=1500ms, otherwise dead silence
    let stopSnap: ReturnType<typeof vad.update> | null = null;
    for (let t = 100; t <= 4200; t += 100) {
      const rms = t === 100 || t === 1500 ? 0.08 : 0.003;
      const s = vad.update(rms, t);
      if (s.shouldStop) {
        stopSnap = s;
        break;
      }
    }
    expect(stopSnap?.stopReason).toBe('initial_timeout');
    expect(stopSnap?.heardVoice).toBe(false);
    expect(stopSnap?.speechTicks).toBe(0);
  });
});
