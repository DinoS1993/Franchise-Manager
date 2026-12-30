import React, { useEffect, useState } from 'react';
import {
  subscribeFloatingFeedback,
  type FloatingFeedbackItem,
  type FloatingFeedbackTone,
} from '../../services/feedbackBus';

const TONE_CLASSES: Record<FloatingFeedbackTone, string> = {
  cash: 'border-emerald-400/70 bg-emerald-950/92 text-emerald-200 shadow-emerald-500/25',
  fans: 'border-cyan-400/70 bg-cyan-950/92 text-cyan-200 shadow-cyan-500/25',
  sync: 'border-sky-400/70 bg-sky-950/92 text-sky-200 shadow-sky-500/25',
  shout: 'border-amber-400/80 bg-amber-950/92 text-amber-200 shadow-amber-500/30',
  elo: 'border-violet-400/70 bg-violet-950/92 text-violet-200 shadow-violet-500/25',
  info: 'border-slate-500/70 bg-slate-950/92 text-slate-100 shadow-slate-900/40',
};

const POPUP_LIFETIME_MS = 1650;

/**
 * Lightweight GPU-composited (`transform` + `opacity` only) floating feedback overlay.
 * Renders concise reward/tactical badges (`+€95k`, `+25 Fans`, `UNIT SYNC +3%`, `SHOUT ACTIVE`)
 * without triggering layout reflow or backdrop blur over WebGL.
 */
export const FloatingFeedbackOverlay: React.FC = () => {
  const [items, setItems] = useState<FloatingFeedbackItem[]>([]);

  useEffect(() => {
    const timers: number[] = [];
    const unsub = subscribeFloatingFeedback((item) => {
      setItems((prev) => [...prev.slice(-4), item]);
      const timer = window.setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== item.id));
      }, POPUP_LIFETIME_MS);
      timers.push(timer);
    });

    return () => {
      unsub();
      for (const t of timers) {
        window.clearTimeout(t);
      }
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-3 top-12 z-[85] flex flex-col items-end gap-1.5 sm:right-5 sm:top-14"
      aria-live="polite"
      data-i18n-ignore="true"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className={`fm-float-popup rounded-lg border px-2.5 py-1 font-mono-num text-[11px] font-black uppercase tracking-wide shadow-lg ${TONE_CLASSES[item.tone]}`}
        >
          {item.text}
        </div>
      ))}
    </div>
  );
};
