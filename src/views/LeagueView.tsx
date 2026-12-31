import React, { useState } from 'react';
import {
  Award,
  Calendar,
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
  Zap,
} from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import { getLineupAverageRating } from '../engine/athlete';
import {
  getSocietySurgeModifiers,
  resolveSupporterPulse,
} from '../engine/clubCulture';
import { detectCrossSportGrudge } from '../engine/clubDepthPhase2';
import {
  ensureContinentalCup,
  ensureDivisionCup,
  getUserActiveContinentalMatch,
  getUserActiveCupMatch,
} from '../engine/cup';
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

type LeagueSubTab = 'standings' | 'matchday' | 'fixtures' | 'cup' | 'continental' | 'leaders';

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
    playContinentalMatch,
    advanceSeason,
    openMatchReplay,
  } = useGame();

  const [subTab, setSubTab] = useState<LeagueSubTab>('standings');
  const [scoutedTeamId, setScoutedTeamId] = useState<string | null>(null);

  const activeDiv = franchise ? franchise.sports[franchise.activeSportId] : undefined;
  const rawStandings = activeDiv ? computeStandings(activeDiv) : [];
  const rawCurrentFixtures = activeDiv
    ? activeDiv.fixtures.filter((f) => f.round === activeDiv.currentRound)
    : [];

  if (!franchise) return null;

  const sportId = franchise.activeSportId;
  const config = getSportConfig(sportId);
  const division = franchise.sports[sportId]!;
  const tierMeta = getDivisionTierMeta(division.divisionTier);
  const nextTierMeta = getDivisionTierMeta(division.divisionTier + 1);
  const prevTierMeta = getDivisionTierMeta(Math.max(1, division.divisionTier - 1));
  const derbyRival = resolveDivisionRival(division);
  const teamMap = new Map(division.teams.map((t) => [t.id, t]));
  const userTeam = division.teams.find((t) => t.isUser)!;
  const userOvr = getLineupAverageRating(division.roster, division.starterIds);
  const userTactic = division.detailedTactics?.mentality ?? division.tactic;
  const nextWaitMs = getNextLeagueFixtureWaitMs(franchise, sportId, now);

  const oppReport = buildOppositionScoutReport(franchise, sportId);
  const pulse = resolveSupporterPulse(franchise, now);
  const activeSurge = getSocietySurgeModifiers(franchise, sportId, now);
  const activeGrudge = oppReport
    ? detectCrossSportGrudge(franchise, oppReport.opponentName, sportId)
    : null;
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
  const continentalCup = ensureContinentalCup(division);
  const activeContTie = getUserActiveContinentalMatch(division);
  const contTeamMap = new Map(
    (continentalCup?.participants ?? division.teams).map((t) => [t.id, t])
  );
  const activeContPrediction = activeContTie
    ? predictMatchProbability({
        state: franchise,
        sportId,
        homeTeam: activeContTie.homeTeam,
        awayTeam: activeContTie.awayTeam,
        allowDrawsOverride: false,
      })
    : null;
  const userLeagueRank = Math.max(
    1,
    rawStandings.findIndex((row) => row.isUser) + 1
  );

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

  const renderCupSlot = (
    m: CupMatch,
    lookupMap: Map<string, LeagueTeam> = teamMap,
    activeMatchId: string | undefined = activeCupTie?.match.id
  ) => {
    const h = m.homeTeamId ? lookupMap.get(m.homeTeamId) : null;
    const a = m.awayTeamId ? lookupMap.get(m.awayTeamId) : null;
    const involvesUser = Boolean(h?.isUser || a?.isUser);
    const isNextUserTie = activeMatchId === m.id;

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
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden">
      {/* Row 1: Full-Width Sport Switcher + Pinned Play Match CTA */}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <SportPills
            unlockedSports={franchise.unlockedSports}
            activeSportId={sportId}
            onSelect={setActiveSport}
          />
        </div>

        {!division.pendingSeasonSummary &&
          (nextWaitMs > 0 ? (
            <button
              type="button"
              onClick={() => playMatch(sportId, true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300"
              title={`Next match in ${formatCountdown(nextWaitMs)} · Play early with ${EXPRESS_MATCH_TOKEN_COST} Tokens`}
            >
              <Coins className="h-3.5 w-3.5" />
              <span>{formatCountdown(nextWaitMs)} · {EXPRESS_MATCH_TOKEN_COST}T</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => playMatch(sportId)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Play R{division.currentRound}/{totalRounds}</span>
            </button>
          ))}
      </div>

      {/* Row 2: Full-Width 6-Tab Competition Navigation Bar */}
      <div className="grid shrink-0 grid-cols-6 gap-0.5 rounded-xl border border-slate-800 bg-slate-950/90 p-0.5 text-[11px]">
        {([
          { id: 'standings', label: 'Standings', icon: Trophy },
          { id: 'matchday', label: division.pendingSeasonSummary ? 'Season End!' : 'Matchday', icon: Eye },
          { id: 'fixtures', label: 'Fixtures', icon: Calendar },
          {
            id: 'cup',
            label: activeCupTie
              ? `Cup (${activeCupTie.match.stage === 'quarterfinal' ? 'QF' : activeCupTie.match.stage === 'semifinal' ? 'SF' : 'Final'})`
              : 'Cup',
            icon: Crown,
          },
          {
            id: 'continental',
            label: activeContTie
              ? `Cont (${activeContTie.match.stage === 'quarterfinal' ? 'QF' : activeContTie.match.stage === 'semifinal' ? 'SF' : 'Final'})`
              : 'Continental',
            icon: Globe2,
          },
          { id: 'leaders', label: 'Leaders', icon: Star },
        ] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              data-sfx="tab"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex min-w-0 items-center justify-center gap-1 rounded-lg px-2 py-1 font-bold transition ${
                subTab === t.id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PAGINATED LEAGUE STANDINGS (Zero-Scroll) */}
      {subTab === 'standings' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-extrabold uppercase text-white">
                {`S${division.season} · ${tierMeta.name} (T${tierMeta.tier}) · ${teamCount} Clubs`}
              </h2>
              <span className="hidden text-[10px] text-slate-400 sm:inline">
                Tap rival for Scout Dossier
              </span>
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
              {division.pendingSeasonSummary && (
                <button
                  type="button"
                  onClick={() => setSubTab('matchday')}
                  className="rounded-lg bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950"
                >
                  Claim Season Awards!
                </button>
              )}
            </div>
          </div>

          <div className="fm-scroll-pane min-h-0 flex-1">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#0b152a]">
                <tr className="border-b border-slate-800/90 font-mono-num text-[10px] uppercase text-slate-300">
                  <th className="py-2 pl-3 pr-1.5">#</th>
                  <th className="py-2 font-sans">Club</th>
                  <th className="px-1.5 py-2 text-center">OVR</th>
                  <th className="hidden px-1.5 py-2 font-sans lg:table-cell">Style</th>
                  <th className="hidden px-1.5 py-2 text-center font-sans lg:table-cell">Form</th>
                  <th className="px-1 py-2 text-center">P</th>
                  <th className="hidden px-1 py-2 text-center lg:table-cell">W</th>
                  <th className="hidden px-1 py-2 text-center lg:table-cell">D</th>
                  <th className="hidden px-1 py-2 text-center lg:table-cell">L</th>
                  <th className="hidden px-1 py-2 text-center lg:table-cell">Diff</th>
                  <th className="py-2 pl-1.5 pr-3 text-right text-white">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {rawStandings.map((row, idx) => {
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
                          : 'cursor-pointer text-slate-200 hover:bg-slate-900/60'
                      } ${isRelegation ? 'border-l-2 border-l-rose-500/70' : isPromo ? 'border-l-2 border-l-emerald-400/70' : ''}`}
                    >
                      <td className="py-2 pl-3 pr-1.5 font-mono-num">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${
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
                      <td className="max-w-[160px] py-2 pr-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/25"
                            style={{ backgroundColor: row.primaryColor }}
                          />
                          <span className="truncate">{row.teamName}</span>
                          {row.isOnlineGhost && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/20 px-1 py-0.5 text-[8px] font-bold uppercase text-emerald-300">
                              <Globe2 className="h-2.5 w-2.5" /> LIVE
                            </span>
                          )}
                          {derbyRival && row.teamId === derbyRival.id && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/20 px-1 py-0.5 text-[8px] font-extrabold uppercase text-rose-300">
                              <Flame className="h-2.5 w-2.5" /> RIVAL
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-1.5 py-2 text-center font-mono-num">
                        <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold ring-1 ${ovrColor}`}>
                          {row.rating}
                        </span>
                      </td>
                      <td className="hidden px-1.5 py-2 lg:table-cell">
                        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-bold ring-1 ${tacticMeta.bg} ${tacticMeta.text}`}>
                          <TacticIcon className="h-2.5 w-2.5 shrink-0" />
                          <span>{row.styleLabel}</span>
                        </span>
                      </td>
                      <td className="hidden px-1.5 py-2 text-center lg:table-cell">
                        {row.form.length === 0 ? (
                          <span className="text-[10px] text-slate-600">—</span>
                        ) : (
                          <div className="inline-flex items-center gap-0.5">
                            {row.form.slice(-5).map((res, fIdx) => (
                              <span
                                key={fIdx}
                                className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded font-mono-num text-[8px] font-black ${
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
                      <td className="px-1 py-2 text-center font-mono-num">{row.played}</td>
                      <td className="hidden px-1 py-2 text-center font-mono-num text-emerald-300 lg:table-cell">{row.won}</td>
                      <td className="hidden px-1 py-2 text-center font-mono-num text-slate-400 lg:table-cell">{row.drawn}</td>
                      <td className="hidden px-1 py-2 text-center font-mono-num text-rose-300 lg:table-cell">{row.lost}</td>
                      <td className="hidden px-1 py-2 text-center font-mono-num lg:table-cell">{row.diff > 0 ? `+${row.diff}` : row.diff}</td>
                      <td className="py-2 pl-1.5 pr-3 text-right font-mono-num text-xs font-bold text-white">{row.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: MATCHDAY ANALYTICS / SEASON AWARDS + 5-MATCH RUN-IN */}
      {subTab === 'matchday' && (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
          {division.pendingSeasonSummary ? (
            <section className="surface-card flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden rounded-2xl border-emerald-500/40 bg-emerald-950/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-emerald-300">
                    <Crown className="h-5 w-5 text-amber-400" />
                    <h3 className="font-display text-lg font-bold uppercase sm:text-xl">
                      Season {division.pendingSeasonSummary.season} Complete!
                    </h3>
                  </div>
                  <p className="text-xs text-slate-200">
                    Champion: <strong>{division.pendingSeasonSummary.championName}</strong> · Finish:{' '}
                    <strong>#{division.pendingSeasonSummary.userRank}</strong> ({division.pendingSeasonSummary.userPoints} pts)
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono-num font-bold text-emerald-300">
                    +{formatCurrency(division.pendingSeasonSummary.prizeMoney, true)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 font-mono-num font-bold text-amber-300">
                    <Award className="h-3.5 w-3.5" />+{division.pendingSeasonSummary.prestigeBonus}P
                  </span>
                  {division.pendingSeasonSummary.userRank <= 2 && (
                    <span className="rounded-lg bg-sky-500/20 px-2 py-1 font-bold text-sky-300">
                      Promoted → {nextTierMeta.shortName}
                    </span>
                  )}
                  {division.divisionTier > 1 && division.pendingSeasonSummary.userRank >= teamCount - 1 && (
                    <span className="rounded-lg bg-rose-500/20 px-2 py-1 font-bold text-rose-300">
                      Relegated → {prevTierMeta.shortName}
                    </span>
                  )}
                </div>
              </div>

              {division.pendingSeasonSummary.awards && (
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { title: 'Club MVP', name: division.pendingSeasonSummary.awards.mvp.name, stat: division.pendingSeasonSummary.awards.mvp.statLine, accent: 'border-amber-400/50 text-amber-300' },
                    { title: 'Golden Boot', name: division.pendingSeasonSummary.awards.topScorer.name, stat: division.pendingSeasonSummary.awards.topScorer.statLine, accent: 'border-emerald-400/40 text-emerald-300' },
                    { title: 'Young Star', name: division.pendingSeasonSummary.awards.youngStar.name, stat: division.pendingSeasonSummary.awards.youngStar.statLine, accent: 'border-sky-400/40 text-sky-300' },
                    { title: 'Defensive Wall', name: division.pendingSeasonSummary.awards.defensiveWall.name, stat: division.pendingSeasonSummary.awards.defensiveWall.statLine, accent: 'border-cyan-400/40 text-cyan-300' },
                  ].map((award) => (
                    <div key={award.title} className={`rounded-xl border bg-slate-900/80 p-2 ${award.accent.split(' ')[0]}`}>
                      <p className={`text-[9px] font-extrabold uppercase ${award.accent.split(' ')[1]}`}>{award.title}</p>
                      <p className="mt-0.5 truncate text-xs font-bold text-white">{award.name}</p>
                      <p className="font-mono-num text-[10px] text-slate-400">{award.stat}</p>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => advanceSeason(sportId)}
                className="flex w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Sparkles className="h-4 w-4" />
                <span>{`Collect Rewards, Develop Squad & Start Season ${division.season + 1}`}</span>
              </button>
            </section>
          ) : (
            <>
              {oppReport && (
                <section className="surface-card grid min-h-0 flex-1 grid-cols-[1.12fr_1fr] items-stretch gap-2.5 overflow-hidden rounded-2xl border border-sky-500/30 p-2.5">
                  {/* Left: Fixture Identity, Culture Badges & Tactical CTAs */}
                  <div className="flex min-h-0 min-w-0 flex-col justify-between gap-1.5 overflow-hidden">
                    <div className="min-w-0">
                      <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
                        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-sky-300">
                          {oppReport.userIsHome ? <Home className="h-2.5 w-2.5" /> : <Plane className="h-2.5 w-2.5" />}
                          {oppReport.userIsHome ? 'Home' : 'Away'}
                        </span>
                        <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                          {`R${division.currentRound}/${totalRounds}`}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-bold ${pulse.meta.badgeClass}`}
                        >
                          <Flame className="h-2.5 w-2.5" />
                          <span>{pulse.meta.shortLabel}</span>
                        </span>
                        {activeSurge.activeForSport && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-300/60 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-100">
                            <Zap className="h-2.5 w-2.5 text-amber-300" />
                            <span>{`Surge +${activeSurge.gateBonusPct}%`}</span>
                          </span>
                        )}
                        {activeGrudge?.active && (
                          <span
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-400/70 bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-100"
                            title={activeGrudge.summary}
                          >
                            <Swords className="h-2.5 w-2.5 text-rose-300" />
                            <span>Grudge</span>
                          </span>
                        )}
                      </div>

                      <h3 className="mt-1 truncate font-display text-base font-extrabold uppercase leading-tight text-white sm:text-lg">
                        {oppReport.userIsHome ? franchise.club.name : oppReport.opponentName}{' '}
                        <span className="text-slate-500">vs</span>{' '}
                        {oppReport.userIsHome ? oppReport.opponentName : franchise.club.name}
                      </h3>
                      <p className="mt-0.5 truncate text-[10.5px] text-slate-400">
                        You: <strong className="text-sky-300">{userOvr} OVR ({userTactic.toUpperCase()})</strong> · Rival:{' '}
                        <strong className="text-amber-300">{oppReport.opponentRating} OVR ({oppReport.opponentStyleLabel})</strong>
                      </p>
                      <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-300">
                        {oppReport.keyInsight}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTactic(sportId, oppReport.recommendedCounter)}
                        disabled={userTactic === oppReport.recommendedCounter}
                        className={`rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold uppercase transition ${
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
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[10px] font-bold text-slate-200 hover:border-sky-400"
                      >
                        <Eye className="h-3 w-3 text-sky-400" /> Scout Rival
                      </button>
                    </div>
                  </div>

                  {/* Right: Win Probability & Tale of the Tape */}
                  <div className="flex min-h-0 flex-col justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950/75 px-2.5 py-2">
                    <MatchOddsBar
                      prediction={oppReport.prediction}
                      compact
                      showStrengthBars
                      userLabel={`${franchise.club.shortCode} Win`}
                      oppLabel={`${oppReport.opponentTeam.shortCode} Win`}
                    />
                  </div>
                </section>
              )}

              {upcomingRunIn.length > 0 && (
                <section className="surface-card shrink-0 rounded-2xl px-2.5 py-1.5">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 font-display text-xs font-bold uppercase text-white">
                      <Flame className="h-3.5 w-3.5 text-amber-400" />
                      Upcoming 5-Match Run-In
                    </span>
                    <span className="text-[9.5px] text-slate-400">Tap any rival to scout</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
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
                          className={`rounded-xl border px-2 py-1 text-left transition hover:scale-[1.02] ${diffStyle}`}
                        >
                          <div className="flex items-center justify-between font-mono-num text-[9px] font-bold leading-none">
                            <span>R{item.round}</span>
                            <span>{item.userIsHome ? 'H' : 'A'}</span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] font-bold leading-tight text-white">
                            {item.opponent.shortCode}
                          </p>
                          <p className="font-mono-num text-[8.5px] uppercase leading-tight">
                            {item.opponent.rating} · {item.difficulty}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: CURRENT FIXTURES + PREVIOUS RESULTS & CLUB HONOURS (Zero-Scroll 2-Column) */}
      {subTab === 'fixtures' && (
        <div className="grid min-h-0 flex-1 grid-cols-[1.2fr_1fr] gap-3 overflow-hidden">
          <section className="surface-card flex min-h-0 flex-col justify-between overflow-hidden rounded-2xl p-3">
            <div className="flex shrink-0 items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-display text-base font-bold uppercase text-white">
                <Calendar className="h-4 w-4 text-sky-400" />
                Round {division.currentRound} Fixtures
              </span>
              {division.lastMatchResult && (
                <button
                  type="button"
                  onClick={() => openMatchReplay(division.lastMatchResult!)}
                  className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                >
                  Replay Last Match
                </button>
              )}
            </div>

            <div className="fm-scroll-pane mt-2 min-h-0 flex-1 space-y-1.5 pr-1">
              {rawCurrentFixtures.map((fix) => {
                const h = teamMap.get(fix.homeTeamId);
                const a = teamMap.get(fix.awayTeamId);
                const involvesUser = h?.isUser || a?.isUser;
                return (
                  <div
                    key={fix.id}
                    className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                      involvesUser
                        ? 'border-sky-500/40 bg-sky-950/30 font-semibold text-white'
                        : 'border-slate-800/80 bg-slate-950/50 text-slate-200'
                    }`}
                  >
                    <span className="truncate text-right">{h?.name}</span>
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono-num text-[10px] font-bold text-slate-200">
                      {fix.played ? `${fix.homeScore}–${fix.awayScore}` : 'vs'}
                    </span>
                    <span className="truncate text-left">{a?.name}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="flex min-h-0 flex-col gap-2.5 overflow-hidden">
            <section className="surface-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl p-3">
              <p className="mb-1.5 shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                {previousRoundFixtures.length > 0 ? `Round ${division.currentRound - 1} Results` : 'Recent Results'}
              </p>
              {previousRoundFixtures.length === 0 ? (
                <p className="text-xs text-slate-400">Play Round 1 to record league results.</p>
              ) : (
                <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-1.5 pr-1">
                  {previousRoundFixtures.slice(0, 6).map((fix) => {
                    const h = teamMap.get(fix.homeTeamId);
                    const a = teamMap.get(fix.awayTeamId);
                    return (
                      <div key={fix.id} className="flex items-center justify-between rounded-lg bg-slate-950/60 px-2 py-1 text-[10px] text-slate-300">
                        <span className="truncate">{h?.shortCode}</span>
                        <span className="font-mono-num font-bold text-slate-100">{fix.homeScore}–{fix.awayScore}</span>
                        <span className="truncate">{a?.shortCode}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="surface-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl p-3">
              <div className="mb-1.5 flex shrink-0 items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-amber-400" />
                <h3 className="font-display text-sm font-bold uppercase text-white">Club Honours</h3>
              </div>
              {division.history.length === 0 ? (
                <p className="text-xs text-slate-400">Complete your first season to log club honours.</p>
              ) : (
                <div className="fm-scroll-pane min-h-0 flex-1 space-y-1.5 pr-1">
                  {division.history.slice(-3).reverse().map((entry) => (
                    <div
                      key={`${entry.sportId}-s${entry.season}`}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1 text-[11px]"
                    >
                      <span className="truncate text-white">
                        S{entry.season} · #{entry.userRank} ({entry.championName})
                      </span>
                      <span className="shrink-0 font-mono-num font-bold text-emerald-300">
                        +{formatCurrency(entry.prizeMoney, true)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: 8-TEAM DIVISION KNOCKOUT CUP (Scrollable 3-Column Bracket) */}
      {subTab === 'cup' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-3">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-amber-400">
                Season {cup.season} Knockout · Single Elimination
              </p>
              <h3 className="font-display text-lg font-extrabold uppercase text-white">{cup.name}</h3>
            </div>

            {activeCupTie && activeCupPrediction && (
              <div className="hidden max-w-xs flex-1 px-2 md:block">
                <MatchOddsBar
                  prediction={activeCupPrediction}
                  compact
                  showEdges={false}
                  userLabel="Advance"
                  oppLabel="Out"
                />
              </div>
            )}

            {activeCupTie ? (
              <button
                type="button"
                onClick={() => playCupMatch(sportId)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold uppercase text-slate-950 hover:bg-amber-300"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  Play{' '}
                  {activeCupTie.match.stage === 'quarterfinal'
                    ? 'QF'
                    : activeCupTie.match.stage === 'semifinal'
                      ? 'SF'
                      : 'Cup Final'}
                </span>
              </button>
            ) : cup.championName ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200">
                <Trophy className="h-4 w-4 text-amber-400" />
                <span>Champion: {cup.championName}</span>
              </div>
            ) : null}
          </div>

          <div className="fm-scroll-pane mt-2 grid min-h-0 flex-1 grid-cols-3 items-start gap-3 pr-1">
            <div className="space-y-1.5">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300">Quarterfinals</p>
              {cup.matches.filter((m) => m.stage === 'quarterfinal').sort((a, b) => a.slot - b.slot).map((m) => renderCupSlot(m))}
            </div>
            <div className="space-y-3">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300">Semifinals</p>
              {cup.matches.filter((m) => m.stage === 'semifinal').sort((a, b) => a.slot - b.slot).map((m) => renderCupSlot(m))}
            </div>
            <div className="space-y-2">
              <p className="text-[9px] font-bold uppercase tracking-wider text-amber-400">Championship Final</p>
              {cup.matches.filter((m) => m.stage === 'final').map((m) => renderCupSlot(m))}
            </div>
          </div>
        </section>
      )}

      {/* TAB 4B: CONTINENTAL CHAMPIONS CUP (Top-2 League / Cup Winner Qualification) */}
      {subTab === 'continental' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-3">
          {continentalCup ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-sky-300">
                    Season {continentalCup.season} Elite International Knockout · 2.6× Prize Pool
                  </p>
                  <h3 className="font-display text-lg font-extrabold uppercase text-white">
                    {continentalCup.name}
                  </h3>
                </div>

                {activeContTie && activeContPrediction && (
                  <div className="hidden max-w-xs flex-1 px-2 md:block">
                    <MatchOddsBar
                      prediction={activeContPrediction}
                      compact
                      showEdges={false}
                      userLabel="Advance"
                      oppLabel="Out"
                    />
                  </div>
                )}

                {activeContTie ? (
                  <button
                    type="button"
                    onClick={() => playContinentalMatch(sportId)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-400 px-3.5 py-1.5 text-xs font-extrabold uppercase text-slate-950 hover:brightness-110"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>
                      Play{' '}
                      {activeContTie.match.stage === 'quarterfinal'
                        ? 'QF'
                        : activeContTie.match.stage === 'semifinal'
                          ? 'SF'
                          : 'Continental Final'}
                    </span>
                  </button>
                ) : continentalCup.championName ? (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200">
                    <Globe2 className="h-4 w-4 text-sky-300" />
                    <span>Champion: {continentalCup.championName}</span>
                  </div>
                ) : null}
              </div>

              <div className="fm-scroll-pane mt-2 grid min-h-0 flex-1 grid-cols-3 items-start gap-3 pr-1">
                <div className="space-y-1.5">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300">
                    Quarterfinals
                  </p>
                  {continentalCup.matches
                    .filter((m) => m.stage === 'quarterfinal')
                    .sort((a, b) => a.slot - b.slot)
                    .map((m) => renderCupSlot(m, contTeamMap, activeContTie?.match.id))}
                </div>
                <div className="space-y-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300">
                    Semifinals
                  </p>
                  {continentalCup.matches
                    .filter((m) => m.stage === 'semifinal')
                    .sort((a, b) => a.slot - b.slot)
                    .map((m) => renderCupSlot(m, contTeamMap, activeContTie?.match.id))}
                </div>
                <div className="space-y-2">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-sky-300">
                    Continental Final
                  </p>
                  {continentalCup.matches
                    .filter((m) => m.stage === 'final')
                    .map((m) => renderCupSlot(m, contTeamMap, activeContTie?.match.id))}
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
                <Globe2 className="h-6 w-6" />
              </div>
              <div className="max-w-md space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-widest text-sky-300">
                  Continental Qualification Tracker
                </p>
                <h3 className="font-display text-xl font-extrabold uppercase text-white">
                  {config.shortName} Continental Champions Cup
                </h3>
                <p className="text-xs text-slate-300">
                  Face 7 elite international clubs for 2.6× knockout cash prizes, +140 Prestige, and a Continental Trophy.
                </p>
              </div>
              <div className="grid w-full max-w-md grid-cols-2 gap-2 text-left text-xs">
                <div
                  className={`rounded-xl border p-2.5 ${
                    userLeagueRank <= 2
                      ? 'border-emerald-400/60 bg-emerald-950/30'
                      : 'border-slate-700 bg-slate-900/70'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase text-slate-400">Path 1 · League Finish</p>
                  <p className="mt-0.5 font-bold text-white">Finish Top 2 in League</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-emerald-300">
                    Current Rank: #{userLeagueRank} {userLeagueRank <= 2 ? '· In Zone!' : '· Push for Top 2'}
                  </p>
                </div>
                <div
                  className={`rounded-xl border p-2.5 ${
                    division.continentalQualifiedNext
                      ? 'border-emerald-400/60 bg-emerald-950/30'
                      : 'border-slate-700 bg-slate-900/70'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase text-slate-400">Path 2 · Division Cup</p>
                  <p className="mt-0.5 font-bold text-white">Win {cup.name}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-amber-300">
                    {division.continentalQualifiedNext
                      ? 'Qualified for Next Season!'
                      : cup.userEliminated
                        ? 'Eliminated this season'
                        : 'Still alive in Cup'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: SEASON LEADERS (Scrollable 3-Column) */}
      {subTab === 'leaders' && (
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {playersWithStats.length === 0 ? (
            <div className="surface-card flex flex-1 flex-col items-center justify-center rounded-2xl p-6 text-center">
              <Star className="h-8 w-8 text-amber-400/70" />
              <h3 className="mt-2 font-display text-xl font-bold uppercase text-white">No Season Match Stats Yet</h3>
              <p className="mt-1 text-xs text-slate-300">
                Play your first Round or Division Cup match in Season {division.season} to populate leaders.
              </p>
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 grid-cols-3 gap-2.5 overflow-hidden">
              <div className="surface-card flex min-h-0 flex-col overflow-hidden rounded-2xl p-3">
                <div className="mb-2 flex shrink-0 items-center gap-1.5">
                  <Flame className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-base font-bold uppercase text-white">Top Scorers ({statUnitLabel})</h3>
                </div>
                <div className="fm-scroll-pane min-h-0 flex-1 space-y-1.5 pr-1">
                  {topScorers.map((entry, idx) => (
                    <div key={entry.athlete.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white"><span className="mr-1 font-mono-num text-amber-300">#{idx + 1}</span>{entry.athlete.name}</p>
                        <p className="text-[9px] text-slate-300">{entry.athlete.position} · {entry.matches} MP</p>
                      </div>
                      <span className="font-mono-num text-sm font-extrabold text-amber-300">{entry.goalsOrPoints}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-card flex min-h-0 flex-col overflow-hidden rounded-2xl p-3">
                <div className="mb-2 flex shrink-0 items-center gap-1.5">
                  <Star className="h-4 w-4 text-sky-400" />
                  <h3 className="font-display text-base font-bold uppercase text-white">Highest Rating</h3>
                </div>
                <div className="fm-scroll-pane min-h-0 flex-1 space-y-1.5 pr-1">
                  {topRated.map((entry, idx) => (
                    <div key={entry.athlete.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white"><span className="mr-1 font-mono-num text-sky-300">#{idx + 1}</span>{entry.athlete.name}</p>
                        <p className="text-[9px] text-slate-300">{entry.athlete.position} · {entry.motm} MOTM</p>
                      </div>
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-xs font-extrabold text-sky-300">{entry.avgRating.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-card flex min-h-0 flex-col overflow-hidden rounded-2xl p-3">
                <div className="mb-2 flex shrink-0 items-center gap-1.5">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  <h3 className="font-display text-base font-bold uppercase text-white">Defensive Stops &amp; Saves</h3>
                </div>
                <div className="fm-scroll-pane min-h-0 flex-1 space-y-1.5 pr-1">
                  {topDefenders.map((entry, idx) => (
                    <div key={entry.athlete.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white"><span className="mr-1 font-mono-num text-emerald-300">#{idx + 1}</span>{entry.athlete.name}</p>
                        <p className="text-[9px] text-slate-300">{entry.athlete.position} · {entry.athlete.overall} OVR</p>
                      </div>
                      <span className="font-mono-num text-sm font-extrabold text-emerald-300">{entry.stops}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* RIVAL SCOUT DOSSIER MODAL (ZERO-SCROLL 2-COL LANDSCAPE CARD)        */}
      {/* =================================================================== */}
      {scoutedTeam && scoutedStyle && scoutedH2H && scoutedPrediction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3"
          role="dialog"
          aria-modal="true"
          aria-label={`Rival Scout — ${scoutedTeam.name}`}
          onClick={() => setScoutedTeamId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-card flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-sky-500/35 shadow-2xl"
          >
            {/* Compact Modal Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#111A2E] px-3.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/25"
                  style={{ backgroundColor: scoutedTeam.primaryColor }}
                />
                <div className="min-w-0">
                  <p className="text-[9.5px] font-bold uppercase leading-none tracking-wider text-sky-400">
                    Opposition Scout Dossier · {config.shortName}
                  </p>
                  <h3 className="mt-0.5 truncate font-display text-base font-extrabold uppercase leading-tight text-white sm:text-lg">
                    {scoutedTeam.name}
                  </h3>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTactic(sportId, scoutedStyle.recommendedCounter)}
                  disabled={userTactic === scoutedStyle.recommendedCounter}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase transition ${
                    userTactic === scoutedStyle.recommendedCounter
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  }`}
                >
                  {userTactic === scoutedStyle.recommendedCounter
                    ? `Counter Active (${scoutedStyle.recommendedCounter})`
                    : `Apply Counter: ${scoutedStyle.recommendedCounter}`}
                </button>
                <button
                  type="button"
                  onClick={() => setScoutedTeamId(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="Close scout dossier"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Zero-Scroll 2-Column Landscape Body */}
            <div className="grid min-h-0 flex-1 grid-cols-[1.2fr_0.95fr] gap-2.5 overflow-hidden p-3 text-xs">
              {/* Left Column: 3 KPI Tiles + Matchup Odds */}
              <div className="flex min-h-0 flex-col justify-between gap-2 overflow-hidden">
                <div className="grid shrink-0 grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-2 py-1.5">
                    <p className="text-[9px] uppercase leading-none text-slate-400">Avg OVR</p>
                    <p className="mt-1 font-mono-num text-base font-black leading-none text-amber-300">
                      {scoutedTeam.rating}
                    </p>
                    <p className="mt-0.5 text-[9px] text-slate-400">
                      vs {userOvr} ({userOvr - scoutedTeam.rating >= 0 ? '+' : ''}
                      {userOvr - scoutedTeam.rating})
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-2 py-1.5">
                    <p className="text-[9px] uppercase leading-none text-slate-400">Style</p>
                    <p className="mt-1 truncate text-[11px] font-bold leading-tight text-white">
                      {scoutedStyle.label}
                    </p>
                    <p className="mt-0.5 text-[9px] uppercase text-sky-300">{scoutedTeam.tactic}</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-2 py-1.5">
                    <p className="text-[9px] uppercase leading-none text-slate-400">Season H2H</p>
                    <p className="mt-1 font-mono-num text-sm font-extrabold leading-none text-white">
                      <span className="text-emerald-300">{scoutedH2H.wins}W</span>-
                      <span className="text-slate-400">{scoutedH2H.draws}D</span>-
                      <span className="text-rose-300">{scoutedH2H.losses}L</span>
                    </p>
                    <p className="mt-0.5 text-[9px] text-slate-400">
                      {scoutedH2H.meetings.length} played
                    </p>
                  </div>
                </div>

                <div className="flex min-h-0 flex-1 flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                  <MatchOddsBar
                    prediction={scoutedPrediction}
                    compact
                    showStrengthBars
                    userLabel={`${franchise.club.shortCode} Win`}
                    oppLabel={`${scoutedTeam.shortCode} Win`}
                  />
                  <p className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-slate-400">
                    {scoutedStyle.description}
                  </p>
                </div>
              </div>

              {/* Right Column: Recent League Form */}
              <div className="flex min-h-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                <div className="flex shrink-0 items-center justify-between">
                  <p className="text-[9.5px] font-bold uppercase tracking-wider text-slate-300">
                    Recent Results ({scoutedTeam.shortCode})
                  </p>
                  <span className="font-mono-num text-[9.5px] text-slate-400">
                    Last {Math.min(5, scoutedH2H.recentRivalResults.length)}
                  </span>
                </div>

                {scoutedH2H.recentRivalResults.length > 0 ? (
                  <div className="mt-1.5 flex min-h-0 flex-1 flex-col justify-start gap-1 overflow-hidden">
                    {scoutedH2H.recentRivalResults.slice(0, 5).map((r) => (
                      <div
                        key={`r_${r.round}_${r.opponentName}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/70 px-2 py-1 text-[10.5px]"
                      >
                        <span className="min-w-0 truncate text-slate-400">
                          R{r.round} vs <strong className="text-slate-200">{r.opponentName}</strong>
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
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
                ) : (
                  <div className="flex flex-1 items-center justify-center text-center text-[11px] text-slate-400">
                    No completed league fixtures yet this season.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
