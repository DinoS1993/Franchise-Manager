import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Eye,
  Flame,
  Gift,
  Inbox,
  Landmark,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  Tv,
  Unlock,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { getSportConfig, SPORT_ORDER } from '../data/sports';
import { useGame } from '../context/GameContext';
import { getLineupAverageRating } from '../engine/athlete';
import {
  createInitialStaff,
  getDynastyRank,
  getEndgameAchievements,
  getHallOfFameAuraPct,
  getLegacyMonumentCost,
  MAX_STAFF_LEVEL,
  STAFF_ROLE_SPECS,
  STAFF_ROLES_ORDER,
} from '../engine/clubOps';
import {
  canClaimSponsor,
  checkSportUnlock,
  SPONSOR_TIERS,
} from '../engine/economy';
import { FACILITY_SPECS } from '../engine/facilities';
import {
  buildOppositionScoutReport,
  createInitialBoard,
} from '../engine/fmSystems';
import { EXPRESS_MATCH_TOKEN_COST, getNextLeagueFixtureWaitMs } from '../engine/franchise';
import { computeStandings } from '../engine/league';
import type { SponsorContractStyle } from '../types/game';
import type { NavTab } from '../components/layout/BottomNav';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { SportPills } from '../components/shared/SportPills';
import { formatCountdown, formatCurrency } from '../utils/format';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

type HqTab = 'overview' | 'inbox' | 'operations' | 'dynasty';

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    franchise,
    now,
    setActiveSport,
    setTactic,
    claimSponsor,
    claimDailyLogin,
    claimQuest,
    markInboxRead,
    claimBoardGoal,
    playMatch,
    playScrimmage,
    hireOrUpgradeStaff,
    upgradeLegacyMonument,
    claimLegendCycle,
    setTicketTier,
    setSponsorStyle,
    unlockSport,
    advanceSeason,
    openMatchReplay,
    triggerRewardedAd,
  } = useGame();

  const [hqTab, setHqTab] = useState<HqTab>('overview');

  if (!franchise) return null;

  const activeDivision = franchise.sports[franchise.activeSportId]!;
  const activeConfig = getSportConfig(franchise.activeSportId);
  const activeStandings = computeStandings(activeDivision);
  const userRank = activeStandings.findIndex((s) => s.isUser) + 1;
  const activeOvr = getLineupAverageRating(activeDivision.roster, activeDivision.starterIds);
  const nextWaitMs = getNextLeagueFixtureWaitMs(franchise, franchise.activeSportId, now);

  const sponsorReady = canClaimSponsor(franchise.sponsor, now);
  const sponsorCountdown = Math.max(0, franchise.sponsor.nextClaimAt - now);
  const nextSponsorTier = SPONSOR_TIERS[franchise.sponsor.tierIndex + 1];

  const lockedSports = SPORT_ORDER.filter((id) => !franchise.unlockedSports.includes(id));
  const dynasty = getDynastyRank(franchise);
  const staff = franchise.staff ?? createInitialStaff();
  const trophies = franchise.trophies ?? [];
  const board = franchise.board ?? createInitialBoard();
  const inbox = franchise.inbox ?? [];
  const unreadCount = inbox.filter((m) => !m.read).length;
  const oppReport = buildOppositionScoutReport(franchise, franchise.activeSportId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SportPills
          unlockedSports={franchise.unlockedSports}
          activeSportId={franchise.activeSportId}
          onSelect={setActiveSport}
        />

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1 text-xs">
          {([
            { id: 'overview', label: 'Matchday HQ', icon: Play },
            { id: 'inbox', label: `Inbox & Board${unreadCount > 0 ? ` (${unreadCount})` : ''}`, icon: Inbox },
            { id: 'operations', label: 'Staff & Finances', icon: Briefcase },
            { id: 'dynasty', label: 'Dynasty', icon: Crown },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setHqTab(t.id);
                  if (t.id === 'inbox' && unreadCount > 0) markInboxRead();
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-bold transition ${
                  hqTab === t.id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* HQ TAB 1: MATCHDAY OVERVIEW */}
      {hqTab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
          <div className="space-y-4">
            {/* Active Division Matchday Hero */}
            <section className="surface-card rounded-2xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: activeConfig.accentColor }}
                    />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Season {activeDivision.season} · Tier {activeDivision.divisionTier} · 1 League Match / Day
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-extrabold uppercase text-white">
                    {activeConfig.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Prep Bonus: <strong className="text-emerald-300">+{activeDivision.prep?.attackBonus ?? 2}% ATT</strong> ·{' '}
                    <strong className="text-sky-300">+{activeDivision.prep?.defenseBonus ?? 2}% DEF</strong> ·{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('roster')}
                      className="underline hover:text-white"
                    >
                      Train & Set Tactics →
                    </button>
                  </p>
                </div>

                <div className="flex items-center gap-2 text-center">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-1.5">
                    <p className="font-mono-num text-lg font-bold text-white">#{userRank || '-'}</p>
                    <p className="text-[10px] uppercase text-slate-400">Rank</p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-1.5">
                    <p className="font-mono-num text-lg font-bold text-sky-400">{activeOvr}</p>
                    <p className="text-[10px] uppercase text-slate-400">OVR</p>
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
                ) : nextWaitMs > 0 ? (
                  <>
                    <div className="flex flex-1 items-center justify-between rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                        <Clock className="h-4 w-4 text-sky-400" />
                        Next Daily League Fixture:
                      </span>
                      <span className="font-mono-num font-bold text-amber-300">
                        {formatCountdown(nextWaitMs)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => playMatch(franchise.activeSportId, true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      <span>Play Early ({EXPRESS_MATCH_TOKEN_COST}T)</span>
                    </button>
                  </>
                ) : (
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
                    <span>3D Live League Match · R{activeDivision.currentRound}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => playScrimmage(franchise.activeSportId)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-bold text-slate-100 hover:bg-slate-800"
                >
                  <Zap className="h-4 w-4 text-emerald-400" />
                  <span>3D Scrimmage</span>
                </button>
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

            {/* FM Opposition Pre-Match Scout Report */}
            {oppReport && (
              <section className="surface-card rounded-2xl border-sky-500/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-sky-400" />
                    <h3 className="font-display text-lg font-bold uppercase text-white">
                      FM Opposition Scout Dossier: {oppReport.opponentName}
                    </h3>
                  </div>
                  <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono-num text-[11px] font-bold text-amber-300">
                    {oppReport.opponentRating} OVR · {oppReport.opponentTactic.toUpperCase()}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{oppReport.keyInsight}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                  <span className="text-[11px] text-slate-400">
                    Recommended Counter:{' '}
                    <strong className="uppercase text-emerald-300">
                      {oppReport.recommendedCounter}
                    </strong>{' '}
                    (Your current: <strong className="uppercase text-white">{activeDivision.tactic}</strong>)
                  </span>
                  <button
                    type="button"
                    onClick={() => setTactic(franchise.activeSportId, oppReport.recommendedCounter)}
                    className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    Apply {oppReport.recommendedCounter.toUpperCase()} Counter
                  </button>
                </div>
              </section>
            )}

            {/* Daily Streak & Daily Objectives */}
            <section className="surface-card rounded-2xl p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Daily Quests · Day {franchise.daily.streak} Streak
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={franchise.daily.loginClaimed}
                  onClick={claimDailyLogin}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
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
                      <div>
                        <p className="font-semibold text-slate-200">{q.title}</p>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                          <span className="font-mono-num text-sky-300">
                            {q.progress}/{q.target}
                          </span>
                          <span>·</span>
                          <span className="font-mono-num text-emerald-300">
                            +{formatCurrency(q.rewardCash, true)}
                          </span>
                          <span className="font-mono-num text-amber-300">+{q.rewardTokens}T</span>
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
                        {q.claimed ? 'Done' : done ? 'Claim' : 'Active'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Dynasty Banner + Sponsor + Expandable 8 Sports */}
          <div className="space-y-4">
            {/* Compact Dynasty Rank Progress Card */}
            <button
              type="button"
              onClick={() => setHqTab('dynasty')}
              className="surface-card block w-full rounded-2xl p-4 text-left transition hover:border-amber-400/50"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 text-amber-400" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Endgame Dynasty Rank · Tier {dynasty.current.tier}/10
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </div>
              <p className={`mt-1 font-display text-2xl font-extrabold uppercase ${dynasty.current.colorClass}`}>
                {dynasty.current.title}
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${dynasty.progressPct}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                Score <strong className="font-mono-num text-white">{dynasty.score}</strong> · {trophies.length} Trophies · {dynasty.current.goalHint}
              </p>
            </button>

            {/* Sponsor Card */}
            <section className="surface-card rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    Principal Club Sponsor
                  </p>
                  <h3 className="font-display text-xl font-bold uppercase text-white">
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
                  <p className="text-[10px] text-slate-400">
                    Win Bonus: +{formatCurrency(franchise.sponsor.winBonus ?? 15_000, true)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <span className="text-[11px] text-slate-400">
                  {nextSponsorTier
                    ? `Next: ${nextSponsorTier.name} (${nextSponsorTier.minPrestige} Prestige)`
                    : 'Max Global Sponsor Tier'}
                </span>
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
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200"
                  >
                    <Tv className="h-3.5 w-3.5" />
                    <span>2× Ad</span>
                  </button>
                  <button
                    id="claim-sponsor-btn"
                    type="button"
                    disabled={!sponsorReady}
                    onClick={claimSponsor}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ${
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
                      <span className="font-mono-num">{formatCountdown(sponsorCountdown)}</span>
                    )}
                  </button>
                </div>
              </div>
            </section>

            {/* Expandable 8 Sports */}
            {lockedSports.length > 0 && (
              <section className="surface-card rounded-2xl p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Expand Divisions ({franchise.unlockedSports.length}/{SPORT_ORDER.length})
                  </h3>
                </div>
                <div className="space-y-2">
                  {lockedSports.slice(0, 4).map((sportId) => {
                    const cfg = getSportConfig(sportId);
                    const check = checkSportUnlock(franchise, sportId, now);
                    const req = cfg.unlockRequirements;
                    return (
                      <div
                        key={sportId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/65 p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cfg.accentColor }}
                            />
                            <span className="truncate text-xs font-bold text-white">{cfg.name}</span>
                          </div>
                          <p className="mt-0.5 font-mono-num text-[10px] text-slate-400">
                            {req.prestige}P · {formatCurrency(req.cost, true)}
                            {req.facilityId && req.facilityLevel
                              ? ` · ${FACILITY_SPECS[req.facilityId].shortName} Lv.${req.facilityLevel}`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!check.canUnlock}
                          onClick={() => unlockSport(sportId)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                            check.canUnlock
                              ? 'bg-emerald-500 text-slate-950'
                              : 'border border-slate-800 bg-slate-900 text-slate-500'
                          }`}
                        >
                          {check.canUnlock ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                          <span>{check.canUnlock ? 'Found' : 'Locked'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* HQ TAB: FM CLUB INBOX & BOARD CONFIDENCE ROOM */}
      {hqTab === 'inbox' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
          <section className="surface-card space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Inbox className="h-4 w-4 text-sky-400" />
                <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                  Manager Inbox
                </h2>
              </div>
              <span className="text-[11px] text-slate-400">{inbox.length} messages</span>
            </div>

            <div className="space-y-2.5">
              {inbox.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                      {msg.sender}
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-500">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-white">{msg.subject}</p>
                  <p className="mt-1 leading-relaxed text-slate-300">{msg.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="surface-card space-y-4 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  Football Manager Board Room
                </p>
                <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                  Board Confidence
                </h3>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span className="font-mono-num text-lg font-extrabold text-emerald-300">
                  {board.confidence}%
                </span>
              </div>
            </div>

            <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full ${
                  board.confidence >= 65
                    ? 'bg-emerald-400'
                    : board.confidence >= 45
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                }`}
                style={{ width: `${board.confidence}%` }}
              />
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Season Club Vision Objectives
              </p>
              {board.objectives.map((obj) => (
                <div
                  key={obj.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/65 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{obj.title}</p>
                    <p className="mt-0.5 font-mono-num text-[11px] text-emerald-300">
                      Grant: +{formatCurrency(obj.rewardCash, true)} · +{obj.rewardPrestige} Prestige
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!obj.completed || obj.claimed}
                    onClick={() => claimBoardGoal(obj.id)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                      obj.claimed
                        ? 'bg-slate-900 text-slate-500'
                        : obj.completed
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    {obj.claimed ? 'Claimed' : obj.completed ? 'Claim Grant' : 'Pending'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* HQ TAB 2: CLUB STAFF, TICKET PRICING & SPONSOR CONTRACT NEGOTIATION */}
      {hqTab === 'operations' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
          {/* Executive Coaching & Front Office Staff */}
          <section className="surface-card space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                  Cross-Sport Technical & Executive Department
                </p>
                <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                  Club Staff Directors
                </h2>
              </div>
              <Users className="h-5 w-5 text-sky-400" />
            </div>

            <div className="space-y-2.5">
              {STAFF_ROLES_ORDER.map((role) => {
                const spec = STAFF_ROLE_SPECS[role];
                const mem = staff[role] ?? { role, level: 0, name: 'Vacant' };
                const nextCost =
                  Math.round((spec.baseHireCost * Math.pow(1.62, mem.level)) / 5000) * 5000;
                const isMax = mem.level >= MAX_STAFF_LEVEL;
                return (
                  <div
                    key={role}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/65 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <UserCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                        <h3 className="text-sm font-bold text-white">{spec.title}</h3>
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
                          {mem.level === 0 ? 'Vacant' : `Lv.${mem.level}/${MAX_STAFF_LEVEL} · ${mem.name}`}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">{spec.effect}</p>
                    </div>

                    <button
                      type="button"
                      disabled={isMax || franchise.treasury < nextCost}
                      onClick={() => hireOrUpgradeStaff(role)}
                      className="shrink-0 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:bg-slate-900 disabled:text-slate-500"
                    >
                      {isMax ? 'Mythic Max' : `${mem.level === 0 ? 'Hire' : 'Promote'} · ${formatCurrency(nextCost, true)}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Ticket Pricing & Sponsor Contract Strategy */}
          <div className="space-y-4">
            <section className="surface-card space-y-3 rounded-2xl p-4">
              <div className="flex items-center gap-2">
                <Ticket className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  Matchday Ticket Strategy
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                Balance packed home atmosphere (+3% home win boost on Low) against peak gate revenue.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'low', title: 'Fan Friendly', desc: '99% Fill · +3% Home Boost · -20% Price' },
                  { id: 'standard', title: 'Balanced', desc: 'Steady attendance & gate revenue' },
                  { id: 'premium', title: 'VIP Pricing', desc: '+28% Price/Seat · Slightly lower fill' },
                ] as const).map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setTicketTier(tier.id)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      (franchise.ticketPriceTier ?? 'standard') === tier.id
                        ? 'border-emerald-400 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-400'
                    }`}
                  >
                    <p className="text-xs font-bold">{tier.title}</p>
                    <p className="mt-1 text-[10px] leading-snug">{tier.desc}</p>
                  </button>
                ))}
              </div>
            </section>

            <section className="surface-card space-y-3 rounded-2xl p-4">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  Sponsor Bonus Contract
                </h3>
              </div>
              <div className="space-y-2">
                {([
                  { id: 'steady', title: 'Steady Safe Deal', desc: 'Guaranteed base payouts + €15k win bonus' },
                  { id: 'performance', title: 'Performance Bonus', desc: 'Balanced payouts + €45k per match win' },
                  { id: 'contender', title: 'Title Contender Deal', desc: 'High-stakes €85k bonus every victory!' },
                ] as { id: SponsorContractStyle; title: string; desc: string }[]).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSponsorStyle(c.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs ${
                      (franchise.sponsor.contractStyle ?? 'steady') === c.id
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300'
                    }`}
                  >
                    <div>
                      <p className="font-bold">{c.title}</p>
                      <p className="text-[11px] text-slate-400">{c.desc}</p>
                    </div>
                    {(franchise.sponsor.contractStyle ?? 'steady') === c.id && (
                      <CheckCircle2 className="h-4 w-4 text-amber-400" />
                    )}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* HQ TAB 3: OMNI-DYNASTY & POST-MAX ETERNAL ENDGAME */}
      {hqTab === 'dynasty' && (() => {
        const hallOfFame = franchise.hallOfFame ?? [];
        const hofAura = getHallOfFameAuraPct(franchise);
        const monumentLvl = franchise.legacyMonumentLevel ?? 0;
        const monumentCost = getLegacyMonumentCost(monumentLvl);
        const legendTrophies = franchise.legendTrophies ?? 0;
        const bankableLegend = Math.max(0, (franchise.pvp?.elo ?? 1000) - 1200);
        const achievements = getEndgameAchievements(franchise);

        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
              {/* Left: Dynasty Overview + Infinite Post-Max Sinks */}
              <div className="space-y-4">
                <section className="surface-card space-y-4 rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                        10-Tier Omni-Dynasty · Tier {dynasty.current.tier}/10
                      </p>
                      <h2 className={`font-display text-3xl font-extrabold uppercase ${dynasty.current.colorClass}`}>
                        {dynasty.current.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-300">
                        8–12 month road to Lv.15 Campus, Lv.8 Staff & all 8 sports — then eternal glory via <strong>Hall of Fame Legends</strong>, <strong>Legacy Monuments</strong>, and <strong>Legends League Trophies</strong>.
                      </p>
                    </div>
                    <div className="rounded-2xl border border-amber-500/35 bg-amber-950/30 px-4 py-2 text-center">
                      <p className="font-mono-num text-2xl font-extrabold text-amber-300">
                        {dynasty.score}
                      </p>
                      <p className="text-[10px] font-bold uppercase text-amber-200/70">Dynasty Pts</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center">
                      <Award className="mx-auto mb-1 h-4 w-4 text-cyan-400" />
                      <p className="font-mono-num text-lg font-bold text-white">{franchise.prestige}</p>
                      <p className="text-[10px] text-slate-400">Club Prestige</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center">
                      <Trophy className="mx-auto mb-1 h-4 w-4 text-amber-400" />
                      <p className="font-mono-num text-lg font-bold text-white">{trophies.length}</p>
                      <p className="text-[10px] text-slate-400">League Titles</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center">
                      <Sparkles className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
                      <p className="font-mono-num text-lg font-bold text-white">+{hofAura}%</p>
                      <p className="text-[10px] text-slate-400">HoF Legacy Aura</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center">
                      <Crown className="mx-auto mb-1 h-4 w-4 text-sky-400" />
                      <p className="font-mono-num text-lg font-bold text-white">{legendTrophies}</p>
                      <p className="text-[10px] text-slate-400">Legend Trophies</p>
                    </div>
                  </div>

                  {/* Two Eternal Post-Max Pillars */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-950/35 to-slate-950 p-3.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-amber-300">
                          <Landmark className="h-4 w-4" />
                          <span className="text-xs font-bold uppercase">Club Legacy Monument</span>
                        </div>
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-200">
                          Tier {monumentLvl} · ∞
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                        Infinite post-max Euro sink. Each tier permanently adds <strong>+150 Prestige</strong> & <strong>+300 Dynasty Pts</strong>.
                      </p>
                      <button
                        type="button"
                        disabled={franchise.treasury < monumentCost}
                        onClick={upgradeLegacyMonument}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        <Landmark className="h-3.5 w-3.5" />
                        <span>Build Tier {monumentLvl + 1} · {formatCurrency(monumentCost, true)}</span>
                      </button>
                    </div>

                    <div className="rounded-xl border border-sky-500/35 bg-gradient-to-br from-sky-950/35 to-slate-950 p-3.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-sky-300">
                          <Crown className="h-4 w-4" />
                          <span className="text-xs font-bold uppercase">Legends League Reset</span>
                        </div>
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-200">
                          ELO {franchise.pvp.elo}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                        Bank PvP ELO above 1,200 into permanent <strong>Legend Trophies</strong> + Euro/Token bounty and start a fresh climb!
                      </p>
                      <button
                        type="button"
                        disabled={bankableLegend < 25}
                        onClick={claimLegendCycle}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        <Crown className="h-3.5 w-3.5" />
                        <span>
                          {bankableLegend >= 25
                            ? `Bank +${bankableLegend} Legend Trophies`
                            : 'Reach 1,225+ ELO to Bank'}
                        </span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* Club Hall of Fame Wall */}
                <section className="surface-card space-y-3 rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Award className="h-5 w-5 text-amber-400" />
                      <div>
                        <h3 className="font-display text-2xl font-bold uppercase text-white">
                          Hall of Fame & Retired Jerseys
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Induct Age 30+ or 85+ OVR icons from any Player Dossier. Each Legend grants +1% permanent match aura (max +10%).
                        </p>
                      </div>
                    </div>
                    <span className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-200">
                      +{hofAura}% Aura
                    </span>
                  </div>

                  {hallOfFame.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
                      No jerseys retired yet. Develop a club icon to <strong>85+ OVR</strong> or honor a <strong>30+ yr veteran</strong> via their Squad Dossier to immortalize them here!
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {hallOfFame.map((leg) => {
                        const cfg = getSportConfig(leg.sportId);
                        return (
                          <div
                            key={leg.id}
                            className="flex items-center gap-3 rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-950/30 to-slate-950 p-2.5"
                          >
                            <AthletePortrait
                              athlete={{
                                id: leg.athleteId,
                                name: leg.name,
                                sportId: leg.sportId,
                                position: leg.position,
                                age: leg.retiredAge,
                                attack: leg.peakOverall,
                                defense: leg.peakOverall,
                                physical: leg.peakOverall,
                                tacticalIQ: leg.peakOverall,
                                overall: leg.peakOverall,
                                potential: leg.peakOverall,
                                wage: 0,
                                morale: 100,
                                marketValue: 0,
                                lastTrainedAt: 0,
                                jerseyNumber: leg.jerseyNumber,
                              }}
                              clubPrimary={franchise.club.primaryColor}
                              clubSecondary={franchise.club.secondaryColor}
                              size="md"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-amber-200">
                                #{leg.jerseyNumber} {leg.name}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {cfg.shortName} · {leg.position} · Retired Age {leg.retiredAge}
                              </p>
                              <p className="mt-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                                Peak {leg.peakOverall} OVR · +1% Club Aura
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>

              {/* Right: Grand Slam Achievements + Trophy Cabinet */}
              <div className="space-y-4">
                <section className="surface-card space-y-3 rounded-2xl p-5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-emerald-400" />
                    <h3 className="font-display text-2xl font-bold uppercase text-white">
                      Grand Slam Milestones
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {achievements.map((ach) => {
                      const pct = Math.min(100, Math.round((ach.current / ach.target) * 100));
                      return (
                        <div
                          key={ach.id}
                          className={`rounded-xl border p-3 text-xs ${
                            ach.completed
                              ? 'border-emerald-500/45 bg-emerald-950/25'
                              : 'border-slate-800 bg-slate-950/65'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-bold ${ach.completed ? 'text-emerald-300' : 'text-white'}`}>
                              {ach.title}
                            </span>
                            <span className="font-mono-num text-[10px] font-bold text-slate-300">
                              {ach.completed ? 'UNLOCKED' : `${ach.current}/${ach.target}`}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-400">{ach.description}</p>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full ${ach.completed ? 'bg-emerald-400' : 'bg-sky-400'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="surface-card rounded-2xl p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <Trophy className="h-5 w-5 text-amber-400" />
                    <h3 className="font-display text-2xl font-bold uppercase text-white">
                      Club Trophy Cabinet
                    </h3>
                  </div>
                  {trophies.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
                      Finish <strong>#1</strong> in any sport’s 22-round Monthly League Season to place your first golden trophy here (+350 Dynasty Pts each!).
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {trophies.map((tr) => (
                        <div
                          key={tr.id}
                          className="flex items-center justify-between rounded-xl border border-amber-500/35 bg-amber-950/20 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <Trophy className="h-4 w-4 text-amber-400" />
                            <div>
                              <p className="font-bold text-amber-200">{tr.title}</p>
                              <p className="text-[10px] text-slate-400">Season {tr.season}</p>
                            </div>
                          </div>
                          <span className="font-mono-num text-[11px] font-bold text-amber-300">+350 Pts</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
