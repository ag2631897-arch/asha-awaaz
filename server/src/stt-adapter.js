// Environment-driven Indic / DPDP-compliant STT provider adapter (optional; off by default).
// Supports:
//  - Sarvam AI (India-hosted Indic ASR: saarika:v2 / saaras:v2)
//  - OpenAI-compatible Whisper / self-hosted Whisper / AI4Bharat IndicConformer gateways
// Never persists or logs raw patient audio or transcripts (DPDP Act 2023 privacy by design).

export function getSttConfig(env = process.env) {
  const provider = (env.STT_PROVIDER || '').trim().toLowerCase(); // 'sarvam' | 'whisper' | 'custom'
  const baseUrl = (env.STT_BASE_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (env.STT_API_KEY || '').trim();
  const model = (env.STT_MODEL || '').trim();
  const residency = (env.STT_DATA_RESIDENCY || (provider === 'sarvam' ? 'india' : 'configured')).trim();
  const configured = Boolean(baseUrl && (apiKey || provider === 'on-prem' || provider === 'indic-local'));
  return { provider: provider || 'none', baseUrl, apiKey, model, residency, configured };
}

export function isSttConfigured(env = process.env) {
  return getSttConfig(env).configured;
}

const BCP47_TO_ISO = {
  'hi-IN': 'hi',
  'mr-IN': 'mr',
  'bn-IN': 'bn',
  'en-IN': 'en',
};

const SILENCE_HALLUCINATION_RE =
  /^(thanks?\s+for\s+watching|thank\s+you(\s+very\s+much)?|please\s+subscribe|subscribe(\s+to\s+my\s+channel)?|subtitles\s+by|amara\.org|mbc\s*뉴스|you|bye|goodbye|okay|ok|धन्यवाद(\s+दोस्तों)?|शुक्रिया|नमस्कार|चैनल\s+को\s+सब्सक्राइब(\s+करें)?|सब्सक्राइब\s+करें|लाइक\s+करें|देखने\s+के\s+लिए\s+धन्यवाद|अगली\s+वीडियो\s+में\s+मिलते\s+हैं)[.!।,?\s]*$/i;

/**
 * Inspect Whisper / Indic STT response (including `verbose_json` segment metadata)
 * and strip silence-hallucinated segments so pure silence or fan noise never becomes
 * phantom patient names or visit types.
 */
export function extractCleanTranscript(data) {
  let transcript = (data?.transcript ?? data?.text ?? '').trim();
  let confidence = typeof data?.confidence === 'number' ? data.confidence : 0.9;

  if (Array.isArray(data?.segments) && data.segments.length > 0) {
    const kept = [];
    let logprobSum = 0;
    let logprobCount = 0;

    for (const seg of data.segments) {
      const segText = String(seg?.text ?? '').trim();
      if (!segText) continue;
      const noSpeech = typeof seg?.no_speech_prob === 'number' ? seg.no_speech_prob : 0;
      const avgLogprob = typeof seg?.avg_logprob === 'number' ? seg.avg_logprob : -0.2;
      const compRatio = typeof seg?.compression_ratio === 'number' ? seg.compression_ratio : 1;

      // Reject segments Whisper itself flags as non-speech / low-probability hallucination
      if (noSpeech >= 0.72) continue;
      if (noSpeech >= 0.52 && avgLogprob <= -0.95) continue;
      if (avgLogprob <= -1.35) continue;
      if (compRatio >= 2.6 && noSpeech >= 0.4) continue;
      if (SILENCE_HALLUCINATION_RE.test(segText)) continue;

      kept.push(segText);
      if (typeof seg?.avg_logprob === 'number') {
        logprobSum += avgLogprob;
        logprobCount++;
      }
    }

    transcript = kept.join(' ').trim();
    if (logprobCount > 0) {
      confidence = Math.max(0.1, Math.min(0.99, Math.round(Math.exp(logprobSum / logprobCount) * 100) / 100));
    }
  }

  // Reject empty, pure punctuation, known silence phrases, or single-word repetition artifacts
  // (e.g. Groq Whisper returning "झाल झाल" on pure digital silence), while preserving valid
  // doubled confirmations like "हाँ हाँ" / "नहीं नहीं" / "yes yes".
  const words = transcript.replace(/[.,!?।…]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const VALID_DOUBLED = new Set(['हाँ', 'हां', 'नहीं', 'नही', 'जी', 'सही', 'ठीक', 'होय', 'नाही', 'হ্যাঁ', 'না', 'yes', 'no', 'haan', 'nahin', 'nahi', 'sahi', 'theek']);
  const isRepeatedArtifact =
    words.length >= 2 &&
    words.every((w) => w.toLowerCase() === words[0].toLowerCase()) &&
    !VALID_DOUBLED.has(words[0].toLowerCase());

  if (
    !transcript ||
    /^[.\s,!?\-।…]+$/.test(transcript) ||
    SILENCE_HALLUCINATION_RE.test(transcript) ||
    isRepeatedArtifact
  ) {
    return { transcript: '', confidence: 0, empty: true };
  }

  return { transcript, confidence, empty: false };
}

/**
 * Forward in-memory audio buffer to the configured Indic/Whisper STT provider.
 * Audio stays strictly in RAM and is discarded once the request returns.
 */
export async function transcribeWithProvider(
  { audioBuffer, mimeType, languageCode },
  env = process.env,
  fetchFn = fetch,
) {
  const cfg = getSttConfig(env);
  if (!cfg.configured) {
    const err = new Error('STT_KEY_NOT_SET');
    err.code = 'STT_KEY_NOT_SET';
    throw err;
  }

  const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'm4a' : 'webm';
  const form = new FormData();
  const blob = new Blob([audioBuffer], { type: mimeType });
  form.append('file', blob, `visit.${ext}`);

  const headers = {};
  let endpoint = cfg.baseUrl;

  if (cfg.provider === 'sarvam') {
    // Sarvam AI India-hosted Speech-to-Text API
    if (!endpoint.endsWith('/speech-to-text')) endpoint = `${endpoint}/speech-to-text`;
    if (cfg.apiKey) headers['api-subscription-key'] = cfg.apiKey;
    form.append('model', cfg.model || 'saarika:v2');
    form.append('language_code', languageCode || 'hi-IN');
  } else {
    // OpenAI Whisper / Groq Whisper / self-hosted Faster-Whisper / AI4Bharat IndicConformer
    if (!endpoint.endsWith('/transcriptions') && !endpoint.endsWith('/transcribe')) {
      endpoint = `${endpoint}/audio/transcriptions`;
    }
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    if (cfg.model) form.append('model', cfg.model);
    const iso = BCP47_TO_ISO[languageCode] || 'hi';
    form.append('language', iso);
    // CRITICAL: Do NOT pass patient names or visit types in Whisper `prompt` — on silent/quiet
    // clips Whisper hallucinates words straight out of its own prompt! Use deterministic decoding
    // (`temperature=0`) + `verbose_json` so we can filter segments via `no_speech_prob`.
    form.append('temperature', '0');
    form.append('response_format', 'verbose_json');
  }

  const res = await fetchFn(endpoint, {
    method: 'POST',
    headers,
    body: form,
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const err = new Error(`STT HTTP ${res.status}`);
    err.code = 'STT_HTTP_ERROR';
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const cleaned = extractCleanTranscript(data);
  if (cleaned.empty) {
    const err = new Error('Empty transcript');
    err.code = 'STT_EMPTY';
    throw err;
  }

  return {
    transcript: cleaned.transcript,
    confidence: cleaned.confidence,
    provider: cfg.provider,
    residency: cfg.residency,
  };
}
