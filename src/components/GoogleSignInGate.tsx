import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { SiteContentConfig } from '../types/iss.ts';
import { isEmbeddedInIframe, type GoogleAuthErrorDetails } from '../utils/googleAuth.ts';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';

interface GoogleSignInGateProps {
  siteContent: SiteContentConfig;
  isSigningInGoogle: boolean;
  isSigningInOperator: boolean;
  notice: string | null;
  authErrorDetails?: GoogleAuthErrorDetails | null;
  onAdminGoogleSignIn: () => void;
  onAdminBasicGoogleSignIn: () => void;
  onOperatorSignIn: (username: string, passcode: string) => Promise<void>;
}

export function GoogleSignInGate({
  siteContent,
  isSigningInGoogle,
  isSigningInOperator,
  notice,
  authErrorDetails,
  onAdminGoogleSignIn,
  onAdminBasicGoogleSignIn,
  onOperatorSignIn,
}: GoogleSignInGateProps) {
  const [mode, setMode] = useState<'operator' | 'admin'>('operator');
  const [username, setUsername] = useState('');
  const [passcode, setPasscode] = useState('');
  const [localError, setLocalError] = useState('');

  const embeddedInIframe = isEmbeddedInIframe();
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleOperatorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    if (!username.trim() || !passcode.trim()) {
      setLocalError('Ingresa tu usuario asignado y tu clave de acceso.');
      return;
    }
    try {
      await onOperatorSignIn(username.trim(), passcode);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'No se pudo validar tu acceso operativo.'
      );
    }
  };

  const activeError = localError || authErrorDetails?.message || notice;

  return (
    <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f] flex flex-col">
      {/* Top quiet brand header */}
      <header className="h-14 border-b border-[#e8e8ed] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <div className="inline-flex items-center gap-3">
            {siteContent.logoImage ? (
              <span className="inline-flex items-center rounded-xl bg-[#0e2a44] px-2.5 py-1 shadow-xs">
                <img
                  src={siteContent.logoImage}
                  alt={siteContent.companyName}
                  referrerPolicy="no-referrer"
                  className="h-7 w-auto object-contain block"
                />
              </span>
            ) : (
              <span className="font-display text-[17px] font-semibold tracking-[-0.02em]">
                {siteContent.brandName}
              </span>
            )}
          </div>
          <span className="text-[12.5px] font-medium text-[#6e6e73]">
            Plataforma sincronizada en tiempo real
          </span>
        </div>
      </header>

      {/* Main centered editorial access screen */}
      <main className="flex-1 flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-4xl overflow-hidden rounded-[28px] border border-[#e8e8ed] bg-white shadow-[0_24px_60px_-24px_rgba(15,23,36,0.12)] grid grid-cols-1 lg:grid-cols-12">
          {/* Left visual marine showcase */}
          <div className="relative lg:col-span-5 bg-[#0e2a44] text-white p-8 sm:p-10 flex flex-col justify-between min-h-[260px]">
            <img
              src={siteContent.heroImage}
              alt="Operaciones marítimas"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover opacity-35"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(160deg, rgba(14,42,68,0.88) 0%, rgba(11,18,30,0.92) 100%)',
              }}
            />

            <div className="relative z-10">
              {siteContent.logoImage && (
                <img
                  src={siteContent.logoImage}
                  alt={siteContent.companyName}
                  referrerPolicy="no-referrer"
                  className="h-10 w-auto object-contain"
                />
              )}
              <p className="mt-6 text-[12px] font-medium uppercase tracking-[0.08em] text-white/65">
                {siteContent.companyName}
              </p>
              <h1 className="mt-2 font-display text-[26px] sm:text-[30px] font-semibold leading-[1.12] tracking-[-0.025em] text-white">
                {siteContent.heroTitle}
              </h1>
            </div>

            <div className="relative z-10 mt-8 pt-6 border-t border-white/15 space-y-2.5 text-[13px] text-white/80">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ade80] mt-0.5" />
                <span>Sincronización automática en tiempo real entre todo tu equipo.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ade80] mt-0.5" />
                <span>Operadores ingresan solo con su usuario y clave — sin conectar Google ni abrir Sheets.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ade80] mt-0.5" />
                <span>Solo el Administrador conecta Google Sheets para importar o exportar cambios.</span>
              </div>
            </div>
          </div>

          {/* Right dual-mode sign-in panel */}
          <div className="lg:col-span-7 p-8 sm:p-10 lg:p-12 flex flex-col justify-center">
            {/* Mode Switcher */}
            <div className="inline-flex rounded-xl bg-[#f5f5f7] p-1 self-start">
              <button
                type="button"
                onClick={() => {
                  setMode('operator');
                  setLocalError('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
                  mode === 'operator'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                <UserCheck className="h-4 w-4" />
                Usuario Operativo
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('admin');
                  setLocalError('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
                  mode === 'admin'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Administrador
              </button>
            </div>

            {activeError && (
              <div className="mt-5 rounded-2xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13px] text-[#991b1b] space-y-2">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p>{activeError}</p>
                    {authErrorDetails?.code && !localError && (
                      <p className="font-mono text-[11px] text-[#b91c1c]/80">
                        Código: {authErrorDetails.code}
                      </p>
                    )}
                  </div>
                </div>
                {mode === 'admin' && (authErrorDetails?.suggestNewTab || embeddedInIframe) && currentUrl && (
                  <div className="pl-6 pt-0.5">
                    <a
                      href={currentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#fca5a5] px-3.5 py-1.5 text-[12px] font-medium text-[#991b1b] hover:bg-[#fee2e2]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir en pestaña nueva para iniciar sesión
                    </a>
                  </div>
                )}
              </div>
            )}

            {mode === 'operator' ? (
              <form onSubmit={handleOperatorSubmit} className="mt-6 space-y-4">
                <div>
                  <h2 className="font-display text-[23px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
                    Ingreso de Usuario Operativo
                  </h2>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-[#6e6e73]">
                    Usa el usuario y clave que te asignó tu administrador. No necesitas cuenta de Google ni abrir hojas de cálculo.
                  </p>
                </div>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#6e6e73]">Usuario asignado</span>
                  <input
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ej. carlos.vera"
                    className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2.5 text-[14px] text-[#1d1d1f]"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-[#6e6e73]">Clave de acceso</span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3.5 py-2.5 text-[14px] text-[#1d1d1f]"
                  />
                </label>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={isSigningInOperator}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0071e3] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#0077ed] disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    {isSigningInOperator ? 'Verificando acceso…' : 'Ingresar a operaciones'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-6 space-y-5">
                <div>
                  <h2 className="font-display text-[23px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
                    Acceso de Administrador
                  </h2>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-[#6e6e73]">
                    Conecta tu cuenta de Google para administrar usuarios operativos, finanzas y sincronizar directamente con{' '}
                    <strong className="font-medium text-[#1d1d1f]">Google Sheets</strong>. Todos los demás usuarios verán los cambios en tiempo real automáticamente.
                  </p>
                </div>

                <div className="flex flex-col items-start gap-3">
                  <GoogleSignInButton
                    onClick={onAdminGoogleSignIn}
                    disabled={isSigningInGoogle}
                    label={isSigningInGoogle ? 'Conectando con Google…' : 'Sign in with Google'}
                  />

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-0.5">
                    <button
                      type="button"
                      disabled={isSigningInGoogle}
                      onClick={onAdminBasicGoogleSignIn}
                      className="text-[12.5px] font-medium text-[#0071e3] hover:underline disabled:opacity-50"
                    >
                      Entrar solo como Administrador (conectar Sheets después)
                    </button>

                    {embeddedInIframe && currentUrl && (
                      <a
                        href={currentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir en pestaña nueva
                      </a>
                    )}
                  </div>

                  <p className="inline-flex items-center gap-1.5 text-[12px] text-[#6e6e73]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0071e3] shrink-0" />
                    Solo el Administrador vincula Google Sheets; tus operadores usan su usuario propio.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
