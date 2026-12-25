import { FileSpreadsheet, AlertTriangle } from 'lucide-react';
import { Modal } from './Modal.tsx';

export interface PendingSheetsWrite {
  kind: 'vessel' | 'requirement' | 'batch';
  actionTitle: string;
  spreadsheetTitle: string;
  sheetName: string;
  targetRowLabel: string;
  summaryRows: Array<{ label: string; value: string }>;
  confirmLabel?: string;
  onConfirmWrite: () => Promise<void>;
  onLocalOnly?: () => void;
}

interface SheetsWriteConfirmModalProps {
  pending: PendingSheetsWrite | null;
  isWriting: boolean;
  onCancel: () => void;
}

export function SheetsWriteConfirmModal({
  pending,
  isWriting,
  onCancel,
}: SheetsWriteConfirmModalProps) {
  if (!pending) return null;

  return (
    <Modal
      open={Boolean(pending)}
      onClose={() => {
        if (!isWriting) onCancel();
      }}
      title="Confirmar escritura en Google Sheets"
      subtitle="Revisa el cambio antes de actualizar directamente tu hoja de cálculo."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        <div className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-4 flex items-start gap-3 text-[13px] text-[#92400e]">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-[#d97706]" />
          <div>
            <p className="font-semibold text-[#78350f]">{pending.actionTitle}</p>
            <p className="mt-1">
              Hoja: <strong>{pending.spreadsheetTitle || 'Google Sheets'}</strong> · Pestaña:{' '}
              <strong>{pending.sheetName}</strong> ({pending.targetRowLabel}).
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#e8e8ed] bg-[#fbfbfd] divide-y divide-[#e8e8ed]">
          {pending.summaryRows.map((item) => (
            <div
              key={item.label}
              className="flex items-start justify-between gap-4 px-4 py-2.5 text-[13px]"
            >
              <span className="text-[#6e6e73] shrink-0">{item.label}</span>
              <span className="font-medium text-[#1d1d1f] text-right break-words">
                {item.value || '—'}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2 border-t border-[#e8e8ed]">
          <button
            type="button"
            disabled={isWriting}
            onClick={onCancel}
            className="rounded-full px-4 py-2 text-[13px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] disabled:opacity-40"
          >
            Cancelar
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {pending.onLocalOnly && (
              <button
                type="button"
                disabled={isWriting}
                onClick={pending.onLocalOnly}
                className="rounded-full border border-[#d2d2d7] bg-white px-4 py-2 text-[13px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-40"
              >
                Solo en la plataforma
              </button>
            )}
            <button
              type="button"
              disabled={isWriting}
              onClick={() => void pending.onConfirmWrite()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#166534] disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {isWriting
                ? 'Guardando en Sheets…'
                : pending.confirmLabel || 'Confirmar y guardar en Sheets'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
