import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
