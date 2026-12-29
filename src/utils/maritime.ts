import type { CharterTimingSummary, Vessel, VesselAlert, VesselStatus } from '../types/iss.ts';

const MESES_MAP: Record<string, number> = {
  ENE: 0, JAN: 0,
  FEB: 1,
  MAR: 2,
  ABR: 3, APR: 3,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AGO: 7, AUG: 7,
  SEP: 8, SET: 8,
  OCT: 9,
  NOV: 10,
  DIC: 11, DEC: 11,
};

const MESES_LABEL = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function formatBitacoraStamp(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mon = MESES_LABEL[date.getMonth()];
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `[${dd}-${mon}-${yyyy} ${hh}:${mm}]`;
}

export function parseBitacoraDate(stamp: string): Date | null {
  const match = stamp.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const mon = MESES_MAP[match[2].toUpperCase()];
  const year = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (mon === undefined) return null;
  const d = new Date(year, mon, day, hour, minute, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDurationHours(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const totalMinutes = Math.round(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) {
    return `${days}d ${hours}h ${mins}m`;
  }
  return `${hours}h ${mins}m`;
}

export function formatResponseDuration(startIso: string, endDate: Date = new Date()): string {
  const start = parseMaritimeDateTime(startIso);
  if (!start) return '';
  const diffMs = Math.max(0, endDate.getTime() - start.getTime());
  const totalMins = Math.round(diffMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hrs} hrs ${mins} min`;
}

export function parseMaritimeDateTime(raw: string): Date | null {
  const s = String(raw || '').trim();
  if (!s || /^TBC$/i.test(s) || s === '—' || s === '-') return null;
  // Support YYYY-MM-DD HH:mm or YYYY-MM-DDTHH:mm or YYYY-MM-DD
  const isoLike = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (isoLike) {
    const [, y, m, d, hh = '00', mm = '00'] = isoLike;
    const dt = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const bit = parseBitacoraDate(s.replace(/^\[|\]$/g, ''));
  if (bit) return bit;
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const VESSEL_STAGES: VesselStatus[] = [
  'Nominado',
  'En tránsito',
  'Arribado',
  'Fondeado',
  'Atracado',
  'Zarpó',
];

export function getVesselStageIndex(status: VesselStatus): number {
  const idx = VESSEL_STAGES.indexOf(status);
  return idx >= 0 ? idx + 1 : 1;
}

export function getVesselStatusColor(status: VesselStatus): {
  text: string;
  bar: string;
} {
  switch (status) {
    case 'Nominado':
      return { text: 'text-[#6e6e73]', bar: 'bg-[#6e6e73]' };
    case 'En tránsito':
      return { text: 'text-[#0071e3]', bar: 'bg-[#0071e3]' };
    case 'Arribado':
      return { text: 'text-[#0284c7]', bar: 'bg-[#0284c7]' };
    case 'Fondeado':
      return { text: 'text-[#b45309]', bar: 'bg-[#b45309]' };
    case 'Atracado':
      return { text: 'text-[#15803d]', bar: 'bg-[#15803d]' };
    case 'Zarpó':
      return { text: 'text-[#1d1d1f]', bar: 'bg-[#1d1d1f]' };
  }
}

export function normalizeVesselStatus(raw: string): VesselStatus {
  const norm = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (norm.includes('NOMIN')) return 'Nominado';
  if (norm.includes('ATRAC') || norm.includes('BERTH')) return 'Atracado';
  if (norm.includes('FOND')) return 'Fondeado';
  if (norm.includes('ARRIB')) return 'Arribado';
  if (norm.includes('ZARP') || norm.includes('SAILED')) return 'Zarpó';
  return 'En tránsito';
}

interface BitacoraEvent {
  date: Date;
  text: string;
  norm: string;
}

export function parseBitacoraEvents(bitacora: string): BitacoraEvent[] {
  if (!bitacora) return [];
  const lines = bitacora.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const events: BitacoraEvent[] = [];
  for (const line of lines) {
    const m = line.match(/^\[([^\]]+)\]\s*(.+)$/);
    if (!m) continue;
    const dt = parseBitacoraDate(m[1].trim());
    if (!dt) continue;
    const text = m[2].trim();
    const norm = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
    events.push({ date: dt, text, norm });
  }
  return events.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/**
 * Calculates Charter Agent operational durations directly from bitácora timestamps:
 * - Tiempo de Tránsito: En tránsito -> Fondeado / Arribado / Atracado
 * - Tiempo de Espera: Fondeado -> primer Atraque/Arribado
 * - 1er, 2do, ... Atraque: Atracado/Arribado -> Zarpó (or next Fondeado / now if currently berthed)
 */
export function calculateCharterTimings(
  bitacora: string,
  currentStatus: VesselStatus,
  now: Date = new Date()
): CharterTimingSummary {
  const events = parseBitacoraEvents(bitacora);
  if (events.length === 0) {
    return { transito: 'Sin registro', espera: 'Sin registro', atraques: [] };
  }

  let firstTransito: Date | null = null;
  let firstFondeado: Date | null = null;
  let firstArribado: Date | null = null;
  const atraques: Array<{ label: string; duracion: string }> = [];
  let berthStart: Date | null = null;

  for (const ev of events) {
    const isTransito = /\bTRANSITO\b/.test(ev.norm);
    const isFondeado = /\bFONDEADO\b|\bFONDEO\b/.test(ev.norm);
    const isArribado = /\bARRIBADO\b|\bATRACADO\b|\bATRAQUE\b/.test(ev.norm);
    const isZarpado = /\bZARPADO\b|\bZARPO\b|\bZARPE\b|\bDESATRAQUE\b/.test(ev.norm);

    if (isTransito && !firstTransito) {
      firstTransito = ev.date;
    }
    if (isFondeado) {
      if (!firstFondeado) firstFondeado = ev.date;
      if (berthStart) {
        atraques.push({
          label: formatOrdinalAtraque(atraques.length + 1),
          duracion: formatDurationHours(ev.date.getTime() - berthStart.getTime()),
        });
        berthStart = null;
      }
    }
    if (isArribado) {
      if (!firstArribado) firstArribado = ev.date;
      if (!berthStart) berthStart = ev.date;
    }
    if (isZarpado && berthStart) {
      atraques.push({
        label: formatOrdinalAtraque(atraques.length + 1),
        duracion: formatDurationHours(ev.date.getTime() - berthStart.getTime()),
      });
      berthStart = null;
    }
  }

  if (berthStart && (currentStatus === 'Atracado' || currentStatus === 'Arribado')) {
    atraques.push({
      label: formatOrdinalAtraque(atraques.length + 1) + ' (en curso)',
      duracion: formatDurationHours(Math.max(0, now.getTime() - berthStart.getTime())),
    });
  }

  let transito = 'Sin registro';
  if (firstTransito) {
    const endTransito =
      firstFondeado || firstArribado || (currentStatus === 'En tránsito' ? now : null);
    if (endTransito && endTransito.getTime() >= firstTransito.getTime()) {
      transito = formatDurationHours(endTransito.getTime() - firstTransito.getTime());
    }
  }

  let espera = 'Sin espera';
  if (firstFondeado) {
    const endEspera = firstArribado || (currentStatus === 'Fondeado' ? now : null);
    if (endEspera && endEspera.getTime() >= firstFondeado.getTime()) {
      espera = formatDurationHours(endEspera.getTime() - firstFondeado.getTime());
    }
  }

  return { transito, espera, atraques };
}

function formatOrdinalAtraque(n: number): string {
  if (n === 1) return '1er Atraque';
  if (n === 2) return '2do Atraque';
  if (n === 3) return '3er Atraque';
  return `${n}to Atraque`;
}

/**
 * Operational alerts mirroring Control Marítimo email trigger logic:
 * Active vessels (estatus !== Zarpó && !sistemaActualizado):
 * - Overdue ETA / ETB / ETD
 * - Within <= 36 hours
 * - Pending TBC
 */
export function detectOperationalAlerts(
  vessels: Vessel[],
  now: Date = new Date(),
  windowHours = 36
): VesselAlert[] {
  const alerts: VesselAlert[] = [];
  const safeWindow = Number.isFinite(windowHours) && windowHours > 0 ? windowHours : 36;
  const thresholdMs = safeWindow * 60 * 60 * 1000;

  for (const v of vessels) {
    if (v.estatus === 'Zarpó' || v.sistemaActualizado) continue;

    const checks: Array<{ campo: 'ETA' | 'ETB' | 'ETD'; valor: string; activeFor: VesselStatus[] }> = [
      { campo: 'ETA', valor: v.eta, activeFor: ['Nominado', 'En tránsito'] },
      { campo: 'ETB', valor: v.etb, activeFor: ['Nominado', 'En tránsito', 'Arribado', 'Fondeado'] },
      { campo: 'ETD', valor: v.etd, activeFor: ['Arribado', 'Fondeado', 'Atracado'] },
    ];

    for (const check of checks) {
      if (!check.activeFor.includes(v.estatus)) continue;
      const raw = String(check.valor || '').trim();
      if (!raw || /^TBC$/i.test(raw)) {
        alerts.push({
          vesselId: v.id,
          buque: v.buque,
          puerto: v.puerto,
          division: v.division,
          campo: check.campo,
          valor: raw || 'TBC',
          nivel: 'tbc',
          mensaje: `${check.campo} pendiente por confirmar (TBC)`,
        });
        continue;
      }

      const dt = parseMaritimeDateTime(raw);
      if (!dt) continue;
      const diffMs = dt.getTime() - now.getTime();
      if (diffMs < 0) {
        const hrsAgo = Math.max(1, Math.round(Math.abs(diffMs) / 3600000));
        alerts.push({
          vesselId: v.id,
          buque: v.buque,
          puerto: v.puerto,
          division: v.division,
          campo: check.campo,
          valor: raw,
          nivel: 'vencido',
          mensaje: `${check.campo} vencido hace ${hrsAgo} h`,
        });
      } else if (diffMs <= thresholdMs) {
        const hrsLeft = Math.max(1, Math.round(diffMs / 3600000));
        alerts.push({
          vesselId: v.id,
          buque: v.buque,
          puerto: v.puerto,
          division: v.division,
          campo: check.campo,
          valor: raw,
          nivel: 'proximo',
          mensaje: `${check.campo} en ${hrsLeft} h`,
        });
      }
    }
  }

  const order = { vencido: 0, proximo: 1, tbc: 2 };
  return alerts.sort((a, b) => order[a.nivel] - order[b.nivel]);
}

export function normalizeRequirementCategory(raw: string): string {
  const s = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (!s) return 'GENERAL';
  if (s.includes('CREW')) return 'CREW CHANGE';
  if (s.includes('SPARE') || s.includes('REPUESTO')) return 'SPARE PARTS';
  if (s.includes('MEDIC') || s.includes('DOCTOR') || s.includes('FIT')) return 'ASISTENCIA MÉDICA';
  if (s.includes('PDA') || s.includes('PROFORMA')) return 'PDA';
  if (s.includes('LPA')) return 'LPA';
  if (s.includes('NOMINA')) return 'NOMINACIÓN';
  if (s.includes('BUNKER') || s.includes('BARCAZA')) return 'BUNKERING';
  if (s.includes('INFO')) return 'INFORMACIÓN';
  return s;
}
