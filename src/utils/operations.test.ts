import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_OPERATIONAL_CONFIG } from '../data/seed.ts';
import {
  buildAutoHandoverSummary,
  buildHandoverShareText,
  detectRequirementSlaAlerts,
  getChecklistProgress,
  getEffectiveVesselChecklist,
} from './operations.ts';
import { computePdaVsFdaSummary, computeSubagentFee } from './finance.ts';
import type { PdaChargeItem, Requirement, ShiftHandover, Vessel } from '../types/iss.ts';

const baseVessel: Vessel = {
  id: 'VES-1',
  division: 'Charter Agent',
  buque: 'MV STD 38',
  puerto: 'Guaymas',
  terminal: 'Muelle 2',
  estatus: 'En tránsito',
  operacion: 'Descarga',
  cantidad: '9,060 MT',
  eta: '2026-12-03 08:00',
  etb: 'TBC',
  etd: 'TBC',
  job: 'JOB-100',
  daDesk: '',
  anticipo: '',
  imo: '',
  grt: '',
  loa: '',
  beam: '',
  sistemaActualizado: false,
  bitacora: '',
};

test('getEffectiveVesselChecklist initializes from editable division template and tracks progress', () => {
  const charterList = getEffectiveVesselChecklist(baseVessel, DEFAULT_OPERATIONAL_CONFIG);
  assert.equal(charterList.length, DEFAULT_OPERATIONAL_CONFIG.charterChecklistTemplate.length);
  assert.equal(getChecklistProgress(charterList).pct, 0);

  const husbandryList = getEffectiveVesselChecklist(
    { ...baseVessel, division: 'Husbandry Agent' },
    DEFAULT_OPERATIONAL_CONFIG
  );
  assert.equal(husbandryList.length, DEFAULT_OPERATIONAL_CONFIG.husbandryChecklistTemplate.length);

  charterList[0].done = true;
  assert.equal(getChecklistProgress(charterList).done, 1);
});

test('detectRequirementSlaAlerts flags open requirements exceeding SLA hours', () => {
  const now = new Date(2026, 11, 2, 18, 0, 0);
  const reqs: Requirement[] = [
    {
      id: 'R1',
      fecha: '2026-12-02 08:00',
      usuario: 'Operador',
      tipo: 'CREW CHANGE',
      buque: 'MV AFRICAN RAIL',
      puerto: 'Coatzacoalcos',
      asunto: 'Permiso INM pendiente',
      requerimiento: 'Solicitar shore pass',
      observaciones: '',
      estatus: 'EN PROCESO',
      fechaFin: '',
      tiempoRespuesta: '',
    },
    {
      id: 'R2',
      fecha: '2026-12-02 08:00',
      usuario: 'Operador',
      tipo: 'PDA',
      buque: 'MV STD 38',
      puerto: 'Guaymas',
      asunto: 'Actualizada recientemente',
      requerimiento: 'Enviar PDA',
      observaciones: '[02-Dic-2026 16:00] Enviada revisión al cliente',
      estatus: 'EN PROCESO',
      fechaFin: '',
      tiempoRespuesta: '',
    },
    {
      id: 'R3',
      fecha: '2026-12-01 08:00',
      usuario: 'Operador',
      tipo: 'PDA',
      buque: 'HYUNDAI DUBAI',
      puerto: 'Progreso',
      asunto: 'Cerrado',
      requerimiento: 'Listo',
      observaciones: '',
      estatus: 'FINALIZADO',
      fechaFin: '2026-12-01 10:00',
      tiempoRespuesta: '2 hrs 0 min',
    },
  ];

  const alerts = detectRequirementSlaAlerts(reqs, 6, now);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].reqId, 'R1');
  assert.equal(alerts[0].horasSinAvance, 10);
});

test('buildAutoHandoverSummary and buildHandoverShareText include operational state and notes', () => {
  const now = new Date(2026, 11, 2, 10, 0, 0);
  const summary = buildAutoHandoverSummary([baseVessel], [], DEFAULT_OPERATIONAL_CONFIG, now);
  assert.match(summary, /Buques activos: 1/);

  const handover: ShiftHandover = {
    id: 'HO-1',
    fecha: '2026-12-02',
    turno: 'Matutino',
    creadoPor: 'Ana',
    resumenAuto: summary,
    notas: [
      {
        id: 'N1',
        texto: 'Confirmar lancha 14:00',
        autor: 'Ana',
        creadoEn: '10:05',
        prioridad: 'urgente',
      },
    ],
  };

  const text = buildHandoverShareText(handover, DEFAULT_OPERATIONAL_CONFIG.handoverFixedBlocks);
  assert.match(text, /ENTREGA DE TURNO/);
  assert.match(text, /\[URGENTE\] Confirmar lancha 14:00/);
});

test('computeSubagentFee and computePdaVsFdaSummary compute exact variances', () => {
  assert.equal(computeSubagentFee(3500, 'PORCENTAJE', 0, 20), 700);
  assert.equal(computeSubagentFee(3500, 'FIJO', 450, 20), 450);

  const cargos: PdaChargeItem[] = [
    {
      id: 'C1',
      categoria: 'PORT_CREW',
      concepto: 'Port Dues',
      remarks: '',
      montoPda: 1000,
      montoFda: 1150,
      verificado: true,
      notaCambio: 'Ajuste tarifa portuaria',
    },
    {
      id: 'C2',
      categoria: 'AGENCY',
      concepto: 'Agency Fee',
      remarks: '',
      montoPda: 500,
      montoFda: 500,
      verificado: true,
      notaCambio: '',
    },
    {
      id: 'C3',
      categoria: 'PORT_CREW',
      concepto: 'Lancha extra',
      remarks: '',
      montoPda: 0,
      montoFda: 200,
      verificado: false,
      notaCambio: 'Viaje adicional nocturno',
      esNuevoFda: true,
    },
  ];

  const summary = computePdaVsFdaSummary(cargos);
  assert.equal(summary.totalPda, 1500);
  assert.equal(summary.totalFda, 1850);
  assert.equal(summary.diffTotal, 350);
  assert.equal(summary.verifiedCount, 2);
  assert.equal(summary.modifiedCount, 1);
  assert.equal(summary.addedCount, 1);
});
