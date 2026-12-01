// POST /api/transcribe handler — accepts base64-encoded browser MediaRecorder audio
// (works in Chrome, Firefox, Safari, Brave & embedded webviews) and forwards to
// configured DPDP-compliant Indic STT (Sarvam / self-hosted Whisper / AI4Bharat IndicConformer).
// Returns 501 STT_KEY_NOT_SET when keyless. Never logs or stores audio.

import { z } from 'zod';
import { createRateLimiter } from './extract.js';
import { getSttConfig, isSttConfigured, transcribeWithProvider } from './stt-adapter.js';

const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB (~2 min webm audio)
const ALLOWED_MIME = /^audio\/(webm|ogg|mp4|mpeg|wav|x-m4a)(;.*)?$/i;

const TranscribeSchema = z.object({
  audio_base64: z.string().min(32).max(6_000_000),
  mime_type: z.string().max(80).refine((m) => ALLOWED_MIME.test(m), 'Invalid audio MIME type'),
  language_code: z.enum(['hi-IN', 'mr-IN', 'bn-IN', 'en-IN']).optional().default('hi-IN'),
});

export function createTranscribeHandler({ env = process.env, fetchFn = fetch, maxPerWindow = 60 } = {}) {
  const allow = createRateLimiter(maxPerWindow);

  return async function transcribeHandler(req, res) {
    if (!isSttConfigured(env)) {
      return res.status(501).json({ error: 'STT_KEY_NOT_SET' });
    }

    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (!allow(ip)) {
      return res.status(429).json({ error: 'RATE_LIMITED' });
    }

    const parsed = TranscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({ error: 'INVALID_AUDIO_REQUEST' });
    }

    const audioBuffer = Buffer.from(parsed.data.audio_base64, 'base64');
    if (audioBuffer.length === 0 || audioBuffer.length > MAX_AUDIO_BYTES) {
      return res.status(413).json({ error: 'AUDIO_TOO_LARGE' });
    }

    try {
      const result = await transcribeWithProvider(
        {
          audioBuffer,
          mimeType: parsed.data.mime_type,
          languageCode: parsed.data.language_code,
        },
        env,
        fetchFn,
      );
      return res.status(200).json(result);
    } catch (err) {
      if (err && err.code === 'STT_EMPTY') {
        const cfg = getSttConfig(env);
        return res.status(200).json({
          transcript: '',
          confidence: 0,
          empty: true,
          provider: cfg.provider,
          residency: cfg.residency,
        });
      }
      if (err && err.status === 429) {
        return res.status(429).json({ error: 'RATE_LIMITED' });
      }
      // Never log audio or transcript
      return res.status(502).json({ error: 'STT_PROVIDER_ERROR' });
    }
  };
}
