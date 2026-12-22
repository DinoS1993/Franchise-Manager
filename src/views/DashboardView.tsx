import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Eye,
  Flame,
  Gift,
  Globe2,
  Inbox,
  Landmark,
  Layers,
  Lock,
  Palette,
  Play,
  ShieldCheck,
  Sparkles,
  Swords,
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
import { computeAchievementsWithRarity } from '../engine/achievements';
import { getLineupAverageRating } from '../engine/athlete';
import {
  createInitialStaff,
  getDynastyRank,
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
import { computeStandings, getDivisionTierMeta } from '../engine/league';
import { canPlayFreeDrawFrenzy } from '../engine/miniEvent';
import { createInitialClubRecords } from '../engine/seasonLifecycle';
import type { SponsorContractStyle } from '../types/game';
import type { NavTab } from '../components/layout/BottomNav';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { ClubShield } from '../components/shared/ClubShield';
import { DrawFrenzyModal } from '../components/shared/DrawFrenzyModal';
import { KitDesignerPanel } from '../components/shared/KitDesignerPanel';
import { ManagerDilemmaCard } from '../components/shared/ManagerDilemmaCard';
import { MatchOddsBar } from '../components/shared/MatchOddsBar';
import { PagerBar, useCompactLandscape, usePagination } from '../components/shared/PagerBar';
import { SportPills } from '../components/shared/SportPills';
import { TrophyAndAchievementsPanel } from '../components/shared/TrophyAndAchievementsPanel';
import { formatCountdown, formatCurrency } from '../utils/format';
import { getSportVenueBackdrop } from '../utils/venueArt';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

type HqTab = 'overview' | 'quests' | 'expand' | 'inbox' | 'operations' | 'dynasty';
type OpsSubPage = 'staff' | 'commercial' | 'kits';
type DynastySubPage = 'museum' | 'rank' | 'records';
type InboxSubPage = 'mail' | 'board' | 'dilemma';

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    franchise,
    user,
    onlineClubs,
    now,
    setActiveSport,
    setTactic,
    claimSponsor,
    claimDailyLogin,
    claimQuest,
    claimAchievement,
    resolveDilemma,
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
    collectDrawFrenzy,
    saveClubKits,
  } = useGame();

  const compact = useCompactLandscape();
  const [hqTab, setHqTab] = useState<HqTab>('overview');
  const [opsSubPage, setOpsSubPage] = useState<OpsSubPage>('staff');
  const [dynastySubPage, setDynastySubPage] = useState<DynastySubPage>('museum');
  const [inboxSubPage, setInboxSubPage] = useState<InboxSubPage>('mail');
  const [drawFrenzyOpen, setDrawFrenzyOpen] = useState(false);

  const questsList = franchise?.daily?.quests ?? [];
  const lockedSports = franchise
    ? SPORT_ORDER.filter((id) => !franchise.unlockedSports.includes(id))
    : [];
  const inbox = franchise?.inbox ?? [];
  const board = franchise?.board ?? createInitialBoard();
  const hallOfFame = franchise?.hallOfFame ?? [];

  const questsPager = usePagination(questsList, compact ? 3 : 4);
  const expandPager = usePagination(lockedSports, compact ? 4 : 6);
  const inboxPager = usePagination(inbox, compact ? 2 : 4);
  const boardPager = usePagination(board.objectives, compact ? 3 : 4);
  const staffPager = usePagination(STAFF_ROLES_ORDER, compact ? 3 : 5);
  const hofPager = usePagination(hallOfFame, compact ? 4 : 6);

  if (!franchise) return null;

  const activeDivision = franchise.sports[franchise.activeSportId]!;
  const activeConfig = getSportConfig(franchise.activeSportId);
  const activeTierMeta = getDivisionTierMeta(activeDivision.divisionTier);
  const activeStandings = computeStandings(activeDivision);
  const userRank = activeStandings.findIndex((s) => s.isUser) + 1;
  const activeOvr = getLineupAverageRating(activeDivision.roster, activeDivision.starterIds);
  const nextWaitMs = getNextLeagueFixtureWaitMs(franchise, franchise.activeSportId, now);
  const totalRounds = Math.max(1, (activeDivision.teams.length - 1) * 2);

  const sponsorReady = canClaimSponsor(franchise.sponsor, now);
  const sponsorCountdown = Math.max(0, franchise.sponsor.nextClaimAt - now);
  const nextSponsorTier = SPONSOR_TIERS[franchise.sponsor.tierIndex + 1];

  const unlockableReadyCount = lockedSports.filter(
    (id) => checkSportUnlock(franchise, id, now).canUnlock
  ).length;

  const dynasty = getDynastyRank(franchise);
  const staff = franchise.staff ?? createInitialStaff();
  const trophies = franchise.trophies ?? [];
  const unreadCount = inbox.filter((m) => !m.read).length;
  const oppReport = buildOppositionScoutReport(franchise, franchise.activeSportId);
  const venueBackdrop = getSportVenueBackdrop(franchise.activeSportId);

  const claimableQuestsCount = franchise.daily.quests.filter(
    (q) => !q.claimed && q.progress >= q.target
  ).length;
  const claimableAchievementsCount = computeAchievementsWithRarity(
    franchise,
    onlineClubs,
    user?.uid
  ).meta.claimableCount;

  const starCaptain = [...activeDivision.roster].sort((a, b) => b.overall - a.overall)[0];
  const frenzyFree = canPlayFreeDrawFrenzy(franchise, now);

  // -------------------------------------------------------------------------
  // ZERO-SCROLL LANDSCAPE CINEMATIC HERO LOBBY
  // -------------------------------------------------------------------------
  if (hqTab === 'overview') {
    return (
      <div className="relative flex h-full min-h-0 flex-col justify-between overflow-hidden rounded-2xl border border-sky-400/20 bg-[#060B16] shadow-[0_16px_50px_rgba(0,0,0,0.7)]">
        {/* Full-Bleed Floodlit Stadium / Arena Stage */}
        <img
          src={venueBackdrop.imageUrl}
          alt={venueBackdrop.venueLabel}
          style={{ filter: venueBackdrop.filterCss }}
          className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-50"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${franchise.club.primaryColor}30 0%, rgba(6,11,22,0.72) 52%, rgba(5,9,18,0.96) 100%)`,
          }}
        />

        {/* TOP LOBBY STRIP: Active Sport Switcher + Live Division Standing Pill */}
        <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-3 pt-2 sm:px-4">
          <div className="min-w-0 flex-1">
            <SportPills
              unlockedSports={franchise.unlockedSports}
              activeSportId={franchise.activeSportId}
              onSelect={setActiveSport}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[11px] backdrop-blur-md">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: activeConfig.accentColor }}
            />
            <span className="font-bold text-white" title={`${activeTierMeta.name} (Tier ${activeTierMeta.tier})`}>
              {`S${activeDivision.season} · ${activeTierMeta.shortName}`}
            </span>
            <span className="text-slate-600">|</span>
            <span className="font-mono-num font-bold text-amber-300">
              {`#${userRank || '-'}`}
            </span>
            <span className="text-slate-600">|</span>
            <span className="font-mono-num font-bold text-sky-300">{`OVR ${activeOvr}`}</span>
          </div>
        </div>

        {/* MAIN 3-ZONE LANDSCAPE LOBBY COMPOSITION (Always Horizontal!) */}
        <div className="relative z-10 grid min-h-0 flex-1 grid-cols-[175px_1fr_230px] items-center gap-3 overflow-hidden px-3 py-1.5 lg:grid-cols-[205px_1fr_285px] sm:px-4">
          {/* LEFT COMPACT EVENT & FEATURE RAIL */}
          <div className="grid grid-cols-1 gap-1.5">
            {/* Daily Login Gift + Quests paired cleanly if compact */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => (franchise.daily.loginClaimed ? setHqTab('quests') : claimDailyLogin())}
                className={`relative flex flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 text-center transition backdrop-blur-md ${
                  !franchise.daily.loginClaimed
                    ? 'border-amber-400/80 bg-gradient-to-b from-amber-500/25 to-orange-500/15'
                    : 'border-white/10 bg-slate-950/75 hover:border-sky-400/40'
                }`}
              >
                <Gift className="h-3.5 w-3.5 text-amber-300" />
                <span className="mt-0.5 truncate text-[10px] font-extrabold uppercase text-white">
                  {franchise.daily.loginClaimed ? `Day ${franchise.daily.streak}` : 'Gift!'}
                </span>
                {!franchise.daily.loginClaimed && (
                  <span className="absolute -right-1 -top-1 h-2 w-2 animate-ping rounded-full bg-amber-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setHqTab('quests')}
                className="relative flex flex-col items-center justify-center rounded-xl border border-white/10 bg-slate-950/75 px-1.5 py-1.5 text-center backdrop-blur-md transition hover:border-emerald-400/50"
              >
                <Flame className="h-3.5 w-3.5 text-emerald-300" />
                <span className="mt-0.5 truncate text-[10px] font-extrabold uppercase text-white">
                  Quests
                </span>
                {claimableQuestsCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[8px] font-black text-slate-950">
                    {claimableQuestsCount}
                  </span>
                )}
              </button>
            </div>

            {/* Draw Frenzy */}
            <button
              type="button"
              onClick={() => setDrawFrenzyOpen(true)}
              className={`relative flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left backdrop-blur-md transition ${
                frenzyFree
                  ? 'border-amber-400/80 bg-gradient-to-r from-amber-500/25 via-rose-500/15 to-slate-950/85 hover:border-amber-300'
                  : 'border-white/10 bg-slate-950/75 hover:border-amber-400/50'
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase text-amber-100">
                  Draw Frenzy
                </p>
                <p className="truncate text-[9px] text-amber-200/80">
                  {frenzyFree ? 'FREE Run Ready!' : '8-Round Vault'}
                </p>
              </div>
              {frenzyFree && (
                <span className="absolute -right-1 -top-1 h-2 w-2 animate-ping rounded-full bg-amber-400" />
              )}
            </button>

            {/* Inbox & Board */}
            <button
              type="button"
              onClick={() => {
                setInboxSubPage(franchise.activeDilemma ? 'dilemma' : 'mail');
                setHqTab('inbox');
                if (unreadCount > 0) markInboxRead();
              }}
              className={`relative flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left backdrop-blur-md transition ${
                franchise.activeDilemma
                  ? 'border-amber-400/80 bg-gradient-to-r from-amber-500/20 to-sky-950/80 hover:border-amber-300'
                  : 'border-white/10 bg-slate-950/75 hover:border-sky-400/50'
              }`}
            >
              <Inbox className="h-4 w-4 shrink-0 text-sky-300" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase text-white">
                  {franchise.activeDilemma ? 'Press & Decision!' : 'Inbox & Board'}
                </p>
                <p className="truncate text-[9px] text-slate-400">
                  {franchise.activeDilemma ? 'Action Required' : `Confidence ${board.confidence}%`}
                </p>
              </div>
              {(unreadCount > 0 || franchise.activeDilemma) && (
                <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[8px] font-black text-white">
                  {unreadCount + (franchise.activeDilemma ? 1 : 0)}
                </span>
              )}
            </button>

            {/* Staff & Ops */}
            <button
              type="button"
              onClick={() => setHqTab('operations')}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/75 px-2.5 py-1.5 text-left backdrop-blur-md transition hover:border-cyan-400/50"
            >
              <Briefcase className="h-4 w-4 shrink-0 text-cyan-300" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase text-white">
                  Staff &amp; Ops
                </p>
                <p className="truncate text-[9px] text-slate-400">Directors · Kits</p>
              </div>
            </button>

            {/* Dynasty & Museum */}
            <button
              type="button"
              onClick={() => setHqTab('dynasty')}
              className={`relative flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left backdrop-blur-md transition ${
                claimableAchievementsCount > 0
                  ? 'border-amber-400/80 bg-gradient-to-r from-amber-500/20 to-slate-950/85'
                  : 'border-amber-400/30 bg-slate-950/75 hover:border-amber-400/70'
              }`}
            >
              <Crown className="h-4 w-4 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase text-amber-200">
                  {`Dynasty · T${dynasty.current.tier}`}
                </p>
                <p className="truncate text-[9px] text-slate-400">Trophies · Records</p>
              </div>
              {claimableAchievementsCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[8px] font-black text-slate-950">
                  {claimableAchievementsCount}
                </span>
              )}
            </button>

            {/* Expand Sports */}
            {lockedSports.length > 0 && (
              <button
                type="button"
                onClick={() => setHqTab('expand')}
                className="relative flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/75 px-2.5 py-1.5 text-left backdrop-blur-md transition hover:border-emerald-400/50"
              >
                <Layers className="h-4 w-4 shrink-0 text-indigo-300" />
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-extrabold uppercase text-white">
                    {`Sports (${franchise.unlockedSports.length}/8)`}
                  </p>
                  <p className="truncate text-[9px] text-slate-400">
                    {unlockableReadyCount > 0 ? `${unlockableReadyCount} ready!` : 'Expand Club'}
                  </p>
                </div>
                {unlockableReadyCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[8px] font-black text-slate-950">
                    {unlockableReadyCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* CENTER HERO SPOTLIGHT: Club Crest + Star Captain + Sponsor + Match Odds */}
          <div className="flex min-w-0 flex-col items-center justify-center text-center">
            <div className="flex items-center gap-3">
              <ClubShield
                shortCode={franchise.club.shortCode}
                primaryColor={franchise.club.primaryColor}
                secondaryColor={franchise.club.secondaryColor}
                crest={franchise.club.crest}
                size={compact ? 'md' : 'lg'}
              />
              {starCaptain && (
                <button
                  type="button"
                  onClick={() => onNavigate('roster')}
                  className="group relative transition-transform hover:scale-105"
                  title="Inspect Squad & Tactics"
                >
                  <AthletePortrait
                    athlete={starCaptain}
                    clubPrimary={franchise.club.primaryColor}
                    clubSecondary={franchise.club.secondaryColor}
                    size={compact ? 'md' : 'lg'}
                  />
                  <span
                    data-i18n-ignore="true"
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-400/70 bg-slate-950/95 px-2 py-0.5 font-mono-num text-[9px] font-extrabold text-amber-300 shadow"
                  >
                    ★ {starCaptain.overall} · {starCaptain.name.split(' ').slice(-1)[0]}
                  </span>
                </button>
              )}
            </div>

            <div className="mt-2.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">
                {`${activeConfig.name} · +${activeDivision.prep?.attackBonus ?? 2}% ATT / +${activeDivision.prep?.defenseBonus ?? 2}% DEF`}
              </p>
              <h2
                data-i18n-ignore="true"
                className="font-display text-2xl font-extrabold uppercase leading-tight tracking-wide text-white drop-shadow sm:text-3xl"
              >
                {franchise.club.name}
              </h2>
            </div>

            {/* Compact Sponsor Quick-Claim Bar */}
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-3 py-1 text-[10px] backdrop-blur-md">
              <span data-i18n-ignore="true" className="font-bold text-amber-300">
                {franchise.sponsor.name}
              </span>
              <span className="text-slate-600">•</span>
              <span data-i18n-ignore="true" className="font-mono-num font-bold text-emerald-300">
                +{formatCurrency(franchise.sponsor.payoutPerClaim, true)}
              </span>
              <button
                id="claim-sponsor-btn"
                type="button"
                disabled={!sponsorReady}
                onClick={claimSponsor}
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                  sponsorReady
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {sponsorReady ? 'Claim' : formatCountdown(sponsorCountdown)}
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerRewardedAd(
                    'sponsor_double',
                    '2× Sponsor Broadcast Bonus',
                    `+${formatCurrency(franchise.sponsor.payoutPerClaim, true)}`
                  )
                }
                className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30"
              >
                <Tv className="h-3 w-3" />
                <span>2× Ad</span>
              </button>
            </div>

            {/* Compact Pre-Match Opposition Scout & Live Win Probability Strip */}
            {oppReport && !activeDivision.pendingSeasonSummary && (
              <div className="mt-2 w-full max-w-md space-y-1.5 rounded-xl border border-sky-400/25 bg-slate-950/85 px-3 py-2 text-left text-[10px] backdrop-blur-md">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-sky-300">
                      <Eye className="h-3 w-3 shrink-0" />
                      <span className="truncate font-bold">
                        {`${oppReport.userIsHome ? 'HOME' : 'AWAY'} vs ${oppReport.opponentName} (${oppReport.opponentRating})`}
                      </span>
                    </div>
                    <p className="truncate text-[9px] text-slate-400">
                      {oppReport.opponentStyleLabel} · Counter:{' '}
                      <strong className="text-emerald-300">{oppReport.recommendedCounter.toUpperCase()}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTactic(franchise.activeSportId, oppReport.recommendedCounter)}
                    disabled={(activeDivision.detailedTactics?.mentality ?? activeDivision.tactic) === oppReport.recommendedCounter}
                    className={`shrink-0 rounded-lg px-2 py-1 text-[9px] font-extrabold uppercase transition ${
                      (activeDivision.detailedTactics?.mentality ?? activeDivision.tactic) === oppReport.recommendedCounter
                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35'
                        : 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/60 hover:bg-emerald-500/35'
                    }`}
                  >
                    {(activeDivision.detailedTactics?.mentality ?? activeDivision.tactic) === oppReport.recommendedCounter
                      ? 'Counter Ready'
                      : 'Apply Counter'}
                  </button>
                </div>
                <MatchOddsBar
                  prediction={oppReport.prediction}
                  compact
                  userLabel="Win"
                  oppLabel="Loss"
                />
              </div>
            )}
          </div>

          {/* RIGHT-SIDE SLANTED PRIMARY ACTION RAIL */}
          <div className="flex flex-col gap-2">
            {activeDivision.pendingSeasonSummary ? (
              <button
                type="button"
                onClick={() => advanceSeason(franchise.activeSportId)}
                className="group relative -skew-x-6 overflow-hidden rounded-2xl border-2 border-emerald-300/80 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 px-4 py-3 text-left shadow-[0_8px_28px_rgba(16,185,129,0.4)] transition hover:scale-[1.02]"
              >
                <div className="skew-x-6 flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-950/80">
                      {`Season ${activeDivision.season} Complete!`}
                    </p>
                    <p className="font-display text-xl font-black uppercase text-slate-950">
                      {`Claim Trophy & S${activeDivision.season + 1}`}
                    </p>
                  </div>
                  <Sparkles className="h-6 w-6 text-slate-950" />
                </div>
              </button>
            ) : nextWaitMs > 0 ? (
              <div className="space-y-1.5">
                <div className="-skew-x-6 rounded-xl border border-sky-400/35 bg-slate-950/85 px-3 py-1.5 backdrop-blur-md">
                  <div className="skew-x-6 flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-300">
                      <Clock className="h-3.5 w-3.5 text-sky-400" />
                      <span>{`R${activeDivision.currentRound}/${totalRounds}`}</span>
                    </span>
                    <span className="font-mono-num text-xs font-black text-amber-300">
                      {formatCountdown(nextWaitMs)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => playMatch(franchise.activeSportId, true)}
                  className="group relative w-full -skew-x-6 overflow-hidden rounded-2xl border-2 border-amber-300/90 bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 px-4 py-2.5 text-left shadow-[0_8px_24px_rgba(245,158,11,0.4)] transition hover:scale-[1.02]"
                >
                  <div className="skew-x-6 flex items-center justify-between">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-widest text-slate-950/75">
                        {`Express · ${EXPRESS_MATCH_TOKEN_COST} Tokens`}
                      </p>
                      <p className="font-display text-xl font-black uppercase text-slate-950">
                        Play Match Now
                      </p>
                    </div>
                    <Coins className="h-6 w-6 text-slate-950" />
                  </div>
                </button>
              </div>
            ) : (
              <button
                id="play-active-match-btn"
                type="button"
                onClick={() => playMatch(franchise.activeSportId)}
                className="group relative -skew-x-6 overflow-hidden rounded-2xl border-2 border-amber-200/90 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-500 px-4 py-3 text-left shadow-[0_10px_30px_rgba(245,158,11,0.45)] transition hover:scale-[1.02] active:scale-[0.99]"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent" />
                <div className="skew-x-6 flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-950/80">
                      {`${activeConfig.shortName} · Round ${activeDivision.currentRound}/${totalRounds}`}
                    </p>
                    <p className="font-display text-2xl font-black uppercase leading-none tracking-wide text-slate-950">
                      Play Match
                    </p>
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/20 text-slate-950">
                    <Play className="h-5 w-5 fill-current" />
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('pvp')}
              className="group relative -skew-x-6 overflow-hidden rounded-xl border border-sky-400/60 bg-gradient-to-r from-sky-600/85 via-blue-600/80 to-indigo-700/85 px-4 py-2 text-left shadow-[0_6px_22px_rgba(14,165,233,0.3)] transition hover:scale-[1.02]"
            >
              <div className="skew-x-6 flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-sky-200">
                    {`Ranked Ladder · ELO ${franchise.pvp.elo}`}
                  </p>
                  <p className="font-display text-lg font-extrabold uppercase text-white">
                    Online PvP Arena
                  </p>
                </div>
                <Globe2 className="h-5 w-5 text-sky-200" />
              </div>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => playScrimmage(franchise.activeSportId)}
                className="-skew-x-6 rounded-xl border border-emerald-400/45 bg-slate-950/80 px-2.5 py-2 text-left backdrop-blur-md transition hover:border-emerald-400"
              >
                <div className="skew-x-6">
                  <div className="flex items-center gap-1 text-emerald-300">
                    <Zap className="h-3 w-3" />
                    <span className="text-[9px] font-extrabold uppercase">0 Energy</span>
                  </div>
                  <p className="font-display text-sm font-extrabold uppercase text-white">
                    Scrimmage
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('roster')}
                className="-skew-x-6 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-2 text-left backdrop-blur-md transition hover:border-sky-400/60"
              >
                <div className="skew-x-6">
                  <div className="flex items-center gap-1 text-sky-300">
                    <Swords className="h-3 w-3" />
                    <span className="text-[9px] font-extrabold uppercase">Tactics</span>
                  </div>
                  <p className="font-display text-sm font-extrabold uppercase text-white">
                    Squad Prep
                  </p>
                </div>
              </button>
            </div>

            {activeDivision.lastMatchResult && (
              <button
                type="button"
                onClick={() => openMatchReplay(activeDivision.lastMatchResult!)}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/75 px-3 py-1.5 text-[10px] text-slate-300 backdrop-blur-md hover:border-sky-400/50 hover:text-white"
              >
                <span className="truncate">
                  <span>Last:</span>{' '}
                  <span data-i18n-ignore="true">
                    {activeDivision.lastMatchResult.homeTeamName}{' '}
                    <strong className="font-mono-num text-white">
                      {activeDivision.lastMatchResult.homeScore}–{activeDivision.lastMatchResult.awayScore}
                    </strong>{' '}
                    {activeDivision.lastMatchResult.awayTeamName}
                  </span>
                </span>
                <span className="ml-1.5 shrink-0 font-bold text-sky-400">Replay</span>
              </button>
            )}
          </div>
        </div>

        {drawFrenzyOpen && (
          <DrawFrenzyModal
            franchise={franchise}
            now={now}
            onCollect={collectDrawFrenzy}
            onClose={() => setDrawFrenzyOpen(false)}
          />
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // ZERO-SCROLL LANDSCAPE SUB-ROOMS
  // -------------------------------------------------------------------------
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* Slim Sub-Room Header Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-1.5 backdrop-blur-md">
        <button
          type="button"
          onClick={() => setHqTab('overview')}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-500 px-3 py-1 text-[11px] font-extrabold uppercase text-slate-950 hover:bg-sky-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Lobby</span>
        </button>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px]">
          {([
            { id: 'quests', label: 'Daily Quests', icon: Flame },
            { id: 'inbox', label: `Inbox & Board${unreadCount > 0 ? ` (${unreadCount})` : ''}`, icon: Inbox },
            { id: 'operations', label: 'Staff & Ops', icon: Briefcase },
            { id: 'dynasty', label: 'Dynasty & HoF', icon: Crown },
            ...(lockedSports.length > 0 ? [{ id: 'expand' as const, label: `Expand (${franchise.unlockedSports.length}/8)`, icon: Layers }] : []),
          ]).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                data-sfx="tab"
                onClick={() => {
                  setHqTab(t.id);
                  if (t.id === 'inbox' && unreadCount > 0) markInboxRead();
                }}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition ${
                  hqTab === t.id ? 'bg-slate-800 text-sky-300 ring-1 ring-sky-400/50' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-ROOM: DAILY QUESTS & SPONSOR */}
      {hqTab === 'quests' && (
        <div className="grid min-h-0 flex-1 grid-cols-[1.3fr_1fr] gap-3 overflow-hidden">
          <section className="surface-card flex min-h-0 flex-col justify-between overflow-hidden rounded-2xl p-3.5">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-lg font-extrabold uppercase text-white">
                  Daily Missions &amp; Login Streak
                </h2>
              </div>
              <button
                type="button"
                disabled={franchise.daily.loginClaimed}
                onClick={claimDailyLogin}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                  franchise.daily.loginClaimed
                    ? 'border border-slate-800 bg-slate-900 text-slate-500'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                <Gift className="h-3.5 w-3.5" />
                <span>
                  {franchise.daily.loginClaimed
                    ? `Day ${franchise.daily.streak} Claimed`
                    : `Claim Day ${franchise.daily.streak} Gift`}
                </span>
              </button>
            </div>

            <div className="my-2 flex-1 space-y-2 overflow-hidden">
              {questsPager.pageItems.map((q) => {
                const done = q.progress >= q.target;
                return (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-100">{q.title}</p>
                      <p className="font-mono-num text-[10px] text-slate-400">
                        {Math.min(q.progress, q.target)}/{q.target} · +{formatCurrency(q.rewardCash, true)} · +{q.rewardTokens}T · +80 XP
                      </p>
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

            <PagerBar
              page={questsPager.page}
              totalPages={questsPager.totalPages}
              onChange={questsPager.setPage}
              compact
            />
          </section>

          <section className="surface-card flex flex-col justify-between overflow-hidden rounded-2xl p-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Principal Club Sponsor
              </p>
              <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                {franchise.sponsor.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {SPONSOR_TIERS[franchise.sponsor.tierIndex]?.tagline}
              </p>
              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                <p className="font-mono-num text-xl font-extrabold text-emerald-300">
                  +{formatCurrency(franchise.sponsor.payoutPerClaim, true)} / Claim
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Win Bonus: +{formatCurrency(franchise.sponsor.winBonus ?? 15_000, true)} ·{' '}
                  {nextSponsorTier
                    ? `Next: ${nextSponsorTier.name} (${nextSponsorTier.minPrestige}P)`
                    : 'Max Global Sponsor'}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={!sponsorReady}
                onClick={claimSponsor}
                className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                  sponsorReady
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'border border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                {sponsorReady ? 'Claim Sponsor Payout' : `Ready in ${formatCountdown(sponsorCountdown)}`}
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerRewardedAd(
                    'sponsor_double',
                    '2× Sponsor Broadcast Bonus',
                    `+${formatCurrency(franchise.sponsor.payoutPerClaim, true)}`
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200"
              >
                <Tv className="h-3.5 w-3.5" />
                <span>2× Ad</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SUB-ROOM: EXPAND TO ALL 8 SPORTS (Paginated Zero-Scroll Grid) */}
      {hqTab === 'expand' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-3.5">
          <div className="flex shrink-0 items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                Multi-Sport Expansion ({franchise.unlockedSports.length}/{SPORT_ORDER.length} Active)
              </p>
              <h2 className="font-display text-xl font-extrabold uppercase text-white">
                Found New Sport Divisions
              </h2>
            </div>
            <PagerBar
              page={expandPager.page}
              totalPages={expandPager.totalPages}
              onChange={expandPager.setPage}
              compact
            />
          </div>

          <div className="my-2 grid min-h-0 flex-1 grid-cols-2 gap-2.5 overflow-hidden lg:grid-cols-3">
            {expandPager.pageItems.map((sportId) => {
              const cfg = getSportConfig(sportId);
              const check = checkSportUnlock(franchise, sportId, now);
              const req = cfg.unlockRequirements;
              return (
                <div
                  key={sportId}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/75 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cfg.accentColor }} />
                      <h3 className="truncate font-display text-base font-bold uppercase text-white">{cfg.name}</h3>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">{cfg.tagline}</p>
                    <p className="mt-1 font-mono-num text-[10px] text-sky-300">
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
                    className={`mt-2 inline-flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold ${
                      check.canUnlock
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    {check.canUnlock ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    <span>{check.canUnlock ? 'Found Division' : 'Locked'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SUB-ROOM: INBOX, PRESS CONFERENCES & BOARD CONFIDENCE (Sub-Paged!) */}
      {hqTab === 'inbox' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setInboxSubPage('mail')}
                className={`rounded-lg px-3 py-1 font-bold ${
                  inboxSubPage === 'mail' ? 'bg-sky-500 text-slate-950' : 'border border-slate-800 bg-slate-950/70 text-slate-300'
                }`}
              >
                Manager Inbox ({inbox.length})
              </button>
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setInboxSubPage('board')}
                className={`rounded-lg px-3 py-1 font-bold ${
                  inboxSubPage === 'board' ? 'bg-emerald-500 text-slate-950' : 'border border-slate-800 bg-slate-950/70 text-slate-300'
                }`}
              >
                Board Vision ({board.confidence}%)
              </button>
              {franchise.activeDilemma && (
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => setInboxSubPage('dilemma')}
                  className={`rounded-lg px-3 py-1 font-bold ${
                    inboxSubPage === 'dilemma'
                      ? 'bg-amber-400 text-slate-950'
                      : 'border border-amber-400/60 bg-amber-500/20 text-amber-200'
                  }`}
                >
                  Press Decision!
                </button>
              )}
            </div>

            {franchise.dilemmaMatchBuff && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-950/35 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                <Sparkles className="h-3 w-3 text-emerald-400" />
                {franchise.dilemmaMatchBuff.label}
              </span>
            )}
          </div>

          {inboxSubPage === 'dilemma' && franchise.activeDilemma ? (
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
              <div className="w-full max-w-3xl">
                <ManagerDilemmaCard
                  dilemma={franchise.activeDilemma}
                  treasury={franchise.treasury}
                  onResolve={(choiceId) => {
                    resolveDilemma(choiceId);
                    setInboxSubPage('mail');
                  }}
                />
              </div>
            </div>
          ) : inboxSubPage === 'board' ? (
            <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-3.5">
              <div className="flex shrink-0 items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                  <div>
                    <h3 className="font-display text-lg font-extrabold uppercase text-white">
                      Board Confidence · {board.confidence}%
                    </h3>
                  </div>
                </div>
                <div className="h-2.5 w-48 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      board.confidence >= 65 ? 'bg-emerald-400' : board.confidence >= 45 ? 'bg-amber-400' : 'bg-rose-500'
                    }`}
                    style={{ width: `${board.confidence}%` }}
                  />
                </div>
              </div>

              <div className="my-2 grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden sm:grid-cols-2">
                {boardPager.pageItems.map((obj) => (
                  <div
                    key={obj.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/65 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{obj.title}</p>
                      <p className="mt-0.5 font-mono-num text-[10px] text-emerald-300">
                        +{formatCurrency(obj.rewardCash, true)} · +{obj.rewardPrestige} Prestige
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!obj.completed || obj.claimed}
                      onClick={() => claimBoardGoal(obj.id)}
                      className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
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

              <PagerBar page={boardPager.page} totalPages={boardPager.totalPages} onChange={boardPager.setPage} compact />
            </section>
          ) : (
            <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-3.5">
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden sm:grid-cols-2">
                {inboxPager.pageItems.map((msg) => (
                  <div
                    key={msg.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-300">
                          {msg.sender}
                        </span>
                        <span className="font-mono-num text-[9px] text-slate-500">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-white">{msg.subject}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-300">{msg.body}</p>
                    </div>
                  </div>
                ))}
              </div>
              <PagerBar page={inboxPager.page} totalPages={inboxPager.totalPages} onChange={inboxPager.setPage} compact />
            </section>
          )}
        </div>
      )}

      {/* SUB-ROOM: STAFF, COMMERCIAL OPS & KIT STUDIO (3 Dedicated Landscape Sub-Pages!) */}
      {hqTab === 'operations' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setOpsSubPage('staff')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-bold ${
                  opsSubPage === 'staff' ? 'bg-sky-500 text-slate-950' : 'border border-slate-800 bg-slate-950/70 text-slate-300'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Club Staff Directors</span>
              </button>
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setOpsSubPage('commercial')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-bold ${
                  opsSubPage === 'commercial' ? 'bg-emerald-500 text-slate-950' : 'border border-slate-800 bg-slate-950/70 text-slate-300'
                }`}
              >
                <Ticket className="h-3.5 w-3.5" />
                <span>Tickets &amp; Sponsors</span>
              </button>
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setOpsSubPage('kits')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-bold ${
                  opsSubPage === 'kits' ? 'bg-amber-400 text-slate-950' : 'border border-slate-800 bg-slate-950/70 text-slate-300'
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                <span>Kit Designer Studio</span>
              </button>
            </div>
            {opsSubPage === 'staff' && (
              <PagerBar page={staffPager.page} totalPages={staffPager.totalPages} onChange={staffPager.setPage} compact />
            )}
          </div>

          {opsSubPage === 'staff' && (
            <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-3.5">
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden sm:grid-cols-2 lg:grid-cols-3">
                {staffPager.pageItems.map((role) => {
                  const spec = STAFF_ROLE_SPECS[role];
                  const mem = staff[role] ?? { role, level: 0, name: 'Vacant' };
                  const nextCost =
                    Math.round((spec.baseHireCost * Math.pow(1.62, mem.level)) / 5000) * 5000;
                  const isMax = mem.level >= MAX_STAFF_LEVEL;
                  return (
                    <div
                      key={role}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <UserCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                          <h3 className="truncate text-xs font-bold text-white">{spec.title}</h3>
                        </div>
                        <span className="mt-1 inline-block rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
                          {mem.level === 0 ? 'Vacant' : `Lv.${mem.level}/${MAX_STAFF_LEVEL} · ${mem.name}`}
                        </span>
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{spec.effect}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isMax || franchise.treasury < nextCost}
                        onClick={() => hireOrUpgradeStaff(role)}
                        className="mt-2 w-full rounded-lg bg-sky-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400 disabled:bg-slate-900 disabled:text-slate-500"
                      >
                        {isMax ? 'Mythic Max' : `${mem.level === 0 ? 'Hire' : 'Promote'} · ${formatCurrency(nextCost, true)}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {opsSubPage === 'commercial' && (
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-hidden">
              <section className="surface-card flex flex-col justify-between rounded-2xl p-3.5">
                <div className="flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-emerald-400" />
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Matchday Ticket Strategy
                  </h3>
                </div>
                <div className="mt-2 grid flex-1 grid-cols-1 gap-2">
                  {([
                    { id: 'low', title: 'Fan Friendly', desc: '99% Fill · +3% Home Boost' },
                    { id: 'standard', title: 'Balanced', desc: 'Steady attendance & revenue' },
                    { id: 'premium', title: 'VIP Pricing', desc: '+28% Price/Seat · Peak cash' },
                  ] as const).map((tier) => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setTicketTier(tier.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                        (franchise.ticketPriceTier ?? 'standard') === tier.id
                          ? 'border-emerald-400 bg-emerald-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold">{tier.title}</p>
                        <p className="text-[10px]">{tier.desc}</p>
                      </div>
                      {(franchise.ticketPriceTier ?? 'standard') === tier.id && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      )}
                    </button>
                  ))}
                </div>
              </section>

              <section className="surface-card flex flex-col justify-between rounded-2xl p-3.5">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    Sponsor Bonus Contract
                  </h3>
                </div>
                <div className="mt-2 grid flex-1 grid-cols-1 gap-2">
                  {([
                    { id: 'steady', title: 'Steady Safe Deal', desc: 'Guaranteed base payouts + €15k win bonus' },
                    { id: 'performance', title: 'Performance Bonus', desc: 'Balanced payouts + €45k per match win' },
                    { id: 'contender', title: 'Title Contender Deal', desc: 'High-stakes €85k bonus every victory!' },
                  ] as { id: SponsorContractStyle; title: string; desc: string }[]).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSponsorStyle(c.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs ${
                        (franchise.sponsor.contractStyle ?? 'steady') === c.id
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300'
                      }`}
                    >
                      <div>
                        <p className="font-bold">{c.title}</p>
                        <p className="text-[10px] text-slate-400">{c.desc}</p>
                      </div>
                      {(franchise.sponsor.contractStyle ?? 'steady') === c.id && (
                        <CheckCircle2 className="h-4 w-4 text-amber-400" />
                      )}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {opsSubPage === 'kits' && (
            <div className="min-h-0 flex-1 overflow-hidden">
              <KitDesignerPanel club={franchise.club} onSaveKits={saveClubKits} />
            </div>
          )}
        </div>
      )}

      {/* SUB-ROOM: DYNASTY, MUSEUM, RECORDS & HALL OF FAME (3 Dedicated Landscape Sub-Pages!) */}
      {hqTab === 'dynasty' && (() => {
        const hofAura = getHallOfFameAuraPct(franchise);
        const monumentLvl = franchise.legacyMonumentLevel ?? 0;
        const monumentCost = getLegacyMonumentCost(monumentLvl);
        const legendTrophies = franchise.legendTrophies ?? 0;
        const bankableLegend = Math.max(0, (franchise.pvp?.elo ?? 1000) - 1200);
        const records = franchise.clubRecords ?? createInitialClubRecords();

        return (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => setDynastySubPage('museum')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-bold ${
                    dynastySubPage === 'museum' ? 'bg-amber-400 text-slate-950' : 'border border-slate-800 bg-slate-950/70 text-slate-300'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Trophy Museum &amp; Achievements</span>
                </button>
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => setDynastySubPage('rank')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-bold ${
                    dynastySubPage === 'rank' ? 'bg-sky-500 text-slate-950' : 'border border-slate-800 bg-slate-950/70 text-slate-300'
                  }`}
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>Dynasty &amp; Monuments</span>
                </button>
                <button
                  type="button"
                  data-sfx="tab"
                  onClick={() => setDynastySubPage('records')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-bold ${
                    dynastySubPage === 'records' ? 'bg-emerald-500 text-slate-950' : 'border border-slate-800 bg-slate-950/70 text-slate-300'
                  }`}
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>Records &amp; Hall of Fame</span>
                </button>
              </div>
            </div>

            {dynastySubPage === 'museum' && (
              <div className="min-h-0 flex-1 overflow-hidden">
                <TrophyAndAchievementsPanel
                  franchise={franchise}
                  onlineClubs={onlineClubs}
                  currentUid={user?.uid}
                  onClaimAchievement={claimAchievement}
                />
              </div>
            )}

            {dynastySubPage === 'rank' && (
              <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      10-Tier Omni-Dynasty · Tier {dynasty.current.tier}/10
                    </p>
                    <h2 className={`font-display text-2xl font-extrabold uppercase ${dynasty.current.colorClass}`}>
                      {dynasty.current.title}
                    </h2>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5">
                      <p className="font-mono-num text-sm font-bold text-amber-300">{dynasty.score}</p>
                      <p className="text-[9px] text-slate-400">Dynasty Pts</p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5">
                      <p className="font-mono-num text-sm font-bold text-white">{franchise.prestige}</p>
                      <p className="text-[9px] text-slate-400">Prestige</p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5">
                      <p className="font-mono-num text-sm font-bold text-white">{trophies.length}</p>
                      <p className="text-[9px] text-slate-400">Trophies</p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5">
                      <p className="font-mono-num text-sm font-bold text-emerald-300">+{hofAura}%</p>
                      <p className="text-[9px] text-slate-400">HoF Aura</p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid flex-1 grid-cols-2 gap-3">
                  <div className="flex flex-col justify-between rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-950/35 to-slate-950 p-3.5">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-amber-300">
                          <Landmark className="h-4 w-4" /> Club Legacy Monument
                        </span>
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-200">
                          Tier {monumentLvl} · ∞
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-300">
                        Each tier permanently adds <strong>+150 Prestige</strong> &amp; <strong>+300 Dynasty Pts</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={franchise.treasury < monumentCost}
                      onClick={upgradeLegacyMonument}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      <Landmark className="h-3.5 w-3.5" />
                      <span>Build Tier {monumentLvl + 1} · {formatCurrency(monumentCost, true)}</span>
                    </button>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-sky-500/35 bg-gradient-to-br from-sky-950/35 to-slate-950 p-3.5">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-sky-300">
                          <Crown className="h-4 w-4" /> Legends League Reset
                        </span>
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-200">
                          ELO {franchise.pvp.elo} · {legendTrophies} 🏆
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-snug text-slate-300">
                        Bank PvP ELO above 1,200 into permanent <strong>Legend Trophies</strong> + Cash/Token bounty!
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={bankableLegend < 25}
                      onClick={claimLegendCycle}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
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
            )}

            {dynastySubPage === 'records' && (
              <div className="grid min-h-0 flex-1 grid-cols-[1fr_1.25fr] gap-3 overflow-hidden">
                <section className="surface-card flex flex-col justify-between rounded-2xl border border-amber-500/25 p-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-extrabold uppercase text-white">
                      All-Time Club Records Book
                    </h3>
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                      Streak: {records.currentWinStreak}W
                    </span>
                  </div>
                  <div className="mt-2 grid flex-1 grid-cols-2 gap-2">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Biggest Win</p>
                      <p className="mt-0.5 truncate text-xs font-bold text-white" title={records.biggestWinSummary}>
                        {records.biggestWinSummary}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Longest Win Streak</p>
                      <p className="mt-0.5 font-mono-num text-base font-extrabold text-amber-300">
                        {records.longestWinStreak} Matches
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Peak Match Rating</p>
                      <p className="mt-0.5 truncate text-xs font-bold text-sky-300" title={records.highestMatchRatingSummary}>
                        {records.highestMatchRatingSummary}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                      <p className="text-[9px] font-bold uppercase text-slate-400">All-Time Wins / Goals</p>
                      <p className="mt-0.5 font-mono-num text-sm font-extrabold text-emerald-300">
                        {records.totalWins}W · {records.totalGoalsOrPoints.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="surface-card flex min-h-0 flex-col justify-between overflow-hidden rounded-2xl p-3.5">
                  <div className="flex shrink-0 items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Award className="h-4 w-4 text-amber-400" />
                      <h3 className="font-display text-lg font-bold uppercase text-white">
                        Hall of Fame &amp; Retired Jerseys
                      </h3>
                    </div>
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono-num text-[10px] font-bold text-amber-200">
                      +{hofAura}% Aura
                    </span>
                  </div>

                  {hallOfFame.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                      No jerseys retired yet. Induct an Age 30+ veteran or 85+ OVR star via their Squad Dossier!
                    </div>
                  ) : (
                    <>
                      <div className="my-2 grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-hidden">
                        {hofPager.pageItems.map((leg) => {
                          const cfg = getSportConfig(leg.sportId);
                          return (
                            <div
                              key={leg.id}
                              className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-950/30 to-slate-950 p-2"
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
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-amber-200">
                                  #{leg.jerseyNumber} {leg.name}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {cfg.shortName} · {leg.position} · Peak {leg.peakOverall}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <PagerBar page={hofPager.page} totalPages={hofPager.totalPages} onChange={hofPager.setPage} compact />
                    </>
                  )}
                </section>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
