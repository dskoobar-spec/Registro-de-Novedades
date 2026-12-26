import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Search, X } from 'lucide-react';
import type { AgencyDivision, Vessel, VesselStatus } from '../types/iss.ts';
import { VESSEL_STAGES, formatBitacoraStamp, getVesselStatusColor } from '../utils/maritime.ts';
import { Modal } from './Modal.tsx';
import { VesselStageTrack } from './VesselStageTrack.tsx';

interface FleetViewProps {
  vessels: Vessel[];
  activeDivision: AgencyDivision;
  canCreateVessel: boolean;
  activeOperatorName?: string;
  initialCreateOpen?: boolean;
  onConsumeInitialCreate?: () => void;
  onChangeDivision: (division: AgencyDivision) => void;
  onSelectVessel: (vessel: Vessel) => void;
  onAddVessel: (vessel: Vessel) => void;
}

export function FleetView({
  vessels,
  activeDivision,
  canCreateVessel,
  activeOperatorName,
  initialCreateOpen = false,
  onConsumeInitialCreate,
  onChangeDivision,
  onSelectVessel,
  onAddVessel,
}: FleetViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('TODOS');
  const [showSailed, setShowSailed] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  // New vessel form state
  const [newDivision, setNewDivision] = useState<AgencyDivision>(activeDivision);
  const [buque, setBuque] = useState('');
  const [puerto, setPuerto] = useState('Coatzacoalcos');
  const [terminal, setTerminal] = useState('');
  const [estatus, setEstatus] = useState<VesselStatus>('Nominado');
  const [operacion, setOperacion] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [eta, setEta] = useState('TBC');
  const [etb, setEtb] = useState('TBC');
  const [etd, setEtd] = useState('TBC');
  const [job, setJob] = useState('');
  const [imo, setImo] = useState('');
  const [notaInicial, setNotaInicial] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (initialCreateOpen && canCreateVessel) {
      setNewDivision(activeDivision);
      setCreateOpen(true);
      onConsumeInitialCreate?.();
    }
  }, [initialCreateOpen, canCreateVessel, activeDivision, onConsumeInitialCreate]);

  const divisionVessels = useMemo(
    () => vessels.filter((v) => v.division === activeDivision),
    [vessels, activeDivision]
  );

  const counts = useMemo(() => {
    const c: Record<VesselStatus, number> = {
      Nominado: 0,
      'En tránsito': 0,
      Arribado: 0,
      Fondeado: 0,
      Atracado: 0,
      Zarpó: 0,
    };
    for (const v of divisionVessels) c[v.estatus] = (c[v.estatus] || 0) + 1;
    return c;
  }, [divisionVessels]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return divisionVessels.filter((v) => {
      if (statusFilter !== 'TODOS' && v.estatus !== statusFilter) return false;
      if (!q) return true;
      return (
        v.buque.toLowerCase().includes(q) ||
        v.puerto.toLowerCase().includes(q) ||
        v.terminal.toLowerCase().includes(q) ||
        v.job.toLowerCase().includes(q) ||
        v.imo.toLowerCase().includes(q) ||
        v.operacion.toLowerCase().includes(q)
      );
    });
  }, [divisionVessels, search, statusFilter]);

  const activeList = filtered.filter((v) => v.estatus !== 'Zarpó');
  const sailedList = filtered.filter((v) => v.estatus === 'Zarpó');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateVessel) return;
    if (!buque.trim() || !puerto.trim()) {
      setFormError('Indica el nombre del buque y el puerto.');
      return;
    }
    const id = `VES-${Date.now().toString().slice(-4)}`;
    const stamp = formatBitacoraStamp(new Date());
    const authorTag = activeOperatorName ? `(${activeOperatorName}) ` : '';
    const baseNote = `${stamp} ${authorTag}Escala registrada en estatus ${estatus} para ${puerto.trim()}.`;
    const fullBitacora = notaInicial.trim()
      ? `${baseNote}\n${stamp} ${authorTag}${notaInicial.trim()}`
      : baseNote;
    const newVessel: Vessel = {
      id,
      division: newDivision,
      buque: buque.trim().toUpperCase(),
      puerto: puerto.trim(),
      terminal: terminal.trim() || 'Por asignar',
      estatus,
      operacion: operacion.trim() || 'Operación portuaria',
      cantidad: cantidad.trim() || 'Por confirmar',
      eta: eta.trim() || 'TBC',
      etb: etb.trim() || 'TBC',
      etd: etd.trim() || 'TBC',
      job: job.trim() || `JOB-${new Date().getFullYear().toString().slice(-2)}${Math.floor(1000 + Math.random() * 8999)}`,
      daDesk: 'Pendiente',
      anticipo: 'En trámite',
      imo: imo.trim() || '—',
      grt: '—',
      loa: '—',
      beam: '—',
      sistemaActualizado: false,
      bitacora: fullBitacora,
    };
    onAddVessel(newVessel);
    onChangeDivision(newDivision);
    setCreateOpen(false);
    setBuque('');
    setTerminal('');
    setOperacion('');
    setCantidad('');
    setJob('');
    setImo('');
    setNotaInicial('');
    setFormError('');
  };

  return (
    <div className="mx-auto w-full max-w-[1840px] px-5 py-10 sm:px-8 lg:px-12 xl:px-14">
      {/* Page Header & Apple Segmented Division Switch */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[12.5px] font-medium text-[#6e6e73]">Control Marítimo</p>
          <h1 className="mt-1 font-display text-[32px] font-semibold tracking-[-0.025em] text-[#1d1d1f]">
            {activeDivision}
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[#6e6e73]">
            {activeDivision === 'Charter Agent'
              ? 'Escalas de fletamento con seguimiento de terminal, bitácora y cálculo automático de tiempos.'
              : 'Atención a tripulaciones, refacciones, inspecciones y servicios en puerto o fondeo.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-full bg-[#f5f5f7] p-1 border border-[#e8e8ed]">
            {(['Charter Agent', 'Husbandry Agent'] as AgencyDivision[]).map((div) => (
              <button
                key={div}
                type="button"
                onClick={() => onChangeDivision(div)}
                className={`rounded-full px-4 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                  activeDivision === div
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                {div}
              </button>
            ))}
          </div>

          {canCreateVessel && (
            <button
              type="button"
              onClick={() => {
                setNewDivision(activeDivision);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap transition-colors hover:bg-[#0077ed]"
            >
              <Plus className="h-4 w-4" />
              Nueva escala
            </button>
          )}
        </div>
      </div>

      {/* 6 Status Counters in exact operational order */}
      <div className="mt-8 grid grid-cols-3 sm:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#e8e8ed] border-y border-[#e8e8ed] py-5">
        {VESSEL_STAGES.map((stageKey) => {
          const { text } = getVesselStatusColor(stageKey);
          const active = statusFilter === stageKey;
          return (
            <button
              key={stageKey}
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === stageKey ? 'TODOS' : stageKey))
              }
              className={`flex flex-col items-center justify-center px-2 py-2 sm:py-0 text-center transition-opacity hover:opacity-75 ${
                active ? 'underline underline-offset-4' : ''
              }`}
            >
              <p className="text-[12px] font-medium text-[#6e6e73] whitespace-nowrap">{stageKey}</p>
              <p className={`mt-1 font-display text-[30px] font-semibold leading-none tabular-nums ${text}`}>
                {counts[stageKey]}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filter & Search Bar */}
      <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868b]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por buque, puerto, terminal, JOB o IMO..."
            className="w-full rounded-xl border border-[#d2d2d7] bg-[#f5f5f7]/60 py-2.5 pl-10 pr-4 text-[13.5px] text-[#1d1d1f] placeholder:text-[#86868b] focus:bg-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filtrar por estatus"
          className="rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2.5 text-[13.5px] text-[#1d1d1f]"
        >
          <option value="TODOS">Todos los estatus</option>
          {VESSEL_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        {(search || statusFilter !== 'TODOS') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('TODOS');
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#e8e8ed] px-3.5 py-2.5 text-[13px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
          >
            <X className="h-3.5 w-3.5" /> Limpiar
          </button>
        )}
      </div>

      {/* Active Vessels Grid */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-[17px] font-semibold text-[#1d1d1f]">
            Escalas activas ({activeList.length})
          </h2>
          <p className="text-[12.5px] text-[#6e6e73]">Haz clic en cualquier buque para abrir la ficha</p>
        </div>

        {activeList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
            {activeList.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVessel(v)}
                className="group flex flex-col justify-between rounded-2xl border border-[#e8e8ed] bg-white p-6 text-left transition-colors hover:border-[#d2d2d7] hover:bg-[#fbfbfd]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className={`font-semibold ${getVesselStatusColor(v.estatus).text}`}>
                      {v.estatus}
                    </span>
                    <span className="font-mono-num text-[#86868b]">{v.job}</span>
                  </div>

                  <h3 className="mt-2 font-display text-[18px] font-semibold tracking-[-0.015em] text-[#1d1d1f]">
                    {v.buque}
                  </h3>
                  <p className="mt-1 text-[13.5px] text-[#6e6e73]">
                    {v.puerto} · {v.terminal}
                  </p>
                  <p className="mt-2 text-[13px] text-[#1d1d1f]/85">
                    {v.operacion} · <span className="text-[#6e6e73]">{v.cantidad}</span>
                  </p>

                  <div className="mt-4">
                    <VesselStageTrack status={v.estatus} compact />
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[#e8e8ed] pt-4 text-[11.5px]">
                  <div>
                    <span className="block text-[#86868b]">ETA</span>
                    <span className="mt-0.5 block font-mono-num font-medium text-[#1d1d1f] truncate">
                      {v.eta === 'TBC' ? 'TBC' : v.eta.slice(5, 16)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#86868b]">ETB</span>
                    <span className="mt-0.5 block font-mono-num font-medium text-[#1d1d1f] truncate">
                      {v.etb === 'TBC' ? 'TBC' : v.etb.slice(5, 16)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#86868b]">ETD</span>
                    <span className="mt-0.5 block font-mono-num font-medium text-[#1d1d1f] truncate">
                      {v.etd === 'TBC' ? 'TBC' : v.etd.slice(5, 16)}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7]/60 px-6 py-12 text-center">
            <p className="text-[14.5px] font-medium text-[#1d1d1f]">
              No se encontraron escalas activas con el filtro actual.
            </p>
            <p className="mt-1 text-[13px] text-[#6e6e73]">
              Prueba limpiando la búsqueda o registra una nueva escala en {activeDivision}.
            </p>
          </div>
        )}
      </div>

      {/* Collapsible Sailed Vessels Section */}
      {sailedList.length > 0 && (
        <div className="mt-10 border-t border-[#e8e8ed] pt-6">
          <button
            type="button"
            onClick={() => setShowSailed((prev) => !prev)}
            className="flex items-center gap-2 font-display text-[15px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f]"
          >
            {showSailed ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            Buques zarpados ({sailedList.length})
          </button>

          {showSailed && (
            <div className="mt-4 divide-y divide-[#e8e8ed] rounded-2xl border border-[#e8e8ed] bg-white">
              {sailedList.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVessel(v)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#f5f5f7]/60"
                >
                  <div>
                    <p className="font-display text-[15px] font-semibold text-[#1d1d1f]">
                      {v.buque}{' '}
                      <span className="font-mono-num text-[12px] font-normal text-[#86868b]">
                        · {v.job}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[13px] text-[#6e6e73]">
                      {v.puerto} · {v.terminal} · {v.operacion}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[12.5px] font-medium text-[#6e6e73]">Zarpó</p>
                    <p className="font-mono-num text-[12px] text-[#86868b]">{v.etd}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Vessel Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={`Nueva escala · ${newDivision}`}
        subtitle="Registra un buque en el control marítimo con seguimiento en tiempo real."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">División de Control Marítimo</span>
              <select
                value={newDivision}
                onChange={(e) => setNewDivision(e.target.value as AgencyDivision)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13.5px] font-medium text-[#1d1d1f]"
              >
                <option value="Charter Agent">Charter Agent</option>
                <option value="Husbandry Agent">Husbandry Agent</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Nombre del buque *</span>
              <input
                type="text"
                required
                value={buque}
                onChange={(e) => setBuque(e.target.value)}
                placeholder="Ej. MT EAGLE VERACRUZ"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Puerto *</span>
              <input
                type="text"
                required
                value={puerto}
                onChange={(e) => setPuerto(e.target.value)}
                placeholder="Ej. Coatzacoalcos"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Terminal</span>
              <input
                type="text"
                value={terminal}
                onChange={(e) => setTerminal(e.target.value)}
                placeholder="Ej. Pajaritos Muelle 4"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Estatus inicial</span>
              <select
                value={estatus}
                onChange={(e) => setEstatus(e.target.value as VesselStatus)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                {VESSEL_STAGES.filter((st) => st !== 'Zarpó').map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Operación / Producto</span>
              <input
                type="text"
                value={operacion}
                onChange={(e) => setOperacion(e.target.value)}
                placeholder="Ej. Descarga Gasolina / Crew Change"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Cantidad / Detalle</span>
              <input
                type="text"
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                placeholder="Ej. 35,000 MT o 5 ON / 4 OFF"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">ETA</span>
              <input
                type="text"
                value={eta}
                onChange={(e) => setEta(e.target.value)}
                placeholder="YYYY-MM-DD HH:mm o TBC"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">ETB</span>
              <input
                type="text"
                value={etb}
                onChange={(e) => setEtb(e.target.value)}
                placeholder="YYYY-MM-DD HH:mm o TBC"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">ETD</span>
              <input
                type="text"
                value={etd}
                onChange={(e) => setEtd(e.target.value)}
                placeholder="YYYY-MM-DD HH:mm o TBC"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">JOB</span>
              <input
                type="text"
                value={job}
                onChange={(e) => setJob(e.target.value)}
                placeholder="Auto si se deja vacío"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">IMO</span>
              <input
                type="text"
                value={imo}
                onChange={(e) => setImo(e.target.value)}
                placeholder="Ej. 9812345"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">
                Observación inicial de seguimiento (opcional)
              </span>
              <textarea
                rows={2}
                value={notaInicial}
                onChange={(e) => setNotaInicial(e.target.value)}
                placeholder="Ej. Confirmada nominación por fletador, pendiente ventana de muelle..."
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-full px-4 py-2 text-[13.5px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0071e3] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#0077ed]"
            >
              Registrar escala
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
