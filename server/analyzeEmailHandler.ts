import { GoogleGenAI } from '@google/genai';
import type { EmailThreadMessage, ParsedEmailDraft } from '../src/types/iss.ts';
import { extractEmailDate } from '../src/utils/emailParser.ts';

const ALLOWED_CATEGORIES = [
  'ASISTENCIA MÉDICA',
  'CREW CHANGE',
  'SPARE PARTS',
  'PDA',
  'NOMINACIÓN',
  'INSPECCIÓN / AUDITORÍA',
  'BUNKERING',
  'LPA',
  'RESTRICCIONES PORTUARIAS',
  'DESPACHO ADUANAL',
  'CONTROL ETA / ITINERARIO',
  'DISPONIBILIDAD DE ATRAQUE',
  'SUMINISTROS',
  'RESIDUOS',
  'PERMISOS',
  'TRANSPORTE Y LOGÍSTICA',
  'ACCESOS Y SEGURIDAD',
  'DOCUMENTACIÓN',
  'FACTURACIÓN',
  'PAGOS',
  'CONSULTA TÉCNICA',
  'COTIZACIÓN',
  'INFORMACIÓN',
] as const;

const SYSTEM_INSTRUCTION = `Eres un coordinador senior de operaciones marítimas de Inchcape Shipping Services (ISS) México.
Tu tarea es leer y analizar íntegramente un correo electrónico marítimo —o una cadena completa de correos (Outlook, Gmail, Sedna) en CUALQUIER idioma (inglés, español, francés, alemán, portugués, chino, etc.)— y generar el registro operativo 100% EN ESPAÑOL para la mesa de Requerimientos.

REGLA ABSOLUTA DE IDIOMA (OBLIGATORIA):
- TODOS los textos de salida ("asunto", "requerimiento", "solicitudOriginal", "cambiosPosteriores", "hilo[].resumen", "hilo[].cambiosDetectados") DEBEN redactarse ESTRICTAMENTE EN ESPAÑOL natural y profesional, sin importar en qué idioma esté el correo original.
- NUNCA copies ni mezcles frases en inglés ni en otro idioma dentro del requerimiento sintetizado o del asunto. Traduce todo al español (solo conserva intactos los nombres propios de buques, códigos AWB/IMO y siglas técnicas estándar como ETA, ETB, ETD, PDA, FDA, INM, AWB, ON/OFF, UWHI).

REGLAS CRÍTICAS DE ANÁLISIS:
1. BUQUE: Identifica el nombre exacto del buque en MAYÚSCULAS SIN prefijos como MT, MV, M/T, M/V, B/T, MS (ej. "STENA IMPERATIVE", "ATLANTIC LARCH", "PIS BALI"). Jamás confundas toneladas métricas ("38,000 MT ULSD") con el nombre del buque. Si el correo menciona uno de los buques conocidos de la flota proporcionados, úsalo en formato limpio. Si realmente no existe ningún buque mencionado, devuelve "POR DEFINIR".
2. PUERTO: Identifica el puerto mexicano correspondiente (normaliza terminales al puerto oficial: Pajaritos -> Coatzacoalcos, Monoboya -> Dos Bocas, Punta Langosta / Puerta Maya -> Cozumel, Bahía Norte -> Veracruz, SSA México / ZLO -> Manzanillo, Pichilingue -> La Paz, etc.). Si no se menciona puerto, devuelve "Por confirmar".
3. CATEGORÍA PRINCIPAL (tipo): Selecciona la categoría más precisa de esta lista exacta: ${ALLOWED_CATEGORIES.join(', ')}. Si el correo incluye otros temas secundarios, colócalos en temasSecundarios.
4. CADENAS DE CORREOS (HILO CRONOLÓGICO):
   - Detecta cuántos mensajes reales forman el correo pegado (mensajesDetectados).
   - Ordena el hilo en orden CRONOLÓGICO ESTRICTO: desde el mensaje 1 (rol: "original", el más antiguo que originó la solicitud) hasta el último mensaje (rol: "ultimo", la actualización más reciente), marcando intermedios como "seguimiento".
   - Separa con claridad en español:
     * solicitudOriginal: qué se pidió originalmente en el primer correo (100% en español claro y profesional).
     * cambiosPosteriores: lista concisa en español de CADA cambio, actualización, cancelación, reprogramación (ETA/ETB/ETD), ajuste de tripulantes (ON/OFF), o servicio/concepto adicional solicitado en respuestas posteriores. Si es un solo correo sin cadena, devuelve [].
5. REQUERIMIENTO SINTETIZADO (requerimiento): Redacta un resumen operativo ejecutivo 100% EN ESPAÑOL, directo y útil para el equipo de operaciones y reportes de Teams/WhatsApp:
   - Si es un correo único: sintetiza claramente en español el motivo real, acción requerida, cantidades clave (ej. 5 ON / 4 OFF, toneladas, guía AWB, fechas ETA) y urgencia.
   - Si es una cadena con cambios o adiciones: integra el estado VIGENTE en español y refleja claramente qué se solicitó originalmente y qué cambió o se agregó después (ej. "Solicitud original de ... Posteriormente se actualizó ... y se agregó ...").
6. ASUNTO: Redacta un asunto ejecutivo breve 100% EN ESPAÑOL (sin "RE:/FW:") que resuma de qué trata el correo.
7. TRIPULANTES: Si aplica Crew Change, devuelve tripulantesOn y tripulantesOff con las cifras VIGENTES más recientes (o null si no aplica).
8. CONFIANZA: "alta" si identificaste buque, puerto y solicitud con claridad; "media" si falta algún dato o es ambiguo.

Responde EXCLUSIVAMENTE con el objeto JSON válido acorde al esquema.`;

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    tipo: { type: 'string' },
    temasSecundarios: { type: 'array', items: { type: 'string' } },
    buque: { type: 'string' },
    puerto: { type: 'string' },
    asunto: { type: 'string' },
    requerimiento: { type: 'string' },
    solicitudOriginal: { type: 'string' },
    cambiosPosteriores: { type: 'array', items: { type: 'string' } },
    mensajesDetectados: { type: 'integer' },
    hilo: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer' },
          remitente: { type: 'string' },
          fecha: { type: 'string' },
          rol: { type: 'string', enum: ['original', 'seguimiento', 'ultimo'] },
          resumen: { type: 'string' },
          cambiosDetectados: { type: 'array', items: { type: 'string' } },
        },
        required: ['index', 'remitente', 'fecha', 'rol', 'resumen', 'cambiosDetectados'],
      },
    },
    tripulantesOn: { type: ['integer', 'null'] },
    tripulantesOff: { type: ['integer', 'null'] },
    confianza: { type: 'string', enum: ['alta', 'media'] },
  },
  required: [
    'tipo',
    'temasSecundarios',
    'buque',
    'puerto',
    'asunto',
    'requerimiento',
    'solicitudOriginal',
    'cambiosPosteriores',
    'mensajesDetectados',
    'hilo',
    'confianza',
  ],
};

interface GeminiEmailAnalysisPayload {
  tipo?: string;
  temasSecundarios?: string[];
  buque?: string;
  puerto?: string;
  asunto?: string;
  requerimiento?: string;
  solicitudOriginal?: string;
  cambiosPosteriores?: string[];
  mensajesDetectados?: number;
  hilo?: Array<{
    index?: number;
    remitente?: string;
    fecha?: string;
    rol?: string;
    resumen?: string;
    cambiosDetectados?: string[];
  }>;
  tripulantesOn?: number | null;
  tripulantesOff?: number | null;
  confianza?: 'alta' | 'media';
}

function cleanVesselOutput(raw: string | undefined): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^(?:M\s*\/\s*[VT]|MV|MT|B\s*\/\s*T|BT|MS|S\/S)\s+/i, '')
    .trim()
    .toUpperCase();
  return cleaned || 'POR DEFINIR';
}

function extractTextFromInteraction(interaction: unknown): string {
  const rec = interaction as {
    output_text?: string;
    outputs?: Array<{ type?: string; text?: string }>;
  };
  if (typeof rec?.output_text === 'string' && rec.output_text.trim()) {
    return rec.output_text.trim();
  }
  if (Array.isArray(rec?.outputs)) {
    const textPart = rec.outputs.find((o) => typeof o?.text === 'string' && o.text.trim());
    if (textPart?.text) return textPart.text.trim();
  }
  return '';
}

function stripJsonFence(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
}

function resolveServerGeminiApiKey(): string | null {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.API_KEY,
  ];
  for (const raw of candidates) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (
      trimmed &&
      trimmed !== 'MY_GEMINI_API_KEY' &&
      trimmed !== 'YOUR_GEMINI_API_KEY'
    ) {
      return trimmed;
    }
  }
  return null;
}

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /\b(429|500|502|503|504|UNAVAILABLE|DEADLINE_EXCEEDED|ETIMEDOUT|ECONNRESET)\b/i.test(msg);
}

function formatGeminiUpstreamError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (/API_KEY_INVALID|INVALID_ARGUMENT.*API key|API key not valid/i.test(raw)) {
    return new Error(
      'La clave GEMINI_API_KEY configurada no es válida. Verifica tu clave en Settings > Secrets y recarga la app.'
    );
  }
  if (/PERMISSION_DENIED|\b403\b/i.test(raw)) {
    return new Error(
      'La clave GEMINI_API_KEY no tiene permiso para el modelo de análisis. Verifica tu clave en Settings > Secrets.'
    );
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(raw)) {
    return new Error(
      'Se alcanzó temporalmente el límite de solicitudes de IA. Espera unos segundos e intenta de nuevo, o revisa tu clave en Settings > Secrets.'
    );
  }
  return err instanceof Error ? err : new Error('Error al analizar el correo con IA.');
}

export async function analyzeEmailWithGemini(
  rawEmail: string,
  knownVessels: string[] = []
): Promise<ParsedEmailDraft> {
  const apiKey = resolveServerGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY no está configurada en el servidor. Verifica tu clave de Gemini en Settings > Secrets (o en las variables de entorno del servidor si la publicaste externamente) y vuelve a intentarlo.'
    );
  }

  const trimmedEmail = String(rawEmail || '').trim();
  if (trimmedEmail.length < 10) {
    throw new Error('Pega el contenido completo del correo antes de solicitar el análisis con IA.');
  }
  if (trimmedEmail.length > 60000) {
    throw new Error('El correo excede el límite de 60,000 caracteres permitidos.');
  }

  const sanitizedFleet = Array.isArray(knownVessels)
    ? knownVessels
        .map((v) => String(v || '').trim())
        .filter((v) => v.length >= 2)
        .slice(0, 100)
    : [];

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const fleetHint =
    sanitizedFleet.length > 0
      ? `BUQUES ACTIVOS EN FLOTA ISS (úsalos como referencia si coinciden):\n${sanitizedFleet.join(', ')}\n\n`
      : '';

  const userPrompt = `${fleetHint}CORREO O CADENA DE CORREOS A ANALIZAR:\n"""\n${trimmedEmail}\n"""`;

  let interaction: unknown;
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: userPrompt,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
        store: false,
      });
      lastError = undefined;
      break;
    } catch (err) {
      lastError = err;
      if (attempt === 0 && isTransientGeminiError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      throw formatGeminiUpstreamError(err);
    }
  }

  if (lastError) {
    throw formatGeminiUpstreamError(lastError);
  }

  const rawJson = stripJsonFence(extractTextFromInteraction(interaction));
  if (!rawJson) {
    throw new Error('El modelo de IA no devolvió contenido analizable. Intenta nuevamente.');
  }

  let parsed: GeminiEmailAnalysisPayload;
  try {
    parsed = JSON.parse(rawJson) as GeminiEmailAnalysisPayload;
  } catch {
    throw new Error('No se pudo interpretar la respuesta estructurada de la IA.');
  }

  const hilo: EmailThreadMessage[] = Array.isArray(parsed.hilo)
    ? parsed.hilo.map((item, idx) => ({
        index: typeof item.index === 'number' && item.index > 0 ? item.index : idx + 1,
        remitente: String(item.remitente || 'Remitente').trim(),
        fecha: String(item.fecha || '').trim(),
        rol:
          item.rol === 'original' || item.rol === 'seguimiento' || item.rol === 'ultimo'
            ? item.rol
            : idx === 0
              ? 'original'
              : idx === (parsed.hilo?.length ?? 1) - 1
                ? 'ultimo'
                : 'seguimiento',
        resumen: String(item.resumen || '').trim(),
        cambiosDetectados: Array.isArray(item.cambiosDetectados)
          ? item.cambiosDetectados.map((c) => String(c).trim()).filter(Boolean)
          : [],
      }))
    : [];

  const cambiosPosteriores = Array.isArray(parsed.cambiosPosteriores)
    ? parsed.cambiosPosteriores.map((c) => String(c).trim()).filter(Boolean)
    : [];

  const temasSecundarios = Array.isArray(parsed.temasSecundarios)
    ? parsed.temasSecundarios.map((t) => String(t).trim().toUpperCase()).filter(Boolean)
    : [];

  const buque = cleanVesselOutput(parsed.buque);
  const puerto = String(parsed.puerto || 'Por confirmar').trim() || 'Por confirmar';
  const tipo = String(parsed.tipo || 'INFORMACIÓN').trim().toUpperCase() || 'INFORMACIÓN';
  const solicitudOriginal = String(parsed.solicitudOriginal || parsed.requerimiento || '').trim();
  const requerimiento = String(parsed.requerimiento || solicitudOriginal).trim();
  const asunto = String(parsed.asunto || `${tipo} — ${buque}`).trim();
  const mensajesDetectados =
    typeof parsed.mensajesDetectados === 'number' && parsed.mensajesDetectados >= 1
      ? parsed.mensajesDetectados
      : Math.max(1, hilo.length);

  return {
    tipo,
    temasSecundarios: temasSecundarios.filter((t) => t !== tipo),
    buque,
    puerto,
    asunto,
    requerimiento,
    solicitudOriginal,
    cambiosPosteriores,
    mensajesDetectados,
    hilo,
    fecha: extractEmailDate(trimmedEmail, new Date()),
    tripulantesOn: typeof parsed.tripulantesOn === 'number' ? parsed.tripulantesOn : undefined,
    tripulantesOff: typeof parsed.tripulantesOff === 'number' ? parsed.tripulantesOff : undefined,
    confianza: parsed.confianza === 'alta' ? 'alta' : buque !== 'POR DEFINIR' && puerto !== 'Por confirmar' ? 'alta' : 'media',
    origenAnalisis: 'ia',
  };
}
