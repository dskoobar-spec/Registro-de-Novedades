import type { AgencyDivision, Requirement, Vessel } from '../types/iss.ts';
import { normalizeVesselStatus } from './maritime.ts';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetNames: string[];
  suggestedVesselsSheet: string;
  suggestedRequirementsSheet: string;
}

export interface SheetsPullSuccess {
  ok: true;
  spreadsheetId: string;
  spreadsheetTitle: string;
  availableSheets: string[];
  vesselsSheetName: string;
  requirementsSheetName: string;
  vessels: Vessel[];
  requirements: Requirement[];
  serverTime: string;
}

export interface SheetsPullFailure {
  ok: false;
  reason: 'invalid_url' | 'unauthorized' | 'forbidden' | 'not_found' | 'network' | 'error';
  message: string;
}

export type SheetsPullResult = SheetsPullSuccess | SheetsPullFailure;

export interface SheetsWriteResult {
  ok: boolean;
  row?: number;
  unauthorized?: boolean;
  message: string;
}

const KNOWN_PORTS = [
  'Coatzacoalcos',
  'Dos Bocas',
  'Guaymas',
  'Veracruz',
  'Cozumel',
  'Lázaro Cárdenas',
  'Manzanillo',
  'Puerto Vallarta',
  'Tuxpan',
  'Altamira',
  'Tampico',
  'Ensenada',
  'Mazatlán',
  'La Paz',
  'Cabo San Lucas',
  'Zihuatanejo',
  'Costa Maya',
  'Progreso',
  'Salina Cruz',
  'Topolobampo',
  'Pajaritos',
  'Seybaplaya',
  'Ciudad del Carmen',
];

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  // Match full Google Sheets URL: https://docs.google.com/spreadsheets/d/{ID}/...
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,})/);
  if (urlMatch) {
    return urlMatch[1];
  }

  // Allow direct spreadsheet ID pasted by the user (reject other URLs like script.google.com)
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function buildSpreadsheetWebUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

export function columnIndexToLetter(zeroBasedIndex: number): string {
  let n = zeroBasedIndex + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function escapeSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

const MONTH_MAP: Record<string, string> = {
  ene: '01',
  jan: '01',
  feb: '02',
  mar: '03',
  abr: '04',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  ago: '08',
  aug: '08',
  sep: '09',
  set: '09',
  oct: '10',
  nov: '11',
  dic: '12',
  dec: '12',
};

export function normalizeSheetDate(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback;
  const raw = String(value).trim();
  if (!raw) return fallback;
  if (/^tbc$/i.test(raw)) return 'TBC';

  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}$/.test(raw)) {
    return raw;
  }

  // Handle dd-mmm-yyyy HH:mm (Spanish or English month abbreviations: "09-dic-2026 13:35", "10-nov-2026 07:19")
  const dMonYMatch = raw.match(
    /^(\d{1,2})[-/\s]([a-zA-Záéíóúñ]{3,})[-/\s](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?/i
  );
  if (dMonYMatch) {
    const monKey = dMonYMatch[2]
      .slice(0, 3)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const m = MONTH_MAP[monKey];
    if (m) {
      const d = dMonYMatch[1].padStart(2, '0');
      const y = dMonYMatch[3];
      const hh = (dMonYMatch[4] || '00').padStart(2, '0');
      const mm = (dMonYMatch[5] || '00').padStart(2, '0');
      return `${y}-${m}-${d} ${hh}:${mm}`;
    }
  }

  // Handle dd/mm/yyyy [HH:mm[:ss]] or dd-mm-yyyy [HH:mm[:ss]] commonly formatted in Google Sheets (es-MX)
  const dmyMatch = raw.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?/
  );
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    const hh = (dmyMatch[4] || '00').padStart(2, '0');
    const mm = (dmyMatch[5] || '00').padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}`;
  }

  const date = new Date(raw);
  if (!Number.isNaN(date.getTime()) && /\d{4}/.test(raw)) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}`;
  }

  return raw;
}

export function normalizeAgencyDivision(rawTipoAg: unknown): AgencyDivision {
  const s = String(rawTipoAg || '').toUpperCase();
  if (s.includes('HUSBANDRY')) return 'Husbandry Agent';
  return 'Charter Agent';
}

export function detectPortFromText(text: string): string {
  const lower = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const port of KNOWN_PORTS) {
    const normalizedPort = port
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (lower.includes(normalizedPort)) {
      return port;
    }
  }
  return 'México';
}

export function detectVesselFromText(text: string, knownVessels: string[] = []): string {
  const upperText = (text || '').toUpperCase();

  // 1) Match against known vessels from Control Marítimo first (longest name first)
  if (knownVessels.length > 0) {
    const sorted = [...knownVessels]
      .map((v) => v.trim())
      .filter((v) => v.length >= 3)
      .sort((a, b) => b.length - a.length);

    for (const vesselName of sorted) {
      const upperVessel = vesselName.toUpperCase();
      if (upperText.includes(upperVessel)) {
        return upperVessel;
      }
      const stripped = upperVessel.replace(/^(?:M\.?\/?T\.?|M\.?\/?V\.?|S\.?\/?S\.?)\s+/, '').trim();
      if (stripped.length >= 4 && upperText.includes(stripped)) {
        return upperVessel;
      }
    }
  }

  // 2) Match standard maritime prefixes including M.V. / M.T. / M/V / M/T / MV / MT / S/S
  const prefixMatch = text.match(
    /\b((?:M\.?\/?T\.?|M\.?\/?V\.?|S\.?\/?S\.?)\s+[A-Z0-9][A-Z0-9\s-]{1,36}?)(?=\s+(?:AT|IN|EN|PARA|FROM|TO|FOR|ON|BY|DEL|DE|PORT|PUERTO|ETA|ETB|ETD)\b|[\/,\.\-\(\)\[\]\n]|$)/i
  );
  if (prefixMatch) {
    return prefixMatch[1].trim().replace(/\s+/g, ' ').toUpperCase();
  }

  // 3) Match "BUQUE <NAME>" or "VESSEL <NAME>"
  const keywordMatch = text.match(
    /\b(?:BUQUE|VESSEL)\s+([A-Z0-9][A-Z0-9\s-]{2,32}?)(?=\s+(?:EN|AT|IN|CON|PARA|DEL|DE|ON|ETA|ETB|ETD|A\s+TRAVES)\b|[\/,\.\-\(\)\[\]\n]|$)/i
  );
  if (keywordMatch) {
    return keywordMatch[1].trim().replace(/\s+/g, ' ').toUpperCase();
  }

  return 'Por asignar';
}

export function mapSheetBarcoToVessel(raw: Record<string, unknown>, index: number): Vessel {
  const sheetRow = Number(raw.sheetRow || index + 2);
  const buque = String(raw.buque || '').trim();
  const job = String(raw.job || '').trim();
  const sistemaRaw = raw.sistema;
  const sistemaActualizado =
    sistemaRaw === true ||
    String(sistemaRaw || '').toUpperCase() === 'TRUE' ||
    String(sistemaRaw || '').toUpperCase() === 'VERDADERO' ||
    String(sistemaRaw || '').toUpperCase() === 'SI' ||
    String(sistemaRaw || '').toUpperCase() === 'SÍ';

  return {
    id: job ? `SH-VES-${job}` : `SH-VES-R${sheetRow}`,
    sheetRow,
    division: normalizeAgencyDivision(raw.tipoAG ?? raw.division),
    buque: buque || `BUQUE FILA ${sheetRow}`,
    puerto: String(raw.puerto || 'Sin puerto').trim(),
    terminal: String(raw.terminal || 'Por confirmar').trim(),
    estatus: normalizeVesselStatus(String(raw.estatus || 'Nominado')),
    operacion: String(raw.operacion || raw.categoria || 'Operación portuaria').trim(),
    cantidad: String(raw.producto || raw.cantidad || '').trim(),
    eta: normalizeSheetDate(raw.eta, 'TBC'),
    etb: normalizeSheetDate(raw.etb, 'TBC'),
    etd: normalizeSheetDate(raw.etd, 'TBC'),
    job: job || `ROW-${sheetRow}`,
    daDesk: String(raw.daDesk || '').trim(),
    anticipo: String(raw.anticipo || '').trim(),
    imo: String(raw.imo || '').trim(),
    grt: String(raw.trb ?? raw.grt ?? '').trim(),
    loa: String(raw.loa || '').trim(),
    beam: String(raw.beam || '').trim(),
    sistemaActualizado,
    bitacora: String(raw.bitacora || '').trim(),
  };
}

export function mapSheetPendienteToRequirement(
  raw: Record<string, unknown>,
  index: number,
  knownVessels: string[] = []
): Requirement {
  const sheetRow = Number(raw.sheetRow || index + 2);
  const statusStr = String(raw.status ?? raw.estatus ?? 'EN PROCESO').toUpperCase();
  const estatus: 'EN PROCESO' | 'FINALIZADO' = /FINALIZADO|ATENDIDO|CERRADO/.test(statusStr)
    ? 'FINALIZADO'
    : 'EN PROCESO';

  const asunto = String(raw.asunto || '').trim();
  const requerimiento = String(raw.requerimiento || '').trim();
  const combined = `${asunto} ${requerimiento}`;
  const buque = String(raw.buque || '').trim() || detectVesselFromText(combined, knownVessels);
  const puerto = String(raw.puerto || '').trim() || detectPortFromText(combined);
  const fecha = normalizeSheetDate(raw.fechaRecep ?? raw.fecha, '');
  const fechaFin = normalizeSheetDate(raw.fechaFin, '');

  return {
    id: `SH-REQ-R${sheetRow}`,
    sheetRow,
    fecha: fecha || 'Sin fecha',
    usuario: String(raw.usuario || 'Google Sheets').trim(),
    tipo: String(raw.tipo || 'OPERACIONES').trim().toUpperCase(),
    buque,
    puerto,
    asunto: asunto || `Registro fila ${sheetRow}`,
    requerimiento,
    observaciones: String(raw.observacion ?? raw.observaciones ?? '').trim(),
    estatus,
    fechaFin,
    tiempoRespuesta: String(raw.tiempoResp ?? raw.tiempoRespuesta ?? '').trim(),
  };
}

type VesselFieldKey =
  | 'buque'
  | 'puerto'
  | 'terminal'
  | 'estatus'
  | 'tipoAG'
  | 'trb'
  | 'imo'
  | 'loa'
  | 'beam'
  | 'job'
  | 'daDesk'
  | 'operacion'
  | 'producto'
  | 'eta'
  | 'etb'
  | 'etd'
  | 'anticipo'
  | 'sistema'
  | 'bitacora';

type ReqFieldKey =
  | 'status'
  | 'fechaRecep'
  | 'fechaFin'
  | 'tiempoResp'
  | 'tipo'
  | 'asunto'
  | 'requerimiento'
  | 'observacion'
  | 'usuario'
  | 'buque'
  | 'puerto';

const VESSEL_HEADER_MATCHERS: Array<{ key: VesselFieldKey; patterns: RegExp[] }> = [
  { key: 'buque', patterns: [/^BUQUE$/, /NOMBRE.*BUQUE/, /^VESSEL/, /^M V$/, /^BARCO$/] },
  { key: 'puerto', patterns: [/^PUERTO$/, /^PORT$/] },
  { key: 'terminal', patterns: [/TERMINAL/, /MUELLE/, /BERTH/] },
  { key: 'estatus', patterns: [/^ESTATUS$/, /^STATUS$/, /^ESTADO$/] },
  { key: 'tipoAG', patterns: [/TIPO AG/, /AGENCIA/, /DIVISION/, /SERVICIO AG/, /^TIPO$/] },
  { key: 'trb', patterns: [/^TRB$/, /^GRT$/, /TONELAJE/] },
  { key: 'imo', patterns: [/^IMO/] },
  { key: 'loa', patterns: [/^LOA$/, /ESLORA/] },
  { key: 'beam', patterns: [/^BEAM$/, /MANGA/] },
  { key: 'job', patterns: [/^JOB/, /EXPEDIENTE/, /REFERENCIA/] },
  { key: 'daDesk', patterns: [/DA DESK/, /DADESK/, /^DA$/] },
  { key: 'operacion', patterns: [/OPERACION/, /OPERATION/, /CARGA DESCARGA/, /ACTIVIDAD/] },
  { key: 'producto', patterns: [/PRODUCTO/, /CANTIDAD/, /CARGO/, /VOLUMEN/, /TONELADAS/] },
  { key: 'eta', patterns: [/^ETA\b/] },
  { key: 'etb', patterns: [/^ETB\b/] },
  { key: 'etd', patterns: [/^ETD\b/] },
  { key: 'anticipo', patterns: [/ANTICIPO/, /PREFUND/, /PDA/, /FONDOS/] },
  { key: 'sistema', patterns: [/SISTEMA/, /ACTUALIZADO/, /SOF/] },
  { key: 'bitacora', patterns: [/BITACORA/, /COMENTARIOS/, /SEGUIMIENTO/, /NOTAS/, /LOG/] },
];

const REQ_HEADER_MATCHERS: Array<{ key: ReqFieldKey; patterns: RegExp[] }> = [
  { key: 'status', patterns: [/^ESTATUS$/, /^STATUS$/, /^ESTADO$/] },
  { key: 'fechaRecep', patterns: [/FECHA.*RECEP/, /FECHA.*INGRESO/, /FECHA.*INICIO/, /RECEPCION/, /^FECHA$/] },
  { key: 'fechaFin', patterns: [/FECHA.*FIN/, /FECHA.*CIERRE/, /FECHA.*TERMINO/, /CIERRE/] },
  { key: 'tiempoResp', patterns: [/TIEMPO.*RESP/, /SLA/, /DURACION/, /TIEMPO$/] },
  { key: 'tipo', patterns: [/^TIPO/, /CATEGORIA/, /CLASIFICACION/, /TEMA/] },
  { key: 'asunto', patterns: [/ASUNTO/, /SUBJECT/, /TITULO/] },
  { key: 'requerimiento', patterns: [/REQUERIMIENTO/, /SOLICITUD/, /DESCRIPCION/, /DETALLE/, /MOTIVO/] },
  { key: 'observacion', patterns: [/OBSERVACION/, /HISTORIAL/, /SEGUIMIENTO/, /COMENTARIO/, /NOTAS/] },
  { key: 'usuario', patterns: [/USUARIO/, /OPERADOR/, /RESPONSABLE/, /EJECUTIVO/, /AUTOR/] },
  { key: 'buque', patterns: [/^BUQUE$/, /^VESSEL/, /^BARCO$/] },
  { key: 'puerto', patterns: [/^PUERTO$/, /^PORT$/] },
];

export interface DetectedSheetLayout<K extends string> {
  headerRowIndex: number; // 0-based index in values array
  dataStartRow: number; // 1-based sheet row number
  columns: Partial<Record<K, number>>; // 0-based column index
}

export function detectVesselSheetLayout(values: string[][]): DetectedSheetLayout<VesselFieldKey> {
  const maxScan = Math.min(values.length, 10);
  let bestRow = -1;
  let bestMap: Partial<Record<VesselFieldKey, number>> = {};
  let bestScore = 0;

  for (let r = 0; r < maxScan; r++) {
    const row = values[r] || [];
    const currentMap: Partial<Record<VesselFieldKey, number>> = {};
    for (let c = 0; c < row.length; c++) {
      const h = normalizeHeader(row[c]);
      if (!h) continue;
      for (const matcher of VESSEL_HEADER_MATCHERS) {
        if (currentMap[matcher.key] !== undefined) continue;
        if (matcher.patterns.some((p) => p.test(h))) {
          currentMap[matcher.key] = c;
          break;
        }
      }
    }
    const score = Object.keys(currentMap).length;
    if (score > bestScore && currentMap.buque !== undefined) {
      bestScore = score;
      bestRow = r;
      bestMap = currentMap;
    }
  }

  if (bestRow >= 0 && bestScore >= 2) {
    return {
      headerRowIndex: bestRow,
      dataStartRow: bestRow + 2,
      columns: bestMap,
    };
  }

  // Fallback to standard Control Marítimo layout (Cols B–V, header row 1)
  return {
    headerRowIndex: 0,
    dataStartRow: 2,
    columns: {
      tipoAG: 1,
      buque: 2,
      puerto: 3,
      terminal: 4,
      estatus: 5,
      operacion: 6,
      producto: 7,
      eta: 8,
      etb: 9,
      etd: 10,
      job: 11,
      daDesk: 12,
      anticipo: 13,
      imo: 14,
      trb: 15,
      loa: 16,
      beam: 17,
      sistema: 18,
      bitacora: 19,
    },
  };
}

export function detectRequirementSheetLayout(values: string[][]): DetectedSheetLayout<ReqFieldKey> {
  const maxScan = Math.min(values.length, 10);
  let bestRow = -1;
  let bestMap: Partial<Record<ReqFieldKey, number>> = {};
  let bestScore = 0;

  for (let r = 0; r < maxScan; r++) {
    const row = values[r] || [];
    const currentMap: Partial<Record<ReqFieldKey, number>> = {};
    for (let c = 0; c < row.length; c++) {
      const h = normalizeHeader(row[c]);
      if (!h) continue;
      for (const matcher of REQ_HEADER_MATCHERS) {
        if (currentMap[matcher.key] !== undefined) continue;
        if (matcher.patterns.some((p) => p.test(h))) {
          currentMap[matcher.key] = c;
          break;
        }
      }
    }
    const score = Object.keys(currentMap).length;
    if (score > bestScore && (currentMap.asunto !== undefined || currentMap.requerimiento !== undefined)) {
      bestScore = score;
      bestRow = r;
      bestMap = currentMap;
    }
  }

  if (bestRow >= 0 && bestScore >= 2) {
    // If Observaciones header is blank/untitled, check if the column right after Requerimiento holds observations
    if (bestMap.observacion === undefined && bestMap.requerimiento !== undefined) {
      const candidateCol = bestMap.requerimiento + 1;
      const alreadyAssigned = Object.values(bestMap).includes(candidateCol);
      if (!alreadyAssigned) {
        bestMap.observacion = candidateCol;
      }
    }
    return {
      headerRowIndex: bestRow,
      dataStartRow: bestRow + 2,
      columns: bestMap,
    };
  }

  // Fallback to Registro General layout (Cols B–I: STATUS, FECHA RECEPCION, FECHA TERMINO, TIEMPO RESPUESTA, TIPO, ASUNTO, REQUERIMIENTO, OBSERVACIONES)
  return {
    headerRowIndex: 0,
    dataStartRow: 2,
    columns: {
      status: 1,
      fechaRecep: 2,
      fechaFin: 3,
      tiempoResp: 4,
      tipo: 5,
      asunto: 6,
      requerimiento: 7,
      observacion: 8,
    },
  };
}

export function parseVesselsFromSheetValues(values: string[][]): Vessel[] {
  if (!values.length) return [];
  const layout = detectVesselSheetLayout(values);
  const cols = layout.columns;
  const vessels: Vessel[] = [];

  for (let i = layout.headerRowIndex + 1; i < values.length; i++) {
    const row = values[i] || [];
    const buqueVal = cols.buque !== undefined ? String(row[cols.buque] ?? '').trim() : '';
    if (!buqueVal) continue;

    const get = (k: VesselFieldKey) => {
      const idx = cols[k];
      return idx !== undefined ? row[idx] : undefined;
    };

    vessels.push(
      mapSheetBarcoToVessel(
        {
          sheetRow: i + 1,
          buque: buqueVal,
          puerto: get('puerto'),
          terminal: get('terminal'),
          estatus: get('estatus'),
          tipoAG: get('tipoAG'),
          trb: get('trb'),
          imo: get('imo'),
          loa: get('loa'),
          beam: get('beam'),
          job: get('job'),
          daDesk: get('daDesk'),
          operacion: get('operacion'),
          producto: get('producto'),
          eta: get('eta'),
          etb: get('etb'),
          etd: get('etd'),
          anticipo: get('anticipo'),
          sistema: get('sistema'),
          bitacora: get('bitacora'),
        },
        vessels.length
      )
    );
  }

  return vessels;
}

export function parseRequirementsFromSheetValues(
  values: string[][],
  knownVessels: string[] = []
): Requirement[] {
  if (!values.length) return [];
  const layout = detectRequirementSheetLayout(values);
  const cols = layout.columns;
  const requirements: Requirement[] = [];

  for (let i = layout.headerRowIndex + 1; i < values.length; i++) {
    const row = values[i] || [];
    const asuntoVal = cols.asunto !== undefined ? String(row[cols.asunto] ?? '').trim() : '';
    const reqVal = cols.requerimiento !== undefined ? String(row[cols.requerimiento] ?? '').trim() : '';
    const statusVal = cols.status !== undefined ? String(row[cols.status] ?? '').trim() : '';

    if (!asuntoVal && !reqVal) continue;

    const get = (k: ReqFieldKey) => {
      const idx = cols[k];
      return idx !== undefined ? row[idx] : undefined;
    };

    requirements.push(
      mapSheetPendienteToRequirement(
        {
          sheetRow: i + 1,
          status: statusVal || 'EN PROCESO',
          fechaRecep: get('fechaRecep'),
          fechaFin: get('fechaFin'),
          tiempoResp: get('tiempoResp'),
          tipo: get('tipo'),
          asunto: asuntoVal,
          requerimiento: reqVal,
          observacion: get('observacion'),
          usuario: get('usuario'),
          buque: get('buque'),
          puerto: get('puerto'),
        },
        requirements.length,
        knownVessels
      )
    );
  }

  // Second pass: resolve remaining "Por asignar" rows using vessels discovered in other rows
  const discoveredVessels = Array.from(
    new Set([
      ...knownVessels,
      ...requirements.map((r) => r.buque).filter((b) => b && b !== 'Por asignar'),
    ])
  );
  if (discoveredVessels.length > 0) {
    return requirements.map((r) => {
      if (r.buque !== 'Por asignar') return r;
      const detected = detectVesselFromText(`${r.asunto} ${r.requerimiento}`, discoveredVessels);
      return detected !== 'Por asignar' ? { ...r, buque: detected } : r;
    });
  }

  return requirements;
}

export function pickSuggestedSheets(sheetNames: string[]): {
  vesselsSheet: string;
  requirementsSheet: string;
} {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

  const vesselsSheet =
    sheetNames.find((name) => /control.*marit/.test(norm(name))) ||
    sheetNames.find((name) => /maritim|buques|barcos|flota|escalas/.test(norm(name))) ||
    sheetNames[0] ||
    '';

  const candidates = sheetNames.filter((name) => name !== vesselsSheet);
  const isHelperSheet = (name: string) =>
    /pegar|plantilla|dashboard|instruccion|catalog|config|ayuda/.test(norm(name));

  // Prioritized selection so "Registro General" ALWAYS wins over helper tabs like "Pegar Correo"
  const requirementsSheet =
    candidates.find((name) => /registro\s*general/.test(norm(name))) ||
    candidates.find((name) => !isHelperSheet(name) && /requerimiento|pendiente|novedad/.test(norm(name))) ||
    candidates.find((name) => !isHelperSheet(name) && /registro/.test(norm(name))) ||
    candidates.find((name) => !isHelperSheet(name) && /correo/.test(norm(name))) ||
    candidates.find((name) => !isHelperSheet(name)) ||
    candidates[0] ||
    '';

  return { vesselsSheet, requirementsSheet };
}

async function fetchSheetValues(
  spreadsheetId: string,
  sheetName: string,
  accessToken: string
): Promise<string[][]> {
  const range = encodeURIComponent(`${escapeSheetTitle(sheetName)}!A1:Z2000`);
  const res = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${range}?valueRenderOption=FORMATTED_VALUE`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const msg = errBody?.error?.message || `HTTP ${res.status}`;
    const error = new Error(msg) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }
  const data = (await res.json()) as { values?: string[][] };
  return Array.isArray(data.values) ? data.values : [];
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const res = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties(sheetId,title)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const msg = errBody?.error?.message || `HTTP ${res.status}`;
    const error = new Error(msg) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  const data = (await res.json()) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  const title = data.properties?.title || 'Hoja de cálculo de Google';
  const sheetNames = (data.sheets || [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  const suggested = pickSuggestedSheets(sheetNames);

  return {
    spreadsheetId,
    title,
    sheetNames,
    suggestedVesselsSheet: suggested.vesselsSheet,
    suggestedRequirementsSheet: suggested.requirementsSheet,
  };
}

export async function pullFromGoogleSheets(
  spreadsheetUrlOrId: string,
  accessToken: string,
  preferredSheets?: { vesselsSheetName?: string; requirementsSheetName?: string }
): Promise<SheetsPullResult> {
  const spreadsheetId = extractSpreadsheetId(spreadsheetUrlOrId);
  if (!spreadsheetId) {
    return {
      ok: false,
      reason: 'invalid_url',
      message:
        'Pega el enlace normal de tu hoja de Google Sheets (por ejemplo: https://docs.google.com/spreadsheets/d/.../edit).',
    };
  }

  try {
    const meta = await fetchSpreadsheetMetadata(spreadsheetId, accessToken);
    const vesselsSheetName =
      preferredSheets?.vesselsSheetName && meta.sheetNames.includes(preferredSheets.vesselsSheetName)
        ? preferredSheets.vesselsSheetName
        : meta.suggestedVesselsSheet;

    const preferredReq =
      preferredSheets?.requirementsSheetName &&
      meta.sheetNames.includes(preferredSheets.requirementsSheetName)
        ? preferredSheets.requirementsSheetName
        : '';

    // Auto-heal if a previous session had mistakenly selected a helper tab like "Pegar Correo"
    let requirementsSheetName =
      preferredReq && !/pegar/i.test(preferredReq)
        ? preferredReq
        : meta.suggestedRequirementsSheet;

    const [vesselValues, initialReqValues] = await Promise.all([
      vesselsSheetName ? fetchSheetValues(spreadsheetId, vesselsSheetName, accessToken) : Promise.resolve([]),
      requirementsSheetName && requirementsSheetName !== vesselsSheetName
        ? fetchSheetValues(spreadsheetId, requirementsSheetName, accessToken)
        : Promise.resolve([]),
    ]);

    const vessels = parseVesselsFromSheetValues(vesselValues);
    const knownVesselNames = vessels.map((v) => v.buque);
    let requirements = parseRequirementsFromSheetValues(initialReqValues, knownVesselNames);

    // If the selected requirements tab returned 0 rows and another suggested tab exists, auto-probe it
    if (
      requirements.length === 0 &&
      meta.suggestedRequirementsSheet &&
      meta.suggestedRequirementsSheet !== requirementsSheetName &&
      meta.suggestedRequirementsSheet !== vesselsSheetName
    ) {
      const fallbackValues = await fetchSheetValues(
        spreadsheetId,
        meta.suggestedRequirementsSheet,
        accessToken
      );
      const fallbackReqs = parseRequirementsFromSheetValues(fallbackValues, knownVesselNames);
      if (fallbackReqs.length > 0) {
        requirementsSheetName = meta.suggestedRequirementsSheet;
        requirements = fallbackReqs;
      }
    }

    return {
      ok: true,
      spreadsheetId,
      spreadsheetTitle: meta.title,
      availableSheets: meta.sheetNames,
      vesselsSheetName,
      requirementsSheetName,
      vessels,
      requirements,
      serverTime: new Date().toISOString(),
    };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      return {
        ok: false,
        reason: 'unauthorized',
        message: 'Tu sesión de Google expiró. Vuelve a iniciar sesión para reconectar con Google Sheets.',
      };
    }
    if (status === 403) {
      return {
        ok: false,
        reason: 'forbidden',
        message:
          'Tu cuenta de Google no tiene permiso para ver esta hoja de cálculo. Verifica que estés usando la cuenta propietaria o con acceso de editor.',
      };
    }
    if (status === 404) {
      return {
        ok: false,
        reason: 'not_found',
        message:
          'No se encontró la hoja de cálculo. Revisa que el enlace de Google Sheets esté completo y correcto.',
      };
    }
    return {
      ok: false,
      reason: 'network',
      message:
        err instanceof Error
          ? `No se pudo leer la hoja de Google Sheets: ${err.message}`
          : 'Error de conexión al leer Google Sheets.',
    };
  }
}

async function batchUpdateCells(
  spreadsheetId: string,
  sheetName: string,
  rowNumber: number,
  cellUpdates: Array<{ colIndex: number; value: string | boolean }>,
  accessToken: string
): Promise<void> {
  const escaped = escapeSheetTitle(sheetName);
  const data = cellUpdates.map(({ colIndex, value }) => ({
    range: `${escaped}!${columnIndexToLetter(colIndex)}${rowNumber}`,
    values: [[value]],
  }));

  const res = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data,
      }),
    }
  );

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const msg = errBody?.error?.message || `HTTP ${res.status}`;
    const error = new Error(msg) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }
}

export async function upsertVesselInGoogleSheets(
  spreadsheetId: string,
  sheetName: string,
  vessel: Vessel,
  accessToken: string
): Promise<SheetsWriteResult> {
  if (!spreadsheetId || !sheetName) {
    return { ok: false, message: 'No hay una pestaña de buques configurada en Google Sheets.' };
  }

  try {
    const values = await fetchSheetValues(spreadsheetId, sheetName, accessToken);
    const layout = detectVesselSheetLayout(values);
    const cols = layout.columns;

    let targetRow = vessel.sheetRow && vessel.sheetRow >= layout.dataStartRow ? vessel.sheetRow : 0;

    if (!targetRow) {
      const targetBuque = vessel.buque.trim().toUpperCase();
      const targetJob = vessel.job.trim().toUpperCase();
      for (let i = layout.headerRowIndex + 1; i < values.length; i++) {
        const row = values[i] || [];
        const rowBuque = cols.buque !== undefined ? String(row[cols.buque] ?? '').trim().toUpperCase() : '';
        const rowJob = cols.job !== undefined ? String(row[cols.job] ?? '').trim().toUpperCase() : '';
        if ((targetJob && !targetJob.startsWith('ROW-') && rowJob === targetJob) || (targetBuque && rowBuque === targetBuque)) {
          targetRow = i + 1;
          break;
        }
      }
    }

    if (!targetRow) {
      targetRow = Math.max(values.length + 1, layout.dataStartRow);
    }

    const fieldMap: Partial<Record<VesselFieldKey, string | boolean>> = {
      buque: vessel.buque,
      puerto: vessel.puerto,
      terminal: vessel.terminal,
      estatus: vessel.estatus.toUpperCase(),
      tipoAG: vessel.division,
      trb: vessel.grt,
      imo: vessel.imo,
      loa: vessel.loa,
      beam: vessel.beam,
      job: vessel.job,
      daDesk: vessel.daDesk,
      operacion: vessel.operacion,
      producto: vessel.cantidad,
      eta: vessel.eta,
      etb: vessel.etb,
      etd: vessel.etd,
      anticipo: vessel.anticipo,
      sistema: vessel.sistemaActualizado,
      bitacora: vessel.bitacora,
    };

    const updates: Array<{ colIndex: number; value: string | boolean }> = [];
    for (const [key, val] of Object.entries(fieldMap) as Array<[VesselFieldKey, string | boolean]>) {
      const colIndex = cols[key];
      if (colIndex !== undefined) {
        updates.push({ colIndex, value: val });
      }
    }

    await batchUpdateCells(spreadsheetId, sheetName, targetRow, updates, accessToken);

    return {
      ok: true,
      row: targetRow,
      message: `Buque guardado en "${sheetName}" (fila ${targetRow}).`,
    };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      return {
        ok: false,
        unauthorized: true,
        message: 'Tu sesión de Google expiró. Inicia sesión nuevamente para guardar en Sheets.',
      };
    }
    return {
      ok: false,
      message:
        err instanceof Error
          ? `No se pudo guardar en Google Sheets: ${err.message}`
          : 'Error al guardar en Google Sheets.',
    };
  }
}

export async function upsertRequirementInGoogleSheets(
  spreadsheetId: string,
  sheetName: string,
  req: Requirement,
  accessToken: string
): Promise<SheetsWriteResult> {
  if (!spreadsheetId || !sheetName) {
    return { ok: false, message: 'No hay una pestaña de requerimientos configurada en Google Sheets.' };
  }

  try {
    const values = await fetchSheetValues(spreadsheetId, sheetName, accessToken);
    const layout = detectRequirementSheetLayout(values);
    const cols = layout.columns;

    let targetRow = req.sheetRow && req.sheetRow >= layout.dataStartRow ? req.sheetRow : 0;

    if (!targetRow) {
      const targetAsunto = req.asunto.trim().toUpperCase();
      for (let i = layout.headerRowIndex + 1; i < values.length; i++) {
        const row = values[i] || [];
        const rowAsunto =
          cols.asunto !== undefined ? String(row[cols.asunto] ?? '').trim().toUpperCase() : '';
        if (targetAsunto && rowAsunto === targetAsunto) {
          targetRow = i + 1;
          break;
        }
      }
    }

    if (!targetRow) {
      // Find first empty row after header (matching original Sheet behavior)
      for (let i = layout.headerRowIndex + 1; i < values.length; i++) {
        const row = values[i] || [];
        const hasAsunto = cols.asunto !== undefined && String(row[cols.asunto] ?? '').trim() !== '';
        const hasReq =
          cols.requerimiento !== undefined && String(row[cols.requerimiento] ?? '').trim() !== '';
        if (!hasAsunto && !hasReq) {
          targetRow = i + 1;
          break;
        }
      }
    }

    if (!targetRow) {
      targetRow = Math.max(values.length + 1, layout.dataStartRow);
    }

    const fieldMap: Partial<Record<ReqFieldKey, string>> = {
      status: req.estatus.toUpperCase(),
      fechaRecep: req.fecha,
      fechaFin: req.fechaFin,
      tiempoResp: req.tiempoRespuesta,
      tipo: req.tipo.toUpperCase(),
      asunto: req.asunto.toUpperCase(),
      requerimiento: req.requerimiento.toUpperCase(),
      observacion: req.observaciones,
      usuario: req.usuario,
      buque: req.buque,
      puerto: req.puerto,
    };

    const updates: Array<{ colIndex: number; value: string | boolean }> = [];
    for (const [key, val] of Object.entries(fieldMap) as Array<[ReqFieldKey, string]>) {
      const colIndex = cols[key];
      if (colIndex !== undefined) {
        updates.push({ colIndex, value: val });
      }
    }

    await batchUpdateCells(spreadsheetId, sheetName, targetRow, updates, accessToken);

    return {
      ok: true,
      row: targetRow,
      message: `Requerimiento guardado en "${sheetName}" (fila ${targetRow}).`,
    };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      return {
        ok: false,
        unauthorized: true,
        message: 'Tu sesión de Google expiró. Inicia sesión nuevamente para guardar en Sheets.',
      };
    }
    return {
      ok: false,
      message:
        err instanceof Error
          ? `No se pudo guardar en Google Sheets: ${err.message}`
          : 'Error al guardar en Google Sheets.',
    };
  }
}
