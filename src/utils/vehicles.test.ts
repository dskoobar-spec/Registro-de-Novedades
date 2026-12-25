import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFleetFuelReport,
  validateFuelFillInput,
  validateTripInput,
  validateVehicleInput,
} from './vehicles.ts';
import type { FleetVehicle, FuelFill, VehicleTrip } from '../types/iss.ts';

const vehicles: FleetVehicle[] = [
  {
    id: 'VEH-1',
    placas: 'VER-482-A',
    nombre: 'Hilux Operaciones 01',
    marca: 'Toyota',
    modelo: 'Hilux',
    anio: 2024,
    area: 'Operaciones Coatzacoalcos',
    combustible: 'Diésel',
    estado: 'ACTIVO',
    notas: '',
  },
];

const trips: VehicleTrip[] = [
  {
    id: 'TRP-1',
    vehicleId: 'VEH-1',
    inicio: '2026-12-01T08:00',
    fin: '2026-12-01T11:00',
    conductor: 'Carlos Méndez',
    odoInicio: 45100,
    odoFin: 45220,
    km: 120,
    motivo: 'Abordaje MT PIS BALI',
    ruta: 'Oficina — Pajaritos',
    observaciones: '',
  },
];

const fills: FuelFill[] = [
  {
    id: 'FIL-1',
    vehicleId: 'VEH-1',
    fecha: '2026-12-01T12:00',
    odometro: 45230,
    litros: 30,
    importe: 780,
    moneda: 'MXN',
    estacion: 'Pemex Pajaritos',
    ticket: 'TK-9001',
    conductor: 'Carlos Méndez',
    observaciones: '',
  },
];

test('validateVehicleInput rejects duplicate plates case-insensitively', () => {
  assert.throws(
    () =>
      validateVehicleInput(
        {
          placas: 'ver-482-a',
          nombre: 'Otra unidad',
          marca: 'Nissan',
          modelo: 'NP300',
          anio: 2024,
          area: 'Veracruz',
          combustible: 'Gasolina',
          estado: 'ACTIVO',
          notas: '',
        },
        vehicles
      ),
    /ya existe un vehículo/i
  );
});

test('validateTripInput blocks schedule overlap and chronological odometer regression', () => {
  // Schedule overlap
  assert.throws(
    () =>
      validateTripInput(
        {
          vehicleId: 'VEH-1',
          inicio: '2026-12-01T10:30',
          fin: '2026-12-01T12:30',
          conductor: 'Luis Gómez',
          odoInicio: 45220,
          odoFin: 45280,
          motivo: 'Traslado tripulación',
          ruta: 'Hotel — Puerto',
          observaciones: '',
        },
        trips,
        fills
      ),
    /empalma/i
  );

  // Odometer regression after fuel fill at 12:00 (45230 km)
  assert.throws(
    () =>
      validateTripInput(
        {
          vehicleId: 'VEH-1',
          inicio: '2026-12-01T14:00',
          fin: '2026-12-01T15:00',
          conductor: 'Luis Gómez',
          odoInicio: 45210, // lower than 45230 at 12:00!
          odoFin: 45260,
          motivo: 'Inspección muelle',
          ruta: 'Oficina — Muelle 5',
          observaciones: '',
        },
        trips,
        fills
      ),
    /odómetro inconsistente/i
  );
});

test('validateFuelFillInput rejects duplicate ticket on same day and odometer drop', () => {
  assert.throws(
    () =>
      validateFuelFillInput(
        {
          vehicleId: 'VEH-1',
          fecha: '2026-12-01T18:00',
          odometro: 45300,
          litros: 20,
          importe: 520,
          moneda: 'MXN',
          estacion: 'Pemex',
          ticket: 'tk-9001',
          conductor: 'Carlos Méndez',
          observaciones: '',
        },
        trips,
        fills
      ),
    /ya existe una recarga/i
  );

  assert.throws(
    () =>
      validateFuelFillInput(
        {
          vehicleId: 'VEH-1',
          fecha: '2026-12-02T09:00',
          odometro: 45200, // lower than 45230!
          litros: 25,
          importe: 650,
          moneda: 'MXN',
          estacion: 'BP',
          ticket: 'TK-9002',
          conductor: 'Carlos Méndez',
          observaciones: '',
        },
        trips,
        fills
      ),
    /odómetro inconsistente/i
  );
});

test('computeFleetFuelReport calculates partial-refill estimated km/L and separates currencies', () => {
  const report = computeFleetFuelReport(vehicles, trips, fills, '2026-12');
  assert.equal(report.totalKm, 120);
  assert.equal(report.totalLitros, 30);
  assert.equal(report.rendimientoEstimado, 4);
  assert.equal(report.importeByCurrency.MXN, 780);
  assert.equal(report.importeByCurrency.USD, 0);
});
