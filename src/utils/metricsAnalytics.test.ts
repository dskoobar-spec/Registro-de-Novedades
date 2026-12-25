import test from 'node:test';
import assert from 'node:assert/strict';
import type { FinanceService, Requirement, Vessel } from '../types/iss.ts';
import {
  computePortActivity,
  computeRequestTypeRecurrence,
  normalizePortDisplayName,
} from './metricsAnalytics.ts';

test('normalizePortDisplayName unifies Mexican port casing, accents, and terminals', () => {
  assert.equal(normalizePortDisplayName('pajaritos'), 'Coatzacoalcos');
  assert.equal(normalizePortDisplayName('lazaro cardenas'), 'Lázaro Cárdenas');
  assert.equal(normalizePortDisplayName('Manzanillo, Col.'), 'Manzanillo');
  assert.equal(normalizePortDisplayName(''), 'Por confirmar');
});

test('computePortActivity ranks ports by combined vessels, requirements, and finance files', () => {
  const vessels: Vessel[] = [
    {
      id: 'v1',
      buque: 'MV ATLANTIC LARCH',
      puerto: 'Manzanillo',
      terminal: 'SSA',
      division: 'Husbandry Agent',
      estatus: 'Atracado',
      operacion: 'Descarga',
      cantidad: '25,000 MT',
      eta: '2026-12-02 08:00',
      etb: '2026-12-02 12:00',
      etd: '2026-12-04 18:00',
      job: 'J-101',
      daDesk: 'DA-1',
      anticipo: 'OK',
      imo: '9876543',
      grt: '22000',
      loa: '180',
      beam: '28',
      sistemaActualizado: true,
      bitacora: '',
    },
    {
      id: 'v2',
      buque: 'MT STENA IMPERATIVE',
      puerto: 'Pajaritos',
      terminal: 'Pajaritos',
      division: 'Charter Agent',
      estatus: 'En tránsito',
      operacion: 'Descarga ULSD',
      cantidad: '40,000 MT',
      eta: '2026-12-05 08:00',
      etb: 'TBC',
      etd: 'TBC',
      job: 'J-102',
      daDesk: 'DA-2',
      anticipo: 'Pendiente',
      imo: '9765432',
      grt: '30000',
      loa: '183',
      beam: '32',
      sistemaActualizado: false,
      bitacora: '',
    },
  ];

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
      puerto: 'Coatzacoalcos',
      asunto: 'PDA',
      requerimiento: 'Proforma',
      observaciones: '',
      estatus: 'FINALIZADO',
      fechaFin: '2026-11-15 12:00',
      tiempoRespuesta: '2 h',
    },
  ];

  const finance: FinanceService[] = [
    {
      id: 'f1',
      creado: '2026-12-02',
      tipo: 'Husbandry Agent',
      buque: 'ATLANTIC LARCH',
      puerto: 'Manzanillo',
      cliente: 'Pacific Lines',
      job: 'J-101',
      moneda: 'USD',
      venta: 5000,
      honorarios: 1200,
      estado: 'EN CURSO',
      notas: '',
      ivaVenta: '0',
      anticipoInicial: 2000,
      estadoAnticipoInicial: 'ACTIVO',
      notaAnticipoInicial: '',
      margenSubagente: 0,
    },
  ];

  const allPorts = computePortActivity(vessels, requirements, finance, null);
  assert.equal(allPorts[0].puerto, 'Manzanillo');
  assert.equal(allPorts[0].buques, 1);
  assert.equal(allPorts[0].solicitudes, 2);
  assert.equal(allPorts[0].expedientes, 1);
  assert.equal(allPorts[0].totalActividad, 4);
  assert.equal(allPorts[0].topTipo, 'CREW CHANGE');

  assert.equal(allPorts[1].puerto, 'Coatzacoalcos');
  assert.equal(allPorts[1].totalActividad, 2);

  // Month filter restricts to December only
  const decOnly = computePortActivity(vessels, requirements, finance, '2026-12');
  assert.equal(decOnly.find((p) => p.puerto === 'Coatzacoalcos')?.solicitudes, 0);

  // Request recurrence ranking
  const recurrence = computeRequestTypeRecurrence(requirements, null);
  assert.equal(recurrence[0].tipo, 'CREW CHANGE');
  assert.equal(recurrence[0].total, 2);
  assert.equal(recurrence[0].enProceso, 1);
  assert.equal(recurrence[0].finalizados, 1);
  assert.equal(recurrence[0].puertoPrincipal, 'Manzanillo');
  assert.equal(recurrence[1].tipo, 'PDA');
  assert.equal(recurrence[1].puertoPrincipal, 'Coatzacoalcos');
});
