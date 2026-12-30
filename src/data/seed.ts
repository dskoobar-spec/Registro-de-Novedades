import type {
  IssAppState,
  OperationalConfig,
  OperatorProfile,
  SheetsSyncConfig,
  SiteContentConfig,
} from '../types/iss.ts';

export const DEFAULT_OPERATIONAL_CONFIG: OperationalConfig = {
  charterChecklistTemplate: [
    'PDA enviada y confirmada por cliente',
    'Anticipo / fondos recibidos o en trámite',
    'Aviso de arribo a Capitanía y Migración (INM)',
    'Confirmación de pilotos, remolcadores y lancha',
    'Manifiesto electrónico / Aduana transmitido',
    'SOF / Documentación de zarpe completa',
    'Cierre de gastos para FDA',
  ],
  husbandryChecklistTemplate: [
    'PDA / cotización aprobada por armador',
    'Lista de tripulantes / pasaportes verificados',
    'Permisos INM / Shore Pass gestionados',
    'Transporte local y traslados aeropuerto confirmados',
    'Lancha / embarque o desembarque coordinado',
    'Evidencia fotográfica / recibos firmados',
    'Cierre de soportes para FDA',
  ],
  handoverFixedBlocks: [
    'Revisar buques con ETA/ETB/ETD próximo o TBC',
    'Validar correos y requerimientos sin respuesta reciente',
    'Confirmar servicios de lancha, transporte y permisos INM del día',
  ],
  slaRequirementHours: 6,
  vesselAlertWindowHours: 36,
};

export const DEFAULT_SHEETS_CONFIG: SheetsSyncConfig = {
  spreadsheetUrl: '',
  spreadsheetId: '',
  spreadsheetTitle: '',
  vesselsSheetName: '',
  requirementsSheetName: '',
  vehiclesSheetName: '',
  tripsSheetName: '',
  fuelSheetName: '',
  availableSheets: [],
  autoSync: true,
  lastSyncAt: '',
  lastSyncStatus: 'idle',
  lastSyncMessage: '',
};

export const DEFAULT_SITE_CONTENT: SiteContentConfig = {
  brandName: 'ISS Marine',
  companyName: 'ISS Marine Services México',
  logoImage: '/assets/iss-logo.png',
  heroEyebrow: 'ISS Marine Services México',
  heroTitle: 'Operaciones marítimas con claridad absoluta.',
  heroSubtitle:
    'Control de escalas, requerimientos portuarios, desempeño mensual, flota vehicular y gestión comercial en USD y MXN desde un solo espacio.',
  heroPrimaryCta: 'Explorar operaciones',
  heroSecondaryCta: 'Consultar requerimientos',
  heroImage: '/src/assets/images/hero_maritime_horizon_1796231351903.jpg',
  modulesTitle: 'Módulos diseñados para cada división.',
  modulesSubtitle:
    'Accede directamente al control de fletamento, atención a tripulación o consolidación financiera mensual.',
  charterTag: 'División Marítima',
  charterTitle: 'Charter Agent',
  charterDescription:
    'Seguimiento de terminales petroleras y graneles con cálculo automático de tránsito, tiempo de espera y múltiples atraques desde bitácora.',
  charterImage: '/src/assets/images/charter_port_terminal_1796231356172.jpg',
  husbandryTag: 'Servicios a Tripulación y Escala',
  husbandryTitle: 'Husbandry Agent',
  husbandryDescription:
    'Relevos ON/OFF, despacho de refacciones, inspecciones subacuáticas y asistencia médica coordinados con trazabilidad de bitácora.',
  husbandryImage: '/src/assets/images/husbandry_marine_launch_1796231404682.jpg',
  financeTag: 'Control Comercial · MXN y USD separados',
  financeTitle: 'Revenue & Finance',
  financeDescription:
    'Expedientes individuales con separación estricta de divisas, cálculo exacto de Agency Fee neto después de IVA, control de cuentas de cliente, proveedor y subagente, y consolidado mensual.',
  footerTagline:
    'Plataforma operativa de escalas, requerimientos, flota y control financiero.',
};

export const DEFAULT_OPERATORS: OperatorProfile[] = [];

export const SEED_DATA: IssAppState = {
  siteContent: DEFAULT_SITE_CONTENT,
  operationalConfig: DEFAULT_OPERATIONAL_CONFIG,
  operators: DEFAULT_OPERATORS,
  sheetsConfig: DEFAULT_SHEETS_CONFIG,
  vessels: [],
  requirements: [],
  shiftHandovers: [],
  dailyReminders: [],
  financeServices: [],
  financeMovements: [],
  vehicles: [],
  vehicleTrips: [],
  fuelFills: [],
};
