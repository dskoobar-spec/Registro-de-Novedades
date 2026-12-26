import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  FinanceMovement,
  FinanceService,
  FleetVehicle,
  FuelFill,
  OperatorProfile,
  OperatorSession,
  Requirement,
  SiteContentConfig,
  VehicleTrip,
  Vessel,
} from '../types/iss.ts';
import { auth, db } from './googleAuth.ts';
import { normalizeVesselStatus } from './maritime.ts';
import {
  computeOperatorAccessKey,
  isValidOperatorUsername,
  normalizeOperatorUsername,
} from './operatorCrypto.ts';

export const WORKSPACE_ID = 'iss_main';
const COLLECTION_LIMIT = 250;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeDocId(rawId: string, prefix: string): string {
  const cleaned = (rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  return cleaned || `${prefix}-${Date.now()}`;
}

function clampStr(value: unknown, maxLen: number): string {
  const s = typeof value === 'string' ? value : value == null ? '' : String(value);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export interface SharedWorkspaceData {
  siteContent?: Partial<SiteContentConfig>;
  spreadsheetTitle?: string;
  vesselsSheetName?: string;
  requirementsSheetName?: string;
  lastSyncAt?: string;
  lastSyncMessage?: string;
}

export interface WriteActorContext {
  isAdmin: boolean;
  operatorAccessKey?: string;
  updatedBy: string;
  pendingSheetsSync?: boolean;
}

// ---------------------------------------------------------------------------
// Operator Authentication (No Google Sign-In Required)
// ---------------------------------------------------------------------------
export async function verifyOperatorCredentials(
  username: string,
  passcode: string
): Promise<OperatorSession> {
  const normUser = normalizeOperatorUsername(username);
  if (!isValidOperatorUsername(normUser) || !passcode.trim()) {
    throw new Error('Ingresa un usuario válido y su clave de acceso.');
  }

  const accessKey = await computeOperatorAccessKey(normUser, passcode);
  const path = `operatorAccess/${accessKey}`;
  try {
    const snap = await getDoc(doc(db, 'operatorAccess', accessKey));
    if (!snap.exists()) {
      throw new Error('Usuario o clave incorrectos. Verifica los datos con tu administrador.');
    }
    const data = snap.data() as {
      operatorId?: string;
      nombre?: string;
      area?: string;
      username?: string;
      activo?: boolean;
    };
    if (!data.activo) {
      throw new Error('Tu usuario fue desactivado por el administrador.');
    }
    return {
      operatorId: String(data.operatorId || ''),
      nombre: String(data.nombre || normUser),
      area: String(data.area || 'Operaciones'),
      username: String(data.username || normUser),
      accessKey,
    };
  } catch (err) {
    if (err instanceof Error && (err.message.includes('incorrectos') || err.message.includes('desactivado'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

// ---------------------------------------------------------------------------
// Real-Time Subscriptions (onSnapshot — bounded & workspace-scoped)
// ---------------------------------------------------------------------------
export function subscribeWorkspaceConfig(
  onData: (data: SharedWorkspaceData | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `workspaces/${WORKSPACE_ID}`;
  return onSnapshot(
    doc(db, 'workspaces', WORKSPACE_ID),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        siteContent: {
          brandName: typeof d.brandName === 'string' ? d.brandName : undefined,
          companyName: typeof d.companyName === 'string' ? d.companyName : undefined,
          logoImage: typeof d.logoImage === 'string' ? d.logoImage : undefined,
          heroEyebrow: typeof d.heroEyebrow === 'string' ? d.heroEyebrow : undefined,
          heroTitle: typeof d.heroTitle === 'string' ? d.heroTitle : undefined,
          heroSubtitle: typeof d.heroSubtitle === 'string' ? d.heroSubtitle : undefined,
          heroPrimaryCta: typeof d.heroPrimaryCta === 'string' ? d.heroPrimaryCta : undefined,
          heroSecondaryCta: typeof d.heroSecondaryCta === 'string' ? d.heroSecondaryCta : undefined,
          heroImage: typeof d.heroImage === 'string' ? d.heroImage : undefined,
          modulesTitle: typeof d.modulesTitle === 'string' ? d.modulesTitle : undefined,
          modulesSubtitle: typeof d.modulesSubtitle === 'string' ? d.modulesSubtitle : undefined,
          charterTag: typeof d.charterTag === 'string' ? d.charterTag : undefined,
          charterTitle: typeof d.charterTitle === 'string' ? d.charterTitle : undefined,
          charterDescription:
            typeof d.charterDescription === 'string' ? d.charterDescription : undefined,
          charterImage: typeof d.charterImage === 'string' ? d.charterImage : undefined,
          husbandryTag: typeof d.husbandryTag === 'string' ? d.husbandryTag : undefined,
          husbandryTitle: typeof d.husbandryTitle === 'string' ? d.husbandryTitle : undefined,
          husbandryDescription:
            typeof d.husbandryDescription === 'string' ? d.husbandryDescription : undefined,
          husbandryImage: typeof d.husbandryImage === 'string' ? d.husbandryImage : undefined,
          financeTag: typeof d.financeTag === 'string' ? d.financeTag : undefined,
          financeTitle: typeof d.financeTitle === 'string' ? d.financeTitle : undefined,
          financeDescription:
            typeof d.financeDescription === 'string' ? d.financeDescription : undefined,
          footerTagline: typeof d.footerTagline === 'string' ? d.footerTagline : undefined,
        },
        spreadsheetTitle: typeof d.spreadsheetTitle === 'string' ? d.spreadsheetTitle : undefined,
        vesselsSheetName: typeof d.vesselsSheetName === 'string' ? d.vesselsSheetName : undefined,
        requirementsSheetName:
          typeof d.requirementsSheetName === 'string' ? d.requirementsSheetName : undefined,
        lastSyncAt: typeof d.lastSyncAt === 'string' ? d.lastSyncAt : undefined,
        lastSyncMessage: typeof d.lastSyncMessage === 'string' ? d.lastSyncMessage : undefined,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

function docToVessel(d: Record<string, unknown>, id: string): Vessel {
  return {
    id: String(d.id || id),
    division: d.division === 'Husbandry Agent' ? 'Husbandry Agent' : 'Charter Agent',
    buque: String(d.buque || ''),
    puerto: String(d.puerto || ''),
    terminal: String(d.terminal || ''),
    estatus: normalizeVesselStatus(String(d.estatus || 'Nominado')),
    operacion: String(d.operacion || ''),
    cantidad: String(d.cantidad || ''),
    eta: String(d.eta || 'TBC'),
    etb: String(d.etb || 'TBC'),
    etd: String(d.etd || 'TBC'),
    job: String(d.job || ''),
    daDesk: String(d.daDesk || ''),
    anticipo: String(d.anticipo || ''),
    imo: String(d.imo || ''),
    grt: String(d.grt || ''),
    loa: String(d.loa || ''),
    beam: String(d.beam || ''),
    sistemaActualizado: Boolean(d.sistemaActualizado),
    bitacora: String(d.bitacora || ''),
    sheetRow: typeof d.sheetRow === 'number' ? d.sheetRow : undefined,
    pendingSheetsSync: Boolean(d.pendingSheetsSync),
  };
}

function docToRequirement(d: Record<string, unknown>, id: string): Requirement {
  return {
    id: String(d.id || id),
    fecha: String(d.fecha || ''),
    usuario: String(d.usuario || ''),
    tipo: String(d.tipo || 'OPERACIONES'),
    buque: String(d.buque || ''),
    puerto: String(d.puerto || ''),
    asunto: String(d.asunto || ''),
    requerimiento: String(d.requerimiento || ''),
    observaciones: String(d.observaciones || ''),
    estatus: d.estatus === 'FINALIZADO' ? 'FINALIZADO' : 'EN PROCESO',
    fechaFin: String(d.fechaFin || ''),
    tiempoRespuesta: String(d.tiempoRespuesta || ''),
    sheetRow: typeof d.sheetRow === 'number' ? d.sheetRow : undefined,
    pendingSheetsSync: Boolean(d.pendingSheetsSync),
  };
}

export function subscribeVessels(
  onData: (vessels: Vessel[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'vessels';
  const q = query(
    collection(db, path),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(COLLECTION_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => ({
          vessel: docToVessel(docSnap.data(), docSnap.id),
          updatedMs: (docSnap.data().updatedAt as Timestamp | undefined)?.toMillis?.() ?? 0,
        }))
        .sort((a, b) => b.updatedMs - a.updatedMs)
        .map((item) => item.vessel);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeRequirements(
  onData: (reqs: Requirement[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'requirements';
  const q = query(
    collection(db, path),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(COLLECTION_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => ({
          req: docToRequirement(docSnap.data(), docSnap.id),
          updatedMs: (docSnap.data().updatedAt as Timestamp | undefined)?.toMillis?.() ?? 0,
        }))
        .sort((a, b) => b.updatedMs - a.updatedMs)
        .map((item) => item.req);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeVehicles(
  onData: (vehicles: FleetVehicle[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'vehicles';
  const q = query(
    collection(db, path),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(COLLECTION_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          placas: String(d.placas || ''),
          nombre: String(d.nombre || ''),
          marca: String(d.marca || ''),
          modelo: String(d.modelo || ''),
          anio: Number(d.anio || new Date().getFullYear()),
          area: String(d.area || ''),
          combustible:
            d.combustible === 'Diésel' || d.combustible === 'Híbrido'
              ? d.combustible
              : 'Gasolina',
          estado: d.estado === 'INACTIVO' ? 'INACTIVO' : 'ACTIVO',
          notas: String(d.notas || ''),
        } as FleetVehicle;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeVehicleTrips(
  onData: (trips: VehicleTrip[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'vehicleTrips';
  const q = query(
    collection(db, path),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(COLLECTION_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          vehicleId: String(d.vehicleId || ''),
          inicio: String(d.inicio || ''),
          fin: String(d.fin || ''),
          conductor: String(d.conductor || ''),
          odoInicio: Number(d.odoInicio || 0),
          odoFin: Number(d.odoFin || 0),
          km: Number(d.km || 0),
          motivo: String(d.motivo || ''),
          ruta: String(d.ruta || ''),
          observaciones: String(d.observaciones || ''),
        } as VehicleTrip;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeFuelFills(
  onData: (fills: FuelFill[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'fuelFills';
  const q = query(
    collection(db, path),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(COLLECTION_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          vehicleId: String(d.vehicleId || ''),
          fecha: String(d.fecha || ''),
          odometro: Number(d.odometro || 0),
          litros: Number(d.litros || 0),
          importe: Number(d.importe || 0),
          moneda: d.moneda === 'USD' ? 'USD' : 'MXN',
          estacion: String(d.estacion || ''),
          ticket: String(d.ticket || ''),
          conductor: String(d.conductor || ''),
          observaciones: String(d.observaciones || ''),
        } as FuelFill;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeOperatorsAdmin(
  onData: (operators: OperatorProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'operators';
  const q = query(collection(db, path), limit(COLLECTION_LIMIT));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          nombre: String(d.nombre || ''),
          area: String(d.area || ''),
          username: String(d.username || ''),
          correo: String(d.correo || ''),
          activo: Boolean(d.activo),
          accessKey: typeof d.accessKey === 'string' ? d.accessKey : undefined,
        } as OperatorProfile;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeFinanceServicesAdmin(
  onData: (services: FinanceService[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'financeServices';
  const q = query(
    collection(db, path),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(COLLECTION_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          creado: String(d.creado || ''),
          tipo:
            d.tipo === 'Charter Agent' || d.tipo === 'Husbandry Agent' ? d.tipo : '',
          buque: String(d.buque || ''),
          puerto: String(d.puerto || ''),
          cliente: String(d.cliente || ''),
          job: String(d.job || ''),
          moneda: d.moneda === 'MXN' ? 'MXN' : 'USD',
          venta: Number(d.venta || 0),
          honorarios: Number(d.honorarios || 0),
          estado:
            d.estado === 'CERRADO' || d.estado === 'EN CURSO' ? d.estado : 'ABIERTO',
          notas: String(d.notas || ''),
          ivaVenta: d.ivaVenta === '0' || d.ivaVenta === 'EXENTO' ? d.ivaVenta : '16',
          anticipoInicial: Number(d.anticipoInicial || 0),
          estadoAnticipoInicial:
            d.estadoAnticipoInicial === 'ANULADO' ? 'ANULADO' : 'ACTIVO',
          notaAnticipoInicial: String(d.notaAnticipoInicial || ''),
          margenSubagente: Number(d.margenSubagente || 0),
        } as FinanceService;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeFinanceMovementsAdmin(
  onData: (movements: FinanceMovement[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'financeMovements';
  const q = query(
    collection(db, path),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(COLLECTION_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          serviceId: String(d.serviceId || ''),
          fecha: String(d.fecha || ''),
          clase: String(d.clase || 'OTRO_GASTO') as FinanceMovement['clase'],
          concepto: String(d.concepto || ''),
          contraparte: String(d.contraparte || ''),
          monto: Number(d.monto || 0),
          moneda: d.moneda === 'MXN' ? 'MXN' : 'USD',
          referencia: String(d.referencia || ''),
          observaciones: String(d.observaciones || ''),
          registrado: String(d.registrado || ''),
          estado: d.estado === 'ANULADO' ? 'ANULADO' : 'ACTIVO',
          ivaCosto: d.ivaCosto === '0' || d.ivaCosto === 'EXENTO' ? d.ivaCosto : '16',
          categoriaContraparte: String(
            d.categoriaContraparte || ''
          ) as FinanceMovement['categoriaContraparte'],
          esInicial: typeof d.esInicial === 'boolean' ? d.esInicial : undefined,
        } as FinanceMovement;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

// Manual instant refresh button for operators (no Google login needed)
export async function refreshOperationalSnapshot(): Promise<{
  vessels: Vessel[];
  requirements: Requirement[];
}> {
  try {
    const [vesselSnap, reqSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'vessels'),
          where('workspaceId', '==', WORKSPACE_ID),
          limit(COLLECTION_LIMIT)
        )
      ),
      getDocs(
        query(
          collection(db, 'requirements'),
          where('workspaceId', '==', WORKSPACE_ID),
          limit(COLLECTION_LIMIT)
        )
      ),
    ]);

    return {
      vessels: vesselSnap.docs.map((d) => docToVessel(d.data(), d.id)),
      requirements: reqSnap.docs.map((d) => docToRequirement(d.data(), d.id)),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'vessels|requirements');
  }
}

// ---------------------------------------------------------------------------
// Operational & Admin Writes (Strictly Schema-Validated to Blueprint)
// ---------------------------------------------------------------------------
function buildVesselPayload(
  vessel: Vessel,
  id: string,
  actor: WriteActorContext,
  existingCreatedAt: unknown | null
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id,
    workspaceId: WORKSPACE_ID,
    division: vessel.division === 'Husbandry Agent' ? 'Husbandry Agent' : 'Charter Agent',
    buque: clampStr(vessel.buque || 'SIN NOMBRE', 160),
    puerto: clampStr(vessel.puerto, 120),
    terminal: clampStr(vessel.terminal, 160),
    estatus: normalizeVesselStatus(vessel.estatus),
    operacion: clampStr(vessel.operacion, 200),
    cantidad: clampStr(vessel.cantidad, 160),
    eta: clampStr(vessel.eta || 'TBC', 40),
    etb: clampStr(vessel.etb || 'TBC', 40),
    etd: clampStr(vessel.etd || 'TBC', 40),
    job: clampStr(vessel.job, 80),
    daDesk: clampStr(vessel.daDesk, 80),
    anticipo: clampStr(vessel.anticipo, 80),
    imo: clampStr(vessel.imo, 40),
    grt: clampStr(vessel.grt, 40),
    loa: clampStr(vessel.loa, 40),
    beam: clampStr(vessel.beam, 40),
    sistemaActualizado: Boolean(vessel.sistemaActualizado),
    bitacora: clampStr(vessel.bitacora, 20000),
    pendingSheetsSync: actor.pendingSheetsSync ?? Boolean(vessel.pendingSheetsSync),
    updatedBy: clampStr(actor.updatedBy || 'ISS', 120),
    createdAt: existingCreatedAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof vessel.sheetRow === 'number' && Number.isFinite(vessel.sheetRow)) {
    payload.sheetRow = vessel.sheetRow;
  }
  if (!actor.isAdmin && actor.operatorAccessKey) {
    payload.operatorAccessKey = actor.operatorAccessKey;
  }
  return payload;
}

export async function saveVesselToFirestore(
  vessel: Vessel,
  actor: WriteActorContext
): Promise<Vessel> {
  const id = sanitizeDocId(vessel.id, 'VES');
  const path = `vessels/${id}`;
  const ref = doc(db, 'vessels', id);
  try {
    const existingSnap = await getDoc(ref);
    const existingCreatedAt = existingSnap.exists() ? existingSnap.data().createdAt : null;
    const payload = buildVesselPayload(vessel, id, actor, existingCreatedAt);
    await setDoc(ref, payload);
    return {
      ...vessel,
      id,
      pendingSheetsSync: Boolean(payload.pendingSheetsSync),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function buildRequirementPayload(
  req: Requirement,
  id: string,
  actor: WriteActorContext,
  existingCreatedAt: unknown | null
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id,
    workspaceId: WORKSPACE_ID,
    fecha: clampStr(req.fecha, 40),
    usuario: clampStr(
      existingCreatedAt ? req.usuario : req.usuario || actor.updatedBy,
      120
    ),
    tipo: clampStr(req.tipo || 'OPERACIONES', 80),
    buque: clampStr(req.buque, 160),
    puerto: clampStr(req.puerto, 120),
    asunto: clampStr(req.asunto || 'Requerimiento operativo', 300),
    requerimiento: clampStr(req.requerimiento, 8000),
    observaciones: clampStr(req.observaciones, 16000),
    estatus: req.estatus === 'FINALIZADO' ? 'FINALIZADO' : 'EN PROCESO',
    fechaFin: clampStr(req.fechaFin, 40),
    tiempoRespuesta: clampStr(req.tiempoRespuesta, 60),
    pendingSheetsSync: actor.pendingSheetsSync ?? Boolean(req.pendingSheetsSync),
    updatedBy: clampStr(actor.updatedBy || 'ISS', 120),
    createdAt: existingCreatedAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof req.sheetRow === 'number' && Number.isFinite(req.sheetRow)) {
    payload.sheetRow = req.sheetRow;
  }
  if (!actor.isAdmin && actor.operatorAccessKey) {
    payload.operatorAccessKey = actor.operatorAccessKey;
  }
  return payload;
}

export async function saveRequirementToFirestore(
  req: Requirement,
  actor: WriteActorContext
): Promise<Requirement> {
  const id = sanitizeDocId(req.id, 'REQ');
  const path = `requirements/${id}`;
  const ref = doc(db, 'requirements', id);
  try {
    const existingSnap = await getDoc(ref);
    const existingCreatedAt = existingSnap.exists() ? existingSnap.data().createdAt : null;
    const payload = buildRequirementPayload(req, id, actor, existingCreatedAt);
    await setDoc(ref, payload);
    return {
      ...req,
      id,
      pendingSheetsSync: Boolean(payload.pendingSheetsSync),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function bulkSyncSheetsPullToFirestore(
  vessels: Vessel[],
  requirements: Requirement[],
  adminName: string
): Promise<void> {
  const actor: WriteActorContext = {
    isAdmin: true,
    updatedBy: adminName || 'Administrador',
    pendingSheetsSync: false,
  };

  // Read current docs once so we preserve immutable createdAt on existing items
  const [existingVesselSnap, existingReqSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'vessels'),
        where('workspaceId', '==', WORKSPACE_ID),
        limit(COLLECTION_LIMIT)
      )
    ),
    getDocs(
      query(
        collection(db, 'requirements'),
        where('workspaceId', '==', WORKSPACE_ID),
        limit(COLLECTION_LIMIT)
      )
    ),
  ]);

  const existingVesselCreated = new Map<string, unknown>();
  existingVesselSnap.forEach((d) => existingVesselCreated.set(d.id, d.data().createdAt));

  const existingReqCreated = new Map<string, unknown>();
  const existingReqMeta = new Map<string, { buque: string; puerto: string }>();
  existingReqSnap.forEach((d) => {
    const data = d.data();
    existingReqCreated.set(d.id, data.createdAt);
    existingReqMeta.set(d.id, {
      buque: typeof data.buque === 'string' ? data.buque : '',
      puerto: typeof data.puerto === 'string' ? data.puerto : '',
    });
  });

  const ops: Array<{ ref: ReturnType<typeof doc>; payload: Record<string, unknown> }> = [];

  for (const v of vessels) {
    const id = sanitizeDocId(v.id, 'SH-VES');
    ops.push({
      ref: doc(db, 'vessels', id),
      payload: buildVesselPayload(v, id, actor, existingVesselCreated.get(id) ?? null),
    });
  }

  for (const r of requirements) {
    const id = sanitizeDocId(r.id, 'SH-REQ');
    const prevMeta = existingReqMeta.get(id);
    const mergedReq: Requirement = {
      ...r,
      buque:
        r.buque === 'Por asignar' && prevMeta?.buque && prevMeta.buque !== 'Por asignar'
          ? prevMeta.buque
          : r.buque,
      puerto:
        r.puerto === 'México' && prevMeta?.puerto && prevMeta.puerto !== 'México'
          ? prevMeta.puerto
          : r.puerto,
    };
    ops.push({
      ref: doc(db, 'requirements', id),
      payload: buildRequirementPayload(mergedReq, id, actor, existingReqCreated.get(id) ?? null),
    });
  }

  // Commit in chunks of 400 writes (well below Firestore 500-op batch ceiling)
  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const item of ops.slice(i, i + CHUNK_SIZE)) {
        batch.set(item.ref, item.payload);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'vessels|requirements');
  }
}

export async function saveWorkspaceConfigToFirestore(
  siteContent: SiteContentConfig,
  sheetsMeta?: {
    spreadsheetTitle?: string;
    vesselsSheetName?: string;
    requirementsSheetName?: string;
    lastSyncAt?: string;
    lastSyncMessage?: string;
  }
): Promise<void> {
  const path = `workspaces/${WORKSPACE_ID}`;
  const payload: Record<string, unknown> = {
    brandName: clampStr(siteContent.brandName || 'ISS Marine', 120),
    companyName: clampStr(siteContent.companyName || 'ISS Marine Services México', 160),
    logoImage: clampStr(siteContent.logoImage, 350000),
    heroEyebrow: clampStr(siteContent.heroEyebrow, 160),
    heroTitle: clampStr(siteContent.heroTitle, 200),
    heroSubtitle: clampStr(siteContent.heroSubtitle, 600),
    heroPrimaryCta: clampStr(siteContent.heroPrimaryCta, 80),
    heroSecondaryCta: clampStr(siteContent.heroSecondaryCta, 80),
    heroImage: clampStr(siteContent.heroImage, 350000),
    modulesTitle: clampStr(siteContent.modulesTitle, 160),
    modulesSubtitle: clampStr(siteContent.modulesSubtitle, 400),
    charterTag: clampStr(siteContent.charterTag, 120),
    charterTitle: clampStr(siteContent.charterTitle, 120),
    charterDescription: clampStr(siteContent.charterDescription, 500),
    charterImage: clampStr(siteContent.charterImage, 350000),
    husbandryTag: clampStr(siteContent.husbandryTag, 120),
    husbandryTitle: clampStr(siteContent.husbandryTitle, 120),
    husbandryDescription: clampStr(siteContent.husbandryDescription, 500),
    husbandryImage: clampStr(siteContent.husbandryImage, 350000),
    financeTag: clampStr(siteContent.financeTag, 120),
    financeTitle: clampStr(siteContent.financeTitle, 120),
    financeDescription: clampStr(siteContent.financeDescription, 600),
    footerTagline: clampStr(siteContent.footerTagline, 240),
    updatedAt: serverTimestamp(),
  };

  if (sheetsMeta) {
    if (sheetsMeta.spreadsheetTitle !== undefined) {
      payload.spreadsheetTitle = clampStr(sheetsMeta.spreadsheetTitle, 200);
    }
    if (sheetsMeta.vesselsSheetName !== undefined) {
      payload.vesselsSheetName = clampStr(sheetsMeta.vesselsSheetName, 120);
    }
    if (sheetsMeta.requirementsSheetName !== undefined) {
      payload.requirementsSheetName = clampStr(sheetsMeta.requirementsSheetName, 120);
    }
    if (sheetsMeta.lastSyncAt !== undefined) {
      payload.lastSyncAt = clampStr(sheetsMeta.lastSyncAt, 40);
    }
    if (sheetsMeta.lastSyncMessage !== undefined) {
      payload.lastSyncMessage = clampStr(sheetsMeta.lastSyncMessage, 400);
    }
  }

  try {
    await setDoc(doc(db, 'workspaces', WORKSPACE_ID), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Admin Operator Management (Atomic writeBatch for operators + operatorAccess)
// ---------------------------------------------------------------------------
export async function createOperatorAccount(input: {
  nombre: string;
  area: string;
  username: string;
  passcode: string;
  correo: string;
}): Promise<OperatorProfile> {
  const normUser = normalizeOperatorUsername(input.username);
  if (!isValidOperatorUsername(normUser)) {
    throw new Error('El usuario debe tener al menos 3 caracteres (letras, números, punto o guion).');
  }
  if (input.passcode.trim().length < 4) {
    throw new Error('La clave de acceso debe tener al menos 4 caracteres.');
  }

  const id = `OP-${Date.now().toString(36).toUpperCase()}`;
  const accessKey = await computeOperatorAccessKey(normUser, input.passcode);

  const batch = writeBatch(db);
  batch.set(doc(db, 'operators', id), {
    id,
    nombre: clampStr(input.nombre.trim(), 120),
    area: clampStr(input.area.trim(), 120),
    username: normUser,
    correo: clampStr(input.correo.trim(), 160),
    activo: true,
    accessKey,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'operatorAccess', accessKey), {
    operatorId: id,
    nombre: clampStr(input.nombre.trim(), 120),
    area: clampStr(input.area.trim(), 120),
    username: normUser,
    activo: true,
    workspaceId: WORKSPACE_ID,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      id,
      nombre: input.nombre.trim(),
      area: input.area.trim(),
      username: normUser,
      correo: input.correo.trim(),
      activo: true,
      accessKey,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `operators/${id}`);
  }
}

export async function toggleOperatorAccountActive(op: OperatorProfile): Promise<void> {
  const nextActive = !op.activo;
  const opRef = doc(db, 'operators', op.id);
  try {
    const snap = await getDoc(opRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const accessKey = String(data.accessKey || op.accessKey || '');

    const batch = writeBatch(db);
    batch.set(opRef, {
      id: op.id,
      nombre: clampStr(data.nombre || op.nombre, 120),
      area: clampStr(data.area || op.area, 120),
      username: String(data.username || op.username),
      correo: clampStr(data.correo || op.correo, 160),
      activo: nextActive,
      accessKey,
      createdAt: data.createdAt,
      updatedAt: serverTimestamp(),
    });
    if (accessKey) {
      batch.set(doc(db, 'operatorAccess', accessKey), {
        operatorId: op.id,
        nombre: clampStr(data.nombre || op.nombre, 120),
        area: clampStr(data.area || op.area, 120),
        username: String(data.username || op.username),
        activo: nextActive,
        workspaceId: WORKSPACE_ID,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `operators/${op.id}`);
  }
}

export async function resetOperatorAccountPasscode(
  op: OperatorProfile,
  newPasscode: string
): Promise<void> {
  if (newPasscode.trim().length < 4) {
    throw new Error('La nueva clave debe tener al menos 4 caracteres.');
  }
  const opRef = doc(db, 'operators', op.id);
  try {
    const snap = await getDoc(opRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const oldKey = String(data.accessKey || op.accessKey || '');
    const username = String(data.username || op.username);
    const newKey = await computeOperatorAccessKey(username, newPasscode);

    const batch = writeBatch(db);
    if (oldKey && oldKey !== newKey) {
      batch.delete(doc(db, 'operatorAccess', oldKey));
    }
    batch.set(opRef, {
      id: op.id,
      nombre: clampStr(data.nombre || op.nombre, 120),
      area: clampStr(data.area || op.area, 120),
      username,
      correo: clampStr(data.correo || op.correo, 160),
      activo: Boolean(data.activo),
      accessKey: newKey,
      createdAt: data.createdAt,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'operatorAccess', newKey), {
      operatorId: op.id,
      nombre: clampStr(data.nombre || op.nombre, 120),
      area: clampStr(data.area || op.area, 120),
      username,
      activo: Boolean(data.activo),
      workspaceId: WORKSPACE_ID,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `operators/${op.id}`);
  }
}

export async function deleteOperatorAccount(op: OperatorProfile): Promise<void> {
  const opRef = doc(db, 'operators', op.id);
  try {
    const snap = await getDoc(opRef);
    const accessKey = snap.exists() ? String(snap.data().accessKey || '') : op.accessKey || '';
    const batch = writeBatch(db);
    batch.delete(opRef);
    if (accessKey) {
      batch.delete(doc(db, 'operatorAccess', accessKey));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `operators/${op.id}`);
  }
}

// ---------------------------------------------------------------------------
// Finance & Fleet Writes
// ---------------------------------------------------------------------------
export async function saveFinanceServiceToFirestore(service: FinanceService): Promise<void> {
  const id = sanitizeDocId(service.id, 'FIN');
  try {
    await setDoc(doc(db, 'financeServices', id), {
      id,
      workspaceId: WORKSPACE_ID,
      creado: clampStr(service.creado, 30),
      tipo: clampStr(service.tipo, 40),
      buque: clampStr(service.buque, 160),
      puerto: clampStr(service.puerto, 120),
      cliente: clampStr(service.cliente, 160),
      job: clampStr(service.job, 80),
      moneda: service.moneda === 'MXN' ? 'MXN' : 'USD',
      venta: Number(service.venta || 0),
      honorarios: Number(service.honorarios || 0),
      estado: service.estado,
      notas: clampStr(service.notas, 4000),
      ivaVenta: service.ivaVenta,
      anticipoInicial: Number(service.anticipoInicial || 0),
      estadoAnticipoInicial: service.estadoAnticipoInicial,
      notaAnticipoInicial: clampStr(service.notaAnticipoInicial, 1000),
      margenSubagente: Number(service.margenSubagente || 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `financeServices/${id}`);
  }
}

export async function saveFinanceMovementToFirestore(movement: FinanceMovement): Promise<void> {
  const id = sanitizeDocId(movement.id, 'MOV');
  const payload: Record<string, unknown> = {
    id,
    workspaceId: WORKSPACE_ID,
    serviceId: sanitizeDocId(movement.serviceId, 'FIN'),
    fecha: clampStr(movement.fecha, 30),
    clase: clampStr(movement.clase, 40),
    concepto: clampStr(movement.concepto, 300),
    contraparte: clampStr(movement.contraparte, 160),
    monto: Number(movement.monto || 0),
    moneda: movement.moneda === 'MXN' ? 'MXN' : 'USD',
    referencia: clampStr(movement.referencia, 120),
    observaciones: clampStr(movement.observaciones, 2000),
    registrado: clampStr(movement.registrado, 40),
    estado: movement.estado,
    ivaCosto: movement.ivaCosto,
    categoriaContraparte: clampStr(movement.categoriaContraparte, 40),
    updatedAt: serverTimestamp(),
  };
  if (typeof movement.esInicial === 'boolean') {
    payload.esInicial = movement.esInicial;
  }
  try {
    await setDoc(doc(db, 'financeMovements', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `financeMovements/${id}`);
  }
}

export async function saveVehicleToFirestore(vehicle: FleetVehicle): Promise<void> {
  const id = sanitizeDocId(vehicle.id, 'VEH');
  try {
    await setDoc(doc(db, 'vehicles', id), {
      id,
      workspaceId: WORKSPACE_ID,
      placas: clampStr(vehicle.placas, 30),
      nombre: clampStr(vehicle.nombre, 120),
      marca: clampStr(vehicle.marca, 80),
      modelo: clampStr(vehicle.modelo, 80),
      anio: Number(vehicle.anio || new Date().getFullYear()),
      area: clampStr(vehicle.area, 120),
      combustible: vehicle.combustible,
      estado: vehicle.estado,
      notas: clampStr(vehicle.notas, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `vehicles/${id}`);
  }
}

export async function saveVehicleTripToFirestore(
  trip: VehicleTrip,
  actor: WriteActorContext
): Promise<void> {
  const id = sanitizeDocId(trip.id, 'TRP');
  const payload: Record<string, unknown> = {
    id,
    workspaceId: WORKSPACE_ID,
    vehicleId: sanitizeDocId(trip.vehicleId, 'VEH'),
    inicio: clampStr(trip.inicio, 40),
    fin: clampStr(trip.fin, 40),
    conductor: clampStr(trip.conductor, 120),
    odoInicio: Number(trip.odoInicio || 0),
    odoFin: Number(trip.odoFin || 0),
    km: Number(trip.km || 0),
    motivo: clampStr(trip.motivo, 300),
    ruta: clampStr(trip.ruta, 300),
    observaciones: clampStr(trip.observaciones, 2000),
    updatedAt: serverTimestamp(),
  };
  if (!actor.isAdmin && actor.operatorAccessKey) {
    payload.operatorAccessKey = actor.operatorAccessKey;
  }
  try {
    await setDoc(doc(db, 'vehicleTrips', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `vehicleTrips/${id}`);
  }
}

export async function saveFuelFillToFirestore(
  fill: FuelFill,
  actor: WriteActorContext
): Promise<void> {
  const id = sanitizeDocId(fill.id, 'FUL');
  const payload: Record<string, unknown> = {
    id,
    workspaceId: WORKSPACE_ID,
    vehicleId: sanitizeDocId(fill.vehicleId, 'VEH'),
    fecha: clampStr(fill.fecha, 40),
    odometro: Number(fill.odometro || 0),
    litros: Number(fill.litros || 0),
    importe: Number(fill.importe || 0),
    moneda: fill.moneda === 'USD' ? 'USD' : 'MXN',
    estacion: clampStr(fill.estacion, 160),
    ticket: clampStr(fill.ticket, 80),
    conductor: clampStr(fill.conductor, 120),
    observaciones: clampStr(fill.observaciones, 2000),
    updatedAt: serverTimestamp(),
  };
  if (!actor.isAdmin && actor.operatorAccessKey) {
    payload.operatorAccessKey = actor.operatorAccessKey;
  }
  try {
    await setDoc(doc(db, 'fuelFills', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `fuelFills/${id}`);
  }
}
