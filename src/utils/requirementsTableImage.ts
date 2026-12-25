import type { Requirement } from '../types/iss.ts';
import {
  getLatestObservation,
  summarizeRequirements,
  type RequirementsReportOptions,
} from './requirementsReport.ts';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const clean = String(text || '—').replace(/\s+/g, ' ').trim();
  if (!clean) return ['—'];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(last + '…').width > maxWidth && last.length > 3) {
      last = last.slice(0, -1);
    }
    const joinedAll = words.join(' ');
    if (lines.join(' ').length < joinedAll.length) {
      lines[maxLines - 1] = `${last.replace(/[.,;:\s]+$/, '')}…`;
    }
  }
  return lines;
}

/**
 * Renders a crisp high-DPI (2x Retina) Apple-style requirements table onto a PNG Blob
 * so users can paste or attach a clean, non-wrapping table directly in WhatsApp or Teams.
 */
export async function renderRequirementsTablePngBlob(
  requirements: Requirement[],
  options: RequirementsReportOptions
): Promise<Blob> {
  const scale = 2;
  const width = 1260;
  const padX = 44;
  const headerH = 118;
  const tableHeaderH = 42;
  const footerH = 44;
  const lineH = 18;

  const cols = options.includeLatestObservation
    ? [
        { label: 'FOLIO / FECHA', width: 148 },
        { label: 'CATEGORÍA', width: 132 },
        { label: 'BUQUE / PUERTO', width: 206 },
        { label: 'ASUNTO Y DETALLE', width: 300 },
        { label: 'ESTATUS', width: 162 },
        { label: 'ÚLTIMA OBSERVACIÓN', width: 224 },
      ]
    : [
        { label: 'FOLIO / FECHA', width: 165 },
        { label: 'CATEGORÍA', width: 155 },
        { label: 'BUQUE / PUERTO', width: 245 },
        { label: 'ASUNTO Y DETALLE', width: 437 },
        { label: 'ESTATUS', width: 170 },
      ];

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const rowLayouts = requirements.map((req) => {
    const subjectLines = wrapCanvasText(mctx, req.asunto, cols[3].width - 20, 3);
    const noteText = options.includeLatestObservation ? getLatestObservation(req.observaciones) : '';
    const noteLines = options.includeLatestObservation
      ? wrapCanvasText(mctx, noteText || 'Sin observaciones', cols[5].width - 20, 3)
      : [];
    const maxLines = Math.max(2, subjectLines.length, noteLines.length);
    const rowHeight = Math.max(58, maxLines * lineH + 22);
    return { req, subjectLines, noteLines, rowHeight };
  });

  const bodyH =
    rowLayouts.length > 0
      ? rowLayouts.reduce((acc, r) => acc + r.rowHeight, 0)
      : 84;
  const totalHeight = headerH + tableHeaderH + bodyH + footerH + 32;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Canvas Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, totalHeight);

  // Header Band
  const { total, openCount, closedCount } = summarizeRequirements(requirements);
  ctx.fillStyle = '#1d1d1f';
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`${options.companyName.toUpperCase()} · ${options.generatedAtLabel}`, padX, 38);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Reporte de Requerimientos Operativos', padX, 74);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '400 13.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    `${options.scopeLabel}  ·  ${total} registrados  ·  ${openCount} en proceso  ·  ${closedCount} finalizados`,
    padX,
    99
  );

  // Table Container Origin
  let y = headerH + 20;
  const tableW = width - padX * 2;

  // Table Header Bar
  ctx.fillStyle = '#f5f5f7';
  ctx.fillRect(padX, y, tableW, tableHeaderH);
  ctx.strokeStyle = '#e8e8ed';
  ctx.lineWidth = 1;
  ctx.strokeRect(padX, y, tableW, tableHeaderH);

  let colX = padX;
  ctx.fillStyle = '#6e6e73';
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  for (const col of cols) {
    ctx.fillText(col.label, colX + 12, y + 25);
    colX += col.width;
  }

  y += tableHeaderH;

  if (rowLayouts.length === 0) {
    ctx.fillStyle = '#6e6e73';
    ctx.font = '400 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('No hay requerimientos para mostrar en este reporte.', padX + 16, y + 46);
    y += 84;
  } else {
    rowLayouts.forEach((row, idx) => {
      const { req, subjectLines, noteLines, rowHeight } = row;
      ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#fbfbfd';
      ctx.fillRect(padX, y, tableW, rowHeight);

      ctx.strokeStyle = '#e8e8ed';
      ctx.beginPath();
      ctx.moveTo(padX, y + rowHeight);
      ctx.lineTo(padX + tableW, y + rowHeight);
      ctx.stroke();

      let x = padX;

      // Col 0: Folio & Fecha
      ctx.fillStyle = '#1d1d1f';
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(req.id, x + 12, y + 24);
      ctx.fillStyle = '#6e6e73';
      ctx.font = '400 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(req.fecha, x + 12, y + 42);
      x += cols[0].width;

      // Col 1: Categoría
      ctx.fillStyle = '#0071e3';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const catLines = wrapCanvasText(ctx, req.tipo, cols[1].width - 18, 2);
      catLines.forEach((line, i) => ctx.fillText(line, x + 12, y + 25 + i * 16));
      x += cols[1].width;

      // Col 2: Buque / Puerto
      ctx.fillStyle = '#1d1d1f';
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(wrapCanvasText(ctx, req.buque, cols[2].width - 18, 1)[0], x + 12, y + 24);
      ctx.fillStyle = '#6e6e73';
      ctx.font = '400 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(wrapCanvasText(ctx, req.puerto, cols[2].width - 18, 1)[0], x + 12, y + 43);
      x += cols[2].width;

      // Col 3: Asunto
      ctx.fillStyle = '#1d1d1f';
      ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      subjectLines.forEach((line, i) => ctx.fillText(line, x + 12, y + 24 + i * lineH));
      x += cols[3].width;

      // Col 4: Estatus
      const isClosed = req.estatus === 'FINALIZADO';
      ctx.fillStyle = isClosed ? '#15803d' : '#b45309';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(isClosed ? 'FINALIZADO' : 'EN PROCESO', x + 12, y + 24);
      if (req.tiempoRespuesta) {
        ctx.fillStyle = '#6e6e73';
        ctx.font = '400 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        const respText = wrapCanvasText(ctx, `Resp: ${req.tiempoRespuesta}`, cols[4].width - 20, 1)[0];
        ctx.fillText(respText, x + 12, y + 42);
      }
      x += cols[4].width;

      // Col 5: Latest Observation
      if (options.includeLatestObservation && cols[5]) {
        ctx.fillStyle = '#6e6e73';
        ctx.font = '400 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        noteLines.forEach((line, i) => ctx.fillText(line, x + 12, y + 24 + i * lineH));
      }

      y += rowHeight;
    });
  }

  // Outer table border
  ctx.strokeStyle = '#e8e8ed';
  ctx.strokeRect(padX, headerH + 20, tableW, y - (headerH + 20));

  // Quiet Footer
  ctx.fillStyle = '#86868b';
  ctx.font = '400 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    `${options.companyName} · Documento generado para distribución interna vía WhatsApp / Microsoft Teams`,
    padX,
    y + 28
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('No se pudo generar la imagen PNG del reporte.'));
    }, 'image/png');
  });
}
