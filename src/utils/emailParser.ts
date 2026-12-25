import type { ParsedEmailDraft } from '../types/iss.ts';

const MEXICAN_PORTS = [
  'Coatzacoalcos',
  'Pajaritos',
  'Dos Bocas',
  'Veracruz',
  'Tuxpan',
  'Tampico',
  'Altamira',
  'Progreso',
  'Cozumel',
  'Manzanillo',
  'Lázaro Cárdenas',
  'Guaymas',
  'Puerto Vallarta',
  'Ensenada',
  'Mazatlán',
  'Topolobampo',
  'Salina Cruz',
  'Acapulco',
  'Ciudad del Carmen',
  'Seybaplaya',
  'Cayo Arcas',
  'Lerma',
  'Cabo San Lucas',
  'La Paz',
];

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Strips Sedna/Outlook reply chains, legal disclaimers, and redundant signatures
 * (ported from Correo ISS V5).
 */
export function cleanEmailThread(rawText: string): {
  subject: string;
  body: string;
} {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').trim();
  let subject = '';
  const subjectMatch = normalized.match(/^(?:Subject|Asunto)\s*:\s*(.+)$/im);
  if (subjectMatch) {
    subject = subjectMatch[1].trim();
  }

  // Cut off quoted history
  const splitPatterns = [
    /\n-{2,}\s*Original Message\s*-{2,}/i,
    /\nFrom:\s.+\nSent:\s/i,
    /\nDe:\s.+\nEnviado:\s/i,
    /\nOn\s.+wrote:\s*\n/i,
    /\nEl\s.+escribi[oó]:\s*\n/i,
    /\nCONFIDENTIALITY NOTICE/i,
    /\nThis email and any attachments are confidential/i,
  ];

  let body = normalized;
  for (const rx of splitPatterns) {
    const idx = body.search(rx);
    if (idx > 20) {
      body = body.slice(0, idx);
    }
  }

  // Remove header lines (From/To/Cc/Date/Subject/Sent)
  body = body
    .split('\n')
    .filter((line) => !/^(?:From|To|Cc|Sent|Date|Subject|De|Para|Enviado|Asunto|Job Ref)\s*:/i.test(line.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { subject, body };
}

export function extractVesselName(text: string): string {
  const patterns = [
    /\b(?:M\/V|MV|M\/T|MT|B\/T|BT|MS)\s+([A-Z0-9][A-Z0-9\s\-]{2,32}?)(?=\s*(?:\/|-|,|\bat\b|\ben\b|\bIMO\b|\bETA\b|\bPDA\b|\bCREW\b|\n|$))/i,
    /\b(?:Vessel|Buque|Ship)\s*[:\-]\s*([A-Z0-9][A-Z0-9\s\-]{2,32}?)(?=\s*(?:\/|,|\n|$))/i,
  ];
  for (const rx of patterns) {
    const m = text.match(rx);
    if (m && m[1]) {
      return m[1].trim().replace(/\s{2,}/g, ' ').toUpperCase();
    }
  }
  return 'POR DEFINIR';
}

export function extractMexicanPort(text: string): string {
  const haystack = stripAccents(text).toUpperCase();
  for (const port of MEXICAN_PORTS) {
    const needle = stripAccents(port).toUpperCase();
    if (haystack.includes(needle)) {
      return port;
    }
  }
  const explicit = text.match(/\b(?:Port|Puerto)\s*[:\-]\s*([A-Za-zÁÉÍÓÚÑñ\s]{3,28})/i);
  if (explicit) return explicit[1].trim();
  return 'Por confirmar';
}

export function extractCrewCounts(text: string): { on?: number; off?: number } {
  const onMatch =
    text.match(/(\d{1,2})\s*(?:crew|tripulantes?|seafarers?|pax)?\s*(?:sign[\s-]?on|on[\s-]?sign(?:ers?|ing)?|embark(?:ing)?|suben?)/i) ||
    text.match(/(?:sign[\s-]?on|on[\s-]?sign(?:ers?|ing)?|ON)\s*[:\-]?\s*(\d{1,2})/i);
  const offMatch =
    text.match(/(\d{1,2})\s*(?:crew|tripulantes?|seafarers?|pax)?\s*(?:sign[\s-]?off|off[\s-]?sign(?:ers?|ing)?|disembark(?:ing)?|bajan?)/i) ||
    text.match(/(?:sign[\s-]?off|off[\s-]?sign(?:ers?|ing)?|OFF)\s*[:\-]?\s*(\d{1,2})/i);

  return {
    on: onMatch ? Number(onMatch[1]) : undefined,
    off: offMatch ? Number(offMatch[1]) : undefined,
  };
}

export function inferMaritimeCategory(subject: string, body: string): {
  tipo: string;
  detailPrefix: string;
} {
  const combined = stripAccents(`${subject} ${body}`).toUpperCase();

  if (/\b(MEDICAL|DOCTOR|DENTIST|FIT[\s-]?TO[\s-]?FLY|HOSPITAL|CLINIC|AMBULANCE|MEDICO)\b/.test(combined)) {
    return { tipo: 'ASISTENCIA MÉDICA', detailPrefix: 'Coordinación de atención médica / evaluación Fit-to-Fly' };
  }
  if (/\b(CREW CHANGE|SIGN[\s-]?ON|SIGN[\s-]?OFF|EMBARK|DISEMBARK|TRIPULANTE|RELEVO|SHORE PASS)\b/.test(combined)) {
    return { tipo: 'CREW CHANGE', detailPrefix: 'Gestión de relevo de tripulación (inmigración, traslado y hotel)' };
  }
  if (/\b(SPARE PARTS|AIRWAY BILL|AWB|COURIER|DHL|FEDEX|CUSTOMS CLEARANCE|REPUESTOS|PARCEL)\b/.test(combined)) {
    return { tipo: 'SPARE PARTS', detailPrefix: 'Despacho aduanal y entrega a bordo de refacciones' };
  }
  if (/\b(BWTS|BALLAST WATER|UWHI|UNDERWATER|HULL INSPECTION|DIVER|BUZO|CLASS SURVEY|ISM|ISPS|AUDIT)\b/.test(combined)) {
    return { tipo: 'INSPECCIÓN / AUDITORÍA', detailPrefix: 'Coordinación de inspección técnica / auditoría a bordo' };
  }
  if (/\b(BUNKER|BARGE|BARCAZA|IFO|MGO|VLSFO|FUEL SUPPLY)\b/.test(combined)) {
    return { tipo: 'BUNKERING', detailPrefix: 'Coordinación de suministro de combustible / barcaza' };
  }
  if (/\b(PROFORMA|PDA|EPDA|PORT COST|DISBURSEMENT|ESTIMATE|COTIZACION|QUOTATION)\b/.test(combined)) {
    return { tipo: 'PDA', detailPrefix: 'Elaboración y envío de Proforma Disbursement Account (PDA)' };
  }
  if (/\b(LPA|PORT INFORMATION|RESTRICTIONS|DRAFT|MAX LOA|LINE UP|BERTH PROSPECTS)\b/.test(combined)) {
    return { tipo: 'LPA', detailPrefix: 'Solicitud de información portuaria y line-up (LPA)' };
  }
  if (/\b(NOMINATION|APPOINTMENT|NOMINACION|AGENCY APPOINTMENT|PROTECTING AGENT)\b/.test(combined)) {
    return { tipo: 'NOMINACIÓN', detailPrefix: 'Confirmación de nominación de agencia y apertura de escala' };
  }
  return { tipo: 'INFORMACIÓN', detailPrefix: 'Atención a solicitud operativa y seguimiento portuario' };
}

export function parseMaritimeEmail(rawText: string, now: Date = new Date()): ParsedEmailDraft {
  const { subject, body } = cleanEmailThread(rawText);
  const fullContext = `${subject}\n${body}`;

  const buque = extractVesselName(fullContext);
  const puerto = extractMexicanPort(fullContext);
  const { tipo, detailPrefix } = inferMaritimeCategory(subject, body);
  const crew = extractCrewCounts(fullContext);

  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');

  const crewSummaryParts: string[] = [];
  if (crew.on !== undefined) crewSummaryParts.push(`${crew.on} ON`);
  if (crew.off !== undefined) crewSummaryParts.push(`${crew.off} OFF`);
  const crewSuffix = crewSummaryParts.length > 0 ? ` (${crewSummaryParts.join(' / ')})` : '';

  const firstMeaningfulLines = body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 10 && !/^(dear|good\s+(morning|afternoon|day)|hi|hello|best regards|regards|thanks|saludos|buen d[ií]a)/i.test(l))
    .slice(0, 2)
    .join(' ');

  const cleanSnippet = firstMeaningfulLines.slice(0, 240);
  const requerimiento = cleanSnippet
    ? `${detailPrefix}${crewSuffix}. ${cleanSnippet}`
    : `${detailPrefix}${crewSuffix} para ${buque} en ${puerto}.`;

  const resolvedSubject =
    subject || `${tipo} — ${buque}${puerto !== 'Por confirmar' ? ` / ${puerto}` : ''}`;

  const confianza: 'alta' | 'media' =
    buque !== 'POR DEFINIR' && puerto !== 'Por confirmar' ? 'alta' : 'media';

  return {
    tipo,
    buque,
    puerto,
    asunto: resolvedSubject,
    requerimiento,
    fecha: `${yyyy}-${mm}-${dd} ${hh}:${min}`,
    tripulantesOn: crew.on,
    tripulantesOff: crew.off,
    confianza,
  };
}
