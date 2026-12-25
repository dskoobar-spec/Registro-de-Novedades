import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFinanceServiceMetrics,
  computeMonthlyRevenue,
  validateAnnulReason,
  validateFinanceMovementInput,
  validateFinanceServiceInput,
} from './finance.ts';
import type { FinanceMovement, FinanceService } from '../types/iss.ts';

const sampleService: FinanceService = {
  id: 'FIN-2612-01',
  creado: '2026-12-01',
  tipo: 'Charter Agent',
  buque: 'MT PIS BALI',
  puerto: 'Coatzacoalcos',
  cliente: 'Trafigura Maritime',
  job: 'JOB-261201',
  moneda: 'USD',
  venta: 58000,
  honorarios: 11600,
  estado: 'EN CURSO',
  notas: 'Escala de descarga de producto limpio',
  ivaVenta: '16',
  anticipoInicial: 25000,
  estadoAnticipoInicial: 'ACTIVO',
  notaAnticipoInicial: 'Transferencia inicial confirmada',
  margenSubagente: 1500,
};

test('computeFinanceServiceMetrics enforces SIMPLE-2026.11 exact formulas without converting currencies', () => {
  const movements: FinanceMovement[] = [
    {
      id: 'MOV-1',
      serviceId: 'FIN-2612-01',
      fecha: '2026-12-02',
      clase: 'PAGO_PROVEEDOR',
      concepto: 'Remolcadores y pilotaje',
      contraparte: 'Boluda México',
      monto: 18000,
      moneda: 'USD',
      referencia: 'TRF-882',
      observaciones: '',
      registrado: '2026-12-02T10:00:00',
      estado: 'ACTIVO',
      ivaCosto: '16',
      categoriaContraparte: 'PROVEEDOR',
    },
    {
      id: 'MOV-2',
      serviceId: 'FIN-2612-01',
      fecha: '2026-12-02',
      clase: 'PAGO_SUBAGENTE',
      concepto: 'Comisión subagencia local',
      contraparte: 'Agencia Coatzacoalcos',
      monto: 1000,
      moneda: 'USD',
      referencia: 'TRF-890',
      observaciones: '',
      registrado: '2026-12-02T11:00:00',
      estado: 'ACTIVO',
      ivaCosto: '0',
      categoriaContraparte: 'SUBAGENTE',
    },
    {
      id: 'MOV-ANUL',
      serviceId: 'FIN-2612-01',
      fecha: '2026-12-02',
      clase: 'COBRO_CLIENTE',
      concepto: 'Duplicado',
      contraparte: 'Trafigura Maritime',
      monto: 5000,
      moneda: 'USD',
      referencia: 'ERR-1',
      observaciones: 'Anulado por captura duplicada',
      registrado: '2026-12-02T12:00:00',
      estado: 'ANULADO',
      ivaCosto: '0',
      categoriaContraparte: 'CLIENTE',
    },
  ];

  const m = computeFinanceServiceMetrics(sampleService, movements);
  assert.equal(m.agencyFee, 11600);
  assert.equal(m.feeNeto, 10000); // 11600 / 1.16
  assert.equal(m.revenue, 8500); // 10000 - 1500
  assert.equal(m.presupuestoProveedor, 46400); // 58000 - 11600
  assert.equal(m.anticipos, 25000); // synthetic INI movement
  assert.equal(m.cobrado, 25000); // annulled movement excluded
  assert.equal(m.saldoCliente, 33000);
  assert.equal(m.saldoProveedor, 28400);
  assert.equal(m.saldoSubagente, 500);
  assert.equal(m.caja, 6000); // 25000 - 18000 - 1000
  assert.equal(m.movimientos.some((x) => x.id === 'INI:FIN-2612-01'), true);
});

test('validateFinanceServiceInput blocks honorarios > venta and currency change after money exists', () => {
  assert.throws(
    () =>
      validateFinanceServiceInput({
        tipo: 'Charter Agent',
        buque: 'TEST',
        puerto: 'Veracruz',
        cliente: 'Acme',
        moneda: 'USD',
        venta: 1000,
        honorarios: 1200,
        ivaVenta: '16',
        anticipoInicial: 0,
        margenSubagente: 0,
      }),
    /no pueden superar/i
  );

  const metrics = computeFinanceServiceMetrics(sampleService, []);
  assert.throws(
    () =>
      validateFinanceServiceInput(
        {
          tipo: 'Charter Agent',
          buque: sampleService.buque,
          puerto: sampleService.puerto,
          cliente: sampleService.cliente,
          moneda: 'MXN', // attempt change while INI advance active
          venta: sampleService.venta,
          honorarios: sampleService.honorarios,
          ivaVenta: sampleService.ivaVenta,
          anticipoInicial: sampleService.anticipoInicial,
          margenSubagente: sampleService.margenSubagente,
        },
        sampleService,
        metrics
      ),
    /cambiar la moneda/i
  );
});

test('validateFinanceMovementInput & validateAnnulReason enforce currency match and >=5 char reason', () => {
  assert.throws(
    () =>
      validateFinanceMovementInput({
        serviceId: 'FIN-1',
        fecha: '2026-12-02',
        clase: 'OTRO_GASTO',
        concepto: '',
        contraparte: 'X',
        monto: 100,
        moneda: 'USD',
        serviceCurrency: 'USD',
      }),
    /concepto/i
  );

  assert.throws(() => validateAnnulReason('err'), /5 caracteres/i);
  assert.equal(validateAnnulReason('  Error de referencia bancaria  '), 'Error de referencia bancaria');
});

test('computeMonthlyRevenue keeps USD and MXN strictly separated', () => {
  const sMxn: FinanceService = {
    ...sampleService,
    id: 'FIN-2612-02',
    tipo: 'Husbandry Agent',
    moneda: 'MXN',
    venta: 120000,
    honorarios: 23200,
    ivaVenta: '16',
    margenSubagente: 0,
  };
  const rev = computeMonthlyRevenue([sampleService, sMxn], [], '2026-12');
  assert.equal(rev.charter.USD.revenue, 8500);
  assert.equal(rev.charter.MXN.revenue, 0);
  assert.equal(rev.husbandry.MXN.revenue, 20000);
  assert.equal(rev.general.USD.revenue, 8500);
  assert.equal(rev.general.MXN.revenue, 20000);
});
