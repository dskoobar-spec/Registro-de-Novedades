import { useState } from 'react';
import { ChevronDown, Eye, Menu, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { AppSection, UserRole } from '../types/iss.ts';

interface NavbarProps {
  brandName: string;
  activeSection: AppSection;
  currentRole: UserRole;
  onNavigate: (section: AppSection) => void;
  onOpenRoleSwitcher: () => void;
}

const NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: 'operaciones', label: 'Operaciones' },
  { id: 'requerimientos', label: 'Requerimientos' },
  { id: 'metricas', label: 'Métricas' },
  { id: 'combustible', label: 'Combustible' },
  { id: 'finanzas', label: 'Finanzas' },
];

export function Navbar({
  brandName,
  activeSection,
  currentRole,
  onNavigate,
  onOpenRoleSwitcher,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (section: AppSection) => {
    onNavigate(section);
    setMobileOpen(false);
  };

  const RoleIcon =
    currentRole === 'admin' ? ShieldCheck : currentRole === 'user' ? UserCheck : Eye;

  const roleButtonLabel =
    currentRole === 'admin'
      ? 'Administrador'
      : currentRole === 'user'
        ? 'Usuario'
        : 'Vista Pública';

  const roleButtonStyle =
    currentRole === 'admin'
      ? 'bg-[#1d1d1f] text-white hover:bg-black'
      : currentRole === 'user'
        ? 'bg-[#0071e3] text-white hover:bg-[#0077ed]'
        : 'border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]';

  return (
    <header className="sticky top-0 z-40 h-13 border-b border-[#e8e8ed] bg-white/82 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-5 lg:px-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('inicio')}
          className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[#1d1d1f] whitespace-nowrap shrink-0 transition-opacity hover:opacity-75"
        >
          {brandName || 'ISS Marine'}
        </button>

        {/* Zone 2: Primary Navigation (5 concise single-line links) */}
        <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative py-1 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-[#1d1d1f]'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[#1d1d1f]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Role / View Switcher Control */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenRoleSwitcher();
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${roleButtonStyle}`}
          >
            <RoleIcon className="h-3.5 w-3.5" />
            <span>{roleButtonLabel}</span>
            <ChevronDown className="h-3 w-3 opacity-75" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded-full text-[#1d1d1f] hover:bg-[#f5f5f7]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-b border-[#e8e8ed] bg-white/98 backdrop-blur-xl px-5 py-4 shadow-lg">
          <nav className="flex flex-col divide-y divide-[#e8e8ed]">
            <button
              type="button"
              onClick={() => handleSelect('inicio')}
              className={`py-3 text-left text-[15px] font-medium ${
                activeSection === 'inicio' ? 'text-[#0071e3]' : 'text-[#1d1d1f]'
              }`}
            >
              Inicio
            </button>
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`py-3 text-left text-[15px] font-medium ${
                  activeSection === 'inicio'
                    ? 'text-[#1d1d1f]'
                    : activeSection === item.id
                      ? 'text-[#0071e3]'
                      : 'text-[#1d1d1f]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
