import React from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Gift,
  Lock,
  Play,
  Sparkles,
  Tv,
  Unlock,
  Zap,
} from 'lucide-react';
import { getSportConfig, SPORT_ORDER } from '../data/sports';
import { useGame } from '../context/GameContext';
import { getLineupAverageRating } from '../engine/athlete';
import {
  canClaimSponsor,
  checkSportUnlock,
  SPONSOR_TIERS,
} from '../engine/economy';
import { FACILITY_SPECS } from '../engine/facilities';
import { computeStandings } from '../engine/league';
import type { NavTab } from '../components/layout/BottomNav';
import { SportPills } from '../components/shared/SportPills';
import { formatCountdown, formatCurrency } from '../utils/format';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    franchise,
    now,
    setActiveSport,
    claimSponsor,
    claimDailyLogin,
    claimQuest,
    playMatch,
    playMatchday,
    unlockSport,
    advanceSeason,
    openMatchReplay,
    triggerRewardedAd,
  } = useGame();

  if (!franchise) return null;

  const activeDivision = franchise.sports[franchise.activeSportId]!;
  const activeConfig = getSportConfig(franchise.activeSportId);
  const activeStandings = computeStandings(activeDivision);
  const userRank = activeStandings.findIndex((s) => s.isUser) + 1;
  const activeOvr = getLineupAverageRating(activeDivision.roster, activeDivision.starterIds);

  const sponsorReady = canClaimSponsor(franchise.sponsor, now);
  const sponsorCountdown = Math.max(0, franchise.sponsor.nextClaimAt - now);
  const nextSponsorTier = SPONSOR_TIERS[franchise.sponsor.tierIndex + 1];

  const lockedSports = SPORT_ORDER.filter((id) => !franchise.unlockedSports.includes(id));

  const nextFixtureFor = (sportId: typeof franchise.activeSportId) => {
    const div = franchise.sports[sportId];
    if (!div || div.pendingSeasonSummary) return null;
    const userTeam = div.teams.find((t) => t.isUser);
    if (!userTeam) return null;
    const fix = div.fixtures.find(
      (f) =>
        f.round === div.currentRound &&
        !f.played &&
        (f.homeTeamId === userTeam.id || f.awayTeamId === userTeam.id)
    );
    if (!fix) return null;
    const oppId = fix.homeTeamId === userTeam.id ? fix.awayTeamId : fix.homeTeamId;
    const opp = div.teams.find((t) => t.id === oppId);
    return {
      round: div.currentRound,
      season: div.season,
      isHome: fix.homeTeamId === userTeam.id,
      opponentName: opp?.name ?? 'Opponent',
      opponentRating: opp?.rating ?? 60,
    };
  };

  return (
    <div className="space-y-4">
      <SportPills
        unlockedSports={franchise.unlockedSports}
        activeSportId={franchise.activeSportId}
        onSelect={setActiveSport}
      />

      {/* Landscape 2-Column Club HQ Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
        {/* LEFT COLUMN: Active 3D Matchday Card + Daily Retention Quests + Schedule */}
        <div className="space-y-4">
          {/* Active Division Hero */}
          <section className="surface-card rounded-2xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeConfig.accentColor }}
                  />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Season {activeDivision.season} · Tier {activeDivision.divisionTier} · 3D Live Broadcast
                  </span>
                </div>
                <h2 className="mt-1 font-display text-2xl font-extrabold uppercase text-white">
                  {activeConfig.name}
                </h2>
                <p className="text-xs text-slate-400">{activeConfig.tagline}</p>
              </div>

              <div className="flex items-center gap-2 text-center">
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-1.5">
                  <p className="font-mono-num text-lg font-bold text-white">#{userRank || '-'}</p>
                  <p className="text-[10px] uppercase text-slate-400">Rank</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-1.5">
                  <p className="font-mono-num text-lg font-bold text-sky-400">{activeOvr}</p>
                  <p className="text-[10px] uppercase text-slate-400">XI OVR</p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              {activeDivision.pendingSeasonSummary ? (
                <button
                  type="button"
                  onClick={() => advanceSeason(franchise.activeSportId)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    Claim Season {activeDivision.season} Rewards & Start S{activeDivision.season + 1}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    id="play-active-match-btn"
                    type="button"
                    onClick={() => playMatch(franchise.activeSportId)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-slate-950 transition hover:brightness-110"
                    style={{
                      backgroundColor:
                        franchise.club.primaryColor === '#1E293B'
                          ? '#38BDF8'
                          : franchise.club.primaryColor,
                    }}
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>3D Live Match · {activeConfig.shortName} R{activeDivision.currentRound}</span>
                  </button>
                  <button
                    id="play-full-matchday-btn"
                    type="button"
                    onClick={playMatchday}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3 text-xs font-bold text-slate-100 hover:bg-slate-800"
                  >
                    <Zap className="h-4 w-4 text-amber-400" />
                    <span>Quick Matchday ({franchise.unlockedSports.length})</span>
                  </button>
                </>
              )}
            </div>

            {activeDivision.lastMatchResult && (
              <button
                type="button"
                onClick={() => openMatchReplay(activeDivision.lastMatchResult!)}
                className="mt-3 flex w-full items-center justify-between rounded-xl border border-slate-800/90 bg-slate-950/60 px-3 py-2 text-xs text-slate-300 hover:border-slate-700 hover:text-white"
              >
                <span className="truncate">
                  Last: {activeDivision.lastMatchResult.homeTeamName}{' '}
                  <strong className="font-mono-num text-white">
                    {activeDivision.lastMatchResult.homeScore}–{activeDivision.lastMatchResult.awayScore}
                  </strong>{' '}
                  {activeDivision.lastMatchResult.awayTeamName}
                </span>
                <span className="shrink-0 font-semibold text-sky-400">3D Replay →</span>
              </button>
            )}
          </section>

          {/* Daily Streak & Daily Objectives (Retention Loop) */}
          <section className="surface-card rounded-2xl p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Daily Objectives · Day {franchise.daily.streak} Streak
                </h3>
              </div>

              <button
                type="button"
                disabled={franchise.daily.loginClaimed}
                onClick={claimDailyLogin}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  franchise.daily.loginClaimed
                    ? 'border border-slate-800 bg-slate-900 text-slate-500'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                <Gift className="h-3.5 w-3.5" />
                <span>{franchise.daily.loginClaimed ? 'Daily Claimed' : 'Claim Daily Gift'}</span>
              </button>
            </div>

            <div className="space-y-2">
              {franchise.daily.quests.map((q) => {
                const done = q.progress >= q.target;
                return (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-200">{q.title}</p>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                        <span className="font-mono-num text-sky-300">
                          {q.progress}/{q.target}
                        </span>
                        <span>·</span>
                        <span className="font-mono-num text-emerald-300">
                          +{formatCurrency(q.rewardCash, true)}
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-mono-num text-amber-300">
                          <Coins className="h-3 w-3" />+{q.rewardTokens}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!done || q.claimed}
                      onClick={() => claimQuest(q.id)}
                      className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                        q.claimed
                          ? 'bg-slate-900 text-slate-500'
                          : done
                            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            : 'border border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      {q.claimed ? 'Done' : done ? 'Claim' : 'In Progress'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Upcoming Club Schedule */}
          <section className="surface-card rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Upcoming Club Schedule
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('league')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300"
              >
                <span>Tables</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              {franchise.unlockedSports.map((sportId) => {
                const cfg = getSportConfig(sportId);
                const div = franchise.sports[sportId]!;
                const next = nextFixtureFor(sportId);
                return (
                  <div
                    key={sportId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-950/60 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: cfg.accentColor }}
                        />
                        <span className="text-xs font-bold text-white">{cfg.shortName}</span>
                        <span className="font-mono-num text-[10px] text-slate-400">
                          S{div.season} R{div.currentRound}/14
                        </span>
                      </div>
                      {next ? (
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                          {next.isHome ? 'vs' : '@'}{' '}
                          <span className="text-slate-200">{next.opponentName}</span>{' '}
                          <span className="font-mono-num text-[11px] text-slate-500">
                            ({next.opponentRating} OVR)
                          </span>
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs font-medium text-emerald-400">
                          Season complete — ready for rollover
                        </p>
                      )}
                    </div>

                    {div.pendingSeasonSummary ? (
                      <button
                        type="button"
                        onClick={() => advanceSeason(sportId)}
                        className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        Next Season
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => playMatch(sportId)}
                        className="shrink-0 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700"
                      >
                        3D Play
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Sponsor Deal + Multi-Sport Expansion */}
        <div className="space-y-4">
          <section className="surface-card rounded-2xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Club Principal Sponsor</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold uppercase text-white">
                  {franchise.sponsor.name}
                </h3>
                <p className="text-xs text-slate-400">
                  {SPONSOR_TIERS[franchise.sponsor.tierIndex]?.tagline}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono-num text-base font-bold text-emerald-300">
                  +{formatCurrency(franchise.sponsor.payoutPerClaim, true)}
                </p>
                <p className="text-[10px] text-slate-400">Per payout</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
              <div className="text-xs text-slate-400">
                {nextSponsorTier ? (
                  <span>
                    Next: <strong className="text-slate-200">{nextSponsorTier.name}</strong> at{' '}
                    <strong className="font-mono-num text-amber-300">
                      {nextSponsorTier.minPrestige}
                    </strong>{' '}
                    Prestige
                  </span>
                ) : (
                  <span className="text-emerald-400">Maximum Global Sponsor Tier</span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    triggerRewardedAd(
                      'sponsor_double',
                      '2× Sponsor Broadcast Bonus',
                      `+${formatCurrency(franchise.sponsor.payoutPerClaim, true)}`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>2× Ad</span>
                </button>

                <button
                  id="claim-sponsor-btn"
                  type="button"
                  disabled={!sponsorReady}
                  onClick={claimSponsor}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    sponsorReady
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'border border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {sponsorReady ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Claim</span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-3.5 w-3.5" />
                      <span className="font-mono-num">{formatCountdown(sponsorCountdown)}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {lockedSports.length > 0 && (
            <section className="surface-card rounded-2xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Expand Your Franchise
                  </h3>
                  <p className="text-xs text-slate-400">
                    Found new club divisions across 8 sports
                  </p>
                </div>
                <span className="rounded-lg bg-slate-800 px-2 py-1 font-mono-num text-[11px] font-bold text-slate-300">
                  {franchise.unlockedSports.length}/{SPORT_ORDER.length}
                </span>
              </div>

              <div className="space-y-2">
                {lockedSports.map((sportId) => {
                  const cfg = getSportConfig(sportId);
                  const check = checkSportUnlock(franchise, sportId, now);
                  const req = cfg.unlockRequirements;
                  return (
                    <div
                      key={sportId}
                      className="rounded-xl border border-slate-800 bg-slate-950/65 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: cfg.accentColor }}
                            />
                            <h4 className="text-sm font-bold text-white">{cfg.name}</h4>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-400">{cfg.tagline}</p>
                        </div>

                        <button
                          type="button"
                          disabled={!check.canUnlock}
                          onClick={() => unlockSport(sportId)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                            check.canUnlock
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'border border-slate-800 bg-slate-900 text-slate-500'
                          }`}
                        >
                          {check.canUnlock ? (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              <span>Found</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>Locked</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-num ${
                            franchise.prestige >= req.prestige
                              ? 'bg-emerald-950/60 text-emerald-300'
                              : 'bg-slate-900 text-slate-400'
                          }`}
                        >
                          <Award className="h-3 w-3" />
                          {req.prestige}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono-num ${
                            franchise.treasury >= req.cost
                              ? 'bg-emerald-950/60 text-emerald-300'
                              : 'bg-slate-900 text-slate-400'
                          }`}
                        >
                          {formatCurrency(req.cost, true)}
                        </span>
                        {req.facilityId && req.facilityLevel && (
                          <span
                            className={`rounded-md px-2 py-0.5 ${
                              (franchise.facilities[req.facilityId]?.level ?? 0) >= req.facilityLevel
                                ? 'bg-emerald-950/60 text-emerald-300'
                                : 'bg-slate-900 text-amber-300/90'
                            }`}
                          >
                            {FACILITY_SPECS[req.facilityId].shortName} Lv.{req.facilityLevel}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
