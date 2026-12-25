import type { CurrencyCode, FleetVehicle, FuelFill, VehicleTrip } from '../types/iss.ts';

export function vehRound(v: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((v + Number.EPSILON) * factor) / factor;
}

export function normalizePlate(placas: string): string {
  return String(placas || '').trim().toUpperCase().replace(/\s+/g, '-');
}

export function validateVehicleInput(
  input: Omit<FleetVehicle, 'id'>,
  existingVehicles: FleetVehicle[],
  editingId?: string
): void {
  const plates = normalizePlate(input.placas);
  if (!plates) throw new Error('Indica las placas del vehículo.');
  if (!input.nombre.trim()) throw new Error('Indica el nombre o identificador de la unidad.');
  if (!input.marca.trim() || !input.modelo.trim()) {
    throw new Error('Indica la marca y modelo del vehículo.');
  }
  const maxYear = new Date().getFullYear() + 2;
  if (!Number.isInteger(input.anio) || input.anio < 1950 || input.anio > maxYear) {
    throw new Error(`El año debe estar entre 1950 y ${maxYear}.`);
  }
  const duplicate = existingVehicles.find(
    (v) => v.id !== editingId && normalizePlate(v.placas) === plates
  );
  if (duplicate) {
    throw new Error(`Ya existe un vehículo registrado con las placas ${plates}.`);
  }
}

interface OdometerPoint {
  ts: number;
  odo: number;
  label: string;
}

/**
 * Enforces chronological odometer monotonicity across ALL trips and fuel fills
 * for the target vehicle (exact ISS-VEH-1 rule).
 */
export function assertChronologicalOdometer(
  vehicleId: string,
  trips: VehicleTrip[],
  fills: FuelFill[]
): void {
  const points: OdometerPoint[] = [];

  for (const t of trips) {
    if (t.vehicleId !== vehicleId) continue;
    const startTs = new Date(t.inicio).getTime();
    const endTs = new Date(t.fin).getTime();
    if (Number.isFinite(startTs)) {
      points.push({ ts: startTs, odo: t.odoInicio, label: `Inicio viaje ${t.inicio.replace('T', ' ')}` });
    }
    if (Number.isFinite(endTs)) {
      points.push({ ts: endTs, odo: t.odoFin, label: `Fin viaje ${t.fin.replace('T', ' ')}` });
    }
  }

  for (const f of fills) {
    if (f.vehicleId !== vehicleId) continue;
    const ts = new Date(f.fecha).getTime();
    if (Number.isFinite(ts)) {
      points.push({ ts, odo: f.odometro, label: `Recarga ${f.fecha.replace('T', ' ')}` });
    }
  }

  points.sort((a, b) => a.ts - b.ts || a.odo - b.odo);

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (curr.odo < prev.odo) {
      throw new Error(
        `Odómetro inconsistente: ${curr.label} (${curr.odo.toLocaleString('es-MX')} km) es menor que ${prev.label} (${prev.odo.toLocaleString('es-MX')} km).`
      );
    }
  }
}

export function validateTripInput(
  input: Omit<VehicleTrip, 'id' | 'km'>,
  existingTrips: VehicleTrip[],
  existingFills: FuelFill[],
  editingId?: string
): number {
  if (!input.vehicleId) throw new Error('Selecciona un vehículo.');
  if (!input.inicio || !input.fin) throw new Error('Indica la fecha y hora de inicio y fin.');
  const startTs = new Date(input.inicio).getTime();
  const endTs = new Date(input.fin).getTime();
  if (!Number.isFinite(startTs) || !Number.isFinite(endTs)) {
    throw new Error('Las fechas de inicio o fin no son válidas.');
  }
  if (endTs <= startTs) {
    throw new Error('La fecha y hora de fin debe ser posterior al inicio.');
  }
  if (!input.conductor.trim()) throw new Error('Indica el conductor.');
  if (!Number.isFinite(input.odoInicio) || input.odoInicio < 0) {
    throw new Error('Indica un odómetro inicial válido.');
  }
  if (!Number.isFinite(input.odoFin) || input.odoFin < input.odoInicio) {
    throw new Error('El odómetro final no puede ser menor al odómetro inicial.');
  }

  // Overlap validation per vehicle: r.inicio < t.fin && r.fin > t.inicio
  const overlap = existingTrips.find((t) => {
    if (t.id === editingId || t.vehicleId !== input.vehicleId) return false;
    const tStart = new Date(t.inicio).getTime();
    const tEnd = new Date(t.fin).getTime();
    return startTs < tEnd && endTs > tStart;
  });
  if (overlap) {
    throw new Error(
      `El horario se empalma con otro recorrido registrado (${overlap.inicio.replace('T', ' ')} a ${overlap.fin.replace('T', ' ')}).`
    );
  }

  const km = vehRound(input.odoFin - input.odoInicio, 1);
  const candidate: VehicleTrip = { ...input, id: editingId || '__NEW__', km };
  const nextTrips = [
    ...existingTrips.filter((t) => t.id !== editingId),
    candidate,
  ];
  assertChronologicalOdometer(input.vehicleId, nextTrips, existingFills);

  return km;
}

export function validateFuelFillInput(
  input: Omit<FuelFill, 'id'>,
  existingTrips: VehicleTrip[],
  existingFills: FuelFill[],
  editingId?: string
): void {
  if (!input.vehicleId) throw new Error('Selecciona un vehículo.');
  if (!input.fecha || !Number.isFinite(new Date(input.fecha).getTime())) {
    throw new Error('Indica una fecha y hora válida para la recarga.');
  }
  if (!Number.isFinite(input.odometro) || input.odometro < 0) {
    throw new Error('Indica una lectura de odómetro válida.');
  }
  if (!Number.isFinite(input.litros) || input.litros <= 0) {
    throw new Error('Los litros cargados deben ser mayores a cero.');
  }
  if (!Number.isFinite(input.importe) || input.importe <= 0) {
    throw new Error('El importe pagado debe ser mayor a cero.');
  }
  if (!input.estacion.trim()) throw new Error('Indica la estación de servicio.');
  if (!input.conductor.trim()) throw new Error('Indica el conductor.');

  const ticketNorm = input.ticket.trim().toUpperCase();
  if (ticketNorm) {
    const dup = existingFills.find(
      (f) =>
        f.id !== editingId &&
        f.vehicleId === input.vehicleId &&
        f.fecha.slice(0, 10) === input.fecha.slice(0, 10) &&
        f.ticket.trim().toUpperCase() === ticketNorm
    );
    if (dup) {
      throw new Error(`Ya existe una recarga con el ticket ${ticketNorm} para esta unidad en esa fecha.`);
    }
  }

  const candidate: FuelFill = { ...input, id: editingId || '__NEW__' };
  const nextFills = [
    ...existingFills.filter((f) => f.id !== editingId),
    candidate,
  ];
  assertChronologicalOdometer(input.vehicleId, existingTrips, nextFills);
}

export interface VehiclePeriodSummary {
  vehicle: FleetVehicle;
  km: number;
  litros: number;
  importeByCurrency: Record<CurrencyCode, number>;
  rendimiento: number | null;
  tripCount: number;
  fillCount: number;
}

export interface FleetFuelReport {
  month: string;
  totalKm: number;
  totalLitros: number;
  importeByCurrency: Record<CurrencyCode, number>;
  rendimientoEstimado: number | null;
  filteredTrips: VehicleTrip[];
  filteredFills: FuelFill[];
  byVehicle: VehiclePeriodSummary[];
}

export function computeFleetFuelReport(
  vehicles: FleetVehicle[],
  trips: VehicleTrip[],
  fills: FuelFill[],
  month: string, // YYYY-MM or 'ALL'
  vehicleIdFilter = 'ALL'
): FleetFuelReport {
  const matchMonth = (iso: string) => month === 'ALL' || iso.startsWith(month);
  const matchVehicle = (vId: string) => vehicleIdFilter === 'ALL' || vId === vehicleIdFilter;

  const filteredTrips = trips
    .filter((t) => matchMonth(t.inicio) && matchVehicle(t.vehicleId))
    .sort((a, b) => b.inicio.localeCompare(a.inicio));

  const filteredFills = fills
    .filter((f) => matchMonth(f.fecha) && matchVehicle(f.vehicleId))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  const totalKm = vehRound(filteredTrips.reduce((acc, t) => acc + t.km, 0), 1);
  const totalLitros = vehRound(filteredFills.reduce((acc, f) => acc + f.litros, 0), 2);
  const importeByCurrency: Record<CurrencyCode, number> = { MXN: 0, USD: 0 };
  for (const f of filteredFills) {
    importeByCurrency[f.moneda] = vehRound(importeByCurrency[f.moneda] + f.importe, 2);
  }

  const rendimientoEstimado = totalKm > 0 && totalLitros > 0 ? vehRound(totalKm / totalLitros, 2) : null;

  const relevantVehicles =
    vehicleIdFilter === 'ALL'
      ? vehicles
      : vehicles.filter((v) => v.id === vehicleIdFilter);

  const byVehicle: VehiclePeriodSummary[] = relevantVehicles.map((vehicle) => {
    const vTrips = filteredTrips.filter((t) => t.vehicleId === vehicle.id);
    const vFills = filteredFills.filter((f) => f.vehicleId === vehicle.id);
    const km = vehRound(vTrips.reduce((s, t) => s + t.km, 0), 1);
    const litros = vehRound(vFills.reduce((s, f) => s + f.litros, 0), 2);
    const imp: Record<CurrencyCode, number> = { MXN: 0, USD: 0 };
    for (const f of vFills) {
      imp[f.moneda] = vehRound(imp[f.moneda] + f.importe, 2);
    }
    return {
      vehicle,
      km,
      litros,
      importeByCurrency: imp,
      rendimiento: km > 0 && litros > 0 ? vehRound(km / litros, 2) : null,
      tripCount: vTrips.length,
      fillCount: vFills.length,
    };
  });

  return {
    month,
    totalKm,
    totalLitros,
    importeByCurrency,
    rendimientoEstimado,
    filteredTrips,
    filteredFills,
    byVehicle,
  };
}
