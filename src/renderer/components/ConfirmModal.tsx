import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  extra?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = '确定',
  cancelLabel = '取消',
  danger = false,
  extra,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="ck3-panel w-full max-w-md shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a3142] bg-[#13161e]">
          <div className="flex items-center gap-2 font-semibold text-sm text-[#e8e2d5]">
            <AlertTriangle className={`w-4 h-4 ${danger ? 'text-rose-400' : 'text-[#d4af37]'}`} />
            <span>{title}</span>
          </div>
          <button type="button" onClick={onCancel} className="ck3-btn-ghost p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3 text-sm text-[#b4bccb] leading-relaxed">
          <p>{description}</p>
          {extra}
        </div>
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#2a3142] bg-[#13161e]">
          <button type="button" onClick={onCancel} className="ck3-btn-secondary">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={danger ? 'ck3-btn-danger' : 'ck3-btn-gold'}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
