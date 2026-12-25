import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, RotateCcw, Trash2, Type, Upload, UserPlus, Users, Check } from 'lucide-react';
import type { OperatorProfile, SiteContentConfig } from '../types/iss.ts';
import { DEFAULT_SITE_CONTENT } from '../data/seed.ts';
import { Modal } from './Modal.tsx';

interface AdminStudioModalProps {
  open: boolean;
  initialTab?: 'textos' | 'fotos' | 'usuarios';
  siteContent: SiteContentConfig;
  operators: OperatorProfile[];
  onClose: () => void;
  onSaveSiteContent: (content: SiteContentConfig) => void;
  onSaveOperators: (operators: OperatorProfile[]) => void;
}

function compressImageToDataUrl(file: File, maxDim = 1400): Promise<string> {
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
        resolve(canvas.toDataURL('image/jpeg', 0.84));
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
  operators,
  onClose,
  onSaveSiteContent,
  onSaveOperators,
}: AdminStudioModalProps) {
  const [tab, setTab] = useState<'textos' | 'fotos' | 'usuarios'>(initialTab);
  const [draft, setDraft] = useState<SiteContentConfig>(siteContent);
  const [savedToast, setSavedToast] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // New operator form
  const [opNombre, setOpNombre] = useState('');
  const [opArea, setOpArea] = useState('');
  const [opCorreo, setOpCorreo] = useState('');
  const [opError, setOpError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setDraft(siteContent);
    setSavedToast(false);
    setPhotoError('');
    setOpError('');
    // Only reset modal state when opening or changing initialTab, not when saving updates siteContent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab]);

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
    key: 'heroImage' | 'charterImage' | 'husbandryImage',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setPhotoError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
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

  const handleResetPhoto = (key: 'heroImage' | 'charterImage' | 'husbandryImage') => {
    const next = { ...draft, [key]: DEFAULT_SITE_CONTENT[key] };
    setDraft(next);
    onSaveSiteContent(next);
  };

  const handleAddOperator = (e: React.FormEvent) => {
    e.preventDefault();
    setOpError('');
    if (!opNombre.trim() || !opArea.trim()) {
      setOpError('Indica el nombre completo y el área operativa del usuario.');
      return;
    }
    const newOp: OperatorProfile = {
      id: `USR-${Date.now().toString().slice(-4)}`,
      nombre: opNombre.trim(),
      area: opArea.trim(),
      correo: opCorreo.trim() || 'operaciones@iss-marine.mx',
      activo: true,
    };
    onSaveOperators([...operators, newOp]);
    setOpNombre('');
    setOpArea('');
    setOpCorreo('');
  };

  const handleToggleOperator = (id: string) => {
    onSaveOperators(
      operators.map((op) => (op.id === id ? { ...op, activo: !op.activo } : op))
    );
  };

  const handleDeleteOperator = (id: string) => {
    if (operators.length <= 1) {
      setOpError('Debe permanecer al menos un usuario operativo en el directorio.');
      return;
    }
    onSaveOperators(operators.filter((op) => op.id !== id));
  };

  const photoSlots: Array<{
    key: 'heroImage';
    title: string;
    hint: string;
  }> = [
    {
      key: 'heroImage',
      title: 'Fotografía de portada (Hero)',
      hint: 'Se muestra en el banner principal de Inicio (formato panorámico 16:9).',
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Panel de Administración"
      subtitle="Edita textos de la plataforma, reemplaza fotografías y gestiona los usuarios operativos."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-6">
        {/* Tabs + Saved Feedback */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#f5f5f7] p-1">
            {(
              [
                { id: 'textos', label: 'Textos y portada', icon: Type },
                { id: 'fotos', label: 'Fotografías', icon: ImageIcon },
                { id: 'usuarios', label: `Usuarios (${operators.length})`, icon: Users },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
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

        {/* TAB 2: PHOTOS */}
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
                  <div className="w-full sm:w-44 aspect-[16/10] shrink-0 overflow-hidden rounded-xl bg-[#e8e8ed] border border-[#e8e8ed]">
                    <img
                      src={draft[slot.key]}
                      alt={slot.title}
                      className="h-full w-full object-cover"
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
                        Subir foto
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

        {/* TAB 3: OPERATORS DIRECTORY */}
        {tab === 'usuarios' && (
          <div className="space-y-5">
            <p className="text-[13.5px] text-[#6e6e73]">
              Los usuarios activos pueden acceder a la vista <strong>Usuario Operativo</strong> para llenar bitácoras de escalas, pegar correos y registrar recorridos.
            </p>

            {opError && (
              <p className="rounded-xl bg-[#fef2f2] px-4 py-2.5 text-[13px] text-[#dc2626]">
                {opError}
              </p>
            )}

            <div className="divide-y divide-[#e8e8ed] rounded-2xl border border-[#e8e8ed]">
              {operators.map((op) => (
                <div
                  key={op.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                >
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
                      {op.area} · {op.correo}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleOperator(op.id)}
                      className="rounded-full border border-[#d2d2d7] px-3 py-1 text-[12px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                    >
                      {op.activo ? 'Desactivar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteOperator(op.id)}
                      aria-label={`Eliminar ${op.nombre}`}
                      className="text-[#86868b] hover:text-[#dc2626]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddOperator}
              className="rounded-2xl bg-[#f5f5f7] border border-[#e8e8ed] p-4 space-y-3"
            >
              <p className="text-[13px] font-semibold text-[#1d1d1f] inline-flex items-center gap-1.5">
                <UserPlus className="h-4 w-4 text-[#0071e3]" /> Agregar nuevo usuario operativo
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={opNombre}
                  onChange={(e) => setOpNombre(e.target.value)}
                  placeholder="Nombre completo *"
                  className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
                />
                <input
                  type="text"
                  required
                  value={opArea}
                  onChange={(e) => setOpArea(e.target.value)}
                  placeholder="Puerto o área *"
                  className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
                />
                <input
                  type="email"
                  value={opCorreo}
                  onChange={(e) => setOpCorreo(e.target.value)}
                  placeholder="Correo operativo"
                  className="rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-full bg-[#0071e3] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[#0077ed]"
                >
                  Agregar usuario
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </Modal>
  );
}
