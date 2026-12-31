import type { Requirement } from '../types/iss.ts';

export interface RequirementsReportOptions {
  companyName: string;
  scopeLabel: string;
  generatedAtLabel: string;
  includeLatestObservation: boolean;
}

export interface ObservationEntry {
  timestamp: string;
  author: string;
  text: string;
}

export function getLatestObservation(observaciones: string): string {
  const lines = String(observaciones || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines[lines.length - 1] : '';
}

export function parseObservationEntries(observaciones: string): ObservationEntry[] {
  const lines = String(observaciones || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line) => {
    let rest = line;
    let timestamp = '';
    let author = '';

    const stampMatch = rest.match(/^\[([^\]]+)\]\s*(.*)$/);
    if (stampMatch) {
      timestamp = stampMatch[1].trim();
      rest = stampMatch[2].trim();
    }

    const authorMatch = rest.match(/^\(([^)]+)\)\s*(.*)$/);
    if (authorMatch) {
      author = authorMatch[1].trim();
      rest = authorMatch[2].trim();
    }

    return {
      timestamp,
      author,
      text: rest || line,
    };
  });
}

export function parseResponseDurationMinutes(duration: string): number | null {
  const raw = String(duration || '').trim();
  if (!raw) return null;
  const hrsMatch = raw.match(/(\d+)\s*h(?:rs?)?/i);
  const minsMatch = raw.match(/(\d+)\s*m(?:in)?/i);
  if (!hrsMatch && !minsMatch) return null;
  const hrs = hrsMatch ? Number(hrsMatch[1]) : 0;
  const mins = minsMatch ? Number(minsMatch[1]) : 0;
  return hrs * 60 + mins;
}

export function computeAverageResponseLabel(requirements: Requirement[]): {
  label: string;
  sampleCount: number;
} {
  const minutesList = requirements
    .filter((r) => r.estatus === 'FINALIZADO')
    .map((r) => parseResponseDurationMinutes(r.tiempoRespuesta))
    .filter((m): m is number => m !== null && Number.isFinite(m));

  if (minutesList.length === 0) {
    return { label: '—', sampleCount: 0 };
  }

  const avgMins = Math.round(
    minutesList.reduce((acc, v) => acc + v, 0) / minutesList.length
  );
  const hrs = Math.floor(avgMins / 60);
  const mins = avgMins % 60;
  return {
    label: hrs > 0 ? `${hrs} h ${mins} min` : `${mins} min`,
    sampleCount: minutesList.length,
  };
}

function escapeMarkdownCell(value: string): string {
  return String(value || '—')
    .replace(/\r?\n/g, ' ')
    .replace(/\|/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function truncateText(value: string, max = 110): string {
  const clean = String(value || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function summarizeRequirements(requirements: Requirement[]) {
  const openCount = requirements.filter((r) => r.estatus === 'EN PROCESO').length;
  const closedCount = requirements.filter((r) => r.estatus === 'FINALIZADO').length;
  return { total: requirements.length, openCount, closedCount };
}

/**
 * Generates a structured message formatted natively for WhatsApp (*bold*, _italic_, clean line rhythm).
 */
export function buildWhatsAppReport(
  requirements: Requirement[],
  options: RequirementsReportOptions
): string {
  const { total, openCount, closedCount } = summarizeRequirements(requirements);
  const lines: string[] = [
    `*${options.companyName.toUpperCase()}*`,
    `*Reporte de Requerimientos Operativos*`,
    `_${options.scopeLabel} · ${options.generatedAtLabel}_`,
    `Resumen: *${total}* total (${openCount} en proceso · ${closedCount} finalizados)`,
    '────────────────────────',
  ];

  if (requirements.length === 0) {
    lines.push('Sin requerimientos registrados para el filtro seleccionado.');
    return lines.join('\n');
  }

  requirements.forEach((req, idx) => {
    const statusLabel = req.estatus === 'FINALIZADO' ? 'FINALIZADO' : 'EN PROCESO';
    const latestNote = options.includeLatestObservation
      ? getLatestObservation(req.observaciones)
      : '';

    lines.push(
      `*${idx + 1}. ${req.buque}* — ${req.puerto}`,
      `   • Categoría: *${req.tipo}* | Folio: \`${req.id}\``,
      `   • Asunto: ${truncateText(req.asunto, 120)}`,
      `   • Estatus: *${statusLabel}* (${req.fecha}${req.tiempoRespuesta ? ` · Resp: ${req.tiempoRespuesta}` : ''})`
    );
    if (latestNote) {
      lines.push(`   • Seguimiento: _${truncateText(latestNote, 130)}_`);
    }
    if (idx < requirements.length - 1) {
      lines.push('');
    }
  });

  return lines.join('\n');
}

/**
 * Generates a clean Markdown pipe table ready to paste into Microsoft Teams chats/channels.
 */
export function buildTeamsMarkdownTable(
  requirements: Requirement[],
  options: RequirementsReportOptions
): string {
  const { total, openCount, closedCount } = summarizeRequirements(requirements);
  const headerLines = [
    `**${options.companyName} — Reporte de Requerimientos Operativos**`,
    `_${options.scopeLabel} · ${options.generatedAtLabel} · ${total} total (${openCount} en proceso, ${closedCount} finalizados)_`,
    '',
  ];

  const cols = options.includeLatestObservation
    ? ['Folio', 'Fecha', 'Categoría', 'Buque', 'Puerto', 'Asunto', 'Estatus', 'Última observación']
    : ['Folio', 'Fecha', 'Categoría', 'Buque', 'Puerto', 'Asunto', 'Estatus'];

  const tableLines = [
    `| ${cols.join(' | ')} |`,
    `| ${cols.map(() => '---').join(' | ')} |`,
  ];

  if (requirements.length === 0) {
    tableLines.push(`| — | — | — | Sin requerimientos | — | — | — |${options.includeLatestObservation ? ' — |' : ''}`);
  } else {
    for (const req of requirements) {
      const statusText =
        req.estatus === 'FINALIZADO'
          ? `FINALIZADO${req.tiempoRespuesta ? ` (${req.tiempoRespuesta})` : ''}`
          : 'EN PROCESO';
      const baseCells = [
        escapeMarkdownCell(req.id),
        escapeMarkdownCell(req.fecha),
        escapeMarkdownCell(req.tipo),
        escapeMarkdownCell(req.buque),
        escapeMarkdownCell(req.puerto),
        escapeMarkdownCell(truncateText(req.asunto, 90)),
        escapeMarkdownCell(statusText),
      ];
      if (options.includeLatestObservation) {
        const note = getLatestObservation(req.observaciones);
        baseCells.push(escapeMarkdownCell(note ? truncateText(note, 95) : '—'));
      }
      tableLines.push(`| ${baseCells.join(' | ')} |`);
    }
  }

  return [...headerLines, ...tableLines].join('\n');
}

/**
 * Generates an inline-styled HTML table for rich clipboard paste directly into Microsoft Teams or Outlook.
 */
export function buildTeamsHtmlTable(
  requirements: Requirement[],
  options: RequirementsReportOptions
): string {
  const { total, openCount, closedCount } = summarizeRequirements(requirements);
  const headers = options.includeLatestObservation
    ? ['Folio', 'Fecha', 'Categoría', 'Buque', 'Puerto', 'Asunto', 'Estatus', 'Última observación']
    : ['Folio', 'Fecha', 'Categoría', 'Buque', 'Puerto', 'Asunto', 'Estatus'];

  const thCells = headers
    .map(
      (h) =>
        `<th style="text-align:left;padding:8px 10px;background:#1d1d1f;color:#ffffff;font-size:12px;font-weight:600;border:1px solid #d2d2d7;">${escapeHtml(h)}</th>`
    )
    .join('');

  const bodyRows = requirements
    .map((req, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f5f5f7';
      const statusColor = req.estatus === 'FINALIZADO' ? '#15803d' : '#b45309';
      const statusLabel =
        req.estatus === 'FINALIZADO'
          ? `FINALIZADO${req.tiempoRespuesta ? ` (${req.tiempoRespuesta})` : ''}`
          : 'EN PROCESO';

      const cells = [
        `<td style="padding:8px 10px;border:1px solid #e8e8ed;font-family:monospace;font-size:12px;white-space:nowrap;">${escapeHtml(req.id)}</td>`,
        `<td style="padding:8px 10px;border:1px solid #e8e8ed;font-family:monospace;font-size:12px;white-space:nowrap;">${escapeHtml(req.fecha)}</td>`,
        `<td style="padding:8px 10px;border:1px solid #e8e8ed;font-size:12px;font-weight:600;color:#0071e3;white-space:nowrap;">${escapeHtml(req.tipo)}</td>`,
        `<td style="padding:8px 10px;border:1px solid #e8e8ed;font-size:12px;font-weight:600;color:#1d1d1f;white-space:nowrap;">${escapeHtml(req.buque)}</td>`,
        `<td style="padding:8px 10px;border:1px solid #e8e8ed;font-size:12px;color:#424245;white-space:nowrap;">${escapeHtml(req.puerto)}</td>`,
        `<td style="padding:8px 10px;border:1px solid #e8e8ed;font-size:12px;color:#1d1d1f;">${escapeHtml(req.asunto)}</td>`,
        `<td style="padding:8px 10px;border:1px solid #e8e8ed;font-size:12px;font-weight:600;color:${statusColor};white-space:nowrap;">${escapeHtml(statusLabel)}</td>`,
      ];

      if (options.includeLatestObservation) {
        const note = getLatestObservation(req.observaciones);
        cells.push(
          `<td style="padding:8px 10px;border:1px solid #e8e8ed;font-size:12px;color:#6e6e73;">${escapeHtml(note || '—')}</td>`
        );
      }

      return `<tr style="background:${bg};">${cells.join('')}</tr>`;
    })
    .join('');

  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1d1d1f;">
  <p style="margin:0 0 4px 0;font-size:15px;font-weight:600;">${escapeHtml(options.companyName)} — Reporte de Requerimientos Operativos</p>
  <p style="margin:0 0 10px 0;font-size:12px;color:#6e6e73;">${escapeHtml(options.scopeLabel)} · ${escapeHtml(options.generatedAtLabel)} · ${total} total (${openCount} en proceso, ${closedCount} finalizados)</p>
  <table style="border-collapse:collapse;width:100%;border:1px solid #d2d2d7;">
    <thead><tr>${thCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</div>`;
}
