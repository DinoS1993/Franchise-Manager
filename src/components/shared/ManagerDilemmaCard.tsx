import React from 'react';
import { Flame, Landmark, Megaphone, Newspaper, ShieldCheck, Sparkles } from 'lucide-react';
import type { ManagerDilemma } from '../../types/game';

interface ManagerDilemmaCardProps {
  dilemma: ManagerDilemma;
  treasury: number;
  onResolve: (choiceId: string) => void;
}

const CATEGORY_META: Record<
  ManagerDilemma['category'],
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  press: {
    label: 'Press Conference',
    badgeClass: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
    icon: Newspaper,
  },
  derby: {
    label: 'Derby Mind Games',
    badgeClass: 'border-rose-400/55 bg-rose-500/20 text-rose-200',
    icon: Flame,
  },
  dressing_room: {
    label: 'Dressing Room',
    badgeClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    icon: Megaphone,
  },
  sponsor: {
    label: 'Commercial Partner',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
    icon: Sparkles,
  },
  board: {
    label: 'Boardroom Memo',
    badgeClass: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
    icon: Landmark,
  },
};

const TONE_STYLES: Record<'bold' | 'diplomatic' | 'pragmatic', string> = {
  bold: 'border-amber-400/45 bg-amber-950/25 hover:border-amber-300',
  diplomatic: 'border-sky-400/45 bg-sky-950/25 hover:border-sky-300',
  pragmatic: 'border-emerald-400/45 bg-emerald-950/25 hover:border-emerald-300',
};

export const ManagerDilemmaCard: React.FC<ManagerDilemmaCardProps> = ({
  dilemma,
  treasury,
  onResolve,
}) => {
  const meta = CATEGORY_META[dilemma.category];
  const Icon = meta.icon;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-br from-[#101A31] via-[#0B1222] to-[#080D19] p-5 shadow-[0_0_30px_rgba(251,191,36,0.12)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${meta.badgeClass}`}
        >
          <Icon className="h-3.5 w-3.5" />
          {meta.label}
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
          Manager Decision Required
        </span>
      </div>

      <div className="mt-3 space-y-1">
        <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
          {dilemma.headline}
        </h3>
        <p className="text-[11px] font-bold text-amber-300">
          {dilemma.speaker} · <span className="font-normal text-slate-400">{dilemma.speakerRole}</span>
        </p>
        <p className="pt-1 text-xs leading-relaxed text-slate-200">{dilemma.prompt}</p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {dilemma.choices.map((choice) => {
          const requiredCash = choice.cashDelta && choice.cashDelta < 0 ? Math.abs(choice.cashDelta) : 0;
          const unaffordable = requiredCash > 0 && treasury < requiredCash;
          return (
            <button
              key={choice.id}
              type="button"
              disabled={unaffordable}
              onClick={() => onResolve(choice.id)}
              className={`flex flex-col justify-between rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${TONE_STYLES[choice.tone]}`}
            >
              <div className="space-y-1">
                <span className="inline-block rounded bg-slate-950/75 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-300">
                  {choice.tone}
                </span>
                <p className="text-xs font-bold leading-snug text-white">{choice.label}</p>
              </div>
              <p className="mt-2.5 border-t border-white/10 pt-2 font-mono-num text-[10px] font-bold text-amber-200">
                {unaffordable
                  ? `Need €${requiredCash.toLocaleString()} cash`
                  : choice.previewEffect}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
};
