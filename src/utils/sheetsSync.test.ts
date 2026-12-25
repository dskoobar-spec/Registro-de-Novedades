import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isValidAppsScriptUrl,
  mapSheetBarcoToVessel,
  mapSheetPendienteToRequirement,
  normalizeAgencyDivision,
  normalizeSheetDate,
} from './sheetsSync.ts';

test('validates Google Apps Script deployment URLs', () => {
  assert.equal(
    isValidAppsScriptUrl(
      'https://script.google.com/macros/s/AKfycbzIJe8yr58bNT33ekb3Q8gk2v4Jx49kEY5FbUcHxKC13318FOn677_Kw5VWg97ESJQUdQ/exec'
    ),
    true
  );
  assert.equal(isValidAppsScriptUrl('http://script.google.com/macros/s/abc/exec'), false);
  assert.equal(isValidAppsScriptUrl('https://example.com/exec'), false);
  assert.equal(isValidAppsScriptUrl(''), false);
});

test('normalizes dates from Google Sheets ISO strings and TBC', () => {
  assert.equal(normalizeSheetDate('TBC'), 'TBC');
  assert.equal(normalizeSheetDate('tbc'), 'TBC');
  assert.equal(normalizeSheetDate('2026-12-03 08:30'), '2026-12-03 08:30');
  assert.equal(normalizeSheetDate('', 'TBC'), 'TBC');
  const isoFormatted = normalizeSheetDate('2026-12-03T14:15:00.000Z');
  assert.match(isoFormatted, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test('maps Control Marítimo row into Vessel with normalized 6-stage status and sheetRow', () => {
  const vessel = mapSheetBarcoToVessel(
    {
      sheetRow: 5,
      buque: 'MT PIS BALI',
      puerto: 'Coatzacoalcos',
      terminal: 'Pajaritos Muelle 4',
      estatus: 'EN TRANSITO',
      tipoAG: 'Charter Agent',
      trb: '29,510',
      imo: '9721455',
      loa: '183.2 m',
      beam: '32.2 m',
      job: 'JOB-261201',
      daDesk: 'DA-99412',
      operacion: 'Descarga Diésel',
      producto: '38,400 MT',
      eta: '2026-12-03 08:00',
      etb: 'TBC',
      etd: '2026-12-05 18:00',
      anticipo: '100%',
      sistema: 'VERDADERO',
      bitacora: '[01-Dic-2026 07:30] STATUS NOMINADO.- Inicia el Servicio de Agenciamiento',
    },
    3
  );

  assert.equal(vessel.sheetRow, 5);
  assert.equal(vessel.division, 'Charter Agent');
  assert.equal(vessel.estatus, 'En tránsito');
  assert.equal(vessel.sistemaActualizado, true);
  assert.equal(vessel.etb, 'TBC');
  assert.equal(vessel.grt, '29,510');
  assert.equal(normalizeAgencyDivision('HUSBANDRY'), 'Husbandry Agent');
});

test('maps Registro General row into Requirement and infers vessel/port', () => {
  const req = mapSheetPendienteToRequirement(
    {
      sheetRow: 12,
      status: 'FINALIZADO',
      fechaRecep: '2026-12-01 10:15',
      fechaFin: '2026-12-01 12:45',
      tiempoResp: '2 hrs 30 min',
      tipo: 'CREW CHANGE',
      asunto: 'CREW CHANGE REQUEST - MV ATLANTIC LARCH AT MANZANILLO',
      requerimiento: 'COORDINACIÓN DE CAMBIO DE TRIPULACIÓN EN MANZANILLO PARA MV ATLANTIC LARCH.',
      observacion: '• [01-Dic-2026 11:00] Trámite INM concluido.',
    },
    10
  );

  assert.equal(req.sheetRow, 12);
  assert.equal(req.estatus, 'FINALIZADO');
  assert.equal(req.tipo, 'CREW CHANGE');
  assert.equal(req.puerto, 'Manzanillo');
  assert.equal(req.buque, 'MV ATLANTIC LARCH');
  assert.equal(req.tiempoRespuesta, '2 hrs 30 min');
});
