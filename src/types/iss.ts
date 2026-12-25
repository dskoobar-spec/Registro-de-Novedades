export type AppSection =
  | 'inicio'
  | 'operaciones'
  | 'requerimientos'
  | 'metricas'
  | 'combustible'
  | 'finanzas';

export type AgencyDivision = 'Charter Agent' | 'Husbandry Agent';

export type VesselStatus =
  | 'Nominado'
  | 'En tránsito'
  | 'Arribado'
  | 'Fondeado'
  | 'Atracado'
  | 'Zarpó';

export interface Vessel {
  id: string;
  division: AgencyDivision;
  buque: string;
  puerto: string;
  terminal: string;
  estatus: VesselStatus;
  operacion: string;
  cantidad: string;
  eta: string; // ISO or 'YYYY-MM-DD HH:mm' or 'TBC'
  etb: string;
  etd: string;
  job: string;
  daDesk: string;
  anticipo: string;
  imo: string;
  grt: string;
  loa: string;
  beam: string;
  sistemaActualizado: boolean;
  bitacora: string; // newline separated "[dd-MMM-yyyy HH:mm] ..."
  sheetRow?: number;
  pendingSheetsSync?: boolean;
}

export interface CharterTimingSummary {
  transito: string;
  espera: string;
  atraques: Array<{ label: string; duracion: string }>;
}

export interface VesselAlert {
  vesselId: string;
  buque: string;
  puerto: string;
  division: AgencyDivision;
  campo: 'ETA' | 'ETB' | 'ETD';
  valor: string;
  nivel: 'vencido' | 'proximo' | 'tbc';
  mensaje: string;
}

export type RequirementStatus = 'EN PROCESO' | 'FINALIZADO';

export interface Requirement {
  id: string;
  fecha: string; // YYYY-MM-DD HH:mm
  usuario: string;
  tipo: string;
  buque: string;
  puerto: string;
  asunto: string;
  requerimiento: string;
  observaciones: string; // newline separated "[dd-MM-yyyy HH:mm] ..."
  estatus: RequirementStatus;
  fechaFin: string;
  tiempoRespuesta: string;
  sheetRow?: number;
  pendingSheetsSync?: boolean;
}

export type CurrencyCode = 'USD' | 'MXN';
export type IvaRate = '16' | '0' | 'EXENTO';
export type FinanceServiceStatus = 'ABIERTO' | 'EN CURSO' | 'CERRADO';
export type FinanceMovementClass =
  | 'ANTICIPO_CLIENTE'
  | 'COBRO_CLIENTE'
  | 'PAGO_PROVEEDOR'
  | 'PAGO_SUBAGENTE'
  | 'OTRO_INGRESO'
  | 'OTRO_GASTO';

export type FinanceMovementStatus = 'ACTIVO' | 'ANULADO';

export interface FinanceService {
  id: string;
  creado: string; // YYYY-MM-DD
  tipo: AgencyDivision | '';
  buque: string;
  puerto: string;
  cliente: string;
  job: string;
  moneda: CurrencyCode;
  venta: number;
  honorarios: number;
  estado: FinanceServiceStatus;
  notas: string;
  ivaVenta: IvaRate;
  anticipoInicial: number;
  estadoAnticipoInicial: 'ACTIVO' | 'ANULADO';
  notaAnticipoInicial: string;
  margenSubagente: number;
}

export interface FinanceMovement {
  id: string;
  serviceId: string;
  fecha: string; // YYYY-MM-DD
  clase: FinanceMovementClass;
  concepto: string;
  contraparte: string;
  monto: number;
  moneda: CurrencyCode;
  referencia: string;
  observaciones: string;
  registrado: string; // ISO
  estado: FinanceMovementStatus;
  ivaCosto: IvaRate;
  categoriaContraparte: 'CLIENTE' | 'PROVEEDOR' | 'SUBAGENTE' | 'SIN_IDENTIFICAR' | '';
  esInicial?: boolean;
}

export interface FinanceServiceMetrics {
  service: FinanceService;
  agencyFee: number;
  feeNeto: number;
  margenSubagente: number;
  revenue: number;
  presupuestoProveedor: number;
  anticipos: number;
  cobrado: number;
  pagadoProveedor: number;
  pagadoSubagente: number;
  otrosIngresos: number;
  otrosGastos: number;
  pagosSinIdentificar: number;
  saldoCliente: number;
  aFavorCliente: number;
  saldoProveedor: number;
  aFavorProveedor: number;
  saldoSubagente: number;
  aFavorSubagente: number;
  caja: number;
  tieneDinero: boolean;
  movimientos: FinanceMovement[];
}

export type VehicleStatus = 'ACTIVO' | 'INACTIVO';

export interface FleetVehicle {
  id: string;
  placas: string;
  nombre: string;
  marca: string;
  modelo: string;
  anio: number;
  area: string;
  combustible: 'Gasolina' | 'Diésel' | 'Híbrido';
  estado: VehicleStatus;
  notas: string;
}

export interface VehicleTrip {
  id: string;
  vehicleId: string;
  inicio: string; // YYYY-MM-DDTHH:mm
  fin: string; // YYYY-MM-DDTHH:mm
  conductor: string;
  odoInicio: number;
  odoFin: number;
  km: number;
  motivo: string;
  ruta: string;
  observaciones: string;
}

export interface FuelFill {
  id: string;
  vehicleId: string;
  fecha: string; // YYYY-MM-DDTHH:mm
  odometro: number;
  litros: number;
  importe: number;
  moneda: CurrencyCode;
  estacion: string;
  ticket: string;
  conductor: string;
  observaciones: string;
}

export interface EmailThreadMessage {
  index: number;
  remitente: string;
  fecha: string;
  rol: 'original' | 'seguimiento' | 'ultimo';
  resumen: string;
  cambiosDetectados: string[];
}

export interface ParsedEmailDraft {
  tipo: string;
  temasSecundarios?: string[];
  buque: string;
  puerto: string;
  asunto: string;
  requerimiento: string;
  solicitudOriginal: string;
  cambiosPosteriores: string[];
  mensajesDetectados: number;
  hilo: EmailThreadMessage[];
  fecha: string;
  tripulantesOn?: number;
  tripulantesOff?: number;
  confianza: 'alta' | 'media';
  origenAnalisis?: 'local' | 'ia';
}

export type UserRole = 'public' | 'user' | 'admin';

export interface OperatorProfile {
  id: string;
  nombre: string;
  area: string;
  username: string;
  correo: string;
  activo: boolean;
  accessKey?: string;
}

export interface OperatorSession {
  operatorId: string;
  nombre: string;
  area: string;
  username: string;
  accessKey: string;
}

export interface SiteContentConfig {
  brandName: string;
  companyName: string;
  logoImage: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroImage: string;
  modulesTitle: string;
  modulesSubtitle: string;
  charterTag: string;
  charterTitle: string;
  charterDescription: string;
  charterImage: string;
  husbandryTag: string;
  husbandryTitle: string;
  husbandryDescription: string;
  husbandryImage: string;
  financeTag: string;
  financeTitle: string;
  financeDescription: string;
  footerTagline: string;
}

export interface SheetsSyncConfig {
  spreadsheetUrl: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  vesselsSheetName: string;
  requirementsSheetName: string;
  availableSheets: string[];
  autoSync: boolean;
  lastSyncAt: string;
  lastSyncStatus: 'idle' | 'synced' | 'unauthorized' | 'error';
  lastSyncMessage: string;
}

export interface IssAppState {
  vessels: Vessel[];
  requirements: Requirement[];
  financeServices: FinanceService[];
  financeMovements: FinanceMovement[];
  vehicles: FleetVehicle[];
  vehicleTrips: VehicleTrip[];
  fuelFills: FuelFill[];
  siteContent: SiteContentConfig;
  operators: OperatorProfile[];
  sheetsConfig: SheetsSyncConfig;
}

