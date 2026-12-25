import React, { useEffect, useMemo, useState } from 'react';
import { Ban, CheckCircle2, Pencil, Plus, Search, Tag } from 'lucide-react';
import type {
  AgencyDivision,
  CurrencyCode,
  FinanceMovement,
  FinanceMovementClass,
  FinanceService,
  FinanceServiceStatus,
  IvaRate,
  Vessel,
} from '../types/iss.ts';
import {
  computeFinanceServiceMetrics,
  computeMonthlyRevenue,
  FINANCE_CURRENCIES,
  FINANCE_IVA_RATES,
  FINANCE_TYPES,
  formatMoney,
  MOVEMENT_CLASS_LABELS,
  validateAnnulReason,
  validateFinanceMovementInput,
  validateFinanceServiceInput,
} from '../utils/finance.ts';
import { Modal } from './Modal.tsx';

interface FinanceViewProps {
  services: FinanceService[];
  movements: FinanceMovement[];
  prefillVessel: Vessel | null;
  canEditFinance: boolean;
  onConsumePrefill: () => void;
  onSaveService: (service: FinanceService, isEdit: boolean) => void;
  onAddMovement: (movement: FinanceMovement) => void;
  onAnnulMovement: (serviceId: string, movementId: string, isInitial: boolean, reason: string) => void;
  onIdentifyPayment: (movementId: string, category: 'PROVEEDOR' | 'SUBAGENTE') => void;
}

export function FinanceView({
  services,
  movements,
  prefillVessel,
  canEditFinance,
  onConsumePrefill,
  onSaveService,
  onAddMovement,
  onAnnulMovement,
  onIdentifyPayment,
}: FinanceViewProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(services[0]?.id || null);
  const [revMonth, setRevMonth] = useState('2026-12');

  // Modals
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<FinanceService | null>(null);

  const [movModalOpen, setMovModalOpen] = useState(false);
  const [annulTarget, setAnnulTarget] = useState<FinanceMovement | null>(null);
  const [annulReason, setAnnulReason] = useState('');
  const [annulError, setAnnulError] = useState('');

  // Service form state
  const [sTipo, setSTipo] = useState<AgencyDivision>('Charter Agent');
  const [sBuque, setSBuque] = useState('');
  const [sPuerto, setSPuerto] = useState('');
  const [sCliente, setSCliente] = useState('');
  const [sJob, setSJob] = useState('');
  const [sMoneda, setSMoneda] = useState<CurrencyCode>('USD');
  const [sVenta, setSVenta] = useState('');
  const [sHonorarios, setSHonorarios] = useState('');
  const [sIva, setSIva] = useState<IvaRate>('16');
  const [sAnticipo, setSAnticipo] = useState('0');
  const [sMargenSub, setSMargenSub] = useState('0');
  const [sNotas, setSNotas] = useState('');
  const [sError, setSError] = useState('');

  // Movement form state
  const [mFecha, setMFecha] = useState('2026-12-02');
  const [mClase, setMClase] = useState<FinanceMovementClass>('PAGO_PROVEEDOR');
  const [mConcepto, setMConcepto] = useState('');
  const [mContraparte, setMContraparte] = useState('');
  const [mMonto, setMMonto] = useState('');
  const [mRef, setMRef] = useState('');
  const [mIva, setMIva] = useState<IvaRate>('16');
  const [mObs, setMObs] = useState('');
  const [mError, setMError] = useState('');

  // Open prefilled modal if navigated from VesselDrawer
  useEffect(() => {
    if (!prefillVessel || !canEditFinance) return;
    setEditingService(null);
    setSTipo(prefillVessel.division);
    setSBuque(prefillVessel.buque);
    setSPuerto(prefillVessel.puerto);
    setSCliente('');
    setSJob(prefillVessel.job);
    setSMoneda('USD');
    setSVenta('');
    setSHonorarios('');
    setSIva('16');
    setSAnticipo('0');
    setSMargenSub('0');
    setSNotas(`Expediente originado desde Control Marítimo (${prefillVessel.terminal}).`);
    setSError('');
    setServiceModalOpen(true);
    onConsumePrefill();
  }, [prefillVessel, canEditFinance, onConsumePrefill]);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (!q) return true;
      return (
        s.buque.toLowerCase().includes(q) ||
        s.cliente.toLowerCase().includes(q) ||
        s.puerto.toLowerCase().includes(q) ||
        s.job.toLowerCase().includes(q) ||
        s.tipo.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      );
    });
  }, [services, search]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedId) || null,
    [services, selectedId]
  );

  const selectedMetrics = useMemo(
    () => (selectedService ? computeFinanceServiceMetrics(selectedService, movements) : null),
    [selectedService, movements]
  );

  const monthlyRevenue = useMemo(
    () => computeMonthlyRevenue(services, movements, revMonth),
    [services, movements, revMonth]
  );

  const openNewService = () => {
    setEditingService(null);
    setSTipo('Charter Agent');
    setSBuque('');
    setSPuerto('');
    setSCliente('');
    setSJob('');
    setSMoneda('USD');
    setSVenta('');
    setSHonorarios('');
    setSIva('16');
    setSAnticipo('0');
    setSMargenSub('0');
    setSNotas('');
    setSError('');
    setServiceModalOpen(true);
  };

  const openEditService = (srv: FinanceService) => {
    setEditingService(srv);
    setSTipo((srv.tipo || 'Charter Agent') as AgencyDivision);
    setSBuque(srv.buque);
    setSPuerto(srv.puerto);
    setSCliente(srv.cliente);
    setSJob(srv.job);
    setSMoneda(srv.moneda);
    setSVenta(String(srv.venta));
    setSHonorarios(String(srv.honorarios));
    setSIva(srv.ivaVenta);
    setSAnticipo(String(srv.anticipoInicial));
    setSMargenSub(String(srv.margenSubagente));
    setSNotas(srv.notas);
    setSError('');
    setServiceModalOpen(true);
  };

  const handleSubmitService = (e: React.FormEvent) => {
    e.preventDefault();
    setSError('');
    try {
      const payload = {
        tipo: sTipo,
        buque: sBuque.trim().toUpperCase(),
        puerto: sPuerto.trim(),
        cliente: sCliente.trim(),
        moneda: sMoneda,
        venta: Number(sVenta),
        honorarios: Number(sHonorarios),
        ivaVenta: sIva,
        anticipoInicial: Number(sAnticipo || 0),
        margenSubagente: Number(sMargenSub || 0),
      };
      const existingMetrics = editingService
        ? computeFinanceServiceMetrics(editingService, movements)
        : undefined;
      validateFinanceServiceInput(payload, editingService || undefined, existingMetrics);

      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const id =
        editingService?.id ||
        `FIN-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}-${Math.floor(10 + Math.random() * 89)}`;

      const saved: FinanceService = editingService
        ? {
            ...editingService,
            tipo: sTipo,
            buque: payload.buque,
            puerto: payload.puerto,
            cliente: payload.cliente,
            job: sJob.trim(),
            moneda: sMoneda,
            venta: payload.venta,
            honorarios: payload.honorarios,
            ivaVenta: sIva,
            margenSubagente: payload.margenSubagente,
            notas: sNotas.trim(),
          }
        : {
            id,
            creado: today,
            tipo: sTipo,
            buque: payload.buque,
            puerto: payload.puerto,
            cliente: payload.cliente,
            job: sJob.trim() || `JOB-${now.getFullYear().toString().slice(-2)}${Math.floor(1000 + Math.random() * 8999)}`,
            moneda: sMoneda,
            venta: payload.venta,
            honorarios: payload.honorarios,
            estado: 'ABIERTO',
            notas: sNotas.trim(),
            ivaVenta: sIva,
            anticipoInicial: payload.anticipoInicial,
            estadoAnticipoInicial: 'ACTIVO',
            notaAnticipoInicial: payload.anticipoInicial > 0 ? 'Anticipo inicial pactado' : '',
            margenSubagente: payload.margenSubagente,
          };

      onSaveService(saved, Boolean(editingService));
      setSelectedId(saved.id);
      setServiceModalOpen(false);
    } catch (err) {
      setSError(err instanceof Error ? err.message : 'Error al guardar servicio.');
    }
  };

  const openNewMovement = () => {
    if (!selectedService) return;
    setMFecha('2026-12-02');
    setMClase('PAGO_PROVEEDOR');
    setMConcepto('');
    setMContraparte('');
    setMMonto('');
    setMRef('');
    setMIva('16');
    setMObs('');
    setMError('');
    setMovModalOpen(true);
  };

  const handleSubmitMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    setMError('');
    try {
      const monto = Number(mMonto);
      validateFinanceMovementInput({
        serviceId: selectedService.id,
        fecha: mFecha,
        clase: mClase,
        concepto: mConcepto,
        contraparte: mContraparte,
        monto,
        moneda: selectedService.moneda,
        serviceCurrency: selectedService.moneda,
      });

      const cat =
        mClase === 'ANTICIPO_CLIENTE' || mClase === 'COBRO_CLIENTE'
          ? 'CLIENTE'
          : mClase === 'PAGO_PROVEEDOR'
            ? 'PROVEEDOR'
            : mClase === 'PAGO_SUBAGENTE'
              ? 'SUBAGENTE'
              : '';

      const newMov: FinanceMovement = {
        id: `MOV-${Date.now().toString().slice(-5)}`,
        serviceId: selectedService.id,
        fecha: mFecha,
        clase: mClase,
        concepto: mConcepto.trim() || MOVEMENT_CLASS_LABELS[mClase],
        contraparte: mContraparte.trim() || selectedService.cliente,
        monto,
        moneda: selectedService.moneda,
        referencia: mRef.trim(),
        observaciones: mObs.trim(),
        registrado: new Date().toISOString(),
        estado: 'ACTIVO',
        ivaCosto: mIva,
        categoriaContraparte: cat,
      };
      onAddMovement(newMov);
      setMovModalOpen(false);
    } catch (err) {
      setMError(err instanceof Error ? err.message : 'Error al registrar movimiento.');
    }
  };

  const handleConfirmAnnul = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annulTarget) return;
    setAnnulError('');
    try {
      const reason = validateAnnulReason(annulReason);
      onAnnulMovement(annulTarget.serviceId, annulTarget.id, Boolean(annulTarget.esInicial), reason);
      setAnnulTarget(null);
      setAnnulReason('');
    } catch (err) {
      setAnnulError(err instanceof Error ? err.message : 'Motivo inválido.');
    }
  };

  const handleStatusChange = (nextStatus: FinanceServiceStatus) => {
    if (!selectedService) return;
    onSaveService({ ...selectedService, estado: nextStatus }, true);
  };

  return (
    <div className="mx-auto w-full max-w-[1840px] px-5 py-10 sm:px-8 lg:px-12 xl:px-14 space-y-10">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[12.5px] font-medium text-[#6e6e73]">ISS Finance · MXN y USD separados</p>
          <h1 className="mt-1 font-display text-[32px] font-semibold tracking-[-0.025em] text-[#1d1d1f]">
            Revenue &amp; Finance
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[#6e6e73]">
            Expedientes individuales por buque con control exacto de cliente, proveedor, subagente y Agency Fee neto.
          </p>
        </div>

        {canEditFinance ? (
          <button
            type="button"
            onClick={openNewService}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-5 py-2.5 text-[13.5px] font-medium text-white whitespace-nowrap transition-colors hover:bg-[#0077ed]"
          >
            <Plus className="h-4 w-4" />
            Nuevo servicio
          </button>
        ) : (
          <p className="text-[12.5px] font-medium text-[#6e6e73]">
            Consulta financiera en modo solo lectura
          </p>
        )}
      </div>

      {/* 5 Individual KPIs — shown ONLY when a service is selected (never mixing currencies/vessels) */}
      {selectedMetrics && (
        <section className="rounded-2xl bg-[#f5f5f7] border border-[#e8e8ed] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#e8e8ed]">
            <p className="text-[13px] font-medium text-[#1d1d1f]">
              Resumen individual: <span className="font-semibold">{selectedMetrics.service.buque}</span>{' '}
              <span className="text-[#6e6e73]">
                · {selectedMetrics.service.cliente} · {selectedMetrics.service.job} · Moneda {selectedMetrics.service.moneda}
              </span>
            </p>
            <span className="font-mono-num text-[12px] text-[#6e6e73]">
              IVA venta: {selectedMetrics.service.ivaVenta === 'EXENTO' ? 'Exento' : `${selectedMetrics.service.ivaVenta}%`}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 md:grid-cols-5 gap-5">
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">Total estimado (IVA incl.)</p>
              <p className="mt-1 font-mono-num text-[19px] font-semibold text-[#1d1d1f]">
                {formatMoney(selectedMetrics.service.venta, selectedMetrics.service.moneda)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">Anticipos recibidos</p>
              <p className="mt-1 font-mono-num text-[19px] font-semibold text-[#1d1d1f]">
                {formatMoney(selectedMetrics.anticipos, selectedMetrics.service.moneda)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">Por cobrar</p>
              <p className="mt-1 font-mono-num text-[19px] font-semibold text-[#0071e3]">
                {formatMoney(selectedMetrics.saldoCliente, selectedMetrics.service.moneda)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">Por pagar a proveedor</p>
              <p className="mt-1 font-mono-num text-[19px] font-semibold text-[#b45309]">
                {formatMoney(selectedMetrics.saldoProveedor, selectedMetrics.service.moneda)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-[#6e6e73]">Agency Fee pactado</p>
              <p className="mt-1 font-mono-num text-[19px] font-semibold text-[#15803d]">
                {formatMoney(selectedMetrics.agencyFee, selectedMetrics.service.moneda)}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Master-Detail Expedientes Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Expedientes List */}
        <div className="lg:col-span-5 rounded-2xl border border-[#e8e8ed] bg-white overflow-hidden">
          <div className="border-b border-[#e8e8ed] p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868b]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar buque, cliente, puerto, JOB o ID..."
                className="w-full rounded-xl border border-[#d2d2d7] bg-[#f5f5f7]/60 py-2 pl-9 pr-3 text-[13px] focus:bg-white"
              />
            </div>
          </div>

          <div className="max-h-[620px] overflow-y-auto divide-y divide-[#e8e8ed]">
            {filteredServices.map((srv) => {
              const isSelected = srv.id === selectedId;
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => setSelectedId(srv.id)}
                  className={`w-full px-5 py-4 text-left transition-colors ${
                    isSelected ? 'bg-[#0071e3]/7' : 'hover:bg-[#f5f5f7]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-mono-num text-[#6e6e73]">
                      {srv.id} · {srv.job}
                    </span>
                    <span
                      className={`font-semibold ${
                        srv.estado === 'CERRADO'
                          ? 'text-[#6e6e73]'
                          : srv.estado === 'EN CURSO'
                            ? 'text-[#0071e3]'
                            : 'text-[#15803d]'
                      }`}
                    >
                      {srv.estado}
                    </span>
                  </div>
                  <p className="mt-1 font-display text-[15.5px] font-semibold text-[#1d1d1f]">
                    {srv.buque}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-[#6e6e73] truncate">
                    {srv.cliente} · {srv.puerto} · {srv.tipo || 'Sin división'}
                  </p>
                  <div className="mt-2 flex items-center justify-between font-mono-num text-[13px]">
                    <span className="font-semibold text-[#1d1d1f]">
                      {formatMoney(srv.venta, srv.moneda)}
                    </span>
                    <span className="text-[12px] text-[#6e6e73]">Fee {formatMoney(srv.honorarios, srv.moneda)}</span>
                  </div>
                </button>
              );
            })}
            {filteredServices.length === 0 && (
              <p className="p-8 text-center text-[13.5px] text-[#6e6e73]">
                No se encontraron expedientes.
              </p>
            )}
          </div>
        </div>

        {/* Right: Selected Expediente Detail Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-[#e8e8ed] bg-white p-6">
          {selectedMetrics ? (
            <div className="space-y-6">
              {/* Detail Header & Actions */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-[#e8e8ed] pb-5">
                <div>
                  <p className="text-[12px] font-medium text-[#6e6e73]">
                    {selectedMetrics.service.tipo || 'Sin división'} · {selectedMetrics.service.puerto} · Creado {selectedMetrics.service.creado}
                  </p>
                  <h2 className="mt-1 font-display text-[22px] font-semibold text-[#1d1d1f]">
                    {selectedMetrics.service.buque}
                  </h2>
                  <p className="mt-0.5 text-[13.5px] text-[#6e6e73]">
                    Cliente: {selectedMetrics.service.cliente} · JOB {selectedMetrics.service.job}
                  </p>
                </div>

                {canEditFinance ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openNewMovement}
                      className="inline-flex items-center gap-1 rounded-full bg-[#1d1d1f] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-black"
                    >
                      <Plus className="h-3.5 w-3.5" /> Movimiento
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditService(selectedMetrics.service)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#d2d2d7] px-3.5 py-1.5 text-[12.5px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </button>
                    <select
                      value={selectedMetrics.service.estado}
                      onChange={(e) => handleStatusChange(e.target.value as FinanceServiceStatus)}
                      aria-label="Cambiar estado del expediente"
                      className="rounded-full border border-[#d2d2d7] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#1d1d1f]"
                    >
                      <option value="ABIERTO">ABIERTO</option>
                      <option value="EN CURSO">EN CURSO</option>
                      <option value="CERRADO">CERRADO</option>
                    </select>
                  </div>
                ) : (
                  <span
                    className={`text-[12.5px] font-semibold ${
                      selectedMetrics.service.estado === 'CERRADO'
                        ? 'text-[#6e6e73]'
                        : selectedMetrics.service.estado === 'EN CURSO'
                          ? 'text-[#0071e3]'
                          : 'text-[#15803d]'
                    }`}
                  >
                    {selectedMetrics.service.estado}
                  </span>
                )}
              </div>

              {/* 3 Account Breakdowns */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Cuenta del Cliente */}
                <div className="rounded-xl bg-[#f5f5f7]/70 p-4 border border-[#e8e8ed] flex flex-col justify-between">
                  <div>
                    <p className="text-[12.5px] font-semibold text-[#1d1d1f]">Cuenta del cliente</p>
                    <dl className="mt-3 space-y-2.5">
                      <div>
                        <dt className="text-[11px] text-[#6e6e73]">Total estimado</dt>
                        <dd className="font-mono-num text-[14px] font-medium text-[#1d1d1f] whitespace-nowrap">
                          {formatMoney(selectedMetrics.service.venta, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#6e6e73]">Total recibido</dt>
                        <dd className="font-mono-num text-[14px] font-medium text-[#1d1d1f] whitespace-nowrap">
                          {formatMoney(selectedMetrics.cobrado, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                      <div className="border-t border-[#e8e8ed] pt-2">
                        <dt className="text-[11px] font-medium text-[#1d1d1f]">Por cobrar</dt>
                        <dd className="font-mono-num text-[15px] font-semibold text-[#0071e3] whitespace-nowrap">
                          {formatMoney(selectedMetrics.saldoCliente, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  {selectedMetrics.aFavorCliente > 0 && (
                    <p className="mt-2.5 text-[11.5px] font-medium text-[#b45309]">
                      A favor cliente: {formatMoney(selectedMetrics.aFavorCliente, selectedMetrics.service.moneda)}
                    </p>
                  )}
                </div>

                {/* Cuenta del Proveedor */}
                <div className="rounded-xl bg-[#f5f5f7]/70 p-4 border border-[#e8e8ed] flex flex-col justify-between">
                  <div>
                    <p className="text-[12.5px] font-semibold text-[#1d1d1f]">Cuenta del proveedor</p>
                    <dl className="mt-3 space-y-2.5">
                      <div>
                        <dt className="text-[11px] text-[#6e6e73]">Presupuesto</dt>
                        <dd className="font-mono-num text-[14px] font-medium text-[#1d1d1f] whitespace-nowrap">
                          {formatMoney(selectedMetrics.presupuestoProveedor, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#6e6e73]">Abonos registrados</dt>
                        <dd className="font-mono-num text-[14px] font-medium text-[#1d1d1f] whitespace-nowrap">
                          {formatMoney(selectedMetrics.pagadoProveedor, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                      <div className="border-t border-[#e8e8ed] pt-2">
                        <dt className="text-[11px] font-medium text-[#1d1d1f]">Por pagar</dt>
                        <dd className="font-mono-num text-[15px] font-semibold text-[#b45309] whitespace-nowrap">
                          {formatMoney(selectedMetrics.saldoProveedor, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  {selectedMetrics.aFavorProveedor > 0 && (
                    <p className="mt-2.5 text-[11.5px] font-medium text-[#dc2626]">
                      Sobrepago: {formatMoney(selectedMetrics.aFavorProveedor, selectedMetrics.service.moneda)}
                    </p>
                  )}
                </div>

                {/* Cuenta del Subagente */}
                <div className="rounded-xl bg-[#f5f5f7]/70 p-4 border border-[#e8e8ed] flex flex-col justify-between">
                  <div>
                    <p className="text-[12.5px] font-semibold text-[#1d1d1f]">Subagente y resultado ISS</p>
                    <dl className="mt-3 space-y-2.5">
                      <div>
                        <dt className="text-[11px] text-[#6e6e73]">Margen subagente</dt>
                        <dd className="font-mono-num text-[14px] font-medium text-[#1d1d1f] whitespace-nowrap">
                          {formatMoney(selectedMetrics.margenSubagente, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#6e6e73]">Por pagar subagente</dt>
                        <dd className="font-mono-num text-[14px] font-medium text-[#1d1d1f] whitespace-nowrap">
                          {formatMoney(selectedMetrics.saldoSubagente, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                      <div className="border-t border-[#e8e8ed] pt-2">
                        <dt className="text-[11px] font-medium text-[#1d1d1f]">Revenue neto ISS</dt>
                        <dd className="font-mono-num text-[15px] font-semibold text-[#15803d] whitespace-nowrap">
                          {formatMoney(selectedMetrics.revenue, selectedMetrics.service.moneda)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <p className="mt-2.5 font-mono-num text-[11px] text-[#6e6e73] leading-relaxed">
                    Fee s/IVA: {formatMoney(selectedMetrics.feeNeto, selectedMetrics.service.moneda)}
                    <br />
                    Caja actual: {formatMoney(selectedMetrics.caja, selectedMetrics.service.moneda)}
                  </p>
                </div>
              </div>

              {selectedMetrics.service.notas && (
                <p className="text-[13px] text-[#6e6e73]">
                  <span className="font-medium text-[#1d1d1f]">Observaciones:</span> {selectedMetrics.service.notas}
                </p>
              )}

              {/* Movimientos Timeline */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-[15px] font-semibold text-[#1d1d1f]">
                    Movimientos registrados ({selectedMetrics.movimientos.length})
                  </h3>
                  {selectedMetrics.pagosSinIdentificar > 0 && (
                    <span className="text-[12px] font-medium text-[#b45309]">
                      Pago sin identificar: {formatMoney(selectedMetrics.pagosSinIdentificar, selectedMetrics.service.moneda)}
                    </span>
                  )}
                </div>

                <div className="divide-y divide-[#e8e8ed] border-y border-[#e8e8ed]">
                  {selectedMetrics.movimientos.map((mov) => {
                    const isAnnulled = mov.estado === 'ANULADO';
                    const isUnidentified =
                      !isAnnulled && mov.categoriaContraparte === 'SIN_IDENTIFICAR';
                    return (
                      <div
                        key={mov.id}
                        className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isAnnulled ? 'opacity-55' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[12px]">
                            <span className="font-mono-num text-[#6e6e73]">{mov.fecha}</span>
                            <span className="font-semibold text-[#1d1d1f]">
                              {MOVEMENT_CLASS_LABELS[mov.clase]}
                            </span>
                            {mov.esInicial && (
                              <span className="text-[#0071e3] font-medium">· Anticipo inicial</span>
                            )}
                            {isAnnulled && (
                              <span className="text-[#dc2626] font-semibold">· ANULADO</span>
                            )}
                          </div>
                          <p className={`mt-0.5 text-[13.5px] text-[#1d1d1f] ${isAnnulled ? 'line-through' : ''}`}>
                            {mov.concepto}{' '}
                            <span className="text-[#6e6e73]">· {mov.contraparte}</span>
                          </p>
                          {(mov.referencia || mov.observaciones) && (
                            <p className="mt-0.5 text-[12px] text-[#86868b]">
                              {mov.referencia ? `Ref. ${mov.referencia}` : ''}
                              {mov.referencia && mov.observaciones ? ' · ' : ''}
                              {mov.observaciones}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`font-mono-num text-[14px] font-semibold ${
                              isAnnulled
                                ? 'line-through text-[#86868b]'
                                : mov.clase === 'ANTICIPO_CLIENTE' ||
                                    mov.clase === 'COBRO_CLIENTE' ||
                                    mov.clase === 'OTRO_INGRESO'
                                  ? 'text-[#15803d]'
                                  : 'text-[#1d1d1f]'
                            }`}
                          >
                            {formatMoney(mov.monto, mov.moneda)}
                          </span>

                          {canEditFinance && isUnidentified && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onIdentifyPayment(mov.id, 'PROVEEDOR')}
                                className="inline-flex items-center gap-1 rounded-full bg-[#f5f5f7] px-2.5 py-1 text-[11.5px] font-medium text-[#0071e3] hover:bg-[#e8e8ed]"
                              >
                                <Tag className="h-3 w-3" /> Proveedor
                              </button>
                              <button
                                type="button"
                                onClick={() => onIdentifyPayment(mov.id, 'SUBAGENTE')}
                                className="inline-flex items-center gap-1 rounded-full bg-[#f5f5f7] px-2.5 py-1 text-[11.5px] font-medium text-[#0071e3] hover:bg-[#e8e8ed]"
                              >
                                Subagente
                              </button>
                            </div>
                          )}

                          {canEditFinance && !isAnnulled && (
                            <button
                              type="button"
                              onClick={() => {
                                setAnnulTarget(mov);
                                setAnnulReason('');
                                setAnnulError('');
                              }}
                              title="Anular movimiento conservando historial"
                              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#86868b] hover:text-[#dc2626]"
                            >
                              <Ban className="h-3.5 w-3.5" /> Anular
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {selectedMetrics.movimientos.length === 0 && (
                    <p className="py-8 text-center text-[13px] text-[#6e6e73]">
                      Sin movimientos registrados en este expediente.
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-16 text-center">
              <CheckCircle2 className="mx-auto h-6 w-6 text-[#86868b]" />
              <p className="mt-2 font-display text-[16px] font-semibold text-[#1d1d1f]">
                Selecciona un expediente comercial
              </p>
              <p className="mt-1 text-[13.5px] text-[#6e6e73]">
                Los indicadores financieros se muestran exclusivamente por expediente individual sin mezclar monedas.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Consolidated Monthly Revenue (MXN and USD strictly separated) */}
      <section className="rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7] p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#e8e8ed]">
          <div>
            <h2 className="font-display text-[20px] font-semibold text-[#1d1d1f]">
              Revenue mensual consolidado
            </h2>
            <p className="mt-0.5 text-[13px] text-[#6e6e73]">
              Agency Fee neto menos margen de subagente. Sin conversión entre MXN y USD.
            </p>
          </div>
          <input
            type="month"
            value={revMonth}
            onChange={(e) => e.target.value && setRevMonth(e.target.value)}
            aria-label="Mes de consolidado financiero"
            className="rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2 font-mono-num text-[13.5px]"
          />
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
          {(
            [
              { label: 'Charter Agent', data: monthlyRevenue.charter },
              { label: 'Husbandry Services', data: monthlyRevenue.husbandry },
              { label: 'General Revenue', data: monthlyRevenue.general },
            ] as const
          ).map((block) => (
            <div key={block.label} className="rounded-2xl bg-white border border-[#e8e8ed] p-5">
              <p className="text-[13px] font-semibold text-[#1d1d1f]">{block.label}</p>
              <div className="mt-4 space-y-3">
                <div>
                  <p className="text-[11.5px] text-[#6e6e73]">USD ({block.data.USD.count} exp.)</p>
                  <p className="font-mono-num text-[20px] font-semibold text-[#1d1d1f]">
                    {formatMoney(block.data.USD.revenue, 'USD')}
                  </p>
                </div>
                <div className="border-t border-[#f0f0f5] pt-3">
                  <p className="text-[11.5px] text-[#6e6e73]">MXN ({block.data.MXN.count} exp.)</p>
                  <p className="font-mono-num text-[20px] font-semibold text-[#1d1d1f]">
                    {formatMoney(block.data.MXN.revenue, 'MXN')}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Modal: Create / Edit Service */}
      <Modal
        open={serviceModalOpen}
        onClose={() => setServiceModalOpen(false)}
        title={editingService ? `Editar expediente ${editingService.id}` : 'Nuevo servicio financiero'}
        subtitle="Solo Charter Agent o Husbandry Agent · MXN o USD sin conversión."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmitService} className="space-y-4">
          {sError && (
            <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">{sError}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">División *</span>
              <select
                value={sTipo}
                onChange={(e) => setSTipo(e.target.value as AgencyDivision)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                {FINANCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Buque *</span>
              <input
                type="text"
                required
                value={sBuque}
                onChange={(e) => setSBuque(e.target.value)}
                placeholder="Ej. MT PIS BALI"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Puerto *</span>
              <input
                type="text"
                required
                value={sPuerto}
                onChange={(e) => setSPuerto(e.target.value)}
                placeholder="Ej. Coatzacoalcos"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Cliente *</span>
              <input
                type="text"
                required
                value={sCliente}
                onChange={(e) => setSCliente(e.target.value)}
                placeholder="Ej. Trafigura Maritime"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">JOB</span>
              <input
                type="text"
                value={sJob}
                onChange={(e) => setSJob(e.target.value)}
                placeholder="Ej. JOB-261220"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">Moneda *</span>
                <select
                  value={sMoneda}
                  onChange={(e) => setSMoneda(e.target.value as CurrencyCode)}
                  disabled={Boolean(editingService && selectedMetrics?.tieneDinero)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px] disabled:bg-[#f5f5f7]"
                >
                  {FINANCE_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">IVA Venta *</span>
                <select
                  value={sIva}
                  onChange={(e) => setSIva(e.target.value as IvaRate)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                >
                  {FINANCE_IVA_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r === 'EXENTO' ? 'Exento' : `${r}%`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Venta pactada (IVA incl.) *</span>
              <input
                type="number"
                required
                step="0.01"
                value={sVenta}
                onChange={(e) => setSVenta(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Agency Fee / Honorarios *</span>
              <input
                type="number"
                required
                step="0.01"
                value={sHonorarios}
                onChange={(e) => setSHonorarios(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">
                Anticipo inicial {editingService ? '(inmutable al editar)' : ''}
              </span>
              <input
                type="number"
                step="0.01"
                disabled={Boolean(editingService)}
                value={sAnticipo}
                onChange={(e) => setSAnticipo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px] disabled:bg-[#f5f5f7]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Margen subagente pactado</span>
              <input
                type="number"
                step="0.01"
                value={sMargenSub}
                onChange={(e) => setSMargenSub(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">Notas del expediente</span>
              <textarea
                rows={2}
                value={sNotas}
                onChange={(e) => setSNotas(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setServiceModalOpen(false)} className="rounded-full px-4 py-2 text-[13.5px] text-[#6e6e73]">
              Cancelar
            </button>
            <button type="submit" className="rounded-full bg-[#0071e3] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#0077ed]">
              {editingService ? 'Guardar cambios' : 'Crear expediente'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Movement */}
      <Modal
        open={movModalOpen}
        onClose={() => setMovModalOpen(false)}
        title="Registrar movimiento financiero"
        subtitle={
          selectedService
            ? `${selectedService.buque} · Moneda fija: ${selectedService.moneda}`
            : ''
        }
      >
        <form onSubmit={handleSubmitMovement} className="space-y-4">
          {mError && (
            <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">{mError}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Fecha *</span>
              <input
                type="date"
                required
                value={mFecha}
                onChange={(e) => setMFecha(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Clase de movimiento *</span>
              <select
                value={mClase}
                onChange={(e) => setMClase(e.target.value as FinanceMovementClass)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                {Object.entries(MOVEMENT_CLASS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">
                Monto ({selectedService?.moneda}) *
              </span>
              <input
                type="number"
                required
                step="0.01"
                value={mMonto}
                onChange={(e) => setMMonto(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">IVA costo</span>
              <select
                value={mIva}
                onChange={(e) => setMIva(e.target.value as IvaRate)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                <option value="16">16%</option>
                <option value="0">0%</option>
                <option value="EXENTO">Exento</option>
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">
                Concepto {mClase === 'OTRO_INGRESO' || mClase === 'OTRO_GASTO' ? '*' : ''}
              </span>
              <input
                type="text"
                value={mConcepto}
                onChange={(e) => setMConcepto(e.target.value)}
                placeholder="Ej. Remolcadores / Liquidación FDA"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Contraparte</span>
              <input
                type="text"
                value={mContraparte}
                onChange={(e) => setMContraparte(e.target.value)}
                placeholder="Proveedor, cliente o subagente"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Referencia bancaria</span>
              <input
                type="text"
                value={mRef}
                onChange={(e) => setMRef(e.target.value)}
                placeholder="Ej. SPEI-4421 / WIRE"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">Observaciones</span>
              <input
                type="text"
                value={mObs}
                onChange={(e) => setMObs(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setMovModalOpen(false)} className="rounded-full px-4 py-2 text-[13.5px] text-[#6e6e73]">
              Cancelar
            </button>
            <button type="submit" className="rounded-full bg-[#1d1d1f] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-black">
              Registrar movimiento
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Annul Movement (preserving history, >=5 chars reason) */}
      <Modal
        open={Boolean(annulTarget)}
        onClose={() => setAnnulTarget(null)}
        title="Anular movimiento financiero"
        subtitle="El registro permanecerá en el historial como ANULADO sin borrar trazabilidad."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmAnnul} className="space-y-4">
          {annulError && (
            <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">{annulError}</p>
          )}
          {annulTarget && (
            <div className="rounded-xl bg-[#f5f5f7] p-4 text-[13px]">
              <p className="font-semibold text-[#1d1d1f]">{annulTarget.concepto}</p>
              <p className="mt-1 font-mono-num text-[#6e6e73]">
                {formatMoney(annulTarget.monto, annulTarget.moneda)} · {annulTarget.fecha}
              </p>
            </div>
          )}
          <label className="block">
            <span className="text-[12px] font-medium text-[#6e6e73]">Motivo de anulación (mínimo 5 caracteres) *</span>
            <textarea
              rows={3}
              required
              value={annulReason}
              onChange={(e) => setAnnulReason(e.target.value)}
              placeholder="Ej. Captura duplicada de referencia bancaria..."
              className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
            />
          </label>
          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={() => setAnnulTarget(null)} className="rounded-full px-4 py-2 text-[13.5px] text-[#6e6e73]">
              Cancelar
            </button>
            <button type="submit" className="rounded-full bg-[#dc2626] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#b91c1c]">
              Confirmar anulación
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
