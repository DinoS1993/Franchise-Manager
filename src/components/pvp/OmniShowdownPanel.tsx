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
  const active = franchise.activeOmniShowdown;
  const cooldownMs = getOmniShowdownCooldownMs(franchise, now);
  const bestOfPreview: 3 | 5 = franchise.unlockedSports.length >= 4 ? 5 : 3;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Signature Multi-Sport Mode · Club vs. Club Series
            </p>
            <h3 className="font-display text-2xl font-extrabold uppercase text-white">
              Omni-Sport Showdown (Best of {active?.bestOf ?? bestOfPreview})
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Pit your entire multi-sport campus against a rival club across {bestOfPreview} consecutive sport legs — no draws, sudden-death tiebreakers every leg!
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 font-mono-num text-xs font-bold text-amber-200">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              {franchise.omniShowdownsWon ?? 0} Series Won
            </span>
            {cooldownMs > 0 && !active && (
              <span className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono-num text-xs font-bold text-slate-300">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                {formatCountdown(cooldownMs)}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* ACTIVE OR FINISHED SERIES TRACKER */}
      {active ? (
        <section className="surface-card space-y-4 rounded-2xl border border-amber-400/35 p-5">
          {/* Big Scoreboard */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-950/85 p-4">
            <div className="flex items-center gap-3">
              <span
                className="flex h-11 w-11 items-center justify-center rounded-xl font-display text-sm font-black text-white shadow-lg"
                style={{ backgroundColor: franchise.club.primaryColor }}
              >
                {franchise.club.shortCode}
              </span>
              <div>
                <p className="text-sm font-extrabold text-white">{franchise.club.name}</p>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Your Franchise</p>
              </div>
            </div>

            <div className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                Best of {active.bestOf} · First to {Math.ceil(active.bestOf / 2)}
              </p>
              <p className="font-mono-num text-3xl font-black text-white">
                <span className="text-emerald-300">{active.userWins}</span>
                <span className="mx-2 text-slate-600">–</span>
                <span className="text-rose-300">{active.oppWins}</span>
              </p>
              {active.status !== 'in_progress' && (
                <span
                  className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                    active.status === 'won'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {active.status === 'won' ? 'Series Champions!' : 'Series Defeat'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-sm font-extrabold text-white">{active.opponentName}</p>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {active.opponentCity}
                </p>
              </div>
              <span
                className="flex h-11 w-11 items-center justify-center rounded-xl font-display text-sm font-black text-white shadow-lg"
                style={{ backgroundColor: active.opponentColor }}
              >
                {active.opponentShortCode}
              </span>
            </div>
          </div>

          {/* Sport Legs Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {active.legs.map((leg) => {
              const cfg = getSportConfig(leg.sportId);
              const skipped = !leg.played && active.status !== 'in_progress';
              return (
                <div
                  key={leg.legNumber}
                  className={`rounded-xl border p-3.5 text-xs ${
                    leg.played
                      ? leg.winner === 'user'
                        ? 'border-emerald-500/45 bg-emerald-950/20'
                        : 'border-rose-500/40 bg-rose-950/20'
                      : skipped
                        ? 'border-slate-800/60 bg-slate-950/40 opacity-55'
                        : 'border-sky-500/35 bg-slate-950/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-white">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: cfg.accentColor }}
                      />
                      Leg {leg.legNumber} · {cfg.shortName}
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-400">
                      {leg.legNumber % 2 === 1 ? 'HOME' : 'AWAY'}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between font-mono-num text-[11px]">
                    <span className="text-sky-300">OVR {leg.userRating}</span>
                    <span className="text-slate-500">vs</span>
                    <span className="text-amber-300">OVR {leg.oppRating}</span>
                  </div>

                  <div className="mt-2.5 border-t border-white/10 pt-2">
                    {leg.played ? (
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-sm font-black text-white">
                          {leg.userScore} – {leg.oppScore}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            leg.winner === 'user'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {leg.winner === 'user' ? 'WIN' : 'LOSS'}
                        </span>
                      </div>
                    ) : skipped ? (
                      <span className="text-[11px] text-slate-500">Not needed (Series decided)</span>
                    ) : (
                      <span className="text-[11px] font-semibold text-sky-300">Ready for Kickoff</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Series Controls / Payout */}
          {active.status === 'in_progress' ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onSimNextLeg}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Play Next Sport Leg</span>
              </button>
              <button
                type="button"
                onClick={onSimFull}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-4 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
              >
                <FastForward className="h-4 w-4" />
                <span>Sim Full Series</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5">
              <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs font-bold">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span className="text-emerald-300">
                  +{formatCurrency(active.rewardCash ?? 0, true)}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Coins className="h-3.5 w-3.5" />+{active.rewardTokens ?? 0} Tokens
                </span>
                <span className="text-cyan-300">+{active.rewardPrestige ?? 0} Prestige</span>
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Finish &amp; Pick Next Rival</span>
              </button>
            </div>
          )}
        </section>
      ) : (
        /* RIVAL SELECTION GRID */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {onlineClubs.slice(0, 8).map((club) => {
            const sharedSports = franchise.unlockedSports.filter((sid) =>
              Boolean(club.sportRatings[sid])
            );
            return (
              <div
                key={club.uid}
                className="surface-card flex flex-col justify-between gap-3 rounded-2xl p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xs font-black text-white"
                      style={{ backgroundColor: club.primaryColor }}
                    >
                      {club.shortCode}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-white">{club.clubName}</p>
                        {!club.isBot && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold text-emerald-300">
                            <Globe2 className="h-2.5 w-2.5" />
                            LIVE
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {club.city} · ELO {club.pvpElo} · {club.unlockedSports.length} Sports
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 font-mono-num text-[10px] font-bold text-amber-200">
                    Bo{bestOfPreview}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {(sharedSports.length > 0 ? sharedSports : franchise.unlockedSports).map(
                    (sid) => {
                      const cfg = getSportConfig(sid);
                      return (
                        <span
                          key={sid}
                          className="rounded-md border border-slate-800 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold"
                          style={{ color: cfg.accentColor }}
                        >
                          {cfg.shortName}
                        </span>
                      );
                    }
                  )}
                </div>

                <button
                  type="button"
                  disabled={cooldownMs > 0}
                  onClick={() => onLaunch(club)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 py-2 text-xs font-extrabold text-slate-950 transition hover:brightness-110 disabled:bg-slate-800 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500"
                >
                  {cooldownMs > 0 ? (
                    <>
                      <Clock className="h-3.5 w-3.5" />
                      <span>Cooldown ({formatCountdown(cooldownMs)})</span>
                    </>
                  ) : (
                    <>
                      <Flame className="h-3.5 w-3.5" />
                      <Swords className="h-3.5 w-3.5" />
                      <span>Challenge to Best-of-{bestOfPreview} Showdown</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
