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
    // OpenAI Whisper / self-hosted Faster-Whisper / AI4Bharat IndicConformer gateway
    if (!endpoint.endsWith('/transcriptions') && !endpoint.endsWith('/transcribe')) {
      endpoint = `${endpoint}/audio/transcriptions`;
    }
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    if (cfg.model) form.append('model', cfg.model);
    const iso = BCP47_TO_ISO[languageCode] || 'hi';
    form.append('language', iso);
    form.append(
      'prompt',
      'आशा विज़िट: सुनीता बेन, आशा देवी, चौथा महीना, सातवाँ महीना, बीपी 118 बाय 76, 150 बाय 95, आयरन, कैल्शियम की गोली दी, अगली विज़िट 15 तारीख, हाँ, नहीं, 140।',
    );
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
    throw err;
  }

  const data = await res.json();
  const transcript = (data?.transcript ?? data?.text ?? '').trim();
  const confidence = typeof data?.confidence === 'number' ? data.confidence : 0.9;
  if (!transcript || /^[.\s,!?\-।…]+$/.test(transcript)) {
    const err = new Error('Empty transcript');
    err.code = 'STT_EMPTY';
    throw err;
  }

  return {
    transcript,
    confidence,
    provider: cfg.provider,
    residency: cfg.residency,
  };
}
