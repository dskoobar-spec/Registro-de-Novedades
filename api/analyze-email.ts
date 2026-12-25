import { analyzeEmailWithGemini } from '../server/analyzeEmailHandler.ts';

interface VercelLikeRequest {
  method?: string;
  body?: { rawEmail?: unknown; knownVessels?: unknown } | string;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (payload: unknown) => void;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body) as { rawEmail?: unknown; knownVessels?: unknown })
        : req.body || {};

    if (typeof body.rawEmail !== 'string' || !body.rawEmail.trim()) {
      res.status(400).json({ ok: false, error: 'Debes enviar el texto del correo para analizarlo.' });
      return;
    }

    const vessels = Array.isArray(body.knownVessels)
      ? body.knownVessels.filter((v): v is string => typeof v === 'string')
      : [];

    const analysis = await analyzeEmailWithGemini(body.rawEmail, vessels);
    res.status(200).json({ ok: true, analysis });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al analizar el correo con IA.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ ok: false, error: message });
  }
}
