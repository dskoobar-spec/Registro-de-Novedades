import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Clock, MessageSquarePlus, X } from 'lucide-react';
import type { Requirement } from '../types/iss.ts';
import { parseObservationEntries } from '../utils/requirementsReport.ts';

interface RequirementDetailDrawerProps {
  requirement: Requirement | null;
  canManageRequirements: boolean;
  onClose: () => void;
  onToggleStatus: (req: Requirement) => void;
  onAddObservation: (req: Requirement, noteText: string) => void;
}

export function RequirementDetailDrawer({
  requirement,
  canManageRequirements,
  onClose,
  onToggleStatus,
  onAddObservation,
}: RequirementDetailDrawerProps) {
  const [draft, setDraft] = useState('');
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    setDraft('');
    setSavedFeedback(false);
  }, [requirement?.id]);

  useEffect(() => {
    if (!requirement) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requirement, onClose]);

  if (!requirement) return null;

  const entries = parseObservationEntries(requirement.observaciones);
  const isClosed = requirement.estatus === 'FINALIZADO';

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRequirements) return;
    const text = draft.trim();
    if (!text) return;
    onAddObservation(requirement, text);
    setDraft('');
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Expediente de requerimiento ${requirement.id}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-[580px] flex-col border-l border-[#e8e8ed] bg-white shadow-[-16px_0_48px_rgba(0,0,0,0.14)]">
        {/* Drawer Header */}
        <div className="border-b border-[#e8e8ed] px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-[#6e6e73]">
                <span className="font-mono-num font-semibold text-[#1d1d1f]">{requirement.id}</span>
                {' · '}
                <span className="font-semibold text-[#0071e3]">{requirement.tipo}</span>
                {' · '}
                <span className="font-mono-num">{requirement.fecha}</span>
              </p>
              <h2 className="mt-1.5 font-display text-[21px] font-semibold leading-snug tracking-[-0.02em] text-[#1d1d1f]">
                {requirement.asunto}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar detalle de requerimiento"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f5f5f7] text-[#6e6e73] transition-colors hover:bg-[#e8e8ed] hover:text-[#1d1d1f]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Status & Primary Status Action */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#f0f0f3]">
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${
                  isClosed ? 'text-[#15803d]' : 'text-[#b45309]'
                }`}
              >
                {isClosed ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Clock className="h-4 w-4" />
                )}
                {isClosed ? 'Finalizado' : 'En proceso'}
              </span>
              {requirement.tiempoRespuesta && (
                <span className="font-mono-num text-[12px] text-[#6e6e73]">
                  · Respuesta: {requirement.tiempoRespuesta}
                </span>
              )}
            </div>

            {canManageRequirements && (
              <button
                type="button"
                onClick={() => onToggleStatus(requirement)}
                className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                  isClosed
                    ? 'border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]'
                    : 'bg-[#1d1d1f] text-white hover:bg-black'
                }`}
              >
                {isClosed ? 'Reabrir requerimiento' : 'Marcar como finalizado'}
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {/* Structured Metadata Grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-[#e8e8ed] pb-6">
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">Buque</p>
              <p className="mt-0.5 text-[14.5px] font-semibold text-[#1d1d1f]">
                {requirement.buque}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">Puerto</p>
              <p className="mt-0.5 text-[14.5px] font-medium text-[#1d1d1f]">
                {requirement.puerto}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">Responsable / Mesa</p>
              <p className="mt-0.5 text-[13.5px] text-[#1d1d1f]">
                {requirement.usuario || 'Mesa de Operaciones'}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">
                {isClosed && requirement.fechaFin ? 'Fecha de cierre' : 'Fecha de apertura'}
              </p>
              <p className="mt-0.5 font-mono-num text-[13px] text-[#1d1d1f]">
                {isClosed && requirement.fechaFin ? requirement.fechaFin : requirement.fecha}
              </p>
            </div>
          </div>

          {/* Operational Detail */}
          <div className="border-b border-[#e8e8ed] pb-6">
            <h3 className="text-[12px] font-semibold tracking-tight text-[#6e6e73]">
              Detalle de la solicitud
            </h3>
            <p className="mt-2 text-[14.5px] leading-relaxed text-[#1d1d1f]">
              {requirement.requerimiento}
            </p>
          </div>

          {/* Observation History Timeline */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[12px] font-semibold tracking-tight text-[#6e6e73]">
                Bitácora de seguimiento
              </h3>
              <span className="font-mono-num text-[11.5px] text-[#86868b]">
                {entries.length} {entries.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>

            {entries.length > 0 ? (
              <ol className="mt-4 divide-y divide-[#f0f0f3] border-y border-[#f0f0f3]">
                {entries.map((entry, idx) => (
                  <li key={idx} className="py-3.5">
                    {(entry.timestamp || entry.author) && (
                      <p className="text-[11.5px] text-[#6e6e73]">
                        {entry.timestamp && (
                          <span className="font-mono-num font-medium text-[#424245]">
                            {entry.timestamp}
                          </span>
                        )}
                        {entry.timestamp && entry.author ? ' · ' : ''}
                        {entry.author && <span>{entry.author}</span>}
                      </p>
                    )}
                    <p className="mt-1 text-[13.5px] leading-relaxed text-[#1d1d1f]">
                      {entry.text}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-[13.5px] text-[#86868b]">
                Aún no se han registrado observaciones de seguimiento para este folio.
              </p>
            )}
          </div>
        </div>

        {/* Sticky Observation Composer (Only for Admin / Operator) */}
        {canManageRequirements && (
          <form
            onSubmit={handleSubmitNote}
            className="border-t border-[#e8e8ed] bg-[#fbfbfd] px-6 py-4"
          >
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">
                Nueva observación cronológica
              </span>
              <div className="mt-2 flex gap-2.5">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Escribe un avance, confirmación o estatus de puerto..."
                  className="flex-1 rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2 text-[13.5px] text-[#1d1d1f]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#0077ed] disabled:opacity-45"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  Añadir nota
                </button>
              </div>
            </label>
            {savedFeedback && (
              <p className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-[#15803d]">
                <Check className="h-3.5 w-3.5" />
                Observación registrada con marca de tiempo.
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
