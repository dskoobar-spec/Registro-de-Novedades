import { useState } from 'react';
import { Eye, ShieldCheck, UserCheck, Settings, Mail, LogOut, Link2, Check, Copy } from 'lucide-react';
import type { OperatorProfile, OperatorSession, UserRole } from '../types/iss.ts';
import { buildPublicViewUrl } from '../utils/publicLink.ts';
import { Modal } from './Modal.tsx';

interface RoleSwitcherModalProps {
  open: boolean;
  isAdminAccount: boolean;
  currentRole: UserRole;
  operators: OperatorProfile[];
  activeOperatorId: string;
  operatorSession: OperatorSession | null;
  adminEmail?: string | null;
  onClose: () => void;
  onSelectRole: (role: UserRole) => void;
  onSelectOperator: (operatorId: string) => void;
  onOpenAdminStudio: (tab?: 'textos' | 'fotos' | 'usuarios' | 'sheets') => void;
  onOpenEmailAnalyzer: () => void;
  onSignOut: () => void;
}

export function RoleSwitcherModal({
  open,
  isAdminAccount,
  currentRole,
  operators,
  activeOperatorId,
  operatorSession,
  adminEmail,
  onClose,
  onSelectRole,
  onSelectOperator,
  onOpenAdminStudio,
  onOpenEmailAnalyzer,
  onSignOut,
}: RoleSwitcherModalProps) {
  const [copiedPublicUrl, setCopiedPublicUrl] = useState(false);
  const activeOperators = operators.filter((o) => o.activo);
  const publicViewUrl =
    typeof window !== 'undefined' ? buildPublicViewUrl(window.location.href) : '?vista=publica';

  const cards: Array<{
    role: UserRole;
    title: string;
    subtitle: string;
    capabilities: string;
    icon: typeof Eye;
  }> = [
    {
      role: 'public',
      title: 'Vista Pública',
      subtitle: 'Solo lectura de toda la plataforma',
      capabilities:
        'Consulta escalas, bitácoras, requerimientos, métricas y flota sin permisos de edición.',
      icon: Eye,
    },
    {
      role: 'user',
      title: 'Usuario Operativo',
      subtitle: 'Captura de bitácoras, correos y recorridos',
      capabilities:
        'Actualiza estatus/ETA/ETB/ETD, llena bitácoras de buques, pega y analiza correos y registra recorridos en tiempo real.',
      icon: UserCheck,
    },
    {
      role: 'admin',
      title: 'Administrador',
      subtitle: 'Control total, usuarios, finanzas y Google Sheets',
      capabilities:
        'Edita textos y fotografías, crea usuarios con clave, administra finanzas y sincroniza con Google Sheets.',
      icon: ShieldCheck,
    },
  ];

  // Operator accounts cannot elevate to Admin; they see their clean session profile
  if (!isAdminAccount && operatorSession) {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title="Sesión de Usuario Operativo"
        subtitle="Tus registros se sincronizan automáticamente en tiempo real con todo el equipo."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] p-4 space-y-1">
            <p className="font-display text-[16px] font-semibold text-[#1d1d1f]">
              {operatorSession.nombre}
            </p>
            <p className="text-[13px] text-[#6e6e73]">
              Usuario: <span className="font-mono text-[#1d1d1f]">@{operatorSession.username}</span> ·{' '}
              {operatorSession.area}
            </p>
            <p className="pt-1 text-[12px] font-medium text-[#15803d]">
              Sincronización en tiempo real activa (sin conexión a Google requerida)
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEmailAnalyzer();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0077ed]"
            >
              <Mail className="h-3.5 w-3.5" />
              Analizar correo
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-4 py-2 text-[13px] font-medium text-[#dc2626] hover:bg-[#fef2f2]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sesión de Administrador"
      subtitle={
        adminEmail
          ? `Conectado como ${adminEmail}. Puedes previsualizar otras vistas o abrir el panel.`
          : 'Selecciona el perfil con el que deseas visualizar u operar la plataforma.'
      }
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="space-y-3">
          {cards.map((c) => {
            const Icon = c.icon;
            const isSelected = currentRole === c.role;
            return (
              <button
                key={c.role}
                type="button"
                onClick={() => onSelectRole(c.role)}
                className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                  isSelected
                    ? 'border-[#0071e3] bg-[#0071e3]/5'
                    : 'border-[#e8e8ed] bg-white hover:bg-[#f5f5f7]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isSelected
                          ? 'bg-[#0071e3] text-white'
                          : 'bg-[#f5f5f7] text-[#1d1d1f]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-display text-[15px] font-semibold text-[#1d1d1f]">
                        {c.title}
                      </p>
                      <p className="text-[12.5px] font-medium text-[#6e6e73]">{c.subtitle}</p>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6e6e73]">
                        {c.capabilities}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="text-[12px] font-semibold text-[#0071e3] shrink-0">
                      Activa
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Direct Public View Share Link for Admin */}
        <div className="rounded-2xl border border-[#dbeafe] bg-[#eff6ff]/70 p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-[13.5px] font-semibold text-[#1d1d1f] inline-flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-[#0071e3]" />
                Liga directa de Vista Pública
              </p>
              <p className="mt-0.5 text-[12px] text-[#424245]">
                Entra directo en solo lectura sin mostrar pantalla de claves ni opciones de usuario/admin.
              </p>
            </div>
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
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-3.5 py-1.5 text-[12px] font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#0077ed]"
            >
              {copiedPublicUrl ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Copiada
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copiar liga
                </>
              )}
            </button>
          </div>
          <input
            type="text"
            readOnly
            value={publicViewUrl}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Liga directa de vista pública"
            className="w-full rounded-xl border border-[#bfdbfe] bg-white px-3 py-1.5 font-mono text-[11.5px] text-[#1d1d1f]"
          />
        </div>

        {/* Active Operator Picker when Admin previews User Mode */}
        {currentRole === 'user' && (
          <div className="rounded-2xl bg-[#f5f5f7] border border-[#e8e8ed] p-4 space-y-2.5">
            <label className="block">
              <span className="text-[12px] font-semibold text-[#1d1d1f]">
                Operador en vista previa
              </span>
              <select
                value={activeOperatorId}
                onChange={(e) => onSelectOperator(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13.5px]"
              >
                {activeOperators.length === 0 ? (
                  <option value="">Operador ISS (sin usuarios registrados aún)</option>
                ) : (
                  activeOperators.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.nombre} (@{op.username}) — {op.area}
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>
        )}

        {/* Quick Admin Studio Launch */}
        {currentRole === 'admin' && (
          <div className="rounded-2xl bg-[#1d1d1f] p-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-display text-[14px] font-semibold">
                Panel de Administración y Google Sheets
              </p>
              <p className="text-[12px] text-white/70">
                Crea usuarios con clave, edita textos o sincroniza con tu hoja de Sheets.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdminStudio('usuarios');
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[12.5px] font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#0077ed]"
            >
              <Settings className="h-3.5 w-3.5" />
              Abrir panel
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d2d2d7] bg-white px-4 py-2 text-[13px] font-medium text-[#dc2626] hover:bg-[#fef2f2]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar sesión
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#f5f5f7] px-5 py-2 text-[13.5px] font-medium text-[#1d1d1f] hover:bg-[#e8e8ed]"
          >
            Continuar
          </button>
        </div>
      </div>
    </Modal>
  );
}
