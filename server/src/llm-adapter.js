// Environment-driven OpenAI-compatible LLM adapter (optional; off by default, TRD §8).
// Never logs transcripts or secrets.

export function getLlmConfig(env = process.env) {
  const provider = (env.LLM_PROVIDER || '').trim();
  const baseUrl = (env.LLM_BASE_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (env.LLM_API_KEY || '').trim();
  const model = (env.LLM_MODEL || '').trim();
  const configured = Boolean(apiKey && baseUrl && model);
  return { provider, baseUrl, apiKey, model, configured };
}

export function isLlmConfigured(env = process.env) {
  return getLlmConfig(env).configured;
}

const SYSTEM_PROMPT = [
  'You extract structured fields from a short Hindi/Hinglish ASHA community health home-visit note.',
  'Return STRICT JSON ONLY matching these keys:',
  'patient_name (string|null, strip honorifics like ben/didi/ji/devi),',
  'visit_type ("ANC"|"HBNC"|"HBYC"|"OTHER"|null),',
  'hbnc_day (one of 1,3,7,14,21,28,42 or null),',
  'pregnancy_month (1..10 where 10 = post-term/overdue, or null),',
  'child_age_months (0..60 or null),',
  'bp_systolic (60..260 or null), bp_diastolic (30..160 or null),',
  'temperature_c (34..43 or null, convert Fahrenheit to Celsius),',
  'weight_kg (0.5..150 or null),',
  'medicines_given (string array using canonical keys like iron, calcium, folic_acid, ors, zinc, paracetamol, albendazole, vitamin_a),',
  'advice (string|null),',
  'next_visit_date ("YYYY-MM-DD"|null resolved relative to today).',
  'NEVER GUESS. If a field is missing, unclear, or out of range, set it to null.',
].join(' ');

function stripFences(text) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

export async function callLlmProvider({ transcript, locale, today }, env = process.env, fetchFn = fetch) {
  const cfg = getLlmConfig(env);
  if (!cfg.configured) {
    const err = new Error('LLM_KEY_NOT_SET');
    err.code = 'LLM_KEY_NOT_SET';
    throw err;
  }

  const endpoint = cfg.baseUrl.endsWith('/chat/completions')
    ? cfg.baseUrl
    : `${cfg.baseUrl}/chat/completions`;

  const res = await fetchFn(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: JSON.stringify({ transcript, locale, today }),
        },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const err = new Error(`LLM HTTP ${res.status}`);
    err.code = 'LLM_HTTP_ERROR';
    throw err;
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    const err = new Error('Empty LLM content');
    err.code = 'LLM_INVALID_OUTPUT';
    throw err;
  }

  return JSON.parse(stripFences(content));
}
