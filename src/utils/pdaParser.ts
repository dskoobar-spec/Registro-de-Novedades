import type { AgencyDivision, CurrencyCode, PdaChargeItem } from '../types/iss.ts';
import { finRound } from './finance.ts';

export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
}

export interface PdfRow {
  y: number;
  items: PdfTextItem[];
}

export interface ParsedPdaDocument {
  pdaRef: string;
  pdaRevision: string;
  division: AgencyDivision;
  cliente: string;
  buque: string;
  puerto: string;
  proposito: string;
  pdaFecha: string;
  portStay: string;
  moneda: CurrencyCode;
  totalPdaUsd: number;
  totalPdaMxn: number | null;
  portCrewChargesUsd: number;
  agencyChargesUsd: number;
  cargos: PdaChargeItem[];
  sourceFileName: string;
}

function cleanText(raw: string): string {
  return String(raw || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Groups positioned PDF text runs into logical horizontal rows.
 * Handles Excel-to-PDF exports where currency cells sit 2–4 pt higher than row labels,
 * without accidentally merging two consecutive rows that each have a left-column label.
 */
export function groupPdfTextItemsToRows(items: PdfTextItem[], yTolerance = 4.5): PdfRow[] {
  const cleaned = items
    .map((item) => ({ ...item, str: cleanText(item.str) }))
    .filter((item) => item.str.length > 0);

  // Sort top-to-bottom (descending Y in PDF coordinate space), then left-to-right
  cleaned.sort((a, b) => b.y - a.y || a.x - b.x);

  const rows: PdfRow[] = [];

  for (const item of cleaned) {
    let targetRow: PdfRow | null = null;
    for (let i = rows.length - 1; i >= 0; i--) {
      const candidate = rows[i];
      const dy = Math.abs(candidate.y - item.y);
      if (dy > yTolerance) {
        if (candidate.y - item.y > yTolerance + 2) break;
        continue;
      }
      // Guard: never merge two distinct left-column labels stacked vertically (> 1.6pt apart)
      const itemIsLeftLabel = item.x < 165;
      const candidateHasLeftLabel = candidate.items.some((it) => it.x < 165);
      if (itemIsLeftLabel && candidateHasLeftLabel && dy > 1.6) {
        continue;
      }
      targetRow = candidate;
      break;
    }

    if (targetRow) {
      targetRow.items.push(item);
      // Anchor row Y to left-column label when present for stable neighbor distances
      if (item.x < 165) {
        targetRow.y = item.y;
      }
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
  }
  rows.sort((a, b) => b.y - a.y);
  return rows;
}

export function parseCurrencyAmount(raw: string): number {
  const cleaned = cleanText(raw);
  if (!cleaned) return 0;
  // Dash-only accounting zero: "$ -", "($ -)", "-"
  if (/^[\s$()\-–—]+$/.test(cleaned)) return 0;
  // Excel positive accounting currency in ISS PDAs uses parentheses e.g. ($ 1,796.14)
  const match = cleaned.match(/(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/);
  if (!match) return 0;
  const numeric = Number(`${match[1].replace(/,/g, '')}.${match[2] || '00'}`);
  return Number.isFinite(numeric) ? finRound(numeric) : 0;
}

function extractRevisionAndRef(
  invoiceNumber: string,
  fileName: string
): { pdaRef: string; pdaRevision: string } {
  const baseName = cleanText(
    fileName
      .replace(/\.pdf$/i, '')
      .replace(/_[a-f0-9]{8}$/i, '') // strip uploaded asset hash suffix if present
      .replace(/_/g, ' ')
  );

  const revSource = `${invoiceNumber} ${baseName}`;
  const revMatch = revSource.match(/\b(R\d+|REV\.?\s*\d+)\b/i);
  const pdaRevision = revMatch
    ? revMatch[1].toUpperCase().replace(/^REV\.?\s*/, 'R')
    : 'R0';

  const pdaRef = cleanText(invoiceNumber) || baseName.slice(0, 90) || 'PDA';
  return { pdaRef, pdaRevision };
}

function joinRange(items: PdfTextItem[], minX: number, maxX: number): string {
  return cleanText(
    items
      .filter((it) => it.x >= minX && it.x < maxX)
      .map((it) => it.str)
      .join(' ')
  );
}

function stripLeadingLabel(text: string, labelPattern: RegExp): string {
  return cleanText(text.replace(labelPattern, ''));
}

function normalizePortDisplay(rawPort: string): string {
  const cleaned = cleanText(rawPort).replace(/;/g, ',');
  if (!cleaned) return '';
  return cleaned
    .replace(/^PUERTO\s+DE\s+/i, '')
    .split(/\s+/)
    .map((word) => {
      if (/^(MX|SON|YUC|VER|TAM|BC|SIN|COL|GRO|CAMP|TAB|QROO),?$/i.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function inferDivision(purpose: string, cargos: PdaChargeItem[]): AgencyDivision {
  const p = purpose.toUpperCase();
  if (
    /CREW\s*CHANGE|HUSBANDRY|SIGNER|MEDICAL|SPARE\s*PART|CASH\s*TO\s*MASTER|CTM|PROVISION/.test(p)
  ) {
    return 'Husbandry Agent';
  }
  if (/DISCHARGE|LOAD|CARGO|BUNKERING|CHARTER/.test(p)) {
    return 'Charter Agent';
  }
  const hasPortDues = cargos.some((c) =>
    /PORT\s*DUES|DOCKAGE|PILOTAGE|TOWAGE|TUGS|HARBOR\s*MASTER|LINES\s*SERVICE/i.test(c.concepto)
  );
  if (hasPortDues) return 'Charter Agent';
  const hasCrew = cargos.some((c) => /CREW|SHORE\s*PASS|HUSBANDRY|INAMI/i.test(c.concepto));
  return hasCrew ? 'Husbandry Agent' : 'Charter Agent';
}

/**
 * Parses an ISS Proforma Disbursement Account (PDA) from grouped PDF rows.
 * Intentionally ignores bank / receiving account sections per business requirement.
 */
export function parsePdaFromRows(rows: PdfRow[], fileName = 'PDA.pdf'): ParsedPdaDocument {
  let pdaFecha = '';
  let invoiceNumber = '';
  let cliente = '';
  let buque = '';
  let puerto = '';
  let purpose = '';
  let cargo = '';
  let quantity = '';
  let portStay = '';

  // 1) Parse header metadata before the charge tables
  let vesselHeaderRowIdx = -1;
  let vesselValueMinX = 340;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const fullLine = cleanText(row.items.map((it) => it.str).join(' '));
    if (/^Crew\s+Charges\b/i.test(fullLine) || /^Port\s+Charges\b/i.test(fullLine)) {
      break;
    }

    // Date: Dec 4th, 2026.
    if (/\bDate:/i.test(fullLine)) {
      const m = fullLine.match(/Date:\s*(.+)$/i);
      if (m) pdaFecha = cleanText(m[1]).replace(/\.$/, '');
    }

    // INVOICE NUMBER: ...
    if (/INVOICE\s+NUMBER:/i.test(fullLine)) {
      const m = fullLine.match(/INVOICE\s+NUMBER:\s*(.*)$/i);
      if (m && cleanText(m[1])) {
        invoiceNumber = cleanText(m[1]);
      }
    }

    // PRINCIPAL & VESSEL row
    const vesselLabelItem = row.items.find((it) => /^VESSEL:?$/i.test(it.str));
    if (/PRINCIPAL:/i.test(fullLine)) {
      const rightSplitX = vesselLabelItem ? vesselLabelItem.x - 4 : 335;
      const leftText = joinRange(row.items, 0, rightSplitX);
      cliente = stripLeadingLabel(leftText, /^PRINCIPAL:\s*/i);
      if (vesselLabelItem) {
        vesselHeaderRowIdx = i;
        vesselValueMinX = vesselLabelItem.x + 25;
        const rightText = joinRange(row.items, vesselLabelItem.x, 650);
        buque = stripLeadingLabel(rightText, /^VESSEL:\s*/i);
      }
    } else if (
      vesselHeaderRowIdx === i - 1 &&
      buque &&
      !/\b(DWT|GRT|LOA|BEAM|PORT|PURPOSE|CARGO|ETA):/i.test(fullLine)
    ) {
      // Handle wrapped vessel name (e.g. "MV AFRICAN" on line 1, "RAIL" on line 2)
      const continuation = joinRange(row.items, vesselValueMinX, 560);
      if (
        continuation &&
        !/^(DWT|GRT|LOA|BEAM|ETA|PORT|PURPOSE|CARGO|MT|MTS)\b/i.test(continuation) &&
        !/^\d[\d,.\s]*(MT|MTS|CBM|HRS)?$/i.test(continuation)
      ) {
        buque = cleanText(`${buque} ${continuation}`);
      }
    }

    // PORT: ... (stop before DWT column)
    if (/^PORT:/i.test(fullLine)) {
      const dwtItem = row.items.find((it) => /^DWT:?$/i.test(it.str));
      const splitX = dwtItem ? dwtItem.x - 4 : 335;
      puerto = normalizePortDisplay(stripLeadingLabel(joinRange(row.items, 0, splitX), /^PORT:\s*/i));
    }

    // PURPOSE: ...
    if (/^PURPOSE:/i.test(fullLine)) {
      const rightItem = row.items.find((it) => /^(GRT|DWT|LOA|BEAM|ETA):?$/i.test(it.str));
      const splitX = rightItem ? rightItem.x - 4 : 335;
      purpose = stripLeadingLabel(joinRange(row.items, 0, splitX), /^PURPOSE:\s*/i);
    }

    // CARGO: ...
    if (/^CARGO:/i.test(fullLine)) {
      const rightItem = row.items.find((it) => /^(GRT|DWT|LOA|BEAM|ETA):?$/i.test(it.str));
      const splitX = rightItem ? rightItem.x - 4 : 335;
      cargo = stripLeadingLabel(joinRange(row.items, 0, splitX), /^CARGO:\s*/i);
    }

    // QUANTITY: ...
    if (/^QUANTITY:/i.test(fullLine)) {
      const rightItem = row.items.find((it) => /^(LOA|GRT|BEAM|ETA):?$/i.test(it.str));
      const splitX = rightItem ? rightItem.x - 4 : 335;
      quantity = stripLeadingLabel(joinRange(row.items, 0, splitX), /^QUANTITY:\s*/i);
    }

    // PORT STAY: ...
    if (/^PORT\s+STAY:/i.test(fullLine)) {
      const rightItem = row.items.find((it) => /^ETA:?$/i.test(it.str));
      const splitX = rightItem ? rightItem.x - 4 : 335;
      const stayText = stripLeadingLabel(joinRange(row.items, 0, splitX), /^PORT\s+STAY:\s*/i);
      const compactStay = stayText.match(/^(\d+\s*HRS(?:\s*\d+\s*days[^/]*)?)/i);
      portStay = cleanText(compactStay ? compactStay[1] : stayText).slice(0, 75);
    }
  }

  // 2) Parse Charge Tables (PORT_CREW and AGENCY) and stop BEFORE Bank Details / Disclaimer
  let section: 'NONE' | 'PORT_CREW' | 'AGENCY' = 'NONE';
  let remarksMinX = 170;
  let usdMinX = 430;
  let mxnMinX: number | null = null;

  const cargos: PdaChargeItem[] = [];
  let portCrewSubTotalUsd = 0;
  let agencySubTotalUsd = 0;
  let grandTotalUsd = 0;
  let grandTotalMxn: number | null = null;

  for (const row of rows) {
    const fullLine = cleanText(row.items.map((it) => it.str).join(' '));

    // Strictly stop once disclaimer / office / bank details begin (never read bank details)
    if (
      /Indicative\s+rate|Bank\s+Details|DISCLAIMER|Office\s+Full\s+Style/i.test(fullLine)
    ) {
      break;
    }

    // Detect table header rows & calibrate column X boundaries dynamically
    const isPortCrewHeader =
      /(Crew\s+Charges|Port\s+Charges|Port\s+Disbursements)/i.test(fullLine) &&
      /Remarks/i.test(fullLine);
    const isAgencyHeader = /Agency\s+Charges/i.test(fullLine) && /Remarks/i.test(fullLine);

    if (isPortCrewHeader || isAgencyHeader) {
      section = isAgencyHeader ? 'AGENCY' : 'PORT_CREW';
      const remarksItem = row.items.find((it) => /^Remarks$/i.test(it.str));
      const usdItem = row.items.find((it) => /^USD$/i.test(it.str));
      const mxnItem = row.items.find((it) => /^MXN\b/i.test(it.str));

      if (remarksItem) {
        // Remarks column starts right after left concept column (~170)
        remarksMinX = Math.min(174, remarksItem.x - 10);
      }
      if (usdItem && mxnItem) {
        // Two-column layout (USD + MXN Pesos)
        usdMinX = usdItem.x - 36;
        mxnMinX = Math.floor((usdItem.x + mxnItem.x) / 2) + 8;
      } else if (usdItem) {
        // Single-column layout (USD only)
        usdMinX = Math.min(440, usdItem.x - 50);
        mxnMinX = null;
      }
      continue;
    }

    // Grand Total Estimate row
    if (/Grand\s+Total\s+Estimate/i.test(fullLine)) {
      const usdRaw = joinRange(row.items, usdMinX, mxnMinX ?? 900);
      grandTotalUsd = parseCurrencyAmount(usdRaw);
      if (mxnMinX !== null) {
        const mxnRaw = joinRange(row.items, mxnMinX, 900);
        const mxnVal = parseCurrencyAmount(mxnRaw);
        if (mxnVal > 0) grandTotalMxn = mxnVal;
      }
      section = 'NONE';
      continue;
    }

    if (section === 'NONE') continue;

    // Skip notice banners inside Agency Charges table ("100% Advance of the Pda sent 7 days...")
    if (/100%\s+Advance\s+of\s+the\s+Pda/i.test(fullLine)) {
      continue;
    }

    // Sub Total row
    if (/Sub\s*Total:?/i.test(fullLine)) {
      const usdRaw = joinRange(row.items, usdMinX, mxnMinX ?? 900);
      const val = parseCurrencyAmount(usdRaw);
      if (section === 'PORT_CREW') {
        portCrewSubTotalUsd = val;
      } else if (section === 'AGENCY') {
        agencySubTotalUsd = val;
      }
      section = 'NONE';
      continue;
    }

    // Regular charge line item
    const concepto = joinRange(row.items, 0, remarksMinX);
    const remarks = joinRange(row.items, remarksMinX, usdMinX);
    const usdRaw = joinRange(row.items, usdMinX, mxnMinX ?? 900);
    const montoUsd = parseCurrencyAmount(usdRaw);

    if (!concepto) continue;

    cargos.push({
      id: `CHG-${section === 'AGENCY' ? 'AG' : 'PC'}-${cargos.length + 1}`,
      categoria: section,
      concepto,
      remarks,
      montoPda: montoUsd,
      montoFda: montoUsd,
      verificado: false,
      notaCambio: '',
      esNuevoFda: false,
    });
  }

  // Fallback sums if Sub Total / Grand Total wasn't explicitly read
  const computedPortCrew = finRound(
    cargos
      .filter((c) => c.categoria === 'PORT_CREW')
      .reduce((acc, c) => acc + c.montoPda, 0)
  );
  const computedAgency = finRound(
    cargos
      .filter((c) => c.categoria === 'AGENCY')
      .reduce((acc, c) => acc + c.montoPda, 0)
  );

  const portCrewChargesUsd = portCrewSubTotalUsd > 0 ? portCrewSubTotalUsd : computedPortCrew;
  const agencyChargesUsd = agencySubTotalUsd > 0 ? agencySubTotalUsd : computedAgency;
  const totalPdaUsd =
    grandTotalUsd > 0 ? grandTotalUsd : finRound(portCrewChargesUsd + agencyChargesUsd);

  const propositoParts = [purpose, cargo, quantity].filter(Boolean);
  const proposito = propositoParts.join(' · ').slice(0, 220);
  const division = inferDivision(proposito, cargos);
  const { pdaRef, pdaRevision } = extractRevisionAndRef(invoiceNumber, fileName);

  return {
    pdaRef,
    pdaRevision,
    division,
    cliente,
    buque: buque.toUpperCase(),
    puerto,
    proposito,
    pdaFecha,
    portStay,
    moneda: 'USD',
    totalPdaUsd,
    totalPdaMxn: grandTotalMxn,
    portCrewChargesUsd,
    agencyChargesUsd,
    cargos,
    sourceFileName: fileName,
  };
}

/**
 * Browser entry point: reads an uploaded PDA PDF file locally via pdfjs-dist
 * and returns structured fields + itemized charges for the PDA vs FDA comparator.
 */
export async function parsePdaPdfFile(file: File): Promise<ParsedPdaDocument> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  if (pdfjsLib.GlobalWorkerOptions && workerModule?.default) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
  }

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const allItems: PdfTextItem[] = [];
  // PDAs are 1–2 pages; offset subsequent pages downward in Y so ordering stays intact
  const maxPages = Math.min(pdf.numPages, 3);
  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const yOffset = (pageNum - 1) * -1000;
    for (const rawItem of content.items) {
      if (!('str' in rawItem) || !Array.isArray(rawItem.transform)) continue;
      const str = String(rawItem.str || '').trim();
      if (!str) continue;
      allItems.push({
        str,
        x: Math.round(rawItem.transform[4]),
        y: Math.round(rawItem.transform[5]) + yOffset,
      });
    }
  }

  const rows = groupPdfTextItemsToRows(allItems);
  const parsed = parsePdaFromRows(rows, file.name);
  if (!parsed.buque && !parsed.cliente && parsed.cargos.length === 0) {
    throw new Error(
      'No se detectó el formato de PDA en este PDF. Verifica que sea una Proforma Disbursement Account con texto seleccionable.'
    );
  }
  return parsed;
}
