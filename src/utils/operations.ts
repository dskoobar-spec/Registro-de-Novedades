import type {
  OperationalConfig,
  Requirement,
  ShiftHandover,
  Vessel,
  VesselChecklistItem,
} from '../types/iss.ts';
import {
  detectOperationalAlerts,
  parseBitacoraDate,
  parseMaritimeDateTime,
} from './maritime.ts';

export interface RequirementSlaAlert {
  reqId: string;
  asunto: string;
  buque: string;
  puerto: string;
  tipo: string;
  horasSinAvance: number;
  tieneObservaciones: boolean;
  ultimoEventoTexto: string;
}

/**
 * Returns the effective checklist for a vessel:
 * - If the vessel already has checklist items saved, returns them directly.
 * - Otherwise initializes from the editable division template in OperationalConfig.
 */
export function getEffectiveVesselChecklist(
  vessel: Vessel,
  config: OperationalConfig
): VesselChecklistItem[] {
  if (Array.isArray(vessel.checklist) && vessel.checklist.length > 0) {
    return vessel.checklist;
  }
  const template =
    vessel.division === 'Husbandry Agent'
      ? config.husbandryChecklistTemplate
      : config.charterChecklistTemplate;

  return template.map((label, idx) => ({
    id: `CHK-${vessel.division === 'Husbandry Agent' ? 'H' : 'C'}-${idx + 1}`,
    label,
    done: false,
    esPersonalizado: false,
  }));
}

export function getChecklistProgress(items: VesselChecklistItem[]): {
  done: number;
  total: number;
  pct: number;
} {
  const total = items.length;
  const done = items.filter((it) => it.done).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return { done, total, pct };
}

/**
 * Finds the timestamp of the latest observation line in a requirement,
 * or falls back to the requirement's creation timestamp (`fecha`).
 */
export function getRequirementLastActivityDate(req: Requirement): {
  date: Date | null;
  hasObservations: boolean;
} {
  const lines = String(req.observaciones || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let latestObsDate: Date | null = null;
  for (const line of lines) {
    const match = line.match(/^\[([^\]]+)\]/);
    if (!match) continue;
    const dt =
      parseBitacoraDate(match[1].trim()) ||
      parseMaritimeDateTime(match[1].trim());
    if (dt && (!latestObsDate || dt.getTime() > latestObsDate.getTime())) {
      latestObsDate = dt;
    }
  }

  if (latestObsDate) {
    return { date: latestObsDate, hasObservations: true };
  }
  return {
    date: parseMaritimeDateTime(req.fecha),
    hasObservations: lines.length > 0,
  };
}

/**
 * Detects open requirements that have exceeded `slaHours` without a logged update/observation.
 */
export function detectRequirementSlaAlerts(
  requirements: Requirement[],
  slaHours = 6,
  now: Date = new Date()
): RequirementSlaAlert[] {
  const safeSla = Number.isFinite(slaHours) && slaHours > 0 ? slaHours : 6;
  const alerts: RequirementSlaAlert[] = [];

  for (const req of requirements) {
    if (req.estatus === 'FINALIZADO') continue;
    const { date, hasObservations } = getRequirementLastActivityDate(req);
    if (!date) continue;
    const diffMs = now.getTime() - date.getTime();
    const hours = Math.floor(diffMs / 3600000);
    if (hours >= safeSla) {
      alerts.push({
        reqId: req.id,
        asunto: req.asunto,
        buque: req.buque || 'Por asignar',
        puerto: req.puerto || 'México',
        tipo: req.tipo || 'OPERACIONES',
        horasSinAvance: hours,
        tieneObservaciones: hasObservations,
        ultimoEventoTexto: hasObservations
          ? `Última nota hace ${hours} h`
          : `Sin observaciones desde hace ${hours} h`,
      });
    }
  }

  return alerts.sort((a, b) => b.horasSinAvance - a.horasSinAvance);
}

/**
 * Generates an automatic operational snapshot summary for a new Shift Handover.
 */
export function buildAutoHandoverSummary(
  vessels: Vessel[],
  requirements: Requirement[],
  config: OperationalConfig,
  now: Date = new Date()
): string {
  const activeVessels = vessels.filter((v) => v.estatus !== 'Zarpó');
  const vesselAlerts = detectOperationalAlerts(vessels, now, config.vesselAlertWindowHours);
  const openReqs = requirements.filter((r) => r.estatus === 'EN PROCESO');
  const slaAlerts = detectRequirementSlaAlerts(requirements, config.slaRequirementHours, now);

  const lines: string[] = [
    `• Buques activos: ${activeVessels.length} (${vesselAlerts.length} alertas en ventana de ${config.vesselAlertWindowHours} h / TBC).`,
    `• Requerimientos abiertos: ${openReqs.length} (${slaAlerts.length} superan ${config.slaRequirementHours} h sin avance).`,
  ];

  const topVessels = activeVessels.slice(0, 4);
  if (topVessels.length > 0) {
    lines.push(
      `• Escalas clave: ${topVessels
        .map((v) => `${v.buque} (${v.puerto} · ${v.estatus})`)
        .join(' | ')}.`
    );
  }
  return lines.join('\n');
}

/**
 * Builds a clean copy-ready handover message for WhatsApp / Microsoft Teams.
 */
export function buildHandoverShareText(
  handover: ShiftHandover,
  fixedBlocks: string[]
): string {
  const lines: string[] = [
    `*ENTREGA DE TURNO — ISS MARINE*`,
    `Fecha: ${handover.fecha} · Turno: ${handover.turno}`,
    `Entrega: ${handover.creadoPor}`,
    handover.confirmadoPor
      ? `Recibido por: ${handover.confirmadoPor} (${handover.confirmadoEn || ''})`
      : `Estado: Pendiente de recepción`,
    '',
    '*RESUMEN OPERATIVO*',
    handover.resumenAuto || 'Sin resumen automático.',
  ];

  if (handover.notas.length > 0) {
    lines.push('', '*PENDIENTES Y NOTAS DEL TURNO*');
    for (const note of handover.notas) {
      const prefix = note.prioridad === 'urgente' ? '[URGENTE] ' : '';
      const check = note.resuelto ? '✓ ' : '• ';
      lines.push(`${check}${prefix}${note.texto} — ${note.autor}`);
    }
  }

  if (fixedBlocks.length > 0) {
    lines.push('', '*PUNTOS FIJOS DE VERIFICACIÓN*');
    for (const block of fixedBlocks) {
      lines.push(`- ${block}`);
    }
  }

  return lines.join('\n');
}
