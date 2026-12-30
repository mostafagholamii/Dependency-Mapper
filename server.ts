import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createApiRouter } from './server/api/router';
import { runDiscovery } from './server/discovery/orchestrator';

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
// In AI Studio container preview, binding 0.0.0.0 is required for the platform proxy.
// Standalone Linux deployments should set BIND_HOST=127.0.0.1 (documented in README & SECURITY.md).
const BIND_HOST = process.env.BIND_HOST ?? '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Mount REST API
  app.use('/api/v1', createApiRouter());

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, BIND_HOST, () => {
    console.log(`[dependency-mapper] server listening on http://${BIND_HOST}:${PORT}`);
    // Warm discovery cache after socket bind so port 3000 appears immediately
    void runDiscovery({ bindHost: BIND_HOST, port: PORT }).catch((err) => {
      console.error('[dependency-mapper] initial discovery failed:', err);
    });
  });
}

startServer().catch((err) => {
  console.error('[dependency-mapper] fatal startup error:', err);
  process.exit(1);
});
