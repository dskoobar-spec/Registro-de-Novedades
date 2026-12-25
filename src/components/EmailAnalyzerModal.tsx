import React, { useMemo, useState } from 'react';
import { Sparkles, Check } from 'lucide-react';
import type { Requirement } from '../types/iss.ts';
import { parseMaritimeEmail } from '../utils/emailParser.ts';
import { Modal } from './Modal.tsx';

interface EmailAnalyzerModalProps {
  open: boolean;
  authorName?: string;
  onClose: () => void;
  onRegisterRequirement: (req: Requirement) => void;
}

const SAMPLE_CREW_EMAIL = `From: crewing@pacificlines.com
Subject: Crew Change Request - MV ATLANTIC LARCH / Manzanillo
Date: 02 Dec 2026 09:10

Good morning ISS Mexico Team,
Kindly assist with crew change at Manzanillo for MV ATLANTIC LARCH arriving 04 Dec.
We have 5 sign-on and 4 sign-off crew members requiring INM clearance, airport transfer from ZLO and hotel overnight.

Best regards,
Crewing Operations`;

const SAMPLE_PDA_EMAIL = `From: ops@vitolshipping.com
Subject: Urgent PDA Request - MT STENA IMPERATIVE at Coatzacoalcos
Date: 02 Dec 2026 09:35

Dear ISS Team,
Please provide your best proforma disbursement account (PDA) for MT STENA IMPERATIVE discharging 40,000 MT ULSD at Pajaritos terminal.

Thanks and regards,
Chartering Desk`;

export function EmailAnalyzerModal({
  open,
  authorName,
  onClose,
  onRegisterRequirement,
}: EmailAnalyzerModalProps) {
  const [rawEmail, setRawEmail] = useState('');
  const [editedTipo, setEditedTipo] = useState<string | null>(null);
  const [editedBuque, setEditedBuque] = useState<string | null>(null);
  const [editedPuerto, setEditedPuerto] = useState<string | null>(null);
  const [editedAsunto, setEditedAsunto] = useState<string | null>(null);
  const [editedDetalle, setEditedDetalle] = useState<string | null>(null);

  const parsed = useMemo(() => {
    if (!rawEmail.trim()) return null;
    return parseMaritimeEmail(rawEmail, new Date());
  }, [rawEmail]);

  const resetOverrides = () => {
    setEditedTipo(null);
    setEditedBuque(null);
    setEditedPuerto(null);
    setEditedAsunto(null);
    setEditedDetalle(null);
  };

  const handleLoadSample = (sample: string) => {
    setRawEmail(sample);
    resetOverrides();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed) return;
    const now = new Date();
    const id = `REQ-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}-${Math.floor(10 + Math.random() * 89)}`;
    onRegisterRequirement({
      id,
      fecha: parsed.fecha,
      usuario: authorName || 'Analizador de Correo',
      tipo: editedTipo ?? parsed.tipo,
      buque: (editedBuque ?? parsed.buque).toUpperCase(),
      puerto: editedPuerto ?? parsed.puerto,
      asunto: editedAsunto ?? parsed.asunto,
      requerimiento: editedDetalle ?? parsed.requerimiento,
      observaciones: authorName
        ? `[Importado por ${authorName}] Extraído automáticamente desde correo operativo.`
        : '[Importado] Extraído automáticamente desde correo operativo.',
      estatus: 'EN PROCESO',
      fechaFin: '',
      tiempoRespuesta: '',
    });
    setRawEmail('');
    resetOverrides();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Analizador de correos marítimos"
      subtitle="Pega un correo de Sedna u Outlook para extraer buque, puerto, categoría y resumen operativo."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label htmlFor="raw-email-input" className="text-[12.5px] font-medium text-[#6e6e73]">
              Texto del correo recibido
            </label>
            <div className="flex items-center gap-3 text-[12px]">
              <button
                type="button"
                onClick={() => handleLoadSample(SAMPLE_CREW_EMAIL)}
                className="font-medium text-[#0071e3] hover:underline"
              >
                Cargar ejemplo Crew Change
              </button>
              <button
                type="button"
                onClick={() => handleLoadSample(SAMPLE_PDA_EMAIL)}
                className="font-medium text-[#0071e3] hover:underline"
              >
                Cargar ejemplo PDA
              </button>
            </div>
          </div>
          <textarea
            id="raw-email-input"
            rows={6}
            value={rawEmail}
            onChange={(e) => {
              setRawEmail(e.target.value);
              resetOverrides();
            }}
            placeholder="Pega aquí el correo completo (Subject, From y cuerpo del mensaje)..."
            className="w-full rounded-2xl border border-[#d2d2d7] bg-[#f5f5f7]/60 p-4 font-mono text-[12.5px] leading-relaxed text-[#1d1d1f] focus:bg-white"
          />
        </div>

        {parsed && (
          <div className="rounded-2xl border border-[#e8e8ed] bg-[#f5f5f7]/60 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1d1d1f]">
                <Sparkles className="h-4 w-4 text-[#0071e3]" />
                Extracción automática lista para registrar
              </div>
              <span
                className={`text-[12px] font-medium ${
                  parsed.confianza === 'alta' ? 'text-[#15803d]' : 'text-[#b45309]'
                }`}
              >
                Confianza {parsed.confianza}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-[11.5px] font-medium text-[#6e6e73]">Categoría</span>
                <input
                  type="text"
                  value={editedTipo ?? parsed.tipo}
                  onChange={(e) => setEditedTipo(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] font-medium"
                />
              </label>
              <label className="block">
                <span className="text-[11.5px] font-medium text-[#6e6e73]">Buque detectado</span>
                <input
                  type="text"
                  value={editedBuque ?? parsed.buque}
                  onChange={(e) => setEditedBuque(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] font-medium"
                />
              </label>
              <label className="block">
                <span className="text-[11.5px] font-medium text-[#6e6e73]">Puerto</span>
                <input
                  type="text"
                  value={editedPuerto ?? parsed.puerto}
                  onChange={(e) => setEditedPuerto(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px] font-medium"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[11.5px] font-medium text-[#6e6e73]">Asunto</span>
              <input
                type="text"
                value={editedAsunto ?? parsed.asunto}
                onChange={(e) => setEditedAsunto(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
              />
            </label>

            <label className="block">
              <span className="text-[11.5px] font-medium text-[#6e6e73]">Requerimiento sintetizado</span>
              <textarea
                rows={3}
                value={editedDetalle ?? parsed.requerimiento}
                onChange={(e) => setEditedDetalle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 py-2 text-[13px]"
              />
            </label>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-[13.5px] font-medium text-[#6e6e73]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!parsed}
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
