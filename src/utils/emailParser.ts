import type { EmailThreadMessage, ParsedEmailDraft } from '../types/iss.ts';

interface PortEntry {
  canonical: string;
  patterns: RegExp[];
}

const MEXICAN_PORT_ENTRIES: PortEntry[] = [
  { canonical: 'Coatzacoalcos', patterns: [/\bcoatzacoalcos\b/i, /\bpajaritos\b/i, /\blaguna\s+de\s+pajaritos\b/i] },
  { canonical: 'Dos Bocas', patterns: [/\bdos\s+bocas\b/i, /\bmonoboya\b/i] },
  { canonical: 'Veracruz', patterns: [/\bveracruz\b/i, /\bbah[ií]a\s+norte\b/i] },
  { canonical: 'Tuxpan', patterns: [/\btuxpan\b/i] },
  { canonical: 'Tampico', patterns: [/\btampico\b/i] },
  { canonical: 'Altamira', patterns: [/\baltamira\b/i] },
  { canonical: 'Progreso', patterns: [/\b(?:puerto\s+)?progreso\b/i] },
  { canonical: 'Cozumel', patterns: [/\bcozumel\b/i, /\bpunta\s+langosta\b/i, /\bpuerta\s+maya\b/i] },
  { canonical: 'Costa Maya', patterns: [/\bcosta\s+maya\b/i, /\bmahahual\b/i] },
  { canonical: 'Cancún', patterns: [/\bcanc[uú]n\b/i, /\bpuerto\s+morelos\b/i] },
  { canonical: 'Manzanillo', patterns: [/\bmanzanillo\b/i, /\bssa\s+m[eé]xico\b/i, /\bzlo\b/i] },
  { canonical: 'Lázaro Cárdenas', patterns: [/\bl[aá]zaro\s+c[aá]rdenas\b/i] },
  { canonical: 'Guaymas', patterns: [/\bguaymas\b/i] },
  { canonical: 'Puerto Vallarta', patterns: [/\bpuerto\s+vallarta\b/i] },
  { canonical: 'Ensenada', patterns: [/\bensenada\b/i] },
  { canonical: 'Mazatlán', patterns: [/\bmazatl[aá]n\b/i] },
  { canonical: 'Topolobampo', patterns: [/\btopolobampo\b/i] },
  { canonical: 'Salina Cruz', patterns: [/\bsalina\s+cruz\b/i] },
  { canonical: 'Acapulco', patterns: [/\bacapulco\b/i] },
  { canonical: 'Zihuatanejo', patterns: [/\bzihuatanejo\b/i, /\bixtapa\b/i] },
  { canonical: 'Ciudad del Carmen', patterns: [/\bciudad\s+del\s+carmen\b/i, /\bcd\.?\s*del\s+carmen\b/i] },
  { canonical: 'Seybaplaya', patterns: [/\bseybaplaya\b/i] },
  { canonical: 'Cayo Arcas', patterns: [/\bcayo\s+arcas\b/i] },
  { canonical: 'Lerma', patterns: [/\blerma\b/i] },
  { canonical: 'Cabo San Lucas', patterns: [/\bcabo\s+san\s+lucas\b/i] },
  { canonical: 'La Paz', patterns: [/\bla\s+paz\b/i, /\bpichilingue\b/i] },
];

interface CategoryRule {
  tipo: string;
  detailPrefix: string;
  rx: RegExp;
}

const MARITIME_CATEGORIES: CategoryRule[] = [
  {
    tipo: 'ASISTENCIA MÉDICA',
    detailPrefix: 'Asistencia médica a tripulante',
    rx: /\b(?:medical\s*(?:assistance|evacuation|repatriation|attention)|medevac|fit[\s-]?to[\s-]?fly|hospital(?:ization)?|dentist|doctor|clinic|ambulance|asistencia\s+m[eé]dica|atenci[oó]n\s+m[eé]dica|m[eé]dico)\b/i,
  },
  {
    tipo: 'CREW CHANGE',
    detailPrefix: 'Coordinación de cambio de tripulación',
    rx: /\b(?:crew\s*(?:change|rotation)|sign[\s-]?(?:on|off)|on[\s-]?sign(?:er)?s?|off[\s-]?sign(?:er)?s?|embark(?:ing|ation)?|disembark(?:ing|ation)?|cambio\s+de\s+tripulaci[oó]n|relevo\s+de\s+tripulaci[oó]n|tripulantes?\s+(?:embarcan|desembarcan|entrantes|salientes))\b/i,
  },
  {
    tipo: 'SPARE PARTS',
    detailPrefix: 'Despacho y entrega de refacciones (Spare Parts)',
    rx: /\b(?:spare\s*parts?|ship\s*spares?|refacciones|repuestos|replacement\s*parts?|airway\s*bill|\bawb\b|bwts\s+materials?|techcross|courier|dhl|fedex)\b/i,
  },
  {
    tipo: 'PDA',
    detailPrefix: 'Elaboración / actualización de Proforma Disbursement Account (PDA)',
    rx: /\b(?:epda|\bpda\b|proforma\s*(?:disbursement|invoice|account)|estimated\s*(?:disbursement|port\s+costs?)|port\s+costs?\s+estimate|cotizaci[oó]n\s+de\s+(?:escala|gastos\s+portuarios)|cuenta\s+proforma)\b/i,
  },
  {
    tipo: 'NOMINACIÓN',
    detailPrefix: 'Nominación de agencia y apertura de escala',
    rx: /\b(?:nomination|nominate|nominaci[oó]n|appoint(?:ment)?\s+(?:of\s+)?(?:port\s+|protecting\s+|husbandry\s+|charter\s+)?agent|agency\s+appointment|protecting\s+agent)\b/i,
  },
  {
    tipo: 'INSPECCIÓN / AUDITORÍA',
    detailPrefix: 'Coordinación de inspección técnica / auditoría a bordo',
    rx: /\b(?:uw?hi|underwater\s*(?:hull\s*)?(?:inspection|cleaning)|diving|buceo|inspecci[oó]n\s+submarina|class\s+survey|surveyor|ism\s+audit|isps\s+audit|auditor[ií]a|psc\s+inspection)\b/i,
  },
  {
    tipo: 'BUNKERING',
    detailPrefix: 'Coordinación de suministro de combustible (Bunkering)',
    rx: /\b(?:bunker(?:ing|s)?|combustible\s+marino|fuel\s+supply|vlsfo|mgo|ifo\s*\d+|barcaza\s+de\s+combustible)\b/i,
  },
  {
    tipo: 'LPA',
    detailPrefix: 'Información portuaria, calados y line-up (LPA)',
    rx: /\b(?:\blpa\b|last\s+port\s+of\s+call|last\s+port\s+agent|line[\s-]?up|berth\s+prospects?)\b/i,
  },
  {
    tipo: 'RESTRICCIONES PORTUARIAS',
    detailPrefix: 'Consulta de restricciones portuarias y calado',
    rx: /\b(?:port\s+restrictions?|restricciones\s+portuarias|maximum\s+(?:draft|draught|loa)|calado\s+m[aá]ximo|canal\s+de\s+navegaci[oó]n)\b/i,
  },
  {
    tipo: 'DESPACHO ADUANAL',
    detailPrefix: 'Gestión de despacho aduanal e importación',
    rx: /\b(?:customs\s+clearance|despacho\s+aduanal|importaci[oó]n\s+temporal|pedimento|aduana|rfc\s+mexicano)\b/i,
  },
  {
    tipo: 'CONTROL ETA / ITINERARIO',
    detailPrefix: 'Actualización de itinerario y programación ETA/ETB/ETD',
    rx: /\b(?:eta\s+(?:updated?|revised?|amended?|changed)|revised\s+eta|etd\s+(?:updated?|revised?|amended?|changed)|updated\s+itinerary|itinerario\s+actualizado|cambio\s+de\s+eta|overnight\s+stay|pernocte)\b/i,
  },
  {
    tipo: 'DISPONIBILIDAD DE ATRAQUE',
    detailPrefix: 'Validación de disponibilidad de atraque y ventana de muelle',
    rx: /\b(?:berth\s+availability|berthing\s+availability|disponibilidad\s+de\s+atraque|ventana\s+de\s+atraque)\b/i,
  },
  {
    tipo: 'SUMINISTROS',
    detailPrefix: 'Coordinación de avituallamiento y suministros',
    rx: /\b(?:fresh\s+water|provisions|stores\s+supply|ship\s+chandler|avituallamiento|agua\s+potable)\b/i,
  },
  {
    tipo: 'RESIDUOS',
    detailPrefix: 'Retiro de residuos / sludge / agua de sentina',
    rx: /\b(?:garbage\s+removal|sludge(?:\s+disposal)?|bilge\s+water|waste\s+collection|retiro\s+de\s+residuos|marpol)\b/i,
  },
  {
    tipo: 'PERMISOS',
    detailPrefix: 'Gestión de permisos portuarios y migratorios',
    rx: /\b(?:port\s+entry\s+permit|shore\s+pass|clearance\s+permit|permiso\s+(?:de\s+entrada|portuario|de\s+acceso)|carta\s+de\s+invitaci[oó]n|inm)\b/i,
  },
  {
    tipo: 'TRANSPORTE Y LOGÍSTICA',
    detailPrefix: 'Coordinación de transporte terrestre / lancha / logística',
    rx: /\b(?:ground\s+transport|airport\s+transfer|launch\s+service|lancha|traslado\s+de\s+personal|transporte\s+terrestre|delivery\s+instruction)\b/i,
  },
  {
    tipo: 'ACCESOS Y SEGURIDAD',
    detailPrefix: 'Gestión de accesos a terminal y seguridad',
    rx: /\b(?:terminal\s+access|security\s+access|access\s+arrangements?|access\s+passes|visitors?\s+pass|acceso\s+de\s+(?:personal|visitantes)|credenciales\s+de\s+acceso)\b/i,
  },
  {
    tipo: 'DOCUMENTACIÓN',
    detailPrefix: 'Gestión y envío de documentación marítima',
    rx: /\b(?:certificate\s+of\s+origin|cargo\s+manifest|bill\s+of\s+lading|documentos?\s+(?:originales|del\s+buque)|certificado\s+de\s+origen|nor|sof)\b/i,
  },
  {
    tipo: 'FACTURACIÓN',
    detailPrefix: 'Facturación y conciliación de cuenta final (FDA)',
    rx: /\b(?:final\s+disbursement|\bfda\b|invoice|invoicing|factura|facturaci[oó]n|credit\s+note|cfdi)\b/i,
  },
  {
    tipo: 'PAGOS',
    detailPrefix: 'Seguimiento de pagos, pre-funding y comprobantes',
    rx: /\b(?:pre[\s-]?funding|payment\s+(?:status|confirmation|remittance)|comprobante\s+de\s+pago|transferencia\s+bancaria|remittance|wire\s+transfer)\b/i,
  },
  {
    tipo: 'CONSULTA TÉCNICA',
    detailPrefix: 'Atención a consulta técnica operativa',
    rx: /\b(?:deballast(?:ing)?|deslastre|ballast\s+water|lastre\s+de\s+agua|tugboat|remolcador)\b/i,
  },
  {
    tipo: 'COTIZACIÓN',
    detailPrefix: 'Solicitud de cotización y tarifas de servicio',
    rx: /\b(?:quotation|quotations|request\s+for\s+quote|request\s+for\s+pricing|cost\s+estimate|cotizaci[oó]n|tarifas?|quote)\b/i,
  },
  {
    tipo: 'INFORMACIÓN',
    detailPrefix: 'Consulta operativa y solicitud de información portuaria',
    rx: /\b(?:port\s+information|information\s+request|questionnaire|consulta\s+de\s+informaci[oó]n|solicitud\s+de\s+informaci[oó]n|update\s+on|pending\s+confirmation)\b/i,
  },
];

interface RawSegment {
  sender: string;
  dateStr: string;
  subject: string;
  body: string;
  raw: string;
}

const MONTH_MAP: Record<string, number> = {
  JAN: 0, ENE: 0,
  FEB: 1,
  MAR: 2,
  APR: 3, ABR: 3,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AUG: 7, AGO: 7,
  SEP: 8,
  OCT: 9,
  NOV: 10,
  DEC: 11, DIC: 11,
};

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeText(raw: string): string {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\t/g, ' ')
    .trim();
}

function formatDateTime(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function extractEmailDate(text: string, fallback: Date = new Date()): string {
  const topBlock = text.split('\n').slice(0, 18).join('\n');

  const headerLine = topBlock.match(/^(?:Date|Fecha|Sent|Enviado)\s*:\s*(.+)$/im);
  if (headerLine) {
    const val = headerLine[1].trim();
    const d = new Date(val);
    if (!Number.isNaN(d.getTime()) && d.getFullYear() > 2000) {
      return formatDateTime(d);
    }
  }

  // Sedna style: "on Dec 02 2026 09:15" or "on Dec 2, 2026 09:15"
  const sedna = topBlock.match(
    /\b(?:on\s+)?([A-Za-zÁÉÍÓÚáéíóú]{3})[a-z]*\s+(\d{1,2})[,\s-]+(20\d{2})\s+(\d{1,2}):(\d{2})\b/i
  );
  if (sedna) {
    const m = MONTH_MAP[sedna[1].slice(0, 3).toUpperCase()];
    if (m !== undefined) {
      return formatDateTime(
        new Date(Number(sedna[3]), m, Number(sedna[2]), Number(sedna[4]), Number(sedna[5]))
      );
    }
  }

  // dd-MMM-yyyy HH:mm or dd MMM yyyy HH:mm
  const dmy = topBlock.match(
    /\b(\d{1,2})[- /\s]([A-Za-z]{3})[a-z]*[- /\s](20\d{2})(?:\s+(\d{1,2}):(\d{2}))?\b/i
  );
  if (dmy) {
    const m = MONTH_MAP[dmy[2].toUpperCase()];
    if (m !== undefined) {
      return formatDateTime(
        new Date(Number(dmy[3]), m, Number(dmy[1]), Number(dmy[4] || 9), Number(dmy[5] || 0))
      );
    }
  }

  // ISO yyyy-mm-dd HH:mm
  const iso = topBlock.match(/\b(20\d{2})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})\b/);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]} ${iso[4]}:${iso[5]}`;
  }

  return formatDateTime(fallback);
}

/**
 * Splits a pasted email (or multi-reply thread from Outlook, Gmail, or Sedna)
 * into clean chronological segments ordered from ORIGINAL (oldest) -> LATEST (most recent).
 */
export function splitEmailThread(rawText: string): RawSegment[] {
  const normalized = normalizeText(rawText);
  if (!normalized) return [];

  // Strip legal disclaimers at bottom of blocks
  const lines = normalized.split('\n');
  const rawBlocks: string[][] = [];
  let current: string[] = [];

  const isBoundaryLine = (line: string, nextLine: string, idx: number): boolean => {
    const t = line.trim();
    if (idx === 0) return false;
    if (/^-{2,}\s*(?:Original\s+Message|Mensaje\s+original|Forwarded\s+message|Mensaje\s+reenviado)\s*-{2,}$/i.test(t)) {
      return true;
    }
    if (/^Begin\s+forwarded\s+message\s*:?$/i.test(t)) {
      return true;
    }
    if (/^On\s+.{6,140}\s+wrote\s*:\s*$/i.test(t) || /^El\s+.{6,140}\s+escribi[oó]\s*:\s*$/i.test(t)) {
      return true;
    }
    // Outlook / Sedna reply block: "From: ..." followed within 1-2 lines by "Sent:/Date:/To:/Subject:"
    if (
      /^(?:From|De)\s*:\s*.+/i.test(t) &&
      current.some((l) => l.trim().length > 0 && !/^(?:From|De|To|Para|Cc|Sent|Enviado|Date|Fecha|Subject|Asunto)\s*:/i.test(l.trim())) &&
      /^(?:Sent|Enviado|Date|Fecha|To|Para|Subject|Asunto)\s*:/i.test(nextLine.trim())
    ) {
      return true;
    }
    // Sedna block: "From ..." or "on Dec 02 2026 09:15" after body content
    if (
      /^on\s+[A-Za-z]{3,9}\s+\d{1,2},?\s+20\d{2}\s+\d{1,2}:\d{2}/i.test(t) &&
      current.some((l) => l.trim().length > 15 && !/^(?:From|To|Cc|Subject|Date|Sent)\s*:?/i.test(l.trim()))
    ) {
      return true;
    }
    return false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1] || '';
    if (isBoundaryLine(line, nextLine, i)) {
      if (current.join('\n').trim()) {
        rawBlocks.push(current);
      }
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.join('\n').trim()) {
    rawBlocks.push(current);
  }

  const parsedBlocks: RawSegment[] = rawBlocks
    .map((blockLines) => {
      const cleanedLines = blockLines.map((l) => l.replace(/^(?:>\s*)+/, ''));
      const rawBlock = cleanedLines.join('\n').trim();

      let sender = '';
      let dateStr = '';
      let subject = '';

      const onWrote = cleanedLines[0]?.match(
        /^(?:On|El)\s+(.{6,60}?),?\s+([^<:\n]{2,60}?)(?:\s*<[^>]+>)?\s+(?:wrote|escribi[oó])\s*:/i
      );
      if (onWrote) {
        dateStr = onWrote[1].trim();
        sender = onWrote[2].trim();
      }

      for (const l of cleanedLines.slice(0, 12)) {
        const t = l.trim();
        if (!sender && /^(?:From|De)\s*:\s*(.+)$/i.test(t)) {
          sender = t.replace(/^(?:From|De)\s*:\s*/i, '').replace(/<[^>]+>/g, '').trim();
        }
        if (!dateStr && /^(?:Date|Sent|Fecha|Enviado)\s*:\s*(.+)$/i.test(t)) {
          dateStr = t.replace(/^(?:Date|Sent|Fecha|Enviado)\s*:\s*/i, '').trim();
        }
        if (!dateStr && /^on\s+[A-Za-z]{3,9}\s+\d{1,2},?\s+20\d{2}\s+\d{1,2}:\d{2}/i.test(t)) {
          dateStr = t.replace(/^on\s+/i, '').trim();
        }
        if (!subject && /^(?:Subject|Asunto)\s*:\s*(.+)$/i.test(t)) {
          subject = t.replace(/^(?:Subject|Asunto)\s*:\s*/i, '').trim();
        }
      }

      // Extract meaningful body lines
      const bodyLines: string[] = [];
      let inBody = false;
      for (let i = 0; i < cleanedLines.length; i++) {
        const t = cleanedLines[i].trim();
        if (!t) continue;
        if (
          /^-{2,}\s*(?:Original\s+Message|Mensaje\s+original|Forwarded\s+message|Mensaje\s+reenviado)\s*-{2,}$/i.test(t) ||
          /^Begin\s+forwarded\s+message\s*:?$/i.test(t) ||
          /^(?:On|El)\s+.{6,140}\s+(?:wrote|escribi[oó])\s*:$/i.test(t)
        ) {
          continue;
        }
        if (
          /^(?:From|De|To|Para|Cc|Bcc|Sent|Enviado|Date|Fecha|Subject|Asunto|Reply-To|Job\s*Ref|Importance|Prioridad)\s*:/i.test(t)
        ) {
          continue;
        }
        if (
          !inBody &&
          (/^(?:not\s+verified\s+by\s+sedna|verified\s+by\s+sedna)$/i.test(t) ||
            /^on\s+[a-z]{3,12}\s+\d{1,2},?\s+20\d{2}\s+\d{1,2}:\d{2}/i.test(t) ||
            /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+(?:[\s;,]+[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)*$/i.test(t))
        ) {
          continue;
        }
        if (/^(?:CONFIDENTIALITY\s+NOTICE|AVISO\s+DE\s+CONFIDENCIALIDAD|DISCLAIMER|This\s+e-?mail\s+and\s+any\s+attachments\s+are\s+confidential)/i.test(t)) {
          break;
        }
        if (
          inBody &&
          /^(?:Best\s+regards|Kind\s+regards|Warm\s+regards|Regards|Many\s+thanks|Thanks\s+and\s+regards|Brgds|Saludos(?:\s+cordiales)?|Atentamente|Sincerely|Sent\s+from\s+my)\b[,!.\s]*$/i.test(t)
        ) {
          break;
        }
        if (
          /^(?:Dear\b|Hello\b|Hi\b|Good\s+(?:morning|afternoon|evening|day)\b|Estimad[oa]s?\b|Buen(?:os|as)\s+(?:d[ií]as|tardes)\b)/i.test(t) &&
          t.length < 75
        ) {
          inBody = true;
          continue;
        }
        if (/^(?:www\.|https?:|tel\s*:|mobile\s*:|phone\s*:|fax\s*:)/i.test(t)) {
          continue;
        }
        if (/^[-_]{4,}$/.test(t)) {
          if (inBody) break;
          continue;
        }
        // Skip first unlabelled subject line if we had no explicit Subject: header
        if (!subject && !inBody && i === 0 && rawBlocks.length > 0 && cleanedLines.length > 2) {
          subject = t;
          continue;
        }
        inBody = true;
        bodyLines.push(t.replace(/^[•*\-]\s+/, ''));
      }

      return {
        sender: sender || 'Remitente',
        dateStr,
        subject: subject.replace(/^(?:(?:re|fw|fwd|rv)\s*:\s*)+/gi, '').trim(),
        body: bodyLines.join('\n').trim(),
        raw: rawBlock,
      };
    })
    .filter((seg) => seg.body.length > 0 || seg.subject.length > 0);

  if (parsedBlocks.length <= 1) return parsedBlocks;

  // Standard email threads are pasted newest-on-top -> reverse into chronological order (original first -> latest last)
  const firstRaw = parsedBlocks[0].raw;
  const hasReplyPrefixOnTop =
    /^(?:Subject|Asunto)\s*:\s*(?:re|fw|fwd|rv)\s*:/im.test(firstRaw) ||
    parsedBlocks.length > 1;

  if (hasReplyPrefixOnTop) {
    // Verify timestamps if available; if top is strictly older than bottom, keep order
    const topDate = parsedBlocks[0].dateStr ? new Date(parsedBlocks[0].dateStr).getTime() : NaN;
    const bottomDate = parsedBlocks[parsedBlocks.length - 1].dateStr
      ? new Date(parsedBlocks[parsedBlocks.length - 1].dateStr).getTime()
      : NaN;
    if (!Number.isNaN(topDate) && !Number.isNaN(bottomDate) && topDate < bottomDate) {
      return parsedBlocks;
    }
    return [...parsedBlocks].reverse();
  }

  return parsedBlocks;
}

export function cleanEmailThread(rawText: string): {
  subject: string;
  body: string;
} {
  const segments = splitEmailThread(rawText);
  if (segments.length === 0) return { subject: '', body: '' };
  const latest = segments[segments.length - 1];
  const subject =
    latest.subject ||
    segments.find((s) => s.subject)?.subject ||
    '';
  return { subject, body: latest.body };
}

export function extractVesselName(text: string, knownVessels: string[] = []): string {
  // 1. Match against known fleet vessels first (highest accuracy, even without MT/MV prefix)
  if (knownVessels.length > 0) {
    const normalizedHaystack = stripAccents(text).toUpperCase();
    for (const known of knownVessels) {
      const cleanKnown = stripAccents(known)
        .replace(/^(?:M\/?[VT]|MV|MT|B\/?T|BT|MS)\s+/i, '')
        .trim()
        .toUpperCase();
      if (cleanKnown.length >= 4 && normalizedHaystack.includes(cleanKnown)) {
        return cleanKnown;
      }
    }
  }

  // 2. Check explicit vessel prefixes across full thread (ignoring metric tonnage like "38,000 MT ULSD")
  const patterns = [
    /(?<!\d[\d.,]*\s)\b(?:M\s*\/\s*[VT]|MV|MT|B\s*\/\s*T|BT|MS|S\/S)\s+([A-Z0-9][A-Z0-9\s\-]{1,36}?)(?=\s*(?:\/|\||,|;|\bat\b|\ben\b|\bin\b|\bfor\b|\bcalling\b|\barriving\b|\bdue\b|\bIMO\b|\bETA\b|\bETB\b|\bETD\b|\bPDA\b|\bCREW\b|\bPORT\b|\bPUERTO\b|\(|\n|$))/i,
    /\b(?:Vessel|Buque|Ship|Barge|Vsl)\s*[:#\-]\s*(?:(?:M\/?[VT]|MV|MT|B\/?T|BT|MS)\s+)?([A-Z0-9][A-Z0-9\s\-]{1,36}?)(?=\s*(?:\/|\||,|;|\bat\b|\ben\b|\bIMO\b|\bETA\b|\(|\n|$))/i,
  ];
  const invalidStarts = /^(?:THE|CAN|WILL|MAY|FOR|ARRIVAL|ETA|DEPARTURE|IS|HAS|ARRIVED|ARRIVING|DETAILS|SCHEDULE|INFORMATION|NAME|TO|BE|CONFIRMED|OF|ULSD|VLSFO|MGO|IFO|DIESEL|GASOLINE|CRUDE|FUEL|CARGO|JET|NAPHTHA|METHANOL|TONS?|METRIC)\b/i;

  for (const rx of patterns) {
    const matches = text.matchAll(new RegExp(rx.source, 'gi'));
    for (const m of matches) {
      if (!m[1]) continue;
      let candidate = m[1]
        .trim()
        .replace(/\s+[—–-]\s+.*$/, '')
        .replace(/\s+[0-9]{1,2}[:/\-][0-9].*$/, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

      // Strip trailing port name if glued to vessel name
      for (const port of MEXICAN_PORT_ENTRIES) {
        for (const prx of port.patterns) {
          candidate = candidate.replace(new RegExp(`\\s+${prx.source}$`, 'i'), '').trim();
        }
      }

      if (candidate.length >= 2 && !invalidStarts.test(candidate)) {
        return candidate.toUpperCase();
      }
    }
  }

  return 'POR DEFINIR';
}

export function extractMexicanPort(text: string): string {
  for (const entry of MEXICAN_PORT_ENTRIES) {
    if (entry.patterns.some((rx) => rx.test(text))) {
      return entry.canonical;
    }
  }
  const explicit = text.match(
    /\b(?:Port(?:\s+of(?:\s+call)?)?|Puerto)\s*[:\-]\s*([A-Za-zÁÉÍÓÚÑñ][A-Za-zÁÉÍÓÚÑñ\s]{2,28})/i
  );
  if (explicit) {
    return explicit[1]
      .replace(/\s+(?:ETA|ETB|ETD|VESSEL|M\/V|M\/T|ON|OFF|FOR|WITH).*$/i, '')
      .trim();
  }
  return 'Por confirmar';
}

export function extractCrewCounts(text: string): { on?: number; off?: number } {
  const onPatterns = [
    /(\d{1,3})\s*(?:x\s*)?(?:crew(?:\s+members?)?|tripulantes?|seafarers?|pax)?\s*(?:sign[\s-]?on|on[\s-]?sign(?:ers?|ing)?|embark(?:ing)?|entrantes?|suben?)/i,
    /(?:sign[\s-]?on|on[\s-]?sign(?:ers?|ing)?|embarcan|embarque|\bON)\s*[:=\-]?\s*(\d{1,3})\b/i,
    /\b(\d{1,3})\s*\bON\b/,
  ];
  const offPatterns = [
    /(\d{1,3})\s*(?:x\s*)?(?:crew(?:\s+members?)?|tripulantes?|seafarers?|pax)?\s*(?:sign[\s-]?off|off[\s-]?sign(?:ers?|ing)?|disembark(?:ing)?|salientes?|bajan?)/i,
    /(?:sign[\s-]?off|off[\s-]?sign(?:ers?|ing)?|desembarcan|desembarque|\bOFF)\s*[:=\-]?\s*(\d{1,3})\b/i,
    /\b(\d{1,3})\s*\bOFF\b/,
  ];

  let on: number | undefined;
  let off: number | undefined;
  for (const rx of onPatterns) {
    const m = text.match(rx);
    if (m) {
      on = Number(m[1]);
      break;
    }
  }
  for (const rx of offPatterns) {
    const m = text.match(rx);
    if (m) {
      off = Number(m[1]);
      break;
    }
  }
  return { on, off };
}

export function inferMaritimeCategory(
  subject: string,
  body: string
): {
  tipo: string;
  detailPrefix: string;
  secondaryTypes: string[];
} {
  const sources = [subject, body.slice(0, 4000)];
  const matched: CategoryRule[] = [];

  for (const rule of MARITIME_CATEGORIES) {
    if (sources.some((src) => rule.rx.test(src))) {
      matched.push(rule);
    }
  }

  if (matched.length === 0) {
    return {
      tipo: 'INFORMACIÓN',
      detailPrefix: 'Atención a solicitud operativa y seguimiento portuario',
      secondaryTypes: [],
    };
  }

  // Prioritize categories explicitly mentioned in the subject
  const subjectMatch = matched.find((r) => r.rx.test(subject));
  const primary = subjectMatch || matched[0];
  const secondaryTypes = matched
    .filter((r) => r.tipo !== primary.tipo)
    .map((r) => r.tipo)
    .slice(0, 3);

  return {
    tipo: primary.tipo,
    detailPrefix: primary.detailPrefix,
    secondaryTypes,
  };
}

const MONTH_ES: Record<string, string> = {
  jan: 'ene', january: 'ene', ene: 'ene',
  feb: 'feb', february: 'feb',
  mar: 'mar', march: 'mar',
  apr: 'abr', april: 'abr', abr: 'abr',
  may: 'may',
  jun: 'jun', june: 'jun',
  jul: 'jul', july: 'jul',
  aug: 'ago', august: 'ago', ago: 'ago',
  sep: 'sep', sept: 'sep', september: 'sep',
  oct: 'oct', october: 'oct',
  nov: 'nov', november: 'nov',
  dec: 'dic', december: 'dic', dic: 'dic',
};

function translateShortDateToSpanish(raw: string): string {
  return raw
    .replace(
      /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\b/gi,
      (m) => MONTH_ES[m.toLowerCase()] || m.toLowerCase()
    )
    .replace(/\bLT\b/g, 'hora local')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelySpanishText(text: string): boolean {
  const lower = ` ${stripAccents(text).toLowerCase()} `;
  const spanishHits = (
    lower.match(
      /\b(solicito|solicitamos|requerimos|necesitamos|favor de|agradeceremos|buenos dias|buenas tardes|estimados|buque|puerto|tripulantes|embarque|desembarque|cotizacion|refacciones|lancha|hospedaje|actualizacion|adicionalmente|tambien|cambios?|cancelad[oa]|reprogramad[oa]|envio|confirmar|coordinar)\b/g
    ) || []
  ).length;
  const englishHits = (
    lower.match(
      /\b(please|kindly|arrange|coordinate|provide|advise|crew change|sign-on|sign-off|discharging|loading|berth|arriving|requiring|updated|revised|regarding|best regards|good morning|dear|parcel|dentist|overnight)\b/g
    ) || []
  ).length;
  return spanishHits > englishHits && spanishHits >= 1;
}

function extractSpanishOperationalDetails(text: string): string[] {
  const details: string[] = [];

  // Cargo operation (loading/discharging X MT product)
  const cargoMatch = text.match(
    /\b(discharging|discharge|unloading|loading|load|descarga(?:ndo)?|carga(?:ndo)?)\s+(?:of\s+|de\s+)?([\d,.]+)\s*(?:MT|TM|tons?|toneladas?)\s+(?:of\s+|de\s+)?([A-Za-z0-9\-/\s]{2,24}?)(?=\s*(?:at\b|en\b|in\b|,|\.|\n|$))/i
  );
  if (cargoMatch) {
    const op = /^(?:load|carga)/i.test(cargoMatch[1]) ? 'carga' : 'descarga';
    details.push(`${op} de ${cargoMatch[2]} TM de ${cargoMatch[3].trim()}`);
  }

  // Terminal mention
  const terminalMatch = text.match(
    /\b(?:at|en)\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑñ\s]{2,24}?)\s+(?:terminal|berth|pier|muelle)\b/i
  );
  if (terminalMatch) {
    details.push(`en terminal ${terminalMatch[1].trim()}`);
  }

  // Schedule ETA / ETB / ETD
  const etaMatch = text.match(
    /\b(ETA|ETB|ETD)\s*(?:is\s+now|now|updated\s+to|revised\s+to|moved\s+to|cambia\s+a|actualizad[oa]\s+a|[:\-])?\s*(\d{1,2}\s+[A-Za-zÁÉÍÓÚáéíóú]{3,9}(?:\s+\d{4})?(?:\s+\d{1,2}:\d{2}(?:\s*(?:LT|hrs?))?)?)/i
  );
  if (etaMatch) {
    details.push(`${etaMatch[1].toUpperCase()} ${translateShortDateToSpanish(etaMatch[2])}`);
  } else {
    const arrivingMatch = text.match(
      /\b(?:arriving|arrival|due|arribando|arribo)\s+(?:on\s+|el\s+)?(\d{1,2}\s+[A-Za-zÁÉÍÓÚáéíóú]{3,9}(?:\s+\d{4})?(?:\s+\d{1,2}:\d{2})?)/i
    );
    if (arrivingMatch) {
      details.push(`arribo previsto el ${translateShortDateToSpanish(arrivingMatch[1])}`);
    }
  }

  // Specific operational services & requirements
  const serviceChecks: Array<{ rx: RegExp; label: string }> = [
    { rx: /\b(?:inm|immigration\s+clearance|migraci[oó]n|tr[aá]mite\s+migratorio)\b/i, label: 'trámite migratorio ante INM' },
    { rx: /\b(?:airport\s+transfer|traslado\s+(?:al\s+)?aeropuerto|ground\s+transport|transporte\s+terrestre)\b/i, label: 'traslado terrestre / aeropuerto' },
    { rx: /\b(?:hotel(?:\s+(?:overnight|reservations?|accommodation))?|hospedaje|alojamiento)\b/i, label: 'hospedaje en hotel' },
    { rx: /\b(?:dentist|dental|odont[oó]logo)\b/i, label: 'cita dental para tripulante' },
    { rx: /\b(?:fit[\s-]?to[\s-]?fly)\b/i, label: 'certificado médico Fit-to-Fly' },
    { rx: /\b(?:doctor|medical\s+(?:assistance|attention|evacuation)|hospital|clinic|ambulance|atenci[oó]n\s+m[eé]dica|asistencia\s+m[eé]dica)\b/i, label: 'atención médica a tripulante' },
    { rx: /\b(?:launch(?:\s+(?:service|delivery))?|by\s+launch|lancha)\b/i, label: 'entrega / servicio por lancha' },
    { rx: /\b(?:spare\s*parts?|ship\s*spares?|refacciones|repuestos)\b/i, label: 'manejo y entrega de refacciones' },
    { rx: /\b(?:berth\s+(?:prospects?|availability)|berthing\s+availability|disponibilidad\s+de\s+atraque)\b/i, label: 'perspectivas y disponibilidad de atraque' },
    { rx: /\b(?:draft|draught)\s+restrictions?|restricciones\s+de\s+calado|calado\s+m[aá]ximo\b/i, label: 'restricciones de calado' },
    { rx: /\b(?:port\s+restrictions?|restricciones\s+portuarias)\b/i, label: 'restricciones portuarias' },
    { rx: /\b(?:underwater\s*(?:hull\s*)?(?:inspection|cleaning)|uwhi|diving|inspecci[oó]n\s+submarina)\b/i, label: 'inspección submarina de casco (UWHI)' },
    { rx: /\b(?:bunker(?:ing|s)?|vlsfo|mgo|fuel\s+supply|combustible\s+marino)\b/i, label: 'suministro de combustible (bunkering)' },
    { rx: /\b(?:fresh\s+water|agua\s+potable)\b/i, label: 'suministro de agua potable' },
    { rx: /\b(?:provisions|stores\s+supply|avituallamiento)\b/i, label: 'avituallamiento y provisiones' },
    { rx: /\b(?:garbage\s+removal|sludge|bilge\s+water|marpol|retiro\s+de\s+residuos)\b/i, label: 'retiro de residuos / MARPOL' },
    { rx: /\b(?:customs\s+clearance|despacho\s+aduanal|pedimento|importaci[oó]n)\b/i, label: 'despacho aduanal' },
    { rx: /\b(?:shore\s+pass|port\s+entry\s+permit|terminal\s+access|access\s+passes|permisos?\s+de\s+acceso)\b/i, label: 'permisos de acceso a terminal' },
    { rx: /\b(?:pre[\s-]?funding|remittance|wire\s+transfer|comprobante\s+de\s+pago)\b/i, label: 'seguimiento de fondos / pago' },
  ];

  for (const check of serviceChecks) {
    if (check.rx.test(text) && !details.includes(check.label)) {
      details.push(check.label);
    }
  }

  // AWB / Tracking reference
  const awbMatch = text.match(/\b(?:AWB|Airway\s*Bill|Gu[ií]a)\s*[:#\-]?\s*([A-Z0-9\-]{5,24})/i);
  if (awbMatch) {
    details.push(`guía AWB ${awbMatch[1].toUpperCase()}`);
  }

  return details;
}

function buildSpanishMessageSummary(
  segment: RawSegment,
  tipo: string,
  detailPrefix: string,
  buque: string,
  puerto: string
): string {
  const crew = extractCrewCounts(segment.body);
  const crewParts: string[] = [];
  if (crew.on !== undefined) crewParts.push(`${crew.on} ON`);
  if (crew.off !== undefined) crewParts.push(`${crew.off} OFF`);
  const crewSuffix = crewParts.length > 0 ? ` (${crewParts.join(' / ')})` : '';

  const vesselPart = buque !== 'POR DEFINIR' ? ` para el buque ${buque}` : '';
  const portPart = puerto !== 'Por confirmar' ? ` en ${puerto}` : '';
  const details = extractSpanishOperationalDetails(segment.body);

  // If the email body is genuinely written in Spanish, include a concise Spanish sentence if helpful
  if (isLikelySpanishText(segment.body)) {
    const core = extractCoreSentences(segment.body, 2).join(' ').slice(0, 220);
    if (core) {
      return `${detailPrefix}${crewSuffix}${vesselPart}${portPart}. ${core}`;
    }
  }

  if (details.length > 0) {
    return `${detailPrefix}${crewSuffix}${vesselPart}${portPart}, incluyendo ${details.join(', ')}.`;
  }

  return `${detailPrefix}${crewSuffix}${vesselPart}${portPart} (${tipo}).`;
}

function buildSpanishSubject(
  rawSubject: string,
  tipo: string,
  buque: string,
  puerto: string,
  secondaryTypes: string[]
): string {
  if (rawSubject && isLikelySpanishText(rawSubject)) {
    return rawSubject;
  }
  const topicLabels: Record<string, string> = {
    'CREW CHANGE': 'Cambio de tripulación (Crew Change)',
    PDA: 'Solicitud de PDA',
    'ASISTENCIA MÉDICA': 'Asistencia médica a tripulante',
    'SPARE PARTS': 'Entrega de refacciones (Spare Parts)',
    NOMINACIÓN: 'Nominación de agencia',
    BUNKERING: 'Suministro de combustible (Bunkering)',
    LPA: 'Consulta portuaria (LPA)',
    'INSPECCIÓN / AUDITORÍA': 'Inspección técnica / auditoría',
    'RESTRICCIONES PORTUARIAS': 'Consulta de restricciones portuarias',
    'DESPACHO ADUANAL': 'Gestión de despacho aduanal',
    'CONTROL ETA / ITINERARIO': 'Actualización de itinerario / ETA',
    'DISPONIBILIDAD DE ATRAQUE': 'Disponibilidad de atraque',
    SUMINISTROS: 'Suministros y avituallamiento',
    RESIDUOS: 'Retiro de residuos / MARPOL',
    PERMISOS: 'Gestión de permisos portuarios',
    'TRANSPORTE Y LOGÍSTICA': 'Transporte y logística portuaria',
    'ACCESOS Y SEGURIDAD': 'Accesos a terminal y seguridad',
    DOCUMENTACIÓN: 'Documentación marítima',
    FACTURACIÓN: 'Facturación y cuenta final (FDA)',
    PAGOS: 'Seguimiento de pagos y pre-funding',
    'CONSULTA TÉCNICA': 'Consulta técnica operativa',
    COTIZACIÓN: 'Solicitud de cotización',
    INFORMACIÓN: 'Consulta operativa portuaria',
  };

  const mainTitle = topicLabels[tipo] || tipo;
  const extra =
    secondaryTypes.length > 0 && secondaryTypes.length <= 2
      ? ` y ${secondaryTypes.map((t) => t.toLowerCase()).join(', ')}`
      : '';
  const vesselSuffix = buque !== 'POR DEFINIR' ? ` — ${buque}` : '';
  const portSuffix = puerto !== 'Por confirmar' ? ` / ${puerto}` : '';
  return `${mainTitle}${extra}${vesselSuffix}${portSuffix}`;
}

function extractCoreSentences(body: string, maxLines = 3): string[] {
  const rawLines = body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 8);

  const requestRx =
    /\b(?:please|kindly|could\s+you|would\s+you|can\s+you|we\s+(?:need|require|request|would\s+like)|requir(?:e|es|ing|ed)|request(?:ing|ed)?|advise|confirm|clarify|provide|send|quote|quotation|arrange|coordinate|assist|check|prepare|share|inform|submit|update|revised?|amended?|cancel(?:led|ed)?|add(?:ed|ing|itional)?|instead|change[ds]?|postpone[ds]?|solicito|solicitamos|requerimos|necesitamos|favor\s+de|agradeceremos|confirmar|enviar|cotizar|coordinar|gestionar|agregar|añadir|cambiar|actualizar|cancelar|modificar|adicionalmente|tambien|tambi[eé]n)\b/i;
  const questionRx = /(\?|\¿|\b(?:whether|is\s+it\s+possible|cu[aá]l|cu[aá]nto|cu[aá]ndo|es\s+posible)\b)/i;

  const scored = rawLines.map((line, i) => ({
    line,
    i,
    score:
      (requestRx.test(line) ? 5 : 0) +
      (questionRx.test(line) ? 3 : 0) +
      (/\b(?:eta|etb|etd|pda|awb|imo|mt\b|tons?|toneladas|on|off|hotel|inm|visa|lancha|remolcador|tug|bunker|rfc|fit[\s-]?to[\s-]?fly|uwhi)\b/i.test(line) ? 2 : 0) +
      (i < 5 ? 1 : 0),
  }));

  const high = scored.filter((s) => s.score >= 5).slice(0, maxLines);
  if (high.length > 0) {
    return high.sort((a, b) => a.i - b.i).map((s) => s.line);
  }
  return scored
    .filter((s) => !/^(?:thanks?|thank\s+you|gracias|quedamos|noted|received)\b/i.test(s.line))
    .slice(0, maxLines)
    .map((s) => s.line);
}

function detectChangesInFollowUp(
  segment: RawSegment,
  originalSegment: RawSegment,
  prevCrew: { on?: number; off?: number }
): string[] {
  const changes: string[] = [];
  const text = segment.body;
  const lower = stripAccents(text).toLowerCase();

  // 1. Crew count revision
  const curCrew = extractCrewCounts(text);
  if (
    (curCrew.on !== undefined && curCrew.on !== prevCrew.on) ||
    (curCrew.off !== undefined && curCrew.off !== prevCrew.off)
  ) {
    const parts: string[] = [];
    if (curCrew.on !== undefined) parts.push(`${curCrew.on} ON`);
    if (curCrew.off !== undefined) parts.push(`${curCrew.off} OFF`);
    changes.push(`Actualización de tripulantes a ${parts.join(' / ')}`);
  }

  // 2. ETA / ETB / ETD / date change (translated to Spanish)
  const scheduleMatch = text.match(
    /\b(?:revised?|updated?|new|nueva|nuevo|cambio\s+de)?\s*(ETA|ETB|ETD)\s*(?:is\s+now|now|updated\s+to|revised\s+to|moved\s+to|cambia\s+a|actualizad[oa]\s+a|[:\-])?\s*(\d{1,2}\s+[A-Za-zÁÉÍÓÚáéíóú]{3,9}(?:\s+\d{4})?(?:\s+\d{1,2}:\d{2}(?:\s*(?:LT|hrs?))?)?)/i
  );
  if (scheduleMatch) {
    changes.push(
      `${scheduleMatch[1].toUpperCase()} actualizada al ${translateShortDateToSpanish(scheduleMatch[2])}`
    );
  }

  // 3. Cancellation / postponement (strictly in Spanish)
  if (
    /\b(cancel(?:led|ed|ation)?|cancelad[oa]|cancelar|postpone[ds]?|pospuest[oa]|reprogramad[oa]|suspendid[oa]|no\s+longer\s+needed)\b/i.test(
      lower
    )
  ) {
    if (/\b(off[\s-]?signer|on[\s-]?signer|crew|tripulante)\b/i.test(lower)) {
      changes.push('Se canceló uno o más tripulantes del relevo');
    } else if (/\b(postpon|pospu|reprogram)\b/i.test(lower)) {
      changes.push('Reprogramación de fecha u operación solicitada');
    } else {
      changes.push('Se notificó cancelación parcial o total en la solicitud');
    }
  }

  // 4. New operational services/items introduced in follow-up (strictly in Spanish)
  const origDetails = new Set(extractSpanishOperationalDetails(originalSegment.body));
  const curDetails = extractSpanishOperationalDetails(text);
  const newlyAddedDetails = curDetails.filter(
    (d) =>
      !origDetails.has(d) &&
      !/^(?:ETA|ETB|ETD|arribo previsto)/i.test(d)
  );
  if (newlyAddedDetails.length > 0) {
    changes.push(`Servicios o conceptos agregados: ${newlyAddedDetails.join(', ')}`);
  }

  // 5. Hotel / reservation update mentioned explicitly
  if (
    /\b(?:update|adjust|modify|actualizar|modificar)\s+(?:the\s+)?hotel/i.test(text) &&
    !changes.some((c) => /hotel/i.test(c))
  ) {
    changes.push('Actualizar reservaciones de hotel conforme a los cambios');
  }

  // 6. New maritime category introduced in reply that wasn't in original
  const origCat = inferMaritimeCategory(originalSegment.subject, originalSegment.body);
  const curCat = inferMaritimeCategory('', text);
  if (
    curCat.tipo !== 'INFORMACIÓN' &&
    curCat.tipo !== origCat.tipo &&
    !origCat.secondaryTypes.includes(curCat.tipo) &&
    !changes.some((c) => c.toLowerCase().includes(curCat.tipo.toLowerCase()))
  ) {
    changes.push(`Nuevo concepto agregado: ${curCat.tipo}`);
  }

  // 7. If follow-up is already in Spanish and nothing else matched, keep its concise Spanish line
  if (changes.length === 0) {
    if (isLikelySpanishText(text)) {
      const core = extractCoreSentences(text, 2);
      if (core.length > 0) {
        changes.push(core.join(' ').slice(0, 180));
      }
    } else {
      changes.push('Actualización operativa en seguimiento (revisar detalle o ejecutar análisis con IA)');
    }
  }

  return changes;
}

export function parseMaritimeEmail(
  rawText: string,
  now: Date = new Date(),
  knownVessels: string[] = []
): ParsedEmailDraft {
  const segments = splitEmailThread(rawText);
  const fullText = normalizeText(rawText);

  if (segments.length === 0) {
    return {
      tipo: 'INFORMACIÓN',
      buque: 'POR DEFINIR',
      puerto: 'Por confirmar',
      asunto: '',
      requerimiento: '',
      solicitudOriginal: '',
      cambiosPosteriores: [],
      mensajesDetectados: 0,
      hilo: [],
      fecha: formatDateTime(now),
      confianza: 'media',
      origenAnalisis: 'local',
    };
  }

  const originalSeg = segments[0];
  const latestSeg = segments[segments.length - 1];
  const rawSubject =
    latestSeg.subject ||
    originalSeg.subject ||
    segments.find((s) => s.subject)?.subject ||
    '';

  const allBodies = segments.map((s) => s.body).join('\n');
  const fullContext = `${rawSubject}\n${allBodies}`;

  // Vessel & Port: scan latest first, then full thread
  let buque = extractVesselName(`${rawSubject}\n${latestSeg.body}`, knownVessels);
  if (buque === 'POR DEFINIR') {
    buque = extractVesselName(fullContext, knownVessels);
  }

  let puerto = extractMexicanPort(`${rawSubject}\n${latestSeg.body}`);
  if (puerto === 'Por confirmar') {
    puerto = extractMexicanPort(fullContext);
  }

  // Category: analyze original + full thread so the core purpose isn't lost in a short reply
  const origCat = inferMaritimeCategory(rawSubject, originalSeg.body);
  const fullCat = inferMaritimeCategory(rawSubject, allBodies);
  const tipo = origCat.tipo !== 'INFORMACIÓN' ? origCat.tipo : fullCat.tipo;
  const detailPrefix = origCat.tipo !== 'INFORMACIÓN' ? origCat.detailPrefix : fullCat.detailPrefix;
  const temasSecundarios = Array.from(
    new Set([...origCat.secondaryTypes, fullCat.tipo, ...fullCat.secondaryTypes])
  ).filter((t) => t !== tipo && t !== 'INFORMACIÓN');

  // Crew counts: keep original counts for solicitudOriginal, and latest counts for overall requirement
  const origCrew = extractCrewCounts(originalSeg.body);
  let latestCrew = { ...origCrew };
  for (let i = 1; i < segments.length; i++) {
    const c = extractCrewCounts(segments[i].body);
    if (c.on !== undefined) latestCrew = { ...latestCrew, on: c.on };
    if (c.off !== undefined) latestCrew = { ...latestCrew, off: c.off };
  }

  // Build 100% Spanish original request summary
  const solicitudOriginal = buildSpanishMessageSummary(
    originalSeg,
    tipo,
    detailPrefix,
    buque,
    puerto
  );

  // Build chronological thread breakdown and subsequent changes (all in Spanish)
  const cambiosPosteriores: string[] = [];
  const hilo: EmailThreadMessage[] = [];
  let runningCrew = { ...origCrew };

  segments.forEach((seg, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === segments.length - 1;
    const rol: EmailThreadMessage['rol'] = isFirst
      ? 'original'
      : isLast
        ? 'ultimo'
        : 'seguimiento';

    if (isFirst) {
      hilo.push({
        index: 1,
        remitente: seg.sender,
        fecha: seg.dateStr || extractEmailDate(seg.raw, now),
        rol,
        resumen: solicitudOriginal,
        cambiosDetectados: [],
      });
    } else {
      const segChanges = detectChangesInFollowUp(seg, originalSeg, runningCrew);
      const nextCrew = extractCrewCounts(seg.body);
      if (nextCrew.on !== undefined) runningCrew = { ...runningCrew, on: nextCrew.on };
      if (nextCrew.off !== undefined) runningCrew = { ...runningCrew, off: nextCrew.off };

      for (const ch of segChanges) {
        cambiosPosteriores.push(ch);
      }
      hilo.push({
        index: idx + 1,
        remitente: seg.sender,
        fecha: seg.dateStr || extractEmailDate(seg.raw, now),
        rol,
        resumen: segChanges.join('. ') + '.',
        cambiosDetectados: segChanges,
      });
    }
  });

  // Synthesized Requirement strictly in Spanish combining original intent + subsequent changes
  let requerimiento = solicitudOriginal;
  if (cambiosPosteriores.length > 0) {
    requerimiento = `Solicitud original: ${solicitudOriginal} Cambios y adiciones posteriores: ${cambiosPosteriores
      .slice(0, 5)
      .join('; ')}.`;
  }

  const resolvedSubject = buildSpanishSubject(
    rawSubject,
    tipo,
    buque,
    puerto,
    temasSecundarios
  );

  const fecha = extractEmailDate(latestSeg.raw || fullText, now);
  const confianza: 'alta' | 'media' =
    buque !== 'POR DEFINIR' && puerto !== 'Por confirmar' ? 'alta' : 'media';

  return {
    tipo,
    temasSecundarios,
    buque,
    puerto,
    asunto: resolvedSubject,
    requerimiento,
    solicitudOriginal,
    cambiosPosteriores,
    mensajesDetectados: segments.length,
    hilo,
    fecha,
    tripulantesOn: latestCrew.on,
    tripulantesOff: latestCrew.off,
    confianza,
    origenAnalisis: 'local',
  };
}
