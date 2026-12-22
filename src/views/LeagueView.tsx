import React, { useState } from 'react';
import {
  Award,
  Calendar,
  Clock,
  Coins,
  Crown,
  Eye,
  Flame,
  Globe2,
  History,
  Home,
  Plane,
  Play,
  Scale,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import { getLineupAverageRating } from '../engine/athlete';
import { ensureDivisionCup, getUserActiveCupMatch } from '../engine/cup';
import { buildOppositionScoutReport } from '../engine/fmSystems';
import { EXPRESS_MATCH_TOKEN_COST, getNextLeagueFixtureWaitMs } from '../engine/franchise';
import {
  computeStandings,
  getDivisionTierMeta,
  getHeadToHead,
  getTeamPlayStyle,
  getUpcomingRunIn,
  resolveDivisionRival,
} from '../engine/league';
import { predictMatchProbability } from '../engine/matchSimulator';
import type { CupMatch, LeagueTeam, TacticStyle } from '../types/game';
import { MatchOddsBar } from '../components/shared/MatchOddsBar';
import { SportPills } from '../components/shared/SportPills';
import { formatCountdown, formatCurrency } from '../utils/format';

type LeagueSubTab = 'standings' | 'cup' | 'leaders';

const TACTIC_BADGE_STYLE: Record<
  TacticStyle,
  { bg: string; text: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  attacking: { bg: 'bg-rose-500/15 ring-rose-500/35', text: 'text-rose-300', Icon: Swords },
  balanced: { bg: 'bg-sky-500/15 ring-sky-500/35', text: 'text-sky-300', Icon: Scale },
  defensive: { bg: 'bg-emerald-500/15 ring-emerald-500/35', text: 'text-emerald-300', Icon: Shield },
};

export const LeagueView: React.FC = () => {
  const {
    franchise,
    now,
    setActiveSport,
    setTactic,
    playMatch,
    playCupMatch,
    advanceSeason,
    openMatchReplay,
  } = useGame();

  const [subTab, setSubTab] = useState<LeagueSubTab>('standings');
  const [scoutedTeamId, setScoutedTeamId] = useState<string | null>(null);

  if (!franchise) return null;

  const sportId = franchise.activeSportId;
  const config = getSportConfig(sportId);
  const division = franchise.sports[sportId]!;
  const tierMeta = getDivisionTierMeta(division.divisionTier);
  const nextTierMeta = getDivisionTierMeta(division.divisionTier + 1);
  const prevTierMeta = getDivisionTierMeta(Math.max(1, division.divisionTier - 1));
  const derbyRival = resolveDivisionRival(division);
  const standings = computeStandings(division);
  const teamMap = new Map(division.teams.map((t) => [t.id, t]));
  const userTeam = division.teams.find((t) => t.isUser)!;
  const userOvr = getLineupAverageRating(division.roster, division.starterIds);
  const userTactic = division.detailedTactics?.mentality ?? division.tactic;
  const nextWaitMs = getNextLeagueFixtureWaitMs(franchise, sportId, now);

  const oppReport = buildOppositionScoutReport(franchise, sportId);
  const upcomingRunIn = getUpcomingRunIn(division, 5);
  const cup = ensureDivisionCup(division);
  const activeCupTie = getUserActiveCupMatch(division);
  const activeCupPrediction = activeCupTie
    ? predictMatchProbability({
        state: franchise,
        sportId,
        homeTeam: activeCupTie.homeTeam,
        awayTeam: activeCupTie.awayTeam,
        allowDrawsOverride: false,
      })
    : null;

  const currentRoundFixtures = division.fixtures.filter((f) => f.round === division.currentRound);
  const previousRoundFixtures =
    division.currentRound > 1
      ? division.fixtures.filter((f) => f.round === division.currentRound - 1 && f.played)
      : [];

  const teamCount = division.teams.length;
  const totalRounds = Math.max(1, (teamCount - 1) * 2);

  // Rival Scout Modal computation
  const scoutedTeam: LeagueTeam | null = scoutedTeamId
    ? (teamMap.get(scoutedTeamId) ?? null)
    : null;
  const scoutedStyle = scoutedTeam ? getTeamPlayStyle(scoutedTeam, sportId) : null;
  const scoutedH2H = scoutedTeam ? getHeadToHead(division, scoutedTeam.id) : null;
  const scoutedPrediction =
    scoutedTeam && !scoutedTeam.isUser
      ? predictMatchProbability({
          state: franchise,
          sportId,
          homeTeam: userTeam,
          awayTeam: scoutedTeam,
        })
      : null;

  // Season Leaders from accumulated athlete seasonStats
  const playersWithStats = division.roster
    .filter((a) => (a.seasonStats?.matches ?? 0) > 0)
    .map((a) => {
      const st = a.seasonStats!;
      return {
        athlete: a,
        matches: st.matches,
        goalsOrPoints: st.goalsOrPoints,
        stops: st.stops,
        avgRating: Math.round((st.ratingSum / Math.max(1, st.matches)) * 10) / 10,
        motm: st.motm,
      };
    });

  const topScorers = [...playersWithStats]
    .sort((a, b) => b.goalsOrPoints - a.goalsOrPoints || b.avgRating - a.avgRating)
    .slice(0, 5);
  const topRated = [...playersWithStats]
    .sort((a, b) => b.avgRating - a.avgRating || b.motm - a.motm)
    .slice(0, 5);
  const topDefenders = [...playersWithStats]
    .sort((a, b) => b.stops - a.stops || b.avgRating - a.avgRating)
    .slice(0, 5);

  const statUnitLabel =
    config.matchFormat === 'sets'
      ? 'Pts'
      : config.matchFormat === 'club_tie'
        ? 'Rubbers'
        : config.id === 'basketball'
          ? 'Pts'
          : 'Goals';

  const renderCupSlot = (m: CupMatch) => {
    const h = m.homeTeamId ? teamMap.get(m.homeTeamId) : null;
    const a = m.awayTeamId ? teamMap.get(m.awayTeamId) : null;
    const involvesUser = Boolean(h?.isUser || a?.isUser);
    const isNextUserTie = activeCupTie?.match.id === m.id;

    return (
      <div
        key={m.id}
        className={`rounded-xl border p-2.5 text-xs ${
          isNextUserTie
            ? 'border-amber-400/70 bg-amber-950/25 shadow-[0_0_20px_rgba(251,191,36,0.12)]'
            : involvesUser
              ? 'border-sky-500/40 bg-sky-950/25'
              : 'border-slate-800 bg-slate-950/70'
        }`}
      >
        <div className="space-y-1">
          {[
            { team: h, score: m.homeScore, isWinner: m.played && m.winnerTeamId === m.homeTeamId },
            { team: a, score: m.awayScore, isWinner: m.played && m.winnerTeamId === m.awayTeamId },
          ].map((side, i) => (
            <div
              key={i}
              className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 ${
                side.isWinner
                  ? 'bg-emerald-500/15 font-bold text-white'
                  : side.team?.isUser
                    ? 'bg-sky-500/10 font-semibold text-sky-200'
                    : 'text-slate-300'
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                {side.team ? (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: side.team.primaryColor }}
                  />
                ) : (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-slate-700" />
                )}
                <span className="truncate">{side.team?.name ?? 'TBD'}</span>
                {side.team && (
                  <span className="shrink-0 font-mono-num text-[10px] text-slate-500">
                    {side.team.isUser ? userOvr : side.team.rating}
                  </span>
                )}
              </div>
              <span className="font-mono-num font-bold">
                {m.played ? side.score : '—'}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <SportPills
        unlockedSports={franchise.unlockedSports}
        activeSportId={sportId}
        onSelect={setActiveSport}
      />

      {/* League Banner + Sub-Tabs */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              Season {division.season} · {tierMeta.name} (Tier {tierMeta.tier}) · {teamCount} Clubs · {totalRounds} Rounds
            </p>
            <h2 className="font-display text-2xl font-extrabold uppercase text-white">
              {config.name} Competitions
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/80 p-1 text-xs">
              {([
                { id: 'standings', label: 'League', icon: Trophy },
                {
                  id: 'cup',
                  label: activeCupTie ? `Cup (${activeCupTie.match.stage === 'quarterfinal' ? 'QF' : activeCupTie.match.stage === 'semifinal' ? 'SF' : 'Final'})` : 'Cup',
                  icon: Crown,
                },
                { id: 'leaders', label: 'Leaders', icon: Star },
              ] as const).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-bold transition ${
                      subTab === t.id
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {!division.pendingSeasonSummary &&
              (nextWaitMs > 0 ? (
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950/85 px-2.5 py-2 font-mono-num text-[11px] font-bold text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-sky-400" />
                    <span>{formatCountdown(nextWaitMs)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => playMatch(sportId, true)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                    title={`Play Round ${division.currentRound} early using ${EXPRESS_MATCH_TOKEN_COST} Club Tokens`}
                  >
                    <Coins className="h-3.5 w-3.5" />
                    <span>Express ({EXPRESS_MATCH_TOKEN_COST}T)</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => playMatch(sportId)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play R{division.currentRound}/{totalRounds}</span>
                </button>
              ))}
          </div>
        </div>

        {/* Season Complete Rollover Banner */}
        {division.pendingSeasonSummary && (
          <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4">
            <div className="flex items-center gap-2 text-emerald-300">
              <Crown className="h-5 w-5 text-amber-400" />
              <h3 className="font-display text-xl font-bold uppercase">
                Season {division.pendingSeasonSummary.season} Complete!
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-200">
              Champion: <strong>{division.pendingSeasonSummary.championName}</strong> · Your Finish:{' '}
              <strong className="font-mono-num">#{division.pendingSeasonSummary.userRank}</strong> (
              {division.pendingSeasonSummary.userPoints} pts)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg bg-slate-900/90 px-2.5 py-1 font-mono-num font-bold text-emerald-300">
                +{formatCurrency(division.pendingSeasonSummary.prizeMoney, true)} Prize
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900/90 px-2.5 py-1 font-mono-num font-bold text-amber-300">
                <Award className="h-3.5 w-3.5" />+{division.pendingSeasonSummary.prestigeBonus}{' '}
                Prestige
              </span>
              {division.pendingSeasonSummary.userRank <= 2 && (
                <span className="rounded-lg bg-sky-500/20 px-2.5 py-1 font-bold text-sky-300">
                  Promoted to {nextTierMeta.name} (Tier {nextTierMeta.tier})!
                </span>
              )}
              {division.divisionTier > 1 && division.pendingSeasonSummary.userRank >= teamCount - 1 && (
                <span className="rounded-lg bg-rose-500/20 px-2.5 py-1 font-bold text-rose-300">
                  Relegated to {prevTierMeta.name} (Tier {prevTierMeta.tier})
                </span>
              )}
            </div>

            {/* End-of-Season Awards Gala */}
            {division.pendingSeasonSummary.awards && (
              <div className="mt-3 rounded-xl border border-amber-500/30 bg-slate-950/75 p-3">
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
                  End-of-Season Awards Gala
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      title: 'Club MVP',
                      name: division.pendingSeasonSummary.awards.mvp.name,
                      stat: division.pendingSeasonSummary.awards.mvp.statLine,
                      accent: 'border-amber-400/50 text-amber-300',
                    },
                    {
                      title: 'Golden Boot',
                      name: division.pendingSeasonSummary.awards.topScorer.name,
                      stat: division.pendingSeasonSummary.awards.topScorer.statLine,
                      accent: 'border-emerald-400/40 text-emerald-300',
                    },
                    {
                      title: 'Young Star',
                      name: division.pendingSeasonSummary.awards.youngStar.name,
                      stat: division.pendingSeasonSummary.awards.youngStar.statLine,
                      accent: 'border-sky-400/40 text-sky-300',
                    },
                    {
                      title: 'Defensive Wall',
                      name: division.pendingSeasonSummary.awards.defensiveWall.name,
                      stat: division.pendingSeasonSummary.awards.defensiveWall.statLine,
                      accent: 'border-cyan-400/40 text-cyan-300',
                    },
                  ].map((award) => (
                    <div
                      key={award.title}
                      className={`rounded-lg border bg-slate-900/80 px-2.5 py-2 ${award.accent.split(' ')[0]}`}
                    >
                      <p className={`text-[9px] font-extrabold uppercase tracking-wider ${award.accent.split(' ')[1]}`}>
                        {award.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-bold text-white">{award.name}</p>
                      <p className="font-mono-num text-[10px] text-slate-400">{award.stat}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => advanceSeason(sportId)}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Sparkles className="h-4 w-4" />
              <span>{`Collect Rewards, Develop Squad & Start Season ${division.season + 1}`}</span>
            </button>
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* TAB 1: LEAGUE STANDINGS, NEXT MATCH ODDS & RUN-IN                   */}
      {/* =================================================================== */}
      {subTab === 'standings' && (
        <>
          {/* Next Matchday Preview & Live Win Probability Card */}
          {oppReport && !division.pendingSeasonSummary && (
            <section className="surface-card rounded-2xl border border-sky-500/30 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase text-sky-300">
                      {oppReport.userIsHome ? (
                        <>
                          <Home className="h-3 w-3" />
                          <span>Home Fixture</span>
                        </>
                      ) : (
                        <>
                          <Plane className="h-3 w-3" />
                          <span>Away Fixture</span>
                        </>
                      )}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {`Round ${division.currentRound} of ${totalRounds} · Pre-Match Analytics`}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-xl font-extrabold uppercase text-white">
                    {oppReport.userIsHome ? franchise.club.name : oppReport.opponentName}{' '}
                    <span className="text-slate-500">vs</span>{' '}
                    {oppReport.userIsHome ? oppReport.opponentName : franchise.club.name}
                  </h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-400">
                    <span className="text-sky-300">
                      {`Your Squad: ${userOvr} OVR (${userTactic.toUpperCase()})`}
                    </span>
                    <span>·</span>
                    <span className="text-amber-300">
                      {`Rival: ${oppReport.opponentRating} OVR (${oppReport.opponentStyleLabel} · ${oppReport.opponentTactic.toUpperCase()})`}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTactic(sportId, oppReport.recommendedCounter)}
                    disabled={userTactic === oppReport.recommendedCounter}
                    className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold uppercase transition ${
                      userTactic === oppReport.recommendedCounter
                        ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    {userTactic === oppReport.recommendedCounter
                      ? `Counter Active (${oppReport.recommendedCounter})`
                      : `Apply Counter (${oppReport.recommendedCounter})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScoutedTeamId(oppReport.opponentTeam.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:border-sky-400"
                  >
                    <Eye className="h-3.5 w-3.5 text-sky-400" />
                    <span>Scout</span>
                  </button>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-slate-800/90 bg-slate-950/75 p-3">
                <MatchOddsBar
                  prediction={oppReport.prediction}
                  showStrengthBars
                  userLabel={`${franchise.club.shortCode} Win`}
                  oppLabel={`${oppReport.opponentTeam.shortCode} Win`}
                />
                <p className="mt-2 text-[11px] text-slate-400">{oppReport.keyInsight}</p>
              </div>
            </section>
          )}

          {/* Dynamic League Table with Avg OVR, Play Style & Last-5 Form */}
          <section className="surface-card overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    {`${teamCount}-Club Standings`}
                  </h3>
                  {(() => {
                    const liveRivals = division.teams.filter((t) => !t.isUser && t.isOnlineGhost).length;
                    const aiRivals = Math.max(0, teamCount - 1 - liveRivals);
                    return (
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300 ring-1 ring-white/10">
                        {liveRivals > 0 ? (
                          <>
                            <span className="text-emerald-300">{`${liveRivals} Live`}</span> ·{' '}
                            <span>{`${aiRivals} AI`}</span>
                          </>
                        ) : (
                          <span>{`${aiRivals} AI Rivals · Auto-fills Live Players`}</span>
                        )}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-[10px] text-slate-400">
                  Tap any rival club for Scout Dossier, H2H record &amp; live Win %
                </p>
              </div>
              <div className="flex items-center gap-3 text-[10px] font-semibold">
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Top 2 Promote
                </span>
                {division.divisionTier > 1 && (
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <span className="h-2 w-2 rounded-full bg-rose-400" />
                    Bottom 2 Relegate
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/90 bg-slate-950/60 font-mono-num text-[10px] uppercase text-slate-400">
                    <th className="py-2.5 pl-4 pr-2">#</th>
                    <th className="py-2.5 font-sans">Club</th>
                    <th className="px-2 py-2.5 text-center">OVR</th>
                    <th className="px-2 py-2.5 font-sans">Style</th>
                    <th className="hidden px-2 py-2.5 text-center font-sans md:table-cell">Form</th>
                    <th className="px-1.5 py-2.5 text-center">P</th>
                    <th className="px-1.5 py-2.5 text-center">W</th>
                    <th className="px-1.5 py-2.5 text-center">D</th>
                    <th className="px-1.5 py-2.5 text-center">L</th>
                    <th className="px-1.5 py-2.5 text-center">Diff</th>
                    <th className="py-2.5 pl-2 pr-4 text-right text-white">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {standings.map((row, idx) => {
                    const rank = idx + 1;
                    const isPromo = rank <= 2;
                    const isRelegation = division.divisionTier > 1 && rank >= teamCount - 1;
                    const ovrGap = row.rating - userOvr;
                    const ovrColor = row.isUser
                      ? 'bg-sky-500/20 text-sky-300 ring-sky-400/40'
                      : ovrGap >= 3
                        ? 'bg-rose-500/15 text-rose-300 ring-rose-500/35'
                        : ovrGap <= -3
                          ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/35'
                          : 'bg-amber-500/15 text-amber-300 ring-amber-500/35';
                    const tacticMeta = TACTIC_BADGE_STYLE[row.tactic];
                    const TacticIcon = tacticMeta.Icon;

                    return (
                      <tr
                        key={row.teamId}
                        onClick={() => !row.isUser && setScoutedTeamId(row.teamId)}
                        className={`transition ${
                          row.isUser
                            ? 'bg-sky-500/15 font-semibold text-white'
                            : 'cursor-pointer text-slate-300 hover:bg-slate-900/60'
                        } ${isRelegation ? 'border-l-2 border-l-rose-500/70' : isPromo ? 'border-l-2 border-l-emerald-400/70' : ''}`}
                      >
                        <td className="py-2.5 pl-3.5 pr-2 font-mono-num">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                              rank === 1
                                ? 'bg-amber-400/20 text-amber-300'
                                : rank === 2
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : isRelegation
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'text-slate-400'
                            }`}
                          >
                            {rank}
                          </span>
                        </td>
                        <td className="max-w-[165px] py-2.5 pr-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/25"
                              style={{ backgroundColor: row.primaryColor }}
                            />
                            <span className="truncate">{row.teamName}</span>
                            {row.isOnlineGhost && (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-emerald-300"
                                title="Real Online Club Roster"
                              >
                                <Globe2 className="h-2.5 w-2.5" />
                                LIVE
                              </span>
                            )}
                            {derbyRival && row.teamId === derbyRival.id && (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/20 px-1 py-0.5 text-[9px] font-extrabold uppercase text-rose-300"
                                title="Heated Derby Rival (+18% Gate Revenue & Bonus Prestige)"
                              >
                                <Flame className="h-2.5 w-2.5" />
                                RIVAL
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono-num">
                          <span
                            className={`inline-block rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ring-1 ${ovrColor}`}
                          >
                            {row.rating}
                          </span>
                        </td>
                        <td className="px-2 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-bold ring-1 ${tacticMeta.bg} ${tacticMeta.text}`}
                            title={`${row.tactic.toUpperCase()} — ${row.styleLabel}`}
                          >
                            <TacticIcon className="h-2.5 w-2.5 shrink-0" />
                            <span>{row.styleLabel}</span>
                          </span>
                        </td>
                        <td className="hidden px-2 py-2.5 text-center md:table-cell">
                          {row.form.length === 0 ? (
                            <span className="text-[10px] text-slate-600">—</span>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              {row.form.map((res, fIdx) => (
                                <span
                                  key={fIdx}
                                  className={`inline-flex h-4 w-4 items-center justify-center rounded font-mono-num text-[9px] font-black ${
                                    res === 'W'
                                      ? 'bg-emerald-500/25 text-emerald-300'
                                      : res === 'L'
                                        ? 'bg-rose-500/25 text-rose-300'
                                        : 'bg-slate-700/80 text-slate-300'
                                  }`}
                                >
                                  {res}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-1.5 py-2.5 text-center font-mono-num">{row.played}</td>
                        <td className="px-1.5 py-2.5 text-center font-mono-num text-emerald-300">
                          {row.won}
                        </td>
                        <td className="px-1.5 py-2.5 text-center font-mono-num text-slate-400">
                          {row.drawn}
                        </td>
                        <td className="px-1.5 py-2.5 text-center font-mono-num text-rose-300">
                          {row.lost}
                        </td>
                        <td className="px-1.5 py-2.5 text-center font-mono-num">
                          {row.diff > 0 ? `+${row.diff}` : row.diff}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right font-mono-num text-sm font-bold text-white">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Next 5 Fixtures Difficulty Run-In */}
          {upcomingRunIn.length > 0 && !division.pendingSeasonSummary && (
            <section className="surface-card rounded-2xl p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-base font-bold uppercase text-white">
                    Upcoming 5-Match Run-In
                  </h3>
                </div>
                <span className="text-[10px] text-slate-400">Difficulty vs your {userOvr} OVR</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {upcomingRunIn.map((item) => {
                  const diffStyle =
                    item.difficulty === 'hard'
                      ? 'border-rose-500/40 bg-rose-950/25 text-rose-300'
                      : item.difficulty === 'easy'
                        ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-300'
                        : 'border-amber-500/35 bg-amber-950/20 text-amber-300';
                  return (
                    <button
                      key={item.fixtureId}
                      type="button"
                      onClick={() => setScoutedTeamId(item.opponent.id)}
                      className={`rounded-xl border p-2.5 text-left transition hover:scale-[1.02] ${diffStyle}`}
                    >
                      <div className="flex items-center justify-between font-mono-num text-[10px] font-bold">
                        <span>R{item.round}</span>
                        <span className="rounded bg-slate-950/70 px-1.5 py-0.5 text-[9px] uppercase text-slate-200">
                          {item.userIsHome ? 'H' : 'A'}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-white">
                        {item.opponent.shortCode}
                      </p>
                      <div className="mt-0.5 flex items-center justify-between text-[10px]">
                        <span className="font-mono-num text-slate-300">
                          {item.opponent.rating} OVR
                        </span>
                        <span className="uppercase font-extrabold">{item.difficulty}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Current Round Fixtures */}
          <section className="surface-card rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-sky-400" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Round {division.currentRound} Fixtures
                </h3>
              </div>
              {division.lastMatchResult && (
                <button
                  type="button"
                  onClick={() => openMatchReplay(division.lastMatchResult!)}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300"
                >
                  Replay Last Match
                </button>
              )}
            </div>

            <div className="space-y-2">
              {currentRoundFixtures.map((fix) => {
                const h = teamMap.get(fix.homeTeamId);
                const a = teamMap.get(fix.awayTeamId);
                const involvesUser = h?.isUser || a?.isUser;
                return (
                  <div
                    key={fix.id}
                    className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                      involvesUser
                        ? 'border-sky-500/40 bg-sky-950/30 font-semibold text-white'
                        : 'border-slate-800/80 bg-slate-950/50 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center justify-end gap-1.5 truncate text-right">
                      <span className="truncate">{h?.name}</span>
                      <span className="shrink-0 font-mono-num text-[10px] text-slate-500">
                        {h?.isUser ? userOvr : h?.rating}
                      </span>
                    </span>
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono-num text-[11px] font-bold text-slate-200">
                      {fix.played ? `${fix.homeScore}–${fix.awayScore}` : 'vs'}
                    </span>
                    <span className="flex items-center gap-1.5 truncate text-left">
                      <span className="shrink-0 font-mono-num text-[10px] text-slate-500">
                        {a?.isUser ? userOvr : a?.rating}
                      </span>
                      <span className="truncate">{a?.name}</span>
                    </span>
                  </div>
                );
              })}
            </div>

            {previousRoundFixtures.length > 0 && (
              <div className="mt-4 border-t border-slate-800 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Round {division.currentRound - 1} Results
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {previousRoundFixtures.map((fix) => {
                    const h = teamMap.get(fix.homeTeamId);
                    const a = teamMap.get(fix.awayTeamId);
                    return (
                      <div
                        key={fix.id}
                        className="flex items-center justify-between rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-400"
                      >
                        <span className="truncate">{h?.shortCode}</span>
                        <span className="font-mono-num font-bold text-slate-200">
                          {fix.homeScore}–{fix.awayScore}
                        </span>
                        <span className="truncate">{a?.shortCode}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Season History Archive */}
          {division.history.length > 0 && (
            <section className="surface-card rounded-2xl p-4">
              <div className="mb-2.5 flex items-center gap-1.5">
                <History className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-lg font-bold uppercase text-white">Club Honours</h3>
              </div>
              <div className="space-y-2">
                {division.history.map((entry) => (
                  <div
                    key={`${entry.sportId}-s${entry.season}`}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        Season {entry.season} · Finished #{entry.userRank} ({entry.userPoints} pts)
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Champion: {entry.championName} · Star: {entry.topScorerOrMvp}
                      </p>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-emerald-300">
                      +{formatCurrency(entry.prizeMoney, true)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* TAB 2: 8-TEAM DIVISION KNOCKOUT CUP                                 */}
      {/* =================================================================== */}
      {subTab === 'cup' && (
        <section className="surface-card space-y-4 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Season {cup.season} Single-Elimination Knockout · Extra Time Decider (No Draws)
              </p>
              <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                {cup.name}
              </h3>
            </div>

            {activeCupTie ? (
              <button
                type="button"
                onClick={() => playCupMatch(sportId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold uppercase text-slate-950 hover:bg-amber-300"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  Play{' '}
                  {activeCupTie.match.stage === 'quarterfinal'
                    ? 'Quarterfinal'
                    : activeCupTie.match.stage === 'semifinal'
                      ? 'Semifinal'
                      : 'Cup Final'}{' '}
                  (1 Energy)
                </span>
              </button>
            ) : cup.championName ? (
              <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200">
                <Trophy className="h-4 w-4 text-amber-400" />
                <span>Champion: {cup.championName}</span>
              </div>
            ) : null}
          </div>

          {/* Active User Knockout Tie Preview with Win/Loss % */}
          {activeCupTie && activeCupPrediction && (
            <div className="rounded-xl border border-amber-400/35 bg-slate-950/80 p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-300">
                  Your Next Knockout Tie:{' '}
                  <strong className="text-white">
                    {activeCupTie.homeTeam.name} vs {activeCupTie.awayTeam.name}
                  </strong>
                </span>
                <span className="font-mono-num text-[11px] text-emerald-300">
                  Winner Prize: up to €320k+ &amp; Silverware Trophy
                </span>
              </div>
              <MatchOddsBar
                prediction={activeCupPrediction}
                showStrengthBars
                userLabel="Advance"
                oppLabel="Eliminated"
              />
            </div>
          )}

          {/* 3-Column Visual Bracket: QF -> SF -> Final */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Quarterfinals
              </p>
              {cup.matches
                .filter((m) => m.stage === 'quarterfinal')
                .sort((a, b) => a.slot - b.slot)
                .map(renderCupSlot)}
            </div>

            <div className="space-y-2 md:pt-8">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Semifinals
              </p>
              <div className="space-y-6">
                {cup.matches
                  .filter((m) => m.stage === 'semifinal')
                  .sort((a, b) => a.slot - b.slot)
                  .map(renderCupSlot)}
              </div>
            </div>

            <div className="space-y-2 md:pt-20">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Championship Final
              </p>
              {cup.matches
                .filter((m) => m.stage === 'final')
                .map(renderCupSlot)}
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 3: SEASON LEADERS (GOLDEN BOOT, TOP RATED, DEFENSIVE WALLS)     */}
      {/* =================================================================== */}
      {subTab === 'leaders' && (
        <section className="space-y-4">
          {playersWithStats.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center">
              <Star className="mx-auto h-8 w-8 text-amber-400/70" />
              <h3 className="mt-2 font-display text-xl font-bold uppercase text-white">
                No Season Match Stats Yet
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Play your first Round or Division Cup match in Season {division.season} to populate Golden Boot, Match Ratings (6.0–10.0), and MOTM leaders.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Top Scorers / Golden Boot */}
              <div className="surface-card rounded-2xl p-4">
                <div className="mb-3 flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Top Scorers ({statUnitLabel})
                  </h3>
                </div>
                <div className="space-y-2">
                  {topScorers.map((entry, idx) => (
                    <div
                      key={entry.athlete.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white">
                          <span className="mr-1.5 font-mono-num text-amber-300">#{idx + 1}</span>
                          {entry.athlete.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {entry.athlete.position} · {entry.matches} MP · {entry.avgRating.toFixed(1)} Avg
                        </p>
                      </div>
                      <span className="font-mono-num text-sm font-extrabold text-amber-300">
                        {entry.goalsOrPoints}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Highest Rated & MOTM */}
              <div className="surface-card rounded-2xl p-4">
                <div className="mb-3 flex items-center gap-1.5">
                  <Star className="h-4 w-4 text-sky-400" />
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Highest Match Rating
                  </h3>
                </div>
                <div className="space-y-2">
                  {topRated.map((entry, idx) => (
                    <div
                      key={entry.athlete.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white">
                          <span className="mr-1.5 font-mono-num text-sky-300">#{idx + 1}</span>
                          {entry.athlete.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {entry.athlete.position} · {entry.matches} MP · {entry.motm} MOTM
                        </p>
                      </div>
                      <span className="rounded-lg bg-sky-500/20 px-2 py-0.5 font-mono-num text-sm font-extrabold text-sky-300">
                        {entry.avgRating.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Defensive Stops Leaders */}
              <div className="surface-card rounded-2xl p-4">
                <div className="mb-3 flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Key Stops &amp; Saves
                  </h3>
                </div>
                <div className="space-y-2">
                  {topDefenders.map((entry, idx) => (
                    <div
                      key={entry.athlete.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white">
                          <span className="mr-1.5 font-mono-num text-emerald-300">#{idx + 1}</span>
                          {entry.athlete.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {entry.athlete.position} · {entry.matches} MP · {entry.athlete.overall} OVR
                        </p>
                      </div>
                      <span className="font-mono-num text-sm font-extrabold text-emerald-300">
                        {entry.stops}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* RIVAL SCOUT DOSSIER MODAL (CLICK ANY CLUB IN STANDINGS OR RUN-IN)   */}
      {/* =================================================================== */}
      {scoutedTeam && scoutedStyle && scoutedH2H && scoutedPrediction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`Rival Scout — ${scoutedTeam.name}`}
        >
          <div className="surface-card w-full max-w-lg overflow-hidden rounded-2xl border border-sky-500/30 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#111A2E] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="h-4 w-4 rounded-full ring-2 ring-white/25"
                  style={{ backgroundColor: scoutedTeam.primaryColor }}
                />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    Opposition Scout Dossier · {config.shortName}
                  </p>
                  <h3 className="font-display text-xl font-extrabold uppercase text-white">
                    {scoutedTeam.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScoutedTeamId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4 text-xs">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                  <p className="text-[10px] uppercase text-slate-400">Club Avg OVR</p>
                  <p className="mt-0.5 font-mono-num text-xl font-black text-amber-300">
                    {scoutedTeam.rating}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    vs You {userOvr} ({userOvr - scoutedTeam.rating >= 0 ? '+' : ''}
                    {userOvr - scoutedTeam.rating})
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                  <p className="text-[10px] uppercase text-slate-400">Style of Play</p>
                  <p className="mt-0.5 font-bold text-white">{scoutedStyle.label}</p>
                  <p className="text-[10px] uppercase text-sky-300">{scoutedTeam.tactic}</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                  <p className="text-[10px] uppercase text-slate-400">Season H2H</p>
                  <p className="mt-0.5 font-mono-num text-base font-extrabold text-white">
                    <span className="text-emerald-300">{scoutedH2H.wins}W</span>-
                    <span className="text-slate-400">{scoutedH2H.draws}D</span>-
                    <span className="text-rose-300">{scoutedH2H.losses}L</span>
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {scoutedH2H.meetings.length} played
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Projected Matchup Odds (Home Simulation)
                  </span>
                  <button
                    type="button"
                    onClick={() => setTactic(sportId, scoutedStyle.recommendedCounter)}
                    className="rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-300 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30"
                  >
                    Counter: {scoutedStyle.recommendedCounter}
                  </button>
                </div>
                <MatchOddsBar
                  prediction={scoutedPrediction}
                  showStrengthBars
                  userLabel={`${franchise.club.shortCode} Win`}
                  oppLabel={`${scoutedTeam.shortCode} Win`}
                />
                <p className="mt-2 text-[11px] text-slate-400">{scoutedStyle.description}</p>
              </div>

              {scoutedH2H.recentRivalResults.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Recent League Results ({scoutedTeam.shortCode})
                  </p>
                  <div className="space-y-1">
                    {scoutedH2H.recentRivalResults.map((r) => (
                      <div
                        key={`r_${r.round}_${r.opponentName}`}
                        className="flex items-center justify-between rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="text-slate-400">
                          R{r.round} vs <strong className="text-slate-200">{r.opponentName}</strong>
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-bold text-white">
                            {r.teamScore}–{r.oppScore}
                          </span>
                          <span
                            className={`inline-flex h-4 w-4 items-center justify-center rounded font-mono-num text-[9px] font-black ${
                              r.outcome === 'W'
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : r.outcome === 'L'
                                  ? 'bg-rose-500/25 text-rose-300'
                                  : 'bg-slate-700 text-slate-300'
                            }`}
                          >
                            {r.outcome}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
