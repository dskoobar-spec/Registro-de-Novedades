import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Check,
  Loader2,
  Mail,
  GitBranch,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import type { ParsedEmailDraft, Requirement } from '../types/iss.ts';
import { parseMaritimeEmail } from '../utils/emailParser.ts';
import { Modal } from './Modal.tsx';

interface EmailAnalyzerModalProps {
  open: boolean;
  authorName?: string;
  knownVessels?: string[];
  onClose: () => void;
  onRegisterRequirement: (req: Requirement) => void;
}

const SAMPLE_THREAD_EMAIL = `From: ops@atlanticshipping.com
Sent: Wed, 02 Dec 2026 14:20:00 -0600
Subject: RE: Crew Change Request - MV ATLANTIC LARCH / Manzanillo

Hi ISS Mexico Team,
In addition to the updated crew change below, please also arrange a dentist appointment for our Chief Cook upon arrival and coordinate launch delivery for 1 spare parts parcel (AWB 176-88451234).

Best regards,
Marine Operations

-----Original Message-----
From: crewing@atlanticshipping.com
Sent: Wed, 02 Dec 2026 10:15:00 -0600
Subject: RE: Crew Change Request - MV ATLANTIC LARCH / Manzanillo

Good morning Team,
Update: ETA is now revised to 06 Dec 14:00 LT and crew count changed to 5 sign-on and 2 sign-off (one off-signer was cancelled).
Please update hotel reservations accordingly.

Best regards,
Crewing Operations

-----Original Message-----
From: crewing@atlanticshipping.com
Sent: Tue, 01 Dec 2026 09:10:00 -0600
Subject: Crew Change Request - MV ATLANTIC LARCH / Manzanillo

Good morning ISS Mexico Team,
Kindly assist with crew change at Manzanillo for MV ATLANTIC LARCH arriving 04 Dec.
We have 4 sign-on and 3 sign-off crew members requiring INM clearance, airport transfer from ZLO and hotel overnight.

Best regards,
Crewing Operations`;

const SAMPLE_CREW_EMAIL = `From: crewing@pacificlines.com
Subject: Crew Change Request - MV ATLANTIC LARCH / Manzanillo
Date: 02 Dec 2026 09:10

Good morning ISS Mexico Team,
Kindly assist with crew change at Manzanillo for MV ATLANTIC LARCH arriving 04 Dec.
We have 5 sign-on and 4 sign-off crew members requiring INM clearance, airport transfer from ZLO and hotel overnight.

Best regards,
Crewing Operations`;

const SAMPLE_PDA_EMAIL = `From: ops@vitolshipping.com
Subject: Urgent PDA Request - MT STENA IMPERATIVE at Pajaritos
Date: 02 Dec 2026 09:35

Dear ISS Team,
Please provide your best proforma disbursement account (PDA) for MT STENA IMPERATIVE discharging 40,000 MT ULSD at Pajaritos terminal. Kindly advise expected berth prospects and any current draft restrictions.

Thanks and regards,
Chartering Desk`;

export function EmailAnalyzerModal({
  open,
  authorName,
  knownVessels = [],
  onClose,
  onRegisterRequirement,
}: EmailAnalyzerModalProps) {
  const [rawEmail, setRawEmail] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState<ParsedEmailDraft | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showFullTimeline, setShowFullTimeline] = useState(false);

  const [editedTipo, setEditedTipo] = useState<string | null>(null);
  const [editedBuque, setEditedBuque] = useState<string | null>(null);
  const [editedPuerto, setEditedPuerto] = useState<string | null>(null);
  const [editedAsunto, setEditedAsunto] = useState<string | null>(null);
  const [editedDetalle, setEditedDetalle] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const knownVesselsKey = knownVessels.join('|');

  const localParsed = useMemo(() => {
    if (!rawEmail.trim()) return null;
    return parseMaritimeEmail(rawEmail, new Date(), knownVessels);
  }, [rawEmail, knownVessels]);

  const parsed = aiAnalysis || localParsed;

  const resetOverrides = useCallback(() => {
    setEditedTipo(null);
    setEditedBuque(null);
    setEditedPuerto(null);
    setEditedAsunto(null);
    setEditedDetalle(null);
  }, []);

  const runAiAnalysis = useCallback(
    async (textToAnalyze: string, isManualTrigger = false) => {
      const trimmed = textToAnalyze.trim();
      if (trimmed.length < 20) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsAnalyzingAi(true);
      setAiError(null);
      try {
        const response = await fetch('/api/analyze-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawEmail: trimmed,
            knownVessels,
          }),
          signal: controller.signal,
        });

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(
            'El servidor de análisis con IA no respondió en este entorno. Se muestra la síntesis automática en español.'
          );
        }

        const data = (await response.json()) as {
          ok?: boolean;
          analysis?: ParsedEmailDraft;
          error?: string;
        };

        if (!response.ok || !data.ok || !data.analysis) {
          throw new Error(data.error || 'No se pudo completar el análisis profundo con IA.');
        }

        if (!controller.signal.aborted) {
          setAiAnalysis(data.analysis);
          resetOverrides();
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (isManualTrigger) {
          setAiError(
            err instanceof Error
              ? err.message
              : 'Error inesperado al consultar el analizador de correos con IA.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsAnalyzingAi(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [knownVesselsKey, resetOverrides]
  );

  // Auto-run deep Spanish AI synthesis shortly after pasting an email
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    const trimmed = rawEmail.trim();
    if (trimmed.length < 25) {
      abortRef.current?.abort();
      setIsAnalyzingAi(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void runAiAnalysis(trimmed, false);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [open, rawEmail, runAiAnalysis]);

  const handleTextChange = (next: string) => {
    setRawEmail(next);
    setAiAnalysis(null);
    setAiError(null);
    resetOverrides();
  };

  const handleLoadSample = (sample: string) => {
    handleTextChange(sample);
    setShowFullTimeline(false);
  };

  const handleAnalyzeWithAi = async () => {
    if (!rawEmail.trim() || isAnalyzingAi) return;
    await runAiAnalysis(rawEmail, true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed) return;
    const now = new Date();
    const id = `REQ-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}-${Math.floor(10 + Math.random() * 89)}`;

    const methodTag =
      parsed.origenAnalisis === 'ia' ? 'Analizado con IA' : 'Extraído desde correo';
    const baseNote = authorName
      ? `[${methodTag} por ${authorName}]`
      : `[${methodTag}]`;

    const obsParts: string[] = [
      `${baseNote} ${
        parsed.mensajesDetectados > 1
          ? `Cadena de ${parsed.mensajesDetectados} correos procesada.`
          : 'Correo operativo procesado.'
      }`,
    ];

    if (parsed.mensajesDetectados > 1 && parsed.solicitudOriginal) {
      obsParts.push(`Solicitud original: ${parsed.solicitudOriginal}`);
    }
    if (parsed.cambiosPosteriores.length > 0) {
      obsParts.push(`Cambios posteriores: ${parsed.cambiosPosteriores.join(' · ')}`);
    }

    onRegisterRequirement({
      id,
      fecha: parsed.fecha,
      usuario: authorName || 'Analizador de Correo',
      tipo: (editedTipo ?? parsed.tipo).trim().toUpperCase() || 'INFORMACIÓN',
      buque: (editedBuque ?? parsed.buque).trim().toUpperCase() || 'POR DEFINIR',
      puerto: (editedPuerto ?? parsed.puerto).trim() || 'Por confirmar',
      asunto: (editedAsunto ?? parsed.asunto).trim(),
      requerimiento: (editedDetalle ?? parsed.requerimiento).trim(),
      observaciones: obsParts.join('\n'),
      estatus: 'EN PROCESO',
      fechaFin: '',
      tiempoRespuesta: '',
    });

    abortRef.current?.abort();
    setRawEmail('');
    setAiAnalysis(null);
    setAiError(null);
    setShowFullTimeline(false);
    resetOverrides();
    onClose();
  };

  const hasThreadDetails =
    Boolean(parsed) &&
    ((parsed?.mensajesDetectados ?? 0) > 1 || (parsed?.cambiosPosteriores.length ?? 0) > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Analizador de correos marítimos"
      subtitle="Pega un correo o una cadena completa en cualquier idioma: el requerimiento se sintetiza automáticamente en español."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label
              htmlFor="raw-email-input"
              className="text-[12.5px] font-medium text-[#6e6e73]"
            >
              Correo o cadena de correos recibida
            </label>
            <div className="flex flex-wrap items-center gap-3 text-[12px]">
              <button
                type="button"
                onClick={() => handleLoadSample(SAMPLE_THREAD_EMAIL)}
                className="font-medium text-[#0071e3] hover:underline"
              >
                Ejemplo cadena (3 correos)
              </button>
              <span className="text-[#d2d2d7]">·</span>
              <button
                type="button"
                onClick={() => handleLoadSample(SAMPLE_CREW_EMAIL)}
                className="font-medium text-[#0071e3] hover:underline"
              >
                Ejemplo Crew Change
              </button>
              <span className="text-[#d2d2d7]">·</span>
              <button
                type="button"
                onClick={() => handleLoadSample(SAMPLE_PDA_EMAIL)}
                className="font-medium text-[#0071e3] hover:underline"
              >
                Ejemplo PDA
              </button>
            </div>
          </div>

          <textarea
            id="raw-email-input"
            rows={7}
            value={rawEmail}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder="Pega aquí el correo completo o toda la cadena de respuestas (From, Sent, Subject y cuerpo en inglés o español)..."
            className="w-full rounded-2xl border border-[#d2d2d7] bg-[#f5f5f7]/60 p-4 font-mono text-[12px] leading-relaxed text-[#1d1d1f] focus:border-[#0071e3] focus:bg-white focus:outline-none"
          />

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] text-[#6e6e73]">
              {parsed ? (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#0071e3]" />
                  {parsed.mensajesDetectados > 1
                    ? `${parsed.mensajesDetectados} correos detectados en el hilo`
                    : '1 correo detectado'}
                  {parsed.temasSecundarios && parsed.temasSecundarios.length > 0 && (
                    <span className="text-[#86868b]">
                      · Temas adicionales: {parsed.temasSecundarios.join(', ')}
                    </span>
                  )}
                </span>
              ) : (
                'Acepta correos sueltos y cadenas largas con respuestas o reenvíos.'
              )}
            </p>

            <div className="flex items-center gap-2">
              {rawEmail.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => handleTextChange('')}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-medium text-[#6e6e73] hover:bg-[#f5f5f7] hover:text-[#1d1d1f]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Limpiar
                </button>
              )}
              <button
                type="button"
                disabled={!rawEmail.trim() || isAnalyzingAi}
                onClick={() => void handleAnalyzeWithAi()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0071e3]/30 bg-[#0071e3]/8 px-4 py-1.5 text-[12.5px] font-semibold text-[#0071e3] transition-colors hover:bg-[#0071e3]/15 disabled:opacity-40"
              >
                {isAnalyzingAi ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Analizando correo completo...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    {aiAnalysis ? 'Re-analizar con IA' : 'Analizar a profundidad con IA'}
                  </>
                )}
              </button>
            </div>
          </div>

          {aiError && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#f59e0b]/35 bg-[#fffbeb] px-3.5 py-2.5 text-[12.5px] text-[#92400e]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#d97706]" />
              <div>
                <p className="font-medium">Análisis con IA no disponible en este intento</p>
                <p className="mt-0.5 text-[#92400e]/90">{aiError}</p>
              </div>
            </div>
          )}
        </div>

        {parsed && (
          <div className="space-y-4">
            {/* Thread / Chain Breakdown when multiple messages or subsequent changes are detected */}
            {hasThreadDetails && (
              <div className="rounded-2xl border border-[#d2d2d7]/90 bg-white p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1d1d1f]">
                    <GitBranch className="h-4 w-4 text-[#0071e3]" />
                    Análisis de la cadena ({parsed.mensajesDetectados}{' '}
                    {parsed.mensajesDetectados === 1 ? 'correo' : 'correos'})
                  </div>
                  {parsed.hilo.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowFullTimeline((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0071e3] hover:underline"
                    >
                      {showFullTimeline ? (
                        <>
                          Ocultar cronología <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Ver cronología completa <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#e8e8ed] bg-[#f5f5f7]/60 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e6e73]">
                      1. Solicitud original
                    </p>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#1d1d1f]">
                      {parsed.solicitudOriginal || 'No especificada.'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#0071e3]/20 bg-[#f0f7ff]/70 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0071e3]">
                      2. Cambios y adiciones posteriores
                    </p>
                    {parsed.cambiosPosteriores.length > 0 ? (
                      <ul className="mt-1.5 space-y-1.5 text-[12.5px] leading-relaxed text-[#1d1d1f]">
                        {parsed.cambiosPosteriores.map((change, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#0071e3] shrink-0" />
                            <span>{change}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1.5 text-[12.5px] text-[#6e6e73]">
                        Sin modificaciones adicionales respecto al mensaje inicial.
                      </p>
                    )}
                  </div>
                </div>

                {showFullTimeline && parsed.hilo.length > 0 && (
                  <div className="border-t border-[#e8e8ed] pt-3 space-y-2.5">
                    {parsed.hilo.map((msg) => (
                      <div
                        key={msg.index}
                        className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3 text-[12px] border-l-2 border-[#d2d2d7] pl-3"
                      >
                        <div className="shrink-0 font-semibold text-[#1d1d1f] sm:w-44">
                          <span>
                            #{msg.index}{' '}
                            {msg.rol === 'original'
                              ? 'Original'
                              : msg.rol === 'ultimo'
                                ? 'Último correo'
                                : 'Seguimiento'}
                          </span>
                          <div className="font-normal text-[11px] text-[#6e6e73] truncate">
                            {msg.remitente}
                            {msg.fecha ? ` · ${msg.fecha}` : ''}
                          </div>
                        </div>
                        <div className="text-[#3a3a3c] leading-relaxed">{msg.resumen}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Structured Editable Result */}
            <div className="rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7]/60 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1d1d1f]">
                  <Sparkles className="h-4 w-4 text-[#0071e3]" />
                  {parsed.origenAnalisis === 'ia'
                    ? 'Análisis profundo con IA listo para registrar'
                    : 'Extracción automática lista para registrar'}
                </div>
                <div className="flex items-center gap-3 text-[12px]">
                  <span className="text-[#6e6e73]">
                    {parsed.origenAnalisis === 'ia' ? 'Motor IA' : 'Lectura rápida'}
                  </span>
                  <span className="text-[#d2d2d7]">·</span>
                  <span
                    className={`font-medium ${
                      parsed.confianza === 'alta' ? 'text-[#15803d]' : 'text-[#b45309]'
                    }`}
                  >
                    Confianza {parsed.confianza}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-[11.5px] font-medium text-[#6e6e73]">Categoría</span>
                  <input
                    type="text"
                    value={editedTipo ?? parsed.tipo}
                    onChange={(e) => setEditedTipo(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] font-medium text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11.5px] font-medium text-[#6e6e73]">Buque detectado</span>
                  <input
                    type="text"
                    value={editedBuque ?? parsed.buque}
                    onChange={(e) => setEditedBuque(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] font-medium text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11.5px] font-medium text-[#6e6e73]">Puerto</span>
                  <input
                    type="text"
                    value={editedPuerto ?? parsed.puerto}
                    onChange={(e) => setEditedPuerto(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] font-medium text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[11.5px] font-medium text-[#6e6e73]">Asunto</span>
                <input
                  type="text"
                  value={editedAsunto ?? parsed.asunto}
                  onChange={(e) => setEditedAsunto(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11.5px] font-medium text-[#6e6e73]">
                  Requerimiento sintetizado (motivo vigente y cambios)
                </span>
                <textarea
                  rows={4}
                  value={editedDetalle ?? parsed.requerimiento}
                  onChange={(e) => setEditedDetalle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2.5 text-[13px] leading-relaxed text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none"
                />
              </label>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-[13.5px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!parsed || isAnalyzingAi}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-5 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-[#0077ed] disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
            Registrar en Requerimientos
          </button>
        </div>
      </form>
    </Modal>
  );
}
