import React from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  Sparkles,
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
    playMatch,
    playMatchday,
    unlockSport,
    advanceSeason,
    openMatchReplay,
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
      {/* Sport Switcher */}
      <SportPills
        unlockedSports={franchise.unlockedSports}
        activeSportId={franchise.activeSportId}
        onSelect={setActiveSport}
      />

      {/* Active Division Hero Summary */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: activeConfig.accentColor }}
              />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Season {activeDivision.season} · Tier {activeDivision.divisionTier}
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

        {/* Next Match Call-To-Action */}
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
                <span>Play {activeConfig.shortName} R{activeDivision.currentRound}</span>
              </button>
              <button
                id="play-full-matchday-btn"
                type="button"
                onClick={playMatchday}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3 text-xs font-bold text-slate-100 hover:bg-slate-800"
              >
                <Zap className="h-4 w-4 text-amber-400" />
                <span>Full Club Matchday ({franchise.unlockedSports.length})</span>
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
            <span className="shrink-0 font-semibold text-sky-400">Box Score →</span>
          </button>
        )}
      </section>

      {/* Active Club Sponsorship Deal */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              <Briefcase className="h-3.5 w-3.5" />
              <span>Club-Wide Principal Sponsor</span>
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
                Next tier (<strong className="text-slate-200">{nextSponsorTier.name}</strong>) at{' '}
                <strong className="font-mono-num text-amber-300">
                  {nextSponsorTier.minPrestige}
                </strong>{' '}
                Prestige
              </span>
            ) : (
              <span className="text-emerald-400">Maximum Global Sponsor Tier active</span>
            )}
          </div>

          <button
            id="claim-sponsor-btn"
            type="button"
            disabled={!sponsorReady}
            onClick={claimSponsor}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              sponsorReady
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'border border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            {sponsorReady ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Claim {formatCurrency(franchise.sponsor.payoutPerClaim, true)}</span>
              </>
            ) : (
              <>
                <Clock className="h-3.5 w-3.5" />
                <span className="font-mono-num">
                  {formatCountdown(sponsorCountdown)} · {franchise.sponsor.matchesSinceClaim}/
                  {franchise.sponsor.matchesRequired} matches
                </span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Next Scheduled Matches Across Unlocked Sports */}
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
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-950/60 px-3 py-2.5"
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
                      {next.isHome ? 'vs' : '@'} <span className="text-slate-200">{next.opponentName}</span>{' '}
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
                    Play
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Expand Franchise — Unlockable Multi-Sport Divisions */}
      {lockedSports.length > 0 && (
        <section className="surface-card rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Expand Your Franchise
              </h3>
              <p className="text-xs text-slate-400">
                Found new club divisions to multiply Prestige, Sponsor value & campus synergy
              </p>
            </div>
            <span className="rounded-lg bg-slate-800 px-2 py-1 font-mono-num text-[11px] font-bold text-slate-300">
              {franchise.unlockedSports.length}/{SPORT_ORDER.length}
            </span>
          </div>

          <div className="space-y-2.5">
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
                      <p className="mt-0.5 text-xs text-slate-400">{cfg.tagline}</p>
                    </div>

                    <button
                      type="button"
                      disabled={!check.canUnlock}
                      onClick={() => unlockSport(sportId)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                        check.canUnlock
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'border border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      {check.canUnlock ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" />
                          <span>Found Division</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>Locked</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-num ${
                        franchise.prestige >= req.prestige
                          ? 'bg-emerald-950/60 text-emerald-300'
                          : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      <Award className="h-3 w-3" />
                      {req.prestige} Prestige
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
  );
};
