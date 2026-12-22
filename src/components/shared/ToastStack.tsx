import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../../context/GameContext';
import { useI18n } from '../../i18n';
import { soundEngine } from '../../services/soundEngine';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  const { t, tt } = useI18n();
  const playedToastIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    for (const toast of toasts) {
      if (playedToastIdsRef.current.has(toast.id)) continue;
      playedToastIdsRef.current.add(toast.id);
      if (toast.tone === 'success') {
        soundEngine.play('ui_reward');
      } else if (toast.tone === 'error') {
        soundEngine.play('ui_error');
      }
    }
  }, [toasts]);

  if (toasts.length === 0) return null;

  return (
    <div
      data-i18n-bound="true"
      className="pointer-events-none fixed inset-x-0 top-16 z-50 mx-auto flex max-w-md flex-col gap-2 px-4"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'error'
              ? AlertCircle
              : Info;
        const accent =
          toast.tone === 'success'
            ? 'border-emerald-500/40 bg-slate-900/95 text-emerald-100'
            : toast.tone === 'error'
              ? 'border-rose-500/40 bg-slate-900/95 text-rose-100'
              : 'border-sky-500/40 bg-slate-900/95 text-slate-100';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${accent}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1 leading-snug">{tt(toast.text)}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded p-0.5 text-slate-400 hover:text-white"
              aria-label={t('common.dismissNotification')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
