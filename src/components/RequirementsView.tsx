import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  LayoutGrid,
  Mail,
  Pencil,
  Plus,
  Search,
  Share2,
  Table2,
  X,
} from 'lucide-react';
import type { Requirement } from '../types/iss.ts';
import { formatResponseDuration, normalizeRequirementCategory } from '../utils/maritime.ts';
import {
  computeAverageResponseLabel,
  getLatestObservation,
  parseObservationEntries,
  summarizeRequirements,
} from '../utils/requirementsReport.ts';
import { Modal } from './Modal.tsx';
import { RequirementDetailDrawer } from './RequirementDetailDrawer.tsx';
import { ShareRequirementsModal } from './ShareRequirementsModal.tsx';

interface RequirementsViewProps {
  requirements: Requirement[];
  companyName: string;
  initialSearch?: string;
  canManageRequirements: boolean;
  canEditDetails: boolean;
  canAnalyzeEmail: boolean;
  knownVessels?: string[];
  activeOperatorName?: string;
  onAddRequirement: (req: Requirement) => void;
  onUpdateRequirement: (req: Requirement) => void;
  onOpenEmailAnalyzer: () => void;
}

type RangeKey = 'ALL' | '7D' | '15D' | '30D';
type ViewMode = 'table' | 'cards';

export function RequirementsView({
  requirements,
  companyName,
  initialSearch = '',
  canManageRequirements,
  canEditDetails,
  canAnalyzeEmail,
  knownVessels = [],
  activeOperatorName,
  onAddRequirement,
  onUpdateRequirement,
  onOpenEmailAnalyzer,
}: RequirementsViewProps) {
  const [range, setRange] = useState<RangeKey>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('TODOS');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'EN PROCESO' | 'FINALIZADO'>('TODOS');
  const [search, setSearch] = useState(initialSearch);
  const [dateFilter, setDateFilter] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [openInEditMode, setOpenInEditMode] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const allKnownVessels = useMemo(() => {
    const fromReqs = requirements
      .map((r) => r.buque)
      .filter((b) => b && b !== 'Por asignar');
    return [...knownVessels, ...fromReqs];
  }, [knownVessels, requirements]);

  // Manual creation state
  const [tipo, setTipo] = useState('PDA');
  const [buque, setBuque] = useState('');
  const [puerto, setPuerto] = useState('');
  const [asunto, setAsunto] = useState('');
  const [requerimiento, setRequerimiento] = useState('');
  const [usuario, setUsuario] = useState(activeOperatorName || 'Mesa de Operaciones');

  const nowRef = new Date(2026, 11, 2, 12, 0).getTime();

  const rangedRequirements = useMemo(() => {
    if (range === 'ALL') return requirements;
    const days = range === '7D' ? 7 : range === '15D' ? 15 : 30;
    const cutoff = nowRef - days * 86400000;
    return requirements.filter((r) => {
      const dt = new Date(r.fecha.replace(' ', 'T')).getTime();
      return !Number.isFinite(dt) || dt >= cutoff;
    });
  }, [requirements, range, nowRef]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rangedRequirements) {
      const cat = normalizeRequirementCategory(r.tipo);
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [rangedRequirements]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rangedRequirements.filter((r) => {
      if (
        categoryFilter !== 'TODOS' &&
        normalizeRequirementCategory(r.tipo) !== categoryFilter
      ) {
        return false;
      }
      if (statusFilter !== 'TODOS' && r.estatus !== statusFilter) return false;
      if (dateFilter && !r.fecha.startsWith(dateFilter)) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.buque.toLowerCase().includes(q) ||
        r.puerto.toLowerCase().includes(q) ||
        r.asunto.toLowerCase().includes(q) ||
        r.requerimiento.toLowerCase().includes(q) ||
        r.tipo.toLowerCase().includes(q)
      );
    });
  }, [rangedRequirements, categoryFilter, statusFilter, dateFilter, search]);

  const summary = useMemo(() => summarizeRequirements(filtered), [filtered]);
  const avgResponse = useMemo(() => computeAverageResponseLabel(filtered), [filtered]);
  const closureRate =
    summary.total > 0 ? Math.round((summary.closedCount / summary.total) * 100) : 0;

  const selectedRequirement = useMemo(
    () => (selectedReqId ? requirements.find((r) => r.id === selectedReqId) || null : null),
    [requirements, selectedReqId]
  );

  const hasActiveFilters = Boolean(
    search || dateFilter || categoryFilter !== 'TODOS' || statusFilter !== 'TODOS' || range !== 'ALL'
  );

  const handleAddObservation = (req: Requirement, noteText: string) => {
    if (!canManageRequirements) return;
    const text = noteText.trim();
    if (!text) return;
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const authorPrefix = activeOperatorName ? `(${activeOperatorName}) ` : '';
    const line = `[${dd}-${mm}-${yyyy} ${hh}:${min}] ${authorPrefix}${text}`;
    const updatedObs = req.observaciones.trim()
      ? `${req.observaciones}\n${line}`
      : line;
    onUpdateRequirement({ ...req, observaciones: updatedObs });
  };

  const handleToggleStatus = (req: Requirement) => {
    if (!canManageRequirements) return;
    if (req.estatus === 'EN PROCESO') {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const hh = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      onUpdateRequirement({
        ...req,
        estatus: 'FINALIZADO',
        fechaFin: `${yyyy}-${mm}-${dd} ${hh}:${min}`,
        tiempoRespuesta: formatResponseDuration(req.fecha, now),
      });
    } else if (canEditDetails) {
      onUpdateRequirement({
        ...req,
        estatus: 'EN PROCESO',
        fechaFin: '',
        tiempoRespuesta: '',
      });
    }
  };

  const handleCreateManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRequirements) return;
    if (!buque.trim() || !asunto.trim()) return;
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const newId = `REQ-${yyyy.toString().slice(-2)}${mm}-${Math.floor(10 + Math.random() * 89)}`;
    onAddRequirement({
      id: newId,
      fecha: `${yyyy}-${mm}-${dd} ${hh}:${min}`,
      usuario: usuario.trim() || activeOperatorName || 'Mesa de Operaciones',
      tipo: normalizeRequirementCategory(tipo),
      buque: buque.trim().toUpperCase(),
      puerto: puerto.trim() || 'Por confirmar',
      asunto: asunto.trim(),
      requerimiento: requerimiento.trim() || asunto.trim(),
      observaciones: '',
      estatus: 'EN PROCESO',
      fechaFin: '',
      tiempoRespuesta: '',
    });
    setCreateOpen(false);
    setBuque('');
    setPuerto('');
    setAsunto('');
    setRequerimiento('');
  };

  const clearAllFilters = () => {
    setRange('ALL');
    setSearch('');
    setDateFilter('');
    setCategoryFilter('TODOS');
    setStatusFilter('TODOS');
  };

  return (
    <div className="mx-auto w-full max-w-[1840px] px-5 py-10 sm:px-8 lg:px-12 xl:px-14">
      {/* Executive Page Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-[12.5px] font-medium text-[#6e6e73]">Registro General ISS</p>
          <h1 className="mt-1 font-display text-[34px] font-semibold tracking-[-0.028em] text-[#1d1d1f]">
            Requerimientos Operativos
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[#6e6e73]">
            Control ejecutivo de solicitudes portuarias, tiempos de respuesta, bitácora por folio y reportes listos para Teams o WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-black"
          >
            <Share2 className="h-3.5 w-3.5" />
            Compartir reporte
          </button>
          {canAnalyzeEmail && (
            <button
              type="button"
              onClick={onOpenEmailAnalyzer}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-4 py-2 text-[13px] font-medium text-[#1d1d1f] whitespace-nowrap shrink-0 transition-colors hover:bg-[#f5f5f7]"
            >
              <Mail className="h-4 w-4 text-[#0071e3]" />
              Analizar correo
            </button>
          )}
          {canManageRequirements && (
            <button
              type="button"
              onClick={() => {
                setUsuario(activeOperatorName || 'Mesa de Operaciones');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#0077ed]"
            >
              <Plus className="h-4 w-4" />
              Nuevo requerimiento
            </button>
          )}
        </div>
      </div>

      {/* Executive 4-Column KPI Summary Strip (Centered Apple Hairline Grid) */}
      <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 border-y border-[#e8e8ed] divide-y lg:divide-y-0 lg:divide-x divide-[#e8e8ed]">
        <div className="flex flex-col items-center justify-center px-4 py-5 text-center lg:px-6">
          <p className="text-[12px] font-medium text-[#6e6e73]">Solicitudes en vista</p>
          <p className="mt-1 font-display tabular-nums text-[30px] font-semibold tracking-[-0.03em] text-[#1d1d1f]">
            {summary.total}
          </p>
          <p className="mt-0.5 text-[12px] text-[#86868b]">
            de {requirements.length} registrados en total
          </p>
        </div>

        <div className="flex flex-col items-center justify-center px-4 py-5 text-center lg:px-6">
          <p className="text-[12px] font-medium text-[#6e6e73]">En proceso</p>
          <p className="mt-1 font-display tabular-nums text-[30px] font-semibold tracking-[-0.03em] text-[#b45309]">
            {summary.openCount}
          </p>
          <p className="mt-0.5 text-[12px] text-[#86868b]">Seguimiento activo en mesa</p>
        </div>

        <div className="flex flex-col items-center justify-center px-4 py-5 text-center lg:px-6">
          <p className="text-[12px] font-medium text-[#6e6e73]">Finalizados</p>
          <p className="mt-1 font-display tabular-nums text-[30px] font-semibold tracking-[-0.03em] text-[#15803d]">
            {summary.closedCount}
          </p>
          <p className="mt-0.5 tabular-nums text-[12px] text-[#86868b]">
            {closureRate}% de atención cerrada
          </p>
        </div>

        <div className="flex flex-col items-center justify-center px-4 py-5 text-center lg:px-6">
          <p className="text-[12px] font-medium text-[#6e6e73]">Respuesta promedio</p>
          <p className="mt-1 font-display tabular-nums text-[30px] font-semibold tracking-[-0.03em] text-[#1d1d1f]">
            {avgResponse.label}
          </p>
          <p className="mt-0.5 text-[12px] text-[#86868b]">
            {avgResponse.sampleCount > 0
              ? `Calculado sobre ${avgResponse.sampleCount} ${avgResponse.sampleCount === 1 ? 'cierre' : 'cierres'}`
              : 'Sin cierres medidos en vista'}
          </p>
        </div>
      </div>

      {/* Unified Precision Filter & Display Toolbar */}
      <div className="mt-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868b]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por folio, buque, puerto, categoría o asunto..."
              className="w-full rounded-xl border border-[#d2d2d7] bg-[#f5f5f7]/65 py-2.5 pl-10 pr-4 text-[13.5px] text-[#1d1d1f] transition-colors focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filtrar por fecha"
              className="rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2 font-mono-num text-[13px] text-[#1d1d1f]"
            />

            <div className="inline-flex rounded-xl bg-[#f5f5f7] p-1">
              {(['TODOS', 'EN PROCESO', 'FINALIZADO'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                    statusFilter === st
                      ? 'bg-white text-[#1d1d1f] shadow-xs'
                      : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                  }`}
                >
                  {st === 'TODOS' ? 'Todos' : st === 'EN PROCESO' ? 'En proceso' : 'Finalizados'}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl bg-[#f5f5f7] p-1" role="group" aria-label="Modo de visualización">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Tabla
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Tarjetas
              </button>
            </div>
          </div>
        </div>

        {/* Balanced Category Markers Grid & Period Bar */}
        <div className="space-y-3 border-b border-[#e8e8ed] pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-[12px] font-medium text-[#6e6e73]">
              Filtrar por categoría operativa
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-xl bg-[#f5f5f7] p-1">
                {(
                  [
                    { id: 'ALL', label: 'Todo' },
                    { id: '7D', label: '7 días' },
                    { id: '15D', label: '15 días' },
                    { id: '30D', label: '30 días' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRange(opt.id)}
                    className={`rounded-lg px-2.5 py-1 text-[12px] font-medium whitespace-nowrap transition-colors ${
                      range === opt.id
                        ? 'bg-white text-[#1d1d1f] shadow-xs'
                        : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#e8e8ed] bg-white px-3 py-1.5 text-[12px] font-medium text-[#6e6e73] whitespace-nowrap transition-colors hover:bg-[#f5f5f7] hover:text-[#1d1d1f]"
                >
                  <X className="h-3.5 w-3.5" />
                  Limpiar
                </button>
              )}
            </div>
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            role="group"
            aria-label="Categorías de requerimientos"
          >
            <button
              type="button"
              onClick={() => setCategoryFilter('TODOS')}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[12.5px] font-medium transition-colors ${
                categoryFilter === 'TODOS'
                  ? 'border-[#1d1d1f] bg-[#1d1d1f] text-white'
                  : 'border-[#e8e8ed] bg-white text-[#1d1d1f] hover:border-[#d2d2d7] hover:bg-[#fbfbfd]'
              }`}
            >
              <span className="truncate">Todas las categorías</span>
              <span
                className={`font-mono-num text-[12px] font-semibold shrink-0 ${
                  categoryFilter === 'TODOS' ? 'text-white/80' : 'text-[#6e6e73]'
                }`}
              >
                {rangedRequirements.length}
              </span>
            </button>

            {categoryCounts.map(([cat, count]) => {
              const isSelected = categoryFilter === cat;
              const formattedLabel =
                cat === 'PDA' || cat === 'LPA'
                  ? cat
                  : cat
                      .toLowerCase()
                      .replace(/(^|\s|\/)(\S)/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter((prev) => (prev === cat ? 'TODOS' : cat))}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[12.5px] font-medium transition-colors ${
                    isSelected
                      ? 'border-[#1d1d1f] bg-[#1d1d1f] text-white'
                      : 'border-[#e8e8ed] bg-white text-[#1d1d1f] hover:border-[#d2d2d7] hover:bg-[#fbfbfd]'
                  }`}
                >
                  <span className="truncate">{formattedLabel}</span>
                  <span
                    className={`font-mono-num text-[12px] font-semibold shrink-0 ${
                      isSelected ? 'text-white/80' : 'text-[#6e6e73]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content: Executive Table (Default) or Compact Cards */}
      {filtered.length === 0 ? (
        <div className="mt-6 rounded-[20px] border border-[#e8e8ed] bg-[#f5f5f7]/60 px-6 py-14 text-center">
          <p className="text-[15px] font-semibold text-[#1d1d1f]">
            No hay requerimientos que coincidan con los filtros seleccionados.
          </p>
          <p className="mt-1.5 text-[13.5px] text-[#6e6e73]">
            Ajusta los criterios de búsqueda o registra una nueva solicitud operativa.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-4 rounded-full border border-[#d2d2d7] bg-white px-4 py-2 text-[13px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
            >
              Restablecer filtros
            </button>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <section
          aria-label="Tabla ejecutiva de requerimientos"
          className="mt-6 overflow-hidden rounded-[20px] border border-[#e8e8ed] bg-white"
        >
          {/* Obsidian Executive Top Bar — echoing the Teams / PNG report aesthetic */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#1d1d1f] px-5 py-3.5 text-white">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold tracking-[-0.01em] text-white">
                {companyName} · Mesa de Operaciones
              </p>
              <p className="mt-0.5 font-mono-num text-[12px] text-[#a1a1a6]">
                {summary.total} {summary.total === 1 ? 'requerimiento' : 'requerimientos'} ·{' '}
                {summary.openCount} en proceso · {summary.closedCount} finalizados · Haz clic en cualquier fila para abrir su bitácora
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-1.5 text-[12px] font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/20"
            >
              <Share2 className="h-3.5 w-3.5" />
              Enviar a Teams / WhatsApp
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e8e8ed] bg-[#f5f5f7] text-[11px] font-semibold tracking-[0.04em] text-[#6e6e73]">
                  <th className="py-3 pl-5 pr-2.5 whitespace-nowrap">FOLIO / FECHA</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">CATEGORÍA</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">BUQUE / PUERTO</th>
                  <th className="px-2.5 py-3">ASUNTO Y DETALLE</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">ESTATUS</th>
                  <th className="px-2.5 py-3">ÚLTIMA OBSERVACIÓN</th>
                  <th className="py-3 pl-2.5 pr-5 text-right whitespace-nowrap">ACCIONES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f0f3]">
                {filtered.map((req) => {
                  const isClosed = req.estatus === 'FINALIZADO';
                  const latestNote = getLatestObservation(req.observaciones);
                  const noteCount = parseObservationEntries(req.observaciones).length;

                  return (
                    <tr
                      key={req.id}
                      onClick={() => {
                        setOpenInEditMode(false);
                        setSelectedReqId(req.id);
                      }}
                      className="group cursor-pointer align-top transition-colors hover:bg-[#f5f5f7]/65"
                    >
                      <td className="py-4 pl-5 pr-2.5 whitespace-nowrap">
                        <p className="font-mono-num text-[12px] font-semibold text-[#1d1d1f]">
                          {req.id}
                        </p>
                        <p className="mt-0.5 font-mono-num text-[11px] text-[#86868b]">
                          {req.fecha}
                        </p>
                      </td>

                      <td className="px-2.5 py-4 whitespace-nowrap">
                        <span className="text-[11.5px] font-semibold text-[#0071e3]">
                          {req.tipo}
                        </span>
                      </td>

                      <td className="px-2.5 py-4 whitespace-nowrap">
                        <p
                          className={`text-[12.5px] font-semibold ${
                            req.buque === 'Por asignar' ? 'text-[#b45309]' : 'text-[#1d1d1f]'
                          }`}
                        >
                          {req.buque}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#6e6e73]">{req.puerto}</p>
                      </td>

                      <td className="px-2.5 py-4 w-[27%]">
                        <p className="line-clamp-2 text-[13px] font-medium leading-snug text-[#1d1d1f] transition-colors group-hover:text-[#0071e3]">
                          {req.asunto}
                        </p>
                        <p className="mt-1 line-clamp-1 text-[11.5px] text-[#6e6e73]">
                          {req.requerimiento}
                        </p>
                      </td>

                      <td className="px-2.5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[12px] font-semibold ${
                            isClosed ? 'text-[#15803d]' : 'text-[#b45309]'
                          }`}
                        >
                          {isClosed ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          {isClosed ? 'Finalizado' : 'En proceso'}
                        </span>
                        {req.tiempoRespuesta && (
                          <p className="mt-0.5 font-mono-num text-[11px] text-[#86868b]">
                            Resp: {req.tiempoRespuesta}
                          </p>
                        )}
                      </td>

                      <td className="px-2.5 py-4 w-[22%]">
                        {latestNote ? (
                          <>
                            <p className="line-clamp-2 text-[12px] leading-snug text-[#424245]">
                              {latestNote}
                            </p>
                            {noteCount > 1 && (
                              <p className="mt-1 tabular-nums text-[11px] text-[#86868b]">
                                {noteCount} notas registradas
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="text-[12px] text-[#a1a1a6]">Sin observaciones</span>
                        )}
                      </td>

                      <td
                        className="py-4 pl-2.5 pr-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canEditDetails && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenInEditMode(true);
                                setSelectedReqId(req.id);
                              }}
                              aria-label={`Editar ${req.id}`}
                              className="inline-flex items-center gap-1 rounded-full border border-[#d2d2d7] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
                            >
                              <Pencil className="h-3 w-3 text-[#0071e3]" />
                              Editar
                            </button>
                          )}
                          {canManageRequirements && (!isClosed || canEditDetails) && (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(req)}
                              className="rounded-full border border-[#d2d2d7] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
                            >
                              {isClosed ? 'Reabrir' : 'Finalizar'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenInEditMode(false);
                              setSelectedReqId(req.id);
                            }}
                            aria-label={`Abrir expediente ${req.id}`}
                            className="inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[11.5px] font-medium text-[#0071e3] transition-colors hover:bg-[#0071e3]/8"
                          >
                            Ver
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* Compact Editorial Cards View */
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((req) => {
            const isClosed = req.estatus === 'FINALIZADO';
            const latestNote = getLatestObservation(req.observaciones);
            return (
              <article
                key={req.id}
                onClick={() => setSelectedReqId(req.id)}
                className="group flex cursor-pointer flex-col justify-between rounded-[20px] border border-[#e8e8ed] bg-white p-6 transition-colors hover:border-[#d2d2d7] hover:bg-[#fbfbfd]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[12px] text-[#6e6e73]">
                      <span className="font-mono-num font-semibold text-[#1d1d1f]">{req.id}</span>
                      {' · '}
                      <span className="font-semibold text-[#0071e3]">{req.tipo}</span>
                      {' · '}
                      <span className="font-mono-num">{req.fecha}</span>
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap ${
                        isClosed ? 'text-[#15803d]' : 'text-[#b45309]'
                      }`}
                    >
                      {isClosed ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {isClosed ? 'Finalizado' : 'En proceso'}
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-[17.5px] font-semibold leading-snug tracking-[-0.015em] text-[#1d1d1f] group-hover:text-[#0071e3] transition-colors">
                    {req.asunto}
                  </h2>

                  <p className="mt-1 text-[13px] font-medium text-[#424245]">
                    {req.buque} <span className="font-normal text-[#6e6e73]">· {req.puerto}</span>
                  </p>

                  <p className="mt-2.5 line-clamp-2 text-[13.5px] leading-relaxed text-[#6e6e73]">
                    {req.requerimiento}
                  </p>
                </div>

                <div className="mt-5 border-t border-[#f0f0f3] pt-3.5 flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-[12px] text-[#6e6e73]">
                    {latestNote ? (
                      <>
                        <span className="font-medium text-[#1d1d1f]">Seguimiento: </span>
                        {latestNote}
                      </>
                    ) : req.tiempoRespuesta ? (
                      <span className="font-mono-num">Resp: {req.tiempoRespuesta}</span>
                    ) : (
                      'Sin observaciones aún'
                    )}
                  </p>

                  <div
                    className="flex items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {canEditDetails && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenInEditMode(true);
                          setSelectedReqId(req.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#d2d2d7] bg-white px-3 py-1 text-[12px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        <Pencil className="h-3 w-3 text-[#0071e3]" />
                        Editar
                      </button>
                    )}
                    {canManageRequirements && (!isClosed || canEditDetails) && (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(req)}
                        className="rounded-full border border-[#d2d2d7] bg-white px-3 py-1 text-[12px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        {isClosed ? 'Reabrir' : 'Finalizar'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenInEditMode(false);
                        setSelectedReqId(req.id);
                      }}
                      className="inline-flex items-center gap-0.5 text-[12.5px] font-medium text-[#0071e3]"
                    >
                      Abrir
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Slide-Over Detail & Observation Log Drawer */}
      <RequirementDetailDrawer
        requirement={selectedRequirement}
        canManageRequirements={canManageRequirements}
        canEditDetails={canEditDetails}
        initialEditMode={openInEditMode}
        knownVessels={allKnownVessels}
        onClose={() => {
          setSelectedReqId(null);
          setOpenInEditMode(false);
        }}
        onToggleStatus={handleToggleStatus}
        onAddObservation={handleAddObservation}
        onSaveDetails={onUpdateRequirement}
      />

      {/* Create Requirement Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nuevo requerimiento operativo"
        subtitle="Se registrará en estatus En proceso con fecha y folio automático."
      >
        <form onSubmit={handleCreateManual} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Categoría</span>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                <option value="PDA">PDA</option>
                <option value="CREW CHANGE">CREW CHANGE</option>
                <option value="PROVISIONES">PROVISIONES</option>
                <option value="GARBAGE / BASURA">GARBAGE / BASURA</option>
                <option value="SPARE PARTS">SPARE PARTS</option>
                <option value="ASISTENCIA MÉDICA">ASISTENCIA MÉDICA</option>
                <option value="LPA">LPA</option>
                <option value="NOMINACIÓN">NOMINACIÓN</option>
                <option value="BUNKERING">BUNKERING</option>
                <option value="INSPECCIÓN / AUDITORÍA">INSPECCIÓN / AUDITORÍA</option>
                <option value="SERVICIO">SERVICIO</option>
                <option value="INFORMACIÓN">INFORMACIÓN</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Responsable / Mesa</span>
              <input
                type="text"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Buque *</span>
              <input
                type="text"
                required
                list="iss-known-vessels-manual"
                value={buque}
                onChange={(e) => setBuque(e.target.value)}
                placeholder="Ej. MT PIS BALI"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
              <datalist id="iss-known-vessels-manual">
                {Array.from(new Set(allKnownVessels)).map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Puerto</span>
              <input
                type="text"
                value={puerto}
                onChange={(e) => setPuerto(e.target.value)}
                placeholder="Ej. Veracruz"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[12px] font-medium text-[#6e6e73]">Asunto *</span>
            <input
              type="text"
              required
              value={asunto}
              onChange={(e) => setAsunto(e.target.value)}
              placeholder="Resumen breve de la solicitud"
              className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
            />
          </label>
          <label className="block">
            <span className="text-[12px] font-medium text-[#6e6e73]">Detalle del requerimiento</span>
            <textarea
              rows={3}
              value={requerimiento}
              onChange={(e) => setRequerimiento(e.target.value)}
              placeholder="Describe instrucciones operativas, fechas o cantidades..."
              className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
            />
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-full px-4 py-2 text-[13.5px] font-medium text-[#6e6e73]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0071e3] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#0077ed]"
            >
              Registrar requerimiento
            </button>
          </div>
        </form>
      </Modal>

      {/* Share Report Modal (WhatsApp, Teams HTML/Markdown Table, Retina PNG) */}
      <ShareRequirementsModal
        open={shareOpen}
        companyName={companyName}
        allRequirements={requirements}
        filteredRequirements={filtered}
        defaultScope={filtered.length !== requirements.length ? 'filtered' : 'open'}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
