import React, { useEffect, useState } from 'react';
import {
  X,
  Anchor,
  FileText,
  Clock,
  PlusCircle,
  ArrowUpRight,
  Check,
  MessageSquarePlus,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Settings2,
} from 'lucide-react';
import type {
  OperationalConfig,
  Requirement,
  Vessel,
  VesselChecklistItem,
  VesselStatus,
} from '../types/iss.ts';
import type { RolePermissions } from '../utils/permissions.ts';
import { VESSEL_STAGES, calculateCharterTimings, formatBitacoraStamp } from '../utils/maritime.ts';
import { getChecklistProgress, getEffectiveVesselChecklist } from '../utils/operations.ts';
import { VesselStageTrack } from './VesselStageTrack.tsx';

interface VesselDrawerProps {
  vessel: Vessel | null;
  requirements: Requirement[];
  operationalConfig: OperationalConfig;
  permissions: RolePermissions;
  activeOperatorName?: string;
  logoImage?: string;
  onClose: () => void;
  onUpdateVessel: (updated: Vessel) => void;
  onCreateFinanceFromVessel: (vessel: Vessel) => void;
  onJumpToRequirements: (vesselName: string) => void;
  onOpenOperationalConfig?: () => void;
}

const STATUSES: VesselStatus[] = VESSEL_STAGES;

export function VesselDrawer({
  vessel,
  requirements,
  operationalConfig,
  permissions,
  activeOperatorName,
  logoImage,
  onClose,
  onUpdateVessel,
  onCreateFinanceFromVessel,
  onJumpToRequirements,
  onOpenOperationalConfig,
}: VesselDrawerProps) {
  const [tab, setTab] = useState<'operacion' | 'checklist' | 'bitacora' | 'requerimientos'>('operacion');
  const [estatus, setEstatus] = useState<VesselStatus>('Nominado');
  const [eta, setEta] = useState('');
  const [etb, setEtb] = useState('');
  const [etd, setEtd] = useState('');
  const [job, setJob] = useState('');
  const [anticipo, setAnticipo] = useState('');
  const [sistemaActualizado, setSistemaActualizado] = useState(false);
  const [notaBitacora, setNotaBitacora] = useState('');
  const [newTaskLabel, setNewTaskLabel] = useState('');
  const [newTaskNote, setNewTaskNote] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!vessel) return;
    setTab('operacion');
    setEstatus(vessel.estatus);
    setEta(vessel.eta);
    setEtb(vessel.etb);
    setEtd(vessel.etd);
    setJob(vessel.job);
    setAnticipo(vessel.anticipo);
    setSistemaActualizado(vessel.sistemaActualizado);
    setNotaBitacora('');
    setSavedNotice(false);
    // Reset drawer state when switching to a different vessel, not when saving updates on the current one
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vessel?.id]);

  useEffect(() => {
    if (!vessel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vessel, onClose]);

  if (!vessel) return null;

  const vesselReqs = requirements.filter(
    (r) => r.buque.toUpperCase().includes(vessel.buque.replace(/^(MT|MV|M\/V|M\/T)\s+/i, '').toUpperCase())
  );

  const charterTimings =
    vessel.division === 'Charter Agent'
      ? calculateCharterTimings(vessel.bitacora, vessel.estatus, new Date(2026, 11, 2, 10, 0))
      : null;

  const bitacoraLines = vessel.bitacora
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .reverse();

  const canUpdateThisVessel =
    permissions.canEditBitacora &&
    (vessel.estatus !== 'Zarpó' || permissions.canEditExistingRecords);

  const buildAuthorTag = () =>
    permissions.role === 'user' && activeOperatorName
      ? `(${activeOperatorName}) `
      : permissions.role === 'admin'
        ? '(Admin) '
        : '';

  const effectiveChecklist = getEffectiveVesselChecklist(vessel, operationalConfig);
  const checklistProgress = getChecklistProgress(effectiveChecklist);
  const actorDisplayName =
    activeOperatorName || (permissions.role === 'admin' ? 'Administrador' : 'Operaciones ISS');

  const handleToggleChecklistItem = (item: VesselChecklistItem) => {
    if (!canUpdateThisVessel) return;
    // Operators are strictly additive (cannot uncheck already completed tasks)
    if (!permissions.canEditExistingRecords && item.done) return;
    const nextDone = !item.done;
    const stamp = formatBitacoraStamp(new Date());
    const nextList = effectiveChecklist.map((it) =>
      it.id === item.id
        ? {
            ...it,
            done: nextDone,
            doneBy: nextDone ? actorDisplayName : undefined,
            doneAt: nextDone ? stamp : undefined,
          }
        : it
    );
    onUpdateVessel({
      ...vessel,
      checklist: nextList,
    });
  };

  const handleAddCustomChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdateThisVessel) return;
    const label = newTaskLabel.trim();
    if (!label) return;
    const nextItem: VesselChecklistItem = {
      id: `CHK-C-${Date.now().toString(36)}`,
      label,
      done: false,
      nota: newTaskNote.trim() || undefined,
      esPersonalizado: true,
    };
    onUpdateVessel({
      ...vessel,
      checklist: [...effectiveChecklist, nextItem],
    });
    setNewTaskLabel('');
    setNewTaskNote('');
  };

  const handleDeleteChecklistItem = (itemId: string) => {
    if (!permissions.canDeleteRecords) return;
    onUpdateVessel({
      ...vessel,
      checklist: effectiveChecklist.filter((it) => it.id !== itemId),
    });
  };

  const appendBitacoraLine = (baseBitacora: string, entryText: string): string => {
    const stamp = formatBitacoraStamp(new Date());
    const line = `${stamp} ${buildAuthorTag()}${entryText}`;
    return baseBitacora.trim() ? `${baseBitacora}\n${line}` : line;
  };

  const handleSaveChanges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdateThisVessel) return;
    const changes: string[] = [];

    if (estatus !== vessel.estatus) changes.push(`Estatus cambiado a ${estatus}`);
    if (eta !== vessel.eta) changes.push(`ETA actualizada a ${eta || 'TBC'}`);
    if (etb !== vessel.etb) changes.push(`ETB actualizada a ${etb || 'TBC'}`);
    if (etd !== vessel.etd) changes.push(`ETD actualizada a ${etd || 'TBC'}`);
    if (job !== vessel.job) changes.push(`JOB actualizado a ${job}`);
    if (anticipo !== vessel.anticipo) changes.push(`Anticipo: ${anticipo}`);
    if (notaBitacora.trim()) changes.push(notaBitacora.trim());

    const appended =
      changes.length > 0
        ? appendBitacoraLine(vessel.bitacora, changes.join(' · '))
        : vessel.bitacora;

    onUpdateVessel({
      ...vessel,
      estatus,
      eta: eta.trim() || 'TBC',
      etb: etb.trim() || 'TBC',
      etd: etd.trim() || 'TBC',
      job: job.trim(),
      anticipo: anticipo.trim(),
      sistemaActualizado,
      bitacora: appended,
    });
    setNotaBitacora('');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2400);
  };

  const handleQuickAppendNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUpdateThisVessel) return;
    const text = notaBitacora.trim();
    if (!text) return;
    onUpdateVessel({
      ...vessel,
      bitacora: appendBitacoraLine(vessel.bitacora, text),
    });
    setNotaBitacora('');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2400);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha de escala ${vessel.buque}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-[600px] flex-col bg-white shadow-[-16px_0_48px_rgba(0,0,0,0.14)] border-l border-[#e8e8ed]">
        {/* Header */}
        <div className="border-b border-[#e8e8ed] px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-[#6e6e73]">
                {vessel.division} · {vessel.puerto} · {vessel.job}
              </p>
              <h2 className="mt-1 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#1d1d1f] truncate">
                {vessel.buque}
              </h2>
              <p className="mt-0.5 text-[13.5px] text-[#6e6e73]">
                {vessel.terminal} · {vessel.operacion} ({vessel.cantidad})
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {logoImage && (
                <span className="hidden sm:inline-flex items-center rounded-lg bg-[#0e2a44] px-2 py-1">
                  <img
                    src={logoImage}
                    alt="Inchcape Shipping Services"
                    referrerPolicy="no-referrer"
                    className="h-5 w-auto object-contain block"
                  />
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar ficha de escala"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 6-Stage Maritime Progress Line */}
          <div className="mt-4">
            <VesselStageTrack status={vessel.estatus} />
          </div>

          {/* Segmented Tabs */}
          <div className="mt-4 inline-flex flex-wrap rounded-xl bg-[#f5f5f7] p-1">
            {(
              [
                { id: 'operacion', label: 'Operación' },
                {
                  id: 'checklist',
                  label: `Checklist (${checklistProgress.done}/${checklistProgress.total})`,
                },
                { id: 'bitacora', label: `Bitácora (${bitacoraLines.length})` },
                { id: 'requerimientos', label: `Requerimientos (${vesselReqs.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {tab === 'operacion' && (
            <>
              {/* Charter Agent Automatic Timings */}
              {charterTimings && (
                <div className="rounded-2xl bg-[#f5f5f7] border border-[#e8e8ed] p-5">
                  <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#1d1d1f]">
                    <Clock className="h-4 w-4 text-[#0071e3]" />
                    Tiempos operativos calculados desde bitácora
                  </div>
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-4">
                    <div>
                      <p className="text-[11.5px] text-[#6e6e73]">Tiempo de Tránsito</p>
                      <p className="mt-1 font-mono-num text-[15px] font-semibold text-[#1d1d1f]">
                        {charterTimings.transito}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11.5px] text-[#6e6e73]">Tiempo de Espera</p>
                      <p className="mt-1 font-mono-num text-[15px] font-semibold text-[#1d1d1f]">
                        {charterTimings.espera}
                      </p>
                    </div>
                    {charterTimings.atraques.length > 0 ? (
                      charterTimings.atraques.map((at) => (
                        <div key={at.label}>
                          <p className="text-[11.5px] text-[#6e6e73]">{at.label}</p>
                          <p className="mt-1 font-mono-num text-[15px] font-semibold text-[#1d1d1f]">
                            {at.duracion}
                          </p>
                        </div>
                      ))
                    ) : (
                      <div>
                        <p className="text-[11.5px] text-[#6e6e73]">Atraque</p>
                        <p className="mt-1 font-mono-num text-[15px] font-semibold text-[#6e6e73]">
                          Pendiente
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Particulars Grid */}
              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73]">
                  Especificaciones del buque
                </h3>
                <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-4 border-y border-[#e8e8ed] py-4">
                  <div>
                    <dt className="text-[11.5px] text-[#6e6e73]">IMO</dt>
                    <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                      {vessel.imo || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6e6e73]">GRT / TRB</dt>
                    <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                      {vessel.grt || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6e6e73]">LOA</dt>
                    <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                      {vessel.loa || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6e6e73]">Beam</dt>
                    <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                      {vessel.beam || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6e6e73]">DA Desk</dt>
                    <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                      {vessel.daDesk || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] text-[#6e6e73]">Puerto</dt>
                    <dd className="mt-0.5 text-[13.5px] font-medium text-[#1d1d1f]">
                      {vessel.puerto}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11.5px] text-[#6e6e73]">Terminal</dt>
                    <dd className="mt-0.5 text-[13.5px] font-medium text-[#1d1d1f]">
                      {vessel.terminal}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Inline Operational Update Form (Admin & Operational User) or Read-Only Summary */}
              {canUpdateThisVessel ? (
                <form onSubmit={handleSaveChanges} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73]">
                      Actualizar escala y bitácora
                    </h3>
                    {savedNotice && (
                      <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#15803d]">
                        <Check className="h-3.5 w-3.5" /> Cambios guardados
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">Estatus operativo</span>
                      <select
                        value={estatus}
                        onChange={(e) => setEstatus(e.target.value as VesselStatus)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13.5px] text-[#1d1d1f]"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">JOB</span>
                      <input
                        type="text"
                        value={job}
                        onChange={(e) => setJob(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono-num text-[13.5px] text-[#1d1d1f]"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">ETA (YYYY-MM-DD HH:mm o TBC)</span>
                      <input
                        type="text"
                        value={eta}
                        onChange={(e) => setEta(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono-num text-[13.5px] text-[#1d1d1f]"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">ETB</span>
                      <input
                        type="text"
                        value={etb}
                        onChange={(e) => setEtb(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono-num text-[13.5px] text-[#1d1d1f]"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">ETD</span>
                      <input
                        type="text"
                        value={etd}
                        onChange={(e) => setEtd(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono-num text-[13.5px] text-[#1d1d1f]"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">Anticipo</span>
                      <input
                        type="text"
                        value={anticipo}
                        onChange={(e) => setAnticipo(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13.5px] text-[#1d1d1f]"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-[12px] font-medium text-[#6e6e73]">
                      Nueva nota para bitácora (se añade con fecha y hora)
                    </span>
                    <textarea
                      rows={2}
                      value={notaBitacora}
                      onChange={(e) => setNotaBitacora(e.target.value)}
                      placeholder="Ej. Piloto a bordo confirmado, inicio de maniobra sin demoras..."
                      className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13.5px] text-[#1d1d1f]"
                    />
                  </label>

                  <label className="flex items-center gap-2.5 text-[13px] text-[#1d1d1f] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sistemaActualizado}
                      onChange={(e) => setSistemaActualizado(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#0071e3]"
                    />
                    Marcar sistema actualizado (silenciar alertas de vencimiento)
                  </label>

                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      className="rounded-full bg-[#1d1d1f] px-5 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-black"
                    >
                      Guardar actualización
                    </button>
                    {permissions.canEditFinance && (
                      <button
                        type="button"
                        onClick={() => onCreateFinanceFromVessel(vessel)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-4 py-2.5 text-[13.5px] font-medium text-[#0071e3] transition-colors hover:bg-[#f5f5f7]"
                      >
                        <PlusCircle className="h-4 w-4" />
                        Crear expediente financiero
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <div>
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73]">
                    Programación de escala (solo lectura)
                  </h3>
                  <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-4 border-y border-[#e8e8ed] py-4">
                    <div>
                      <dt className="text-[11.5px] text-[#6e6e73]">Estatus operativo</dt>
                      <dd className="mt-0.5 text-[13.5px] font-semibold text-[#1d1d1f]">
                        {vessel.estatus}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] text-[#6e6e73]">JOB</dt>
                      <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                        {vessel.job || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] text-[#6e6e73]">Anticipo</dt>
                      <dd className="mt-0.5 text-[13.5px] font-medium text-[#1d1d1f]">
                        {vessel.anticipo || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] text-[#6e6e73]">ETA</dt>
                      <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                        {vessel.eta || 'TBC'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] text-[#6e6e73]">ETB</dt>
                      <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                        {vessel.etb || 'TBC'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11.5px] text-[#6e6e73]">ETD</dt>
                      <dd className="mt-0.5 font-mono-num text-[13.5px] font-medium text-[#1d1d1f]">
                        {vessel.etd || 'TBC'}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </>
          )}

          {tab === 'checklist' && (
            <div className="space-y-5">
              {/* Progress Header */}
              <div className="rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-[#1d1d1f]">
                      Checklist operativo · {vessel.division}
                    </p>
                    <p className="text-[12px] text-[#6e6e73]">
                      {checklistProgress.done} de {checklistProgress.total} tareas completadas (
                      {checklistProgress.pct}%)
                    </p>
                  </div>
                  {permissions.canEditSiteContent && onOpenOperationalConfig && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenOperationalConfig();
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#d2d2d7] bg-white px-3 py-1 text-[11.5px] font-medium text-[#1d1d1f] hover:bg-[#fbfbfd]"
                    >
                      <Settings2 className="h-3 w-3 text-[#0071e3]" /> Editar plantilla
                    </button>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#e8e8ed]">
                  <div
                    className="h-full rounded-full bg-[#15803d] transition-all duration-300"
                    style={{ width: `${checklistProgress.pct}%` }}
                  />
                </div>
              </div>

              {/* Add Custom Task for this Vessel */}
              {canUpdateThisVessel && (
                <form
                  onSubmit={handleAddCustomChecklistItem}
                  className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] p-4 space-y-2.5"
                >
                  <p className="text-[12px] font-semibold text-[#1d1d1f]">
                    Agregar tarea específica para esta escala
                  </p>
                  <input
                    type="text"
                    required
                    value={newTaskLabel}
                    onChange={(e) => setNewTaskLabel(e.target.value)}
                    placeholder="Ej. Tramitar permiso especial de acceso a terminal..."
                    className="w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTaskNote}
                      onChange={(e) => setNewTaskNote(e.target.value)}
                      placeholder="Nota breve (opcional)..."
                      className="flex-1 rounded-xl border border-[#d2d2d7] bg-white px-3 py-1.5 text-[12.5px]"
                    />
                    <button
                      type="submit"
                      disabled={!newTaskLabel.trim()}
                      className="inline-flex items-center gap-1 rounded-full bg-[#0071e3] px-3.5 py-1.5 text-[12.5px] font-medium text-white whitespace-nowrap hover:bg-[#0077ed] disabled:opacity-45"
                    >
                      <Plus className="h-3.5 w-3.5" /> Agregar
                    </button>
                  </div>
                </form>
              )}

              {/* Checklist Items */}
              <div className="divide-y divide-[#e8e8ed] border-y border-[#e8e8ed]">
                {effectiveChecklist.map((item) => {
                  const canToggle =
                    canUpdateThisVessel && (permissions.canEditExistingRecords || !item.done);
                  return (
                    <div
                      key={item.id}
                      className={`py-3 flex items-start justify-between gap-3 ${
                        item.done ? 'opacity-75' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          disabled={!canToggle}
                          onClick={() => handleToggleChecklistItem(item)}
                          aria-label={`Marcar tarea ${item.label}`}
                          className="mt-0.5 shrink-0 disabled:cursor-default"
                        >
                          {item.done ? (
                            <CheckSquare className="h-4 w-4 text-[#15803d]" />
                          ) : (
                            <Square className="h-4 w-4 text-[#86868b] hover:text-[#0071e3]" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-[13.5px] font-medium text-[#1d1d1f] ${
                              item.done ? 'line-through text-[#6e6e73]' : ''
                            }`}
                          >
                            {item.label}
                          </p>
                          {item.nota && (
                            <p className="mt-0.5 text-[12px] text-[#6e6e73]">{item.nota}</p>
                          )}
                          {item.done && (item.doneBy || item.doneAt) && (
                            <p className="mt-0.5 font-mono-num text-[11px] text-[#15803d]">
                              Completado por {item.doneBy || 'Equipo'} {item.doneAt || ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {permissions.canDeleteRecords && (
                        <button
                          type="button"
                          onClick={() => handleDeleteChecklistItem(item.id)}
                          title="Quitar tarea del checklist"
                          className="text-[#86868b] hover:text-[#dc2626] shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'bitacora' && (
            <div className="space-y-5">
              {canUpdateThisVessel && (
                <form
                  onSubmit={handleQuickAppendNote}
                  className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#1d1d1f]">
                      Agregar observación a la bitácora
                    </span>
                    {savedNotice && (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#15803d]">
                        <Check className="h-3.5 w-3.5" /> Registrada
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={notaBitacora}
                      onChange={(e) => setNotaBitacora(e.target.value)}
                      placeholder="Ej. Remolcadores confirmados, atraque programado 14:00..."
                      className="flex-1 rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13.5px] text-[#1d1d1f]"
                    />
                    <button
                      type="submit"
                      disabled={!notaBitacora.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-3.5 py-2 text-[12.5px] font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#0077ed] disabled:opacity-45"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      Añadir
                    </button>
                  </div>
                </form>
              )}

              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-[#1d1d1f]">
                  Historial cronológico de eventos
                </h3>
                <span className="text-[12px] text-[#6e6e73] tabular-nums">
                  {bitacoraLines.length} registros
                </span>
              </div>
              {bitacoraLines.length > 0 ? (
                <ol className="relative border-l border-[#e8e8ed] ml-2 space-y-5 pl-5">
                  {bitacoraLines.map((entry, idx) => {
                    const m = entry.match(/^\[([^\]]+)\]\s*(.+)$/);
                    return (
                      <li key={idx} className="relative">
                        <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#0071e3] ring-4 ring-white" />
                        {m ? (
                          <>
                            <p className="font-mono-num text-[12px] font-medium text-[#6e6e73]">
                              {m[1]}
                            </p>
                            <p className="mt-1 text-[14px] leading-relaxed text-[#1d1d1f]">
                              {m[2]}
                            </p>
                          </>
                        ) : (
                          <p className="text-[14px] text-[#1d1d1f]">{entry}</p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="rounded-2xl bg-[#f5f5f7] p-6 text-center text-[13.5px] text-[#6e6e73]">
                  <Anchor className="mx-auto h-5 w-5 text-[#86868b]" />
                  <p className="mt-2">Aún no hay entradas en la bitácora de esta escala.</p>
                </div>
              )}
            </div>
          )}

          {tab === 'requerimientos' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold text-[#1d1d1f]">
                  Requerimientos vinculados a {vessel.buque}
                </h3>
                <button
                  type="button"
                  onClick={() => onJumpToRequirements(vessel.buque)}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-[#0071e3] hover:underline"
                >
                  Ver en Registro General <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {vesselReqs.length > 0 ? (
                <div className="divide-y divide-[#e8e8ed] border-y border-[#e8e8ed]">
                  {vesselReqs.map((r) => (
                    <div key={r.id} className="py-4">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-[#0071e3]">{r.tipo}</span>
                        <span
                          className={`font-medium ${
                            r.estatus === 'FINALIZADO' ? 'text-[#15803d]' : 'text-[#b45309]'
                          }`}
                        >
                          {r.estatus}
                        </span>
                      </div>
                      <p className="mt-1 font-display text-[14.5px] font-semibold text-[#1d1d1f]">
                        {r.asunto}
                      </p>
                      <p className="mt-1 text-[13px] text-[#6e6e73]">{r.requerimiento}</p>
                      <p className="mt-2 font-mono-num text-[11.5px] text-[#86868b]">
                        Registrado: {r.fecha}
                        {r.tiempoRespuesta ? ` · Respuesta: ${r.tiempoRespuesta}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-[#f5f5f7] p-6 text-center text-[13.5px] text-[#6e6e73]">
                  <FileText className="mx-auto h-5 w-5 text-[#86868b]" />
                  <p className="mt-2">No hay requerimientos asociados a este buque todavía.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
