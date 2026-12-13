import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { seedDatabase } from './server/db.ts';
import { createApiRouter } from './server/routes.ts';

async function startServer(): Promise<void> {
  seedDatabase(false);

  const app = express();
  const PORT = Number(process.env.PORT ?? 3000);
  const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(path.resolve(process.cwd(), 'dist/index.html'));

  app.use('/api', createApiRouter());

  if (!isProd || process.env.NODE_ENV !== 'production') {
    // Use Vite middleware in development (HMR disabled by AI Studio env)
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CryptoMerch server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
