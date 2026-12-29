import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  groupPdfTextItemsToRows,
  parseCurrencyAmount,
  parsePdaFromRows,
  type PdfTextItem,
} from './pdaParser.ts';

async function extractRowsFromLocalPdf(relPath: string): Promise<{ rows: ReturnType<typeof groupPdfTextItemsToRows>; fileName: string }> {
  const fullPath = path.resolve(process.cwd(), relPath);
  const data = new Uint8Array(fs.readFileSync(fullPath));
  const pdf = await getDocument({ data, useWorkerFetch: false }).promise;
  const items: PdfTextItem[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    for (const rawItem of tc.items) {
      if (!('str' in rawItem) || !Array.isArray(rawItem.transform)) continue;
      const str = String(rawItem.str || '').trim();
      if (!str) continue;
      items.push({
        str,
        x: Math.round(rawItem.transform[4]),
        y: Math.round(rawItem.transform[5]) - (p - 1) * 1000,
      });
    }
  }
  return { rows: groupPdfTextItemsToRows(items), fileName: path.basename(relPath) };
}

test('parseCurrencyAmount handles Excel accounting parens, dashes, and standard USD', () => {
  assert.equal(parseCurrencyAmount('($ 1,796.14)'), 1796.14);
  assert.equal(parseCurrencyAmount('$ 400.00'), 400);
  assert.equal(parseCurrencyAmount('$ -'), 0);
  assert.equal(parseCurrencyAmount(''), 0);
});

test('parses real Husbandry PDA PDF (MV AFRICAN RAIL - Crew Change R1) accurately without bank account', async () => {
  const { rows, fileName } = await extractRowsFromLocalPdf(
    'public/assets/aistudio/PDA-COA-MV_AFRICAN_RAIL-CREW_CHANGE-01_ON-_01_OFF-R1_bd9e7f58.pdf'
  );
  const parsed = parsePdaFromRows(rows, fileName);

  assert.equal(parsed.division, 'Husbandry Agent');
  assert.equal(parsed.pdaRevision, 'R1');
  assert.equal(parsed.cliente, 'DOCKENDALE SHIP MANAGEMENT');
  assert.equal(parsed.buque, 'MV AFRICAN RAIL');
  assert.equal(parsed.puerto, 'Coatzacoalcos');
  assert.equal(parsed.proposito, 'CREW CHANGE');
  assert.equal(parsed.portCrewChargesUsd, 1057.8);
  assert.equal(parsed.agencyChargesUsd, 100);
  assert.equal(parsed.totalPdaUsd, 1157.8);
  assert.equal(parsed.totalPdaMxn, 19682.6);

  // Verify itemized charges
  const portCrewItems = parsed.cargos.filter((c) => c.categoria === 'PORT_CREW');
  const agencyItems = parsed.cargos.filter((c) => c.categoria === 'AGENCY');
  assert.equal(portCrewItems.length, 3);
  assert.equal(agencyItems.length, 4);
  assert.equal(portCrewItems[0].montoPda, 400);
  assert.equal(portCrewItems[1].montoPda, 600);
  assert.equal(portCrewItems[2].montoPda, 57.8);
  assert.equal(agencyItems[0].montoPda, 100);
  assert.equal('cuentaReceptora' in parsed, false);
});

test('parses real Charter PDA PDF #1 (MV STD 38 - Guaymas Steel Pipes) accurately', async () => {
  const { rows, fileName } = await extractRowsFromLocalPdf(
    'public/assets/aistudio/PDA-GYS-MV_STD_38-DISCHARGE-9060_MT_STEEL_PIPES_f9da1a21.pdf'
  );
  const parsed = parsePdaFromRows(rows, fileName);

  assert.equal(parsed.division, 'Charter Agent');
  assert.equal(parsed.pdaRevision, 'R0');
  assert.equal(parsed.cliente, 'OLDENDORFF CARRIERS LTD');
  assert.equal(parsed.buque, 'MV STD 38');
  assert.match(parsed.puerto, /Guaymas/i);
  assert.match(parsed.proposito, /DISCHARGE.*STEEL PIPES.*9,060/i);
  assert.equal(parsed.portCrewChargesUsd, 38063.8);
  assert.equal(parsed.agencyChargesUsd, 3950);
  assert.equal(parsed.totalPdaUsd, 42013.8);

  const portCrewItems = parsed.cargos.filter((c) => c.categoria === 'PORT_CREW');
  const agencyItems = parsed.cargos.filter((c) => c.categoria === 'AGENCY');
  assert.equal(portCrewItems.length, 10);
  assert.equal(agencyItems.length, 4);

  const sumPortCrew = Number(
    portCrewItems.reduce((acc, c) => acc + c.montoPda, 0).toFixed(2)
  );
  const sumAgency = Number(agencyItems.reduce((acc, c) => acc + c.montoPda, 0).toFixed(2));
  assert.equal(sumPortCrew, 38063.82);
  assert.ok(Math.abs(sumPortCrew - parsed.portCrewChargesUsd) <= 0.05);
  assert.equal(sumAgency, 3950);
});

test('parses real Charter PDA PDF #2 (HYUNDAI DUBAI - Progreso Cargo Project) accurately', async () => {
  const { rows, fileName } = await extractRowsFromLocalPdf(
    'public/assets/aistudio/PDA-PRG-HYUNDAI_DUBAI-DISCHARGE-CARGO_PROJETC__1__9fd740a5.pdf'
  );
  const parsed = parsePdaFromRows(rows, fileName);

  assert.equal(parsed.division, 'Charter Agent');
  assert.equal(parsed.cliente, 'BULK LINER & HEAVYLIFT TEAM');
  assert.equal(parsed.buque, 'HYUNDAI DUBAI');
  assert.match(parsed.puerto, /Progreso/i);
  assert.equal(parsed.portCrewChargesUsd, 49484.15);
  assert.equal(parsed.agencyChargesUsd, 4300);
  assert.equal(parsed.totalPdaUsd, 53784.15);

  const portCrewItems = parsed.cargos.filter((c) => c.categoria === 'PORT_CREW');
  const agencyItems = parsed.cargos.filter((c) => c.categoria === 'AGENCY');
  assert.equal(portCrewItems.length, 11);
  assert.equal(agencyItems.length, 4);

  const sumPortCrew = Number(
    portCrewItems.reduce((acc, c) => acc + c.montoPda, 0).toFixed(2)
  );
  const sumAgency = Number(agencyItems.reduce((acc, c) => acc + c.montoPda, 0).toFixed(2));
  assert.equal(sumPortCrew, 49484.16);
  assert.ok(Math.abs(sumPortCrew - parsed.portCrewChargesUsd) <= 0.05);
  assert.equal(sumAgency, 4300);
});
