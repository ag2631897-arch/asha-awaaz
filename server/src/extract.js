// POST /api/extract handler with per-IP rate limiting, Zod validation and strict no-PII logging.

import { ExtractRequestSchema, validateLlmFields } from './schema.js';
import { callLlmProvider, isLlmConfigured } from './llm-adapter.js';

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;

export function createRateLimiter(maxPerWindow = MAX_PER_WINDOW, windowMs = WINDOW_MS) {
  const hits = new Map();
  return function checkRate(ip) {
    const now = Date.now();
    const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
    if (list.length >= maxPerWindow) {
      hits.set(ip, list);
      return false;
    }
    list.push(now);
    hits.set(ip, list);
    // Keep map bounded
    if (hits.size > 500) {
      for (const [k, v] of hits.entries()) {
        if (v.every((t) => now - t >= windowMs)) hits.delete(k);
      }
    }
    return true;
  };
}

export function createExtractHandler({ env = process.env, fetchFn = fetch, maxPerWindow = MAX_PER_WINDOW } = {}) {
  const allow = createRateLimiter(maxPerWindow);

  return async function extractHandler(req, res) {
    if (!isLlmConfigured(env)) {
      return res.status(501).json({ error: 'LLM_KEY_NOT_SET' });
    }

    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (!allow(ip)) {
      return res.status(429).json({ error: 'RATE_LIMITED' });
    }

    const parsed = ExtractRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({ error: 'INVALID_REQUEST' });
    }

    try {
      const rawJson = await callLlmProvider(parsed.data, env, fetchFn);
      const validated = validateLlmFields(rawJson);
      if (!validated) {
        return res.status(502).json({ error: 'LLM_SCHEMA_MISMATCH' });
      }
      return res.status(200).json({ fields: validated, source: 'llm' });
    } catch {
      // Never log transcript or provider payload (NFR-10, NFR-16).
      return res.status(502).json({ error: 'LLM_PROVIDER_ERROR' });
    }
  };
}
