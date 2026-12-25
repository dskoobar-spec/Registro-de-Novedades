import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMaritimeEmail, splitEmailThread } from './emailParser.ts';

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
  ].join('\n');

  const parsed = parseMaritimeEmail(raw, new Date(2026, 11, 2, 9, 15));
  assert.equal(parsed.tipo, 'CREW CHANGE');
  assert.equal(parsed.buque, 'ATLANTIC LARCH');
  assert.equal(parsed.puerto, 'Manzanillo');
  assert.equal(parsed.tripulantesOn, 4);
  assert.equal(parsed.tripulantesOff, 3);
  assert.equal(parsed.mensajesDetectados, 1);
  assert.equal(parsed.confianza, 'alta');
  assert.match(parsed.requerimiento, /4 ON \/ 3 OFF/);
  assert.match(parsed.requerimiento, /hospedaje en hotel/i);
  assert.doesNotMatch(parsed.requerimiento, /\bPlease arrange\b/i);
});

test('parseMaritimeEmail analyzes a multi-email chain in English and synthesizes original request and changes strictly in Spanish', () => {
  const thread = [
    'From: ops@atlanticshipping.com',
    'Sent: Wed, 02 Dec 2026 11:30:00 -0600',
    'Subject: RE: Crew Change Request - MV ATLANTIC LARCH / Manzanillo',
    '',
    'Hi Team,',
    'Update: ETA revised to 06 Dec 14:00 and crew count changed to 5 sign-on and 2 sign-off.',
    'Please also add 1 spare parts parcel delivery by launch and arrange a dentist visit for the Chief Cook.',
    '',
    'Best regards,',
    'Crewing Desk',
    '',
    '-----Original Message-----',
    'From: crew@atlanticshipping.com',
    'Sent: Tue, 01 Dec 2026 08:40:00 -0600',
    'Subject: Crew Change Request - MV ATLANTIC LARCH / Manzanillo',
    '',
    'Good morning ISS Team,',
    'Please arrange crew change at Manzanillo for MV ATLANTIC LARCH (ETA 04 Dec).',
    'We have 4 sign-on and 3 sign-off crew members requiring INM clearance and hotel.',
  ].join('\n');

  const segments = splitEmailThread(thread);
  assert.equal(segments.length, 2);

  const parsed = parseMaritimeEmail(thread, new Date(2026, 11, 2, 12, 0));
  assert.equal(parsed.mensajesDetectados, 2);
  assert.equal(parsed.buque, 'ATLANTIC LARCH');
  assert.equal(parsed.puerto, 'Manzanillo');
  assert.equal(parsed.tipo, 'CREW CHANGE');
  // Chronologically updated crew counts from latest email
  assert.equal(parsed.tripulantesOn, 5);
  assert.equal(parsed.tripulantesOff, 2);
  // Original request synthesized in Spanish (no English prose leaked)
  assert.match(parsed.solicitudOriginal, /4 ON \/ 3 OFF/);
  assert.match(parsed.solicitudOriginal, /trámite migratorio ante INM/i);
  assert.doesNotMatch(parsed.solicitudOriginal, /\bPlease arrange\b/i);
  // Changes detected in Spanish
  assert.ok(parsed.cambiosPosteriores.length >= 2);
  assert.ok(
    parsed.cambiosPosteriores.some((c) => /5 ON \/ 2 OFF/i.test(c)),
    `Expected crew change update, got: ${JSON.stringify(parsed.cambiosPosteriores)}`
  );
  assert.ok(
    parsed.cambiosPosteriores.some((c) => /ETA actualizada al 06 dic 14:00/i.test(c)),
    `Expected Spanish ETA update, got: ${JSON.stringify(parsed.cambiosPosteriores)}`
  );
  assert.ok(
    parsed.cambiosPosteriores.some((c) => /cita dental/i.test(c) && /lancha/i.test(c)),
    `Expected Spanish service additions, got: ${JSON.stringify(parsed.cambiosPosteriores)}`
  );
  assert.match(parsed.requerimiento, /Solicitud original:/);
  assert.match(parsed.requerimiento, /Cambios y adiciones posteriores:/);
  assert.doesNotMatch(parsed.requerimiento, /\bPlease also add\b/i);
});

test('parseMaritimeEmail matches known fleet vessels even without MT/MV prefix and recognizes PDA & medical requests in Spanish', () => {
  const pdaEmail = `Subject: Urgent PDA Request - PIS BALI at Pajaritos
Please send us proforma disbursement account for discharge of 38,000 MT ULSD at Pajaritos terminal.`;
  const pda = parseMaritimeEmail(pdaEmail, new Date(2026, 11, 2, 10, 0), ['MT PIS BALI']);
  assert.equal(pda.tipo, 'PDA');
  assert.equal(pda.buque, 'PIS BALI');
  assert.equal(pda.puerto, 'Coatzacoalcos');
  assert.match(pda.requerimiento, /descarga de 38,000 TM de ULSD/i);
  assert.doesNotMatch(pda.requerimiento, /\bPlease send\b/i);

  const medEmail = `Subject: Medical assistance - MV DEL MONTE HARVESTER / Guaymas
One crew member needs urgent dentist and Fit-to-fly certificate upon arrival in Guaymas.`;
  const med = parseMaritimeEmail(medEmail, new Date(2026, 11, 2, 10, 5));
  assert.equal(med.tipo, 'ASISTENCIA MÉDICA');
  assert.equal(med.buque, 'DEL MONTE HARVESTER');
  assert.equal(med.puerto, 'Guaymas');
  assert.match(med.requerimiento, /cita dental/i);
  assert.match(med.requerimiento, /Fit-to-Fly/i);
});
