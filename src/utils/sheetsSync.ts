import type {
  AgencyDivision,
  CurrencyCode,
  FleetVehicle,
  FuelFill,
  Requirement,
  VehicleStatus,
  VehicleTrip,
  Vessel,
} from '../types/iss.ts';
import { normalizeVesselStatus } from './maritime.ts';
import { normalizePlate, vehRound } from './vehicles.ts';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetNames: string[];
  suggestedVesselsSheet: string;
  suggestedRequirementsSheet: string;
  suggestedVehiclesSheet: string;
  suggestedTripsSheet: string;
  suggestedFuelSheet: string;
}

export interface SheetsPullSuccess {
  ok: true;
  spreadsheetId: string;
  spreadsheetTitle: string;
  availableSheets: string[];
  vesselsSheetName: string;
  requirementsSheetName: string;
  vehiclesSheetName: string;
  tripsSheetName: string;
  fuelSheetName: string;
  vessels: Vessel[];
  requirements: Requirement[];
  requirementsSheetHasColumns: {
    buque: boolean;
    puerto: boolean;
    usuario: boolean;
  };
  vehicles: FleetVehicle[];
  vehicleTrips: VehicleTrip[];
  fuelFills: FuelFill[];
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
    /^(\d{1,2})[-/\s]([a-zA-Záéíóúñ]{3,})[-/\s](\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::\d{2})?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?)?/i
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
      let hhNum = Number(dMonYMatch[4] || 0);
      const meridiem = (dMonYMatch[6] || '').toLowerCase().replace(/[\s.]/g, '');
      if (meridiem === 'pm' && hhNum < 12) hhNum += 12;
      if (meridiem === 'am' && hhNum === 12) hhNum = 0;
      const hh = String(hhNum).padStart(2, '0');
      const mm = (dMonYMatch[5] || '00').padStart(2, '0');
      return `${y}-${m}-${d} ${hh}:${mm}`;
    }
  }

  // Handle dd/mm/yyyy [HH:mm[:ss] [a.m./p.m.]] or dd-mm-yyyy commonly formatted in Google Sheets (es-MX)
  const dmyMatch = raw.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::\d{2})?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?)?/i
  );
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    let hhNum = Number(dmyMatch[4] || 0);
    const meridiem = (dmyMatch[6] || '').toLowerCase().replace(/[\s.]/g, '');
    if (meridiem === 'pm' && hhNum < 12) hhNum += 12;
    if (meridiem === 'am' && hhNum === 12) hhNum = 0;
    const hh = String(hhNum).padStart(2, '0');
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

export function parseSheetNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const raw = String(value ?? '').trim();
  if (!raw || raw === '-' || raw === '—') return 0;
  const negative = /^\(.*\)$/.test(raw) || raw.startsWith('-');
  // Strip currency codes, symbols, and unit suffixes like "L", "km", "MXN"
  let cleaned = raw
    .replace(/MXN|USD|MN|LTS|LITROS|KM|KMS/gi, '')
    .replace(/[^0-9.,-]/g, '')
    .trim();
  if (!cleaned) return 0;
  // Handle European decimals (e.g., 1.234,56 -> 1234.56) vs standard (1,234.56 -> 1234.56)
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      cleaned = `${parts[0]}.${parts[1]}`;
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return 0;
  return negative && n > 0 ? -n : n;
}

export function normalizeSheetDateTimeIso(
  value: unknown,
  fallbackTime = '08:00',
  explicitTime?: unknown
): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';

  // Already ISO datetime YYYY-MM-DDTHH:mm
  const isoDirect = raw.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
  if (isoDirect) {
    return `${isoDirect[1]}T${isoDirect[2]}`;
  }

  const normalized = normalizeSheetDate(raw, '');
  const normMatch = normalized.match(/^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/);
  if (normMatch) {
    const datePart = normMatch[1];
    let timePart = normMatch[2] || '';
    if ((!timePart || timePart === '00:00') && explicitTime) {
      const tMatch = String(explicitTime).trim().match(/(\d{1,2}):(\d{2})/);
      if (tMatch) {
        timePart = `${tMatch[1].padStart(2, '0')}:${tMatch[2]}`;
      }
    }
    return `${datePart}T${timePart || fallbackTime}`;
  }

  // Fallback for date-only YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return `${raw}T${fallbackTime}`;
  }

  return '';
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

// ---------------------------------------------------------------------------
// Vehicles, Trips & Fuel Fills Sheet Parsers
// ---------------------------------------------------------------------------
type VehicleSheetFieldKey =
  | 'id'
  | 'placas'
  | 'nombre'
  | 'marca'
  | 'modelo'
  | 'anio'
  | 'area'
  | 'combustible'
  | 'estado'
  | 'notas';

type TripSheetFieldKey =
  | 'id'
  | 'vehicleId'
  | 'placas'
  | 'unidad'
  | 'inicio'
  | 'fin'
  | 'fecha'
  | 'horaInicio'
  | 'horaFin'
  | 'conductor'
  | 'odoInicio'
  | 'odoFin'
  | 'km'
  | 'motivo'
  | 'ruta'
  | 'observaciones';

type FuelSheetFieldKey =
  | 'id'
  | 'vehicleId'
  | 'placas'
  | 'unidad'
  | 'fecha'
  | 'hora'
  | 'odometro'
  | 'odoInicio'
  | 'odoFin'
  | 'km'
  | 'litros'
  | 'importe'
  | 'precioLitro'
  | 'moneda'
  | 'estacion'
  | 'ticket'
  | 'conductor'
  | 'combustible'
  | 'observaciones';

function isAuditMetaHeader(normalizedHeader: string): boolean {
  return /^(CREATED|UPDATED|ACTUALIZ|MODIFIC|REVISION|SCHEMA|VERSION|CREADO)/.test(
    normalizedHeader
  ) || /FECHA.*(CREAC|ACTUALIZ|MODIFIC|REGISTRO)/.test(normalizedHeader);
}

const VEHICLE_SHEET_MATCHERS: Array<{ key: VehicleSheetFieldKey; patterns: RegExp[] }> = [
  { key: 'id', patterns: [/^ID$/, /VEHICLE.*ID/, /VEHICULO.*ID/, /ID.*VEH/, /^CLAVE$/] },
  { key: 'placas', patterns: [/PLACA/, /MATRICULA/, /PLATE/] },
  { key: 'nombre', patterns: [/ALIAS/, /UNIDAD/, /NOMBRE/, /DESCRIPCION/, /^VEHICULO$/, /AUTO/] },
  { key: 'marca', patterns: [/^MARCA$/, /BRAND/, /MAKE/] },
  { key: 'modelo', patterns: [/^MODELO$/, /SUBMARCA/, /MODEL/] },
  { key: 'anio', patterns: [/^ANIO$/, /^ANO$/, /^YEAR$/, /MODELO ANO/] },
  { key: 'area', patterns: [/^AREA$/, /PUERTO/, /BASE/, /ASIGNADO/, /DEPARTAMENTO/, /UBICACION/] },
  { key: 'combustible', patterns: [/TIPO.*COMBUS/, /^COMBUSTIBLE$/, /FUEL/] },
  { key: 'estado', patterns: [/^ESTADO$/, /^ESTATUS$/, /^STATUS$/, /^ACTIVO$/] },
  { key: 'notas', patterns: [/NOTA/, /OBSERVACION/, /COMENTARIO/] },
];

const TRIP_SHEET_MATCHERS: Array<{ key: TripSheetFieldKey; patterns: RegExp[] }> = [
  { key: 'id', patterns: [/^ID$/, /ID.*USO/, /USO.*ID/, /ID.*VIAJE/, /VIAJE.*ID/, /FOLIO/] },
  { key: 'vehicleId', patterns: [/VEHICLE.*ID/, /VEHICULO.*ID/, /ID.*VEH/] },
  { key: 'placas', patterns: [/PLACA/, /MATRICULA/] },
  { key: 'unidad', patterns: [/^VEHICULO$/, /^UNIDAD$/, /AUTO/, /CAMIONETA/, /NOMBRE.*VEH/, /ALIAS/] },
  // Check odometer & explicit time headers BEFORE generic inicio/fin so "ODO INICIO" and "HORA INICIO" never collide
  { key: 'odoInicio', patterns: [/ODO.*INI/, /ODOMETRO.*INI/, /KM.*INI/, /KILOMETRAJE.*INI/, /SALIDA.*KM/] },
  { key: 'odoFin', patterns: [/ODO.*FIN/, /ODOMETRO.*FIN/, /KM.*FIN/, /KILOMETRAJE.*FIN/, /LLEGADA.*KM/] },
  { key: 'horaInicio', patterns: [/HORA.*INI/, /HORA.*SALIDA/] },
  { key: 'horaFin', patterns: [/HORA.*FIN/, /HORA.*REGRESO/, /HORA.*LLEGADA/] },
  { key: 'inicio', patterns: [/FECHA.*INI/, /FECHA.*SALIDA/, /\bINICIO\b/, /^SALIDA$/] },
  { key: 'fin', patterns: [/FECHA.*FIN/, /FECHA.*REGRESO/, /FECHA.*LLEGADA/, /\bFIN\b/, /^REGRESO$/, /TERMINO/] },
  { key: 'fecha', patterns: [/^FECHA\b/, /DIA/, /DATE/] },
  { key: 'conductor', patterns: [/CONDUCTOR/, /CHOFER/, /OPERADOR/, /USUARIO/, /RESPONSABLE/, /DRIVER/] },
  { key: 'km', patterns: [/^KM$/, /^KMS$/, /KILOMETROS/, /KM.*RECORRIDO/, /DISTANCIA/, /^KM TOTAL/] },
  { key: 'ruta', patterns: [/RECORRIDO/, /RUTA/, /DESTINO/, /ORIGEN/, /TRAYECTO/] },
  { key: 'motivo', patterns: [/MOTIVO/, /ACTIVIDAD/, /CONCEPTO/, /SERVICIO/, /PROPOSITO/] },
  { key: 'observaciones', patterns: [/OBSERVACION/, /COMENTARIO/, /NOTA/] },
];

const FUEL_SHEET_MATCHERS: Array<{ key: FuelSheetFieldKey; patterns: RegExp[] }> = [
  { key: 'id', patterns: [/^ID$/, /ID.*CARGA/, /CARGA.*ID/, /ID.*RECARGA/, /RECARGA.*ID/] },
  { key: 'vehicleId', patterns: [/VEHICLE.*ID/, /VEHICULO.*ID/, /ID.*VEH/] },
  { key: 'placas', patterns: [/PLACA/, /MATRICULA/] },
  { key: 'unidad', patterns: [/^VEHICULO$/, /^UNIDAD$/, /AUTO/, /CAMIONETA/, /NOMBRE.*VEH/, /ALIAS/, /EQUIPO/] },
  { key: 'hora', patterns: [/^HORA$/, /^TIME$/] },
  { key: 'fecha', patterns: [/FECHA.*CARGA/, /FECHA.*RECARGA/, /FECHA.*TICKET/, /FECHA.*HORA/, /^FECHA\b/, /DATE/] },
  { key: 'odoInicio', patterns: [/ODO.*INI/, /ODOMETRO.*INI/, /KM.*INI/, /KILOMETRAJE.*INI/] },
  { key: 'odoFin', patterns: [/ODO.*FIN/, /ODOMETRO.*FIN/, /KM.*FIN/, /KILOMETRAJE.*FIN/] },
  { key: 'odometro', patterns: [/ODOMETRO/, /KILOMETRAJE/, /^KM ACTUAL$/, /^ODO$/, /^KM$/] },
  { key: 'km', patterns: [/KM.*RECORRIDO/, /RECORRIDO/, /DISTANCIA/] },
  { key: 'litros', patterns: [/LITRO/, /^LTS$/, /^LT$/, /CANTIDAD.*L/, /VOLUMEN/] },
  { key: 'precioLitro', patterns: [/PRECIO/, /COSTO.*LITRO/, /POR.*LITRO/, /P U/, /UNITARIO/] },
  { key: 'importe', patterns: [/IMPORTE/, /MONTO/, /^TOTAL\b/, /COSTO/, /GASTO/, /PAGO/, /CARGO/, /AMOUNT/] },
  { key: 'moneda', patterns: [/MONEDA/, /DIVISA/, /CURRENCY/] },
  { key: 'estacion', patterns: [/ESTACION/, /GASOLINERA/, /PROVEEDOR/, /PEMEX/, /LUGAR/, /EXPENDIO/] },
  { key: 'ticket', patterns: [/TICKET/, /FOLIO/, /FACTURA/, /COMPROBANTE/, /RECIBO/, /NOTA.*VENTA/, /REFERENCIA/] },
  { key: 'conductor', patterns: [/CONDUCTOR/, /CHOFER/, /OPERADOR/, /USUARIO/, /RESPONSABLE/, /QUIEN/] },
  { key: 'combustible', patterns: [/TIPO.*COMBUS/, /^COMBUSTIBLE$/, /GASOLINA/, /PRODUCTO/] },
  { key: 'observaciones', patterns: [/OBSERVACION/, /COMENTARIO/, /NOTA/, /DETALLE/, /MOTIVO/, /RUTA/] },
];

export function detectVehicleSheetLayout(
  values: string[][]
): DetectedSheetLayout<VehicleSheetFieldKey> | null {
  const maxScan = Math.min(values.length, 10);
  let bestRow = -1;
  let bestMap: Partial<Record<VehicleSheetFieldKey, number>> = {};
  let bestScore = 0;

  for (let r = 0; r < maxScan; r++) {
    const row = values[r] || [];
    const currentMap: Partial<Record<VehicleSheetFieldKey, number>> = {};
    for (let c = 0; c < row.length; c++) {
      const h = normalizeHeader(row[c]);
      if (!h || isAuditMetaHeader(h)) continue;
      for (const matcher of VEHICLE_SHEET_MATCHERS) {
        if (currentMap[matcher.key] !== undefined) continue;
        if (matcher.patterns.some((p) => p.test(h))) {
          currentMap[matcher.key] = c;
          break;
        }
      }
    }
    const score = Object.keys(currentMap).length;
    const hasCore =
      currentMap.placas !== undefined &&
      (currentMap.nombre !== undefined ||
        currentMap.marca !== undefined ||
        currentMap.modelo !== undefined);
    if (hasCore && score > bestScore) {
      bestScore = score;
      bestRow = r;
      bestMap = currentMap;
    }
  }

  if (bestRow >= 0 && bestScore >= 2) {
    return { headerRowIndex: bestRow, dataStartRow: bestRow + 2, columns: bestMap };
  }
  return null;
}

export function detectTripSheetLayout(
  values: string[][]
): DetectedSheetLayout<TripSheetFieldKey> | null {
  const maxScan = Math.min(values.length, 10);
  let bestRow = -1;
  let bestMap: Partial<Record<TripSheetFieldKey, number>> = {};
  let bestScore = 0;

  for (let r = 0; r < maxScan; r++) {
    const row = values[r] || [];
    const currentMap: Partial<Record<TripSheetFieldKey, number>> = {};
    for (let c = 0; c < row.length; c++) {
      const h = normalizeHeader(row[c]);
      if (!h || isAuditMetaHeader(h)) continue;
      for (const matcher of TRIP_SHEET_MATCHERS) {
        if (currentMap[matcher.key] !== undefined) continue;
        if (matcher.patterns.some((p) => p.test(h))) {
          currentMap[matcher.key] = c;
          break;
        }
      }
    }
    const score = Object.keys(currentMap).length;
    const hasOdoRange =
      currentMap.odoInicio !== undefined && currentMap.odoFin !== undefined;
    const hasTripIdentity =
      (currentMap.inicio !== undefined || currentMap.fecha !== undefined) &&
      (hasOdoRange || currentMap.km !== undefined || currentMap.ruta !== undefined);
    if (hasTripIdentity && score > bestScore) {
      bestScore = score;
      bestRow = r;
      bestMap = currentMap;
    }
  }

  if (bestRow >= 0 && bestScore >= 3) {
    return { headerRowIndex: bestRow, dataStartRow: bestRow + 2, columns: bestMap };
  }
  return null;
}

export function detectFuelSheetLayout(
  values: string[][]
): DetectedSheetLayout<FuelSheetFieldKey> | null {
  const maxScan = Math.min(values.length, 10);
  let bestRow = -1;
  let bestMap: Partial<Record<FuelSheetFieldKey, number>> = {};
  let bestScore = 0;

  for (let r = 0; r < maxScan; r++) {
    const row = values[r] || [];
    const currentMap: Partial<Record<FuelSheetFieldKey, number>> = {};
    for (let c = 0; c < row.length; c++) {
      const h = normalizeHeader(row[c]);
      if (!h || isAuditMetaHeader(h)) continue;
      for (const matcher of FUEL_SHEET_MATCHERS) {
        if (currentMap[matcher.key] !== undefined) continue;
        if (matcher.patterns.some((p) => p.test(h))) {
          currentMap[matcher.key] = c;
          break;
        }
      }
    }
    const score = Object.keys(currentMap).length;
    const hasFuelMetric =
      currentMap.litros !== undefined ||
      currentMap.importe !== undefined ||
      currentMap.estacion !== undefined ||
      currentMap.ticket !== undefined;
    const hasContext =
      currentMap.fecha !== undefined ||
      currentMap.placas !== undefined ||
      currentMap.unidad !== undefined ||
      currentMap.vehicleId !== undefined ||
      currentMap.odometro !== undefined;
    if (hasFuelMetric && hasContext && score > bestScore) {
      bestScore = score;
      bestRow = r;
      bestMap = currentMap;
    }
  }

  if (bestRow >= 0 && bestScore >= 2) {
    return { headerRowIndex: bestRow, dataStartRow: bestRow + 2, columns: bestMap };
  }
  return null;
}

function extractJsonObjectsFromSheet(values: string[][]): Array<Record<string, unknown>> {
  const found: Array<Record<string, unknown>> = [];
  for (const row of values) {
    for (const cell of row) {
      const trimmed = String(cell ?? '').trim();
      if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) continue;
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          found.push(parsed);
        }
      } catch {
        // Ignore non-JSON cells
      }
    }
  }
  return found;
}

function normalizeFuelType(raw: unknown): 'Gasolina' | 'Diésel' | 'Híbrido' {
  const s = String(raw ?? '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (s.includes('DIESEL')) return 'Diésel';
  if (s.includes('HIBRID') || s.includes('HYBRID')) return 'Híbrido';
  return 'Gasolina';
}

function sanitizeSheetId(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  return cleaned || fallback;
}

function extractUnitAndPlate(rawUnit: string, rawPlate: string): { nombre: string; placas: string } {
  let nombre = rawUnit.trim();
  let placas = rawPlate.trim();

  // Handle combined cells like "Hilux Blanca (XYZ-123)" or "NP300 - YZA-456"
  if (!placas && nombre) {
    const paren = nombre.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (paren) {
      nombre = paren[1].trim();
      placas = paren[2].trim();
    } else {
      const plateInText = nombre.match(/\b([A-Z]{2,4}[-\s]?\d{2,4}[-\s]?[A-Z0-9]{0,3})\b/);
      if (plateInText && /\d/.test(plateInText[1])) {
        placas = plateInText[1].trim();
      }
    }
  }

  const normPlate = placas ? normalizePlate(placas) : '';
  return {
    nombre: nombre || normPlate || 'Unidad ISS',
    placas: normPlate || normalizePlate(nombre || 'SIN-PLACA').slice(0, 20),
  };
}

function resolveOrCreateVehicle(
  vehicles: FleetVehicle[],
  rawVehicleId: string,
  rawPlate: string,
  rawUnit: string,
  rawFuelType?: unknown
): FleetVehicle {
  const idClean = rawVehicleId.trim();
  const { nombre, placas } = extractUnitAndPlate(rawUnit, rawPlate);
  const plateNorm = normalizePlate(placas);
  const unitLower = nombre.toLowerCase();

  // 1) Exact ID match
  if (idClean) {
    const byId = vehicles.find((v) => v.id.toLowerCase() === idClean.toLowerCase());
    if (byId) return byId;
  }
  // 2) Normalized plate match
  if (plateNorm) {
    const byPlate = vehicles.find((v) => normalizePlate(v.placas) === plateNorm);
    if (byPlate) return byPlate;
  }
  // 3) Name / unit match
  if (unitLower) {
    const byName = vehicles.find(
      (v) =>
        v.nombre.toLowerCase() === unitLower ||
        `${v.marca} ${v.modelo}`.trim().toLowerCase() === unitLower ||
        (unitLower.length >= 4 && v.nombre.toLowerCase().includes(unitLower))
    );
    if (byName) return byName;
  }

  // Auto-synthesize vehicle so fuel fills / trips from a combined Sheet never get orphaned
  const synthId = idClean
    ? sanitizeSheetId(idClean, `SH-VEH-${vehicles.length + 1}`)
    : sanitizeSheetId(`SH-VEH-${plateNorm || nombre}`, `SH-VEH-${vehicles.length + 1}`);

  const existingBySynth = vehicles.find((v) => v.id === synthId);
  if (existingBySynth) return existingBySynth;

  const created: FleetVehicle = {
    id: synthId,
    placas: plateNorm || `UNIDAD-${vehicles.length + 1}`,
    nombre,
    marca: 'ISS',
    modelo: 'Flotilla',
    anio: new Date().getFullYear(),
    area: 'Operaciones',
    combustible: normalizeFuelType(rawFuelType),
    estado: 'ACTIVO',
    notas: 'Detectado automáticamente desde Google Sheets',
  };
  vehicles.push(created);
  return created;
}

export function parseVehiclesFromSheetValues(values: string[][]): FleetVehicle[] {
  if (!values.length) return [];
  const layout = detectVehicleSheetLayout(values);
  const vehicles: FleetVehicle[] = [];
  const seenIds = new Set<string>();

  if (!layout) {
    // Fallback for Apps Script sheets that store JSON record payloads in cells
    const jsonRecords = extractJsonObjectsFromSheet(values);
    for (let i = 0; i < jsonRecords.length; i++) {
      const rec = jsonRecords[i];
      const rawPlacas = String(rec.placas ?? '').trim();
      const rawNombre = String(rec.alias ?? rec.nombre ?? '').trim();
      if (!rawPlacas && !rawNombre) continue;
      const placas = normalizePlate(rawPlacas || rawNombre || `VEH-${i + 1}`);
      const baseId = rec.id
        ? sanitizeSheetId(String(rec.id), `SH-VEH-${i + 1}`)
        : sanitizeSheetId(`SH-VEH-${placas}`, `SH-VEH-${i + 1}`);
      const id = seenIds.has(baseId) ? `${baseId}-${i + 1}` : baseId;
      seenIds.add(id);
      const parsedYear = Math.round(parseSheetNumber(rec.ano ?? rec.anio));
      const anio =
        parsedYear >= 1950 && parsedYear <= new Date().getFullYear() + 2
          ? parsedYear
          : new Date().getFullYear();
      vehicles.push({
        id,
        placas,
        nombre: rawNombre || `${String(rec.marca ?? '')} ${String(rec.modelo ?? '')}`.trim() || placas,
        marca: String(rec.marca ?? '').trim() || 'ISS',
        modelo: String(rec.modelo ?? '').trim() || 'Unidad',
        anio,
        area: String(rec.area ?? '').trim() || 'Operaciones',
        combustible: normalizeFuelType(rec.combustible),
        estado:
          rec.activo === false || /INACTIVO|BAJA|FALSE/i.test(String(rec.estado ?? ''))
            ? 'INACTIVO'
            : 'ACTIVO',
        notas: String(rec.notas ?? '').trim(),
      });
    }
    return vehicles;
  }

  const cols = layout.columns;
  for (let i = layout.headerRowIndex + 1; i < values.length; i++) {
    const row = values[i] || [];
    const get = (k: VehicleSheetFieldKey) => {
      const idx = cols[k];
      return idx !== undefined ? String(row[idx] ?? '').trim() : '';
    };

    const rawPlacas = get('placas');
    const rawNombre = get('nombre');
    const rawMarca = get('marca');
    const rawModelo = get('modelo');
    if (!rawPlacas && !rawNombre) continue;

    const sheetRow = i + 1;
    const rawId = get('id');
    const placas = normalizePlate(rawPlacas || rawNombre || `VEH-${sheetRow}`);
    const baseId = rawId
      ? sanitizeSheetId(rawId, `SH-VEH-R${sheetRow}`)
      : sanitizeSheetId(`SH-VEH-${placas}`, `SH-VEH-R${sheetRow}`);
    const id = seenIds.has(baseId) ? `${baseId}-R${sheetRow}` : baseId;
    seenIds.add(id);

    const parsedYear = Math.round(parseSheetNumber(get('anio')));
    const anio =
      parsedYear >= 1950 && parsedYear <= new Date().getFullYear() + 2
        ? parsedYear
        : new Date().getFullYear();

    const statusStr = get('estado').toUpperCase();
    const estado: VehicleStatus = /^(FALSE|FALSO|NO|0)$|INACTIVO|BAJA|TALLER|FUERA/.test(statusStr)
      ? 'INACTIVO'
      : 'ACTIVO';

    vehicles.push({
      id,
      placas,
      nombre: rawNombre || `${rawMarca} ${rawModelo}`.trim() || placas,
      marca: rawMarca || 'ISS',
      modelo: rawModelo || 'Unidad',
      anio,
      area: get('area') || 'Operaciones',
      combustible: normalizeFuelType(get('combustible')),
      estado,
      notas: get('notas'),
    });
  }

  return vehicles;
}

export function parseTripsFromSheetValues(
  values: string[][],
  existingVehicles: FleetVehicle[]
): { trips: VehicleTrip[]; vehicles: FleetVehicle[] } {
  const vehicles = [...existingVehicles];
  if (!values.length) return { trips: [], vehicles };
  const layout = detectTripSheetLayout(values);
  const trips: VehicleTrip[] = [];
  const seenIds = new Set<string>();

  if (!layout) {
    // Fallback for Apps Script sheets that store JSON record payloads in cells
    const jsonRecords = extractJsonObjectsFromSheet(values);
    for (let i = 0; i < jsonRecords.length; i++) {
      const rec = jsonRecords[i];
      const inicio = normalizeSheetDateTimeIso(rec.inicio, '08:00');
      if (!inicio) continue;
      const fin = normalizeSheetDateTimeIso(rec.fin ?? rec.inicio, '18:00') || inicio;
      const odoInicio = parseSheetNumber(rec.odoInicio);
      const odoFin = parseSheetNumber(rec.odoFin);
      const km = odoFin >= odoInicio ? vehRound(odoFin - odoInicio, 1) : 0;
      const vehicle = resolveOrCreateVehicle(
        vehicles,
        String(rec.vehicleId ?? ''),
        String(rec.placas ?? ''),
        String(rec.unidad ?? rec.alias ?? '')
      );
      const baseId = rec.id
        ? sanitizeSheetId(String(rec.id), `SH-TRP-${i + 1}`)
        : `SH-TRP-${i + 1}`;
      const id = seenIds.has(baseId) ? `${baseId}-${i + 1}` : baseId;
      seenIds.add(id);
      const recorrido = String(rec.recorrido ?? rec.ruta ?? '').trim();
      trips.push({
        id,
        vehicleId: vehicle.id,
        inicio,
        fin,
        conductor: String(rec.operador ?? rec.conductor ?? '').trim() || 'Operaciones ISS',
        odoInicio,
        odoFin: odoFin > 0 ? odoFin : odoInicio + km,
        km,
        motivo: String(rec.motivo ?? '').trim() || recorrido || 'Operación portuaria',
        ruta: recorrido,
        observaciones: String(rec.notas ?? rec.observaciones ?? '').trim(),
      });
    }
    return { trips, vehicles };
  }

  const cols = layout.columns;
  for (let i = layout.headerRowIndex + 1; i < values.length; i++) {
    const row = values[i] || [];
    const get = (k: TripSheetFieldKey) => {
      const idx = cols[k];
      return idx !== undefined ? String(row[idx] ?? '').trim() : '';
    };

    const rawVehId = get('vehicleId');
    const rawPlacas = get('placas');
    const rawUnidad = get('unidad');
    const rawInicio = get('inicio');
    const rawFin = get('fin');
    const rawFecha = get('fecha');
    const odoInicio = parseSheetNumber(get('odoInicio'));
    const odoFin = parseSheetNumber(get('odoFin'));
    const rawKm = parseSheetNumber(get('km'));
    const conductor = get('conductor');

    if (
      !rawInicio &&
      !rawFecha &&
      !rawVehId &&
      !rawPlacas &&
      !rawUnidad &&
      odoInicio === 0 &&
      odoFin === 0
    ) {
      continue;
    }

    const inicio = normalizeSheetDateTimeIso(rawInicio || rawFecha, '08:00', get('horaInicio'));
    if (!inicio) continue;
    const fin =
      normalizeSheetDateTimeIso(rawFin || rawFecha || rawInicio, '18:00', get('horaFin')) ||
      inicio;

    const km =
      rawKm > 0 ? vehRound(rawKm, 1) : odoFin > odoInicio ? vehRound(odoFin - odoInicio, 1) : 0;
    const rutaText = get('ruta');
    const motivoText = get('motivo');
    if (
      km === 0 &&
      odoInicio === 0 &&
      odoFin === 0 &&
      !conductor &&
      !motivoText &&
      !rutaText &&
      !rawVehId
    ) {
      continue;
    }

    const vehicle = resolveOrCreateVehicle(vehicles, rawVehId, rawPlacas, rawUnidad);
    const sheetRow = i + 1;
    const rawId = get('id');
    const baseId = rawId
      ? sanitizeSheetId(rawId, `SH-TRP-R${sheetRow}`)
      : `SH-TRP-R${sheetRow}`;
    const id = seenIds.has(baseId) ? `${baseId}-${sheetRow}` : baseId;
    seenIds.add(id);

    trips.push({
      id,
      vehicleId: vehicle.id,
      inicio,
      fin,
      conductor: conductor || 'Operaciones ISS',
      odoInicio,
      odoFin: odoFin > 0 ? odoFin : odoInicio + km,
      km,
      motivo: motivoText || rutaText || 'Operación portuaria',
      ruta: rutaText || motivoText,
      observaciones: get('observaciones'),
    });
  }

  return { trips, vehicles };
}

export function parseFuelFillsFromSheetValues(
  values: string[][],
  existingVehicles: FleetVehicle[],
  extractDerivedTrips = false
): { fills: FuelFill[]; vehicles: FleetVehicle[]; derivedTrips: VehicleTrip[] } {
  const vehicles = [...existingVehicles];
  if (!values.length) return { fills: [], vehicles, derivedTrips: [] };
  const layout = detectFuelSheetLayout(values);
  const fills: FuelFill[] = [];
  const derivedTrips: VehicleTrip[] = [];
  const seenIds = new Set<string>();

  if (!layout) {
    // Fallback for Apps Script sheets that store JSON record payloads in cells
    const jsonRecords = extractJsonObjectsFromSheet(values);
    for (let i = 0; i < jsonRecords.length; i++) {
      const rec = jsonRecords[i];
      const litros = parseSheetNumber(rec.litros);
      const importe = parseSheetNumber(rec.costo ?? rec.importe);
      const fecha = normalizeSheetDateTimeIso(rec.fecha, '12:00');
      if (!fecha || (litros === 0 && importe === 0)) continue;
      const vehicle = resolveOrCreateVehicle(
        vehicles,
        String(rec.vehicleId ?? ''),
        String(rec.placas ?? ''),
        String(rec.unidad ?? rec.alias ?? '')
      );
      const baseId = rec.id
        ? sanitizeSheetId(String(rec.id), `SH-FUL-${i + 1}`)
        : `SH-FUL-${i + 1}`;
      const id = seenIds.has(baseId) ? `${baseId}-${i + 1}` : baseId;
      seenIds.add(id);
      const moneda: CurrencyCode = String(rec.moneda ?? '').toUpperCase() === 'USD' ? 'USD' : 'MXN';
      fills.push({
        id,
        vehicleId: vehicle.id,
        fecha,
        odometro: parseSheetNumber(rec.odometro),
        litros: vehRound(litros, 2),
        importe: vehRound(importe, 2),
        moneda,
        estacion: String(rec.estacion ?? '').trim() || 'Estación registrada',
        ticket: String(rec.ticket ?? '').trim(),
        conductor: String(rec.operador ?? rec.conductor ?? '').trim() || 'Operaciones ISS',
        observaciones: String(rec.notas ?? rec.observaciones ?? '').trim(),
      });
    }
    return { fills, vehicles, derivedTrips };
  }

  const cols = layout.columns;
  for (let i = layout.headerRowIndex + 1; i < values.length; i++) {
    const row = values[i] || [];
    const get = (k: FuelSheetFieldKey) => {
      const idx = cols[k];
      return idx !== undefined ? String(row[idx] ?? '').trim() : '';
    };

    const rawFecha = get('fecha');
    const rawLitrosStr = get('litros');
    const rawImporteStr = get('importe');
    const rawPrecioStr = get('precioLitro');
    let litros = parseSheetNumber(rawLitrosStr);
    let importe = parseSheetNumber(rawImporteStr);
    const precioLitro = parseSheetNumber(rawPrecioStr);

    if (importe === 0 && litros > 0 && precioLitro > 0) {
      importe = vehRound(litros * precioLitro, 2);
    }
    if (litros === 0 && importe > 0 && precioLitro > 0) {
      litros = vehRound(importe / precioLitro, 2);
    }

    const odoInicio = parseSheetNumber(get('odoInicio'));
    const odoFin = parseSheetNumber(get('odoFin'));
    const odometro = parseSheetNumber(get('odometro')) || odoFin || odoInicio;

    // Skip summary/total/blank rows
    const firstNonEmpty = row.find((c) => String(c || '').trim()) || '';
    if (/^\s*(total|subtotal|resumen|promedio)/i.test(String(firstNonEmpty))) continue;
    if (!rawFecha && litros === 0 && importe === 0) continue;
    if (litros === 0 && importe === 0 && !get('ticket') && !get('estacion')) continue;

    const fecha = normalizeSheetDateTimeIso(rawFecha, '12:00', get('hora'));
    if (!fecha) continue;

    const vehicle = resolveOrCreateVehicle(
      vehicles,
      get('vehicleId'),
      get('placas'),
      get('unidad'),
      get('combustible')
    );

    const rawMoneda = `${get('moneda')} ${rawImporteStr}`.toUpperCase();
    const moneda: CurrencyCode = /\bUSD\b|US\$|DOLAR/.test(rawMoneda) ? 'USD' : 'MXN';

    const sheetRow = i + 1;
    const rawId = get('id');
    const baseId = rawId
      ? sanitizeSheetId(rawId, `SH-FUL-R${sheetRow}`)
      : `SH-FUL-R${sheetRow}`;
    const id = seenIds.has(baseId) ? `${baseId}-${sheetRow}` : baseId;
    seenIds.add(id);

    fills.push({
      id,
      vehicleId: vehicle.id,
      fecha,
      odometro,
      litros: vehRound(litros, 2),
      importe: vehRound(importe, 2),
      moneda,
      estacion: get('estacion') || 'Estación registrada',
      ticket: get('ticket'),
      conductor: get('conductor') || 'Operaciones ISS',
      observaciones: get('observaciones'),
    });

    // If the spreadsheet uses a single combined Fuel + Mileage sheet (no separate Trips tab),
    // derive the trip record whenever odoInicio & odoFin (or km) are present on the row.
    if (extractDerivedTrips) {
      const explicitKm = parseSheetNumber(get('km'));
      const tripKm =
        explicitKm > 0
          ? vehRound(explicitKm, 1)
          : odoFin > odoInicio && odoInicio > 0
            ? vehRound(odoFin - odoInicio, 1)
            : 0;
      if (tripKm > 0) {
        const day = fecha.slice(0, 10);
        derivedTrips.push({
          id: `SH-TRP-F${sheetRow}`,
          vehicleId: vehicle.id,
          inicio: `${day}T08:00`,
          fin: fecha > `${day}T08:00` ? fecha : `${day}T18:00`,
          conductor: get('conductor') || 'Operaciones ISS',
          odoInicio: odoInicio > 0 ? odoInicio : Math.max(0, odometro - tripKm),
          odoFin: odoFin > 0 ? odoFin : odometro,
          km: tripKm,
          motivo: 'Recorrido registrado con carga de combustible',
          ruta: get('estacion'),
          observaciones: get('observaciones'),
        });
      }
    }
  }

  return { fills, vehicles, derivedTrips };
}

export function pickSuggestedSheets(sheetNames: string[]): {
  vesselsSheet: string;
  requirementsSheet: string;
  vehiclesSheet: string;
  tripsSheet: string;
  fuelSheet: string;
} {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

  const isFleetOrFuelSheet = (name: string) =>
    /vehic|flotilla|flota\s*vehic|unidad|autos|combus|gasolina|diesel|recarga|recorrido|viaje|^usos$|uso.*vehic|kilometraje/.test(
      norm(name)
    );

  const isHelperSheet = (name: string) =>
    /pegar|plantilla|dashboard|instruccion|catalog|config|ayuda/.test(norm(name));

  const vesselsSheet =
    sheetNames.find((name) => /control.*marit/.test(norm(name))) ||
    sheetNames.find(
      (name) => !isFleetOrFuelSheet(name) && /maritim|buques|barcos|flota|escalas/.test(norm(name))
    ) ||
    sheetNames.find((name) => !isFleetOrFuelSheet(name) && !isHelperSheet(name)) ||
    sheetNames[0] ||
    '';

  const nonVesselCandidates = sheetNames.filter((name) => name !== vesselsSheet);

  // Prioritized selection so "Registro General" ALWAYS wins over helper tabs like "Pegar Correo"
  const requirementsSheet =
    nonVesselCandidates.find((name) => /registro\s*general/.test(norm(name))) ||
    nonVesselCandidates.find(
      (name) =>
        !isHelperSheet(name) &&
        !isFleetOrFuelSheet(name) &&
        /requerimiento|pendiente|novedad/.test(norm(name))
    ) ||
    nonVesselCandidates.find(
      (name) => !isHelperSheet(name) && !isFleetOrFuelSheet(name) && /registro/.test(norm(name))
    ) ||
    nonVesselCandidates.find(
      (name) => !isHelperSheet(name) && !isFleetOrFuelSheet(name) && /correo/.test(norm(name))
    ) ||
    nonVesselCandidates.find((name) => !isHelperSheet(name) && !isFleetOrFuelSheet(name)) ||
    '';

  const fleetCandidates = sheetNames.filter(
    (name) => name !== vesselsSheet && name !== requirementsSheet && !isHelperSheet(name)
  );

  // 1) Fuel / Recargas tab (prioritize exact ISS_Cargas_Combustible)
  const fuelSheet =
    fleetCandidates.find((name) => /iss.*cargas.*combus|cargas.*combus/.test(norm(name))) ||
    fleetCandidates.find((name) =>
      /combus|recarga|gasolina|diesel|control.*combus|tickets/.test(norm(name))
    ) ||
    '';

  // 2) Trips / Usos / Recorridos tab (prioritize exact ISS_Usos_Vehiculares)
  const tripsSheet =
    fleetCandidates.find(
      (name) => name !== fuelSheet && /iss.*usos.*vehic|usos.*vehic/.test(norm(name))
    ) ||
    fleetCandidates.find(
      (name) =>
        name !== fuelSheet &&
        /uso.*vehic|^usos$|recorrido|viajes|bitacora.*vehic|kilometraje|salidas.*vehic/.test(
          norm(name)
        )
    ) ||
    '';

  // 3) Vehicles / Flotilla / Unidades tab (prioritize exact ISS_Vehiculos_Control)
  const vehiclesSheet =
    fleetCandidates.find(
      (name) =>
        name !== fuelSheet && name !== tripsSheet && /iss.*vehic.*control/.test(norm(name))
    ) ||
    fleetCandidates.find(
      (name) =>
        name !== fuelSheet &&
        name !== tripsSheet &&
        /vehic|flotilla|flota.*vehic|unidad|autos|parque/.test(norm(name))
    ) ||
    '';

  return { vesselsSheet, requirementsSheet, vehiclesSheet, tripsSheet, fuelSheet };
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
      cache: 'no-store',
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
      cache: 'no-store',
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
    suggestedVehiclesSheet: suggested.vehiclesSheet,
    suggestedTripsSheet: suggested.tripsSheet,
    suggestedFuelSheet: suggested.fuelSheet,
  };
}

export async function pullFromGoogleSheets(
  spreadsheetUrlOrId: string,
  accessToken: string,
  preferredSheets?: {
    vesselsSheetName?: string;
    requirementsSheetName?: string;
    vehiclesSheetName?: string;
    tripsSheetName?: string;
    fuelSheetName?: string;
  }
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

    let vehiclesSheetName =
      preferredSheets?.vehiclesSheetName &&
      meta.sheetNames.includes(preferredSheets.vehiclesSheetName)
        ? preferredSheets.vehiclesSheetName
        : meta.suggestedVehiclesSheet;

    let tripsSheetName =
      preferredSheets?.tripsSheetName && meta.sheetNames.includes(preferredSheets.tripsSheetName)
        ? preferredSheets.tripsSheetName
        : meta.suggestedTripsSheet;

    let fuelSheetName =
      preferredSheets?.fuelSheetName && meta.sheetNames.includes(preferredSheets.fuelSheetName)
        ? preferredSheets.fuelSheetName
        : meta.suggestedFuelSheet;

    // Fetch all known tabs in parallel (deduplicating sheet names)
    const sheetCache = new Map<string, string[][]>();
    const loadSheet = async (name: string): Promise<string[][]> => {
      if (!name) return [];
      const cached = sheetCache.get(name);
      if (cached) return cached;
      const vals = await fetchSheetValues(spreadsheetId, name, accessToken);
      sheetCache.set(name, vals);
      return vals;
    };

    const initialNames = Array.from(
      new Set(
        [
          vesselsSheetName,
          requirementsSheetName,
          vehiclesSheetName,
          tripsSheetName,
          fuelSheetName,
        ].filter(Boolean)
      )
    );
    await Promise.all(initialNames.map((n) => loadSheet(n)));

    const vesselValues = vesselsSheetName ? sheetCache.get(vesselsSheetName) || [] : [];
    const initialReqValues =
      requirementsSheetName && requirementsSheetName !== vesselsSheetName
        ? sheetCache.get(requirementsSheetName) || []
        : [];

    const vessels = parseVesselsFromSheetValues(vesselValues);
    const knownVesselNames = vessels.map((v) => v.buque);
    let activeReqValues = initialReqValues;
    let requirements = parseRequirementsFromSheetValues(activeReqValues, knownVesselNames);

    // If the selected requirements tab returned 0 rows and another suggested tab exists, auto-probe it
    if (
      requirements.length === 0 &&
      meta.suggestedRequirementsSheet &&
      meta.suggestedRequirementsSheet !== requirementsSheetName &&
      meta.suggestedRequirementsSheet !== vesselsSheetName
    ) {
      const fallbackValues = await loadSheet(meta.suggestedRequirementsSheet);
      const fallbackReqs = parseRequirementsFromSheetValues(fallbackValues, knownVesselNames);
      if (fallbackReqs.length > 0) {
        requirementsSheetName = meta.suggestedRequirementsSheet;
        activeReqValues = fallbackValues;
        requirements = fallbackReqs;
      }
    }

    const reqLayout = activeReqValues.length
      ? detectRequirementSheetLayout(activeReqValues)
      : null;
    const requirementsSheetHasColumns = {
      buque: reqLayout?.columns.buque !== undefined,
      puerto: reqLayout?.columns.puerto !== undefined,
      usuario: reqLayout?.columns.usuario !== undefined,
    };

    // Header-based auto-probing if any fleet/fuel tab was not detected by tab name alone
    if (!fuelSheetName || !vehiclesSheetName || !tripsSheetName) {
      const usedTabs = new Set(
        [
          vesselsSheetName,
          requirementsSheetName,
          vehiclesSheetName,
          tripsSheetName,
          fuelSheetName,
        ].filter(Boolean)
      );
      const probeCandidates = meta.sheetNames
        .filter(
          (name) =>
            !usedTabs.has(name) &&
            !/pegar|plantilla|dashboard|instruccion|ayuda/i.test(name)
        )
        .slice(0, 6);

      if (probeCandidates.length > 0) {
        await Promise.all(probeCandidates.map((n) => loadSheet(n)));
        for (const candidate of probeCandidates) {
          const vals = sheetCache.get(candidate) || [];
          if (!vals.length) continue;
          if (!fuelSheetName && detectFuelSheetLayout(vals)) {
            fuelSheetName = candidate;
            continue;
          }
          if (!tripsSheetName && detectTripSheetLayout(vals)) {
            tripsSheetName = candidate;
            continue;
          }
          if (!vehiclesSheetName && detectVehicleSheetLayout(vals)) {
            vehiclesSheetName = candidate;
          }
        }
      }
    }

    // Parse Vehicles -> Trips -> Fuel Fills (synthesizing missing vehicles automatically)
    let vehicles = vehiclesSheetName
      ? parseVehiclesFromSheetValues(sheetCache.get(vehiclesSheetName) || [])
      : [];

    let vehicleTrips: VehicleTrip[] = [];
    if (tripsSheetName) {
      const parsedTrips = parseTripsFromSheetValues(
        sheetCache.get(tripsSheetName) || [],
        vehicles
      );
      vehicleTrips = parsedTrips.trips;
      vehicles = parsedTrips.vehicles;
    }

    let fuelFills: FuelFill[] = [];
    if (fuelSheetName) {
      const parsedFills = parseFuelFillsFromSheetValues(
        sheetCache.get(fuelSheetName) || [],
        vehicles,
        vehicleTrips.length === 0
      );
      fuelFills = parsedFills.fills;
      vehicles = parsedFills.vehicles;
      if (vehicleTrips.length === 0 && parsedFills.derivedTrips.length > 0) {
        vehicleTrips = parsedFills.derivedTrips;
      }
    }

    return {
      ok: true,
      spreadsheetId,
      spreadsheetTitle: meta.title,
      availableSheets: meta.sheetNames,
      vesselsSheetName,
      requirementsSheetName,
      vehiclesSheetName,
      tripsSheetName,
      fuelSheetName,
      vessels,
      requirements,
      requirementsSheetHasColumns,
      vehicles,
      vehicleTrips,
      fuelFills,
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
