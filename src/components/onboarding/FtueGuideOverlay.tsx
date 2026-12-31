import React, { useEffect } from 'react';
import { Building2, CheckCircle2, ChevronRight, Play, Sparkles, Users, X } from 'lucide-react';
import type { NavTab } from '../layout/BottomNav';
import { logFtueAnalyticsEvent } from '../../services/nativeServices';

export type FtueStepId = 'squad' | 'match' | 'signing' | 'campus' | 'complete';

export const FTUE_STORAGE_KEY = 'fm_ftue_progress_v1';

export interface FtueSavedState {
  clubCreatedAt: number;
  step: FtueStepId;
  skipped?: boolean;
}

export function loadFtueStep(clubCreatedAt: number, hasPlayedAnyMatch: boolean): FtueStepId {
  if (typeof window === 'undefined') return 'complete';
  try {
    const raw = window.localStorage.getItem(FTUE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FtueSavedState;
      if (parsed.clubCreatedAt === clubCreatedAt) {
        return parsed.step;
      }
    }
  } catch {
    // Ignore
  }
  // Never interrupt existing veteran saves — only guide brand-new clubs (< 15 min old with 0 matches)
  const isFreshClub = !hasPlayedAnyMatch && Date.now() - clubCreatedAt < 15 * 60_000;
  return isFreshClub ? 'squad' : 'complete';
}

export function saveFtueStep(clubCreatedAt: number, step: FtueStepId, skipped = false): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: FtueSavedState = { clubCreatedAt, step, skipped };
    window.localStorage.setItem(FTUE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore
  }
}

interface FtueGuideBannerProps {
  step: FtueStepId;
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  onAdvance: (next: FtueStepId) => void;
  onSkip: () => void;
}

const STEP_META: Record<
  Exclude<FtueStepId, 'complete'>,
  {
    stepNum: number;
    title: string;
    hint: string;
    cta: string;
    targetTab: NavTab;
    nextStep: FtueStepId;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  squad: {
    stepNum: 1,
    title: 'Auto-Fill Your Starting Lineup',
    hint: 'Open Squad & tap "Auto-Pick Best XI" or "Recommended Tactic" with your Assistant Coach.',
    cta: 'Open Squad',
    targetTab: 'roster',
    nextStep: 'match',
    Icon: Users,
  },
  match: {
    stepNum: 2,
    title: 'Play Your First 60s Showcase Match',
    hint: 'Head to Lobby, kick off Matchday 1, and trigger 1 Touchline Shout during live play!',
    cta: 'Go to Matchday',
    targetTab: 'hq',
    nextStep: 'signing',
    Icon: Play,
  },
  signing: {
    stepNum: 3,
    title: 'Celebrate a Star Signing Reveal',
    hint: 'Visit the Transfer Market to sign your first recruit and watch the 3D Signing Reveal!',
    cta: 'Open Market',
    targetTab: 'market',
    nextStep: 'campus',
    Icon: Sparkles,
  },
  campus: {
    stepNum: 4,
    title: 'Complete Your First Campus Action',
    hint: 'Start upgrading any Campus facility to expand capacity & unlock new club divisions.',
    cta: 'Open Campus',
    targetTab: 'campus',
    nextStep: 'complete',
    Icon: Building2,
  },
};

export const FtueGuideBanner: React.FC<FtueGuideBannerProps> = ({
  step,
  activeTab,
  onNavigate,
  onAdvance,
  onSkip,
}) => {
  useEffect(() => {
    if (step === 'squad') {
      logFtueAnalyticsEvent('ftue_start');
    }
  }, [step]);

  if (step === 'complete') return null;

  const meta = STEP_META[step];
  const Icon = meta.Icon;
  const onTargetTab = activeTab === meta.targetTab;

  return (
    <div className="safe-pad-x shrink-0 border-b border-amber-400/35 bg-gradient-to-r from-[#132347] via-[#172c56] to-[#0f1d3a] py-1">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-amber-400 text-slate-950 shadow sm:h-6 sm:w-6 sm:rounded-lg">
            <Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 lg:block">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 font-mono-num text-[9px] font-black uppercase text-amber-300">
                Guide {meta.stepNum}/4
              </span>
              <p className="truncate text-[11px] font-extrabold text-white sm:text-xs">{meta.title}</p>
            </div>
            <p className="hidden truncate text-[10px] text-slate-300 lg:block">{meta.hint}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!onTargetTab ? (
            <button
              type="button"
              onClick={() => onNavigate(meta.targetTab)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950 shadow hover:bg-amber-300 sm:px-2.5 sm:py-1 sm:text-[11px]"
            >
              <span>{meta.cta}</span>
              <ChevronRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (meta.nextStep === 'complete') {
                  logFtueAnalyticsEvent('ftue_complete');
                }
                onAdvance(meta.nextStep);
              }}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-400 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950 shadow hover:bg-emerald-300 sm:px-2.5 sm:py-1 sm:text-[11px]"
            >
              <CheckCircle2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>{meta.nextStep === 'complete' ? 'Finish Guide' : 'Next Step'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              logFtueAnalyticsEvent('ftue_complete', { skipped: true });
              onSkip();
            }}
            className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:border-slate-500 hover:text-white sm:px-2 sm:py-1"
            title="Skip Guided Tutorial"
          >
            <X className="h-3 w-3" />
            <span className="hidden md:inline">Skip Tutorial</span>
          </button>
        </div>
      </div>
    </div>
  );
};
