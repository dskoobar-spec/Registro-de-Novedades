import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  columnIndexToLetter,
  detectRequirementSheetLayout,
  detectVesselSheetLayout,
  extractSpreadsheetId,
  mapSheetBarcoToVessel,
  mapSheetPendienteToRequirement,
  normalizeAgencyDivision,
  normalizeSheetDate,
  parseRequirementsFromSheetValues,
  parseVesselsFromSheetValues,
  pickSuggestedSheets,
} from './sheetsSync.ts';

test('extracts Google Sheets spreadsheet IDs from standard URLs and rejects Apps Script URLs', () => {
  assert.equal(
    extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId(
      'https://script.google.com/macros/s/AKfycbzIJe8yr58bNT33ekb3Q8gk2v4Jx49kEY5FbUcHxKC13318FOn677_Kw5VWg97ESJQUdQ/exec'
    ),
    null
  );
  assert.equal(extractSpreadsheetId(''), null);
});

test('converts 0-based column indices to Excel/Sheets column letters', () => {
  assert.equal(columnIndexToLetter(0), 'A');
  assert.equal(columnIndexToLetter(1), 'B');
  assert.equal(columnIndexToLetter(25), 'Z');
  assert.equal(columnIndexToLetter(26), 'AA');
});

test('suggests vessel and requirement sheet tabs dynamically without hardcoding Sheet1', () => {
  const picked = pickSuggestedSheets(['Resumen', 'Control Marítimo', 'Registro General', 'Catálogo']);
  assert.equal(picked.vesselsSheet, 'Control Marítimo');
  assert.equal(picked.requirementsSheet, 'Registro General');
});

test('normalizes dates from Google Sheets formatted strings, ISO strings, and TBC', () => {
  assert.equal(normalizeSheetDate('TBC'), 'TBC');
  assert.equal(normalizeSheetDate('tbc'), 'TBC');
  assert.equal(normalizeSheetDate('2026-12-03 08:30'), '2026-12-03 08:30');
  assert.equal(normalizeSheetDate('03/12/2026 08:30'), '2026-12-03 08:30');
  assert.equal(normalizeSheetDate('', 'TBC'), 'TBC');
  const isoFormatted = normalizeSheetDate('2026-12-03T14:15:00.000Z');
  assert.match(isoFormatted, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test('detects headers and parses Control Marítimo values dynamically', () => {
  const sheetRows = [
    ['', 'REPORTE OPERATIVO ISS'],
    ['', 'TIPO AG', 'BUQUE', 'PUERTO', 'TERMINAL', 'ESTATUS', 'ETA', 'JOB', 'BITACORA'],
    [
      '',
      'Charter Agent',
      'MT PIS BALI',
      'Coatzacoalcos',
      'Pajaritos Muelle 4',
      'EN TRANSITO',
      '03/12/2026 08:00',
      'JOB-261201',
      '[01-Dic-2026 07:30] Nominado',
    ],
  ];

  const layout = detectVesselSheetLayout(sheetRows);
  assert.equal(layout.headerRowIndex, 1);
  assert.equal(layout.dataStartRow, 3);
  assert.equal(layout.columns.buque, 2);

  const vessels = parseVesselsFromSheetValues(sheetRows);
  assert.equal(vessels.length, 1);
  assert.equal(vessels[0].buque, 'MT PIS BALI');
  assert.equal(vessels[0].sheetRow, 3);
  assert.equal(vessels[0].estatus, 'En tránsito');
  assert.equal(vessels[0].eta, '2026-12-03 08:00');
});

test('detects headers and parses Registro General values dynamically', () => {
  const sheetRows = [
    ['', 'FECHA RECEPCIÓN', 'TIPO', 'ASUNTO', 'REQUERIMIENTO', 'OBSERVACIONES', 'ESTATUS'],
    [
      '',
      '01/12/2026 10:15',
      'CREW CHANGE',
      'CREW CHANGE REQUEST - MV ATLANTIC LARCH AT MANZANILLO',
      'COORDINACIÓN DE CAMBIO DE TRIPULACIÓN EN MANZANILLO PARA MV ATLANTIC LARCH.',
      'Trámite INM concluido',
      'FINALIZADO',
    ],
  ];

  const layout = detectRequirementSheetLayout(sheetRows);
  assert.equal(layout.headerRowIndex, 0);
  const reqs = parseRequirementsFromSheetValues(sheetRows);
  assert.equal(reqs.length, 1);
  assert.equal(reqs[0].sheetRow, 2);
  assert.equal(reqs[0].estatus, 'FINALIZADO');
  assert.equal(reqs[0].puerto, 'Manzanillo');
  assert.equal(reqs[0].buque, 'MV ATLANTIC LARCH');
});

test('maps Control Marítimo row and Registro General row helpers', () => {
  const vessel = mapSheetBarcoToVessel(
    {
      sheetRow: 5,
      buque: 'MT PIS BALI',
      puerto: 'Coatzacoalcos',
      terminal: 'Pajaritos Muelle 4',
      estatus: 'EN TRANSITO',
      tipoAG: 'Charter Agent',
      sistema: 'VERDADERO',
    },
    3
  );
  assert.equal(vessel.sheetRow, 5);
  assert.equal(vessel.sistemaActualizado, true);
  assert.equal(normalizeAgencyDivision('HUSBANDRY'), 'Husbandry Agent');

  const req = mapSheetPendienteToRequirement(
    {
      sheetRow: 12,
      status: 'EN PROCESO',
      tipo: 'BUNKERING',
      asunto: 'Bunker call MT SOLARIS at Dos Bocas',
      requerimiento: 'Suministro de combustible en Dos Bocas',
    },
    10
  );
  assert.equal(req.puerto, 'Dos Bocas');
  assert.equal(req.buque, 'MT SOLARIS');
});
