import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  AlertCircle,
  Clock,
  Image as ImageIcon,
  Type,
  Users,
  Mail,
  Share2,
  RefreshCw,
  FileSpreadsheet,
  UploadCloud,
  Plus,
  Link2,
  Check,
} from 'lucide-react';
import type {
  AgencyDivision,
  AppSection,
  FinanceMovement,
  FinanceService,
  OperationalConfig,
  Requirement,
  SheetsSyncConfig,
  SiteContentConfig,
  Vessel,
  VesselAlert,
} from '../types/iss.ts';
import type { RolePermissions } from '../utils/permissions.ts';
import { detectOperationalAlerts, getVesselStatusColor } from '../utils/maritime.ts';
import { computeMonthlyRevenue, formatMoney } from '../utils/finance.ts';
import { getLatestObservation } from '../utils/requirementsReport.ts';
import { extractSpreadsheetId } from '../utils/sheetsSync.ts';
import { buildPublicViewUrl } from '../utils/publicLink.ts';
import { VesselStageTrack } from './VesselStageTrack.tsx';
import type { AdminStudioTab } from './AdminStudioModal.tsx';

interface HomeViewProps {
  vessels: Vessel[];
  requirements: Requirement[];
  operationalConfig: OperationalConfig;
  financeServices: FinanceService[];
  financeMovements: FinanceMovement[];
  siteContent: SiteContentConfig;
  sheetsConfig: SheetsSyncConfig;
  isSyncingSheets: boolean;
  isRefreshingLive: boolean;
  lastLiveRefreshAt?: string;
  pendingSheetsCount: number;
  isAdminAccount: boolean;
  permissions: RolePermissions;
  activeOperatorName?: string;
  onNavigate: (section: AppSection, division?: AgencyDivision) => void;
  onSelectVessel: (vessel: Vessel) => void;
  onOpenAdminStudio: (tab: AdminStudioTab) => void;
  onOpenEmailAnalyzer: () => void;
  onOpenNewVessel: () => void;
  onOpenShareRequirements: () => void;
  onSyncSheets: (overrideUrl?: string) => void;
  onPushPendingToSheets: () => void;
  onRefreshLive: () => void;
}

export function HomeView({
  vessels,
  requirements,
  operationalConfig,
  financeServices,
  financeMovements,
  siteContent,
  sheetsConfig,
  isSyncingSheets,
  isRefreshingLive,
  lastLiveRefreshAt,
  pendingSheetsCount,
  isAdminAccount,
  permissions,
  activeOperatorName,
  onNavigate,
  onSelectVessel,
  onOpenAdminStudio,
  onOpenEmailAnalyzer,
  onOpenNewVessel,
  onOpenShareRequirements,
  onSyncSheets,
  onPushPendingToSheets,
  onRefreshLive,
}: HomeViewProps) {
  const [vesselFilter, setVesselFilter] = useState<'todas' | 'alertas'>('todas');
  const [divisionFilter, setDivisionFilter] = useState<'TODAS' | AgencyDivision>('TODAS');
  const [quickSheetUrl, setQuickSheetUrl] = useState(sheetsConfig.spreadsheetUrl || '');
  const [quickUrlError, setQuickUrlError] = useState('');
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);

  const activeVessels = vessels.filter((v) => v.estatus !== 'Zarpó');
  const activePortsCount = useMemo(
    () =>
      new Set(
        activeVessels
          .map((v) => (v.puerto || '').trim().toLowerCase())
          .filter(Boolean)
      ).size,
    [activeVessels]
  );
  const charterCount = activeVessels.filter((v) => v.division === 'Charter Agent').length;
  const husbandryCount = activeVessels.filter((v) => v.division === 'Husbandry Agent').length;

  const openReqs = requirements.filter((r) => r.estatus === 'EN PROCESO');
  const closedReqs = requirements.filter((r) => r.estatus === 'FINALIZADO');

  const alertsByVessel = useMemo(() => {
    const alerts = detectOperationalAlerts(
      vessels,
      new Date(),
      operationalConfig.vesselAlertWindowHours
    );
    const map = new Map<string, VesselAlert[]>();
    for (const a of alerts) {
      const list = map.get(a.vesselId) || [];
      list.push(a);
      map.set(a.vesselId, list);
    }
    return map;
  }, [vessels, operationalConfig.vesselAlertWindowHours]);

  const divisionScopedVessels =
    divisionFilter === 'TODAS'
      ? activeVessels
      : activeVessels.filter((v) => v.division === divisionFilter);

  const vesselsWithAlertCount = divisionScopedVessels.filter((v) => alertsByVessel.has(v.id)).length;
  const displayedVessels =
    vesselFilter === 'alertas'
      ? divisionScopedVessels.filter((v) => alertsByVessel.has(v.id))
      : divisionScopedVessels;

  const currentMonth = '2026-12';
  const monthlyRev = computeMonthlyRevenue(financeServices, financeMovements, currentMonth);

  const rawDate = new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  const todayFormatted = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);

  return (
    <div className="bg-white">
      {/* Contextual Role Bar (Admin CMS shortcuts or Operator bar; Public stays completely clean) */}
      {permissions.canEditSiteContent && (
        <div className="border-b border-[#e8e8ed] bg-[#f5f5f7]">
          <div className="mx-auto w-full max-w-[1840px] px-5 py-2.5 sm:px-8 lg:px-12 xl:px-14 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
            <span className="font-medium text-[#1d1d1f]">
              Modo Administrador · Edita textos, logo, usuarios y enlace con Google Sheets.
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onOpenAdminStudio('textos')}
                className="inline-flex items-center gap-1.5 font-medium text-[#0071e3] hover:underline"
              >
                <Type className="h-3.5 w-3.5" /> Editar textos
              </button>
              <button
                type="button"
                onClick={() => onOpenAdminStudio('fotos')}
                className="inline-flex items-center gap-1.5 font-medium text-[#0071e3] hover:underline"
              >
                <ImageIcon className="h-3.5 w-3.5" /> Logo y fotos
              </button>
              <button
                type="button"
                onClick={() => onOpenAdminStudio('usuarios')}
                className="inline-flex items-center gap-1.5 font-medium text-[#0071e3] hover:underline"
              >
                <Users className="h-3.5 w-3.5" /> Usuarios
              </button>
              <button
                type="button"
                onClick={async () => {
                  const url = buildPublicViewUrl(window.location.href);
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopiedPublicLink(true);
                    setTimeout(() => setCopiedPublicLink(false), 2400);
                  } catch {
                    onOpenAdminStudio('usuarios');
                  }
                }}
                title="Copiar liga directa de vista pública (sin pantalla de login)"
                className="inline-flex items-center gap-1.5 font-medium text-[#0071e3] hover:underline"
              >
                {copiedPublicLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#15803d]" />
                    <span className="text-[#15803d]">Liga pública copiada</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" /> Liga pública
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenAdminStudio('sheets')}
                className="inline-flex items-center gap-1.5 font-medium text-[#15803d] hover:underline"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Google Sheets
              </button>
              <button
                type="button"
                onClick={() => onSyncSheets()}
                disabled={isSyncingSheets || !sheetsConfig.spreadsheetId}
                className="inline-flex items-center gap-1.5 font-medium text-[#1d1d1f] hover:text-[#0071e3] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                {isSyncingSheets ? 'Sincronizando…' : 'Traer de Sheets'}
              </button>
              {pendingSheetsCount > 0 && sheetsConfig.spreadsheetId && (
                <button
                  type="button"
                  onClick={onPushPendingToSheets}
                  disabled={isSyncingSheets}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#166534] disabled:opacity-50"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  Enviar {pendingSheetsCount} a Sheets
                </button>
              )}
              <button
                type="button"
                onClick={onOpenEmailAnalyzer}
                className="inline-flex items-center gap-1.5 font-medium text-[#1d1d1f] hover:text-[#0071e3]"
              >
                <Mail className="h-3.5 w-3.5" /> Analizar correo
              </button>
            </div>
          </div>
        </div>
      )}

      {permissions.role === 'user' && (
        <div className="border-b border-[#e8e8ed] bg-[#f5f5f7]">
          <div className="mx-auto w-full max-w-[1840px] px-5 py-2.5 sm:px-8 lg:px-12 xl:px-14 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
            <span className="text-[#1d1d1f]">
              Operador activo: <strong>{activeOperatorName || 'Operaciones ISS'}</strong> · Sincronización en tiempo real activa
              {lastLiveRefreshAt ? (
                <span className="ml-1.5 text-[#6e6e73]">(Actualizado {lastLiveRefreshAt})</span>
              ) : null}
            </span>
            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={isRefreshingLive}
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#d2d2d7] px-3.5 py-1 font-medium text-[#1d1d1f] hover:bg-[#fbfbfd] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingLive ? 'animate-spin' : ''}`} />
                {isRefreshingLive ? 'Actualizando…' : 'Actualizar'}
              </button>
              {permissions.canCreateVessel && (
                <button
                  type="button"
                  onClick={onOpenNewVessel}
                  className="inline-flex items-center gap-1.5 font-medium text-[#1d1d1f] hover:text-[#0071e3]"
                >
                  <Plus className="h-3.5 w-3.5" /> Agregar barco
                </button>
              )}
              <button
                type="button"
                onClick={onOpenEmailAnalyzer}
                className="inline-flex items-center gap-1.5 font-medium text-[#0071e3] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" /> Pegar y analizar correo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Direct Google Sheets Quick Connect Card — STRICTLY ADMIN ONLY */}
      {isAdminAccount &&
        permissions.canEditSiteContent &&
        (!sheetsConfig.spreadsheetId || sheetsConfig.lastSyncStatus === 'error') && (
          <div className="mx-auto w-full max-w-[1840px] px-5 pt-5 sm:px-8 lg:px-12 xl:px-14">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const id = extractSpreadsheetId(quickSheetUrl);
                if (!id) {
                  setQuickUrlError(
                    'Pega el enlace normal de tu hoja de cálculo (https://docs.google.com/spreadsheets/d/.../edit).'
                  );
                  return;
                }
                setQuickUrlError('');
                onSyncSheets(quickSheetUrl.trim());
              }}
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                sheetsConfig.lastSyncStatus === 'error'
                  ? 'border-[#fecaca] bg-[#fef2f2]'
                  : 'border-[#bbf7d0] bg-[#f0fdf4]'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <FileSpreadsheet
                  className={`h-5 w-5 shrink-0 mt-0.5 ${
                    sheetsConfig.lastSyncStatus === 'error' ? 'text-[#dc2626]' : 'text-[#15803d]'
                  }`}
                />
                <div className="min-w-0">
                  <p className="font-display text-[14.5px] font-semibold text-[#1d1d1f]">
                    {sheetsConfig.lastSyncStatus === 'error'
                      ? 'No se pudo cargar la hoja de Google Sheets'
                      : 'Conecta tu hoja de Google Sheets (solo Administrador)'}
                  </p>
                  <p className="mt-0.5 text-[13px] text-[#424245]">
                    {sheetsConfig.lastSyncStatus === 'error'
                      ? sheetsConfig.lastSyncMessage
                      : 'Al conectar aquí, todos tus operadores verán los datos al instante en tiempo real sin necesidad de conectar Google.'}
                  </p>
                  {quickUrlError && (
                    <p className="mt-1 text-[12px] font-medium text-[#dc2626]">{quickUrlError}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:w-[520px] shrink-0">
                <input
                  type="text"
                  value={quickSheetUrl}
                  onChange={(e) => {
                    setQuickSheetUrl(e.target.value);
                    setQuickUrlError('');
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                  className="flex-1 rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2 font-mono text-[12.5px] text-[#1d1d1f]"
                />
                <button
                  type="submit"
                  disabled={isSyncingSheets}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#15803d] px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap hover:bg-[#166534] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                  {isSyncingSheets ? 'Cargando…' : 'Conectar y publicar'}
                </button>
              </div>
            </form>
          </div>
        )}

      {/* Apple-style Full-Screen Editorial Hero with Official ISS Brand Mark */}
      <section className="relative mx-auto w-full max-w-[1840px] px-5 pt-6 pb-10 sm:px-8 lg:px-12 xl:px-14 lg:pt-8">
        <div className="relative overflow-hidden rounded-[28px] bg-[#0f1724] min-h-[420px] lg:min-h-[470px] flex items-end">
          <img
            src={siteContent.heroImage}
            alt="Portada operativa marítima"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(95deg, rgba(11,18,30,0.88) 0%, rgba(11,18,30,0.58) 52%, rgba(11,18,30,0.28) 100%)',
            }}
          />

          {/* Official Inchcape Shipping Services Logo — Top Right of Hero */}
          {siteContent.logoImage && (
            <div className="absolute right-6 top-6 sm:right-10 sm:top-9 z-10 pointer-events-none select-none">
              <img
                src={siteContent.logoImage}
                alt={siteContent.companyName}
                referrerPolicy="no-referrer"
                className="h-11 sm:h-14 lg:h-16 w-auto object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)]"
              />
            </div>
          )}

          <div className="relative z-10 w-full max-w-3xl px-7 py-10 pt-24 sm:px-12 sm:py-14">
            <p className="text-[13px] font-medium tracking-[0.02em] text-white/80">
              {siteContent.heroEyebrow} · {todayFormatted}
            </p>
            <h1 className="mt-3 font-display text-[clamp(2.25rem,4.2vw,3.6rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-white text-balance">
              {siteContent.heroTitle}
            </h1>
            <p className="mt-4 max-w-2xl text-[16px] leading-[1.55] text-white/80">
              {siteContent.heroSubtitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('operaciones', 'Charter Agent')}
                className="inline-flex items-center gap-2 rounded-full bg-[#0071e3] px-6 py-3 text-[14px] font-medium text-white whitespace-nowrap transition-colors hover:bg-[#0077ed]"
              >
                {siteContent.heroPrimaryCta}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('requerimientos')}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/14 px-6 py-3 text-[14px] font-medium text-white backdrop-blur-md whitespace-nowrap transition-colors hover:bg-white/22"
              >
                {siteContent.heroSecondaryCta}
              </button>
            </div>
          </div>
        </div>

        {/* 4-Column Executive Metrics Strip (Centered Presentation) */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-[#e8e8ed] border-y border-[#e8e8ed] py-7">
          <div className="flex flex-col items-center justify-center px-4 py-3 text-center lg:py-0 lg:px-6">
            <p className="text-[12px] font-medium text-[#6e6e73]">Buques activos</p>
            <p className="mt-1.5 font-display text-[36px] font-semibold leading-none tracking-[-0.03em] text-[#1d1d1f] tabular-nums">
              {activeVessels.length}
            </p>
            <p className="mt-2 text-[13px] text-[#6e6e73] tabular-nums">
              {charterCount} Charter · {husbandryCount} Husbandry
            </p>
          </div>
          <div className="flex flex-col items-center justify-center px-4 py-3 text-center lg:py-0 lg:px-6">
            <p className="text-[12px] font-medium text-[#6e6e73]">Requerimientos abiertos</p>
            <p className="mt-1.5 font-display text-[36px] font-semibold leading-none tracking-[-0.03em] text-[#1d1d1f] tabular-nums">
              {openReqs.length}
            </p>
            <p className="mt-2 text-[13px] text-[#6e6e73]">En seguimiento operativo</p>
          </div>
          <div className="flex flex-col items-center justify-center px-4 py-3 text-center lg:py-0 lg:px-6">
            <p className="text-[12px] font-medium text-[#6e6e73]">Requerimientos cerrados</p>
            <p className="mt-1.5 font-display text-[36px] font-semibold leading-none tracking-[-0.03em] text-[#1d1d1f] tabular-nums">
              {closedReqs.length}
            </p>
            <p className="mt-2 text-[13px] text-[#6e6e73]">Con tiempo de respuesta medido</p>
          </div>
          {isAdminAccount ? (
            <div className="flex flex-col items-center justify-center px-4 py-3 text-center lg:py-0 lg:px-6">
              <p className="text-[12px] font-medium text-[#6e6e73]">Expedientes financieros</p>
              <p className="mt-1.5 font-display text-[36px] font-semibold leading-none tracking-[-0.03em] text-[#1d1d1f] tabular-nums">
                {financeServices.length}
              </p>
              <p className="mt-2 text-[13px] text-[#6e6e73] tabular-nums">
                {financeServices.filter((s) => s.estado !== 'CERRADO').length} en curso · {financeServices.filter((s) => s.estado === 'CERRADO').length} cerrados
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-4 py-3 text-center lg:py-0 lg:px-6">
              <p className="text-[12px] font-medium text-[#6e6e73]">Puertos activos</p>
              <p className="mt-1.5 font-display text-[36px] font-semibold leading-none tracking-[-0.03em] text-[#1d1d1f] tabular-nums">
                {activePortsCount}
              </p>
              <p className="mt-2 text-[13px] text-[#6e6e73]">Con escalas en seguimiento</p>
            </div>
          )}
        </div>
      </section>

      {/* Redesigned Section 1: Escalas en seguimiento — Apple-style Visual Vessel Board */}
      <section className="border-t border-[#e8e8ed] bg-[#f5f5f7] py-14">
        <div className="mx-auto w-full max-w-[1840px] px-5 sm:px-8 lg:px-12 xl:px-14">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[12.5px] font-medium text-[#6e6e73]">Control Marítimo en Curso</p>
              <h2 className="mt-1 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[#1d1d1f]">
                Escalas en seguimiento
              </h2>
              <p className="mt-1.5 text-[14.5px] text-[#6e6e73]">
                Avance operativo por buque, programación ETA / ETB / ETD y alertas dentro de las próximas {operationalConfig.vesselAlertWindowHours} horas.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="inline-flex rounded-full bg-white p-1 border border-[#e8e8ed]">
                {(
                  [
                    { id: 'TODAS', label: 'Todas' },
                    { id: 'Charter Agent', label: 'Charter' },
                    { id: 'Husbandry Agent', label: 'Husbandry' },
                  ] as const
                ).map((div) => (
                  <button
                    key={div.id}
                    type="button"
                    onClick={() => setDivisionFilter(div.id)}
                    className={`rounded-full px-3 py-1 text-[12px] font-medium whitespace-nowrap transition-colors ${
                      divisionFilter === div.id
                        ? 'bg-[#1d1d1f] text-white'
                        : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                    }`}
                  >
                    {div.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-full bg-white p-1 border border-[#e8e8ed]">
                <button
                  type="button"
                  onClick={() => setVesselFilter('todas')}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium tabular-nums whitespace-nowrap transition-colors ${
                    vesselFilter === 'todas'
                      ? 'bg-[#0071e3] text-white'
                      : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                  }`}
                >
                  Activas ({divisionScopedVessels.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVesselFilter('alertas')}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium tabular-nums whitespace-nowrap transition-colors ${
                    vesselFilter === 'alertas'
                      ? 'bg-[#0071e3] text-white'
                      : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                  }`}
                >
                  Ventana {operationalConfig.vesselAlertWindowHours} h ({vesselsWithAlertCount})
                </button>
              </div>

              {permissions.canCreateVessel && (
                <button
                  type="button"
                  onClick={onOpenNewVessel}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-3.5 py-1.5 text-[12.5px] font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#0077ed]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar barco
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('operaciones')}
                className="inline-flex items-center gap-0.5 pl-1 text-[13px] font-medium text-[#0071e3] hover:underline whitespace-nowrap shrink-0"
              >
                Ver flota <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {displayedVessels.length > 0 ? (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
              {displayedVessels.map((v) => {
                const vAlerts = alertsByVessel.get(v.id) || [];
                const topAlert = vAlerts[0];
                const alertSummary = vAlerts
                  .map((a) => (a.nivel === 'tbc' ? `${a.campo} por confirmar` : a.mensaje))
                  .join(' · ');
                const { text: statusTextColor } = getVesselStatusColor(v.estatus);

                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectVessel(v)}
                    className="group flex flex-col justify-between rounded-[22px] border border-[#e8e8ed] bg-white p-6 text-left transition-all duration-150 hover:border-[#d2d2d7] hover:-translate-y-0.5"
                  >
                    <div>
                      {/* Top Metadata Row */}
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className={`font-semibold ${statusTextColor}`}>{v.estatus}</span>
                        <span className="font-mono-num text-[#86868b]">{v.job}</span>
                      </div>

                      {/* Vessel Title & Port */}
                      <h3 className="mt-2.5 font-display text-[19px] font-semibold tracking-[-0.02em] text-[#1d1d1f] group-hover:text-[#0071e3] transition-colors">
                        {v.buque}
                      </h3>
                      <p className="mt-1 text-[13.5px] text-[#6e6e73] truncate">
                        {v.puerto} · {v.terminal}
                      </p>
                      <p className="mt-1.5 text-[12.5px] text-[#1d1d1f]/80 truncate">
                        {v.division} · {v.operacion}
                      </p>

                      {/* 6-Step Visual Maritime Stage Track */}
                      <div className="mt-5">
                        <VesselStageTrack status={v.estatus} compact />
                      </div>
                    </div>

                    {/* Schedule & Alert Footer */}
                    <div className="mt-5 border-t border-[#e8e8ed] pt-4">
                      <div className="grid grid-cols-3 gap-2 text-[11.5px]">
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

                      {topAlert && (
                        <div
                          className={`mt-3.5 flex items-center justify-between gap-2 border-t border-[#f0f0f5] pt-3 text-[12px] font-medium tabular-nums ${
                            topAlert.nivel === 'vencido'
                              ? 'text-[#dc2626]'
                              : topAlert.nivel === 'proximo'
                                ? 'text-[#b45309]'
                                : 'text-[#6e6e73]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{alertSummary}</span>
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-[#e8e8ed] bg-white px-6 py-12 text-center">
              <p className="text-[14.5px] font-medium text-[#1d1d1f]">
                No hay escalas que coincidan con el filtro seleccionado.
              </p>
              <p className="mt-1 text-[13px] text-[#6e6e73]">
                Cambia la división o selecciona Activas para ver toda la operación portuaria.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Redesigned Section 2: Requerimientos activos — Visual Action Deck with Direct Share Button */}
      <section className="border-t border-[#e8e8ed] bg-white py-14">
        <div className="mx-auto w-full max-w-[1840px] px-5 sm:px-8 lg:px-12 xl:px-14">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[12.5px] font-medium text-[#6e6e73]">Mesa de Operaciones</p>
              <h2 className="mt-1 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[#1d1d1f]">
                Requerimientos activos
              </h2>
              <p className="mt-1.5 text-[14.5px] text-[#6e6e73]">
                Solicitudes abiertas listas para seguimiento diario o envío estructurado por WhatsApp y Teams.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenShareRequirements}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap transition-colors hover:bg-black"
              >
                <Share2 className="h-3.5 w-3.5" />
                Compartir reporte
              </button>
              <button
                type="button"
                onClick={() => onNavigate('requerimientos')}
                className="inline-flex items-center gap-0.5 text-[13.5px] font-medium text-[#0071e3] hover:underline whitespace-nowrap shrink-0"
              >
                Abrir registro completo <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {openReqs.length > 0 ? (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
              {openReqs.map((req) => {
                const latestNote = getLatestObservation(req.observaciones);
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => onNavigate('requerimientos')}
                    className="group flex flex-col justify-between rounded-[22px] border border-[#e8e8ed] bg-[#fbfbfd] p-6 text-left transition-all duration-150 hover:border-[#d2d2d7] hover:bg-white hover:-translate-y-0.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-semibold text-[#0071e3]">{req.tipo}</span>
                        <span className="inline-flex items-center gap-1 font-mono-num text-[#6e6e73]">
                          <Clock className="h-3 w-3" />
                          {req.fecha}
                        </span>
                      </div>

                      <h3 className="mt-2.5 font-display text-[17px] font-semibold leading-snug tracking-[-0.015em] text-[#1d1d1f] group-hover:text-[#0071e3] transition-colors">
                        {req.asunto}
                      </h3>

                      <p className="mt-1.5 text-[13px] font-medium text-[#424245]">
                        {req.buque} <span className="text-[#86868b] font-normal">· {req.puerto}</span>
                      </p>

                      <p className="mt-2.5 text-[13px] leading-relaxed text-[#6e6e73] line-clamp-2">
                        {req.requerimiento}
                      </p>
                    </div>

                    <div className="mt-5 border-t border-[#e8e8ed] pt-3.5">
                      {latestNote ? (
                        <p className="text-[12px] text-[#6e6e73] truncate">
                          <span className="font-medium text-[#1d1d1f]">Última nota: </span>
                          {latestNote}
                        </p>
                      ) : (
                        <p className="text-[12px] text-[#86868b]">Sin observaciones registradas aún</p>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[12px]">
                        <span className="font-mono-num text-[#86868b]">{req.id}</span>
                        <span className="font-medium text-[#b45309]">En proceso</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7]/60 px-6 py-12 text-center">
              <p className="text-[14.5px] font-medium text-[#1d1d1f]">
                Todos los requerimientos registrados están cerrados.
              </p>
              <p className="mt-1 text-[13px] text-[#6e6e73]">
                Puedes consultar el historial completo o compartir el consolidado desde el registro.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Compact Dark Obsidian Revenue & Finance Executive Showcase — Admin Only */}
      {isAdminAccount && (
        <section className="border-t border-[#e8e8ed] bg-[#f5f5f7] py-14">
          <div className="mx-auto w-full max-w-[1840px] px-5 sm:px-8 lg:px-12 xl:px-14">
            <div className="rounded-[24px] bg-[#1d1d1f] p-8 sm:p-10 text-white">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-6">
                  <p className="text-[12.5px] font-medium text-white/60">{siteContent.financeTag}</p>
                  <h2 className="mt-1.5 font-display text-[28px] font-semibold tracking-[-0.02em] text-white">
                    {siteContent.financeTitle}
                  </h2>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed text-white/75">
                    {siteContent.financeDescription}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('finanzas')}
                      className="inline-flex items-center gap-2 rounded-full bg-[#0071e3] px-5 py-2.5 text-[13.5px] font-medium text-white whitespace-nowrap transition-colors hover:bg-[#0077ed]"
                    >
                      Abrir Finanzas <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('metricas')}
                      className="inline-flex items-center gap-1 rounded-full bg-white/10 px-5 py-2.5 text-[13.5px] font-medium text-white whitespace-nowrap transition-colors hover:bg-white/18"
                    >
                      Ver métricas mensuales
                    </button>
                  </div>
                </div>
                <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-white/8 border border-white/10 p-5">
                    <p className="text-[12px] text-white/60">Revenue Diciembre · USD</p>
                    <p className="mt-2 font-mono-num text-[24px] font-semibold text-white">
                      {formatMoney(monthlyRev.general.USD.revenue, 'USD')}
                    </p>
                    <p className="mt-1.5 text-[12.5px] text-white/60 tabular-nums">
                      {monthlyRev.general.USD.count} expedientes activos en mes
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/8 border border-white/10 p-5">
                    <p className="text-[12px] text-white/60">Revenue Diciembre · MXN</p>
                    <p className="mt-2 font-mono-num text-[24px] font-semibold text-white">
                      {formatMoney(monthlyRev.general.MXN.revenue, 'MXN')}
                    </p>
                    <p className="mt-1.5 text-[12.5px] text-white/60 tabular-nums">
                      {monthlyRev.general.MXN.count} expediente activo en mes
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
