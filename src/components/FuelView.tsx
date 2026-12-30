import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Fuel, Pencil, Plus, RefreshCw, Route, Truck } from 'lucide-react';
import type { CurrencyCode, FleetVehicle, FuelFill, VehicleStatus, VehicleTrip } from '../types/iss.ts';
import {
  computeFleetFuelReport,
  normalizePlate,
  validateFuelFillInput,
  validateTripInput,
  validateVehicleInput,
  vehRound,
} from '../utils/vehicles.ts';
import { buildFuelReportPdfBlob } from '../utils/fuelPdf.ts';
import { Modal } from './Modal.tsx';

interface FuelViewProps {
  vehicles: FleetVehicle[];
  trips: VehicleTrip[];
  fills: FuelFill[];
  canLogTripsAndFuel: boolean;
  canManageVehicles: boolean;
  canEditExistingRecords: boolean;
  isAdminAccount?: boolean;
  hasSheetsLinked?: boolean;
  isSyncingSheets?: boolean;
  fuelSheetLabel?: string;
  activeOperatorName?: string;
  onSyncSheets?: () => void;
  onOpenSheetsConfig?: () => void;
  onSaveVehicle: (vehicle: FleetVehicle, isEdit: boolean) => void;
  onSaveTrip: (trip: VehicleTrip, isEdit: boolean) => void;
  onSaveFill: (fill: FuelFill, isEdit: boolean) => void;
}

function getLocalDateTimeValue(offsetMinutes = 0): string {
  const d = new Date(Date.now() + offsetMinutes * 60000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FuelView({
  vehicles,
  trips,
  fills,
  canLogTripsAndFuel,
  canManageVehicles,
  canEditExistingRecords,
  isAdminAccount = false,
  hasSheetsLinked = false,
  isSyncingSheets = false,
  fuelSheetLabel,
  activeOperatorName,
  onSyncSheets,
  onOpenSheetsConfig,
  onSaveVehicle,
  onSaveTrip,
  onSaveFill,
}: FuelViewProps) {
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'usos' | 'recargas' | 'resumen' | 'vehiculos'>(() =>
    trips.length === 0 && fills.length > 0 ? 'recargas' : 'usos'
  );
  const hasAutoSelectedFillsTab = useRef(false);

  useEffect(() => {
    if (!hasAutoSelectedFillsTab.current && activeTab === 'usos' && trips.length === 0 && fills.length > 0) {
      hasAutoSelectedFillsTab.current = true;
      setActiveTab('recargas');
    }
  }, [activeTab, trips.length, fills.length]);

  // Modals
  const [vehModalOpen, setVehModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<FleetVehicle | null>(null);

  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<VehicleTrip | null>(null);

  const [fillModalOpen, setFillModalOpen] = useState(false);
  const [editingFill, setEditingFill] = useState<FuelFill | null>(null);

  // Vehicle form
  const [vPlacas, setVPlacas] = useState('');
  const [vNombre, setVNombre] = useState('');
  const [vMarca, setVMarca] = useState('');
  const [vModelo, setVModelo] = useState('');
  const [vAnio, setVAnio] = useState('2025');
  const [vArea, setVArea] = useState('');
  const [vCombustible, setVCombustible] = useState<'Gasolina' | 'Diésel' | 'Híbrido'>('Gasolina');
  const [vEstado, setVEstado] = useState<VehicleStatus>('ACTIVO');
  const [vNotas, setVNotas] = useState('');
  const [vError, setVError] = useState('');

  // Trip form
  const [tVehId, setTVehId] = useState(vehicles[0]?.id || '');
  const [tInicio, setTInicio] = useState(() => getLocalDateTimeValue(-90));
  const [tFin, setTFin] = useState(() => getLocalDateTimeValue(0));
  const [tConductor, setTConductor] = useState('');
  const [tOdoInicio, setTOdoInicio] = useState('');
  const [tOdoFin, setTOdoFin] = useState('');
  const [tMotivo, setTMotivo] = useState('');
  const [tRuta, setTRuta] = useState('');
  const [tObs, setTObs] = useState('');
  const [tError, setTError] = useState('');

  // Fuel fill form
  const [fVehId, setFVehId] = useState(vehicles[0]?.id || '');
  const [fFecha, setFFecha] = useState(() => getLocalDateTimeValue(0));
  const [fOdo, setFOdo] = useState('');
  const [fLitros, setFLitros] = useState('');
  const [fImporte, setFImporte] = useState('');
  const [fMoneda, setFMoneda] = useState<CurrencyCode>('MXN');
  const [fEstacion, setFEstacion] = useState('');
  const [fTicket, setFTicket] = useState('');
  const [fConductor, setFConductor] = useState('');
  const [fObs, setFObs] = useState('');
  const [fError, setFError] = useState('');

  const report = useMemo(
    () => computeFleetFuelReport(vehicles, trips, fills, selectedMonth || 'ALL', selectedVehicleId),
    [vehicles, trips, fills, selectedMonth, selectedVehicleId]
  );

  const vehicleNameMap = useMemo(() => {
    const map = new Map<string, FleetVehicle>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const openNewVehicle = () => {
    setEditingVehicle(null);
    setVPlacas('');
    setVNombre('');
    setVMarca('');
    setVModelo('');
    setVAnio('2025');
    setVArea('');
    setVCombustible('Gasolina');
    setVEstado('ACTIVO');
    setVNotas('');
    setVError('');
    setVehModalOpen(true);
  };

  const openEditVehicle = (v: FleetVehicle) => {
    setEditingVehicle(v);
    setVPlacas(v.placas);
    setVNombre(v.nombre);
    setVMarca(v.marca);
    setVModelo(v.modelo);
    setVAnio(String(v.anio));
    setVArea(v.area);
    setVCombustible(v.combustible);
    setVEstado(v.estado);
    setVNotas(v.notas);
    setVError('');
    setVehModalOpen(true);
  };

  const handleSubmitVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    setVError('');
    try {
      const payload = {
        placas: normalizePlate(vPlacas),
        nombre: vNombre.trim(),
        marca: vMarca.trim(),
        modelo: vModelo.trim(),
        anio: Number(vAnio),
        area: vArea.trim() || 'Operaciones',
        combustible: vCombustible,
        estado: vEstado,
        notas: vNotas.trim(),
      };
      validateVehicleInput(payload, vehicles, editingVehicle?.id);
      const id = editingVehicle?.id || `VEH-${Date.now().toString().slice(-4)}`;
      onSaveVehicle({ id, ...payload }, Boolean(editingVehicle));
      setVehModalOpen(false);
    } catch (err) {
      setVError(err instanceof Error ? err.message : 'Error al validar vehículo.');
    }
  };

  const openNewTrip = () => {
    if (!canLogTripsAndFuel) return;
    setEditingTrip(null);
    setTVehId(selectedVehicleId !== 'ALL' ? selectedVehicleId : vehicles[0]?.id || '');
    setTInicio(getLocalDateTimeValue(-90));
    setTFin(getLocalDateTimeValue(0));
    setTConductor(activeOperatorName || '');
    setTOdoInicio('');
    setTOdoFin('');
    setTMotivo('');
    setTRuta('');
    setTObs('');
    setTError('');
    setTripModalOpen(true);
  };

  const openEditTrip = (t: VehicleTrip) => {
    if (!canEditExistingRecords) return;
    setEditingTrip(t);
    setTVehId(t.vehicleId);
    setTInicio(t.inicio);
    setTFin(t.fin);
    setTConductor(t.conductor);
    setTOdoInicio(String(t.odoInicio));
    setTOdoFin(String(t.odoFin));
    setTMotivo(t.motivo);
    setTRuta(t.ruta);
    setTObs(t.observaciones);
    setTError('');
    setTripModalOpen(true);
  };

  const handleSubmitTrip = (e: React.FormEvent) => {
    e.preventDefault();
    setTError('');
    try {
      const payload = {
        vehicleId: tVehId,
        inicio: tInicio,
        fin: tFin,
        conductor: tConductor.trim(),
        odoInicio: Number(tOdoInicio),
        odoFin: Number(tOdoFin),
        motivo: tMotivo.trim() || 'Traslado operativo',
        ruta: tRuta.trim() || 'Oficina — Puerto',
        observaciones: tObs.trim(),
      };
      const km = validateTripInput(payload, trips, fills, editingTrip?.id);
      const id = editingTrip?.id || `TRP-${Date.now().toString().slice(-4)}`;
      onSaveTrip({ id, ...payload, km }, Boolean(editingTrip));
      setTripModalOpen(false);
    } catch (err) {
      setTError(err instanceof Error ? err.message : 'Error al validar recorrido.');
    }
  };

  const openNewFill = () => {
    if (!canLogTripsAndFuel) return;
    setEditingFill(null);
    setFVehId(selectedVehicleId !== 'ALL' ? selectedVehicleId : vehicles[0]?.id || '');
    setFFecha(getLocalDateTimeValue(0));
    setFOdo('');
    setFLitros('');
    setFImporte('');
    setFMoneda('MXN');
    setFEstacion('');
    setFTicket('');
    setFConductor(activeOperatorName || '');
    setFObs('');
    setFError('');
    setFillModalOpen(true);
  };

  const openEditFill = (f: FuelFill) => {
    if (!canEditExistingRecords) return;
    setEditingFill(f);
    setFVehId(f.vehicleId);
    setFFecha(f.fecha);
    setFOdo(String(f.odometro));
    setFLitros(String(f.litros));
    setFImporte(String(f.importe));
    setFMoneda(f.moneda);
    setFEstacion(f.estacion);
    setFTicket(f.ticket);
    setFConductor(f.conductor);
    setFObs(f.observaciones);
    setFError('');
    setFillModalOpen(true);
  };

  const handleSubmitFill = (e: React.FormEvent) => {
    e.preventDefault();
    setFError('');
    try {
      const payload = {
        vehicleId: fVehId,
        fecha: fFecha,
        odometro: Number(fOdo),
        litros: Number(fLitros),
        importe: Number(fImporte),
        moneda: fMoneda,
        estacion: fEstacion.trim(),
        ticket: fTicket.trim(),
        conductor: fConductor.trim(),
        observaciones: fObs.trim(),
      };
      validateFuelFillInput(payload, trips, fills, editingFill?.id);
      const id = editingFill?.id || `FIL-${Date.now().toString().slice(-4)}`;
      onSaveFill({ id, ...payload }, Boolean(editingFill));
      setFillModalOpen(false);
    } catch (err) {
      setFError(err instanceof Error ? err.message : 'Error al validar recarga.');
    }
  };

  const handleDownloadPdf = () => {
    const label = selectedMonth ? `Periodo ${selectedMonth}` : 'Historial completo';
    const blob = buildFuelReportPdfBlob(report, label);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ISS-Control-Combustible-${selectedMonth || 'historico'}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const previewPricePerLiter =
    Number(fLitros) > 0 && Number(fImporte) > 0
      ? vehRound(Number(fImporte) / Number(fLitros), 2)
      : null;

  return (
    <div className="mx-auto w-full max-w-[1840px] px-5 py-10 sm:px-8 lg:px-12 xl:px-14">
      {/* Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-lg">
          <p className="text-[12.5px] font-medium text-[#6e6e73]">Flota Terrestre · Control ISS-VEH</p>
          <h1 className="mt-1 font-display text-[32px] font-semibold tracking-[-0.025em] text-[#1d1d1f]">
            Control Vehicular y Combustible
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[#6e6e73]">
            Registro cronológico de recorridos, recargas parciales con validación de odómetro y reporte PDF.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          {isAdminAccount && (onSyncSheets || onOpenSheetsConfig) && (
            <button
              type="button"
              disabled={isSyncingSheets}
              onClick={() => {
                if (hasSheetsLinked && onSyncSheets) {
                  onSyncSheets();
                } else {
                  onOpenSheetsConfig?.();
                }
              }}
              title={fuelSheetLabel ? `Pestaña actual: ${fuelSheetLabel}` : 'Sincronizar combustible desde Google Sheets'}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#1d1d1f] whitespace-nowrap shrink-0 hover:bg-[#f5f5f7] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#0071e3] ${isSyncingSheets ? 'animate-spin' : ''}`} />
              {isSyncingSheets ? 'Leyendo Sheets…' : 'Traer de Sheets'}
            </button>
          )}
          {canLogTripsAndFuel && (
            <>
              <button
                type="button"
                onClick={openNewTrip}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-3.5 py-2 text-[12.5px] font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#0077ed]"
              >
                <Route className="h-3.5 w-3.5" />
                Registrar uso
              </button>
              <button
                type="button"
                onClick={openNewFill}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 py-2 text-[12.5px] font-medium text-white whitespace-nowrap shrink-0 hover:bg-black"
              >
                <Fuel className="h-3.5 w-3.5" />
                Registrar recarga
              </button>
            </>
          )}
          {canManageVehicles && (
            <button
              type="button"
              onClick={openNewVehicle}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#1d1d1f] whitespace-nowrap shrink-0 hover:bg-[#f5f5f7]"
            >
              <Plus className="h-3.5 w-3.5" />
              Vehículo
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#0071e3] whitespace-nowrap shrink-0 hover:bg-[#f5f5f7]"
          >
            <Download className="h-3.5 w-3.5" />
            Reporte PDF
          </button>
        </div>
      </div>

      {/* Filters & Methodology Notice */}
      <div className="mt-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#e8e8ed] pt-5">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(e.target.value)}
            aria-label="Filtrar por vehículo"
            className="rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2 text-[13.5px] text-[#1d1d1f]"
          >
            <option value="ALL">Todos los vehículos ({vehicles.length})</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre} ({v.placas})
              </option>
            ))}
          </select>

          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Filtrar por mes"
            className="rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2 font-mono-num text-[13.5px] text-[#1d1d1f]"
          />

          {selectedMonth && (
            <button
              type="button"
              onClick={() => setSelectedMonth('')}
              className="text-[12.5px] font-medium text-[#0071e3] hover:underline"
            >
              Ver todo el historial
            </button>
          )}
        </div>

        <p className="text-[12.5px] text-[#6e6e73]">
          Metodología de recargas parciales: rendimiento estimado = km recorridos / litros cargados.
        </p>
      </div>

      {/* 4 Hairline KPIs */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-[#e8e8ed] border-y border-[#e8e8ed] py-6">
        <div className="pr-4 py-2 lg:py-0 lg:pr-6">
          <p className="text-[12px] font-medium text-[#6e6e73]">Kilómetros de uso</p>
          <p className="mt-1.5 font-mono-num text-[28px] font-semibold text-[#1d1d1f]">
            {report.totalKm.toLocaleString('es-MX')} <span className="text-[15px] font-normal text-[#6e6e73]">km</span>
          </p>
          <p className="mt-1 text-[12.5px] text-[#6e6e73] tabular-nums">{report.filteredTrips.length} recorridos</p>
        </div>

        <div className="pl-4 sm:pl-0 lg:pl-6 pr-4 py-2 lg:py-0 lg:pr-6">
          <p className="text-[12px] font-medium text-[#6e6e73]">Litros cargados</p>
          <p className="mt-1.5 font-mono-num text-[28px] font-semibold text-[#1d1d1f]">
            {report.totalLitros.toLocaleString('es-MX', { minimumFractionDigits: 1 })}{' '}
            <span className="text-[15px] font-normal text-[#6e6e73]">L</span>
          </p>
          <p className="mt-1 text-[12.5px] text-[#6e6e73] tabular-nums">{report.filteredFills.length} recargas</p>
        </div>

        <div className="pr-4 py-2 lg:py-0 lg:px-6">
          <p className="text-[12px] font-medium text-[#6e6e73]">Importe de recargas</p>
          <p className="mt-1.5 font-mono-num text-[24px] font-semibold text-[#1d1d1f]">
            MXN ${report.importeByCurrency.MXN.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
          </p>
          {report.importeByCurrency.USD > 0 ? (
            <p className="mt-1 font-mono-num text-[12.5px] text-[#0071e3]">
              + USD ${report.importeByCurrency.USD.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
            </p>
          ) : (
            <p className="mt-1 text-[12.5px] text-[#6e6e73]">MXN y USD separados</p>
          )}
        </div>

        <div className="pl-4 sm:pl-0 lg:pl-6 py-2 lg:py-0">
          <p className="text-[12px] font-medium text-[#6e6e73]">Rendimiento estimado</p>
          <p className="mt-1.5 font-mono-num text-[28px] font-semibold text-[#1d1d1f]">
            {report.rendimientoEstimado !== null ? `${report.rendimientoEstimado}` : '—'}{' '}
            {report.rendimientoEstimado !== null && (
              <span className="text-[15px] font-normal text-[#6e6e73]">km/L</span>
            )}
          </p>
          <p className="mt-1 text-[12.5px] text-[#6e6e73]">Consistencia de odómetro activa</p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="mt-7 inline-flex flex-wrap rounded-xl bg-[#f5f5f7] p-1">
        {(
          [
            { id: 'usos', label: `Usos y recorridos (${report.filteredTrips.length})` },
            { id: 'recargas', label: `Recargas y comprobantes (${report.filteredFills.length})` },
            { id: 'resumen', label: 'Resumen por vehículo' },
            { id: 'vehiculos', label: `Vehículos (${vehicles.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`rounded-lg px-4 py-1.5 text-[13px] font-medium transition-colors ${
              activeTab === t.id
                ? 'bg-white text-[#1d1d1f] shadow-xs'
                : 'text-[#6e6e73] hover:text-[#1d1d1f]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="mt-5 overflow-x-auto rounded-2xl border border-[#e8e8ed] bg-white">
        {activeTab === 'usos' && (
          <table className="w-full min-w-[780px] text-left text-[13.5px]">
            <thead className="border-b border-[#e8e8ed] bg-[#f5f5f7]/60 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#6e6e73]">
              <tr>
                <th className="px-5 py-3.5">Vehículo</th>
                <th className="px-5 py-3.5">Horario</th>
                <th className="px-5 py-3.5">Conductor</th>
                <th className="px-5 py-3.5">Ruta y motivo</th>
                <th className="px-5 py-3.5 text-right">Odómetro</th>
                <th className="px-5 py-3.5 text-right">Distancia</th>
                {canEditExistingRecords && <th className="px-5 py-3.5 text-right">Acción</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e8ed]">
              {report.filteredTrips.map((trip) => {
                const v = vehicleNameMap.get(trip.vehicleId);
                return (
                  <tr key={trip.id} className="hover:bg-[#fbfbfd]">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#1d1d1f]">{v?.nombre || trip.vehicleId}</p>
                      <p className="font-mono-num text-[12px] text-[#86868b]">{v?.placas}</p>
                    </td>
                    <td className="px-5 py-3.5 font-mono-num text-[12.5px] text-[#1d1d1f]">
                      <p>{trip.inicio.replace('T', ' ')}</p>
                      <p className="text-[#86868b]">a {trip.fin.replace('T', ' ').slice(11)}</p>
                    </td>
                    <td className="px-5 py-3.5 text-[#1d1d1f]">{trip.conductor}</td>
                    <td className="px-5 py-3.5">
                      <p className="text-[#1d1d1f]">{trip.ruta}</p>
                      <p className="text-[12px] text-[#6e6e73]">{trip.motivo}</p>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-[12.5px] text-[#6e6e73]">
                      {trip.odoInicio.toLocaleString('es-MX')} → {trip.odoFin.toLocaleString('es-MX')}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num font-semibold text-[#1d1d1f]">
                      {trip.km} km
                    </td>
                    {canEditExistingRecords && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditTrip(trip)}
                          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0071e3] hover:underline"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Editar
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {report.filteredTrips.length === 0 && (
                <tr>
                  <td colSpan={canEditExistingRecords ? 7 : 6} className="px-5 py-10 text-center text-[#6e6e73]">
                    No hay usos registrados en este periodo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'recargas' && (
          <table className="w-full min-w-[780px] text-left text-[13.5px]">
            <thead className="border-b border-[#e8e8ed] bg-[#f5f5f7]/60 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#6e6e73]">
              <tr>
                <th className="px-5 py-3.5">Vehículo</th>
                <th className="px-5 py-3.5">Fecha</th>
                <th className="px-5 py-3.5">Estación / Ticket</th>
                <th className="px-5 py-3.5 text-right">Odómetro</th>
                <th className="px-5 py-3.5 text-right">Litros</th>
                <th className="px-5 py-3.5 text-right">Precio / L</th>
                <th className="px-5 py-3.5 text-right">Importe</th>
                {canEditExistingRecords && <th className="px-5 py-3.5 text-right">Acción</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e8ed]">
              {report.filteredFills.map((fill) => {
                const v = vehicleNameMap.get(fill.vehicleId);
                const pricePerL = fill.litros > 0 ? vehRound(fill.importe / fill.litros, 2) : 0;
                return (
                  <tr key={fill.id} className="hover:bg-[#fbfbfd]">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#1d1d1f]">{v?.nombre || fill.vehicleId}</p>
                      <p className="font-mono-num text-[12px] text-[#86868b]">{v?.placas}</p>
                    </td>
                    <td className="px-5 py-3.5 font-mono-num text-[12.5px] text-[#1d1d1f]">
                      {fill.fecha.replace('T', ' ')}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-[#1d1d1f]">{fill.estacion}</p>
                      <p className="font-mono-num text-[12px] text-[#6e6e73]">
                        Ticket: {fill.ticket || 'Sin folio'} · {fill.conductor}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-[12.5px] text-[#6e6e73]">
                      {fill.odometro.toLocaleString('es-MX')} km
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-[#1d1d1f]">
                      {fill.litros.toFixed(2)} L
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num text-[#6e6e73]">
                      ${pricePerL.toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-num font-semibold text-[#1d1d1f]">
                      {fill.moneda} ${fill.importe.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                    </td>
                    {canEditExistingRecords && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditFill(fill)}
                          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0071e3] hover:underline"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Editar
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {report.filteredFills.length === 0 && (
                <tr>
                  <td colSpan={canEditExistingRecords ? 8 : 7} className="px-5 py-10 text-center text-[#6e6e73]">
                    No hay recargas de combustible registradas en este periodo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'resumen' && (
          <table className="w-full min-w-[680px] text-left text-[13.5px]">
            <thead className="border-b border-[#e8e8ed] bg-[#f5f5f7]/60 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#6e6e73]">
              <tr>
                <th className="px-5 py-3.5">Vehículo</th>
                <th className="px-5 py-3.5">Área</th>
                <th className="px-5 py-3.5 text-right">Km recorridos</th>
                <th className="px-5 py-3.5 text-right">Litros</th>
                <th className="px-5 py-3.5 text-right">Importe MXN</th>
                <th className="px-5 py-3.5 text-right">Importe USD</th>
                <th className="px-5 py-3.5 text-right">Rendimiento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e8ed]">
              {report.byVehicle.map((row) => (
                <tr key={row.vehicle.id} className="hover:bg-[#fbfbfd]">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-[#1d1d1f]">{row.vehicle.nombre}</p>
                    <p className="font-mono-num text-[12px] text-[#86868b]">{row.vehicle.placas}</p>
                  </td>
                  <td className="px-5 py-3.5 text-[#6e6e73]">{row.vehicle.area}</td>
                  <td className="px-5 py-3.5 text-right font-mono-num text-[#1d1d1f]">
                    {row.km.toLocaleString('es-MX')} km
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono-num text-[#1d1d1f]">
                    {row.litros.toFixed(2)} L
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono-num text-[#1d1d1f]">
                    ${row.importeByCurrency.MXN.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono-num text-[#1d1d1f]">
                    ${row.importeByCurrency.USD.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono-num font-semibold text-[#1d1d1f]">
                    {row.rendimiento !== null ? `${row.rendimiento} km/L` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === 'vehiculos' && (
          <table className="w-full min-w-[680px] text-left text-[13.5px]">
            <thead className="border-b border-[#e8e8ed] bg-[#f5f5f7]/60 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#6e6e73]">
              <tr>
                <th className="px-5 py-3.5">Unidad</th>
                <th className="px-5 py-3.5">Placas</th>
                <th className="px-5 py-3.5">Marca / Modelo</th>
                <th className="px-5 py-3.5">Área / Combustible</th>
                <th className="px-5 py-3.5">Estatus</th>
                {canManageVehicles && <th className="px-5 py-3.5 text-right">Acción</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e8ed]">
              {vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-[#fbfbfd]">
                  <td className="px-5 py-3.5 font-medium text-[#1d1d1f]">
                    <span className="inline-flex items-center gap-2">
                      <Truck className="h-4 w-4 text-[#86868b]" />
                      {v.nombre}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 font-mono-num text-[#1d1d1f]">{v.placas}</td>
                  <td className="px-5 py-3.5 text-[#6e6e73]">
                    {v.marca} {v.modelo} ({v.anio})
                  </td>
                  <td className="px-5 py-3.5 text-[#6e6e73]">
                    {v.area} · {v.combustible}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`font-medium ${
                        v.estado === 'ACTIVO' ? 'text-[#15803d]' : 'text-[#86868b]'
                      }`}
                    >
                      {v.estado}
                    </span>
                  </td>
                  {canManageVehicles && (
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditVehicle(v)}
                        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0071e3] hover:underline"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Editar
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal: Vehicle */}
      <Modal
        open={vehModalOpen}
        onClose={() => setVehModalOpen(false)}
        title={editingVehicle ? 'Editar vehículo' : 'Agregar vehículo a flota'}
        subtitle="Las placas deben ser únicas en el catálogo."
      >
        <form onSubmit={handleSubmitVehicle} className="space-y-4">
          {vError && (
            <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">{vError}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Placas *</span>
              <input
                type="text"
                required
                value={vPlacas}
                onChange={(e) => setVPlacas(e.target.value)}
                placeholder="Ej. VER-512-B"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px] uppercase"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Nombre de unidad *</span>
              <input
                type="text"
                required
                value={vNombre}
                onChange={(e) => setVNombre(e.target.value)}
                placeholder="Ej. Hilux Veracruz 04"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Marca *</span>
              <input
                type="text"
                required
                value={vMarca}
                onChange={(e) => setVMarca(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Modelo *</span>
              <input
                type="text"
                required
                value={vModelo}
                onChange={(e) => setVModelo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Año *</span>
              <input
                type="number"
                required
                value={vAnio}
                onChange={(e) => setVAnio(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Combustible</span>
              <select
                value={vCombustible}
                onChange={(e) => setVCombustible(e.target.value as 'Gasolina' | 'Diésel' | 'Híbrido')}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                <option value="Gasolina">Gasolina</option>
                <option value="Diésel">Diésel</option>
                <option value="Híbrido">Híbrido</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Puerto / Área</span>
              <input
                type="text"
                value={vArea}
                onChange={(e) => setVArea(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Estatus</span>
              <select
                value={vEstado}
                onChange={(e) => setVEstado(e.target.value as VehicleStatus)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                <option value="ACTIVO">ACTIVO</option>
                <option value="INACTIVO">INACTIVO</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setVehModalOpen(false)} className="rounded-full px-4 py-2 text-[13.5px] text-[#6e6e73]">
              Cancelar
            </button>
            <button type="submit" className="rounded-full bg-[#0071e3] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#0077ed]">
              Guardar vehículo
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Trip */}
      <Modal
        open={tripModalOpen}
        onClose={() => setTripModalOpen(false)}
        title={editingTrip ? 'Editar recorrido' : 'Registrar uso de vehículo'}
        subtitle="Valida traslapes de horario y secuencia cronológica de odómetro."
      >
        <form onSubmit={handleSubmitTrip} className="space-y-4">
          {tError && (
            <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">{tError}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">Vehículo *</span>
              <select
                value={tVehId}
                onChange={(e) => setTVehId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre} ({v.placas})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Inicio *</span>
              <input
                type="datetime-local"
                required
                value={tInicio}
                onChange={(e) => setTInicio(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Fin *</span>
              <input
                type="datetime-local"
                required
                value={tFin}
                onChange={(e) => setTFin(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Odómetro inicial (km) *</span>
              <input
                type="number"
                required
                step="0.1"
                value={tOdoInicio}
                onChange={(e) => setTOdoInicio(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Odómetro final (km) *</span>
              <input
                type="number"
                required
                step="0.1"
                value={tOdoFin}
                onChange={(e) => setTOdoFin(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Conductor *</span>
              <input
                type="text"
                required
                value={tConductor}
                onChange={(e) => setTConductor(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Ruta</span>
              <input
                type="text"
                value={tRuta}
                onChange={(e) => setTRuta(e.target.value)}
                placeholder="Ej. Oficina — Terminal Pajaritos"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">Motivo operativo</span>
              <input
                type="text"
                value={tMotivo}
                onChange={(e) => setTMotivo(e.target.value)}
                placeholder="Ej. Abordaje de buque y entrega de documentación"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setTripModalOpen(false)} className="rounded-full px-4 py-2 text-[13.5px] text-[#6e6e73]">
              Cancelar
            </button>
            <button type="submit" className="rounded-full bg-[#0071e3] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#0077ed]">
              Guardar uso
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Fuel Fill */}
      <Modal
        open={fillModalOpen}
        onClose={() => setFillModalOpen(false)}
        title={editingFill ? 'Editar recarga de combustible' : 'Registrar recarga de combustible'}
        subtitle="Valida ticket único por fecha y consistencia cronológica del odómetro."
      >
        <form onSubmit={handleSubmitFill} className="space-y-4">
          {fError && (
            <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">{fError}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">Vehículo *</span>
              <select
                value={fVehId}
                onChange={(e) => setFVehId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre} ({v.placas})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Fecha y hora *</span>
              <input
                type="datetime-local"
                required
                value={fFecha}
                onChange={(e) => setFFecha(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Odómetro (km) *</span>
              <input
                type="number"
                required
                step="0.1"
                value={fOdo}
                onChange={(e) => setFOdo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Litros cargados *</span>
              <input
                type="number"
                required
                step="0.01"
                value={fLitros}
                onChange={(e) => setFLitros(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block col-span-2">
                <span className="text-[12px] font-medium text-[#6e6e73]">Importe *</span>
                <input
                  type="number"
                  required
                  step="0.01"
                  value={fImporte}
                  onChange={(e) => setFImporte(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">Divisa</span>
                <select
                  value={fMoneda}
                  onChange={(e) => setFMoneda(e.target.value as CurrencyCode)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-2.5 py-2 text-[13.5px]"
                >
                  <option value="MXN">MXN</option>
                  <option value="USD">USD</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Estación de servicio *</span>
              <input
                type="text"
                required
                value={fEstacion}
                onChange={(e) => setFEstacion(e.target.value)}
                placeholder="Ej. Pemex Pajaritos"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[#6e6e73]">Folio / Ticket</span>
              <input
                type="text"
                value={fTicket}
                onChange={(e) => setFTicket(e.target.value)}
                placeholder="Ej. TK-90142"
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-mono-num text-[13.5px]"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[12px] font-medium text-[#6e6e73]">Conductor *</span>
              <input
                type="text"
                required
                value={fConductor}
                onChange={(e) => setFConductor(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
              />
            </label>
          </div>

          {previewPricePerLiter !== null && (
            <p className="rounded-xl bg-[#f5f5f7] px-4 py-2.5 font-mono-num text-[12.5px] text-[#1d1d1f]">
              Precio calculado por litro: {fMoneda} ${previewPricePerLiter.toFixed(2)} / L
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setFillModalOpen(false)} className="rounded-full px-4 py-2 text-[13.5px] text-[#6e6e73]">
              Cancelar
            </button>
            <button type="submit" className="rounded-full bg-[#1d1d1f] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-black">
              Guardar recarga
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
