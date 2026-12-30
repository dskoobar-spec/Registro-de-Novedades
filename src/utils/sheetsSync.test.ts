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
  parseFuelFillsFromSheetValues,
  parseRequirementsFromSheetValues,
  parseTripsFromSheetValues,
  parseVehiclesFromSheetValues,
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

test('suggests vessel and requirement sheet tabs dynamically and ignores Pegar Correo helper tab', () => {
  const picked = pickSuggestedSheets(['Resumen', 'Control Marítimo', 'Registro General', 'Catálogo']);
  assert.equal(picked.vesselsSheet, 'Control Marítimo');
  assert.equal(picked.requirementsSheet, 'Registro General');

  const realOrder = pickSuggestedSheets(['Pegar Correo', 'Control Marítimo', 'Registro General', 'Octubre']);
  assert.equal(realOrder.vesselsSheet, 'Control Marítimo');
  assert.equal(realOrder.requirementsSheet, 'Registro General');
});

test('normalizes dates from Google Sheets formatted strings, Spanish months, ISO strings, and TBC', () => {
  assert.equal(normalizeSheetDate('TBC'), 'TBC');
  assert.equal(normalizeSheetDate('tbc'), 'TBC');
  assert.equal(normalizeSheetDate('2026-12-03 08:30'), '2026-12-03 08:30');
  assert.equal(normalizeSheetDate('03/12/2026 08:30'), '2026-12-03 08:30');
  assert.equal(normalizeSheetDate('17/12/2026 10:17:10'), '2026-12-17 10:17');
  assert.equal(normalizeSheetDate('09-dic-2026 13:35'), '2026-12-09 13:35');
  assert.equal(normalizeSheetDate('10-nov-2026 07:19'), '2026-11-10 07:19');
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

test('detects headers and parses real Registro General layout (Cols A-I) with Spanish dates and known vessels', () => {
  const sheetRows = [
    ['NO', 'STATUS', 'FECHA RECEPCION', 'FECHA TERMINO', 'TIEMPO RESPUESTA', 'TIPO', 'ASUNTO', 'REQUERIMIENTO', ''],
    [
      '',
      'FINALIZADO',
      '10-nov-2026 07:19',
      '16/12/2026',
      '866 hrs 11 min',
      'CREW CHANGE',
      'PS NEW ORLEANS - CREW CHANGE IN PAJARITOS, MEXICO ETA 10TH NOVEMBER',
      'SOLICITAN COTIZACIÓN EPDA PARA CAMBIO DE TRIPULACIÓN EN EL BUQUE PS NEW ORLEANS EN EL PUERTO DE PAJARITOS.',
      '• [10-Nov-2026 07:26] Correo recibido',
    ],
    [
      '',
      'FINALIZADO',
      '13-dic-2026 18:48',
      '17/12/2026 16:44:08',
      '93 hrs 56 min',
      'CREW CHANGE',
      'M.V. JNS RIVER -HUSBANDRY SERVICE AT COATZACOALCOS, MEXICO',
      'SOLICITAN EPDA DE SERVICIOS DE HUSBANDRY PARA EL BUQUE JNS RIVER EN COATZACOALCOS.',
      '• [14-Dic-2026 08:41] Confirmado',
    ],
  ];

  const layout = detectRequirementSheetLayout(sheetRows);
  assert.equal(layout.headerRowIndex, 0);
  assert.equal(layout.columns.observacion, 8);
  const reqs = parseRequirementsFromSheetValues(sheetRows, ['PS NEW ORLEANS']);
  assert.equal(reqs.length, 2);
  assert.equal(reqs[0].sheetRow, 2);
  assert.equal(reqs[0].estatus, 'FINALIZADO');
  assert.equal(reqs[0].fecha, '2026-11-10 07:19');
  assert.equal(reqs[0].puerto, 'Pajaritos');
  assert.equal(reqs[0].buque, 'PS NEW ORLEANS');
  assert.equal(reqs[0].observaciones, '• [10-Nov-2026 07:26] Correo recibido');
  assert.equal(reqs[1].fecha, '2026-12-13 18:48');
  assert.equal(reqs[1].fechaFin, '2026-12-17 16:44');
  assert.equal(reqs[1].puerto, 'Coatzacoalcos');
  assert.equal(reqs[1].buque, 'M.V. JNS RIVER');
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

test('suggests Vehicles, Trips, and Fuel tabs alongside Maritime and Requirements without collisions', () => {
  const picked = pickSuggestedSheets([
    'Pegar Correo',
    'Control Marítimo',
    'Registro General',
    'Vehículos',
    'Usos',
    'Combustible',
  ]);
  assert.equal(picked.vesselsSheet, 'Control Marítimo');
  assert.equal(picked.requirementsSheet, 'Registro General');
  assert.equal(picked.vehiclesSheet, 'Vehículos');
  assert.equal(picked.tripsSheet, 'Usos');
  assert.equal(picked.fuelSheet, 'Combustible');

  const singleFuelTab = pickSuggestedSheets([
    'Control Marítimo',
    'Registro General',
    'Control Combustible',
  ]);
  assert.equal(singleFuelTab.vesselsSheet, 'Control Marítimo');
  assert.equal(singleFuelTab.requirementsSheet, 'Registro General');
  assert.equal(singleFuelTab.fuelSheet, 'Control Combustible');
  assert.equal(singleFuelTab.vehiclesSheet, '');
  assert.equal(singleFuelTab.tripsSheet, '');
});

test('parses Vehicles, Trips, and Fuel Fills across separate tabs and links vehicles by plate', () => {
  const vehicleRows = [
    ['ID', 'PLACAS', 'UNIDAD', 'MARCA', 'MODELO', 'AÑO', 'AREA', 'COMBUSTIBLE', 'ESTATUS'],
    ['VEH-01', 'ver-512-b', 'Hilux Coatzacoalcos', 'Toyota', 'Hilux', '2024', 'Coatzacoalcos', 'Diésel', 'ACTIVO'],
  ];
  const vehicles = parseVehiclesFromSheetValues(vehicleRows);
  assert.equal(vehicles.length, 1);
  assert.equal(vehicles[0].id, 'VEH-01');
  assert.equal(vehicles[0].placas, 'VER-512-B');
  assert.equal(vehicles[0].combustible, 'Diésel');

  const tripRows = [
    ['PLACAS', 'INICIO', 'FIN', 'CONDUCTOR', 'ODO INICIO', 'ODO FIN', 'MOTIVO', 'RUTA'],
    ['VER-512-B', '14/11/2026 08:30', '14/11/2026 11:00', 'Carlos Vera', '12,400', '12,445.5', 'Abordaje buque', 'Oficina - Pajaritos'],
  ];
  const parsedTrips = parseTripsFromSheetValues(tripRows, vehicles);
  assert.equal(parsedTrips.trips.length, 1);
  assert.equal(parsedTrips.trips[0].vehicleId, 'VEH-01');
  assert.equal(parsedTrips.trips[0].km, 45.5);
  assert.equal(parsedTrips.trips[0].inicio, '2026-11-14T08:30');

  const fuelRows = [
    ['FECHA', 'PLACAS', 'ODOMETRO', 'LITROS', 'IMPORTE', 'MONEDA', 'ESTACION', 'TICKET', 'CONDUCTOR'],
    ['14/11/2026 12:15', 'VER-512-B', '12,450', '42.5 L', '$1,083.75', 'MXN', 'Pemex Pajaritos', 'TK-8821', 'Carlos Vera'],
  ];
  const parsedFills = parseFuelFillsFromSheetValues(fuelRows, parsedTrips.vehicles, false);
  assert.equal(parsedFills.fills.length, 1);
  assert.equal(parsedFills.fills[0].vehicleId, 'VEH-01');
  assert.equal(parsedFills.fills[0].litros, 42.5);
  assert.equal(parsedFills.fills[0].importe, 1083.75);
  assert.equal(parsedFills.fills[0].fecha, '2026-11-14T12:15');
  assert.equal(parsedFills.vehicles.length, 1);
});

test('parses single combined Combustible sheet, auto-synthesizes vehicles, skips totals, and derives trips', () => {
  const combinedFuelRows = [
    ['REPORTE MENSUAL DE COMBUSTIBLE'],
    ['FECHA', 'UNIDAD', 'KM INICIAL', 'KM FINAL', 'LITROS', 'PRECIO POR LITRO', 'ESTACION', 'CONDUCTOR', 'TICKET'],
    ['10-nov-2026', 'NP300 Blanca (YZA-456)', '45,100', '45,380', '35', '$24.50', 'BP Coatzacoalcos', 'Ana Ahuet', 'F-104'],
    ['TOTAL', '', '', '', '35', '', '', '', ''],
  ];

  const result = parseFuelFillsFromSheetValues(combinedFuelRows, [], true);
  assert.equal(result.vehicles.length, 1);
  assert.equal(result.vehicles[0].nombre, 'NP300 Blanca');
  assert.equal(result.vehicles[0].placas, 'YZA-456');

  assert.equal(result.fills.length, 1);
  assert.equal(result.fills[0].vehicleId, result.vehicles[0].id);
  assert.equal(result.fills[0].litros, 35);
  assert.equal(result.fills[0].importe, 857.5);
  assert.equal(result.fills[0].odometro, 45380);

  assert.equal(result.derivedTrips.length, 1);
  assert.equal(result.derivedTrips[0].vehicleId, result.vehicles[0].id);
  assert.equal(result.derivedTrips[0].km, 280);
});

test('detects and parses exact ISS_Vehiculos_Control, ISS_Usos_Vehiculares, and ISS_Cargas_Combustible schemas', () => {
  const picked = pickSuggestedSheets([
    'Pegar Correo',
    'Control Marítimo',
    'Registro General',
    'ISS_Vehiculos_Control',
    'ISS_Usos_Vehiculares',
    'ISS_Cargas_Combustible',
  ]);
  assert.equal(picked.vehiclesSheet, 'ISS_Vehiculos_Control');
  assert.equal(picked.tripsSheet, 'ISS_Usos_Vehiculares');
  assert.equal(picked.fuelSheet, 'ISS_Cargas_Combustible');

  const vehRows = [
    ['VEHICULO_ID', 'UNIDAD / NOMBRE DEL VEHÍCULO', 'PLACAS', 'MARCA', 'MODELO', 'AÑO', 'COMBUSTIBLE', 'ACTUALIZADO'],
    ['V-1001', 'Hilux Blanca', 'XAA-901-B', 'Toyota', 'Hilux', '2025', 'Gasolina', '2026-12-20T10:00'],
  ];
  const vehicles = parseVehiclesFromSheetValues(vehRows);
  assert.equal(vehicles.length, 1);
  assert.equal(vehicles[0].id, 'V-1001');
  assert.equal(vehicles[0].nombre, 'Hilux Blanca');
  assert.equal(vehicles[0].placas, 'XAA-901-B');

  const tripRows = [
    ['ID', 'VEHICULO_ID', 'OPERADOR', 'INICIO DE USO', 'FIN DE USO', 'ODO. INICIAL', 'ODO. FINAL', 'RECORRIDO / MOTIVO', 'NOTAS'],
    ['T-2001', 'V-1001', 'Jose Martinez', '2026-12-20T09:00', '2026-12-20T11:30', '10500', '10542.5', 'Oficina · Pajaritos · Oficina', 'Sin novedad'],
  ];
  const tripsRes = parseTripsFromSheetValues(tripRows, vehicles);
  assert.equal(tripsRes.trips.length, 1);
  assert.equal(tripsRes.trips[0].vehicleId, 'V-1001');
  assert.equal(tripsRes.trips[0].km, 42.5);
  assert.equal(tripsRes.trips[0].ruta, 'Oficina · Pajaritos · Oficina');

  const fuelRows = [
    ['ID', 'VEHICULO_ID', 'OPERADOR', 'FECHA Y HORA DE CARGA', 'ODÓMETRO AL CARGAR (KM)', 'LITROS CARGADOS', 'IMPORTE TOTAL', 'MONEDA', 'N.º DE TICKET O FACTURA', 'NOTAS'],
    ['F-3001', 'V-1001', 'Jose Martinez', '20/12/2026 02:15 p. m.', '10545', '40.5', '1012.50', 'MXN', 'TK-5501', 'Carga parcial'],
  ];
  const fuelRes = parseFuelFillsFromSheetValues(fuelRows, tripsRes.vehicles, false);
  assert.equal(fuelRes.fills.length, 1);
  assert.equal(fuelRes.fills[0].vehicleId, 'V-1001');
  assert.equal(fuelRes.fills[0].fecha, '2026-12-20T14:15');
  assert.equal(fuelRes.fills[0].litros, 40.5);
  assert.equal(fuelRes.fills[0].importe, 1012.5);
  assert.equal(fuelRes.fills[0].ticket, 'TK-5501');

  // Also test JSON-cell fallback format
  const jsonFuelRows = [
    ['KEY', 'PAYLOAD'],
    [
      'F-3002',
      JSON.stringify({
        id: 'F-3002',
        vehicleId: 'V-1001',
        operador: 'Ana Ahuet',
        fecha: '2026-12-21T16:00',
        odometro: 10620,
        litros: 30,
        costo: 750,
        moneda: 'MXN',
        ticket: 'TK-5502',
      }),
    ],
  ];
  const jsonFuelRes = parseFuelFillsFromSheetValues(jsonFuelRows, vehicles, false);
  assert.equal(jsonFuelRes.fills.length, 1);
  assert.equal(jsonFuelRes.fills[0].id, 'F-3002');
  assert.equal(jsonFuelRes.fills[0].importe, 750);
});
