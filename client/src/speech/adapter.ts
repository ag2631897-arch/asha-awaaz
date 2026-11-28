// Pluggable SpeechAdapter interface — decouples the UI/session from Chrome's Web Speech API.
// Providers:
//  1. 'web-speech' (default keyless): Browser Web Speech API (Chrome/Edge).
//  2. 'server-stt' (browser-independent, DPDP-ready): Standard MediaRecorder → POST /api/transcribe
//     (Sarvam India-hosted / self-hosted Whisper / AI4Bharat IndicConformer). Works on Chrome,
//     Firefox, Safari, Brave, and embedded webviews once STT env vars are configured.

import type { Lang } from '../core/types';
import { requestServerTranscribe } from '../services/extractClient';
import {
  isSpeechRecognitionSupported,
  startRecognition,
  type RecognitionCallbacks,
  type RecognitionHandle,
} from './recognition';

export type SpeechProviderMode = 'auto' | 'web-speech' | 'server-stt';

export function langToBcp47(lang: Lang): 'hi-IN' | 'mr-IN' | 'bn-IN' | 'en-IN' {
  if (lang === 'mr') return 'mr-IN';
  if (lang === 'bn') return 'bn-IN';
  if (lang === 'en') return 'hi-IN'; // English UI still expects Indian Hinglish speech
  return 'hi-IN';
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function isAnySpeechInputSupported(sttConfigured: boolean): boolean {
  return isSpeechRecognitionSupported() || (sttConfigured && isMediaRecorderSupported());
}

export interface SpeechAdapterOptions extends RecognitionCallbacks {
  mode: SpeechProviderMode;
  sttConfigured: boolean;
  bcp47: 'hi-IN' | 'mr-IN' | 'bn-IN' | 'en-IN';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const s = typeof reader.result === 'string' ? reader.result : '';
      const comma = s.indexOf(',');
      resolve(comma >= 0 ? s.slice(comma + 1) : s);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function startMediaRecorderStt(opts: SpeechAdapterOptions): RecognitionHandle {
  if (!isMediaRecorderSupported()) {
    opts.onError('unsupported');
    return { stop: () => {}, abort: () => {} };
  }

  let aborted = false;
  let stopped = false;
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  const chunks: BlobPart[] = [];
  let maxTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  };

  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((s) => {
      if (aborted) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      recorder = mime ? new MediaRecorder(s, { mimeType: mime }) : new MediaRecorder(s);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        cleanup();
        if (aborted) return;
        const finalMime = recorder?.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: finalMime });
        if (blob.size < 400) {
          opts.onSilence();
          return;
        }
        opts.onInterim?.('…');
        try {
          const b64 = await blobToBase64(blob);
          const res = await requestServerTranscribe(b64, finalMime, opts.bcp47);
          if (aborted) return;
          if (res.ok) opts.onFinal(res.transcript, res.confidence);
          else opts.onError('network_error');
        } catch {
          if (!aborted) opts.onError('network_error');
        }
      };

      recorder.start(250);
      opts.onActivity?.('sound');
      // Guard max clip length (25 s for visit note, 8 s for short replies)
      const capMs = opts.continuous ? 25000 : 8000;
      maxTimer = setTimeout(() => {
        if (!stopped && recorder && recorder.state === 'recording') {
          stopped = true;
          recorder.stop();
        }
      }, capMs);
    })
    .catch(() => {
      cleanup();
      if (!aborted) opts.onError('mic_denied');
    });

  return {
    stop: () => {
      if (stopped || aborted) return;
      stopped = true;
      if (recorder && recorder.state === 'recording') {
        recorder.stop();
      } else {
        cleanup();
        opts.onSilence();
      }
    },
    abort: () => {
      aborted = true;
      if (recorder && recorder.state === 'recording') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      cleanup();
    },
  };
}

/**
 * Start speech capture via the active SpeechAdapter.
 * - 'server-stt' (when configured): MediaRecorder → POST /api/transcribe (all browsers, DPDP-ready)
 * - 'auto': prefers server-stt if configured on server, else Web Speech API
 * - 'web-speech': browser Web Speech API
 */
export function startSpeechAdapter(opts: SpeechAdapterOptions): RecognitionHandle {
  const useServer =
    opts.sttConfigured && (opts.mode === 'server-stt' || (opts.mode === 'auto' && !isSpeechRecognitionSupported()));
  if (useServer) {
    return startMediaRecorderStt(opts);
  }
  return startRecognition({
    ...opts,
    lang: opts.bcp47,
  });
}
