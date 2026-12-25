import { Eye, ShieldCheck, UserCheck, Settings, Mail } from 'lucide-react';
import type { OperatorProfile, UserRole } from '../types/iss.ts';
import { Modal } from './Modal.tsx';

interface RoleSwitcherModalProps {
  open: boolean;
  currentRole: UserRole;
  operators: OperatorProfile[];
  activeOperatorId: string;
  onClose: () => void;
  onSelectRole: (role: UserRole) => void;
  onSelectOperator: (operatorId: string) => void;
  onOpenAdminStudio: (tab?: 'textos' | 'fotos' | 'usuarios' | 'sheets') => void;
  onOpenEmailAnalyzer: () => void;
}

export function RoleSwitcherModal({
  open,
  currentRole,
  operators,
  activeOperatorId,
  onClose,
  onSelectRole,
  onSelectOperator,
  onOpenAdminStudio,
  onOpenEmailAnalyzer,
}: RoleSwitcherModalProps) {
  const activeOperators = operators.filter((o) => o.activo);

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
      capabilities: 'Consulta escalas, bitácoras, requerimientos, métricas, flota y finanzas sin permisos de edición.',
      icon: Eye,
    },
    {
      role: 'user',
      title: 'Usuario Operativo',
      subtitle: 'Captura de bitácoras, correos y recorridos',
      capabilities: 'Actualiza estatus/ETA/ETB/ETD, llena bitácoras de buques, pega y analiza correos, y registra recorridos.',
      icon: UserCheck,
    },
    {
      role: 'admin',
      title: 'Administrador',
      subtitle: 'Control total de textos, fotos, usuarios y finanzas',
      capabilities: 'Edita textos y fotografías del sitio, gestiona usuarios operativos y administra expedientes financieros.',
      icon: ShieldCheck,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cambiar vista de acceso"
      subtitle="Selecciona el perfil con el que deseas visualizar u operar la plataforma."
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

        {/* Active Operator Picker when in User Mode */}
        {currentRole === 'user' && (
          <div className="rounded-2xl bg-[#f5f5f7] border border-[#e8e8ed] p-4 space-y-2.5">
            <label className="block">
              <span className="text-[12px] font-semibold text-[#1d1d1f]">
                Operador activo (firma automática en bitácoras y correos)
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
                      {op.nombre} — {op.area}
                    </option>
                  ))
                )}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEmailAnalyzer();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0077ed]"
            >
              <Mail className="h-3.5 w-3.5" />
              Pegar y analizar correo ahora
            </button>
          </div>
        )}

        {/* Quick Admin Studio Launch when in Admin Mode */}
        {currentRole === 'admin' && (
          <div className="rounded-2xl bg-[#1d1d1f] p-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-display text-[14px] font-semibold">
                Edición total del sitio habilitada
              </p>
              <p className="text-[12px] text-white/70">
                Cambia textos, sube fotografías o administra usuarios operativos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdminStudio('textos');
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-[12.5px] font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#0077ed]"
            >
              <Settings className="h-3.5 w-3.5" />
              Editar textos y fotos
            </button>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#f5f5f7] px-5 py-2 text-[13.5px] font-medium text-[#1d1d1f] hover:bg-[#e8e8ed]"
          >
            Continuar en {currentRole === 'admin' ? 'Administrador' : currentRole === 'user' ? 'Usuario Operativo' : 'Vista Pública'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
