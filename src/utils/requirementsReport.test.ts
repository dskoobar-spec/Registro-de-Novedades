import test from 'node:test';
import assert from 'node:assert/strict';
import type { Requirement } from '../types/iss.ts';
import {
  buildTeamsHtmlTable,
  buildTeamsMarkdownTable,
  buildWhatsAppReport,
  computeAverageResponseLabel,
  getLatestObservation,
  parseObservationEntries,
} from './requirementsReport.ts';

const SAMPLE_REQS: Requirement[] = [
  {
    id: 'REQ-2612-01',
    fecha: '2026-12-02 08:15',
    usuario: 'Carlos Méndez',
    tipo: 'PDA',
    buque: 'MT PIS BALI',
    puerto: 'Coatzacoalcos',
    asunto: 'Actualización PDA con horas extra de remolcador',
    requerimiento: 'Cotizar 2 horas adicionales de remolcador en Pajaritos.',
    observaciones: '[02-12-2026 08:25] Cotización solicitada.\n[02-12-2026 09:00] Enviada a armador.',
    estatus: 'EN PROCESO',
    fechaFin: '',
    tiempoRespuesta: '',
  },
  {
    id: 'REQ-2612-02',
    fecha: '2026-12-01 11:00',
    usuario: 'Fernando Ríos',
    tipo: 'CREW CHANGE',
    buque: 'MV ATLANTIC LARCH',
    puerto: 'Manzanillo',
    asunto: 'Relevo 4 ON / 3 OFF | Hotel',
    requerimiento: 'Coordinar INM y traslado aeropuerto ZLO.',
    observaciones: '',
    estatus: 'FINALIZADO',
    fechaFin: '2026-12-01 14:30',
    tiempoRespuesta: '3 h 30 m',
  },
];

const OPTIONS = {
  companyName: 'ISS Marine Services México',
  scopeLabel: 'Todos los requerimientos',
  generatedAtLabel: '2 dic 2026 · 14:45',
  includeLatestObservation: true,
};

test('getLatestObservation returns the last non-empty observation line', () => {
  assert.equal(
    getLatestObservation(SAMPLE_REQS[0].observaciones),
    '[02-12-2026 09:00] Enviada a armador.'
  );
  assert.equal(getLatestObservation(''), '');
});

test('buildWhatsAppReport formats bold headers, counts, vessel details, and latest observation', () => {
  const report = buildWhatsAppReport(SAMPLE_REQS, OPTIONS);
  assert.match(report, /\*ISS MARINE SERVICES MÉXICO\*/);
  assert.match(report, /\*2\* total \(1 en proceso · 1 finalizados\)/);
  assert.match(report, /\*1\. MT PIS BALI\* — Coatzacoalcos/);
  assert.match(report, /Enviada a armador\./);
  assert.match(report, /Resp: 3 h 30 m/);
});

test('buildTeamsMarkdownTable escapes pipes and generates valid Markdown columns', () => {
  const md = buildTeamsMarkdownTable(SAMPLE_REQS, OPTIONS);
  assert.match(md, /\| Folio \| Fecha \| Categoría \| Buque \| Puerto \| Asunto \| Estatus \| Última observación \|/);
  assert.match(md, /Relevo 4 ON \/ 3 OFF \/ Hotel/);
  assert.match(md, /FINALIZADO \(3 h 30 m\)/);
});

test('buildTeamsHtmlTable emits valid HTML table markup with escaped content', () => {
  const html = buildTeamsHtmlTable(SAMPLE_REQS, { ...OPTIONS, includeLatestObservation: false });
  assert.match(html, /<table /);
  assert.match(html, /MT PIS BALI/);
  assert.ok(!html.includes('Última observación'));
});

test('parseObservationEntries extracts timestamps, optional authors, and clean prose', () => {
  const entries = parseObservationEntries(
    '[02-12-2026 08:25] (Carlos) Cotización solicitada.\n[02-12-2026 09:00] Enviada a armador.'
  );
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], {
    timestamp: '02-12-2026 08:25',
    author: 'Carlos',
    text: 'Cotización solicitada.',
  });
  assert.deepEqual(entries[1], {
    timestamp: '02-12-2026 09:00',
    author: '',
    text: 'Enviada a armador.',
  });
});

test('computeAverageResponseLabel averages finalized durations accurately', () => {
  const avg = computeAverageResponseLabel([
    ...SAMPLE_REQS,
    {
      ...SAMPLE_REQS[1],
      id: 'REQ-2612-03',
      tiempoRespuesta: '1 hrs 30 min',
    },
  ]);
  assert.equal(avg.sampleCount, 2);
  assert.equal(avg.label, '2 h 30 min');
  assert.deepEqual(computeAverageResponseLabel([SAMPLE_REQS[0]]), {
    label: '—',
    sampleCount: 0,
  });
});
