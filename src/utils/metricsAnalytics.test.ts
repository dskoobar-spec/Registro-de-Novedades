import test from 'node:test';
import assert from 'node:assert/strict';
import type { Requirement } from '../types/iss.ts';
import {
  computeRequestTypeRecurrence,
  computeRequirementPortActivity,
  normalizePortDisplayName,
} from './metricsAnalytics.ts';

test('normalizePortDisplayName unifies Mexican port casing, accents, and terminals', () => {
  assert.equal(normalizePortDisplayName('pajaritos'), 'Coatzacoalcos');
  assert.equal(normalizePortDisplayName('lazaro cardenas'), 'Lázaro Cárdenas');
  assert.equal(normalizePortDisplayName('Manzanillo, Col.'), 'Manzanillo');
  assert.equal(normalizePortDisplayName(''), 'Por confirmar');
});

test('computeRequirementPortActivity includes only ports mentioned in requirements and excludes placeholders', () => {
  const requirements: Requirement[] = [
    {
      id: 'r1',
      fecha: '2026-12-02 09:00',
      usuario: 'Ops',
      tipo: 'CREW CHANGE',
      buque: 'ATLANTIC LARCH',
      puerto: 'Manzanillo',
      asunto: 'Relevo',
      requerimiento: '4 ON / 3 OFF',
      observaciones: '',
      estatus: 'EN PROCESO',
      fechaFin: '',
      tiempoRespuesta: '',
    },
    {
      id: 'r2',
      fecha: '2026-12-02 10:00',
      usuario: 'Ops',
      tipo: 'CREW CHANGE',
      buque: 'ATLANTIC LARCH',
      puerto: 'Manzanillo',
      asunto: 'Hotel',
      requerimiento: 'Hotel relevo',
      observaciones: '',
      estatus: 'FINALIZADO',
      fechaFin: '2026-12-02 11:00',
      tiempoRespuesta: '1 h',
    },
    {
      id: 'r3',
      fecha: '2026-11-15 10:00',
      usuario: 'Ops',
      tipo: 'PDA',
      buque: 'STENA IMPERATIVE',
      puerto: 'Pajaritos',
      asunto: 'PDA',
      requerimiento: 'Proforma',
      observaciones: '',
      estatus: 'FINALIZADO',
      fechaFin: '2026-11-15 12:00',
      tiempoRespuesta: '2 h',
    },
    {
      id: 'r4',
      fecha: '2026-12-03 10:00',
      usuario: 'Ops',
      tipo: 'INFORMACIÓN',
      buque: 'POR DEFINIR',
      puerto: 'Por confirmar',
      asunto: 'Consulta general',
      requerimiento: 'Consulta',
      observaciones: '',
      estatus: 'EN PROCESO',
      fechaFin: '',
      tiempoRespuesta: '',
    },
  ];

  const ports = computeRequirementPortActivity(requirements, null);
  assert.equal(ports.length, 2);
  assert.equal(ports[0].puerto, 'Manzanillo');
  assert.equal(ports[0].solicitudes, 2);
  assert.equal(ports[0].enProceso, 1);
  assert.equal(ports[0].finalizados, 1);
  assert.equal(ports[0].pct, 67);
  assert.equal(ports[0].topTipo, 'CREW CHANGE');

  assert.equal(ports[1].puerto, 'Coatzacoalcos');
  assert.equal(ports[1].solicitudes, 1);
  assert.equal(ports[1].topTipo, 'PDA');

  // Month filter restricts strictly to December requirements
  const decPorts = computeRequirementPortActivity(requirements, '2026-12');
  assert.equal(decPorts.length, 1);
  assert.equal(decPorts[0].puerto, 'Manzanillo');

  // Request recurrence ranking
  const recurrence = computeRequestTypeRecurrence(requirements, null);
  assert.equal(recurrence[0].tipo, 'CREW CHANGE');
  assert.equal(recurrence[0].total, 2);
  assert.equal(recurrence[0].puertoPrincipal, 'Manzanillo');
});
