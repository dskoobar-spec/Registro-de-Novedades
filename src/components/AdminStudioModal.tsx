import React, { useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  RotateCcw,
  Trash2,
  Type,
  Upload,
  UserPlus,
  Users,
  Check,
  FileSpreadsheet,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  LogOut,
  KeyRound,
  Copy,
  UploadCloud,
  SlidersHorizontal,
  Plus,
  Link2,
} from 'lucide-react';
import type {
  OperationalConfig,
  OperatorProfile,
  SheetsSyncConfig,
  SiteContentConfig,
} from '../types/iss.ts';
import { DEFAULT_OPERATIONAL_CONFIG, DEFAULT_SITE_CONTENT } from '../data/seed.ts';
import { buildSpreadsheetWebUrl, extractSpreadsheetId } from '../utils/sheetsSync.ts';
import { normalizeOperatorUsername } from '../utils/operatorCrypto.ts';
import { buildPublicViewUrl } from '../utils/publicLink.ts';
import { Modal } from './Modal.tsx';

export type AdminStudioTab = 'textos' | 'fotos' | 'usuarios' | 'sheets' | 'operacion';

interface AdminStudioModalProps {
  open: boolean;
  initialTab?: AdminStudioTab;
  siteContent: SiteContentConfig;
  operationalConfig: OperationalConfig;
  operators: OperatorProfile[];
  sheetsConfig: SheetsSyncConfig;
  isSyncingSheets: boolean;
  pendingSheetsCount: number;
  googleUserEmail?: string | null;
  googleUserName?: string | null;
  onClose: () => void;
  onSaveSiteContent: (content: SiteContentConfig) => void;
  onSaveOperationalConfig: (config: OperationalConfig) => void;
  onCreateOperator: (input: {
    nombre: string;
    area: string;
    username: string;
    passcode: string;
    correo: string;
  }) => Promise<void>;
  onToggleOperator: (op: OperatorProfile) => Promise<void>;
  onResetOperatorPasscode: (op: OperatorProfile, newPasscode: string) => Promise<void>;
  onDeleteOperator: (op: OperatorProfile) => Promise<void>;
  onSaveSheetsConfig: (config: SheetsSyncConfig) => void;
  onSyncSheetsNow: (override?: {
    spreadsheetUrl?: string;
    vesselsSheetName?: string;
    requirementsSheetName?: string;
    vehiclesSheetName?: string;
    tripsSheetName?: string;
    fuelSheetName?: string;
  }) => Promise<void>;
  onPushPendingToSheets: () => void;
  onGoogleSignOut: () => Promise<void>;
}

function compressImageToDataUrl(
  file: File,
  maxDim = 1100,
  preserveAlpha = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * ratio));
        const height = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const result = preserveAlpha
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.8);
        if (result.length > 340000) {
          resolve(canvas.toDataURL('image/jpeg', 0.65));
        } else {
          resolve(result);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AdminStudioModal({
  open,
  initialTab = 'textos',
  siteContent,
  operationalConfig,
  operators,
  sheetsConfig,
  isSyncingSheets,
  pendingSheetsCount,
  googleUserEmail,
  googleUserName,
  onClose,
  onSaveSiteContent,
  onSaveOperationalConfig,
  onCreateOperator,
  onToggleOperator,
  onResetOperatorPasscode,
  onDeleteOperator,
  onSaveSheetsConfig,
  onSyncSheetsNow,
  onPushPendingToSheets,
  onGoogleSignOut,
}: AdminStudioModalProps) {
  const [tab, setTab] = useState<AdminStudioTab>(initialTab);
  const [draft, setDraft] = useState<SiteContentConfig>(siteContent);
  const [opCfgDraft, setOpCfgDraft] = useState<OperationalConfig>(operationalConfig);
  const [newCharterTask, setNewCharterTask] = useState('');
  const [newHusbandryTask, setNewHusbandryTask] = useState('');
  const [spreadsheetUrlDraft, setSpreadsheetUrlDraft] = useState(sheetsConfig.spreadsheetUrl);
  const [vesselsSheetDraft, setVesselsSheetDraft] = useState(sheetsConfig.vesselsSheetName);
  const [reqSheetDraft, setReqSheetDraft] = useState(sheetsConfig.requirementsSheetName);
  const [vehiclesSheetDraft, setVehiclesSheetDraft] = useState(sheetsConfig.vehiclesSheetName || '');
  const [tripsSheetDraft, setTripsSheetDraft] = useState(sheetsConfig.tripsSheetName || '');
  const [fuelSheetDraft, setFuelSheetDraft] = useState(sheetsConfig.fuelSheetName || '');
  const [autoSyncDraft, setAutoSyncDraft] = useState(sheetsConfig.autoSync);
  const [savedToast, setSavedToast] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // New operator form (username + passcode assigned by Admin)
  const [opNombre, setOpNombre] = useState('');
  const [opArea, setOpArea] = useState('');
  const [opUsername, setOpUsername] = useState('');
  const [opPasscode, setOpPasscode] = useState('');
  const [opCorreo, setOpCorreo] = useState('');
  const [opBusy, setOpBusy] = useState(false);
  const [opError, setOpError] = useState('');
  const [createdCreds, setCreatedCreds] = useState<{
    nombre: string;
    username: string;
    passcode: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [copiedPublicUrl, setCopiedPublicUrl] = useState(false);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasscode, setResetPasscode] = useState('');
  const publicViewUrl =
    typeof window !== 'undefined' ? buildPublicViewUrl(window.location.href) : '?vista=publica';

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setDraft(siteContent);
    setOpCfgDraft(operationalConfig);
    setNewCharterTask('');
    setNewHusbandryTask('');
    setSpreadsheetUrlDraft(sheetsConfig.spreadsheetUrl);
    setVesselsSheetDraft(sheetsConfig.vesselsSheetName);
    setReqSheetDraft(sheetsConfig.requirementsSheetName);
    setVehiclesSheetDraft(sheetsConfig.vehiclesSheetName || '');
    setTripsSheetDraft(sheetsConfig.tripsSheetName || '');
    setFuelSheetDraft(sheetsConfig.fuelSheetName || '');
    setAutoSyncDraft(sheetsConfig.autoSync);
    setSavedToast(false);
    setPhotoError('');
    setOpError('');
    setCreatedCreds(null);
    setResetTargetId(null);
    setResetPasscode('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab]);

  useEffect(() => {
    setVesselsSheetDraft(sheetsConfig.vesselsSheetName);
    setReqSheetDraft(sheetsConfig.requirementsSheetName);
    setVehiclesSheetDraft(sheetsConfig.vehiclesSheetName || '');
    setTripsSheetDraft(sheetsConfig.tripsSheetName || '');
    setFuelSheetDraft(sheetsConfig.fuelSheetName || '');
  }, [
    sheetsConfig.vesselsSheetName,
    sheetsConfig.requirementsSheetName,
    sheetsConfig.vehiclesSheetName,
    sheetsConfig.tripsSheetName,
    sheetsConfig.fuelSheetName,
  ]);

  const updateField = <K extends keyof SiteContentConfig>(key: K, value: SiteContentConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveContent = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSiteContent(draft);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const handlePhotoUpload = async (
    key: 'logoImage' | 'heroImage',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setPhotoError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const isLogo = key === 'logoImage';
      const dataUrl = await compressImageToDataUrl(file, isLogo ? 720 : 1400, isLogo);
      const next = { ...draft, [key]: dataUrl };
      setDraft(next);
      onSaveSiteContent(next);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2200);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Error al procesar la imagen.');
    } finally {
      e.target.value = '';
    }
  };

  const handleResetPhoto = (key: 'logoImage' | 'heroImage') => {
    const next = { ...draft, [key]: DEFAULT_SITE_CONTENT[key] };
    setDraft(next);
    onSaveSiteContent(next);
  };

  const handleAddOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpError('');
    const finalUsername = normalizeOperatorUsername(opUsername || opNombre);
    if (!opNombre.trim() || !opArea.trim() || !finalUsername || opPasscode.trim().length < 4) {
      setOpError(
        'Completa nombre, puerto/área, usuario (mín. 3 letras) y clave de acceso (mín. 4 caracteres).'
      );
      return;
    }
    if (operators.some((o) => o.username.toLowerCase() === finalUsername.toLowerCase())) {
      setOpError(`El usuario "${finalUsername}" ya existe. Elige un identificador distinto.`);
      return;
    }

    setOpBusy(true);
    try {
      await onCreateOperator({
        nombre: opNombre.trim(),
        area: opArea.trim(),
        username: finalUsername,
        passcode: opPasscode.trim(),
        correo: opCorreo.trim(),
      });
      setCreatedCreds({
        nombre: opNombre.trim(),
        username: finalUsername,
        passcode: opPasscode.trim(),
      });
      setCopiedCreds(false);
      setOpNombre('');
      setOpArea('');
      setOpUsername('');
      setOpPasscode('');
      setOpCorreo('');
    } catch (err) {
      setOpError(err instanceof Error ? err.message : 'No se pudo crear el usuario operativo.');
    } finally {
      setOpBusy(false);
    }
  };

  const handleToggleOperator = async (op: OperatorProfile) => {
    setOpError('');
    setOpBusy(true);
    try {
      await onToggleOperator(op);
    } catch (err) {
      setOpError(err instanceof Error ? err.message : 'Error al cambiar estatus del usuario.');
    } finally {
      setOpBusy(false);
    }
  };

  const handleResetPasscodeSubmit = async (op: OperatorProfile) => {
    if (resetPasscode.trim().length < 4) {
      setOpError('La nueva clave debe tener al menos 4 caracteres.');
      return;
    }
    setOpError('');
    setOpBusy(true);
    try {
      await onResetOperatorPasscode(op, resetPasscode.trim());
      setCreatedCreds({
        nombre: op.nombre,
        username: op.username,
        passcode: resetPasscode.trim(),
      });
      setCopiedCreds(false);
      setResetTargetId(null);
      setResetPasscode('');
    } catch (err) {
      setOpError(err instanceof Error ? err.message : 'No se pudo actualizar la clave.');
    } finally {
      setOpBusy(false);
    }
  };

  const handleDeleteOperator = async (op: OperatorProfile) => {
    setOpError('');
    setOpBusy(true);
    try {
      await onDeleteOperator(op);
    } catch (err) {
      setOpError(err instanceof Error ? err.message : 'No se pudo eliminar el usuario.');
    } finally {
      setOpBusy(false);
    }
  };

  const parsedSpreadsheetId = extractSpreadsheetId(spreadsheetUrlDraft);

  const handleSaveSheets = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = spreadsheetUrlDraft.trim();
    const id = extractSpreadsheetId(cleanedUrl) || '';
    onSaveSheetsConfig({
      ...sheetsConfig,
      spreadsheetUrl: cleanedUrl,
      spreadsheetId: id,
      vesselsSheetName: vesselsSheetDraft,
      requirementsSheetName: reqSheetDraft,
      vehiclesSheetName: vehiclesSheetDraft,
      tripsSheetName: tripsSheetDraft,
      fuelSheetName: fuelSheetDraft,
      autoSync: autoSyncDraft,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const photoSlots: Array<{
    key: 'logoImage' | 'heroImage';
    title: string;
    hint: string;
    darkPreview?: boolean;
  }> = [
    {
      key: 'logoImage',
      title: 'Logotipo oficial (Barra superior, Portada y Ficha)',
      hint: 'PNG con fondo transparente recomendado (actual: Inchcape Shipping Services).',
      darkPreview: true,
    },
    {
      key: 'heroImage',
      title: 'Fotografía de portada (Hero)',
      hint: 'Se muestra en el banner principal de Inicio (formato panorámico 16:9).',
    },
  ];

  const urlValid = Boolean(parsedSpreadsheetId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Panel de Administración"
      subtitle="Edita textos de la plataforma, logotipo, usuarios operativos y enlace bidireccional con Google Sheets."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-6">
        {/* Tabs + Saved Feedback */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl bg-[#f5f5f7] p-1">
            {(
              [
                { id: 'textos', label: 'Textos', icon: Type },
                { id: 'fotos', label: 'Logo y fotos', icon: ImageIcon },
                { id: 'usuarios', label: `Usuarios (${operators.length})`, icon: Users },
                { id: 'operacion', label: 'Operación', icon: SlidersHorizontal },
                { id: 'sheets', label: 'Google Sheets', icon: FileSpreadsheet },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                    tab === item.id
                      ? 'bg-white text-[#1d1d1f] shadow-xs'
                      : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {savedToast && (
            <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#15803d]">
              <Check className="h-4 w-4" /> Cambios publicados
            </span>
          )}
        </div>

        {/* TAB 1: TEXTS & COPY */}
        {tab === 'textos' && (
          <form onSubmit={handleSaveContent} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">Nombre corto en barra superior</span>
                <input
                  type="text"
                  value={draft.brandName}
                  onChange={(e) => updateField('brandName', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">Razón social / Encabezado</span>
                <input
                  type="text"
                  value={draft.heroEyebrow}
                  onChange={(e) => {
                    updateField('heroEyebrow', e.target.value);
                    updateField('companyName', e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[12px] font-medium text-[#6e6e73]">Titular principal (Hero)</span>
                <input
                  type="text"
                  value={draft.heroTitle}
                  onChange={(e) => updateField('heroTitle', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 font-display text-[14px] font-medium"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[12px] font-medium text-[#6e6e73]">Subtítulo principal (Hero)</span>
                <textarea
                  rows={2}
                  value={draft.heroSubtitle}
                  onChange={(e) => updateField('heroSubtitle', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">Botón primario Hero</span>
                <input
                  type="text"
                  value={draft.heroPrimaryCta}
                  onChange={(e) => updateField('heroPrimaryCta', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">Botón secundario Hero</span>
                <input
                  type="text"
                  value={draft.heroSecondaryCta}
                  onChange={(e) => updateField('heroSecondaryCta', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                />
              </label>
            </div>

            <div className="border-t border-[#e8e8ed] pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">Etiqueta bloque financiero</span>
                <input
                  type="text"
                  value={draft.financeTag}
                  onChange={(e) => updateField('financeTag', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">Título bloque financiero</span>
                <input
                  type="text"
                  value={draft.financeTitle}
                  onChange={(e) => updateField('financeTitle', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[12px] font-medium text-[#6e6e73]">Descripción Revenue &amp; Finance</span>
                <textarea
                  rows={2}
                  value={draft.financeDescription}
                  onChange={(e) => updateField('financeDescription', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13px]"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[12px] font-medium text-[#6e6e73]">Texto del pie de página</span>
                <input
                  type="text"
                  value={draft.footerTagline}
                  onChange={(e) => updateField('footerTagline', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] px-3 py-2 text-[13.5px]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e8e8ed]">
              <button
                type="button"
                onClick={() => {
                  setDraft(DEFAULT_SITE_CONTENT);
                  onSaveSiteContent(DEFAULT_SITE_CONTENT);
                }}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restaurar textos originales
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full px-4 py-2 text-[13.5px] font-medium text-[#6e6e73]"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#0071e3] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#0077ed]"
                >
                  Guardar textos
                </button>
              </div>
            </div>
          </form>
        )}

        {/* TAB 2: LOGO & PHOTOS */}
        {tab === 'fotos' && (
          <div className="space-y-5">
            {photoError && (
              <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">
                {photoError}
              </p>
            )}
            <div className="space-y-4">
              {photoSlots.map((slot) => (
                <div
                  key={slot.key}
                  className="rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7]/50 p-4 flex flex-col sm:flex-row gap-4 items-start"
                >
                  <div
                    className={`w-full sm:w-44 aspect-[16/10] shrink-0 overflow-hidden rounded-xl border border-[#e8e8ed] flex items-center justify-center ${
                      slot.darkPreview ? 'bg-[#0e2a44] p-4' : 'bg-[#e8e8ed]'
                    }`}
                  >
                    <img
                      src={draft[slot.key]}
                      alt={slot.title}
                      referrerPolicy="no-referrer"
                      className={
                        slot.darkPreview
                          ? 'max-h-full max-w-full object-contain'
                          : 'h-full w-full object-cover'
                      }
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2.5 w-full">
                    <div>
                      <p className="font-display text-[14.5px] font-semibold text-[#1d1d1f]">
                        {slot.title}
                      </p>
                      <p className="text-[12.5px] text-[#6e6e73]">{slot.hint}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-black">
                        <Upload className="h-3.5 w-3.5" />
                        Subir imagen
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handlePhotoUpload(slot.key, e)}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleResetPhoto(slot.key)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#d2d2d7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
                      >
                        <RotateCcw className="h-3 w-3" /> Restaurar original
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={draft[slot.key].startsWith('data:') ? '' : draft[slot.key]}
                        onChange={(e) => updateField(slot.key, e.target.value)}
                        placeholder="O pega una URL de imagen (https://...)"
                        className="flex-1 rounded-xl border border-[#d2d2d7] bg-white px-3 py-1.5 text-[12.5px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onSaveSiteContent(draft);
                          setSavedToast(true);
                          setTimeout(() => setSavedToast(false), 2000);
                        }}
                        className="rounded-xl bg-[#0071e3] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#0077ed]"
                      >
                        Aplicar URL
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: OPERATORS DIRECTORY (ADMIN-ASSIGNED CREDENTIALS — NO GOOGLE NEEDED) */}
        {tab === 'usuarios' && (
          <div className="space-y-5">
            {/* Direct Login-Free Public View Link Card */}
            <div className="rounded-2xl border border-[#dbeafe] bg-[#eff6ff]/70 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Link2 className="h-4.5 w-4.5 text-[#0071e3] shrink-0 mt-0.5" />
                <div>
                  <p className="font-display text-[14.5px] font-semibold text-[#1d1d1f]">
                    Liga directa de Vista Pública (sin login ni claves)
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#424245]">
                    Comparte este enlace para que clientes o invitados entren directo a consultar la operación en solo lectura, sin pantalla de ingreso y sin ver opciones de Administrador, Operadores ni Finanzas.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={publicViewUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Enlace de vista pública"
                  className="flex-1 rounded-xl border border-[#bfdbfe] bg-white px-3 py-2 font-mono text-[12px] text-[#1d1d1f]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(publicViewUrl);
                      setCopiedPublicUrl(true);
                      setTimeout(() => setCopiedPublicUrl(false), 2400);
                    } catch {
                      setCopiedPublicUrl(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[12.5px] font-medium text-white whitespace-nowrap hover:bg-[#0077ed] shrink-0"
                >
                  {copiedPublicUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Liga copiada
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copiar liga
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="text-[13.5px] text-[#6e6e73]">
              Crea usuarios y claves para tu equipo operativo. Ellos ingresarán solo con estos datos — sin conectar cuentas de Google ni abrir Sheets — y verán cualquier cambio en tiempo real.
            </p>

            {opError && (
              <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">
                {opError}
              </p>
            )}

            {createdCreds && (
              <div className="rounded-2xl border border-[#bbf7d0] bg-[#f0fdf4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[13px] text-[#166534]">
                  <p className="font-semibold">
                    Acceso listo para {createdCreds.nombre}
                  </p>
                  <p className="mt-0.5 font-mono text-[12.5px]">
                    Usuario: <strong>{createdCreds.username}</strong> · Clave:{' '}
                    <strong>{createdCreds.passcode}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const text = `Acceso ISS Marine\nUsuario: ${createdCreds.username}\nClave: ${createdCreds.passcode}`;
                    try {
                      await navigator.clipboard.writeText(text);
                      setCopiedCreds(true);
                      setTimeout(() => setCopiedCreds(false), 2400);
                    } catch {
                      // Ignore clipboard restrictions
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#166534] shrink-0"
                >
                  {copiedCreds ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCreds ? 'Copiado' : 'Copiar acceso'}
                </button>
              </div>
            )}

            {operators.length > 0 ? (
              <div className="divide-y divide-[#e8e8ed] rounded-2xl border border-[#e8e8ed]">
                {operators.map((op) => (
                  <div key={op.id} className="px-4 py-3.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="font-display text-[14.5px] font-semibold text-[#1d1d1f]">
                          {op.nombre}{' '}
                          <span
                            className={`ml-1.5 text-[12px] font-medium ${
                              op.activo ? 'text-[#15803d]' : 'text-[#86868b]'
                            }`}
                          >
                            · {op.activo ? 'Activo' : 'Desactivado'}
                          </span>
                        </p>
                        <p className="text-[12.5px] text-[#6e6e73]">
                          Usuario: <strong className="font-mono text-[#1d1d1f]">{op.username || '—'}</strong> · {op.area}
                          {op.correo ? ` · ${op.correo}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={opBusy}
                          onClick={() => {
                            setResetTargetId(resetTargetId === op.id ? null : op.id);
                            setResetPasscode('');
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#d2d2d7] px-3 py-1 text-[12px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
                        >
                          <KeyRound className="h-3 w-3" /> Nueva clave
                        </button>
                        <button
                          type="button"
                          disabled={opBusy}
                          onClick={() => void handleToggleOperator(op)}
                          className="rounded-full border border-[#d2d2d7] px-3 py-1 text-[12px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
                        >
                          {op.activo ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          disabled={opBusy}
                          onClick={() => void handleDeleteOperator(op)}
                          aria-label={`Eliminar ${op.nombre}`}
                          className="text-[#86868b] hover:text-[#dc2626] disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {resetTargetId === op.id && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={resetPasscode}
                          onChange={(e) => setResetPasscode(e.target.value)}
                          placeholder="Nueva clave (mín. 4 caracteres)"
                          className="flex-1 min-w-[200px] rounded-xl border border-[#d2d2d7] bg-white px-3 py-1.5 text-[12.5px]"
                        />
                        <button
                          type="button"
                          disabled={opBusy}
                          onClick={() => void handleResetPasscodeSubmit(op)}
                          className="rounded-full bg-[#0071e3] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#0077ed] disabled:opacity-50"
                        >
                          Guardar clave
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] px-4 py-6 text-center text-[13px] text-[#6e6e73]">
                Aún no has creado usuarios operativos. Crea el primero abajo para compartirle su usuario y clave.
              </div>
            )}

            <form
              onSubmit={(e) => void handleAddOperator(e)}
              className="rounded-2xl bg-[#f5f5f7] border border-[#e8e8ed] p-4 space-y-3"
            >
              <p className="text-[13px] font-semibold text-[#1d1d1f] inline-flex items-center gap-1.5">
                <UserPlus className="h-4 w-4 text-[#0071e3]" /> Crear nuevo usuario operativo
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={opNombre}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setOpNombre(nextName);
                    if (!opUsername) {
                      setOpUsername(normalizeOperatorUsername(nextName));
                    }
                  }}
                  placeholder="Nombre completo *"
                  className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
                />
                <input
                  type="text"
                  required
                  value={opArea}
                  onChange={(e) => setOpArea(e.target.value)}
                  placeholder="Puerto o área (ej. Coatzacoalcos) *"
                  className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
                />
                <input
                  type="text"
                  required
                  value={opUsername}
                  onChange={(e) => setOpUsername(normalizeOperatorUsername(e.target.value))}
                  placeholder="Usuario de acceso (ej. carlos.vera) *"
                  className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono text-[13px]"
                />
                <input
                  type="text"
                  required
                  value={opPasscode}
                  onChange={(e) => setOpPasscode(e.target.value)}
                  placeholder="Clave de acceso (mín. 4 caracteres) *"
                  className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono text-[13px]"
                />
                <input
                  type="email"
                  value={opCorreo}
                  onChange={(e) => setOpCorreo(e.target.value)}
                  placeholder="Correo interno (opcional, solo visible para Admin)"
                  className="sm:col-span-2 rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={opBusy}
                  className="rounded-full bg-[#0071e3] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#0077ed] disabled:opacity-50"
                >
                  {opBusy ? 'Creando usuario…' : 'Crear usuario operativo'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 4: DIRECT GOOGLE SHEETS SYNC (ADMIN ONLY — AUTO-BROADCASTS TO OPERATORS) */}
        {tab === 'sheets' && (
          <div className="space-y-5">
            {/* Connected Google Account Bar */}
            <div className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11.5px] font-medium text-[#6e6e73]">
                  Cuenta de Administrador conectada a Google
                </p>
                <p className="text-[13.5px] font-semibold text-[#1d1d1f] truncate">
                  {googleUserName || googleUserEmail || 'Sesión activa de Google'}
                  {googleUserName && googleUserEmail ? (
                    <span className="ml-1.5 font-normal text-[#6e6e73]">({googleUserEmail})</span>
                  ) : null}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onGoogleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Cerrar sesión
              </button>
            </div>

            {/* Sync Status Banner */}
            <div
              className={`rounded-2xl border p-4 flex items-start gap-3 ${
                sheetsConfig.lastSyncStatus === 'synced'
                  ? 'border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]'
                  : sheetsConfig.lastSyncStatus === 'error' || sheetsConfig.lastSyncStatus === 'unauthorized'
                    ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
                    : 'border-[#e8e8ed] bg-[#f5f5f7] text-[#1d1d1f]'
              }`}
            >
              {sheetsConfig.lastSyncStatus === 'synced' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-[#15803d]" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              )}
              <div className="text-[13px] leading-relaxed min-w-0">
                <p className="font-semibold">
                  {sheetsConfig.lastSyncStatus === 'synced'
                    ? `Conectado directamente a «${sheetsConfig.spreadsheetTitle || 'Google Sheets'}»`
                    : sheetsConfig.lastSyncStatus === 'error' || sheetsConfig.lastSyncStatus === 'unauthorized'
                      ? 'No se pudo leer tu hoja de Google Sheets'
                      : 'Enlace exclusivo del Administrador con Google Sheets'}
                </p>
                <p className="mt-0.5 opacity-90">
                  {sheetsConfig.lastSyncMessage ||
                    'Al sincronizar aquí, todos tus usuarios operativos reciben los datos en tiempo real sin necesidad de conectar Google.'}
                </p>
                {sheetsConfig.lastSyncAt && (
                  <p className="mt-1 font-mono-num text-[11.5px] opacity-75">
                    Última sincronización: {sheetsConfig.lastSyncAt}
                  </p>
                )}
              </div>
            </div>

            {/* Direct Google Sheets URL Form */}
            <form onSubmit={handleSaveSheets} className="space-y-4">
              <label className="block">
                <span className="text-[12px] font-medium text-[#6e6e73]">
                  Enlace normal de tu hoja de Google Sheets (o ID del documento)
                </span>
                <input
                  type="text"
                  value={spreadsheetUrlDraft}
                  onChange={(e) => setSpreadsheetUrlDraft(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit"
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono text-[12.5px] text-[#1d1d1f]"
                />
                {spreadsheetUrlDraft.trim() && !urlValid && (
                  <span className="mt-1 block text-[12px] text-[#dc2626]">
                    Usa el enlace de Google Sheets (docs.google.com/spreadsheets/d/...), no un enlace de Apps Script.
                  </span>
                )}
              </label>

              {/* Dynamic Sheet Tab Pickers once connected */}
              {sheetsConfig.availableSheets.length > 0 && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">
                        Pestaña de Buques / Operaciones
                      </span>
                      <select
                        value={vesselsSheetDraft}
                        onChange={(e) => setVesselsSheetDraft(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] text-[#1d1d1f]"
                      >
                        <option value="">— Seleccionar pestaña —</option>
                        {sheetsConfig.availableSheets.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">
                        Pestaña de Requerimientos / Correos
                      </span>
                      <select
                        value={reqSheetDraft}
                        onChange={(e) => setReqSheetDraft(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] text-[#1d1d1f]"
                      >
                        <option value="">— Seleccionar pestaña —</option>
                        {sheetsConfig.availableSheets.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1 border-t border-[#e8e8ed]">
                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">
                        Pestaña de Combustible / Recargas
                      </span>
                      <select
                        value={fuelSheetDraft}
                        onChange={(e) => setFuelSheetDraft(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] text-[#1d1d1f]"
                      >
                        <option value="">— Auto-detectar —</option>
                        {sheetsConfig.availableSheets.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">
                        Pestaña de Vehículos / Flotilla
                      </span>
                      <select
                        value={vehiclesSheetDraft}
                        onChange={(e) => setVehiclesSheetDraft(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] text-[#1d1d1f]"
                      >
                        <option value="">— Auto-detectar —</option>
                        {sheetsConfig.availableSheets.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-[12px] font-medium text-[#6e6e73]">
                        Pestaña de Usos / Recorridos
                      </span>
                      <select
                        value={tripsSheetDraft}
                        onChange={(e) => setTripsSheetDraft(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] text-[#1d1d1f]"
                      >
                        <option value="">— Auto-detectar —</option>
                        {sheetsConfig.availableSheets.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 text-[13px] text-[#1d1d1f] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncDraft}
                  onChange={(e) => setAutoSyncDraft(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0071e3]"
                />
                Sincronizar automáticamente con Google Sheets al iniciar sesión, al volver a la pestaña y en segundo plano cada 45 segundos
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={!urlValid}
                    className="rounded-full bg-[#1d1d1f] px-4 py-2 text-[13px] font-medium text-white hover:bg-black disabled:opacity-40"
                  >
                    Guardar enlace
                  </button>
                  <button
                    type="button"
                    disabled={!urlValid || isSyncingSheets}
                    onClick={() => {
                      const cleaned = spreadsheetUrlDraft.trim();
                      const id = extractSpreadsheetId(cleaned) || '';
                      onSaveSheetsConfig({
                        ...sheetsConfig,
                        spreadsheetUrl: cleaned,
                        spreadsheetId: id,
                        vesselsSheetName: vesselsSheetDraft,
                        requirementsSheetName: reqSheetDraft,
                        vehiclesSheetName: vehiclesSheetDraft,
                        tripsSheetName: tripsSheetDraft,
                        fuelSheetName: fuelSheetDraft,
                        autoSync: autoSyncDraft,
                      });
                      void onSyncSheetsNow({
                        spreadsheetUrl: cleaned,
                        vesselsSheetName: vesselsSheetDraft,
                        requirementsSheetName: reqSheetDraft,
                        vehiclesSheetName: vehiclesSheetDraft,
                        tripsSheetName: tripsSheetDraft,
                        fuelSheetName: fuelSheetDraft,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0077ed] disabled:opacity-40"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                    {isSyncingSheets ? 'Leyendo Google Sheets…' : 'Traer de Sheets y publicar'}
                  </button>
                  {pendingSheetsCount > 0 && urlValid && (
                    <button
                      type="button"
                      disabled={isSyncingSheets}
                      onClick={onPushPendingToSheets}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#166534] disabled:opacity-40"
                    >
                      <UploadCloud className="h-3.5 w-3.5" />
                      Enviar {pendingSheetsCount} cambio{pendingSheetsCount === 1 ? '' : 's'} a Sheets
                    </button>
                  )}
                </div>

                {parsedSpreadsheetId && (
                  <a
                    href={buildSpreadsheetWebUrl(parsedSpreadsheetId)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0071e3] hover:underline"
                  >
                    Abrir hoja <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </form>

            {/* How direct connection works */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
              <div className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] p-4">
                <p className="text-[12px] font-semibold text-[#0071e3]">Canal 1 · Operaciones</p>
                <p className="mt-1 font-display text-[14.5px] font-semibold text-[#1d1d1f]">
                  {sheetsConfig.vesselsSheetName || 'Pestaña de Control Marítimo'}
                </p>
                <p className="mt-1 text-[12.5px] text-[#6e6e73] leading-relaxed">
                  Al traer datos desde Sheets, se guardan en la base compartida y aparecen al instante en las pantallas de todos tus operadores.
                </p>
              </div>
              <div className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] p-4">
                <p className="text-[12px] font-semibold text-[#0071e3]">Canal 2 · Requerimientos</p>
                <p className="mt-1 font-display text-[14.5px] font-semibold text-[#1d1d1f]">
                  {sheetsConfig.requirementsSheetName || 'Pestaña de Registro General'}
                </p>
                <p className="mt-1 text-[12.5px] text-[#6e6e73] leading-relaxed">
                  Los registros creados por tus operadores quedan marcados para enviarse a tu hoja de cálculo cuando tú lo confirmes.
                </p>
              </div>
              <div className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] p-4">
                <p className="text-[12px] font-semibold text-[#0071e3]">Canal 3 · Combustible y Flotilla</p>
                <p className="mt-1 font-display text-[14.5px] font-semibold text-[#1d1d1f]">
                  {[
                    sheetsConfig.fuelSheetName,
                    sheetsConfig.tripsSheetName,
                    sheetsConfig.vehiclesSheetName,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Auto-detección de pestañas'}
                </p>
                <p className="mt-1 text-[12.5px] text-[#6e6e73] leading-relaxed">
                  Lee recargas de combustible, recorridos y flotilla vehicular automáticamente, creando las unidades faltantes sin huérfanos.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: EDITABLE OPERATIONAL TEMPLATES (CHECKLISTS & VESSEL ALERT WINDOW) */}
        {tab === 'operacion' && (
          <div className="space-y-6">
            <p className="text-[13.5px] text-[#6e6e73]">
              Personaliza las plantillas de checklist para Charter y Husbandry y la ventana de horas de alerta para tus escalas. Todo se sincroniza en tiempo real.
            </p>

            {/* Vessel Alert Window */}
            <div className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] p-4">
              <label className="block max-w-md">
                <span className="text-[12px] font-medium text-[#6e6e73]">
                  Ventana de alertas ETA / ETB / ETD en escalas (horas)
                </span>
                <input
                  type="number"
                  min={6}
                  max={168}
                  value={opCfgDraft.vesselAlertWindowHours}
                  onChange={(e) =>
                    setOpCfgDraft((prev) => ({
                      ...prev,
                      vesselAlertWindowHours: Math.max(6, Number(e.target.value) || 36),
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 font-mono-num text-[13.5px]"
                />
              </label>
            </div>

            {/* Editable Template List Helper */}
            {(
              [
                {
                  key: 'charterChecklistTemplate' as const,
                  title: 'Plantilla Checklist · Charter Agent',
                  placeholder: 'Ej. Confirmar permiso de remolcadores...',
                  draftVal: newCharterTask,
                  setDraftVal: setNewCharterTask,
                },
                {
                  key: 'husbandryChecklistTemplate' as const,
                  title: 'Plantilla Checklist · Husbandry Agent',
                  placeholder: 'Ej. Confirmar reserva de hotel / traslado...',
                  draftVal: newHusbandryTask,
                  setDraftVal: setNewHusbandryTask,
                },
              ]
            ).map((section) => {
              const list = opCfgDraft[section.key];
              return (
                <div
                  key={section.key}
                  className="rounded-2xl border border-[#e8e8ed] bg-white p-4 space-y-3"
                >
                  <p className="text-[13px] font-semibold text-[#1d1d1f]">
                    {section.title} ({list.length})
                  </p>
                  <div className="space-y-2">
                    {list.map((itemText, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={itemText}
                          onChange={(e) => {
                            const updated = [...list];
                            updated[idx] = e.target.value;
                            setOpCfgDraft((prev) => ({ ...prev, [section.key]: updated }));
                          }}
                          className="flex-1 rounded-xl border border-[#e8e8ed] bg-[#fbfbfd] px-3 py-1.5 text-[13px] text-[#1d1d1f] focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setOpCfgDraft((prev) => ({
                              ...prev,
                              [section.key]: prev[section.key].filter((_, i) => i !== idx),
                            }));
                          }}
                          aria-label="Eliminar elemento"
                          className="text-[#86868b] hover:text-[#dc2626]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={section.draftVal}
                      onChange={(e) => section.setDraftVal(e.target.value)}
                      placeholder={section.placeholder}
                      className="flex-1 rounded-xl border border-[#d2d2d7] px-3 py-1.5 text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = section.draftVal.trim();
                        if (!clean) return;
                        setOpCfgDraft((prev) => ({
                          ...prev,
                          [section.key]: [...prev[section.key], clean],
                        }));
                        section.setDraftVal('');
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#1d1d1f] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-black"
                    >
                      <Plus className="h-3.5 w-3.5" /> Agregar
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e8e8ed]">
              <button
                type="button"
                onClick={() => {
                  setOpCfgDraft(DEFAULT_OPERATIONAL_CONFIG);
                  onSaveOperationalConfig(DEFAULT_OPERATIONAL_CONFIG);
                  setSavedToast(true);
                  setTimeout(() => setSavedToast(false), 2200);
                }}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restaurar plantillas base
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full px-4 py-2 text-[13.5px] font-medium text-[#6e6e73]"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveOperationalConfig({
                      charterChecklistTemplate: opCfgDraft.charterChecklistTemplate
                        .map((s) => s.trim())
                        .filter(Boolean),
                      husbandryChecklistTemplate: opCfgDraft.husbandryChecklistTemplate
                        .map((s) => s.trim())
                        .filter(Boolean),
                      handoverFixedBlocks: opCfgDraft.handoverFixedBlocks
                        .map((s) => s.trim())
                        .filter(Boolean),
                      slaRequirementHours: opCfgDraft.slaRequirementHours,
                      vesselAlertWindowHours: opCfgDraft.vesselAlertWindowHours,
                    });
                    setSavedToast(true);
                    setTimeout(() => setSavedToast(false), 2200);
                  }}
                  className="rounded-full bg-[#0071e3] px-5 py-2 text-[13.5px] font-medium text-white hover:bg-[#0077ed]"
                >
                  Guardar configuración operativa
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
