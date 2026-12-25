import type {
  IssAppState,
  OperatorProfile,
  SheetsSyncConfig,
  SiteContentConfig,
} from '../types/iss.ts';

export const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzIJe8yr58bNT33ekb3Q8gk2v4Jx49kEY5FbUcHxKC13318FOn677_Kw5VWg97ESJQUdQ/exec';

export const DEFAULT_SHEETS_CONFIG: SheetsSyncConfig = {
  scriptUrl: DEFAULT_APPS_SCRIPT_URL,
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
  operators: DEFAULT_OPERATORS,
  sheetsConfig: DEFAULT_SHEETS_CONFIG,
  vessels: [],
  requirements: [],
  financeServices: [],
  financeMovements: [],
  vehicles: [],
  vehicleTrips: [],
  fuelFills: [],
};
