import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMaritimeEmail } from './emailParser.ts';

test('parseMaritimeEmail extracts vessel, Mexican port, category, and ON/OFF crew counts', () => {
  const raw = [
    'From: crew@atlanticshipping.com',
    'Subject: Crew Change Request - MV ATLANTIC LARCH / Manzanillo',
    'Date: 02 Dec 2026 08:40',
    '',
    'Good morning ISS Team,',
    'Please arrange crew change at Manzanillo for MV ATLANTIC LARCH (ETA 04 Dec).',
    'We have 4 sign-on and 3 sign-off crew members requiring immigration clearance and hotel overnight.',
    '',
    'Best regards,',
    'Crewing Department',
    '-----Original Message-----',
    'From: old@thread.com',
    'Ignore quoted text about Veracruz PDA',
  ].join('\n');

  const parsed = parseMaritimeEmail(raw, new Date(2026, 11, 2, 9, 15));
  assert.equal(parsed.tipo, 'CREW CHANGE');
  assert.equal(parsed.buque, 'ATLANTIC LARCH');
  assert.equal(parsed.puerto, 'Manzanillo');
  assert.equal(parsed.tripulantesOn, 4);
  assert.equal(parsed.tripulantesOff, 3);
  assert.equal(parsed.confianza, 'alta');
  assert.match(parsed.requerimiento, /4 ON \/ 3 OFF/);
});

test('parseMaritimeEmail recognizes PDA requests and medical assistance accurately', () => {
  const pdaEmail = `Subject: Urgent PDA Request - MT PIS BALI at Coatzacoalcos
Please send us proforma disbursement account for discharge of 38,000 MT ULSD at Pajaritos terminal.`;
  const pda = parseMaritimeEmail(pdaEmail, new Date(2026, 11, 2, 10, 0));
  assert.equal(pda.tipo, 'PDA');
  assert.equal(pda.buque, 'PIS BALI');
  assert.equal(pda.puerto, 'Coatzacoalcos');

  const medEmail = `Subject: Medical assistance - MV DEL MONTE HARVESTER / Guaymas
One crew member needs urgent dentist and Fit-to-fly certificate upon arrival in Guaymas.`;
  const med = parseMaritimeEmail(medEmail, new Date(2026, 11, 2, 10, 5));
  assert.equal(med.tipo, 'ASISTENCIA MÉDICA');
  assert.equal(med.buque, 'DEL MONTE HARVESTER');
  assert.equal(med.puerto, 'Guaymas');
});
