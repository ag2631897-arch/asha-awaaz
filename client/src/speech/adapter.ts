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

export interface AdaptiveVadOptions {
  continuous: boolean;
  initialSilenceMs?: number;
  trailingSilenceMs?: number;
  maxSpeechMs?: number;
  calibrationMs?: number;
  startedAt?: number;
}

export interface AdaptiveVadSnapshot {
  isForegroundSpeech: boolean;
  heardVoice: boolean;
  speechTicks: number;
  shouldStop: boolean;
  stopReason: 'trailing_silence' | 'initial_timeout' | 'max_speech' | null;
  level: number;
  noiseFloor: number;
  noisyRoom: boolean;
}

/**
 * Adaptive noise-floor + relative-peak Voice Activity Detector.
 * Calibrates to ambient room noise (fans, background chatter) so near-mic ASHA speech is
 * captured reliably and recording auto-stops cleanly once she finishes—even when people
 * keep talking in the background. Requires >= 2 consecutive speech ticks (~200 ms) so
 * single mouse clicks or taps never trigger phantom speech.
 */
export function createAdaptiveVad(opts: AdaptiveVadOptions) {
  const startedAt = opts.startedAt ?? Date.now();
  const initialSilenceMs = opts.initialSilenceMs ?? (opts.continuous ? 8000 : 6500);
  const trailingSilenceMs = opts.trailingSilenceMs ?? (opts.continuous ? 2000 : 1200);
  const maxSpeechMs = opts.maxSpeechMs ?? (opts.continuous ? 14000 : 5500);
  const calibrationMs = opts.calibrationMs ?? 450;

  let calibrating = true;
  const calSamples: number[] = [];
  let noiseFloor = 0.008;
  let peakSpeechRms = 0;
  let heardVoice = false;
  let speechStartedAt = 0;
  let lastVoiceAt = 0;
  let activeStreak = 0;
  let speechTicks = 0;
  let earlyLoudStreak = 0;

  return {
    update(rms: number, now = Date.now()): AdaptiveVadSnapshot {
      const clampedRms = Number.isFinite(rms) && rms > 0 ? rms : 0;

      // Initial ambient calibration (~450 ms); exit early only on sustained (>= 2 ticks) loud voice,
      // ignoring single-tick mouse-click transients right after tapping the mic button.
      if (calibrating && !heardVoice) {
        if (now - startedAt < calibrationMs) {
          const minCal = calSamples.length > 0 ? Math.min(...calSamples) : 0.008;
          const isEarlyLoud = clampedRms > Math.max(0.04, minCal * 2.5);
          if (isEarlyLoud) {
            earlyLoudStreak++;
          } else {
            earlyLoudStreak = 0;
          }
          if (earlyLoudStreak >= 2) {
            noiseFloor = Math.max(0.002, Math.min(0.14, minCal));
            calibrating = false;
          } else {
            if (!isEarlyLoud) calSamples.push(clampedRms);
            if (calSamples.length > 0) {
              const sorted = [...calSamples].sort((a, b) => a - b);
              const lowerMedian = sorted[Math.floor(sorted.length * 0.4)] ?? clampedRms;
              noiseFloor = Math.max(0.002, Math.min(0.14, lowerMedian));
            }
            return {
              isForegroundSpeech: false,
              heardVoice: false,
              speechTicks: 0,
              shouldStop: false,
              stopReason: null,
              level: 0.04,
              noiseFloor,
              noisyRoom: noiseFloor >= 0.016,
            };
          }
        } else {
          calibrating = false;
        }
      }

      const noisyRoom = noiseFloor >= 0.016;
      const startThresh = Math.max(0.012, noiseFloor * 2.0 + 0.008);
      const keepThresh = Math.max(0.01, noiseFloor * 1.55 + 0.006, peakSpeechRms * 0.36);

      if (!heardVoice) {
        if (clampedRms >= startThresh) {
          activeStreak++;
          // Require >= 2 consecutive ticks (~200 ms) even in quiet rooms so a single mouse click
          // or background bump never triggers phantom speech or uploads silence to Whisper.
          const neededTicks = 2;
          if (activeStreak >= neededTicks) {
            heardVoice = true;
            speechStartedAt = now;
            lastVoiceAt = now;
            speechTicks += activeStreak;
            peakSpeechRms = Math.max(peakSpeechRms, clampedRms);
          }
        } else {
          activeStreak = 0;
          const alpha = clampedRms < noiseFloor ? 0.18 : 0.08;
          noiseFloor = Math.max(0.002, Math.min(0.14, noiseFloor * (1 - alpha) + clampedRms * alpha));
        }
      } else {
        if (clampedRms >= keepThresh) {
          activeStreak++;
          // In noisy rooms, require 2 consecutive ticks (~200 ms) after a pause so brief
          // background clatter/chatter spikes don't reset the trailing-silence timer.
          const inPause = now - lastVoiceAt > 350;
          if (!inPause || !noisyRoom || activeStreak >= 2) {
            lastVoiceAt = now;
            speechTicks++;
            if (clampedRms > peakSpeechRms) {
              peakSpeechRms = peakSpeechRms * 0.4 + clampedRms * 0.6;
            } else {
              peakSpeechRms = Math.max(clampedRms, peakSpeechRms * 0.994);
            }
          }
        } else {
          activeStreak = 0;
          peakSpeechRms *= 0.996;
          if (clampedRms < keepThresh * 0.85) {
            const alpha = clampedRms < noiseFloor ? 0.12 : 0.05;
            noiseFloor = Math.max(0.002, Math.min(0.14, noiseFloor * (1 - alpha) + clampedRms * alpha));
          }
        }
      }

      const effectiveTrailing = noisyRoom ? Math.min(trailingSilenceMs, 1700) : trailingSilenceMs;
      let shouldStop = false;
      let stopReason: AdaptiveVadSnapshot['stopReason'] = null;
      if (heardVoice && now - lastVoiceAt >= effectiveTrailing) {
        shouldStop = true;
        stopReason = 'trailing_silence';
      } else if (heardVoice && now - speechStartedAt >= maxSpeechMs) {
        shouldStop = true;
        stopReason = 'max_speech';
      } else if (!heardVoice && now - startedAt >= initialSilenceMs) {
        shouldStop = true;
        stopReason = 'initial_timeout';
      }

      const aboveFloor = Math.max(0, clampedRms - noiseFloor * 1.05);
      const denom = Math.max(0.05, (peakSpeechRms || startThresh * 2) - noiseFloor);
      const level = Math.min(1, aboveFloor / denom);

      return {
        isForegroundSpeech: heardVoice && now - lastVoiceAt <= 250,
        heardVoice,
        speechTicks,
        shouldStop,
        stopReason,
        level,
        noiseFloor,
        noisyRoom: noiseFloor >= 0.016,
      };
    },
  };
}

function requestMicStream(): Promise<MediaStream> {
  return navigator.mediaDevices
    .getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    })
    .catch(() => navigator.mediaDevices.getUserMedia({ audio: true }));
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
  let vadCtx: AudioContext | null = null;
  let vadTimer: ReturnType<typeof setInterval> | null = null;
  const chunks: BlobPart[] = [];
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let interimAbort: AbortController | null = null;
  let interimInFlight = false;
  let interimDisabled = false;
  let interimCount = 0;
  let lastInterimAt = 0;
  let lastInterimChunks = 0;
  let lastInterimTranscript = '';
  let firstVoiceAt = 0;
  let lastSpeechAt = 0;
  let lastNoisyFlag = false;
  let vadActive = false;
  let heardForegroundVoice = false;
  let skipUploadAsSilence = false;

  const cleanup = () => {
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (vadTimer) {
      clearInterval(vadTimer);
      vadTimer = null;
    }
    interimAbort?.abort();
    interimAbort = null;
    vadCtx?.close().catch(() => {});
    vadCtx = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    opts.onLevel?.(0);
  };

  const stopAsSilence = () => {
    if (stopped || aborted) return;
    stopped = true;
    skipUploadAsSilence = true;
    interimAbort?.abort();
    interimAbort = null;
    if (recorder && recorder.state === 'recording') {
      try {
        recorder.stop();
      } catch {
        cleanup();
        opts.onActivity?.('ended');
        opts.onSilence();
      }
    } else {
      cleanup();
      opts.onActivity?.('ended');
      opts.onSilence();
    }
  };

  const stopRecording = () => {
    if (stopped || aborted) return;
    stopped = true;
    interimAbort?.abort();
    interimAbort = null;
    opts.onActivity?.('transcribing');
    opts.onLevel?.(0);
    if (recorder && recorder.state === 'recording') {
      try {
        recorder.stop();
      } catch {
        cleanup();
      }
    }
  };

  requestMicStream()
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
        if (skipUploadAsSilence) {
          opts.onActivity?.('ended');
          opts.onSilence();
          return;
        }
        const finalMime = recorder?.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunks, { type: finalMime });
        if (blob.size < 400) {
          opts.onActivity?.('ended');
          opts.onSilence();
          return;
        }
        opts.onActivity?.('transcribing');
        try {
          const b64 = await blobToBase64(blob);
          const res = await requestServerTranscribe(b64, finalMime, opts.bcp47);
          if (aborted) return;
          if (res.ok) {
            opts.onActivity?.('ended');
            opts.onFinal(res.transcript, res.confidence);
          } else if (lastInterimTranscript) {
            opts.onActivity?.('ended');
            opts.onFinal(lastInterimTranscript, 0.8);
          } else if (res.error === 'EMPTY') {
            opts.onActivity?.('ended');
            opts.onSilence();
          } else {
            opts.onActivity?.('ended');
            const shouldCooldown =
              res.error === 'RATE_LIMITED' || res.error === 'FAILED' || res.error === 'OFFLINE';
            if (shouldCooldown && opts.mode === 'auto') {
              markServerSttBusy(isSpeechRecognitionSupported() ? 60_000 : 15_000);
              opts.onError(
                res.error === 'RATE_LIMITED' || isSpeechRecognitionSupported() ? 'stt_busy' : 'network_error',
              );
            } else {
              opts.onError(res.error === 'RATE_LIMITED' ? 'stt_busy' : 'network_error');
            }
          }
        } catch {
          if (aborted) return;
          if (lastInterimTranscript) {
            opts.onActivity?.('ended');
            opts.onFinal(lastInterimTranscript, 0.8);
          } else {
            opts.onActivity?.('ended');
            if (opts.mode === 'auto' && isSpeechRecognitionSupported()) {
              markServerSttBusy(60_000);
              opts.onError('stt_busy');
            } else {
              opts.onError('network_error');
            }
          }
        }
      };

      const maybeTriggerLiveCaption = (now: number) => {
        if (
          !opts.continuous ||
          stopped ||
          aborted ||
          interimDisabled ||
          interimInFlight ||
          interimCount >= 4 ||
          chunks.length < 5 ||
          chunks.length <= lastInterimChunks
        ) {
          return;
        }
        const dueFirst = lastInterimAt === 0 && firstVoiceAt > 0 && now - firstVoiceAt >= 1500;
        const dueNext = lastInterimAt > 0 && now - lastInterimAt >= 2600 && lastSpeechAt > lastInterimAt;
        if (!dueFirst && !dueNext) return;

        const snapMime = recorder?.mimeType || mime || 'audio/webm';
        const snapBlob = new Blob(chunks.slice(), { type: snapMime });
        if (snapBlob.size < 2800) return;

        interimInFlight = true;
        interimCount++;
        lastInterimAt = now;
        lastInterimChunks = chunks.length;
        const ctrl = new AbortController();
        interimAbort = ctrl;

        blobToBase64(snapBlob)
          .then((b64) => {
            if (stopped || aborted || ctrl.signal.aborted) return null;
            return requestServerTranscribe(b64, snapMime, opts.bcp47, {
              signal: ctrl.signal,
              timeoutMs: 5500,
            });
          })
          .then((res) => {
            if (!res || stopped || aborted) return;
            if (res.ok && res.transcript.trim()) {
              lastInterimTranscript = res.transcript.trim();
              opts.onInterim?.(lastInterimTranscript);
              opts.onActivity?.('speech');
            } else if (!res.ok && res.error === 'RATE_LIMITED') {
              interimDisabled = true;
            }
          })
          .catch(() => {
            // Silently ignore preview errors; final submit handles full clip
          })
          .finally(() => {
            interimInFlight = false;
            if (interimAbort === ctrl) interimAbort = null;
          });
      };

      recorder.start(250);
      opts.onActivity?.('audio');

      // Adaptive noise-floor + relative-peak VAD on the SAME MediaStream (zero mic conflict):
      // auto-submits hands-free once the worker finishes speaking, even in a noisy room.
      try {
        const Ctx =
          window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          vadCtx = new Ctx();
          vadCtx.resume().catch(() => {});
          const src = vadCtx.createMediaStreamSource(s);
          const analyser = vadCtx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.frequencyBinCount);
          const vad = createAdaptiveVad({
            continuous: Boolean(opts.continuous),
            initialSilenceMs: opts.silenceMs ?? (opts.continuous ? 8000 : 6500),
            trailingSilenceMs: opts.continuous ? (opts.trailingSilenceMs ?? 2000) : 1200,
            maxSpeechMs: opts.continuous ? 14000 : 5500,
          });

          vadActive = true;
          vadTimer = setInterval(() => {
            if (stopped || aborted) return;
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            const now = Date.now();
            const snap = vad.update(rms, now);

            opts.onLevel?.(snap.level);
            if (snap.noisyRoom !== lastNoisyFlag) {
              lastNoisyFlag = snap.noisyRoom;
              opts.onNoisyEnvironment?.(snap.noisyRoom);
            }

            if (snap.heardVoice) heardForegroundVoice = true;

            if (snap.isForegroundSpeech) {
              if (!firstVoiceAt) firstVoiceAt = now;
              lastSpeechAt = now;
              opts.onActivity?.(lastInterimTranscript ? 'speech' : 'sound');
            } else {
              opts.onActivity?.('audio');
            }

            if (snap.heardVoice) {
              maybeTriggerLiveCaption(now);
            }

            if (snap.shouldStop) {
              // CRITICAL: Never send pure silence to Whisper on initial_timeout — prevents
              // silence hallucinations when the worker taps mic and says nothing!
              if (snap.stopReason === 'initial_timeout' && !snap.heardVoice) {
                stopAsSilence();
              } else {
                stopRecording();
              }
            }
          }, 100);
        } else {
          opts.onActivity?.('sound');
          firstVoiceAt = Date.now();
          vadTimer = setInterval(() => {
            if (stopped || aborted) return;
            const now = Date.now();
            lastSpeechAt = now;
            maybeTriggerLiveCaption(now);
          }, 500);
        }
      } catch {
        opts.onActivity?.('sound');
      }

      // Guard hard max clip length (16 s for visit note, 8 s for short replies — always > initialSilenceMs)
      const capMs = opts.continuous ? 16000 : 8000;
      maxTimer = setTimeout(() => {
        if (vadActive && !heardForegroundVoice) {
          stopAsSilence();
        } else {
          stopRecording();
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
      if (recorder && recorder.state === 'recording') {
        if (vadActive && !heardForegroundVoice) {
          stopAsSilence();
        } else {
          stopRecording();
        }
      } else {
        stopped = true;
        cleanup();
        opts.onSilence();
      }
    },
    abort: () => {
      aborted = true;
      interimAbort?.abort();
      interimAbort = null;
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

let serverSttCooldownUntil = 0;

/** Temporarily route Auto mode to keyless Browser Web Speech after a 429 / provider outage. */
export function markServerSttBusy(durationMs = 60_000, now = Date.now()): void {
  serverSttCooldownUntil = Math.max(serverSttCooldownUntil, now + durationMs);
}

export function isServerSttInCooldown(now = Date.now()): boolean {
  return serverSttCooldownUntil > now;
}

export function resetServerSttCooldown(): void {
  serverSttCooldownUntil = 0;
}

/**
 * Start speech capture via the active SpeechAdapter.
 * - 'server-stt' (when configured): MediaRecorder → POST /api/transcribe (all browsers, DPDP-ready)
 * - 'auto': prefers server-stt when configured on server, automatically falling back to keyless
 *   Chrome/Edge Web Speech for 60 s if server STT hits 429 rate-limit or a provider outage.
 * - 'web-speech': browser Web Speech API
 */
export function startSpeechAdapter(opts: SpeechAdapterOptions): RecognitionHandle {
  const serverAllowed = opts.sttConfigured && (opts.mode === 'server-stt' || opts.mode === 'auto');
  const bypassForCooldown =
    opts.mode === 'auto' && isServerSttInCooldown() && isSpeechRecognitionSupported();
  if (serverAllowed && !bypassForCooldown) {
    return startMediaRecorderStt(opts);
  }
  return startRecognition({
    ...opts,
    lang: opts.bcp47,
  });
}
