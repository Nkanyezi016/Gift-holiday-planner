import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import express from 'express';
import { createSuggester } from './ai.ts';
import { createApp } from './app.ts';
import { Db } from './db.ts';

const root = resolve(import.meta.dirname, '..');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || 3000;
const db = new Db(process.env.MPHO_DB || join(root, 'data', 'mpho.db'));
const suggester = createSuggester(process.env);
const app = createApp(db, suggester, process.env.MPHO_SIGN_IN === 'on');
const server = createServer(app);

if (production) {
  const dist = join(root, 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('There is no build yet. Run "npm run build" first.');
    process.exit(1);
  }
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    next();
  });
  app.use('/assets', express.static(join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.use((_req, res) => void res.sendFile(join(dist, 'index.html')));
} else {
  // One process and one address in development: Vite serves the client from inside this server.
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({ root, server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
  app.use(vite.middlewares);
}

server.listen(port, () => {
  console.log(`MPHO is running at http://localhost:${port}`);
  console.log(suggester ? 'Gift ideas: Claude is available, with the built-in library as backup.' : 'Gift ideas: built-in library. See .env.example to offer Claude as well.');
});
const stop = () => {
  server.close(() => { db.sql.close(); process.exit(0); });
  server.closeAllConnections();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
