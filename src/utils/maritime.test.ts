import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VESSEL_STAGES,
  calculateCharterTimings,
  detectOperationalAlerts,
  formatResponseDuration,
  getVesselStageIndex,
  normalizeVesselStatus,
} from './maritime.ts';
import type { Vessel } from '../types/iss.ts';

test('VESSEL_STAGES follows exact 6-stage operational order and normalizes legacy statuses', () => {
  assert.deepEqual(VESSEL_STAGES, [
    'Nominado',
    'En tránsito',
    'Arribado',
    'Fondeado',
    'Atracado',
    'Zarpó',
  ]);
  assert.equal(normalizeVesselStatus('Nominado'), 'Nominado');
  assert.equal(normalizeVesselStatus('Tránsito'), 'En tránsito');
  assert.equal(normalizeVesselStatus('Arribado'), 'Arribado');
  assert.equal(normalizeVesselStatus('Fondeado'), 'Fondeado');
  assert.equal(normalizeVesselStatus('Atracado'), 'Atracado');
  assert.equal(normalizeVesselStatus('Zarpado'), 'Zarpó');
  assert.equal(getVesselStageIndex('Atracado'), 5);
  assert.equal(getVesselStageIndex('Zarpó'), 6);
});

test('calculateCharterTimings computes transit, waiting, and multiple berths from bitacora', () => {
  const bitacora = [
    '[28-Nov-2026 08:00] Estatus cambiado a En tránsito rumbo a Coatzacoalcos',
    '[29-Nov-2026 14:00] Estatus cambiado a Fondeado en zona de fondeo norte',
    '[30-Nov-2026 06:00] Estatus cambiado a Atracado en Muelle 4 Pajaritos',
    '[01-Dic-2026 06:00] Estatus cambiado a Fondeado por cambio de muelle',
    '[01-Dic-2026 12:00] Estatus cambiado a Atracado en Muelle 7 Pajaritos',
    '[02-Dic-2026 00:00] Estatus cambiado a Zarpó rumbo a Houston',
  ].join('\n');

  const res = calculateCharterTimings(bitacora, 'Zarpó', new Date(2026, 11, 2, 9, 0));
  assert.equal(res.transito, '1d 6h 0m');
  assert.equal(res.espera, '16h 0m');
  assert.equal(res.atraques.length, 2);
  assert.equal(res.atraques[0].label, '1er Atraque');
  assert.equal(res.atraques[0].duracion, '1d 0h 0m');
  assert.equal(res.atraques[1].label, '2do Atraque');
  assert.equal(res.atraques[1].duracion, '12h 0m');
});

test('detectOperationalAlerts flags overdue, <=36h upcoming, and TBC, skipping Zarpó and sistemaActualizado', () => {
  const now = new Date(2026, 11, 2, 10, 0);
  const base: Vessel = {
    id: 'V-1',
    division: 'Charter Agent',
    buque: 'MT PIS BALI',
    puerto: 'Coatzacoalcos',
    terminal: 'Pajaritos',
    estatus: 'En tránsito',
    operacion: 'Descarga Diésel',
    cantidad: '38,000 MT',
    eta: '2026-12-02 06:00', // overdue 4h
    etb: '2026-12-03 08:00', // upcoming 22h
    etd: 'TBC',
    job: 'JOB-26114',
    daDesk: 'DA-9910',
    anticipo: 'Recibido',
    imo: '9721455',
    grt: '29,500',
    loa: '183 m',
    beam: '32 m',
    sistemaActualizado: false,
    bitacora: '',
  };

  const vessels: Vessel[] = [
    base,
    { ...base, id: 'V-2', buque: 'MV UPDATED', sistemaActualizado: true },
    { ...base, id: 'V-3', buque: 'MV SAILED', estatus: 'Zarpó' },
    { ...base, id: 'V-4', buque: 'MV TBC TEST', estatus: 'Fondeado', etb: 'TBC', etd: '2026-12-10 12:00' },
  ];

  const alerts = detectOperationalAlerts(vessels, now);
  assert.equal(alerts.length, 3);
  assert.equal(alerts[0].nivel, 'vencido');
  assert.equal(alerts[0].campo, 'ETA');
  assert.equal(alerts[1].nivel, 'proximo');
  assert.equal(alerts[1].campo, 'ETB');
  assert.equal(alerts[2].nivel, 'tbc');
  assert.equal(alerts[2].buque, 'MV TBC TEST');
});

test('formatResponseDuration formats elapsed hours and minutes', () => {
  const result = formatResponseDuration('2026-12-01 08:15', new Date(2026, 11, 1, 11, 45));
  assert.equal(result, '3 hrs 30 min');
});
