import type {
  AgencyDivision,
  FinanceMovement,
  FinanceService,
  FleetVehicle,
  FuelFill,
  Requirement,
  VehicleTrip,
  Vessel,
} from '../types/iss.ts';
import { normalizeVesselStatus } from './maritime.ts';

export type SheetsWriteAction =
  | 'upsertVessel'
  | 'upsertRequirement'
  | 'pasteEmail'
  | 'saveFinanceService'
  | 'addFinanceMovement'
  | 'annulFinanceMovement'
  | 'classifyFinanceMovement'
  | 'saveVehicleRecord';

export interface SheetsPullSuccess {
  ok: true;
  vessels: Vessel[];
  requirements: Requirement[];
  financeServices?: FinanceService[];
  financeMovements?: FinanceMovement[];
  vehicles?: FleetVehicle[];
  vehicleTrips?: VehicleTrip[];
  fuelFills?: FuelFill[];
  serverTime: string;
}

export interface SheetsPullFailure {
  ok: false;
  reason: 'invalid_url' | 'needs_bridge' | 'network' | 'error';
  message: string;
}

export type SheetsPullResult = SheetsPullSuccess | SheetsPullFailure;

export interface SheetsPushResult {
  ok: boolean;
  row?: number;
  needsBridge?: boolean;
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
];

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.includes('/macros/s/')
    );
  } catch {
    return false;
  }
}

export function normalizeSheetDate(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback;
  const raw = String(value).trim();
  if (!raw) return fallback;
  if (/^tbc$/i.test(raw)) return 'TBC';

  // Already YYYY-MM-DD HH:mm
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}$/.test(raw)) {
    return raw;
  }

  // ISO timestamp from Apps Script JSON.stringify(Date)
  const date = new Date(raw);
  if (!Number.isNaN(date.getTime())) {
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
  const lower = text.toLowerCase();
  for (const port of KNOWN_PORTS) {
    const normalizedPort = port
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const normalizedText = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (normalizedText.includes(normalizedPort)) {
      return port;
    }
  }
  return 'México';
}

export function detectVesselFromText(text: string): string {
  const match = text.match(
    /\b((?:M\/?T|M\/?V|S\/?S)\s+[A-Z0-9][A-Z0-9\s-]{1,36}?)(?=\s+(?:AT|IN|EN|PARA|FROM|TO|FOR|ON|BY|DEL|DE|PORT|PUERTO)\b|[\/,\.\-\(\)\n]|$)/i
  );
  if (match) {
    return match[1].trim().replace(/\s+/g, ' ').toUpperCase();
  }
  return 'Por asignar';
}

export function mapSheetBarcoToVessel(raw: Record<string, unknown>, index: number): Vessel {
  const sheetRow = Number(raw.sheetRow || index + 2);
  const buque = String(raw.buque || '').trim();
  const job = String(raw.job || '').trim();
  const sistemaRaw = raw.sistema;
  const sistemaActualizado =
    sistemaRaw === true || String(sistemaRaw || '').toUpperCase() === 'TRUE' || String(sistemaRaw || '').toUpperCase() === 'VERDADERO';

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
  index: number
): Requirement {
  const sheetRow = Number(raw.sheetRow || index + 2);
  const statusStr = String(raw.status ?? raw.estatus ?? 'EN PROCESO').toUpperCase();
  const estatus: 'EN PROCESO' | 'FINALIZADO' = /FINALIZADO|ATENDIDO|CERRADO/.test(statusStr)
    ? 'FINALIZADO'
    : 'EN PROCESO';

  const asunto = String(raw.asunto || '').trim();
  const requerimiento = String(raw.requerimiento || '').trim();
  const combined = `${asunto} ${requerimiento}`;
  const buque = String(raw.buque || '').trim() || detectVesselFromText(combined);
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

function buildApiGetUrl(scriptUrl: string, action: string): string {
  const url = new URL(scriptUrl.trim());
  url.searchParams.set('api', '1');
  url.searchParams.set('action', action);
  url.searchParams.set('_t', String(Date.now()));
  return url.toString();
}

export async function pullFromGoogleSheets(scriptUrl: string): Promise<SheetsPullResult> {
  if (!isValidAppsScriptUrl(scriptUrl)) {
    return {
      ok: false,
      reason: 'invalid_url',
      message: 'La URL de Apps Script no es válida (debe iniciar con https://script.google.com/macros/s/...).',
    };
  }

  try {
    const response = await fetch(buildApiGetUrl(scriptUrl, 'getAll'), {
      method: 'GET',
      redirect: 'follow',
    });

    const text = await response.text();
    const trimmed = text.trim();

    if (trimmed.startsWith('<') || trimmed.toLowerCase().startsWith('<!doctype')) {
      return {
        ok: false,
        reason: 'needs_bridge',
        message:
          'El Apps Script actual devuelve HTML en lugar de JSON. Agrega el módulo ApiBridgeISS.gs y publica una nueva versión para activar el enlace bidireccional.',
      };
    }

    const parsed = JSON.parse(trimmed) as {
      ok?: boolean;
      error?: string;
      serverTime?: string;
      barcos?: Record<string, unknown>[];
      pendientes?: Record<string, unknown>[];
      finanzas?: { servicios?: FinanceService[]; movimientos?: FinanceMovement[] } | null;
      combustible?: {
        vehicles?: FleetVehicle[];
        trips?: VehicleTrip[];
        fills?: FuelFill[];
      } | null;
    };

    if (!parsed.ok) {
      return {
        ok: false,
        reason: 'error',
        message: parsed.error || 'Google Sheets devolvió un error al consultar datos.',
      };
    }

    const vessels = Array.isArray(parsed.barcos)
      ? parsed.barcos.map((b, idx) => mapSheetBarcoToVessel(b, idx))
      : [];
    const requirements = Array.isArray(parsed.pendientes)
      ? parsed.pendientes.map((p, idx) => mapSheetPendienteToRequirement(p, idx))
      : [];

    const result: SheetsPullSuccess = {
      ok: true,
      vessels,
      requirements,
      serverTime: parsed.serverTime || new Date().toISOString(),
    };

    if (parsed.finanzas && Array.isArray(parsed.finanzas.servicios)) {
      result.financeServices = parsed.finanzas.servicios;
    }
    if (parsed.finanzas && Array.isArray(parsed.finanzas.movimientos)) {
      result.financeMovements = parsed.finanzas.movimientos;
    }
    if (parsed.combustible && Array.isArray(parsed.combustible.vehicles)) {
      result.vehicles = parsed.combustible.vehicles;
    }
    if (parsed.combustible && Array.isArray(parsed.combustible.trips)) {
      result.vehicleTrips = parsed.combustible.trips;
    }
    if (parsed.combustible && Array.isArray(parsed.combustible.fills)) {
      result.fuelFills = parsed.combustible.fills;
    }

    return result;
  } catch (err) {
    return {
      ok: false,
      reason: 'network',
      message:
        err instanceof Error
          ? `No se pudo conectar con Google Sheets (${err.message}). Verifica que la implementación web tenga acceso "Cualquier usuario".`
          : 'Error de red al conectar con Google Sheets.',
    };
  }
}

export async function pushToGoogleSheets(
  scriptUrl: string,
  action: SheetsWriteAction,
  payload: Record<string, unknown>
): Promise<SheetsPushResult> {
  if (!isValidAppsScriptUrl(scriptUrl)) {
    return {
      ok: false,
      message: 'URL de Apps Script no configurada.',
    };
  }

  try {
    // Use text/plain to avoid CORS preflight (OPTIONS) which Google Apps Script does not support
    const response = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      redirect: 'follow',
      body: JSON.stringify({ action, ...payload }),
    });

    const text = await response.text();
    const trimmed = text.trim();

    if (trimmed.startsWith('<') || trimmed.toLowerCase().startsWith('<!doctype')) {
      return {
        ok: false,
        needsBridge: true,
        message: 'Agrega ApiBridgeISS.gs en Apps Script y publica una nueva versión para guardar cambios en Google Sheets.',
      };
    }

    const parsed = JSON.parse(trimmed) as { ok?: boolean; row?: number; error?: string };
    if (!parsed.ok) {
      return {
        ok: false,
        message: parsed.error || 'Google Sheets rechazó la actualización.',
      };
    }

    return {
      ok: true,
      row: parsed.row,
      message: parsed.row
        ? `Sincronizado en Google Sheets (fila ${parsed.row}).`
        : 'Sincronizado en Google Sheets.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Error al enviar a Google Sheets: ${err.message}`
          : 'Error de conexión al guardar en Google Sheets.',
    };
  }
}
