import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  AgencyDivision,
  AppSection,
  FinanceMovement,
  FinanceService,
  FleetVehicle,
  FuelFill,
  IssAppState,
  OperationalConfig,
  OperatorProfile,
  OperatorSession,
  Requirement,
  SheetsSyncConfig,
  SiteContentConfig,
  UserRole,
  VehicleTrip,
  Vessel,
} from './types/iss.ts';
import {
  DEFAULT_OPERATIONAL_CONFIG,
  DEFAULT_SHEETS_CONFIG,
  DEFAULT_SITE_CONTENT,
  SEED_DATA,
} from './data/seed.ts';
import { getRolePermissions } from './utils/permissions.ts';
import { isPublicViewLocation } from './utils/publicLink.ts';
import {
  clearCachedAccessToken,
  formatGoogleAuthError,
  googleSignIn,
  initAuth,
  isAdminEmail,
  logout,
  type GoogleAuthErrorDetails,
} from './utils/googleAuth.ts';
import {
  extractSpreadsheetId,
  pullFromGoogleSheets,
  upsertRequirementInGoogleSheets,
  upsertVesselInGoogleSheets,
} from './utils/sheetsSync.ts';
import {
  bulkSyncSheetsPullToFirestore,
  createOperatorAccount,
  deleteOperatorAccount,
  refreshOperationalSnapshot,
  resetOperatorAccountPasscode,
  saveFinanceMovementToFirestore,
  saveFinanceServiceToFirestore,
  saveFuelFillToFirestore,
  saveRequirementToFirestore,
  saveVehicleToFirestore,
  saveVehicleTripToFirestore,
  saveVesselToFirestore,
  saveWorkspaceConfigToFirestore,
  subscribeFinanceMovementsAdmin,
  subscribeFinanceServicesAdmin,
  subscribeFuelFills,
  subscribeOperatorsAdmin,
  subscribeRequirements,
  subscribeVehicles,
  subscribeVehicleTrips,
  subscribeVessels,
  subscribeWorkspaceConfig,
  toggleOperatorAccountActive,
  verifyOperatorCredentials,
  type WriteActorContext,
} from './utils/firestoreSync.ts';
import { Navbar } from './components/Navbar.tsx';
import { HomeView } from './components/HomeView.tsx';
import { FleetView } from './components/FleetView.tsx';
import { VesselDrawer } from './components/VesselDrawer.tsx';
import { RequirementsView } from './components/RequirementsView.tsx';
import { EmailAnalyzerModal } from './components/EmailAnalyzerModal.tsx';
import { MetricsView } from './components/MetricsView.tsx';
import { FuelView } from './components/FuelView.tsx';
import { FinanceView } from './components/FinanceView.tsx';
import { RoleSwitcherModal } from './components/RoleSwitcherModal.tsx';
import { AdminStudioModal, type AdminStudioTab } from './components/AdminStudioModal.tsx';
import { ShareRequirementsModal } from './components/ShareRequirementsModal.tsx';
import { GoogleSignInGate } from './components/GoogleSignInGate.tsx';
import {
  SheetsWriteConfirmModal,
  type PendingSheetsWrite,
} from './components/SheetsWriteConfirmModal.tsx';

// Non-secret Admin Google Sheets link preference only (never stores tokens or operator credentials)
const ADMIN_SHEETS_PREF_KEY = 'iss_marine_admin_sheets_pref_v1';

function sanitizeSheetsConfig(raw?: Partial<SheetsSyncConfig> | null): SheetsSyncConfig {
  const spreadsheetUrl = typeof raw?.spreadsheetUrl === 'string' ? raw.spreadsheetUrl.trim() : '';
  const spreadsheetId =
    extractSpreadsheetId(spreadsheetUrl) ||
    (typeof raw?.spreadsheetId === 'string' ? raw.spreadsheetId : '');
  return {
    spreadsheetUrl,
    spreadsheetId,
    spreadsheetTitle: typeof raw?.spreadsheetTitle === 'string' ? raw.spreadsheetTitle : '',
    vesselsSheetName: typeof raw?.vesselsSheetName === 'string' ? raw.vesselsSheetName : '',
    requirementsSheetName:
      typeof raw?.requirementsSheetName === 'string' ? raw.requirementsSheetName : '',
    vehiclesSheetName: typeof raw?.vehiclesSheetName === 'string' ? raw.vehiclesSheetName : '',
    tripsSheetName: typeof raw?.tripsSheetName === 'string' ? raw.tripsSheetName : '',
    fuelSheetName: typeof raw?.fuelSheetName === 'string' ? raw.fuelSheetName : '',
    availableSheets: Array.isArray(raw?.availableSheets) ? raw.availableSheets : [],
    autoSync: raw?.autoSync !== undefined ? Boolean(raw.autoSync) : true,
    lastSyncAt: typeof raw?.lastSyncAt === 'string' ? raw.lastSyncAt : '',
    lastSyncStatus:
      raw?.lastSyncStatus === 'synced' ||
      raw?.lastSyncStatus === 'unauthorized' ||
      raw?.lastSyncStatus === 'error'
        ? raw.lastSyncStatus
        : 'idle',
    lastSyncMessage: typeof raw?.lastSyncMessage === 'string' ? raw.lastSyncMessage : '',
  };
}

function loadAdminSheetsPref(): SheetsSyncConfig {
  try {
    const raw = window.localStorage.getItem(ADMIN_SHEETS_PREF_KEY);
    if (!raw) return DEFAULT_SHEETS_CONFIG;
    return sanitizeSheetsConfig(JSON.parse(raw) as Partial<SheetsSyncConfig>);
  } catch {
    return DEFAULT_SHEETS_CONFIG;
  }
}

function formatSyncTimestamp(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm}`;
}

function formatShortTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export default function App() {
  // Dual authentication:
  // 1) Admin signs in with Google (sole account connected to Google Sheets)
  // 2) Operational users sign in ONLY with Admin-assigned username + passcode (in memory, no Google)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [operatorSession, setOperatorSession] = useState<OperatorSession | null>(null);
  const [isLoggingInGoogle, setIsLoggingInGoogle] = useState(false);
  const [isLoggingInOperator, setIsLoggingInOperator] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authErrorDetails, setAuthErrorDetails] = useState<GoogleAuthErrorDetails | null>(null);
  const [syncErrorNotice, setSyncErrorNotice] = useState<string | null>(null);

  const [state, setState] = useState<IssAppState>(() => ({
    ...SEED_DATA,
    sheetsConfig: loadAdminSheetsPref(),
  }));

  // Admin can preview 'user' or 'public' roles; Operators are locked to 'user'
  const [adminPreviewRole, setAdminPreviewRole] = useState<UserRole>('admin');
  const [previewOperatorId, setPreviewOperatorId] = useState<string>('');
  const [activeSection, setActiveSection] = useState<AppSection>('inicio');
  const [activeDivision, setActiveDivision] = useState<AgencyDivision>('Charter Agent');
  const [selectedVesselId, setSelectedVesselId] = useState<string | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [adminStudioOpen, setAdminStudioOpen] = useState(false);
  const [adminStudioTab, setAdminStudioTab] = useState<AdminStudioTab>('textos');
  const [homeShareOpen, setHomeShareOpen] = useState(false);
  const [reqInitialSearch, setReqInitialSearch] = useState('');
  const [openFleetCreateModal, setOpenFleetCreateModal] = useState(false);
  const [financePrefillVessel, setFinancePrefillVessel] = useState<Vessel | null>(null);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [lastLiveRefreshAt, setLastLiveRefreshAt] = useState<string>('');

  // Mandatory user confirmation dialog before mutating Google Sheets (Admin only)
  const [pendingSheetsWrite, setPendingSheetsWrite] = useState<PendingSheetsWrite | null>(null);
  const [isWritingSheets, setIsWritingSheets] = useState(false);

  // Direct, login-free public view link (?vista=publica) — hides all login/admin/operator UI
  const [isPublicLinkMode, setIsPublicLinkMode] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? isPublicViewLocation(window.location.search, window.location.hash)
      : false
  );

  useEffect(() => {
    const syncPublicMode = () => {
      setIsPublicLinkMode(isPublicViewLocation(window.location.search, window.location.hash));
    };
    window.addEventListener('popstate', syncPublicMode);
    window.addEventListener('hashchange', syncPublicMode);
    return () => {
      window.removeEventListener('popstate', syncPublicMode);
      window.removeEventListener('hashchange', syncPublicMode);
    };
  }, []);

  const isAdminAccount = !isPublicLinkMode && Boolean(adminUser && isAdminEmail(adminUser.email));
  const isAuthenticated = isPublicLinkMode || isAdminAccount || Boolean(operatorSession);
  const currentRole: UserRole = isPublicLinkMode
    ? 'public'
    : isAdminAccount
      ? adminPreviewRole
      : 'user';

  const sheetsConfigRef = useRef(state.sheetsConfig);
  sheetsConfigRef.current = state.sheetsConfig;

  const siteContentRef = useRef(state.siteContent);
  siteContentRef.current = state.siteContent;

  const operationalConfigRef = useRef(state.operationalConfig);
  operationalConfigRef.current = state.operationalConfig;

  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const isSyncingSheetsRef = useRef(false);
  const lastSheetsSyncAtMsRef = useRef(0);
  const localEditVersionRef = useRef(0);
  const inFlightLocalWritesRef = useRef(0);

  const pendingSheetsWriteRef = useRef(pendingSheetsWrite);
  pendingSheetsWriteRef.current = pendingSheetsWrite;

  const isWritingSheetsRef = useRef(isWritingSheets);
  isWritingSheetsRef.current = isWritingSheets;

  const permissions = useMemo(() => getRolePermissions(currentRole), [currentRole]);

  const previewOperator = useMemo(() => {
    const activeList = state.operators.filter((o) => o.activo);
    return activeList.find((o) => o.id === previewOperatorId) || activeList[0] || state.operators[0];
  }, [state.operators, previewOperatorId]);

  const activeOperatorName = useMemo(() => {
    if (!isAdminAccount && operatorSession) {
      return operatorSession.nombre;
    }
    if (currentRole === 'user') {
      return previewOperator?.nombre || adminUser?.displayName || 'Operador ISS';
    }
    if (currentRole === 'admin') {
      return adminUser?.displayName || 'Administrador';
    }
    return undefined;
  }, [isAdminAccount, operatorSession, currentRole, previewOperator, adminUser]);

  const pendingSheetsCount = useMemo(
    () =>
      state.vessels.filter((v) => v.pendingSheetsSync).length +
      state.requirements.filter((r) => r.pendingSheetsSync).length,
    [state.vessels, state.requirements]
  );

  // Build Firestore WriteActorContext based on active session
  const getWriteActor = useCallback(
    (pendingSheetsSync = true): WriteActorContext => {
      if (isAdminAccount) {
        return {
          isAdmin: true,
          updatedBy: activeOperatorName || adminUser?.displayName || 'Administrador',
          pendingSheetsSync,
        };
      }
      return {
        isAdmin: false,
        operatorAccessKey: operatorSession?.accessKey,
        updatedBy: operatorSession?.nombre || 'Operador ISS',
        pendingSheetsSync,
      };
    },
    [isAdminAccount, activeOperatorName, adminUser, operatorSession]
  );

  // Guard Admin-only Finance section if non-admin
  useEffect(() => {
    if (!isAdminAccount && activeSection === 'finanzas') {
      setActiveSection('inicio');
    }
  }, [isAdminAccount, activeSection]);

  // Listen to Firebase Auth state (strictly for Admin Google Sign-In)
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        if (!isAdminEmail(signedInUser.email)) {
          void logout();
          setAdminUser(null);
          setAccessToken(null);
          setAuthNotice(
            'Solo la cuenta de Administrador puede ingresar con Google. Si eres operador, usa tu usuario y clave en la pestaña Usuario Operativo.'
          );
          setIsCheckingAuth(false);
          return;
        }
        setAdminUser(signedInUser);
        setAccessToken(token);
        setOperatorSession(null);
        setAuthNotice(null);
        setIsCheckingAuth(false);
      },
      () => {
        setAdminUser(null);
        setAccessToken(null);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Load shared workspace branding even on sign-in gate so logo/hero stay up to date
  useEffect(() => {
    const unsub = subscribeWorkspaceConfig(
      (shared) => {
        if (!shared) return;
        setState((prev) => ({
          ...prev,
          siteContent: {
            ...DEFAULT_SITE_CONTENT,
            ...prev.siteContent,
            ...Object.fromEntries(
              Object.entries(shared.siteContent || {}).filter(([, val]) => Boolean(val))
            ),
            logoImage: shared.siteContent?.logoImage || prev.siteContent.logoImage || DEFAULT_SITE_CONTENT.logoImage,
          },
          operationalConfig: shared.operationalConfig
            ? {
                ...DEFAULT_OPERATIONAL_CONFIG,
                ...prev.operationalConfig,
                ...shared.operationalConfig,
                charterChecklistTemplate: Array.isArray(
                  shared.operationalConfig.charterChecklistTemplate
                )
                  ? shared.operationalConfig.charterChecklistTemplate
                  : prev.operationalConfig.charterChecklistTemplate,
                husbandryChecklistTemplate: Array.isArray(
                  shared.operationalConfig.husbandryChecklistTemplate
                )
                  ? shared.operationalConfig.husbandryChecklistTemplate
                  : prev.operationalConfig.husbandryChecklistTemplate,
                handoverFixedBlocks: Array.isArray(shared.operationalConfig.handoverFixedBlocks)
                  ? shared.operationalConfig.handoverFixedBlocks
                  : prev.operationalConfig.handoverFixedBlocks,
              }
            : prev.operationalConfig,
          sheetsConfig: {
            ...prev.sheetsConfig,
            spreadsheetTitle: shared.spreadsheetTitle || prev.sheetsConfig.spreadsheetTitle,
            vesselsSheetName: shared.vesselsSheetName || prev.sheetsConfig.vesselsSheetName,
            requirementsSheetName:
              shared.requirementsSheetName || prev.sheetsConfig.requirementsSheetName,
            vehiclesSheetName: shared.vehiclesSheetName || prev.sheetsConfig.vehiclesSheetName,
            tripsSheetName: shared.tripsSheetName || prev.sheetsConfig.tripsSheetName,
            fuelSheetName: shared.fuelSheetName || prev.sheetsConfig.fuelSheetName,
            lastSyncAt: shared.lastSyncAt || prev.sheetsConfig.lastSyncAt,
            lastSyncMessage: shared.lastSyncMessage || prev.sheetsConfig.lastSyncMessage,
          },
        }));
      },
      () => {
        // Non-blocking on initial unauthenticated branding fetch
      }
    );
    return unsub;
  }, []);

  // Real-Time Firestore subscriptions for ALL authenticated sessions (Admin + Operators)
  useEffect(() => {
    if (!isAuthenticated) return;
    setSyncErrorNotice(null);

    const onSubError = (err: Error) => {
      console.error('Realtime sync warning:', err.message);
      setSyncErrorNotice(
        'Se detectó un problema momentáneo de sincronización. Presiona Actualizar para reintentar.'
      );
    };

    const unsubs: Array<() => void> = [
      subscribeVessels((vessels) => {
        setState((prev) => ({ ...prev, vessels }));
        setLastLiveRefreshAt(formatShortTime(new Date()));
      }, onSubError),
      subscribeRequirements((requirements) => {
        setState((prev) => ({ ...prev, requirements }));
        setLastLiveRefreshAt(formatShortTime(new Date()));
      }, onSubError),
      subscribeVehicles((vehicles) => {
        setState((prev) => ({ ...prev, vehicles }));
      }, onSubError),
      subscribeVehicleTrips((vehicleTrips) => {
        setState((prev) => ({ ...prev, vehicleTrips }));
      }, onSubError),
      subscribeFuelFills((fuelFills) => {
        setState((prev) => ({ ...prev, fuelFills }));
      }, onSubError),
    ];

    // Admin-only collections (operators directory & financial ledgers)
    if (isAdminAccount) {
      unsubs.push(
        subscribeOperatorsAdmin((operators) => {
          setState((prev) => ({ ...prev, operators }));
        }, onSubError),
        subscribeFinanceServicesAdmin((financeServices) => {
          setState((prev) => ({ ...prev, financeServices }));
        }, onSubError),
        subscribeFinanceMovementsAdmin((financeMovements) => {
          setState((prev) => ({ ...prev, financeMovements }));
        }, onSubError)
      );
    } else {
      // Ensure operator memory state never holds admin-only lists
      setState((prev) => ({
        ...prev,
        operators: [],
        financeServices: [],
        financeMovements: [],
      }));
    }

    return () => {
      for (const fn of unsubs) fn();
    };
  }, [isAuthenticated, isAdminAccount]);

  // Persist ONLY Admin's non-secret Sheets URL/tab preferences locally
  useEffect(() => {
    if (!isAdminAccount) return;
    try {
      window.localStorage.setItem(ADMIN_SHEETS_PREF_KEY, JSON.stringify(state.sheetsConfig));
    } catch {
      // Ignore storage quota issues
    }
  }, [isAdminAccount, state.sheetsConfig]);

  // Obtain or refresh Admin's in-memory Google Sheets OAuth token on demand
  const ensureSheetsAccessToken = useCallback(async (): Promise<string | null> => {
    if (!isAdminAccount) return null;
    if (accessTokenRef.current) return accessTokenRef.current;
    try {
      const result = await googleSignIn({ includeSheetsScope: true });
      if (!result) return null;
      if (!isAdminEmail(result.user.email)) {
        await logout();
        setAuthNotice('Solo la cuenta de Administrador puede conectar Google Sheets.');
        return null;
      }
      setAdminUser(result.user);
      setAccessToken(result.accessToken);
      if (!result.accessToken) {
        setState((prev) => ({
          ...prev,
          sheetsConfig: {
            ...prev.sheetsConfig,
            lastSyncStatus: 'unauthorized',
            lastSyncMessage:
              'Marca la casilla de permiso de Google Sheets en la ventana de Google para sincronizar tu hoja.',
          },
        }));
      }
      return result.accessToken;
    } catch (err) {
      const details = formatGoogleAuthError(err);
      setState((prev) => ({
        ...prev,
        sheetsConfig: {
          ...prev.sheetsConfig,
          lastSyncStatus: 'unauthorized',
          lastSyncMessage: details.message,
        },
      }));
      return null;
    }
  }, [isAdminAccount]);

  // Direct Pull from Google Sheets API v4 (Admin Only) -> Mirrors live to Firestore for ALL Operators
  const handleSyncFromSheets = useCallback(
    async (
      override?: {
        spreadsheetUrl?: string;
        vesselsSheetName?: string;
        requirementsSheetName?: string;
        vehiclesSheetName?: string;
        tripsSheetName?: string;
        fuelSheetName?: string;
      },
      explicitToken?: string,
      options?: { silent?: boolean }
    ) => {
      if (!isAdminAccount) return;
      if (isSyncingSheetsRef.current) return;

      const silent = Boolean(options?.silent);
      if (
        silent &&
        (pendingSheetsWriteRef.current ||
          isWritingSheetsRef.current ||
          inFlightLocalWritesRef.current > 0)
      ) {
        return;
      }

      const editVersionAtStart = localEditVersionRef.current;
      const cfg = sheetsConfigRef.current;
      const targetUrl = (override?.spreadsheetUrl ?? cfg.spreadsheetUrl).trim();
      const targetId = extractSpreadsheetId(targetUrl) || cfg.spreadsheetId;
      if (!targetId) return;

      const tokenToUse = explicitToken ?? (silent ? accessTokenRef.current : await ensureSheetsAccessToken());
      if (!tokenToUse) return;

      isSyncingSheetsRef.current = true;
      setIsSyncingSheets(true);
      try {
        const res = await pullFromGoogleSheets(targetUrl || targetId, tokenToUse, {
          vesselsSheetName: override?.vesselsSheetName ?? cfg.vesselsSheetName,
          requirementsSheetName: override?.requirementsSheetName ?? cfg.requirementsSheetName,
          vehiclesSheetName: override?.vehiclesSheetName ?? cfg.vehiclesSheetName,
          tripsSheetName: override?.tripsSheetName ?? cfg.tripsSheetName,
          fuelSheetName: override?.fuelSheetName ?? cfg.fuelSheetName,
        });
        const stamp = formatSyncTimestamp(new Date());

        if (res.ok) {
          // If the user made a local edit while a background sync was in flight, abort so we never overwrite their change
          if (silent && localEditVersionRef.current !== editVersionAtStart) {
            return;
          }

          const syncVessels = Boolean(res.vesselsSheetName);
          const syncRequirements = Boolean(res.requirementsSheetName);
          const syncVehicles = Boolean(res.vehiclesSheetName || res.fuelSheetName);
          const syncTrips = Boolean(res.tripsSheetName || res.fuelSheetName);
          const syncFuel = Boolean(res.fuelSheetName);

          // Mirror all pulled rows (including deletions) into Firestore while preserving app-edited metadata & pending edits
          const syncResult = await bulkSyncSheetsPullToFirestore(
            res.vessels,
            res.requirements,
            adminUser?.displayName || 'Administrador',
            {
              vehicles: res.vehicles,
              vehicleTrips: res.vehicleTrips,
              fuelFills: res.fuelFills,
            },
            {
              syncVessels,
              syncRequirements,
              syncVehicles,
              syncTrips,
              syncFuel,
              preservePendingLocalEdits: silent,
              requirementsSheetHasColumns: res.requirementsSheetHasColumns,
            }
          );

          const hasFleetPull =
            res.vehicles.length > 0 ||
            res.vehicleTrips.length > 0 ||
            res.fuelFills.length > 0 ||
            Boolean(res.fuelSheetName || res.vehiclesSheetName || res.tripsSheetName);
          const fleetTabs = [res.fuelSheetName, res.tripsSheetName, res.vehiclesSheetName]
            .filter(Boolean)
            .join(', ');
          const fleetSummary = hasFleetPull
            ? ` · ${res.vehicles.length} vehículos, ${res.vehicleTrips.length} recorridos y ${res.fuelFills.length} recargas${fleetTabs ? ` (${fleetTabs})` : ''}`
            : '';
          const totalDeleted =
            syncResult.deletedRequirements +
            syncResult.deletedVessels +
            syncResult.deletedVehicles +
            syncResult.deletedTrips +
            syncResult.deletedFills;
          const deletedSummary =
            totalDeleted > 0
              ? ` · ${totalDeleted} registro${totalDeleted === 1 ? '' : 's'} depurado${totalDeleted === 1 ? '' : 's'}`
              : '';
          const syncMessage = `Sincronizado y publicado en tiempo real: ${res.vessels.length} buques (${res.vesselsSheetName || 'sin pestaña'}), ${res.requirements.length} requerimientos (${res.requirementsSheetName || 'sin pestaña'})${fleetSummary}${deletedSummary}.`;

          await saveWorkspaceConfigToFirestore(siteContentRef.current, {
            spreadsheetTitle: res.spreadsheetTitle,
            vesselsSheetName: res.vesselsSheetName,
            requirementsSheetName: res.requirementsSheetName,
            vehiclesSheetName: res.vehiclesSheetName,
            tripsSheetName: res.tripsSheetName,
            fuelSheetName: res.fuelSheetName,
            lastSyncAt: stamp,
            lastSyncMessage: syncMessage,
          });

          lastSheetsSyncAtMsRef.current = Date.now();
          setLastLiveRefreshAt(formatShortTime(new Date()));

          setState((prev) => ({
            ...prev,
            vessels: syncVessels ? syncResult.mergedVessels : prev.vessels,
            requirements: syncRequirements ? syncResult.mergedRequirements : prev.requirements,
            vehicles: syncVehicles ? res.vehicles : prev.vehicles,
            vehicleTrips: syncTrips ? res.vehicleTrips : prev.vehicleTrips,
            fuelFills: syncFuel ? res.fuelFills : prev.fuelFills,
            sheetsConfig: {
              ...prev.sheetsConfig,
              spreadsheetUrl: targetUrl || prev.sheetsConfig.spreadsheetUrl,
              spreadsheetId: res.spreadsheetId,
              spreadsheetTitle: res.spreadsheetTitle,
              availableSheets: res.availableSheets,
              vesselsSheetName: res.vesselsSheetName,
              requirementsSheetName: res.requirementsSheetName,
              vehiclesSheetName: res.vehiclesSheetName,
              tripsSheetName: res.tripsSheetName,
              fuelSheetName: res.fuelSheetName,
              lastSyncAt: stamp,
              lastSyncStatus: 'synced',
              lastSyncMessage: syncMessage,
            },
          }));
        } else if (res.reason === 'unauthorized') {
          clearCachedAccessToken();
          setAccessToken(null);
          setState((prev) => ({
            ...prev,
            sheetsConfig: {
              ...prev.sheetsConfig,
              lastSyncAt: stamp,
              lastSyncStatus: 'unauthorized',
              lastSyncMessage:
                'Tu permiso temporal de Google Sheets expiró. Vuelve a pulsar «Traer de Sheets» para renovarlo.',
            },
          }));
        } else if (!silent) {
          setState((prev) => ({
            ...prev,
            sheetsConfig: {
              ...prev.sheetsConfig,
              spreadsheetUrl: targetUrl || prev.sheetsConfig.spreadsheetUrl,
              spreadsheetId: targetId,
              lastSyncAt: stamp,
              lastSyncStatus: 'error',
              lastSyncMessage: res.message,
            },
          }));
        }
      } catch (err) {
        console.error('Error publishing Sheets pull to Firestore:', err);
        if (!silent) {
          setState((prev) => ({
            ...prev,
            sheetsConfig: {
              ...prev.sheetsConfig,
              lastSyncStatus: 'error',
              lastSyncMessage:
                'Se leyó Google Sheets pero no se pudo publicar en la base compartida. Intenta nuevamente.',
            },
          }));
        }
      } finally {
        isSyncingSheetsRef.current = false;
        setIsSyncingSheets(false);
      }
    },
    [isAdminAccount, ensureSheetsAccessToken, adminUser]
  );

  // Automatic background Google Sheets sync for Admin (on tab focus/return & every 45s while visible)
  useEffect(() => {
    if (
      !isAdminAccount ||
      !accessToken ||
      !state.sheetsConfig.autoSync ||
      !state.sheetsConfig.spreadsheetId
    ) {
      return;
    }

    const AUTO_SYNC_INTERVAL_MS = 45_000;
    const FOCUS_THROTTLE_MS = 12_000;

    const triggerSilentSync = (minGapMs: number) => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastSheetsSyncAtMsRef.current < minGapMs) return;
      void handleSyncFromSheets(undefined, undefined, { silent: true });
    };

    const intervalId = window.setInterval(() => {
      triggerSilentSync(AUTO_SYNC_INTERVAL_MS - 2000);
    }, AUTO_SYNC_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentSync(FOCUS_THROTTLE_MS);
      }
    };

    const handleWindowFocus = () => {
      triggerSilentSync(FOCUS_THROTTLE_MS);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [
    isAdminAccount,
    accessToken,
    state.sheetsConfig.autoSync,
    state.sheetsConfig.spreadsheetId,
    handleSyncFromSheets,
  ]);

  // Admin Login with Google (with or without Sheets scope)
  const handleAdminGoogleLogin = async (includeSheetsScope = true) => {
    setIsLoggingInGoogle(true);
    setAuthNotice(null);
    setAuthErrorDetails(null);
    try {
      const result = await googleSignIn({ includeSheetsScope });
      if (!result) return;
      if (!isAdminEmail(result.user.email)) {
        await logout();
        setAdminUser(null);
        setAccessToken(null);
        setAuthNotice(
          'Solo la cuenta de Administrador puede ingresar con Google. Si eres operador, usa tu usuario y clave en la pestaña Usuario Operativo.'
        );
        return;
      }
      setAdminUser(result.user);
      setAccessToken(result.accessToken);
      setOperatorSession(null);
      setAdminPreviewRole('admin');
      if (
        result.accessToken &&
        sheetsConfigRef.current.autoSync &&
        sheetsConfigRef.current.spreadsheetId
      ) {
        void handleSyncFromSheets(undefined, result.accessToken);
      }
    } catch (err) {
      console.error('Admin Google login failed:', err);
      const details = formatGoogleAuthError(err);
      setAuthErrorDetails(details);
      setAuthNotice(details.message);
    } finally {
      setIsLoggingInGoogle(false);
    }
  };

  // Operator Login with Admin-assigned Username & Passcode (No Google / No Sheets)
  const handleOperatorLogin = async (username: string, passcode: string) => {
    setIsLoggingInOperator(true);
    setAuthNotice(null);
    try {
      const session = await verifyOperatorCredentials(username, passcode);
      setOperatorSession(session);
      setActiveSection('inicio');
      setLastLiveRefreshAt(formatShortTime(new Date()));
    } finally {
      setIsLoggingInOperator(false);
    }
  };

  const handleSignOut = async () => {
    setAdminStudioOpen(false);
    setRoleModalOpen(false);
    setSelectedVesselId(null);
    if (isAdminAccount) {
      await logout();
      setAdminUser(null);
      setAccessToken(null);
    }
    setOperatorSession(null);
    setAuthNotice(null);
    setSyncErrorNotice(null);
  };

  // Manual "Actualizar" button (Admin pulls fresh Sheets mirror if linked; Operators re-fetch Firestore snapshot)
  const handleRefreshLive = useCallback(async () => {
    setIsRefreshingLive(true);
    setSyncErrorNotice(null);
    try {
      if (isAdminAccount && sheetsConfigRef.current.spreadsheetId) {
        await handleSyncFromSheets();
      }
      const fresh = await refreshOperationalSnapshot();
      setState((prev) => ({
        ...prev,
        vessels: fresh.vessels,
        requirements: fresh.requirements,
        vehicles: fresh.vehicles,
        vehicleTrips: fresh.vehicleTrips,
        fuelFills: fresh.fuelFills,
      }));
      setLastLiveRefreshAt(formatShortTime(new Date()));
    } catch (err) {
      console.error('Manual live refresh failed:', err);
      setSyncErrorNotice('No se pudo actualizar en este momento. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setIsRefreshingLive(false);
    }
  }, [isAdminAccount, handleSyncFromSheets]);

  // Admin Push Pending Operational Changes to Google Sheets (always behind SheetsWriteConfirmModal)
  const handlePushPendingToSheets = useCallback(() => {
    if (!isAdminAccount) return;
    const cfg = sheetsConfigRef.current;
    if (!cfg.spreadsheetId) {
      setAdminStudioTab('sheets');
      setAdminStudioOpen(true);
      return;
    }

    const pendingVessels = state.vessels.filter((v) => v.pendingSheetsSync);
    const pendingReqs = state.requirements.filter((r) => r.pendingSheetsSync);
    const totalPending = pendingVessels.length + pendingReqs.length;
    if (totalPending === 0) return;

    const vesselPreview =
      pendingVessels.length > 0
        ? pendingVessels
            .slice(0, 4)
            .map((v) => v.buque)
            .join(', ') + (pendingVessels.length > 4 ? ` (+${pendingVessels.length - 4})` : '')
        : 'Ninguno';

    const reqPreview =
      pendingReqs.length > 0
        ? pendingReqs
            .slice(0, 3)
            .map((r) => `${r.buque || 'General'}: ${r.asunto.slice(0, 36)}`)
            .join(' · ') + (pendingReqs.length > 3 ? ` (+${pendingReqs.length - 3})` : '')
        : 'Ninguno';

    setPendingSheetsWrite({
      kind: 'batch',
      actionTitle: `¿Enviar ${totalPending} registro${totalPending === 1 ? '' : 's'} operativo${totalPending === 1 ? '' : 's'} a Google Sheets?`,
      spreadsheetTitle: cfg.spreadsheetTitle || 'Google Sheets',
      sheetName:
        [cfg.vesselsSheetName, cfg.requirementsSheetName].filter(Boolean).join(' / ') ||
        'Hojas vinculadas',
      targetRowLabel: `${totalPending} cambio${totalPending === 1 ? '' : 's'} pendiente${totalPending === 1 ? '' : 's'}`,
      confirmLabel: `Confirmar y enviar (${totalPending})`,
      summaryRows: [
        { label: `Buques pendientes (${pendingVessels.length})`, value: vesselPreview },
        { label: `Requerimientos pendientes (${pendingReqs.length})`, value: reqPreview },
        {
          label: 'Efecto',
          value: 'Actualiza filas existentes o agrega al final en Google Sheets.',
        },
      ],
      onConfirmWrite: async () => {
        setIsWritingSheets(true);
        try {
          const token = await ensureSheetsAccessToken();
          if (!token) {
            setPendingSheetsWrite(null);
            return;
          }

          let syncedCount = 0;
          const errors: string[] = [];
          const actor: WriteActorContext = {
            isAdmin: true,
            updatedBy: adminUser?.displayName || 'Administrador',
            pendingSheetsSync: false,
          };

          if (cfg.vesselsSheetName) {
            for (const vessel of pendingVessels) {
              const res = await upsertVesselInGoogleSheets(
                cfg.spreadsheetId,
                cfg.vesselsSheetName,
                vessel,
                token
              );
              if (res.unauthorized) {
                clearCachedAccessToken();
                setAccessToken(null);
                errors.push('Permiso de Google Sheets expirado. Reintenta para renovar sesión.');
                break;
              }
              if (res.ok) {
                syncedCount += 1;
                await saveVesselToFirestore(
                  { ...vessel, sheetRow: res.row ?? vessel.sheetRow, pendingSheetsSync: false },
                  actor
                );
              } else {
                errors.push(`${vessel.buque}: ${res.message}`);
              }
            }
          }

          if (cfg.requirementsSheetName && errors.length === 0) {
            for (const req of pendingReqs) {
              const res = await upsertRequirementInGoogleSheets(
                cfg.spreadsheetId,
                cfg.requirementsSheetName,
                req,
                token
              );
              if (res.unauthorized) {
                clearCachedAccessToken();
                setAccessToken(null);
                errors.push('Permiso de Google Sheets expirado. Reintenta para renovar sesión.');
                break;
              }
              if (res.ok) {
                syncedCount += 1;
                await saveRequirementToFirestore(
                  { ...req, sheetRow: res.row ?? req.sheetRow, pendingSheetsSync: false },
                  actor
                );
              } else {
                errors.push(`${req.asunto}: ${res.message}`);
              }
            }
          }

          const stamp = formatSyncTimestamp(new Date());
          const message =
            errors.length > 0
              ? `Se enviaron ${syncedCount} cambios. Detalle: ${errors[0]}`
              : `Se enviaron ${syncedCount} cambio${syncedCount === 1 ? '' : 's'} a Google Sheets correctamente.`;

          setState((prev) => ({
            ...prev,
            sheetsConfig: {
              ...prev.sheetsConfig,
              lastSyncAt: stamp,
              lastSyncStatus: errors.length > 0 ? 'error' : 'synced',
              lastSyncMessage: message,
            },
          }));

          if (errors.length === 0) {
            await saveWorkspaceConfigToFirestore(siteContentRef.current, {
              lastSyncAt: stamp,
              lastSyncMessage: message,
            });
          }

          setPendingSheetsWrite(null);
        } finally {
          setIsWritingSheets(false);
        }
      },
    });
  }, [isAdminAccount, state.vessels, state.requirements, ensureSheetsAccessToken, adminUser]);

  const selectedVessel = state.vessels.find((v) => v.id === selectedVesselId) || null;

  const handleNavigate = (section: AppSection, division?: AgencyDivision) => {
    if (section === 'finanzas' && !isAdminAccount) return;
    if (division) setActiveDivision(division);
    if (section !== 'requerimientos') setReqInitialSearch('');
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAdminStudio = (tab: AdminStudioTab = 'textos') => {
    if (!isAdminAccount || !permissions.canEditSiteContent) return;
    setAdminStudioTab(tab);
    setAdminStudioOpen(true);
  };

  const handleSaveSiteContent = (siteContent: SiteContentConfig) => {
    if (!isAdminAccount || !permissions.canEditSiteContent) return;
    setState((prev) => ({ ...prev, siteContent }));
    void saveWorkspaceConfigToFirestore(siteContent, undefined, operationalConfigRef.current).catch(
      (err) => {
        console.error('Failed to save workspace config:', err);
      }
    );
  };

  const handleSaveOperationalConfig = (operationalConfig: OperationalConfig) => {
    if (!isAdminAccount || !permissions.canEditSiteContent) return;
    setState((prev) => ({ ...prev, operationalConfig }));
    void saveWorkspaceConfigToFirestore(siteContentRef.current, undefined, operationalConfig).catch(
      (err) => {
        console.error('Failed to save operational config:', err);
      }
    );
  };

  const handleSaveSheetsConfig = (sheetsConfig: SheetsSyncConfig) => {
    if (!isAdminAccount || !permissions.canEditSiteContent) return;
    setState((prev) => ({ ...prev, sheetsConfig }));
  };

  // Real-Time Vessel Save (writes to Firestore immediately so ALL users sync live;
  // Admin can optionally push directly to Sheets with explicit confirmation)
  const handleSaveVesselLive = (vessel: Vessel, isNew: boolean) => {
    localEditVersionRef.current += 1;
    lastSheetsSyncAtMsRef.current = Date.now();
    inFlightLocalWritesRef.current += 1;
    const actor = getWriteActor(true);
    const taggedVessel: Vessel = { ...vessel, pendingSheetsSync: true };

    // Optimistic local feedback + immediate Firestore live broadcast
    setState((prev) => ({
      ...prev,
      vessels: isNew
        ? [taggedVessel, ...prev.vessels]
        : prev.vessels.map((v) => (v.id === taggedVessel.id ? taggedVessel : v)),
    }));

    void saveVesselToFirestore(taggedVessel, actor, isNew)
      .catch((err) => {
        console.error('Failed to save vessel to Firestore:', err);
        setSyncErrorNotice('No se pudo guardar el cambio del buque. Verifica tu acceso.');
      })
      .finally(() => {
        inFlightLocalWritesRef.current = Math.max(0, inFlightLocalWritesRef.current - 1);
      });

    // Operators NEVER interact with Google Sheets
    if (!isAdminAccount) return;

    const cfg = sheetsConfigRef.current;
    if (!cfg.spreadsheetId || !cfg.vesselsSheetName || !accessTokenRef.current) return;

    setPendingSheetsWrite({
      kind: 'vessel',
      actionTitle: isNew
        ? `¿Guardar también el buque «${vessel.buque}» en Google Sheets?`
        : `¿Actualizar también el buque «${vessel.buque}» en Google Sheets?`,
      spreadsheetTitle: cfg.spreadsheetTitle || 'Google Sheets',
      sheetName: cfg.vesselsSheetName,
      targetRowLabel: vessel.sheetRow ? `Fila ${vessel.sheetRow}` : 'Nueva fila disponible',
      summaryRows: [
        { label: 'Buque', value: vessel.buque },
        { label: 'División', value: vessel.division },
        { label: 'Puerto / Terminal', value: `${vessel.puerto} · ${vessel.terminal}` },
        { label: 'Estatus', value: vessel.estatus },
        { label: 'ETA / ETB / ETD', value: `${vessel.eta} / ${vessel.etb} / ${vessel.etd}` },
      ],
      onLocalOnly: () => {
        setPendingSheetsWrite(null);
      },
      onConfirmWrite: async () => {
        setIsWritingSheets(true);
        try {
          const token = await ensureSheetsAccessToken();
          if (!token) {
            setPendingSheetsWrite(null);
            return;
          }
          const res = await upsertVesselInGoogleSheets(
            cfg.spreadsheetId,
            cfg.vesselsSheetName,
            vessel,
            token
          );
          const stamp = formatSyncTimestamp(new Date());
          if (res.unauthorized) {
            clearCachedAccessToken();
            setAccessToken(null);
            setPendingSheetsWrite(null);
            return;
          }
          if (res.ok) {
            await saveVesselToFirestore(
              { ...vessel, sheetRow: res.row ?? vessel.sheetRow, pendingSheetsSync: false },
              { ...actor, pendingSheetsSync: false }
            );
            setState((prev) => ({
              ...prev,
              sheetsConfig: {
                ...prev.sheetsConfig,
                lastSyncAt: stamp,
                lastSyncStatus: 'synced',
                lastSyncMessage: res.message,
              },
            }));
          } else {
            setState((prev) => ({
              ...prev,
              sheetsConfig: {
                ...prev.sheetsConfig,
                lastSyncAt: stamp,
                lastSyncStatus: 'error',
                lastSyncMessage: res.message,
              },
            }));
          }
          setPendingSheetsWrite(null);
        } finally {
          setIsWritingSheets(false);
        }
      },
    });
  };

  // Real-Time Requirement Save (writes to Firestore immediately so ALL users sync live)
  const handleSaveRequirementLive = (req: Requirement, isNew: boolean, onAfter?: () => void) => {
    localEditVersionRef.current += 1;
    lastSheetsSyncAtMsRef.current = Date.now();
    inFlightLocalWritesRef.current += 1;
    const actor = getWriteActor(true);
    const taggedReq: Requirement = { ...req, pendingSheetsSync: true };

    setState((prev) => ({
      ...prev,
      requirements: isNew
        ? [taggedReq, ...prev.requirements]
        : prev.requirements.map((r) => (r.id === taggedReq.id ? taggedReq : r)),
    }));
    onAfter?.();

    void saveRequirementToFirestore(taggedReq, actor, isNew)
      .catch((err) => {
        console.error('Failed to save requirement to Firestore:', err);
        setSyncErrorNotice('No se pudo guardar el requerimiento. Verifica tu acceso.');
      })
      .finally(() => {
        inFlightLocalWritesRef.current = Math.max(0, inFlightLocalWritesRef.current - 1);
      });

    // Operators NEVER interact with Google Sheets
    if (!isAdminAccount) return;

    const cfg = sheetsConfigRef.current;
    if (!cfg.spreadsheetId || !cfg.requirementsSheetName || !accessTokenRef.current) return;

    setPendingSheetsWrite({
      kind: 'requirement',
      actionTitle: isNew
        ? '¿Registrar también este requerimiento en Google Sheets?'
        : '¿Actualizar también este requerimiento en Google Sheets?',
      spreadsheetTitle: cfg.spreadsheetTitle || 'Google Sheets',
      sheetName: cfg.requirementsSheetName,
      targetRowLabel: req.sheetRow ? `Fila ${req.sheetRow}` : 'Primera fila libre',
      summaryRows: [
        { label: 'Tipo', value: req.tipo },
        { label: 'Buque / Puerto', value: `${req.buque} · ${req.puerto}` },
        { label: 'Asunto', value: req.asunto },
        { label: 'Estatus', value: req.estatus },
        {
          label: 'Requerimiento',
          value:
            req.requerimiento.length > 140
              ? `${req.requerimiento.slice(0, 140)}…`
              : req.requerimiento,
        },
      ],
      onLocalOnly: () => {
        setPendingSheetsWrite(null);
      },
      onConfirmWrite: async () => {
        setIsWritingSheets(true);
        try {
          const token = await ensureSheetsAccessToken();
          if (!token) {
            setPendingSheetsWrite(null);
            return;
          }
          const res = await upsertRequirementInGoogleSheets(
            cfg.spreadsheetId,
            cfg.requirementsSheetName,
            req,
            token
          );
          const stamp = formatSyncTimestamp(new Date());
          if (res.unauthorized) {
            clearCachedAccessToken();
            setAccessToken(null);
            setPendingSheetsWrite(null);
            return;
          }
          if (res.ok) {
            await saveRequirementToFirestore(
              { ...req, sheetRow: res.row ?? req.sheetRow, pendingSheetsSync: false },
              { ...actor, pendingSheetsSync: false }
            );
            setState((prev) => ({
              ...prev,
              sheetsConfig: {
                ...prev.sheetsConfig,
                lastSyncAt: stamp,
                lastSyncStatus: 'synced',
                lastSyncMessage: res.message,
              },
            }));
          } else {
            setState((prev) => ({
              ...prev,
              sheetsConfig: {
                ...prev.sheetsConfig,
                lastSyncAt: stamp,
                lastSyncStatus: 'error',
                lastSyncMessage: res.message,
              },
            }));
          }
          setPendingSheetsWrite(null);
        } finally {
          setIsWritingSheets(false);
        }
      },
    });
  };

  const handleUpdateVessel = (updated: Vessel) => {
    if (!permissions.canEditBitacora) return;
    handleSaveVesselLive(updated, false);
  };

  const handleAddVessel = (vessel: Vessel) => {
    if (!permissions.canCreateVessel) return;
    handleSaveVesselLive(vessel, true);
  };

  const handleAddRequirement = (req: Requirement) => {
    if (!permissions.canManageRequirements) return;
    handleSaveRequirementLive(req, true);
  };

  const handleUpdateRequirement = (req: Requirement) => {
    if (!permissions.canManageRequirements) return;
    handleSaveRequirementLive(req, false);
  };

  const handleSaveService = (service: FinanceService, isEdit: boolean) => {
    if (!isAdminAccount || !permissions.canEditFinance) return;
    setState((prev) => ({
      ...prev,
      financeServices: isEdit
        ? prev.financeServices.map((s) => (s.id === service.id ? service : s))
        : [service, ...prev.financeServices],
    }));
    void saveFinanceServiceToFirestore(service).catch((err) => {
      console.error('Failed to save finance service:', err);
    });
  };

  const handleAddMovement = (movement: FinanceMovement) => {
    if (!isAdminAccount || !permissions.canEditFinance) return;
    setState((prev) => ({
      ...prev,
      financeMovements: [movement, ...prev.financeMovements],
    }));
    void saveFinanceMovementToFirestore(movement).catch((err) => {
      console.error('Failed to save finance movement:', err);
    });
  };

  const handleAnnulMovement = (
    serviceId: string,
    movementId: string,
    isInitial: boolean,
    reason: string
  ) => {
    if (!isAdminAccount || !permissions.canEditFinance) return;
    if (isInitial) {
      const target = state.financeServices.find((s) => s.id === serviceId);
      if (!target) return;
      const updated: FinanceService = {
        ...target,
        estadoAnticipoInicial: 'ANULADO',
        notaAnticipoInicial: `Anulado: ${reason}`,
      };
      handleSaveService(updated, true);
      return;
    }

    const targetMov = state.financeMovements.find((m) => m.id === movementId);
    if (!targetMov) return;
    const updatedMov: FinanceMovement = {
      ...targetMov,
      estado: 'ANULADO',
      observaciones: [targetMov.observaciones, `Anulado: ${reason}`].filter(Boolean).join(' · '),
    };
    setState((prev) => ({
      ...prev,
      financeMovements: prev.financeMovements.map((m) => (m.id === movementId ? updatedMov : m)),
    }));
    void saveFinanceMovementToFirestore(updatedMov).catch((err) => {
      console.error('Failed to annul movement:', err);
    });
  };

  const handleIdentifyPayment = (movementId: string, category: 'PROVEEDOR' | 'SUBAGENTE') => {
    if (!isAdminAccount || !permissions.canEditFinance) return;
    const targetMov = state.financeMovements.find((m) => m.id === movementId);
    if (!targetMov) return;
    const updatedMov: FinanceMovement = {
      ...targetMov,
      clase: category === 'SUBAGENTE' ? 'PAGO_SUBAGENTE' : 'PAGO_PROVEEDOR',
      categoriaContraparte: category,
      observaciones: [targetMov.observaciones, `Clasificado como ${category}`]
        .filter(Boolean)
        .join(' · '),
    };
    setState((prev) => ({
      ...prev,
      financeMovements: prev.financeMovements.map((m) => (m.id === movementId ? updatedMov : m)),
    }));
    void saveFinanceMovementToFirestore(updatedMov).catch((err) => {
      console.error('Failed to classify payment:', err);
    });
  };

  const handleSaveVehicle = (vehicle: FleetVehicle, isEdit: boolean) => {
    if (!isAdminAccount || !permissions.canManageVehicles) return;
    setState((prev) => ({
      ...prev,
      vehicles: isEdit
        ? prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v))
        : [...prev.vehicles, vehicle],
    }));
    void saveVehicleToFirestore(vehicle).catch((err) => {
      console.error('Failed to save vehicle:', err);
    });
  };

  const handleSaveTrip = (trip: VehicleTrip, isEdit: boolean) => {
    if (!permissions.canLogTripsAndFuel) return;
    if (isEdit && (!isAdminAccount || !permissions.canEditExistingRecords)) return;
    const actor = getWriteActor(false);
    setState((prev) => ({
      ...prev,
      vehicleTrips: isEdit
        ? prev.vehicleTrips.map((t) => (t.id === trip.id ? trip : t))
        : [trip, ...prev.vehicleTrips],
    }));
    void saveVehicleTripToFirestore(trip, actor).catch((err) => {
      console.error('Failed to save trip:', err);
      setSyncErrorNotice('No se pudo guardar el recorrido. Verifica tu acceso.');
    });
  };

  const handleSaveFill = (fill: FuelFill, isEdit: boolean) => {
    if (!permissions.canLogTripsAndFuel) return;
    if (isEdit && (!isAdminAccount || !permissions.canEditExistingRecords)) return;
    const actor = getWriteActor(false);
    setState((prev) => ({
      ...prev,
      fuelFills: isEdit
        ? prev.fuelFills.map((f) => (f.id === fill.id ? fill : f))
        : [fill, ...prev.fuelFills],
    }));
    void saveFuelFillToFirestore(fill, actor).catch((err) => {
      console.error('Failed to save fuel fill:', err);
      setSyncErrorNotice('No se pudo guardar la carga de combustible. Verifica tu acceso.');
    });
  };

  const handleCreateFinanceFromVessel = (vessel: Vessel) => {
    if (!isAdminAccount || !permissions.canEditFinance) return;
    setSelectedVesselId(null);
    setFinancePrefillVessel(vessel);
    setActiveSection('finanzas');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJumpToRequirements = (searchQuery?: string) => {
    setSelectedVesselId(null);
    setReqInitialSearch(searchQuery || '');
    setActiveSection('requerimientos');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Operator CRUD handlers (Admin Only -> atomic Firestore writeBatch)
  const handleCreateOperator = async (input: {
    nombre: string;
    area: string;
    username: string;
    passcode: string;
    correo: string;
  }) => {
    if (!isAdminAccount) return;
    await createOperatorAccount(input);
  };

  const handleToggleOperator = async (op: OperatorProfile) => {
    if (!isAdminAccount) return;
    await toggleOperatorAccountActive(op);
  };

  const handleResetOperatorPasscode = async (op: OperatorProfile, newPasscode: string) => {
    if (!isAdminAccount) return;
    await resetOperatorAccountPasscode(op, newPasscode);
  };

  const handleDeleteOperator = async (op: OperatorProfile) => {
    if (!isAdminAccount) return;
    await deleteOperatorAccount(op);
  };

  if (!isPublicLinkMode && isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#f5f5f7] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="mx-auto h-8 w-8 rounded-full border-2 border-[#d2d2d7] border-t-[#0071e3] animate-spin" />
          <p className="text-[13.5px] font-medium text-[#6e6e73]">
            Conectando con la plataforma en tiempo real…
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <GoogleSignInGate
        siteContent={state.siteContent}
        isSigningInGoogle={isLoggingInGoogle}
        isSigningInOperator={isLoggingInOperator}
        notice={authNotice}
        authErrorDetails={authErrorDetails}
        onAdminGoogleSignIn={() => void handleAdminGoogleLogin(true)}
        onAdminBasicGoogleSignIn={() => void handleAdminGoogleLogin(false)}
        onOperatorSignIn={handleOperatorLogin}
      />
    );
  }

  const navUserLabel = !isAdminAccount && operatorSession
    ? operatorSession.nombre
    : currentRole === 'admin'
      ? 'Administrador'
      : currentRole === 'user'
        ? previewOperator?.nombre || 'Operador'
        : 'Vista Pública';

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#1d1d1f]">
      <Navbar
        brandName={state.siteContent.brandName}
        logoImage={state.siteContent.logoImage}
        activeSection={activeSection}
        currentRole={currentRole}
        isAdminAccount={isAdminAccount}
        hideSessionControl={isPublicLinkMode}
        userLabel={navUserLabel}
        onNavigate={(sec) => handleNavigate(sec)}
        onOpenRoleSwitcher={() => setRoleModalOpen(true)}
      />

      {syncErrorNotice && (
        <div className="border-b border-[#fecaca] bg-[#fef2f2] px-5 py-2.5 text-center text-[13px] text-[#991b1b]">
          <span>{syncErrorNotice}</span>
          <button
            type="button"
            onClick={() => setSyncErrorNotice(null)}
            className="ml-3 font-semibold underline"
          >
            Ocultar
          </button>
        </div>
      )}

      <main className="flex-1">
        {activeSection === 'inicio' && (
          <HomeView
            vessels={state.vessels}
            requirements={state.requirements}
            operationalConfig={state.operationalConfig}
            financeServices={state.financeServices}
            financeMovements={state.financeMovements}
            siteContent={state.siteContent}
            sheetsConfig={state.sheetsConfig}
            isSyncingSheets={isSyncingSheets}
            isRefreshingLive={isRefreshingLive}
            lastLiveRefreshAt={lastLiveRefreshAt}
            pendingSheetsCount={pendingSheetsCount}
            isAdminAccount={isAdminAccount}
            permissions={permissions}
            activeOperatorName={activeOperatorName}
            onNavigate={handleNavigate}
            onSelectVessel={(v) => setSelectedVesselId(v.id)}
            onOpenAdminStudio={handleOpenAdminStudio}
            onOpenEmailAnalyzer={() => {
              if (permissions.canAnalyzeEmail) setEmailModalOpen(true);
            }}
            onOpenNewVessel={() => {
              if (!permissions.canCreateVessel) return;
              setOpenFleetCreateModal(true);
              handleNavigate('operaciones');
            }}
            onOpenShareRequirements={() => setHomeShareOpen(true)}
            onSyncSheets={(overrideUrl) =>
              void handleSyncFromSheets(overrideUrl ? { spreadsheetUrl: overrideUrl } : undefined)
            }
            onPushPendingToSheets={handlePushPendingToSheets}
            onRefreshLive={() => void handleRefreshLive()}
          />
        )}

        {activeSection === 'operaciones' && (
          <FleetView
            vessels={state.vessels}
            activeDivision={activeDivision}
            canCreateVessel={permissions.canCreateVessel}
            activeOperatorName={activeOperatorName}
            initialCreateOpen={openFleetCreateModal}
            onConsumeInitialCreate={() => setOpenFleetCreateModal(false)}
            onChangeDivision={setActiveDivision}
            onSelectVessel={(v) => setSelectedVesselId(v.id)}
            onAddVessel={handleAddVessel}
          />
        )}

        {activeSection === 'requerimientos' && (
          <RequirementsView
            key={`${reqInitialSearch}-${currentRole}-${operatorSession?.operatorId || previewOperatorId}`}
            requirements={state.requirements}
            companyName={state.siteContent.companyName}
            initialSearch={reqInitialSearch}
            canManageRequirements={permissions.canManageRequirements}
            canEditDetails={isAdminAccount && permissions.canManageRequirements}
            canAnalyzeEmail={permissions.canAnalyzeEmail}
            knownVessels={state.vessels.map((v) => v.buque)}
            activeOperatorName={activeOperatorName}
            onAddRequirement={handleAddRequirement}
            onUpdateRequirement={handleUpdateRequirement}
            onOpenEmailAnalyzer={() => {
              if (permissions.canAnalyzeEmail) setEmailModalOpen(true);
            }}
          />
        )}

        {activeSection === 'metricas' && (
          <MetricsView
            vessels={state.vessels}
            requirements={state.requirements}
            financeServices={state.financeServices}
            financeMovements={state.financeMovements}
            showFinanceMetrics={isAdminAccount}
          />
        )}

        {activeSection === 'combustible' && (
          <FuelView
            vehicles={state.vehicles}
            trips={state.vehicleTrips}
            fills={state.fuelFills}
            canLogTripsAndFuel={permissions.canLogTripsAndFuel}
            canManageVehicles={isAdminAccount && permissions.canManageVehicles}
            canEditExistingRecords={isAdminAccount && permissions.canEditExistingRecords}
            isAdminAccount={isAdminAccount}
            hasSheetsLinked={Boolean(state.sheetsConfig.spreadsheetId)}
            isSyncingSheets={isSyncingSheets}
            fuelSheetLabel={state.sheetsConfig.fuelSheetName}
            activeOperatorName={activeOperatorName}
            onSyncSheets={() => void handleSyncFromSheets()}
            onOpenSheetsConfig={() => handleOpenAdminStudio('sheets')}
            onSaveVehicle={handleSaveVehicle}
            onSaveTrip={handleSaveTrip}
            onSaveFill={handleSaveFill}
          />
        )}

        {activeSection === 'finanzas' && isAdminAccount && (
          <FinanceView
            services={state.financeServices}
            movements={state.financeMovements}
            prefillVessel={financePrefillVessel}
            canEditFinance={permissions.canEditFinance}
            onConsumePrefill={() => setFinancePrefillVessel(null)}
            onSaveService={handleSaveService}
            onAddMovement={handleAddMovement}
            onAnnulMovement={handleAnnulMovement}
            onIdentifyPayment={handleIdentifyPayment}
          />
        )}
      </main>

      {/* Quiet Apple-style Full-Screen Footer with ISS Brand Mark */}
      <footer className="border-t border-[#e8e8ed] bg-[#f5f5f7]">
        <div className="mx-auto w-full max-w-[1840px] px-5 py-7 sm:px-8 lg:px-12 xl:px-14 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12px] text-[#6e6e73]">
          <div className="flex items-center gap-3.5">
            {state.siteContent.logoImage && (
              <span className="inline-flex items-center rounded-lg bg-[#0e2a44] px-2 py-1 shrink-0">
                <img
                  src={state.siteContent.logoImage}
                  alt={state.siteContent.companyName}
                  referrerPolicy="no-referrer"
                  className="h-5 w-auto object-contain block"
                />
              </span>
            )}
            <div>
              <p className="font-display font-semibold text-[#1d1d1f]">
                {state.siteContent.companyName}
              </p>
              <p className="mt-0.5">{state.siteContent.footerTagline}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('operaciones', 'Charter Agent')}
              className="hover:text-[#1d1d1f]"
            >
              Charter Agent
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('operaciones', 'Husbandry Agent')}
              className="hover:text-[#1d1d1f]"
            >
              Husbandry Agent
            </button>
            {isAdminAccount && (
              <button
                type="button"
                onClick={() => handleNavigate('finanzas')}
                className="hover:text-[#1d1d1f]"
              >
                Finanzas
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Slide-over Vessel Drawer */}
      <VesselDrawer
        vessel={selectedVessel}
        requirements={state.requirements}
        operationalConfig={state.operationalConfig}
        permissions={permissions}
        activeOperatorName={activeOperatorName}
        logoImage={state.siteContent.logoImage}
        onClose={() => setSelectedVesselId(null)}
        onUpdateVessel={handleUpdateVessel}
        onCreateFinanceFromVessel={handleCreateFinanceFromVessel}
        onJumpToRequirements={handleJumpToRequirements}
        onOpenOperationalConfig={
          isAdminAccount ? () => handleOpenAdminStudio('operacion') : undefined
        }
      />

      {/* Global Maritime Email Analyzer Modal (never mounted in direct public link mode) */}
      {!isPublicLinkMode && (
        <EmailAnalyzerModal
          open={emailModalOpen && permissions.canAnalyzeEmail}
          authorName={activeOperatorName}
          knownVessels={state.vessels.map((v) => v.buque)}
          onClose={() => setEmailModalOpen(false)}
          onRegisterRequirement={(req) => {
            handleSaveRequirementLive(req, true, () => setActiveSection('requerimientos'));
          }}
        />
      )}

      {/* Session & Role Switcher Modal (never mounted in direct public link mode) */}
      {!isPublicLinkMode && (
        <RoleSwitcherModal
          open={roleModalOpen}
          isAdminAccount={isAdminAccount}
          currentRole={currentRole}
          operators={state.operators}
          activeOperatorId={previewOperator?.id || ''}
          operatorSession={operatorSession}
          adminEmail={adminUser?.email}
          onClose={() => setRoleModalOpen(false)}
          onSelectRole={(role) => {
            if (isAdminAccount) setAdminPreviewRole(role);
          }}
          onSelectOperator={(opId) => setPreviewOperatorId(opId)}
          onOpenAdminStudio={(tab) => handleOpenAdminStudio(tab || 'textos')}
          onOpenEmailAnalyzer={() => {
            if (permissions.canAnalyzeEmail) setEmailModalOpen(true);
          }}
          onSignOut={() => void handleSignOut()}
        />
      )}

      {/* Admin CMS Studio Modal (Texts, Logo & Photos, Users, Google Sheets, Operación — Admin Only) */}
      {isAdminAccount && (
        <AdminStudioModal
          open={adminStudioOpen && permissions.canEditSiteContent}
          initialTab={adminStudioTab}
          siteContent={state.siteContent}
          operationalConfig={state.operationalConfig}
          operators={state.operators}
          sheetsConfig={state.sheetsConfig}
          isSyncingSheets={isSyncingSheets}
          pendingSheetsCount={pendingSheetsCount}
          googleUserEmail={adminUser?.email}
          googleUserName={adminUser?.displayName}
          onClose={() => setAdminStudioOpen(false)}
          onSaveSiteContent={handleSaveSiteContent}
          onSaveOperationalConfig={handleSaveOperationalConfig}
          onCreateOperator={handleCreateOperator}
          onToggleOperator={handleToggleOperator}
          onResetOperatorPasscode={handleResetOperatorPasscode}
          onDeleteOperator={handleDeleteOperator}
          onSaveSheetsConfig={handleSaveSheetsConfig}
          onSyncSheetsNow={(override) => handleSyncFromSheets(override)}
          onPushPendingToSheets={handlePushPendingToSheets}
          onGoogleSignOut={handleSignOut}
        />
      )}

      {/* Global Share Requirements Report Modal */}
      <ShareRequirementsModal
        open={homeShareOpen}
        companyName={state.siteContent.companyName}
        allRequirements={state.requirements}
        defaultScope="open"
        onClose={() => setHomeShareOpen(false)}
      />

      {/* Mandatory User Confirmation Dialog Before Writing to Google Sheets (Admin Only) */}
      {isAdminAccount && (
        <SheetsWriteConfirmModal
          pending={pendingSheetsWrite}
          isWriting={isWritingSheets}
          onCancel={() => setPendingSheetsWrite(null)}
        />
      )}
    </div>
  );
}
