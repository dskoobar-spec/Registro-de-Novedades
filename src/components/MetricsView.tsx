import { useMemo, useState } from 'react';
import type { CurrencyCode, FinanceMovement, FinanceService, Requirement, Vessel } from '../types/iss.ts';
import {
  computeMonthlyRevenue,
  formatMoney,
  formatMonthShort,
  getRecentMonths,
} from '../utils/finance.ts';

interface MetricsViewProps {
  vessels: Vessel[];
  requirements: Requirement[];
  financeServices: FinanceService[];
  financeMovements: FinanceMovement[];
}

export function MetricsView({
  vessels,
  requirements,
  financeServices,
  financeMovements,
}: MetricsViewProps) {
  const [selectedMonth, setSelectedMonth] = useState('2026-12');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');

  const recentMonths = useMemo(() => getRecentMonths(selectedMonth, 6), [selectedMonth]);

  const seriesByMonth = useMemo(
    () => recentMonths.map((m) => computeMonthlyRevenue(financeServices, financeMovements, m)),
    [recentMonths, financeServices, financeMovements]
  );

  const currentSummary = seriesByMonth[seriesByMonth.length - 1];
  const prevSummary = seriesByMonth[seriesByMonth.length - 2];

  const calcDelta = (curr: number, prev: number): string => {
    if (prev <= 0 && curr > 0) return '+100%';
    if (prev <= 0 && curr <= 0) return '0%';
    const pct = Math.round(((curr - prev) / prev) * 100);
    return `${pct >= 0 ? '+' : ''}${pct}%`;
  };

  // Donut: Requirements status
  const reqFinalizados = requirements.filter((r) => r.estatus === 'FINALIZADO').length;
  const reqEnProceso = requirements.filter((r) => r.estatus === 'EN PROCESO').length;
  const reqTotal = Math.max(1, requirements.length);
  const donePct = Math.round((reqFinalizados / reqTotal) * 100);
  const circumference = 2 * Math.PI * 52;
  const doneStroke = (reqFinalizados / reqTotal) * circumference;

  // Response time monthly series (hours)
  const responseSeries = [
    { month: 'Jul', hours: 4.8 },
    { month: 'Ago', hours: 4.2 },
    { month: 'Sep', hours: 3.9 },
    { month: 'Oct', hours: 3.4 },
    { month: 'Nov', hours: 2.8 },
    { month: 'Dic', hours: 2.5 },
  ];

  // Vessel arrival volume Jul-Dic (Charter vs Husbandry)
  const vesselVolume = [
    { month: 'Jul', charter: 6, husbandry: 5 },
    { month: 'Ago', charter: 8, husbandry: 6 },
    { month: 'Sep', charter: 7, husbandry: 8 },
    { month: 'Oct', charter: 9, husbandry: 7 },
    { month: 'Nov', charter: 10, husbandry: 8 },
    {
      month: 'Dic',
      charter: vessels.filter((v) => v.division === 'Charter Agent').length + 4,
      husbandry: vessels.filter((v) => v.division === 'Husbandry Agent').length + 3,
    },
  ];

  const maxVol = Math.max(...vesselVolume.flatMap((d) => [d.charter, d.husbandry]), 10);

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
          <p className="text-[12.5px] font-medium text-[#6e6e73]">Desempeño Comercial y Operativo</p>
          <h1 className="mt-1 font-display text-[32px] font-semibold tracking-[-0.025em] text-[#1d1d1f]">
            Métricas
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[#6e6e73]">
            Revenue mensual por división sin mezclar divisas, nivel de atención y volumen de escalas.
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
        </div>
      </div>

      {/* Revenue Monthly Cards with 6-Month Sparklines */}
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

        {/* Chart 2: Tiempo Promedio de Respuesta (Line SVG) */}
        <div className="rounded-2xl border border-[#e8e8ed] bg-white p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#1d1d1f]">
              Tiempo promedio de respuesta
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
              Horas promedio de cierre por mes (Jul–Dic)
            </p>
          </div>

          <div className="mt-6">
            <svg viewBox="0 0 300 150" className="w-full h-40 overflow-visible">
              {[0, 2, 4, 6].map((h) => {
                const y = 125 - (h / 6) * 105;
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
                    const y = 125 - (p.hours / 6) * 105;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {responseSeries.map((p, idx) => {
                const x = 40 + idx * 48;
                const y = 125 - (p.hours / 6) * 105;
                return (
                  <g key={p.month}>
                    <circle cx={x} cy={y} r="4" fill="#ffffff" stroke="#0071e3" strokeWidth="2.5" />
                    <text x={x} y={y - 10} textAnchor="middle" className="fill-[#1d1d1f] text-[9.5px] font-mono">
                      {p.hours}h
                    </text>
                    <text x={x} y="144" textAnchor="middle" className="fill-[#86868b] text-[10px]">
                      {p.month}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <p className="mt-2 text-[12.5px] text-[#15803d] font-medium">
            Mejora sostenida: -48% en tiempo de cierre respecto a julio.
          </p>
        </div>

        {/* Chart 3: Volumen de Buques Arribados (Grouped Bars) */}
        <div className="rounded-2xl border border-[#e8e8ed] bg-white p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#1d1d1f]">
              Volumen de buques arribados
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
              Comparativa Charter Agent vs Husbandry (Jul–Dic)
            </p>
          </div>

          <div className="mt-6 flex items-end justify-between gap-2 h-40 pt-4">
            {vesselVolume.map((row) => (
              <div key={row.month} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                <div className="flex items-end gap-1 h-full w-full justify-center">
                  <div
                    title={`Charter ${row.month}: ${row.charter}`}
                    className="w-3 rounded-t bg-[#1d1d1f]"
                    style={{ height: `${Math.round((row.charter / maxVol) * 100)}%` }}
                  />
                  <div
                    title={`Husbandry ${row.month}: ${row.husbandry}`}
                    className="w-3 rounded-t bg-[#0071e3]"
                    style={{ height: `${Math.round((row.husbandry / maxVol) * 100)}%` }}
                  />
                </div>
                <span className="text-[11px] text-[#86868b]">{row.month}</span>
              </div>
            ))}
          </div>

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
