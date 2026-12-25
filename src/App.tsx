import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  AgencyDivision,
  AppSection,
  FinanceMovement,
  FinanceService,
  FleetVehicle,
  FuelFill,
  IssAppState,
  OperatorProfile,
  Requirement,
  SheetsSyncConfig,
  SiteContentConfig,
  UserRole,
  VehicleTrip,
  Vessel,
} from './types/iss.ts';
import {
  DEFAULT_OPERATORS,
  DEFAULT_SHEETS_CONFIG,
  DEFAULT_SITE_CONTENT,
  SEED_DATA,
} from './data/seed.ts';
import { getRolePermissions } from './utils/permissions.ts';
import { normalizeVesselStatus } from './utils/maritime.ts';
import {
  isValidAppsScriptUrl,
  pullFromGoogleSheets,
  pushToGoogleSheets,
} from './utils/sheetsSync.ts';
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

const LEGACY_STORAGE_KEY = 'iss_marine_operations_state_v1';
const STORAGE_KEY = 'iss_marine_operations_state_v2';
const ROLE_STORAGE_KEY = 'iss_marine_operations_role_v1';

function loadInitialState(): IssAppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Preserve custom branding / Sheets URL from v1 while starting with zero demo records
      const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        try {
          const legacy = JSON.parse(legacyRaw) as Partial<IssAppState>;
          window.localStorage.removeItem(LEGACY_STORAGE_KEY);
          return {
            ...SEED_DATA,
            siteContent: {
              ...DEFAULT_SITE_CONTENT,
              ...(legacy.siteContent || {}),
              logoImage: legacy.siteContent?.logoImage || DEFAULT_SITE_CONTENT.logoImage,
            },
            sheetsConfig: {
              ...DEFAULT_SHEETS_CONFIG,
              ...(legacy.sheetsConfig || {}),
              scriptUrl: legacy.sheetsConfig?.scriptUrl || DEFAULT_SHEETS_CONFIG.scriptUrl,
            },
          };
        } catch {
          window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        }
      }
      return SEED_DATA;
    }
    const parsed = JSON.parse(raw) as Partial<IssAppState>;
    if (!parsed || !Array.isArray(parsed.vessels) || !Array.isArray(parsed.financeServices)) {
      return SEED_DATA;
    }
    return {
      vessels: parsed.vessels.map((v) => ({
        ...v,
        estatus: normalizeVesselStatus(v.estatus),
      })),
      requirements: Array.isArray(parsed.requirements) ? parsed.requirements : [],
      financeServices: parsed.financeServices,
      financeMovements: Array.isArray(parsed.financeMovements) ? parsed.financeMovements : [],
      vehicles: Array.isArray(parsed.vehicles) ? parsed.vehicles : [],
      vehicleTrips: Array.isArray(parsed.vehicleTrips) ? parsed.vehicleTrips : [],
      fuelFills: Array.isArray(parsed.fuelFills) ? parsed.fuelFills : [],
      siteContent: {
        ...DEFAULT_SITE_CONTENT,
        ...(parsed.siteContent || {}),
        logoImage: parsed.siteContent?.logoImage || DEFAULT_SITE_CONTENT.logoImage,
      },
      operators: Array.isArray(parsed.operators) ? parsed.operators : DEFAULT_OPERATORS,
      sheetsConfig: {
        ...DEFAULT_SHEETS_CONFIG,
        ...(parsed.sheetsConfig || {}),
        scriptUrl: parsed.sheetsConfig?.scriptUrl || DEFAULT_SHEETS_CONFIG.scriptUrl,
      },
    };
  } catch {
    return SEED_DATA;
  }
}

function loadInitialRole(): UserRole {
  try {
    const saved = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (saved === 'admin' || saved === 'user' || saved === 'public') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'admin';
}

function formatSyncTimestamp(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm}`;
}

export default function App() {
  const [state, setState] = useState<IssAppState>(() => loadInitialState());
  const [currentRole, setCurrentRole] = useState<UserRole>(() => loadInitialRole());
  const [activeOperatorId, setActiveOperatorId] = useState<string>(
    () => state.operators.find((o) => o.activo)?.id || state.operators[0]?.id || ''
  );
  const [activeSection, setActiveSection] = useState<AppSection>('inicio');
  const [activeDivision, setActiveDivision] = useState<AgencyDivision>('Charter Agent');
  const [selectedVesselId, setSelectedVesselId] = useState<string | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [adminStudioOpen, setAdminStudioOpen] = useState(false);
  const [adminStudioTab, setAdminStudioTab] = useState<AdminStudioTab>('textos');
  const [homeShareOpen, setHomeShareOpen] = useState(false);
  const [reqInitialSearch, setReqInitialSearch] = useState('');
  const [financePrefillVessel, setFinancePrefillVessel] = useState<Vessel | null>(null);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);

  const sheetsConfigRef = useRef(state.sheetsConfig);
  sheetsConfigRef.current = state.sheetsConfig;

  const permissions = useMemo(() => getRolePermissions(currentRole), [currentRole]);

  const activeOperator = useMemo(() => {
    const activeList = state.operators.filter((o) => o.activo);
    return activeList.find((o) => o.id === activeOperatorId) || activeList[0] || state.operators[0];
  }, [state.operators, activeOperatorId]);

  const activeOperatorName =
    currentRole === 'user'
      ? activeOperator?.nombre || 'Operador ISS'
      : currentRole === 'admin'
        ? 'Administrador'
        : undefined;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues gracefully
    }
  }, [state]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ROLE_STORAGE_KEY, currentRole);
    } catch {
      // Ignore storage errors
    }
  }, [currentRole]);

  // Bidirectional Pull from Google Sheets (Control Marítimo + Registro General + opcionales)
  const handleSyncFromSheets = useCallback(async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? sheetsConfigRef.current.scriptUrl).trim();
    if (!isValidAppsScriptUrl(targetUrl)) return;

    setIsSyncingSheets(true);
    try {
      const res = await pullFromGoogleSheets(targetUrl);
      const stamp = formatSyncTimestamp(new Date());

      if (res.ok) {
        setState((prev) => ({
          ...prev,
          vessels: res.vessels,
          requirements: res.requirements,
          financeServices: Array.isArray(res.financeServices)
            ? res.financeServices
            : prev.financeServices,
          financeMovements: Array.isArray(res.financeMovements)
            ? res.financeMovements
            : prev.financeMovements,
          vehicles: Array.isArray(res.vehicles) ? res.vehicles : prev.vehicles,
          vehicleTrips: Array.isArray(res.vehicleTrips)
            ? res.vehicleTrips
            : prev.vehicleTrips,
          fuelFills: Array.isArray(res.fuelFills) ? res.fuelFills : prev.fuelFills,
          sheetsConfig: {
            ...prev.sheetsConfig,
            scriptUrl: targetUrl,
            lastSyncAt: stamp,
            lastSyncStatus: 'synced',
            lastSyncMessage: `Sincronizado: ${res.vessels.length} buques en Control Marítimo y ${res.requirements.length} registros en Registro General.`,
          },
        }));
      } else {
        setState((prev) => ({
          ...prev,
          sheetsConfig: {
            ...prev.sheetsConfig,
            scriptUrl: targetUrl,
            lastSyncAt: stamp,
            lastSyncStatus: res.reason === 'needs_bridge' ? 'needs_bridge' : 'error',
            lastSyncMessage: res.message,
          },
        }));
      }
    } finally {
      setIsSyncingSheets(false);
    }
  }, []);

  // Auto-sync on initial load if configured
  const didInitialSync = useRef(false);
  useEffect(() => {
    if (didInitialSync.current) return;
    didInitialSync.current = true;
    if (state.sheetsConfig.autoSync && isValidAppsScriptUrl(state.sheetsConfig.scriptUrl)) {
      void handleSyncFromSheets();
    }
  }, [handleSyncFromSheets, state.sheetsConfig.autoSync, state.sheetsConfig.scriptUrl]);

  // Helper to push writes to Google Sheets without blocking UI
  const dispatchSheetsWrite = useCallback(
    async (
      action: Parameters<typeof pushToGoogleSheets>[1],
      payload: Record<string, unknown>,
      onRowAssigned?: (row: number) => void
    ) => {
      const cfg = sheetsConfigRef.current;
      if (!cfg.autoSync || !isValidAppsScriptUrl(cfg.scriptUrl)) return;
      const res = await pushToGoogleSheets(cfg.scriptUrl, action, payload);
      const stamp = formatSyncTimestamp(new Date());
      if (res.ok) {
        if (res.row && onRowAssigned) {
          onRowAssigned(res.row);
        }
        setState((prev) => ({
          ...prev,
          sheetsConfig: {
            ...prev.sheetsConfig,
            lastSyncAt: stamp,
            lastSyncStatus: 'synced',
            lastSyncMessage: res.message,
          },
        }));
      } else if (res.needsBridge) {
        setState((prev) => ({
          ...prev,
          sheetsConfig: {
            ...prev.sheetsConfig,
            lastSyncAt: stamp,
            lastSyncStatus: 'needs_bridge',
            lastSyncMessage: res.message,
          },
        }));
      }
    },
    []
  );

  const selectedVessel = state.vessels.find((v) => v.id === selectedVesselId) || null;

  const handleNavigate = (section: AppSection, division?: AgencyDivision) => {
    if (division) setActiveDivision(division);
    if (section !== 'requerimientos') setReqInitialSearch('');
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAdminStudio = (tab: AdminStudioTab = 'textos') => {
    if (!permissions.canEditSiteContent) return;
    setAdminStudioTab(tab);
    setAdminStudioOpen(true);
  };

  const handleSaveSiteContent = (siteContent: SiteContentConfig) => {
    if (!permissions.canEditSiteContent) return;
    setState((prev) => ({ ...prev, siteContent }));
  };

  const handleSaveSheetsConfig = (sheetsConfig: SheetsSyncConfig) => {
    if (!permissions.canEditSiteContent) return;
    setState((prev) => ({ ...prev, sheetsConfig }));
  };

  const handleSaveOperators = (operators: OperatorProfile[]) => {
    if (!permissions.canManageUsers) return;
    setState((prev) => ({ ...prev, operators }));
    if (!operators.some((o) => o.id === activeOperatorId && o.activo)) {
      const firstActive = operators.find((o) => o.activo) || operators[0];
      if (firstActive) setActiveOperatorId(firstActive.id);
    }
  };

  const handleUpdateVessel = (updated: Vessel) => {
    if (!permissions.canEditBitacora) return;
    setState((prev) => ({
      ...prev,
      vessels: prev.vessels.map((v) => (v.id === updated.id ? updated : v)),
    }));
    void dispatchSheetsWrite('upsertVessel', { vessel: updated }, (row) => {
      setState((prev) => ({
        ...prev,
        vessels: prev.vessels.map((v) =>
          v.id === updated.id ? { ...v, sheetRow: row } : v
        ),
      }));
    });
  };

  const handleAddVessel = (vessel: Vessel) => {
    if (!permissions.canCreateVessel) return;
    setState((prev) => ({
      ...prev,
      vessels: [vessel, ...prev.vessels],
    }));
    void dispatchSheetsWrite('upsertVessel', { vessel }, (row) => {
      setState((prev) => ({
        ...prev,
        vessels: prev.vessels.map((v) =>
          v.id === vessel.id ? { ...v, sheetRow: row } : v
        ),
      }));
    });
  };

  const handleAddRequirement = (req: Requirement) => {
    if (!permissions.canManageRequirements) return;
    setState((prev) => ({
      ...prev,
      requirements: [req, ...prev.requirements],
    }));
    void dispatchSheetsWrite('upsertRequirement', { requirement: req }, (row) => {
      setState((prev) => ({
        ...prev,
        requirements: prev.requirements.map((r) =>
          r.id === req.id ? { ...r, sheetRow: row } : r
        ),
      }));
    });
  };

  const handleUpdateRequirement = (req: Requirement) => {
    if (!permissions.canManageRequirements) return;
    setState((prev) => ({
      ...prev,
      requirements: prev.requirements.map((r) => (r.id === req.id ? req : r)),
    }));
    void dispatchSheetsWrite('upsertRequirement', { requirement: req }, (row) => {
      setState((prev) => ({
        ...prev,
        requirements: prev.requirements.map((r) =>
          r.id === req.id ? { ...r, sheetRow: row } : r
        ),
      }));
    });
  };

  const handleSaveService = (service: FinanceService, isEdit: boolean) => {
    if (!permissions.canEditFinance) return;
    setState((prev) => ({
      ...prev,
      financeServices: isEdit
        ? prev.financeServices.map((s) => (s.id === service.id ? service : s))
        : [service, ...prev.financeServices],
    }));
    void dispatchSheetsWrite('saveFinanceService', { service, isEdit });
  };

  const handleAddMovement = (movement: FinanceMovement) => {
    if (!permissions.canEditFinance) return;
    setState((prev) => ({
      ...prev,
      financeMovements: [movement, ...prev.financeMovements],
    }));
    void dispatchSheetsWrite('addFinanceMovement', { movement });
  };

  const handleAnnulMovement = (
    serviceId: string,
    movementId: string,
    isInitial: boolean,
    reason: string
  ) => {
    if (!permissions.canEditFinance) return;
    setState((prev) => {
      if (isInitial) {
        return {
          ...prev,
          financeServices: prev.financeServices.map((s) =>
            s.id === serviceId
              ? {
                  ...s,
                  estadoAnticipoInicial: 'ANULADO',
                  notaAnticipoInicial: `Anulado: ${reason}`,
                }
              : s
          ),
        };
      }
      return {
        ...prev,
        financeMovements: prev.financeMovements.map((m) =>
          m.id === movementId
            ? {
                ...m,
                estado: 'ANULADO',
                observaciones: [m.observaciones, `Anulado: ${reason}`].filter(Boolean).join(' · '),
              }
            : m
        ),
      };
    });
    void dispatchSheetsWrite('annulFinanceMovement', { serviceId, movementId, isInitial, reason });
  };

  const handleIdentifyPayment = (movementId: string, category: 'PROVEEDOR' | 'SUBAGENTE') => {
    if (!permissions.canEditFinance) return;
    setState((prev) => ({
      ...prev,
      financeMovements: prev.financeMovements.map((m) =>
        m.id === movementId
          ? {
              ...m,
              clase: category === 'SUBAGENTE' ? 'PAGO_SUBAGENTE' : 'PAGO_PROVEEDOR',
              categoriaContraparte: category,
              observaciones: [m.observaciones, `Clasificado como ${category}`].filter(Boolean).join(' · '),
            }
          : m
      ),
    }));
    void dispatchSheetsWrite('classifyFinanceMovement', { movementId, category });
  };

  const handleSaveVehicle = (vehicle: FleetVehicle, isEdit: boolean) => {
    if (!permissions.canManageVehicles) return;
    setState((prev) => ({
      ...prev,
      vehicles: isEdit
        ? prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v))
        : [...prev.vehicles, vehicle],
    }));
    void dispatchSheetsWrite('saveVehicleRecord', { kind: 'vehicle', record: vehicle });
  };

  const handleSaveTrip = (trip: VehicleTrip, isEdit: boolean) => {
    if (!permissions.canLogTripsAndFuel) return;
    setState((prev) => ({
      ...prev,
      vehicleTrips: isEdit
        ? prev.vehicleTrips.map((t) => (t.id === trip.id ? trip : t))
        : [trip, ...prev.vehicleTrips],
    }));
    void dispatchSheetsWrite('saveVehicleRecord', { kind: 'trip', record: trip });
  };

  const handleSaveFill = (fill: FuelFill, isEdit: boolean) => {
    if (!permissions.canLogTripsAndFuel) return;
    setState((prev) => ({
      ...prev,
      fuelFills: isEdit
        ? prev.fuelFills.map((f) => (f.id === fill.id ? fill : f))
        : [fill, ...prev.fuelFills],
    }));
    void dispatchSheetsWrite('saveVehicleRecord', { kind: 'fuel', record: fill });
  };

  const handleCreateFinanceFromVessel = (vessel: Vessel) => {
    if (!permissions.canEditFinance) return;
    setSelectedVesselId(null);
    setFinancePrefillVessel(vessel);
    setActiveSection('finanzas');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJumpToRequirements = (vesselName: string) => {
    setSelectedVesselId(null);
    setReqInitialSearch(vesselName);
    setActiveSection('requerimientos');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetDemo = () => {
    if (!permissions.canResetDemo) return;
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    setState((prev) => ({
      ...SEED_DATA,
      siteContent: prev.siteContent,
      sheetsConfig: prev.sheetsConfig,
      operators: prev.operators,
    }));
    void handleSyncFromSheets();
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#1d1d1f]">
      <Navbar
        brandName={state.siteContent.brandName}
        logoImage={state.siteContent.logoImage}
        activeSection={activeSection}
        currentRole={currentRole}
        onNavigate={(sec) => handleNavigate(sec)}
        onOpenRoleSwitcher={() => setRoleModalOpen(true)}
      />

      <main className="flex-1">
        {activeSection === 'inicio' && (
          <HomeView
            vessels={state.vessels}
            requirements={state.requirements}
            financeServices={state.financeServices}
            financeMovements={state.financeMovements}
            siteContent={state.siteContent}
            sheetsConfig={state.sheetsConfig}
            isSyncingSheets={isSyncingSheets}
            permissions={permissions}
            activeOperatorName={activeOperatorName}
            onNavigate={handleNavigate}
            onSelectVessel={(v) => setSelectedVesselId(v.id)}
            onOpenAdminStudio={handleOpenAdminStudio}
            onOpenEmailAnalyzer={() => {
              if (permissions.canAnalyzeEmail) setEmailModalOpen(true);
            }}
            onOpenShareRequirements={() => setHomeShareOpen(true)}
            onSyncSheets={() => void handleSyncFromSheets()}
          />
        )}

        {activeSection === 'operaciones' && (
          <FleetView
            vessels={state.vessels}
            activeDivision={activeDivision}
            canCreateVessel={permissions.canCreateVessel}
            onChangeDivision={setActiveDivision}
            onSelectVessel={(v) => setSelectedVesselId(v.id)}
            onAddVessel={handleAddVessel}
          />
        )}

        {activeSection === 'requerimientos' && (
          <RequirementsView
            key={`${reqInitialSearch}-${currentRole}-${activeOperatorId}`}
            requirements={state.requirements}
            companyName={state.siteContent.companyName}
            initialSearch={reqInitialSearch}
            canManageRequirements={permissions.canManageRequirements}
            canAnalyzeEmail={permissions.canAnalyzeEmail}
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
          />
        )}

        {activeSection === 'combustible' && (
          <FuelView
            vehicles={state.vehicles}
            trips={state.vehicleTrips}
            fills={state.fuelFills}
            canLogTripsAndFuel={permissions.canLogTripsAndFuel}
            canManageVehicles={permissions.canManageVehicles}
            activeOperatorName={activeOperatorName}
            onSaveVehicle={handleSaveVehicle}
            onSaveTrip={handleSaveTrip}
            onSaveFill={handleSaveFill}
          />
        )}

        {activeSection === 'finanzas' && (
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
            <button
              type="button"
              onClick={() => handleNavigate('finanzas')}
              className="hover:text-[#1d1d1f]"
            >
              Finanzas
            </button>
            {permissions.canResetDemo && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1 text-[#86868b] hover:text-[#1d1d1f]"
              >
                <RotateCcw className="h-3 w-3" /> Limpiar caché y recargar Sheets
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Slide-over Vessel Drawer */}
      <VesselDrawer
        vessel={selectedVessel}
        requirements={state.requirements}
        permissions={permissions}
        activeOperatorName={activeOperatorName}
        logoImage={state.siteContent.logoImage}
        onClose={() => setSelectedVesselId(null)}
        onUpdateVessel={handleUpdateVessel}
        onCreateFinanceFromVessel={handleCreateFinanceFromVessel}
        onJumpToRequirements={handleJumpToRequirements}
      />

      {/* Global Maritime Email Analyzer Modal */}
      <EmailAnalyzerModal
        open={emailModalOpen && permissions.canAnalyzeEmail}
        authorName={activeOperatorName}
        knownVessels={state.vessels.map((v) => v.buque)}
        onClose={() => setEmailModalOpen(false)}
        onRegisterRequirement={(req) => {
          handleAddRequirement(req);
          setActiveSection('requerimientos');
        }}
      />

      {/* Role / View Switcher Modal */}
      <RoleSwitcherModal
        open={roleModalOpen}
        currentRole={currentRole}
        operators={state.operators}
        activeOperatorId={activeOperator?.id || ''}
        onClose={() => setRoleModalOpen(false)}
        onSelectRole={(role) => setCurrentRole(role)}
        onSelectOperator={(opId) => setActiveOperatorId(opId)}
        onOpenAdminStudio={(tab) => handleOpenAdminStudio(tab || 'textos')}
        onOpenEmailAnalyzer={() => {
          if (permissions.canAnalyzeEmail) setEmailModalOpen(true);
        }}
      />

      {/* Admin CMS Studio Modal (Texts, Logo & Photos, Users, Google Sheets) */}
      <AdminStudioModal
        open={adminStudioOpen && permissions.canEditSiteContent}
        initialTab={adminStudioTab}
        siteContent={state.siteContent}
        operators={state.operators}
        sheetsConfig={state.sheetsConfig}
        isSyncingSheets={isSyncingSheets}
        onClose={() => setAdminStudioOpen(false)}
        onSaveSiteContent={handleSaveSiteContent}
        onSaveOperators={handleSaveOperators}
        onSaveSheetsConfig={handleSaveSheetsConfig}
        onSyncSheetsNow={handleSyncFromSheets}
      />

      {/* Global Share Requirements Report Modal (launched from Inicio) */}
      <ShareRequirementsModal
        open={homeShareOpen}
        companyName={state.siteContent.companyName}
        allRequirements={state.requirements}
        defaultScope="open"
        onClose={() => setHomeShareOpen(false)}
      />
    </div>
  );
}
