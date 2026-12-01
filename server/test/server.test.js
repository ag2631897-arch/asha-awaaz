// Server API tests using Node's built-in test runner (no extra deps).

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/index.js';

function startServer(opts = {}) {
  return new Promise((resolve) => {
    const app = createApp(opts);
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

test('GET /api/health reports ok and llm_configured=false, stt_configured=false without keys (TC-09)', async () => {
  const { server, base } = await startServer({ env: {} });
  try {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, {
      status: 'ok',
      llm_configured: false,
      stt_configured: false,
      stt_provider: null,
      stt_residency: null,
    });
  } finally {
    server.close();
  }
});

test('POST /api/transcribe returns 501 STT_KEY_NOT_SET when keyless, and 200 with mocked Sarvam STT', async () => {
  const keyless = await startServer({ env: {} });
  try {
    const res = await fetch(`${keyless.base}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: Buffer.from('fake-webm-audio-bytes-for-testing-1234567890').toString('base64'),
        mime_type: 'audio/webm',
        language_code: 'hi-IN',
      }),
    });
    assert.equal(res.status, 501);
    assert.deepEqual(await res.json(), { error: 'STT_KEY_NOT_SET' });
  } finally {
    keyless.server.close();
  }

  const env = {
    STT_PROVIDER: 'sarvam',
    STT_BASE_URL: 'https://api.sarvam.mock',
    STT_API_KEY: 'test-placeholder',
    STT_MODEL: 'saarika:v2',
    STT_DATA_RESIDENCY: 'india',
  };
  const mockSttFetch = async () => ({
    ok: true,
    json: async () => ({ transcript: 'सुनीता बेन सातवां महीना बीपी 150 बाय 95', confidence: 0.94 }),
  });
  const wired = await startServer({ env, fetchFn: mockSttFetch });
  try {
    const badMime = await fetch(`${wired.base}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: Buffer.from('fake-audio-bytes-12345678901234567890').toString('base64'),
        mime_type: 'text/plain',
      }),
    });
    assert.equal(badMime.status, 422);

    const ok = await fetch(`${wired.base}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: Buffer.from('fake-webm-audio-bytes-for-testing-1234567890').toString('base64'),
        mime_type: 'audio/webm',
        language_code: 'hi-IN',
      }),
    });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.provider, 'sarvam');
    assert.equal(body.residency, 'india');
    assert.ok(body.transcript.includes('सुनीता'));
  } finally {
    wired.server.close();
  }

  // Silence / hallucination / high no_speech_prob returns 200 empty instead of phantom patient/visit
  let capturedForm = null;
  const emptyMockFetch = async (_url, init) => {
    capturedForm = init.body;
    return {
      ok: true,
      json: async () => ({
        text: 'सुनीता बेन ANC',
        segments: [{ text: 'सुनीता बेन ANC', no_speech_prob: 0.91, avg_logprob: -1.1 }],
      }),
    };
  };
  const emptySrv = await startServer({
    env: { ...env, STT_PROVIDER: 'whisper' },
    fetchFn: emptyMockFetch,
  });
  try {
    const res = await fetch(`${emptySrv.base}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: Buffer.from('fake-webm-audio-bytes-for-testing-1234567890').toString('base64'),
        mime_type: 'audio/webm',
        language_code: 'hi-IN',
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.empty, true);
    assert.equal(body.transcript, '');
    // Whisper request must NOT inject patient names via prompt and must request verbose_json
    assert.equal(capturedForm.get('prompt'), null);
    assert.equal(capturedForm.get('response_format'), 'verbose_json');
  } finally {
    emptySrv.server.close();
  }

  // Real speech segment is kept while trailing silent hallucination segment is stripped
  const mixedMockFetch = async () => ({
    ok: true,
    json: async () => ({
      text: 'सुनीता बेन सातवाँ महीना धन्यवाद',
      segments: [
        { text: 'सुनीता बेन सातवाँ महीना', no_speech_prob: 0.06, avg_logprob: -0.22 },
        { text: 'धन्यवाद', no_speech_prob: 0.89, avg_logprob: -0.95 },
      ],
    }),
  });
  const mixedSrv = await startServer({
    env: { ...env, STT_PROVIDER: 'whisper' },
    fetchFn: mixedMockFetch,
  });
  try {
    const res = await fetch(`${mixedSrv.base}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio_base64: Buffer.from('fake-webm-audio-bytes-for-testing-1234567890').toString('base64'),
        mime_type: 'audio/webm',
        language_code: 'hi-IN',
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.transcript, 'सुनीता बेन सातवाँ महीना');
  } finally {
    mixedSrv.server.close();
  }
});

test('POST /api/extract returns 501 LLM_KEY_NOT_SET when keyless (TC-09)', async () => {
  const { server, base } = await startServer({ env: {} });
  try {
    const res = await fetch(`${base}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Sunita ben saatvaan mahina', today: '2026-11-27' }),
    });
    assert.equal(res.status, 501);
    assert.deepEqual(await res.json(), { error: 'LLM_KEY_NOT_SET' });
  } finally {
    server.close();
  }
});

test('POST /api/extract validates body (422) and accepts valid mocked LLM response (200)', async () => {
  const env = {
    LLM_PROVIDER: 'mock',
    LLM_BASE_URL: 'https://mock.local/v1',
    LLM_API_KEY: 'test-key-placeholder',
    LLM_MODEL: 'mock-model',
  };
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [
        {
          message: {
            content: JSON.stringify({
              patient_name: 'Sunita',
              visit_type: 'ANC',
              pregnancy_month: 7,
              bp_systolic: 150,
              bp_diastolic: 95,
              hemoglobin_gdl: 6.8,
              ifa_tablets_count: 30,
              vaccines_given: ['td_1'],
              fetal_movement: 'reduced',
              special_pregnancy: 'premature',
              medicines_given: ['iron'],
              next_visit_date: '2026-12-15',
            }),
          },
        },
      ],
    }),
  });

  const { server, base } = await startServer({ env, fetchFn: mockFetch });
  try {
    const bad = await fetch(`${base}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: '', today: 'not-a-date' }),
    });
    assert.equal(bad.status, 422);

    const ok = await fetch(`${base}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Sunita ben saatvaan mahina', today: '2026-11-27' }),
    });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.source, 'llm');
    assert.equal(body.fields.patient_name, 'Sunita');
    assert.equal(body.fields.bp_systolic, 150);
    assert.equal(body.fields.hemoglobin_gdl, 6.8);
    assert.equal(body.fields.special_pregnancy, 'premature');
    assert.deepEqual(body.fields.vaccines_given, ['td_1']);
  } finally {
    server.close();
  }
});

test('POST /api/extract rejects invalid/out-of-range LLM output with 502', async () => {
  const env = {
    LLM_PROVIDER: 'mock',
    LLM_BASE_URL: 'https://mock.local/v1',
    LLM_API_KEY: 'test-key-placeholder',
    LLM_MODEL: 'mock-model',
  };
  const badFetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [{ message: { content: JSON.stringify({ bp_systolic: 999 }) } }],
    }),
  });

  const { server, base } = await startServer({ env, fetchFn: badFetch });
  try {
    const res = await fetch(`${base}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Sunita ben BP 999', today: '2026-11-27' }),
    });
    assert.equal(res.status, 502);
  } finally {
    server.close();
  }
});
