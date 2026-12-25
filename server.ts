import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { analyzeEmailWithGemini } from './server/analyzeEmailHandler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.post('/api/analyze-email', async (req, res) => {
    try {
      const { rawEmail, knownVessels } = (req.body || {}) as {
        rawEmail?: unknown;
        knownVessels?: unknown;
      };

      if (typeof rawEmail !== 'string' || !rawEmail.trim()) {
        res.status(400).json({ error: 'Debes enviar el texto del correo para analizarlo.' });
        return;
      }

      const vessels = Array.isArray(knownVessels)
        ? knownVessels.filter((v): v is string => typeof v === 'string')
        : [];

      const analysis = await analyzeEmailWithGemini(rawEmail, vessels);
      res.json({ ok: true, analysis });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Error al analizar el correo con IA.';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({ ok: false, error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ISS Marine Operations Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
