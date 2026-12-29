import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  FileUp,
  Plus,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import type { CurrencyCode, PdaChargeCategory, PdaChargeItem } from '../types/iss.ts';
import { computePdaVsFdaSummary, finRound, formatMoney } from '../utils/finance.ts';

interface PdaFdaComparatorProps {
  cargos: PdaChargeItem[];
  moneda: CurrencyCode;
  pdaRef?: string;
  pdaRevision?: string;
  fdaRef?: string;
  canEdit: boolean;
  isUploadingPda: boolean;
  onUpdateCargos: (nextCargos: PdaChargeItem[]) => void;
  onUpdateFdaRef: (nextFdaRef: string) => void;
  onApplyFdaTotals: (totalFda: number, agencyFda: number) => void;
  onUploadPdaPdf: (file: File) => void;
}

export function PdaFdaComparator({
  cargos,
  moneda,
  pdaRef,
  pdaRevision,
  fdaRef,
  canEdit,
  isUploadingPda,
  onUpdateCargos,
  onUpdateFdaRef,
  onApplyFdaTotals,
  onUploadPdaPdf,
}: PdaFdaComparatorProps) {
  const [showAddRow, setShowAddRow] = useState(false);
  const [newCategoria, setNewCategoria] = useState<PdaChargeCategory>('PORT_CREW');
  const [newConcepto, setNewConcepto] = useState('');
  const [newMontoFda, setNewMontoFda] = useState('');
  const [newNota, setNewNota] = useState('');
  const [appliedNotice, setAppliedNotice] = useState(false);
  const [fdaRefDraft, setFdaRefDraft] = useState(fdaRef || '');

  React.useEffect(() => {
    setFdaRefDraft(fdaRef || '');
  }, [fdaRef]);

  const summary = useMemo(() => computePdaVsFdaSummary(cargos), [cargos]);
  const portCrewRows = useMemo(
    () => cargos.filter((c) => c.categoria !== 'AGENCY'),
    [cargos]
  );
  const agencyRows = useMemo(
    () => cargos.filter((c) => c.categoria === 'AGENCY'),
    [cargos]
  );

  const updateRow = (id: string, patch: Partial<PdaChargeItem>) => {
    if (!canEdit) return;
    onUpdateCargos(cargos.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeRow = (id: string) => {
    if (!canEdit) return;
    onUpdateCargos(cargos.filter((c) => c.id !== id));
  };

  const handleAddExtraCharge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const concepto = newConcepto.trim();
    const montoFda = Number(newMontoFda);
    if (!concepto || !Number.isFinite(montoFda) || montoFda < 0) return;

    const item: PdaChargeItem = {
      id: `FDA-ADD-${Date.now().toString(36)}`,
      categoria: newCategoria,
      concepto,
      remarks: 'Cargo adicional incorporado en FDA',
      montoPda: 0,
      montoFda: finRound(montoFda),
      verificado: true,
      notaCambio: newNota.trim() || 'Cargo adicional en operación',
      esNuevoFda: true,
    };
    onUpdateCargos([...cargos, item]);
    setNewConcepto('');
    setNewMontoFda('');
    setNewNota('');
    setShowAddRow(false);
  };

  const handleApplyTotals = () => {
    if (!canEdit) return;
    onApplyFdaTotals(summary.totalFda, summary.fdaAgency);
    setAppliedNotice(true);
    setTimeout(() => setAppliedNotice(false), 2600);
  };

  const renderGroup = (
    title: string,
    rows: PdaChargeItem[],
    subPda: number,
    subFda: number
  ) => (
    <div className="rounded-2xl border border-[#e8e8ed] bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f5f5f7] px-4 py-2.5 border-b border-[#e8e8ed]">
        <h4 className="text-[12.5px] font-semibold text-[#1d1d1f]">{title}</h4>
        <div className="flex items-center gap-4 font-mono-num text-[12px]">
          <span className="text-[#6e6e73]">PDA: {formatMoney(subPda, moneda)}</span>
          <span className="font-semibold text-[#1d1d1f]">
            FDA: {formatMoney(subFda, moneda)}
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-4 py-5 text-center text-[12.5px] text-[#6e6e73]">
          Sin conceptos registrados en esta sección.
        </p>
      ) : (
        <div className="divide-y divide-[#e8e8ed]">
          {rows.map((row) => {
            const diff = finRound(row.montoFda - row.montoPda);
            const hasDiff = Math.abs(diff) >= 0.01;
            const statusLabel = row.esNuevoFda
              ? 'Nuevo en FDA'
              : row.montoPda === 0 && row.montoFda === 0
                ? 'Sin cargo'
                : !hasDiff
                  ? 'Igual'
                  : diff > 0
                    ? `+${formatMoney(diff, moneda)}`
                    : `-${formatMoney(Math.abs(diff), moneda)}`;

            const statusColor = row.esNuevoFda
              ? 'text-[#0071e3]'
              : !hasDiff
                ? 'text-[#6e6e73]'
                : diff > 0
                  ? 'text-[#dc2626]'
                  : 'text-[#15803d]';

            return (
              <div
                key={row.id}
                className={`px-4 py-3.5 transition-colors ${
                  row.verificado ? 'bg-[#f0fdf4]/45' : 'bg-white'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start gap-3 justify-between">
                  {/* Left: Checkbox + Concept */}
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => updateRow(row.id, { verificado: !row.verificado })}
                      aria-label={`Verificar cargo ${row.concepto}`}
                      className="mt-0.5 shrink-0 text-[#0071e3] disabled:opacity-50"
                    >
                      {row.verificado ? (
                        <CheckSquare className="h-4 w-4 text-[#15803d]" />
                      ) : (
                        <Square className="h-4 w-4 text-[#86868b]" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-medium text-[#1d1d1f] leading-snug">
                        {row.concepto}
                      </p>
                      {row.remarks && (
                        <p className="mt-0.5 text-[11.5px] text-[#6e6e73] leading-snug">
                          {row.remarks}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: PDA vs FDA amounts + diff */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0 pl-6 md:pl-0">
                    <div className="text-right min-w-[92px]">
                      <span className="block text-[10.5px] uppercase tracking-wide text-[#86868b]">
                        PDA
                      </span>
                      <span className="font-mono-num text-[13px] text-[#6e6e73]">
                        {formatMoney(row.montoPda, moneda)}
                      </span>
                    </div>

                    <div className="w-[120px]">
                      <label className="block">
                        <span className="block text-[10.5px] uppercase tracking-wide text-[#86868b]">
                          FDA ({moneda})
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={!canEdit}
                          value={row.montoFda}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Number(e.target.value);
                            updateRow(row.id, {
                              montoFda: Number.isFinite(val) && val >= 0 ? val : 0,
                            });
                          }}
                          className="mt-0.5 w-full rounded-lg border border-[#d2d2d7] bg-white px-2.5 py-1 font-mono-num text-[13px] font-medium text-[#1d1d1f] text-right disabled:bg-[#f5f5f7]"
                        />
                      </label>
                    </div>

                    <div className="text-right min-w-[105px]">
                      <span className="block text-[10.5px] uppercase tracking-wide text-[#86868b]">
                        Variación
                      </span>
                      <span className={`font-mono-num text-[12.5px] font-semibold ${statusColor}`}>
                        {statusLabel}
                      </span>
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        title="Quitar concepto del comparativo"
                        className="mt-3 text-[#86868b] hover:text-[#dc2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Change reason / modification note */}
                <div className="mt-2.5 pl-6">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={row.notaCambio}
                    onChange={(e) => updateRow(row.id, { notaCambio: e.target.value })}
                    placeholder={
                      hasDiff || row.esNuevoFda
                        ? 'Indica qué cambió en la FDA (ej. horas extra de remolcador, ajuste de tarifa, factura final)...'
                        : 'Nota de validación / soporte de FDA (opcional)...'
                    }
                    className={`w-full rounded-lg border px-2.5 py-1 text-[12px] text-[#1d1d1f] placeholder:text-[#86868b] disabled:bg-transparent ${
                      hasDiff || row.esNuevoFda
                        ? 'border-[#fcd34d] bg-[#fffbeb]/60'
                        : 'border-[#e8e8ed] bg-[#fbfbfd]'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Top Toolbar: PDA Ref, FDA Folio, Upload PDF, Apply Totals */}
      <div className="rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7]/80 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold text-[#1d1d1f]">
              Checklist y comparativo PDA vs. FDA
            </p>
            <p className="text-[12px] text-[#6e6e73]">
              {pdaRef ? `PDA: ${pdaRef}` : 'Sin PDF de PDA cargado todavía'}
              {pdaRevision ? ` · Rev. ${pdaRevision}` : ''} ·{' '}
              <span className="font-medium text-[#1d1d1f]">
                {summary.verifiedCount}/{summary.totalCount} cargos verificados
              </span>
              {summary.modifiedCount > 0 ? ` · ${summary.modifiedCount} modificados` : ''}
              {summary.addedCount > 0 ? ` · ${summary.addedCount} nuevos en FDA` : ''}
            </p>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#1d1d1f] hover:bg-[#fbfbfd]">
                {isUploadingPda ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#0071e3]" />
                ) : (
                  <FileUp className="h-3.5 w-3.5 text-[#0071e3]" />
                )}
                {cargos.length > 0 ? 'Actualizar PDA (PDF)' : 'Subir PDA (PDF)'}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={isUploadingPda}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadPdaPdf(file);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowAddRow((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full bg-[#1d1d1f] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-black"
              >
                <Plus className="h-3.5 w-3.5" /> Cargo adicional FDA
              </button>
            </div>
          )}
        </div>

        {/* Summary KPI Comparison Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl bg-white border border-[#e8e8ed] px-3.5 py-2.5">
            <p className="text-[11px] text-[#6e6e73]">Total PDA (Cotizado)</p>
            <p className="mt-0.5 font-mono-num text-[15px] font-semibold text-[#1d1d1f]">
              {formatMoney(summary.totalPda, moneda)}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-[#e8e8ed] px-3.5 py-2.5">
            <p className="text-[11px] text-[#6e6e73]">Total FDA (Final)</p>
            <p className="mt-0.5 font-mono-num text-[15px] font-semibold text-[#0071e3]">
              {formatMoney(summary.totalFda, moneda)}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-[#e8e8ed] px-3.5 py-2.5">
            <p className="text-[11px] text-[#6e6e73]">Variación neta</p>
            <p
              className={`mt-0.5 font-mono-num text-[15px] font-semibold ${
                Math.abs(summary.diffTotal) < 0.01
                  ? 'text-[#6e6e73]'
                  : summary.diffTotal > 0
                    ? 'text-[#dc2626]'
                    : 'text-[#15803d]'
              }`}
            >
              {summary.diffTotal > 0 ? '+' : summary.diffTotal < 0 ? '-' : ''}
              {formatMoney(Math.abs(summary.diffTotal), moneda)}
              {summary.diffPct !== null && Math.abs(summary.diffTotal) >= 0.01 ? (
                <span className="ml-1 text-[11.5px] font-medium">
                  ({summary.diffPct > 0 ? '+' : ''}
                  {summary.diffPct}%)
                </span>
              ) : null}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-[#e8e8ed] px-3.5 py-2.5">
            <p className="text-[11px] text-[#6e6e73]">Folio / Ref. FDA</p>
            <input
              type="text"
              disabled={!canEdit}
              value={fdaRefDraft}
              onChange={(e) => setFdaRefDraft(e.target.value)}
              onBlur={() => {
                if (fdaRefDraft.trim() !== (fdaRef || '')) {
                  onUpdateFdaRef(fdaRefDraft.trim());
                }
              }}
              placeholder="Ej. FDA-2612-01"
              className="mt-0.5 w-full bg-transparent font-mono-num text-[13.5px] font-medium text-[#1d1d1f] placeholder:text-[#86868b] focus:outline-none"
            />
          </div>
        </div>

        {/* Apply FDA Totals to Service Button */}
        {canEdit && cargos.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#e8e8ed]">
            <p className="text-[11.5px] text-[#6e6e73]">
              Al finalizar ajustes en la FDA, sincroniza el total final y Agency Fee hacia el saldo del expediente.
            </p>
            <button
              type="button"
              onClick={handleApplyTotals}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#0077ed]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {appliedNotice ? 'Totales FDA aplicados' : 'Aplicar totales FDA al expediente'}
            </button>
          </div>
        )}
      </div>

      {/* Inline Form: Add Extra Charge in FDA */}
      {canEdit && showAddRow && (
        <form
          onSubmit={handleAddExtraCharge}
          className="rounded-2xl border border-[#bfdbfe] bg-[#eff6ff]/50 p-4 space-y-3"
        >
          <p className="text-[12.5px] font-semibold text-[#1d1d1f]">
            Agregar cargo adicional que no venía en la PDA
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={newCategoria}
              onChange={(e) => setNewCategoria(e.target.value as PdaChargeCategory)}
              className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
            >
              <option value="PORT_CREW">Puerto / Terceros</option>
              <option value="AGENCY">Agency Charges</option>
            </select>
            <input
              type="text"
              required
              value={newConcepto}
              onChange={(e) => setNewConcepto(e.target.value)}
              placeholder="Concepto del cargo *"
              className="sm:col-span-2 rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
            />
            <input
              type="number"
              required
              step="0.01"
              min="0"
              value={newMontoFda}
              onChange={(e) => setNewMontoFda(e.target.value)}
              placeholder={`Monto FDA (${moneda}) *`}
              className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono-num text-[13px]"
            />
            <input
              type="text"
              value={newNota}
              onChange={(e) => setNewNota(e.target.value)}
              placeholder="Motivo del cargo adicional (ej. lancha extra nocturna, demora)..."
              className="sm:col-span-3 rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddRow(false)}
                className="rounded-full px-3 py-1.5 text-[12.5px] text-[#6e6e73]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#0071e3] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#0077ed]"
              >
                Agregar
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Empty State or Tables */}
      {cargos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#d2d2d7] bg-[#fbfbfd] px-6 py-10 text-center space-y-2">
          <FileUp className="mx-auto h-6 w-6 text-[#86868b]" />
          <p className="font-display text-[15px] font-semibold text-[#1d1d1f]">
            Sube tu PDA en PDF para generar el checklist comparativo
          </p>
          <p className="mx-auto max-w-md text-[13px] text-[#6e6e73]">
            Leeremos automáticamente todos los cargos de puerto, tripulación y Agency Charges para que compares cada concepto contra la FDA final.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {renderGroup(
            'Cargos de Puerto / Tripulación (Terceros)',
            portCrewRows,
            summary.pdaPortCrew,
            summary.fdaPortCrew
          )}
          {renderGroup(
            'Agency Charges (Honorarios ISS)',
            agencyRows,
            summary.pdaAgency,
            summary.fdaAgency
          )}
        </div>
      )}
    </div>
  );
}
