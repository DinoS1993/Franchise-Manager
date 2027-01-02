import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ToastMessage } from '../../context/GameContext';
import { useI18n } from '../../i18n';
import { soundEngine } from '../../services/soundEngine';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss?: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts }) => {
  const { tt } = useI18n();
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
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] mx-auto flex max-w-md flex-col items-center gap-1.5 px-4"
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
            ? 'border-emerald-400/55 bg-[#081524]/95 text-emerald-100'
            : toast.tone === 'error'
              ? 'border-rose-400/60 bg-[#1a0b16]/95 text-rose-100'
              : 'border-sky-400/55 bg-[#081326]/95 text-sky-100';

        return (
          <div
            key={toast.id}
            className={`pointer-events-none flex w-fit max-w-full items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-[0_10px_28px_rgba(0,0,0,0.75)] ${accent}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="leading-snug">{tt(toast.text)}</span>
          </div>
        );
      })}
    </div>
  );
};
