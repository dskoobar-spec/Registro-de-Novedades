import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Image as ImageIcon, MessageSquare, Table2 } from 'lucide-react';
import type { Requirement } from '../types/iss.ts';
import {
  buildTeamsHtmlTable,
  buildTeamsMarkdownTable,
  buildWhatsAppReport,
  getLatestObservation,
  summarizeRequirements,
} from '../utils/requirementsReport.ts';
import { renderRequirementsTablePngBlob } from '../utils/requirementsTableImage.ts';
import { Modal } from './Modal.tsx';

interface ShareRequirementsModalProps {
  open: boolean;
  companyName: string;
  allRequirements: Requirement[];
  filteredRequirements?: Requirement[];
  defaultScope?: 'open' | 'filtered' | 'all';
  onClose: () => void;
}

type FormatTab = 'tabla' | 'whatsapp' | 'markdown';
type ScopeKey = 'open' | 'filtered' | 'all';

async function copyPlainText(text: string): Promise<void> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fallback below
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
}

export function ShareRequirementsModal({
  open,
  companyName,
  allRequirements,
  filteredRequirements,
  defaultScope = 'open',
  onClose,
}: ShareRequirementsModalProps) {
  const hasFilteredOption =
    Array.isArray(filteredRequirements) &&
    filteredRequirements.length !== allRequirements.length;

  const [scope, setScope] = useState<ScopeKey>(defaultScope);
  const [formatTab, setFormatTab] = useState<FormatTab>('tabla');
  const [includeNote, setIncludeNote] = useState(true);
  const [feedback, setFeedback] = useState<string>('');
  const [exportingPng, setExportingPng] = useState(false);

  useEffect(() => {
    if (!open) return;
    setScope(defaultScope === 'filtered' && !hasFilteredOption ? 'all' : defaultScope);
    setFormatTab('tabla');
    setFeedback('');
  }, [open, defaultScope, hasFilteredOption]);

  const targetList = useMemo(() => {
    if (scope === 'open') {
      return allRequirements.filter((r) => r.estatus === 'EN PROCESO');
    }
    if (scope === 'filtered' && filteredRequirements) {
      return filteredRequirements;
    }
    return allRequirements;
  }, [scope, allRequirements, filteredRequirements]);

  const scopeLabel =
    scope === 'open'
      ? 'Requerimientos en proceso'
      : scope === 'filtered'
        ? 'Vista filtrada actual'
        : 'Todos los requerimientos';

  const generatedAtLabel = useMemo(() => {
    return new Intl.DateTimeFormat('es-MX', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  }, [open]);

  const reportOptions = useMemo(
    () => ({
      companyName: companyName || 'ISS Marine Services México',
      scopeLabel,
      generatedAtLabel,
      includeLatestObservation: includeNote,
    }),
    [companyName, scopeLabel, generatedAtLabel, includeNote]
  );

  const whatsAppText = useMemo(
    () => buildWhatsAppReport(targetList, reportOptions),
    [targetList, reportOptions]
  );

  const markdownTable = useMemo(
    () => buildTeamsMarkdownTable(targetList, reportOptions),
    [targetList, reportOptions]
  );

  const htmlTable = useMemo(
    () => buildTeamsHtmlTable(targetList, reportOptions),
    [targetList, reportOptions]
  );

  const stats = useMemo(() => summarizeRequirements(targetList), [targetList]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 2800);
  };

  const handleCopyTeamsTable = async () => {
    try {
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
        const htmlBlob = new Blob([htmlTable], { type: 'text/html' });
        const textBlob = new Blob([markdownTable], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({ 'text/html': htmlBlob, 'text/plain': textBlob }),
        ]);
        showToast('Tabla copiada — lista para pegar en Teams o Outlook');
        return;
      }
    } catch {
      // Fallback to plain text markdown copy
    }
    await copyPlainText(markdownTable);
    showToast('Tabla copiada en formato Markdown para Teams');
  };

  const handleCopyWhatsApp = async () => {
    await copyPlainText(whatsAppText);
    showToast('Reporte copiado — listo para pegar en WhatsApp');
  };

  const handleCopyMarkdown = async () => {
    await copyPlainText(markdownTable);
    showToast('Tabla Markdown copiada al portapapeles');
  };

  const handleDownloadPng = async () => {
    setExportingPng(true);
    try {
      const blob = await renderRequirementsTablePngBlob(targetList, reportOptions);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ISS-Reporte-Requerimientos-${scope}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Imagen PNG descargada — lista para enviar por WhatsApp o Teams');
    } catch {
      showToast('No se pudo generar la imagen PNG');
    } finally {
      setExportingPng(false);
    }
  };

  const handleCopyPngImage = async () => {
    setExportingPng(true);
    try {
      const blob = await renderRequirementsTablePngBlob(targetList, reportOptions);
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Imagen de tabla copiada — pega directo en WhatsApp o Teams');
      } else {
        await handleDownloadPng();
      }
    } catch {
      // If browser/iframe restricts image clipboard write, fall back to direct PNG download
      await handleDownloadPng();
    } finally {
      setExportingPng(false);
    }
  };

  const openCountTotal = allRequirements.filter((r) => r.estatus === 'EN PROCESO').length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Compartir reporte de requerimientos"
      subtitle="Genera una tabla estructurada o resumen listo para pegar en WhatsApp, Microsoft Teams o enviar como imagen PNG."
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-5">
        {/* Controls Bar: Scope + Observation toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e8e8ed] pb-4">
          <div className="inline-flex flex-wrap rounded-xl bg-[#f5f5f7] p-1">
            <button
              type="button"
              onClick={() => setScope('open')}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                scope === 'open'
                  ? 'bg-white text-[#1d1d1f] shadow-xs'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f]'
              }`}
            >
              En proceso ({openCountTotal})
            </button>
            {hasFilteredOption && filteredRequirements && (
              <button
                type="button"
                onClick={() => setScope('filtered')}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                  scope === 'filtered'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                Vista filtrada ({filteredRequirements.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                scope === 'all'
                  ? 'bg-white text-[#1d1d1f] shadow-xs'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f]'
              }`}
            >
              Todos ({allRequirements.length})
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-[13px] text-[#1d1d1f] cursor-pointer">
            <input
              type="checkbox"
              checked={includeNote}
              onChange={(e) => setIncludeNote(e.target.checked)}
              className="h-4 w-4 rounded accent-[#0071e3]"
            />
            Incluir última observación
          </label>
        </div>

        {/* Format Tabs & Feedback */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#f5f5f7] p-1">
            {(
              [
                { id: 'tabla', label: 'Tabla visual (Teams / PNG)', icon: Table2 },
                { id: 'whatsapp', label: 'Texto WhatsApp', icon: MessageSquare },
                { id: 'markdown', label: 'Tabla Markdown', icon: Copy },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormatTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                    formatTab === item.id
                      ? 'bg-white text-[#1d1d1f] shadow-xs'
                      : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {feedback && (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#15803d]">
              <Check className="h-4 w-4" />
              {feedback}
            </span>
          )}
        </div>

        {/* PREVIEW 1: Visual Table (for Teams HTML paste & Retina PNG export) */}
        {formatTab === 'tabla' && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-[#e8e8ed] bg-white">
              <div className="bg-[#1d1d1f] px-5 py-4 text-white">
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-white/65">
                  {reportOptions.companyName} · {generatedAtLabel}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-display text-[17px] font-semibold">
                    Reporte de Requerimientos Operativos
                  </p>
                  <p className="font-mono-num text-[12px] text-white/75">
                    {stats.total} total · {stats.openCount} en proceso · {stats.closedCount} finalizados
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[340px]">
                <table className="w-full min-w-[700px] text-left text-[12.5px]">
                  <thead className="sticky top-0 border-b border-[#e8e8ed] bg-[#f5f5f7] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6e6e73]">
                    <tr>
                      <th className="px-4 py-2.5">Folio / Fecha</th>
                      <th className="px-4 py-2.5">Categoría</th>
                      <th className="px-4 py-2.5">Buque / Puerto</th>
                      <th className="px-4 py-2.5">Asunto</th>
                      <th className="px-4 py-2.5">Estatus</th>
                      {includeNote && <th className="px-4 py-2.5">Última observación</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8e8ed]">
                    {targetList.map((req) => {
                      const note = getLatestObservation(req.observaciones);
                      return (
                        <tr key={req.id} className="hover:bg-[#fbfbfd]">
                          <td className="px-4 py-3 font-mono-num whitespace-nowrap align-top">
                            <p className="font-semibold text-[#1d1d1f]">{req.id}</p>
                            <p className="text-[11.5px] text-[#6e6e73]">{req.fecha}</p>
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#0071e3] whitespace-nowrap align-top">
                            {req.tipo}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap align-top">
                            <p className="font-semibold text-[#1d1d1f]">{req.buque}</p>
                            <p className="text-[12px] text-[#6e6e73]">{req.puerto}</p>
                          </td>
                          <td className="px-4 py-3 text-[#1d1d1f] align-top max-w-[240px]">
                            {req.asunto}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap align-top">
                            <span
                              className={`font-semibold ${
                                req.estatus === 'FINALIZADO'
                                  ? 'text-[#15803d]'
                                  : 'text-[#b45309]'
                              }`}
                            >
                              {req.estatus === 'FINALIZADO' ? 'FINALIZADO' : 'EN PROCESO'}
                            </span>
                            {req.tiempoRespuesta && (
                              <p className="font-mono-num text-[11px] text-[#6e6e73]">
                                {req.tiempoRespuesta}
                              </p>
                            )}
                          </td>
                          {includeNote && (
                            <td className="px-4 py-3 text-[12px] text-[#6e6e73] align-top max-w-[220px]">
                              {note || '—'}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {targetList.length === 0 && (
                      <tr>
                        <td
                          colSpan={includeNote ? 6 : 5}
                          className="px-4 py-10 text-center text-[#6e6e73]"
                        >
                          No hay requerimientos en el filtro seleccionado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[12px] text-[#6e6e73]">
                En Teams, pega la tabla directamente en el chat. En WhatsApp, envía la imagen PNG o copia el texto estructurado.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyTeamsTable}
                  disabled={targetList.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap transition-colors hover:bg-[#0077ed] disabled:opacity-40"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar tabla (Teams)
                </button>
                <button
                  type="button"
                  onClick={handleCopyPngImage}
                  disabled={exportingPng || targetList.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap transition-colors hover:bg-black disabled:opacity-40"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Copiar imagen
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={exportingPng || targetList.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-4 py-2 text-[13px] font-medium text-[#1d1d1f] whitespace-nowrap transition-colors hover:bg-[#f5f5f7] disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar PNG
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PREVIEW 2: WhatsApp Structured Text */}
        {formatTab === 'whatsapp' && (
          <div className="space-y-4">
            <pre className="max-h-[340px] overflow-auto rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7]/70 p-5 font-mono text-[12.5px] leading-relaxed text-[#1d1d1f] whitespace-pre-wrap">
              {whatsAppText}
            </pre>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] text-[#6e6e73]">
                Conserva negritas (*texto*) e itálicas (_texto_) nativas de WhatsApp y no se descuadra en pantallas móviles.
              </p>
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-5 py-2 text-[13px] font-medium text-white whitespace-nowrap hover:bg-[#0077ed]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar para WhatsApp
              </button>
            </div>
          </div>
        )}

        {/* PREVIEW 3: Markdown Table for Teams / Email */}
        {formatTab === 'markdown' && (
          <div className="space-y-4">
            <pre className="max-h-[340px] overflow-auto rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7]/70 p-5 font-mono text-[12px] leading-relaxed text-[#1d1d1f] whitespace-pre">
              {markdownTable}
            </pre>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] text-[#6e6e73]">
                Tabla en formato Markdown estándar compatible con Microsoft Teams, Notion y documentación interna.
              </p>
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-5 py-2 text-[13px] font-medium text-white whitespace-nowrap hover:bg-black"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar tabla Markdown
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
