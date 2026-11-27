// ASHA Awaaz Express server — serves static SPA + /api/health + optional /api/extract.
// Starts cleanly with zero environment variables or API keys (SRS FR-60, FR-61, FR-64).

import express from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLlmConfigured } from './llm-adapter.js';
import { createExtractHandler } from './extract.js';
import { getSttConfig, isSttConfigured } from './stt-adapter.js';
import { createTranscribeHandler } from './transcribe.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveStaticDir() {
  const dockerPublic = path.resolve(__dirname, '../public');
  if (fs.existsSync(path.join(dockerPublic, 'index.html'))) return dockerPublic;
  const localDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(path.join(localDist, 'index.html'))) return localDist;
  return null;
}

export function createApp({ env = process.env, fetchFn = fetch, staticDir = resolveStaticDir() } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      // Allow PWA manifest, Web Speech API & inline Vite styles without blocking localhost/HTTP demo use
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.get('/api/health', (_req, res) => {
    const stt = getSttConfig(env);
    res.status(200).json({
      status: 'ok',
      llm_configured: isLlmConfigured(env),
      stt_configured: stt.configured,
      stt_provider: stt.configured ? stt.provider : null,
      stt_residency: stt.configured ? stt.residency : null,
    });
  });

  app.post('/api/extract', express.json({ limit: '16kb' }), createExtractHandler({ env, fetchFn }));
  app.post('/api/transcribe', express.json({ limit: '6mb' }), createTranscribeHandler({ env, fetchFn }));

  if (staticDir) {
    app.use(
      express.static(staticDir, {
        index: 'index.html',
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'PAYLOAD_TOO_LARGE' });
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(422).json({ error: 'INVALID_JSON' });
    }
    return res.status(500).json({ error: 'INTERNAL_ERROR' });
  });

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const app = createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `ASHA Awaaz server listening on http://localhost:${port} (llm_configured=${isLlmConfigured()}, stt_configured=${isSttConfigured()})`,
    );
  });
}
