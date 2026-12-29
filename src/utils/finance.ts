import type {
  AgencyDivision,
  CurrencyCode,
  DaStage,
  FinanceMovement,
  FinanceMovementClass,
  FinanceService,
  FinanceServiceMetrics,
  IvaRate,
  PdaChargeItem,
  SubagentFeeMode,
} from '../types/iss.ts';

export const FINANCE_TYPES: AgencyDivision[] = ['Charter Agent', 'Husbandry Agent'];
export const FINANCE_CURRENCIES: CurrencyCode[] = ['USD', 'MXN'];
export const FINANCE_IVA_RATES: IvaRate[] = ['16', '0', 'EXENTO'];

export const DA_STAGES: Array<{ id: DaStage; label: string; shortLabel: string }> = [
  { id: 'PDA_ENVIADA', label: 'PDA enviada', shortLabel: 'PDA' },
  { id: 'ANTICIPO_RECIBIDO', label: 'Anticipo recibido', shortLabel: 'Anticipo' },
  { id: 'EN_OPERACION', label: 'En operación', shortLabel: 'Operación' },
  { id: 'FDA_ENVIADO', label: 'FDA enviado', shortLabel: 'FDA' },
  { id: 'LIQUIDADO', label: 'Liquidado', shortLabel: 'Liquidado' },
];

export function computeSubagentFee(
  agencyFee: number,
  mode: SubagentFeeMode,
  fixedAmount: number,
  percentage: number
): number {
  if (!Number.isFinite(agencyFee) || agencyFee < 0) return 0;
  if (mode === 'PORCENTAJE') {
    const safePct = Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0;
    return finRound((agencyFee * safePct) / 100);
  }
  return finRound(Number.isFinite(fixedAmount) && fixedAmount > 0 ? fixedAmount : 0);
}

export interface PdaVsFdaSummary {
  pdaPortCrew: number;
  fdaPortCrew: number;
  pdaAgency: number;
  fdaAgency: number;
  totalPda: number;
  totalFda: number;
  diffTotal: number;
  diffPct: number | null;
  verifiedCount: number;
  totalCount: number;
  modifiedCount: number;
  addedCount: number;
}

export function computePdaVsFdaSummary(cargos: PdaChargeItem[] = []): PdaVsFdaSummary {
  let pdaPortCrew = 0;
  let fdaPortCrew = 0;
  let pdaAgency = 0;
  let fdaAgency = 0;
  let verifiedCount = 0;
  let modifiedCount = 0;
  let addedCount = 0;

  for (const c of cargos) {
    const pda = Number.isFinite(c.montoPda) ? c.montoPda : 0;
    const fda = Number.isFinite(c.montoFda) ? c.montoFda : 0;
    if (c.categoria === 'AGENCY') {
      pdaAgency += pda;
      fdaAgency += fda;
    } else {
      pdaPortCrew += pda;
      fdaPortCrew += fda;
    }
    if (c.verificado) verifiedCount += 1;
    if (c.esNuevoFda) {
      addedCount += 1;
    } else if (Math.abs(finRound(fda - pda)) >= 0.01) {
      modifiedCount += 1;
    }
  }

  pdaPortCrew = finRound(pdaPortCrew);
  fdaPortCrew = finRound(fdaPortCrew);
  pdaAgency = finRound(pdaAgency);
  fdaAgency = finRound(fdaAgency);
  const totalPda = finRound(pdaPortCrew + pdaAgency);
  const totalFda = finRound(fdaPortCrew + fdaAgency);
  const diffTotal = finRound(totalFda - totalPda);
  const diffPct = totalPda > 0 ? finRound((diffTotal / totalPda) * 100) : null;

  return {
    pdaPortCrew,
    fdaPortCrew,
    pdaAgency,
    fdaAgency,
    totalPda,
    totalFda,
    diffTotal,
    diffPct,
    verifiedCount,
    totalCount: cargos.length,
    modifiedCount,
    addedCount,
  };
}

export const MOVEMENT_CLASS_LABELS: Record<FinanceMovementClass, string> = {
  ANTICIPO_CLIENTE: 'Anticipo de cliente',
  COBRO_CLIENTE: 'Cobro a cliente',
  PAGO_PROVEEDOR: 'Pago a proveedor',
  PAGO_SUBAGENTE: 'Pago a subagente',
  OTRO_INGRESO: 'Otro ingreso',
  OTRO_GASTO: 'Otro gasto',
};

export function finRound(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function finBase(amount: number, ivaRate: IvaRate): number {
  return ivaRate === '16' ? finRound(amount / 1.16) : finRound(amount);
}

export function finIvaAmount(amount: number, ivaRate: IvaRate): number {
  return finRound(amount - finBase(amount, ivaRate));
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${currency} $${formatted}`;
}

export function validateFinanceServiceInput(
  input: {
    tipo: string;
    buque: string;
    puerto: string;
    cliente: string;
    moneda: string;
    venta: number;
    honorarios: number;
    ivaVenta: string;
    anticipoInicial: number;
    margenSubagente: number;
  },
  existing?: FinanceService,
  existingMetrics?: FinanceServiceMetrics
): void {
  if (!FINANCE_TYPES.includes(input.tipo as AgencyDivision)) {
    throw new Error('Selecciona una división válida (Charter Agent o Husbandry Agent).');
  }
  if (!input.buque.trim()) throw new Error('Indica el nombre del buque.');
  if (!input.puerto.trim()) throw new Error('Indica el puerto.');
  if (!input.cliente.trim()) throw new Error('Indica el cliente.');
  if (!FINANCE_CURRENCIES.includes(input.moneda as CurrencyCode)) {
    throw new Error('Solo se permiten operaciones en MXN o USD.');
  }
  if (!FINANCE_IVA_RATES.includes(input.ivaVenta as IvaRate)) {
    throw new Error('Selecciona IVA 16 %, 0 % o Exento.');
  }
  if (!Number.isFinite(input.venta) || input.venta <= 0) {
    throw new Error('La venta pactada debe ser mayor a cero.');
  }
  if (!Number.isFinite(input.honorarios) || input.honorarios < 0) {
    throw new Error('Los honorarios (Agency Fee) deben ser cero o mayores.');
  }
  if (input.honorarios > input.venta) {
    throw new Error('Los honorarios pactados no pueden superar la venta pactada.');
  }
  if (!Number.isFinite(input.anticipoInicial) || input.anticipoInicial < 0) {
    throw new Error('El anticipo inicial debe ser cero o mayor.');
  }
  if (!Number.isFinite(input.margenSubagente) || input.margenSubagente < 0) {
    throw new Error('El margen de subagente debe ser cero o mayor.');
  }

  if (existing && existingMetrics) {
    if (existingMetrics.tieneDinero && existing.moneda !== input.moneda) {
      throw new Error('No se puede cambiar la moneda cuando el expediente ya tiene movimientos registrados.');
    }
    if (finRound(existing.anticipoInicial) !== finRound(input.anticipoInicial)) {
      throw new Error('El anticipo inicial no se modifica al editar el expediente; registra o anula movimientos.');
    }
  }
}

export function validateFinanceMovementInput(input: {
  serviceId: string;
  fecha: string;
  clase: FinanceMovementClass;
  concepto: string;
  contraparte: string;
  monto: number;
  moneda: CurrencyCode;
  serviceCurrency: CurrencyCode;
}): void {
  if (!input.serviceId) throw new Error('Selecciona un expediente financiero.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fecha)) throw new Error('Selecciona una fecha válida.');
  if (!Number.isFinite(input.monto) || input.monto <= 0) {
    throw new Error('El monto del movimiento debe ser mayor a cero.');
  }
  if (input.moneda !== input.serviceCurrency) {
    throw new Error(`El movimiento debe registrarse en ${input.serviceCurrency} (no se convierten monedas).`);
  }
  if (
    (input.clase === 'OTRO_INGRESO' || input.clase === 'OTRO_GASTO') &&
    !input.concepto.trim()
  ) {
    throw new Error('Indica el concepto para registrar otro ingreso o gasto.');
  }
}

export function validateAnnulReason(reason: string): string {
  const cleaned = String(reason || '').trim();
  if (cleaned.length < 5) {
    throw new Error('Indica un motivo de anulación de al menos 5 caracteres.');
  }
  return cleaned;
}

export function buildSyntheticInitialMovement(service: FinanceService): FinanceMovement | null {
  if (!service.anticipoInicial || service.anticipoInicial <= 0) return null;
  return {
    id: `INI:${service.id}`,
    serviceId: service.id,
    fecha: service.creado,
    clase: 'ANTICIPO_CLIENTE',
    concepto: 'Anticipo inicial del servicio',
    contraparte: service.cliente,
    monto: finRound(service.anticipoInicial),
    moneda: service.moneda,
    referencia: service.job || service.id,
    observaciones: service.notaAnticipoInicial || 'Registrado al crear el expediente.',
    registrado: `${service.creado}T09:00:00`,
    estado: service.estadoAnticipoInicial || 'ACTIVO',
    ivaCosto: '0',
    categoriaContraparte: 'CLIENTE',
    esInicial: true,
  };
}

/**
 * Exact calculation contract from ISS Finance SIMPLE-2026.11:
 * - Never converts MXN <-> USD
 * - agencyFee = honorarios
 * - feeNeto = ivaVenta === '16' ? honorarios / 1.16 : honorarios
 * - revenue = feeNeto - margenSubagente
 * - presupuestoProveedor = max(0, venta - agencyFee)
 */
export function computeFinanceServiceMetrics(
  service: FinanceService,
  allMovements: FinanceMovement[]
): FinanceServiceMetrics {
  const rawMovs = allMovements.filter((m) => m.serviceId === service.id);
  const initialMov = buildSyntheticInitialMovement(service);
  const movimientos = initialMov ? [initialMov, ...rawMovs] : [...rawMovs];
  movimientos.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.registrado.localeCompare(a.registrado));

  let anticipos = 0;
  let cobrosCliente = 0;
  let pagadoProveedor = 0;
  let pagadoSubagente = 0;
  let otrosIngresos = 0;
  let otrosGastos = 0;
  let pagosSinIdentificar = 0;
  let activeMoneyCount = 0;

  for (const m of movimientos) {
    if (m.estado !== 'ACTIVO') continue;
    activeMoneyCount += 1;
    if (m.clase === 'ANTICIPO_CLIENTE') {
      anticipos += m.monto;
    } else if (m.clase === 'COBRO_CLIENTE') {
      cobrosCliente += m.monto;
    } else if (m.clase === 'PAGO_PROVEEDOR') {
      if (m.categoriaContraparte === 'SIN_IDENTIFICAR') {
        pagosSinIdentificar += m.monto;
      } else {
        pagadoProveedor += m.monto;
      }
    } else if (m.clase === 'PAGO_SUBAGENTE') {
      pagadoSubagente += m.monto;
    } else if (m.clase === 'OTRO_INGRESO') {
      otrosIngresos += m.monto;
    } else if (m.clase === 'OTRO_GASTO') {
      otrosGastos += m.monto;
    }
  }

  const agencyFee = finRound(service.honorarios);
  const feeNeto = finBase(agencyFee, service.ivaVenta);
  const margenSubagente = finRound(service.margenSubagente);
  const revenue = finRound(feeNeto - margenSubagente);
  const presupuestoProveedor = finRound(Math.max(0, service.venta - agencyFee));

  const cobrado = finRound(anticipos + cobrosCliente);
  const saldoCliente = finRound(Math.max(0, service.venta - cobrado));
  const aFavorCliente = finRound(Math.max(0, cobrado - service.venta));

  const saldoProveedor = finRound(Math.max(0, presupuestoProveedor - pagadoProveedor));
  const aFavorProveedor = finRound(Math.max(0, pagadoProveedor - presupuestoProveedor));

  const saldoSubagente = finRound(Math.max(0, margenSubagente - pagadoSubagente));
  const aFavorSubagente = finRound(Math.max(0, pagadoSubagente - margenSubagente));

  const caja = finRound(
    cobrado + otrosIngresos - pagadoProveedor - pagadoSubagente - otrosGastos - pagosSinIdentificar
  );

  return {
    service,
    agencyFee,
    feeNeto,
    margenSubagente,
    revenue,
    presupuestoProveedor,
    anticipos: finRound(anticipos),
    cobrado,
    pagadoProveedor: finRound(pagadoProveedor),
    pagadoSubagente: finRound(pagadoSubagente),
    otrosIngresos: finRound(otrosIngresos),
    otrosGastos: finRound(otrosGastos),
    pagosSinIdentificar: finRound(pagosSinIdentificar),
    saldoCliente,
    aFavorCliente,
    saldoProveedor,
    aFavorProveedor,
    saldoSubagente,
    aFavorSubagente,
    caja,
    tieneDinero: activeMoneyCount > 0,
    movimientos,
  };
}

export interface MonthlyRevenueSummary {
  month: string; // YYYY-MM
  charter: Record<CurrencyCode, { revenue: number; count: number }>;
  husbandry: Record<CurrencyCode, { revenue: number; count: number }>;
  general: Record<CurrencyCode, { revenue: number; count: number }>;
  sinClasificar: number;
}

export function computeMonthlyRevenue(
  services: FinanceService[],
  movements: FinanceMovement[],
  month: string
): MonthlyRevenueSummary {
  const result: MonthlyRevenueSummary = {
    month,
    charter: { USD: { revenue: 0, count: 0 }, MXN: { revenue: 0, count: 0 } },
    husbandry: { USD: { revenue: 0, count: 0 }, MXN: { revenue: 0, count: 0 } },
    general: { USD: { revenue: 0, count: 0 }, MXN: { revenue: 0, count: 0 } },
    sinClasificar: 0,
  };

  for (const srv of services) {
    if (!srv.creado.startsWith(month)) continue;
    const metrics = computeFinanceServiceMetrics(srv, movements);
    const cur = srv.moneda;

    result.general[cur].revenue = finRound(result.general[cur].revenue + metrics.revenue);
    result.general[cur].count += 1;

    if (srv.tipo === 'Charter Agent') {
      result.charter[cur].revenue = finRound(result.charter[cur].revenue + metrics.revenue);
      result.charter[cur].count += 1;
    } else if (srv.tipo === 'Husbandry Agent') {
      result.husbandry[cur].revenue = finRound(result.husbandry[cur].revenue + metrics.revenue);
      result.husbandry[cur].count += 1;
    } else {
      result.sinClasificar += 1;
    }
  }

  return result;
}

export function getRecentMonths(referenceMonth: string, count = 6): string[] {
  const [yStr, mStr] = referenceMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const months: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(y, m - 1 - i, 1);
    months.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

export function formatMonthShort(monthKey: string): string {
  const labels = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return `${labels[m - 1]} ${String(y).slice(2)}`;
}
