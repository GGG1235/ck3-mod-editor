import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  detail?: string;
}

interface ToastContextValue {
  notify: (kind: ToastKind, title: string, detail?: string, durationMs?: number) => void;
  success: (title: string, detail?: string) => void;
  error: (title: string, detail?: string) => void;
  warning: (title: string, detail?: string) => void;
  info: (title: string, detail?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (kind: ToastKind, title: string, detail?: string, durationMs = 3600) => {
      const id = nextToastId++;
      setToasts((prev) => [...prev.slice(-4), { id, kind, title, detail }]);
      if (durationMs > 0) {
        window.setTimeout(() => dismiss(id), durationMs);
      }
    },
    [dismiss]
  );

  const value: ToastContextValue = {
    notify,
    success: useCallback((t, d) => notify('success', t, d, 3000), [notify]),
    error: useCallback((t, d) => notify('error', t, d, 5500), [notify]),
    warning: useCallback((t, d) => notify('warning', t, d, 4200), [notify]),
    info: useCallback((t, d) => notify('info', t, d, 3200), [notify]),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-80 pointer-events-none">
        {toasts.map((toast) => {
          const styleMap = {
            success: 'border-emerald-500/40 bg-[#121f19]/95 text-emerald-100',
            error: 'border-rose-500/40 bg-[#241316]/95 text-rose-100',
            warning: 'border-amber-500/40 bg-[#241d12]/95 text-amber-100',
            info: 'border-[#d4af37]/40 bg-[#171b24]/95 text-[#e8e2d5]',
          }[toast.kind];
          const Icon = {
            success: CheckCircle2,
            error: AlertCircle,
            warning: AlertTriangle,
            info: Info,
          }[toast.kind];
          const iconColor = {
            success: 'text-emerald-400',
            error: 'text-rose-400',
            warning: 'text-amber-400',
            info: 'text-[#d4af37]',
          }[toast.kind];

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto ck3-toast-enter flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 shadow-xl backdrop-blur ${styleMap}`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold leading-snug">{toast.title}</div>
                {toast.detail && (
                  <div className="text-[11px] opacity-80 mt-0.5 break-words">{toast.detail}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="opacity-60 hover:opacity-100 p-0.5"
                title="关闭"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
