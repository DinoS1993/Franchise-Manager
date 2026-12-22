import React from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  FastForward,
  Flame,
  Globe2,
  Play,
  RotateCcw,
  Swords,
  Trophy,
} from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import { getOmniShowdownCooldownMs } from '../../engine/omniShowdown';
import type { FranchiseState, PublicClubSnapshot } from '../../types/game';
import { formatCountdown, formatCurrency } from '../../utils/format';
import { PagerBar, useCompactLandscape, usePagination } from '../shared/PagerBar';

interface OmniShowdownPanelProps {
  franchise: FranchiseState;
  onlineClubs: PublicClubSnapshot[];
  now: number;
  onLaunch: (opponent: PublicClubSnapshot) => void;
  onSimNextLeg: () => void;
  onSimFull: () => void;
  onDismiss: () => void;
}

export const OmniShowdownPanel: React.FC<OmniShowdownPanelProps> = ({
  franchise,
  onlineClubs,
  now,
  onLaunch,
  onSimNextLeg,
  onSimFull,
  onDismiss,
}) => {
  const compact = useCompactLandscape();
  const active = franchise.activeOmniShowdown;
  const cooldownMs = getOmniShowdownCooldownMs(franchise, now);
  const bestOfPreview: 3 | 5 = franchise.unlockedSports.length >= 4 ? 5 : 3;
  const rivalsPager = usePagination(onlineClubs.slice(0, 12), compact ? 4 : 6);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* Compact Header Banner */}
      <section className="surface-card flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-extrabold uppercase text-white sm:text-lg">
              Omni-Sport Showdown (Best of {active?.bestOf ?? bestOfPreview})
            </h3>
            <span className="hidden text-[10px] font-bold uppercase tracking-wider text-amber-400 sm:inline">
              Club vs. Club Series
            </span>
          </div>
          <p className="truncate text-[10px] text-slate-400">
            Pit your campus against a rival across {bestOfPreview} consecutive sport legs — sudden-death tiebreakers every leg.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-1 font-mono-num text-[10px] font-bold text-amber-200">
            <Trophy className="h-3 w-3 text-amber-400" />
            {franchise.omniShowdownsWon ?? 0} Won
          </span>
          {cooldownMs > 0 && !active && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono-num text-[10px] font-bold text-slate-300">
              <Clock className="h-3 w-3 text-sky-400" />
              {formatCountdown(cooldownMs)}
            </span>
          )}
        </div>
      </section>

      {/* ACTIVE OR FINISHED SERIES TRACKER */}
      {active ? (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden rounded-2xl border border-amber-400/35 p-3">
          {/* Compact Scoreboard */}
          <div className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/85 px-3 py-2">
            <div className="flex items-center gap-2">
              <span
                className="flex h-9 w-9 items-center justify-center rounded-lg font-display text-xs font-black text-white shadow"
                style={{ backgroundColor: franchise.club.primaryColor }}
              >
                {franchise.club.shortCode}
              </span>
              <div>
                <p className="text-xs font-extrabold text-white">{franchise.club.name}</p>
                <p className="text-[9px] uppercase tracking-wider text-slate-400">Your Franchise</p>
              </div>
            </div>

            <div className="text-center">
              <p className="text-[9px] font-bold uppercase tracking-widest text-amber-300">
                Bo{active.bestOf} · First to {Math.ceil(active.bestOf / 2)}
              </p>
              <p className="font-mono-num text-2xl font-black leading-none text-white">
                <span className="text-emerald-300">{active.userWins}</span>
                <span className="mx-1.5 text-slate-600">–</span>
                <span className="text-rose-300">{active.oppWins}</span>
              </p>
              {active.status !== 'in_progress' && (
                <span
                  className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                    active.status === 'won'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {active.status === 'won' ? 'Series Champions!' : 'Series Defeat'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="text-right">
                <p className="text-xs font-extrabold text-white">{active.opponentName}</p>
                <p className="text-[9px] uppercase tracking-wider text-slate-400">
                  {active.opponentCity}
                </p>
              </div>
              <span
                className="flex h-9 w-9 items-center justify-center rounded-lg font-display text-xs font-black text-white shadow"
                style={{ backgroundColor: active.opponentColor }}
              >
                {active.opponentShortCode}
              </span>
            </div>
          </div>

          {/* Sport Legs Horizontal Strip */}
          <div
            className={`grid min-h-0 flex-1 gap-2 ${
              active.legs.length >= 5 ? 'grid-cols-5' : 'grid-cols-3'
            }`}
          >
            {active.legs.map((leg) => {
              const cfg = getSportConfig(leg.sportId);
              const skipped = !leg.played && active.status !== 'in_progress';
              return (
                <div
                  key={leg.legNumber}
                  className={`flex flex-col justify-between rounded-xl border p-2 text-[11px] ${
                    leg.played
                      ? leg.winner === 'user'
                        ? 'border-emerald-500/45 bg-emerald-950/20'
                        : 'border-rose-500/40 bg-rose-950/20'
                      : skipped
                        ? 'border-slate-800/60 bg-slate-950/40 opacity-55'
                        : 'border-sky-500/35 bg-slate-950/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex min-w-0 items-center gap-1 font-bold text-white">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: cfg.accentColor }}
                      />
                      <span className="truncate">L{leg.legNumber} · {cfg.shortName}</span>
                    </span>
                    <span className="font-mono-num text-[9px] text-slate-400">
                      {leg.legNumber % 2 === 1 ? 'H' : 'A'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between font-mono-num text-[10px]">
                    <span className="text-sky-300">{leg.userRating}</span>
                    <span className="text-slate-500">vs</span>
                    <span className="text-amber-300">{leg.oppRating}</span>
                  </div>

                  <div className="border-t border-white/10 pt-1.5">
                    {leg.played ? (
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-xs font-black text-white">
                          {leg.userScore}–{leg.oppScore}
                        </span>
                        <span
                          className={`rounded px-1 py-0.5 text-[9px] font-extrabold uppercase ${
                            leg.winner === 'user'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {leg.winner === 'user' ? 'WIN' : 'LOSS'}
                        </span>
                      </div>
                    ) : skipped ? (
                      <span className="text-[10px] text-slate-500">Decided</span>
                    ) : (
                      <span className="text-[10px] font-semibold text-sky-300">Ready</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Series Controls / Payout */}
          {active.status === 'in_progress' ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onSimNextLeg}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play Next Sport Leg</span>
              </button>
              <button
                type="button"
                onClick={onSimFull}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
              >
                <FastForward className="h-3.5 w-3.5" />
                <span>Sim Full Series</span>
              </button>
            </div>
          ) : (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px] font-bold">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">
                  +{formatCurrency(active.rewardCash ?? 0, true)}
                </span>
                <span className="inline-flex items-center gap-0.5 text-amber-300">
                  <Coins className="h-3 w-3" />+{active.rewardTokens ?? 0}T
                </span>
                <span className="text-cyan-300">+{active.rewardPrestige ?? 0}P</span>
                <span
                  className={
                    (active.eloDelta ?? 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }
                >
                  {(active.eloDelta ?? 0) >= 0 ? `+${active.eloDelta}` : active.eloDelta} ELO
                </span>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Pick Next Rival</span>
              </button>
            </div>
          )}
        </section>
      ) : (
        /* RIVAL SELECTION PAGINATED 2-COL GRID */
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-hidden">
            {rivalsPager.pageItems.map((club) => {
              const sharedSports = franchise.unlockedSports.filter((sid) =>
                Boolean(club.sportRatings[sid])
              );
              return (
                <div
                  key={club.uid}
                  className="surface-card flex flex-col justify-between gap-1.5 rounded-xl p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-[11px] font-black text-white"
                        style={{ backgroundColor: club.primaryColor }}
                      >
                        {club.shortCode}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="truncate text-xs font-bold text-white">{club.clubName}</p>
                          {!club.isBot && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/20 px-1 py-0.5 text-[8px] font-bold text-emerald-300">
                              <Globe2 className="h-2.5 w-2.5" />
                              LIVE
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[10px] text-slate-400">
                          {club.city} · ELO {club.pvpElo} · {club.unlockedSports.length} Sports
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-amber-200">
                      Bo{bestOfPreview}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {(sharedSports.length > 0 ? sharedSports : franchise.unlockedSports)
                      .slice(0, 5)
                      .map((sid) => {
                        const cfg = getSportConfig(sid);
                        return (
                          <span
                            key={sid}
                            className="rounded border border-slate-800 bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold"
                            style={{ color: cfg.accentColor }}
                          >
                            {cfg.shortName}
                          </span>
                        );
                      })}
                  </div>

                  <button
                    type="button"
                    disabled={cooldownMs > 0}
                    onClick={() => onLaunch(club)}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 py-1.5 text-[11px] font-extrabold text-slate-950 transition hover:brightness-110 disabled:bg-slate-800 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500"
                  >
                    {cooldownMs > 0 ? (
                      <>
                        <Clock className="h-3 w-3" />
                        <span>Cooldown ({formatCountdown(cooldownMs)})</span>
                      </>
                    ) : (
                      <>
                        <Flame className="h-3 w-3" />
                        <Swords className="h-3 w-3" />
                        <span>Challenge Bo{bestOfPreview}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
          <PagerBar
            page={rivalsPager.page}
            totalPages={rivalsPager.totalPages}
            onChange={rivalsPager.setPage}
            label="Rivals"
          />
        </div>
      )}
    </div>
  );
};
