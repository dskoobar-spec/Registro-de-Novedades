import { useMemo, useState } from 'react';
import { Anchor, Layers, MapPin, TrendingUp } from 'lucide-react';
import type { CurrencyCode, FinanceMovement, FinanceService, Requirement, Vessel } from '../types/iss.ts';
import {
  computeMonthlyRevenue,
  formatMoney,
  formatMonthShort,
  getRecentMonths,
} from '../utils/finance.ts';
import {
  computeRequestTypeRecurrence,
  computeRequirementPortActivity,
} from '../utils/metricsAnalytics.ts';

interface MetricsViewProps {
  vessels: Vessel[];
  requirements: Requirement[];
  financeServices: FinanceService[];
  financeMovements: FinanceMovement[];
  showFinanceMetrics?: boolean;
}

type ActivityPeriod = 'all' | 'month';

const DONUT_PALETTE = [
  '#0071e3',
  '#0e2a44',
  '#0d9488',
  '#d97706',
  '#6366f1',
  '#64748b',
  '#94a3b8',
];

function MiniRingGauge({ pct, dark = false }: { pct: number; dark?: boolean }) {
  const radius = 16;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const strokeDash = (clamped / 100) * circ;
  return (
    <div className="relative h-11 w-11 shrink-0">
      <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90">
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          stroke={dark ? 'rgba(255,255,255,0.18)' : '#e8e8ed'}
          strokeWidth="4"
        />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          stroke={dark ? '#38bdf8' : '#0071e3'}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${strokeDash} ${circ}`}
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-mono-num text-[10px] font-semibold tabular-nums ${
          dark ? 'text-white' : 'text-[#1d1d1f]'
        }`}
      >
        {clamped}%
      </span>
    </div>
  );
}

function getCurrentMonthYm(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function parseHoursFromDuration(raw: string | undefined, startStr?: string, endStr?: string): number | null {
  const text = String(raw || '').trim().toLowerCase();
  if (text) {
    const hMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hora|horas)/i);
    const mMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minuto|minutos)/i);
    if (hMatch || mMatch) {
      const h = hMatch ? Number(hMatch[1]) : 0;
      const m = mMatch ? Number(mMatch[1]) : 0;
      return h + m / 60;
    }
  }
  if (startStr && endStr) {
    const s = new Date(startStr.replace(' ', 'T')).getTime();
    const e = new Date(endStr.replace(' ', 'T')).getTime();
    if (!Number.isNaN(s) && !Number.isNaN(e) && e >= s) {
      return (e - s) / 3600000;
    }
  }
  return null;
}

function extractMonthYm(raw: string | undefined): string | null {
  const s = String(raw || '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const dmy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}`;
  return null;
}

export function MetricsView({
  vessels,
  requirements,
  financeServices,
  financeMovements,
  showFinanceMetrics = true,
}: MetricsViewProps) {
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentMonthYm());
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [activityPeriod, setActivityPeriod] = useState<ActivityPeriod>('all');
  const [hoveredType, setHoveredType] = useState<string | null>(null);

  const recentMonths = useMemo(() => getRecentMonths(selectedMonth, 6), [selectedMonth]);

  const seriesByMonth = useMemo(
    () => recentMonths.map((m) => computeMonthlyRevenue(financeServices, financeMovements, m)),
    [recentMonths, financeServices, financeMovements]
  );

  const currentSummary = seriesByMonth[seriesByMonth.length - 1];
  const prevSummary = seriesByMonth[seriesByMonth.length - 2];

  const filterMonth = activityPeriod === 'month' ? selectedMonth : null;

  // Exclusively ports mentioned in Requirements
  const portActivity = useMemo(
    () => computeRequirementPortActivity(requirements, filterMonth),
    [requirements, filterMonth]
  );

  const requestRecurrence = useMemo(
    () => computeRequestTypeRecurrence(requirements, filterMonth),
    [requirements, filterMonth]
  );

  const topPort = portActivity[0] || null;
  const secondaryPorts = portActivity.slice(1);
  const topRequestType = requestRecurrence[0] || null;
  const totalScopedRequests = requestRecurrence.reduce((sum, r) => sum + r.total, 0);

  // Build segmented donut arcs for recurring request types
  const donutRadius = 60;
  const donutCirc = 2 * Math.PI * donutRadius;
  const requestDonutSegments = useMemo(() => {
    const total = requestRecurrence.reduce((sum, r) => sum + r.total, 0) || 1;
    let offset = 0;
    return requestRecurrence.map((row, idx) => {
      const length = (row.total / total) * donutCirc;
      const seg = {
        ...row,
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
        length,
        offset,
      };
      offset += length;
      return seg;
    });
  }, [requestRecurrence, donutCirc]);

  const activeDonutFocus =
    requestDonutSegments.find((s) => s.tipo === hoveredType) || requestDonutSegments[0] || null;

  const calcDelta = (curr: number, prev: number): string => {
    if (prev <= 0 && curr > 0) return '+100%';
    if (prev <= 0 && curr <= 0) return '0%';
    const pct = Math.round(((curr - prev) / prev) * 100);
    return `${pct >= 0 ? '+' : ''}${pct}%`;
  };

  // Donut: Requirements status (live)
  const reqFinalizados = requirements.filter((r) => r.estatus === 'FINALIZADO').length;
  const reqEnProceso = requirements.filter((r) => r.estatus === 'EN PROCESO').length;
  const reqTotal = requirements.length;
  const donePct = reqTotal > 0 ? Math.round((reqFinalizados / reqTotal) * 100) : 0;
  const circumference = 2 * Math.PI * 52;
  const doneStroke = reqTotal > 0 ? (reqFinalizados / reqTotal) * circumference : 0;

  // Live Response time monthly series (hours) over recentMonths
  const responseSeries = useMemo(
    () =>
      recentMonths.map((ym) => {
        const closedInMonth = requirements.filter(
          (r) =>
            r.estatus === 'FINALIZADO' &&
            (extractMonthYm(r.fechaFin) === ym || extractMonthYm(r.fecha) === ym)
        );
        const durations = closedInMonth
          .map((r) => parseHoursFromDuration(r.tiempoRespuesta, r.fecha, r.fechaFin))
          .filter((h): h is number => h !== null && Number.isFinite(h));
        const avg =
          durations.length > 0
            ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
            : 0;
        return {
          ym,
          month: formatMonthShort(ym).split(' ')[0],
          hours: avg,
          count: durations.length,
        };
      }),
    [recentMonths, requirements]
  );

  const hasResponseData = responseSeries.some((p) => p.count > 0);
  const maxResponseHours = Math.max(6, Math.ceil(Math.max(...responseSeries.map((p) => p.hours), 0) / 2) * 2);

  // Live Vessel arrival volume over recentMonths (Charter vs Husbandry)
  const vesselVolume = useMemo(
    () =>
      recentMonths.map((ym) => {
        const inMonth = vessels.filter(
          (v) =>
            extractMonthYm(v.eta) === ym ||
            extractMonthYm(v.etb) === ym ||
            extractMonthYm(v.etd) === ym
        );
        return {
          ym,
          month: formatMonthShort(ym).split(' ')[0],
          charter: inMonth.filter((v) => v.division === 'Charter Agent').length,
          husbandry: inMonth.filter((v) => v.division === 'Husbandry Agent').length,
        };
      }),
    [recentMonths, vessels]
  );

  const hasVesselVolumeData = vesselVolume.some((d) => d.charter > 0 || d.husbandry > 0);
  const maxVol = Math.max(...vesselVolume.flatMap((d) => [d.charter, d.husbandry]), 4);

  const revenueCards = [
    {
      key: 'charter',
      title: 'Charter Agent',
      current: currentSummary.charter[currency].revenue,
      count: currentSummary.charter[currency].count,
      prev: prevSummary?.charter[currency].revenue || 0,
      bars: seriesByMonth.map((s) => ({
        label: formatMonthShort(s.month),
        val: s.charter[currency].revenue,
      })),
    },
    {
      key: 'husbandry',
      title: 'Husbandry Agent',
      current: currentSummary.husbandry[currency].revenue,
      count: currentSummary.husbandry[currency].count,
      prev: prevSummary?.husbandry[currency].revenue || 0,
      bars: seriesByMonth.map((s) => ({
        label: formatMonthShort(s.month),
        val: s.husbandry[currency].revenue,
      })),
    },
    {
      key: 'general',
      title: 'General Revenue',
      current: currentSummary.general[currency].revenue,
      count: currentSummary.general[currency].count,
      prev: prevSummary?.general[currency].revenue || 0,
      bars: seriesByMonth.map((s) => ({
        label: formatMonthShort(s.month),
        val: s.general[currency].revenue,
      })),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1840px] px-5 py-10 sm:px-8 lg:px-12 xl:px-14 space-y-10">
      {/* Header & Controls */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[12.5px] font-medium text-[#6e6e73]">
            {showFinanceMetrics ? 'Desempeño Comercial y Operativo' : 'Desempeño Operativo'}
          </p>
          <h1 className="mt-1 font-display text-[32px] font-semibold tracking-[-0.025em] text-[#1d1d1f]">
            Métricas
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[#6e6e73]">
            {showFinanceMetrics
              ? 'Revenue mensual por división sin mezclar divisas, actividad por puerto y recurrencia de solicitudes.'
              : 'Actividad operativa por puerto, recurrencia de solicitudes y seguimiento de escalas marítimas.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
            aria-label="Seleccionar mes"
            className="rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2 font-mono-num text-[13.5px] text-[#1d1d1f]"
          />
          {showFinanceMetrics && (
            <div className="inline-flex rounded-full bg-[#f5f5f7] p-1 border border-[#e8e8ed]">
              {(['USD', 'MXN'] as CurrencyCode[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
                    currency === cur
                      ? 'bg-white text-[#1d1d1f] shadow-xs'
                      : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Revenue Monthly Cards with 6-Month Sparklines (Admin Only) */}
      {showFinanceMetrics && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {revenueCards.map((card) => {
              const maxBar = Math.max(...card.bars.map((b) => b.val), 1);
              const delta = calcDelta(card.current, card.prev);
              const isPositive = !delta.startsWith('-');
              return (
                <div
                  key={card.key}
                  className="rounded-2xl border border-[#e8e8ed] bg-white p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-medium text-[#6e6e73]">{card.title}</p>
                      <span
                        className={`font-mono-num text-[12px] font-medium ${
                          isPositive ? 'text-[#15803d]' : 'text-[#dc2626]'
                        }`}
                      >
                        {delta} vs mes ant.
                      </span>
                    </div>
                    <p className="mt-2 font-mono-num text-[28px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
                      {formatMoney(card.current, currency)}
                    </p>
                    <p className="mt-1 text-[12.5px] text-[#6e6e73] tabular-nums">
                      {card.count} {card.count === 1 ? 'expediente' : 'expedientes'} en {formatMonthShort(selectedMonth)}
                    </p>
                  </div>

                  {/* 6-Month Sparkline Bars */}
                  <div className="mt-6 flex items-end justify-between gap-2 h-24 pt-2 border-t border-[#f0f0f5]">
                    {card.bars.map((b, idx) => {
                      const pct = Math.max(8, Math.round((b.val / maxBar) * 100));
                      const isCurrent = idx === card.bars.length - 1;
                      return (
                        <div key={b.label} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                          <div
                            title={`${b.label}: ${formatMoney(b.val, currency)}`}
                            className={`w-full max-w-[26px] rounded-t-md transition-all ${
                              isCurrent ? 'bg-[#0071e3]' : 'bg-[#d2d2d7]/75'
                            }`}
                            style={{ height: `${pct}%` }}
                          />
                          <span className="font-mono-num text-[10.5px] text-[#86868b]">
                            {b.label.split(' ')[0]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>

          {currentSummary.sinClasificar > 0 && (
            <p className="text-[13px] text-[#b45309]">
              Nota: existen {currentSummary.sinClasificar} expedientes sin división asignada en el periodo seleccionado.
            </p>
          )}
        </>
      )}

      {/* Requirements-Driven Port Activity & Recurring Request Types (Non-Linear Bento + Donut) */}
      <section className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-t border-[#e8e8ed] pt-8">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-wider text-[#6e6e73]">
              Registro de Requerimientos
            </p>
            <h2 className="mt-1 font-display text-[24px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              Actividad por puerto y solicitudes más recurrentes
            </h2>
            <p className="mt-1 text-[13.5px] text-[#6e6e73]">
              Calculado únicamente con base en los puertos y categorías registrados en Requerimientos.
            </p>
          </div>

          <div className="inline-flex self-start sm:self-auto rounded-full bg-[#f5f5f7] p-1 border border-[#e8e8ed]">
            <button
              type="button"
              onClick={() => setActivityPeriod('all')}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
                activityPeriod === 'all'
                  ? 'bg-white text-[#1d1d1f] shadow-xs'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f]'
              }`}
            >
              Histórico completo
            </button>
            <button
              type="button"
              onClick={() => setActivityPeriod('month')}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
                activityPeriod === 'month'
                  ? 'bg-white text-[#1d1d1f] shadow-xs'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f]'
              }`}
            >
              {formatMonthShort(selectedMonth)}
            </button>
          </div>
        </div>

        {/* Highlight Summary Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#e8e8ed] rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd]">
          <div className="p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#6e6e73]">
              <MapPin className="h-3.5 w-3.5 text-[#0071e3]" />
              Puerto con mayor demanda
            </div>
            <p className="mt-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              {topPort ? topPort.puerto : 'Sin registros'}
            </p>
            <p className="mt-1 text-[12.5px] text-[#6e6e73] tabular-nums">
              {topPort
                ? `${topPort.solicitudes} ${topPort.solicitudes === 1 ? 'solicitud' : 'solicitudes'} (${topPort.pct}%) · Principal: ${topPort.topTipo}`
                : 'Sin requerimientos en este periodo'}
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#6e6e73]">
              <TrendingUp className="h-3.5 w-3.5 text-[#0071e3]" />
              Tipo de solicitud más recurrente
            </div>
            <p className="mt-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              {topRequestType ? topRequestType.tipo : 'Sin registros'}
            </p>
            <p className="mt-1 text-[12.5px] text-[#6e6e73] tabular-nums">
              {topRequestType
                ? `${topRequestType.total} ${topRequestType.total === 1 ? 'solicitud' : 'solicitudes'} (${topRequestType.pct}% del total) · Puerto top: ${topRequestType.puertoPrincipal}`
                : 'Sin solicitudes en este periodo'}
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#6e6e73]">
              <Anchor className="h-3.5 w-3.5 text-[#0071e3]" />
              Puertos registrados en solicitudes
            </div>
            <p className="mt-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#1d1d1f] tabular-nums">
              {portActivity.length} {portActivity.length === 1 ? 'puerto' : 'puertos'}
            </p>
            <p className="mt-1 text-[12.5px] text-[#6e6e73] tabular-nums">
              {totalScopedRequests} {totalScopedRequests === 1 ? 'requerimiento' : 'requerimientos'} en {requestRecurrence.length}{' '}
              {requestRecurrence.length === 1 ? 'categoría' : 'categorías'}
            </p>
          </div>
        </div>

        {/* Two Non-Linear Executive Panels */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Panel A: Bento Mosaic of Ports from Requirements Only */}
          <div className="rounded-2xl border border-[#e8e8ed] bg-white p-6 flex flex-col">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#f0f0f5]">
              <div>
                <h3 className="font-display text-[17px] font-semibold text-[#1d1d1f]">
                  Puertos con mayor actividad
                </h3>
                <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
                  Exclusivo de puertos mencionados en Requerimientos
                </p>
              </div>
              <MapPin className="h-4 w-4 text-[#86868b] shrink-0 mt-1" />
            </div>

            {portActivity.length === 0 ? (
              <div className="py-14 text-center text-[13.5px] text-[#86868b]">
                No hay puertos registrados en Requerimientos para el periodo seleccionado.
              </div>
            ) : (
              <div className="mt-5 space-y-3.5">
                {/* Featured #1 Leader Port Bento Card */}
                {topPort && (
                  <div className="rounded-2xl bg-[#0e2a44] p-5 text-white flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-sky-300">
                        #1 Mayor volumen en requerimientos
                      </p>
                      <h4 className="mt-1 font-display text-[22px] font-semibold tracking-[-0.02em] truncate">
                        {topPort.puerto}
                      </h4>
                      <p className="mt-1.5 text-[12.5px] text-white/80">
                        Demanda principal: <strong className="font-semibold text-white">{topPort.topTipo}</strong>
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-white/75 tabular-nums">
                        <span>
                          Total: <strong className="font-semibold text-white">{topPort.solicitudes}</strong>
                        </span>
                        <span>
                          En proceso: <strong className="font-semibold text-amber-300">{topPort.enProceso}</strong>
                        </span>
                        <span>
                          Cerradas: <strong className="font-semibold text-emerald-300">{topPort.finalizados}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-1 shrink-0">
                      <MiniRingGauge pct={topPort.pct} dark />
                      <span className="text-[10.5px] text-white/65">del total</span>
                    </div>
                  </div>
                )}

                {/* Remaining Ports as Compact 2-Column Radial Cards */}
                {secondaryPorts.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {secondaryPorts.map((row, idx) => (
                      <div
                        key={row.puerto}
                        className="rounded-xl border border-[#e8e8ed] bg-[#fbfbfd] p-4 flex items-center justify-between gap-3 hover:border-[#d2d2d7] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-mono-num text-[11px] font-semibold text-[#86868b]">
                              #{idx + 2}
                            </span>
                            <p className="text-[14px] font-semibold text-[#1d1d1f] truncate">
                              {row.puerto}
                            </p>
                          </div>
                          <p className="mt-0.5 text-[11.5px] text-[#6e6e73] truncate">
                            {row.topTipo}
                          </p>
                          <div className="mt-2 flex items-center gap-3 text-[11.5px] text-[#6e6e73] tabular-nums">
                            <span>
                              <strong className="font-semibold text-[#1d1d1f]">{row.solicitudes}</strong> req.
                            </span>
                            <span className="text-[#b45309]">{row.enProceso} proc.</span>
                            <span className="text-[#15803d]">{row.finalizados} cerr.</span>
                          </div>
                        </div>

                        <MiniRingGauge pct={row.pct} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Panel B: Multi-Segment Interactive Donut + Category Tiles Grid */}
          <div className="rounded-2xl border border-[#e8e8ed] bg-white p-6 flex flex-col">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#f0f0f5]">
              <div>
                <h3 className="font-display text-[17px] font-semibold text-[#1d1d1f]">
                  Tipos de solicitud más recurrentes
                </h3>
                <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
                  Distribución proporcional por categoría y puerto principal
                </p>
              </div>
              <Layers className="h-4 w-4 text-[#86868b] shrink-0 mt-1" />
            </div>

            {requestDonutSegments.length === 0 ? (
              <div className="py-14 text-center text-[13.5px] text-[#86868b]">
                No hay solicitudes registradas para el periodo seleccionado.
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-5">
                {/* Interactive Multi-Segment Donut + Active Readout */}
                <div className="flex flex-col sm:flex-row items-center gap-6 rounded-2xl bg-[#fbfbfd] border border-[#f0f0f5] p-5">
                  <div className="relative h-40 w-40 shrink-0">
                    <svg viewBox="0 0 156 156" className="h-full w-full -rotate-90">
                      <circle
                        cx="78"
                        cy="78"
                        r={donutRadius}
                        fill="none"
                        stroke="#ececf1"
                        strokeWidth="18"
                      />
                      {requestDonutSegments.map((seg) => {
                        const isFocused = activeDonutFocus?.tipo === seg.tipo;
                        return (
                          <circle
                            key={seg.tipo}
                            cx="78"
                            cy="78"
                            r={donutRadius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={isFocused ? '21' : '17'}
                            strokeDasharray={`${Math.max(2, seg.length - 1.5)} ${donutCirc}`}
                            strokeDashoffset={-seg.offset}
                            className="transition-all duration-200 cursor-pointer"
                            onMouseEnter={() => setHoveredType(seg.tipo)}
                            onClick={() => setHoveredType(seg.tipo)}
                          />
                        );
                      })}
                    </svg>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                      <span className="font-display text-[24px] font-semibold text-[#1d1d1f] tabular-nums leading-none">
                        {activeDonutFocus?.pct ?? 0}%
                      </span>
                      <span className="mt-1 text-[10.5px] font-medium text-[#6e6e73] leading-tight line-clamp-2">
                        {activeDonutFocus?.tipo}
                      </span>
                    </div>
                  </div>

                  {activeDonutFocus && (
                    <div className="flex-1 text-center sm:text-left">
                      <div className="inline-flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-[#6e6e73]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: activeDonutFocus.color }}
                        />
                        Categoría seleccionada
                      </div>
                      <h4 className="mt-1 font-display text-[19px] font-semibold text-[#1d1d1f]">
                        {activeDonutFocus.tipo}
                      </h4>
                      <p className="mt-1 text-[13px] text-[#6e6e73] tabular-nums">
                        <strong className="font-semibold text-[#1d1d1f]">
                          {activeDonutFocus.total}
                        </strong>{' '}
                        {activeDonutFocus.total === 1 ? 'solicitud registrada' : 'solicitudes registradas'} · Puerto principal:{' '}
                        <strong className="font-medium text-[#1d1d1f]">
                          {activeDonutFocus.puertoPrincipal}
                        </strong>
                      </p>
                      <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-4 text-[12px] tabular-nums">
                        <span className="text-[#b45309] font-medium">
                          {activeDonutFocus.enProceso} en proceso
                        </span>
                        <span className="text-[#15803d] font-medium">
                          {activeDonutFocus.finalizados} finalizadas
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Compact 2-Column Category Tile Matrix */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {requestDonutSegments.map((seg) => {
                    const isFocused = activeDonutFocus?.tipo === seg.tipo;
                    return (
                      <button
                        key={seg.tipo}
                        type="button"
                        onMouseEnter={() => setHoveredType(seg.tipo)}
                        onClick={() => setHoveredType(seg.tipo)}
                        className={`text-left rounded-xl border p-3.5 transition-all flex items-center justify-between gap-3 ${
                          isFocused
                            ? 'border-[#0071e3]/50 bg-[#f0f7ff]/60'
                            : 'border-[#e8e8ed] bg-white hover:border-[#d2d2d7]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className="mt-1.5 h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: seg.color }}
                          />
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[#1d1d1f] truncate">
                              {seg.tipo}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[#6e6e73] truncate">
                              {seg.puertoPrincipal} · {seg.enProceso} proc. / {seg.finalizados} cerr.
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <p className="font-mono-num text-[14px] font-semibold text-[#1d1d1f]">
                            {seg.total}
                          </p>
                          <p className="font-mono-num text-[11px] text-[#6e6e73]">{seg.pct}%</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3 Operational Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart 1: Estatus de Solicitudes (Donut) */}
        <div className="rounded-2xl border border-[#e8e8ed] bg-white p-6">
          <h2 className="font-display text-[16px] font-semibold text-[#1d1d1f]">
            Estatus de solicitudes
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
            Distribución actual del Registro General
          </p>

          <div className="mt-6 flex items-center justify-center">
            <div className="relative h-36 w-36">
              <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
                <circle
                  cx="64"
                  cy="64"
                  r="52"
                  fill="none"
                  stroke="#e8e8ed"
                  strokeWidth="12"
                />
                <circle
                  cx="64"
                  cy="64"
                  r="52"
                  fill="none"
                  stroke="#0071e3"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${doneStroke} ${circumference}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-[26px] font-semibold text-[#1d1d1f] tabular-nums">
                  {donePct}%
                </span>
                <span className="text-[11px] text-[#6e6e73]">cerradas</span>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-2 border-t border-[#e8e8ed] pt-4 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-[#6e6e73]">Finalizadas</span>
              <span className="font-mono-num font-semibold text-[#1d1d1f]">{reqFinalizados}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6e6e73]">En proceso</span>
              <span className="font-mono-num font-semibold text-[#1d1d1f]">{reqEnProceso}</span>
            </div>
          </div>
        </div>

        {/* Chart 2: Tiempo Promedio de Respuesta (Line SVG — Live) */}
        <div className="rounded-2xl border border-[#e8e8ed] bg-white p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#1d1d1f]">
              Tiempo promedio de respuesta
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
              Horas promedio de cierre por mes (últimos 6 meses)
            </p>
          </div>

          {hasResponseData ? (
            <>
              <div className="mt-6">
                <svg viewBox="0 0 300 150" className="w-full h-40 overflow-visible">
                  {[0, Math.round(maxResponseHours / 3), Math.round((maxResponseHours * 2) / 3), maxResponseHours].map((h) => {
                    const y = 125 - (h / maxResponseHours) * 105;
                    return (
                      <g key={h}>
                        <line x1="26" y1={y} x2="290" y2={y} stroke="#f0f0f5" strokeWidth="1" />
                        <text x="18" y={y + 3} textAnchor="end" className="fill-[#86868b] text-[9px] font-mono">
                          {h}h
                        </text>
                      </g>
                    );
                  })}
                  <polyline
                    fill="none"
                    stroke="#0071e3"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={responseSeries
                      .map((p, idx) => {
                        const x = 40 + idx * 48;
                        const y = 125 - (p.hours / maxResponseHours) * 105;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                  {responseSeries.map((p, idx) => {
                    const x = 40 + idx * 48;
                    const y = 125 - (p.hours / maxResponseHours) * 105;
                    return (
                      <g key={p.ym}>
                        <circle cx={x} cy={y} r="4" fill="#ffffff" stroke="#0071e3" strokeWidth="2.5" />
                        {p.count > 0 && (
                          <text x={x} y={y - 10} textAnchor="middle" className="fill-[#1d1d1f] text-[9.5px] font-mono">
                            {p.hours}h
                          </text>
                        )}
                        <text x={x} y="144" textAnchor="middle" className="fill-[#86868b] text-[10px]">
                          {p.month}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <p className="mt-2 text-[12.5px] text-[#6e6e73]">
                Calculado automáticamente sobre solicitudes finalizadas en el Registro General.
              </p>
            </>
          ) : (
            <div className="my-10 text-center text-[13px] text-[#86868b]">
              Sin solicitudes finalizadas en los últimos 6 meses.
            </div>
          )}
        </div>

        {/* Chart 3: Volumen de Buques Arribados (Grouped Bars — Live) */}
        <div className="rounded-2xl border border-[#e8e8ed] bg-white p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#1d1d1f]">
              Volumen de buques arribados
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
              Comparativa Charter Agent vs Husbandry (últimos 6 meses)
            </p>
          </div>

          {hasVesselVolumeData ? (
            <div className="mt-6 flex items-end justify-between gap-2 h-40 pt-4">
              {vesselVolume.map((row) => (
                <div key={row.ym} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                  <div className="flex items-end gap-1 h-full w-full justify-center">
                    <div
                      title={`Charter ${row.month}: ${row.charter}`}
                      className="w-3 rounded-t bg-[#1d1d1f]"
                      style={{ height: row.charter > 0 ? `${Math.max(8, Math.round((row.charter / maxVol) * 100))}%` : '2px' }}
                    />
                    <div
                      title={`Husbandry ${row.month}: ${row.husbandry}`}
                      className="w-3 rounded-t bg-[#0071e3]"
                      style={{ height: row.husbandry > 0 ? `${Math.max(8, Math.round((row.husbandry / maxVol) * 100))}%` : '2px' }}
                    />
                  </div>
                  <span className="text-[11px] text-[#86868b]">{row.month}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="my-10 text-center text-[13px] text-[#86868b]">
              Sin arribos registrados en los últimos 6 meses.
            </div>
          )}

          <div className="mt-4 flex items-center gap-5 border-t border-[#e8e8ed] pt-3 text-[12px] text-[#6e6e73]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#1d1d1f]" /> Charter Agent
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0071e3]" /> Husbandry Agent
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
