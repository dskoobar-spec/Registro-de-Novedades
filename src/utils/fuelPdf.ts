import type { FleetFuelReport } from './vehicles.ts';

function sanitizePdfText(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Self-contained client-side PDF generator (ported from ISSFuelPDF)
 * Produces a crisp vector PDF report of vehicle utilization and partial fuel refills.
 */
export function buildFuelReportPdfBlob(report: FleetFuelReport, periodLabel: string): Blob {
  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = 760;

  const newPage = () => {
    if (cmds.length > 0) pages.push(cmds);
    cmds = [];
    // Header bar
    cmds.push('0.11 0.11 0.12 rg 40 770 532 36 re f');
    cmds.push('1 1 1 rg BT /F2 12 Tf 52 784 Td (ISS MARINE SERVICES MEXICO - CONTROL VEHICULAR Y COMBUSTIBLE) Tj ET');
    cmds.push(`0.85 0.85 0.88 rg BT /F1 8 Tf 420 784 Td (${sanitizePdfText(periodLabel)}) Tj ET`);
    y = 746;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < 56) newPage();
  };

  const text = (x: number, ypos: number, str: string, size = 9, bold = false, rgb = '0.11 0.11 0.12') => {
    cmds.push(`${rgb} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${ypos} Td (${sanitizePdfText(str)}) Tj ET`);
  };

  const line = (x1: number, y1: number, x2: number, y2: number, gray = 0.88) => {
    cmds.push(`${gray} ${gray} ${gray} RG 0.6 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  newPage();

  // KPI summary box
  cmds.push('0.96 0.96 0.97 rg 40 694 532 44 re f');
  text(52, 722, 'KILOMETROS DE USO', 7.5, true, '0.43 0.43 0.45');
  text(52, 706, `${report.totalKm.toLocaleString('es-MX')} km`, 12, true);

  text(185, 722, 'LITROS CARGADOS', 7.5, true, '0.43 0.43 0.45');
  text(185, 706, `${report.totalLitros.toLocaleString('es-MX')} L`, 12, true);

  text(318, 722, 'IMPORTE RECARGAS', 7.5, true, '0.43 0.43 0.45');
  const impParts: string[] = [];
  if (report.importeByCurrency.MXN > 0) impParts.push(`MXN $${report.importeByCurrency.MXN.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`);
  if (report.importeByCurrency.USD > 0) impParts.push(`USD $${report.importeByCurrency.USD.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`);
  text(318, 706, impParts.join(' | ') || 'MXN $0.00', 10, true);

  text(470, 722, 'RENDIMIENTO EST.', 7.5, true, '0.43 0.43 0.45');
  text(470, 706, report.rendimientoEstimado ? `${report.rendimientoEstimado} km/L` : 'N/D', 12, true);

  y = 674;
  text(40, y, 'Nota metodologica: El rendimiento es estimado por recargas parciales (km de uso / litros del periodo).', 8, false, '0.43 0.43 0.45');
  y -= 24;

  // Section 1: Summary by Vehicle
  text(40, y, 'RESUMEN POR VEHICULO', 10, true);
  y -= 14;
  line(40, y + 6, 572, y + 6, 0.78);
  text(40, y - 4, 'UNIDAD / PLACAS', 8, true, '0.43 0.43 0.45');
  text(230, y - 4, 'KM USO', 8, true, '0.43 0.43 0.45');
  text(310, y - 4, 'LITROS', 8, true, '0.43 0.43 0.45');
  text(385, y - 4, 'IMPORTE', 8, true, '0.43 0.43 0.45');
  text(500, y - 4, 'KM/L', 8, true, '0.43 0.43 0.45');
  y -= 16;

  for (const row of report.byVehicle) {
    ensureSpace(18);
    text(40, y, `${row.vehicle.nombre} (${row.vehicle.placas})`.slice(0, 34), 8.5);
    text(230, y, `${row.km.toLocaleString('es-MX')} km`, 8.5);
    text(310, y, `${row.litros.toLocaleString('es-MX')} L`, 8.5);
    const vImp = [
      row.importeByCurrency.MXN > 0 ? `MXN $${row.importeByCurrency.MXN.toFixed(2)}` : '',
      row.importeByCurrency.USD > 0 ? `USD $${row.importeByCurrency.USD.toFixed(2)}` : '',
    ].filter(Boolean).join(' / ') || '$0.00';
    text(385, y, vImp.slice(0, 22), 8.5);
    text(500, y, row.rendimiento ? `${row.rendimiento}` : '—', 8.5);
    y -= 14;
    line(40, y + 4, 572, y + 4, 0.92);
  }

  y -= 14;
  ensureSpace(40);
  text(40, y, `RECARGAS DE COMBUSTIBLE (${report.filteredFills.length})`, 10, true);
  y -= 16;
  text(40, y, 'FECHA', 8, true, '0.43 0.43 0.45');
  text(130, y, 'ESTACION / TICKET', 8, true, '0.43 0.43 0.45');
  text(300, y, 'ODOMETRO', 8, true, '0.43 0.43 0.45');
  text(380, y, 'LITROS', 8, true, '0.43 0.43 0.45');
  text(450, y, 'IMPORTE', 8, true, '0.43 0.43 0.45');
  y -= 14;

  for (const fill of report.filteredFills) {
    ensureSpace(16);
    text(40, y, fill.fecha.replace('T', ' ').slice(0, 16), 8);
    text(130, y, `${fill.estacion} #${fill.ticket || 'S/T'}`.slice(0, 30), 8);
    text(300, y, `${fill.odometro.toLocaleString('es-MX')} km`, 8);
    text(380, y, `${fill.litros.toFixed(2)} L`, 8);
    text(450, y, `${fill.moneda} $${fill.importe.toFixed(2)}`, 8);
    y -= 13;
  }

  y -= 14;
  ensureSpace(40);
  text(40, y, `USOS Y RECORRIDOS (${report.filteredTrips.length})`, 10, true);
  y -= 16;
  text(40, y, 'INICIO', 8, true, '0.43 0.43 0.45');
  text(130, y, 'CONDUCTOR', 8, true, '0.43 0.43 0.45');
  text(250, y, 'RUTA / MOTIVO', 8, true, '0.43 0.43 0.45');
  text(445, y, 'ODOMETRO', 8, true, '0.43 0.43 0.45');
  text(525, y, 'KM', 8, true, '0.43 0.43 0.45');
  y -= 14;

  for (const trip of report.filteredTrips) {
    ensureSpace(16);
    text(40, y, trip.inicio.replace('T', ' ').slice(0, 16), 8);
    text(130, y, trip.conductor.slice(0, 20), 8);
    text(250, y, `${trip.ruta} - ${trip.motivo}`.slice(0, 34), 8);
    text(445, y, `${trip.odoInicio}-${trip.odoFin}`, 8);
    text(525, y, `${trip.km} km`, 8);
    y -= 13;
  }

  pages.push(cmds);

  // Assemble minimal valid PDF 1.4 document
  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pageIds: number[] = [];

  for (const p of pages) {
    const stream = p.join('\n');
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent PAGES_REF 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  const pagesId = addObj(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  );
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  // Replace PAGES_REF placeholder
  for (let i = 0; i < objects.length; i++) {
    objects[i] = objects[i].replace(/PAGES_REF/g, String(pagesId));
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}
