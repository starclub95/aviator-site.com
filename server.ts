import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './server/routes.ts';
import { gameEngine } from './server/gameEngine.ts';
import { db } from './server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);

  // Allow larger payloads for compressed payment screenshot data URLs
  app.use(express.json({ limit: '6mb' }));
  app.use(express.urlencoded({ extended: true, limit: '6mb' }));

  app.use('/api', createApiRouter());

  // Error handler for API routes (e.g., multer errors)
  app.use('/api', (err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(400).json({ error: err.message || 'Bad request' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '.');
    const staticRoot = distDir.endsWith(`${path.sep}dist`) ? distDir : path.resolve(__dirname, 'dist');
    app.use(express.static(staticRoot));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(staticRoot, 'index.html'));
    });
  }

  await db.hydrateFromSupabase();

  const server = http.createServer(app);
  gameEngine.attach(server);

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Aviator Game Server running on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
