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
import { SportPills } from '../components/shared/SportPills';
import { TrophyAndAchievementsPanel } from '../components/shared/TrophyAndAchievementsPanel';
import { formatCountdown, formatCurrency } from '../utils/format';
import { getSportVenueBackdrop } from '../utils/venueArt';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

type HqTab = 'overview' | 'quests' | 'expand' | 'inbox' | 'operations' | 'dynasty';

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

  const [hqTab, setHqTab] = useState<HqTab>('overview');
  const [drawFrenzyOpen, setDrawFrenzyOpen] = useState(false);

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

  const lockedSports = SPORT_ORDER.filter((id) => !franchise.unlockedSports.includes(id));
  const unlockableReadyCount = lockedSports.filter(
    (id) => checkSportUnlock(franchise, id, now).canUnlock
  ).length;

  const dynasty = getDynastyRank(franchise);
  const staff = franchise.staff ?? createInitialStaff();
  const trophies = franchise.trophies ?? [];
  const board = franchise.board ?? createInitialBoard();
  const inbox = franchise.inbox ?? [];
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

  // -------------------------------------------------------------------------
  // MOBILE LEGENDS: BANG BANG–STYLE FULL-BLEED CINEMATIC HERO LOBBY
  // -------------------------------------------------------------------------
  if (hqTab === 'overview') {
    return (
      <div className="relative flex min-h-[calc(100dvh-146px)] flex-col justify-between overflow-hidden rounded-3xl border border-sky-400/20 bg-[#060B16] shadow-[0_24px_70px_rgba(0,0,0,0.75)]">
        {/* Full-Bleed Photorealistic Floodlit Stadium / Arena Stage */}
        <img
          src={venueBackdrop.imageUrl}
          alt={venueBackdrop.venueLabel}
          style={{ filter: venueBackdrop.filterCss }}
          className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-55"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${franchise.club.primaryColor}30 0%, rgba(6,11,22,0.72) 52%, rgba(5,9,18,0.96) 100%)`,
          }}
        />
        {/* Subtle Esports Diagonal Light Beam Accent */}
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-25 blur-3xl"
          style={{ backgroundColor: franchise.club.primaryColor }}
        />

        {/* TOP LOBBY STRIP: Active Sport Switcher + Live Division Standing Pill */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 sm:px-5">
          <SportPills
            unlockedSports={franchise.unlockedSports}
            activeSportId={franchise.activeSportId}
            onSelect={setActiveSport}
          />

          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/75 px-3 py-1.5 text-xs backdrop-blur-md">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: activeConfig.accentColor }}
            />
            <span className="font-bold text-white" title={`${activeTierMeta.name} (Tier ${activeTierMeta.tier})`}>
              {`S${activeDivision.season} · ${activeTierMeta.shortName} (T${activeTierMeta.tier})`}
            </span>
            <span className="text-slate-600">|</span>
            <span className="font-mono-num font-bold text-amber-300">
              {`Rank #${userRank || '-'}`}
            </span>
            <span className="text-slate-600">|</span>
            <span className="font-mono-num font-bold text-sky-300">{`OVR ${activeOvr}`}</span>
          </div>
        </div>

        {/* MAIN 3-ZONE MLBB LOBBY COMPOSITION */}
        <div className="relative z-10 grid flex-1 grid-cols-1 items-center gap-4 px-4 py-4 lg:grid-cols-[200px_1fr_290px] sm:px-5">
          {/* LEFT MLBB VERTICAL EVENT & FEATURE RAIL */}
          <div className="grid grid-cols-3 gap-2 lg:flex lg:flex-col lg:gap-2">
            {/* Daily Login Gift */}
            <button
              type="button"
              onClick={() => (franchise.daily.loginClaimed ? setHqTab('quests') : claimDailyLogin())}
              className={`group relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition backdrop-blur-md ${
                !franchise.daily.loginClaimed
                  ? 'border-amber-400/80 bg-gradient-to-r from-amber-500/25 to-orange-500/15 shadow-[0_0_20px_rgba(251,191,36,0.22)]'
                  : 'border-white/10 bg-slate-950/70 hover:border-sky-400/40'
              }`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
                <Gift className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase tracking-wide text-white">
                  {franchise.daily.loginClaimed ? `Day ${franchise.daily.streak} Gift` : 'Claim Gift!'}
                </p>
                <p className="truncate text-[10px] text-amber-200/80">
                  {franchise.daily.loginClaimed ? 'Streak Active' : 'Cash + Tokens'}
                </p>
              </div>
              {!franchise.daily.loginClaimed && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 animate-ping rounded-full bg-amber-400" />
              )}
            </button>

            {/* Daily Quests & Events */}
            <button
              type="button"
              onClick={() => setHqTab('quests')}
              className="relative flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-left backdrop-blur-md transition hover:border-emerald-400/50"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                <Flame className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase tracking-wide text-white">
                  Daily Quests
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  {claimableQuestsCount > 0 ? `${claimableQuestsCount} ready to claim!` : 'Pass XP & Tokens'}
                </p>
              </div>
              {claimableQuestsCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[9px] font-black text-slate-950">
                  {claimableQuestsCount}
                </span>
              )}
            </button>

            {/* Daily Draw Frenzy Mini-Event */}
            {(() => {
              const frenzyFree = canPlayFreeDrawFrenzy(franchise, now);
              return (
                <button
                  type="button"
                  onClick={() => setDrawFrenzyOpen(true)}
                  className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left backdrop-blur-md transition ${
                    frenzyFree
                      ? 'border-amber-400/80 bg-gradient-to-r from-amber-500/25 via-rose-500/15 to-slate-950/85 shadow-[0_0_20px_rgba(251,191,36,0.22)] hover:border-amber-300'
                      : 'border-white/10 bg-slate-950/70 hover:border-amber-400/50'
                  }`}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-extrabold uppercase tracking-wide text-amber-100">
                      Draw Frenzy
                    </p>
                    <p className="truncate text-[10px] text-amber-200/80">
                      {frenzyFree ? 'FREE Run Ready!' : '8-Round Vault'}
                    </p>
                  </div>
                  {frenzyFree && (
                    <span className="absolute -right-1 -top-1 h-2.5 w-2.5 animate-ping rounded-full bg-amber-400" />
                  )}
                </button>
              );
            })()}

            {/* FM Manager Inbox, Press Conferences & Board Vision */}
            <button
              type="button"
              onClick={() => {
                setHqTab('inbox');
                if (unreadCount > 0) markInboxRead();
              }}
              className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left backdrop-blur-md transition ${
                franchise.activeDilemma
                  ? 'border-amber-400/80 bg-gradient-to-r from-amber-500/20 to-sky-950/80 shadow-[0_0_20px_rgba(251,191,36,0.2)] hover:border-amber-300'
                  : 'border-white/10 bg-slate-950/70 hover:border-sky-400/50'
              }`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
                <Inbox className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase tracking-wide text-white">
                  {franchise.activeDilemma ? 'Press & Decision!' : 'Inbox & Board'}
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  {franchise.activeDilemma
                    ? 'Action Required'
                    : `Confidence ${board.confidence}%`}
                </p>
              </div>
              {(unreadCount > 0 || franchise.activeDilemma) && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white">
                  {unreadCount + (franchise.activeDilemma ? 1 : 0)}
                </span>
              )}
            </button>

            {/* Club Staff & Sponsor Deals */}
            <button
              type="button"
              onClick={() => setHqTab('operations')}
              className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-left backdrop-blur-md transition hover:border-cyan-400/50"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300">
                <Briefcase className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase tracking-wide text-white">
                  Staff &amp; Ops
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  Directors · Tickets
                </p>
              </div>
            </button>

            {/* Dynasty, Trophy Museum & Achievements */}
            <button
              type="button"
              onClick={() => setHqTab('dynasty')}
              className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left backdrop-blur-md transition ${
                claimableAchievementsCount > 0
                  ? 'border-amber-400/80 bg-gradient-to-r from-amber-500/20 to-slate-950/85 hover:border-amber-300'
                  : 'border-amber-400/30 bg-slate-950/75 hover:border-amber-400/70'
              }`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
                <Crown className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold uppercase tracking-wide text-amber-200">
                  {`Dynasty · T${dynasty.current.tier}`}
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  Trophies · Achievements
                </p>
              </div>
              {claimableAchievementsCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[9px] font-black text-slate-950 shadow">
                  {claimableAchievementsCount}
                </span>
              )}
            </button>

            {/* Expand 8 Sports Drawer */}
            {lockedSports.length > 0 && (
              <button
                type="button"
                onClick={() => setHqTab('expand')}
                className="relative flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-left backdrop-blur-md transition hover:border-emerald-400/50"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
                  <Layers className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-extrabold uppercase tracking-wide text-white">
                    {`Sports (${franchise.unlockedSports.length}/8)`}
                  </p>
                  <p className="truncate text-[10px] text-slate-400">
                    {unlockableReadyCount > 0 ? `${unlockableReadyCount} ready!` : 'Expand Club'}
                  </p>
                </div>
                {unlockableReadyCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[9px] font-black text-slate-950">
                    {unlockableReadyCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* CENTER HERO SPOTLIGHT: Club Crest + Star Captain Showcase + Opposition Scout */}
          <div className="flex flex-col items-center justify-center text-center">
            <div className="relative flex flex-col items-center">
              {/* Glowing Spotlight Halo behind Captain & Crest */}
              <div className="flex items-center gap-4">
                <ClubShield
                  shortCode={franchise.club.shortCode}
                  primaryColor={franchise.club.primaryColor}
                  secondaryColor={franchise.club.secondaryColor}
                  crest={franchise.club.crest}
                  size="lg"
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
                      size="lg"
                    />
                    <span
                      data-i18n-ignore="true"
                      className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-400/70 bg-slate-950/95 px-2.5 py-0.5 font-mono-num text-[10px] font-extrabold text-amber-300 shadow-lg"
                    >
                      ★ {starCaptain.overall} OVR · {starCaptain.name.split(' ').slice(-1)[0]}
                    </span>
                  </button>
                )}
              </div>

              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-sky-300">
                  {`${activeConfig.name} Division · Prep +${activeDivision.prep?.attackBonus ?? 2}% ATT / +${activeDivision.prep?.defenseBonus ?? 2}% DEF`}
                </p>
                <h2
                  data-i18n-ignore="true"
                  className="mt-1 font-display text-3xl font-extrabold uppercase tracking-wide text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.9)] sm:text-4xl"
                >
                  {franchise.club.name}
                </h2>
              </div>

              {/* Compact Sponsor Quick-Claim Bar right in the Lobby */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/15 bg-slate-950/80 px-3.5 py-1.5 text-[11px] backdrop-blur-md">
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
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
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
            </div>

            {/* Compact FM Pre-Match Opposition Scout & Live Win Probability Strip */}
            {oppReport && !activeDivision.pendingSeasonSummary && (
              <div className="mt-4 w-full max-w-md space-y-2 rounded-2xl border border-sky-400/25 bg-slate-950/85 px-3.5 py-2.5 text-left text-[11px] backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sky-300">
                      <Eye className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-bold">
                        {`${oppReport.userIsHome ? 'HOME' : 'AWAY'} vs ${oppReport.opponentName} (${oppReport.opponentRating} OVR)`}
                      </span>
                    </div>
                    <p className="truncate text-[10px] text-slate-400">
                      <span>Style:</span>{' '}
                      <strong className="text-slate-200">{oppReport.opponentStyleLabel}</strong>
                      {' · '}
                      <span>Counter:</span>{' '}
                      <strong className="text-emerald-300">{oppReport.recommendedCounter.toUpperCase()}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTactic(franchise.activeSportId, oppReport.recommendedCounter)}
                    disabled={(activeDivision.detailedTactics?.mentality ?? activeDivision.tactic) === oppReport.recommendedCounter}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase transition ${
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

          {/* RIGHT-SIDE ICONIC MLBB SLANTED ACTION BUTTONS */}
          <div className="flex flex-col gap-3">
            {/* GIANT SLANTED MLBB PRIMARY PLAY BUTTON */}
            {activeDivision.pendingSeasonSummary ? (
              <button
                type="button"
                onClick={() => advanceSeason(franchise.activeSportId)}
                className="group relative -skew-x-6 overflow-hidden rounded-2xl border-2 border-emerald-300/80 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 px-5 py-4 text-left shadow-[0_10px_35px_rgba(16,185,129,0.45)] transition hover:scale-[1.02]"
              >
                <div className="skew-x-6 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-950/80">
                      {`Season ${activeDivision.season} Complete!`}
                    </p>
                    <p className="font-display text-2xl font-black uppercase text-slate-950">
                      {`Claim Trophy & S${activeDivision.season + 1}`}
                    </p>
                  </div>
                  <Sparkles className="h-7 w-7 text-slate-950" />
                </div>
              </button>
            ) : nextWaitMs > 0 ? (
              <div className="space-y-2">
                <div className="-skew-x-6 rounded-2xl border border-sky-400/35 bg-slate-950/85 px-4 py-3 backdrop-blur-md">
                  <div className="skew-x-6 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-300">
                      <Clock className="h-4 w-4 text-sky-400" />
                      <span>{`Next Fixture R${activeDivision.currentRound}/${totalRounds}`}</span>
                    </span>
                    <span className="font-mono-num text-sm font-black text-amber-300">
                      {formatCountdown(nextWaitMs)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => playMatch(franchise.activeSportId, true)}
                  className="group relative w-full -skew-x-6 overflow-hidden rounded-2xl border-2 border-amber-300/90 bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 px-5 py-3.5 text-left shadow-[0_10px_32px_rgba(245,158,11,0.45)] transition hover:scale-[1.02]"
                >
                  <div className="skew-x-6 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-950/75">
                        {`Express Kickoff · ${EXPRESS_MATCH_TOKEN_COST} Tokens`}
                      </p>
                      <p className="font-display text-2xl font-black uppercase tracking-wide text-slate-950">
                        Play Match Now
                      </p>
                    </div>
                    <Coins className="h-7 w-7 text-slate-950" />
                  </div>
                </button>
              </div>
            ) : (
              <button
                id="play-active-match-btn"
                type="button"
                onClick={() => playMatch(franchise.activeSportId)}
                className="group relative -skew-x-6 overflow-hidden rounded-2xl border-2 border-amber-200/90 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-500 px-5 py-4 text-left shadow-[0_12px_40px_rgba(245,158,11,0.5)] transition hover:scale-[1.02] active:scale-[0.99]"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/35 to-transparent" />
                <div className="skew-x-6 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-950/80">
                      {`${activeConfig.shortName} · Round ${activeDivision.currentRound}/${totalRounds}`}
                    </p>
                    <p className="font-display text-3xl font-black uppercase leading-none tracking-wide text-slate-950">
                      Play Match
                    </p>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950/20 text-slate-950">
                    <Play className="h-6 w-6 fill-current" />
                  </div>
                </div>
              </button>
            )}

            {/* SLANTED ONLINE PvP RANKED BUTTON */}
            <button
              type="button"
              onClick={() => onNavigate('pvp')}
              className="group relative -skew-x-6 overflow-hidden rounded-2xl border border-sky-400/60 bg-gradient-to-r from-sky-600/85 via-blue-600/80 to-indigo-700/85 px-5 py-3 text-left shadow-[0_8px_28px_rgba(14,165,233,0.35)] backdrop-blur-md transition hover:scale-[1.02]"
            >
              <div className="skew-x-6 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-sky-200">
                    {`Ranked Ladder · ELO ${franchise.pvp.elo}`}
                  </p>
                  <p className="font-display text-xl font-extrabold uppercase text-white">
                    Online PvP Arena
                  </p>
                </div>
                <Globe2 className="h-6 w-6 text-sky-200 transition-transform group-hover:rotate-12" />
              </div>
            </button>

            {/* SLANTED TACTICAL SCRIMMAGE + SQUAD PREP ROW */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => playScrimmage(franchise.activeSportId)}
                className="-skew-x-6 rounded-xl border border-emerald-400/45 bg-slate-950/80 px-3 py-2.5 text-left backdrop-blur-md transition hover:border-emerald-400 hover:bg-emerald-950/40"
              >
                <div className="skew-x-6">
                  <div className="flex items-center gap-1 text-emerald-300">
                    <Zap className="h-3.5 w-3.5" />
                    <span className="text-[10px] font-extrabold uppercase">0 Energy</span>
                  </div>
                  <p className="mt-0.5 font-display text-base font-extrabold uppercase text-white">
                    Scrimmage
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('roster')}
                className="-skew-x-6 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2.5 text-left backdrop-blur-md transition hover:border-sky-400/60"
              >
                <div className="skew-x-6">
                  <div className="flex items-center gap-1 text-sky-300">
                    <Swords className="h-3.5 w-3.5" />
                    <span className="text-[10px] font-extrabold uppercase">Tactics</span>
                  </div>
                  <p className="mt-0.5 font-display text-base font-extrabold uppercase text-white">
                    Squad Prep
                  </p>
                </div>
              </button>
            </div>

            {activeDivision.lastMatchResult && (
              <button
                type="button"
                onClick={() => openMatchReplay(activeDivision.lastMatchResult!)}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/75 px-3.5 py-2 text-[11px] text-slate-300 backdrop-blur-md hover:border-sky-400/50 hover:text-white"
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
                <span className="ml-2 shrink-0 font-bold text-sky-400">Replay</span>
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
  // MLBB SUB-ROOM HEADER ("← Back to Lobby" + Quick Room Tabs)
  // -------------------------------------------------------------------------
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/85 p-2.5 backdrop-blur-md">
        <button
          type="button"
          onClick={() => setHqTab('overview')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-extrabold uppercase text-slate-950 hover:bg-sky-400"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Lobby</span>
        </button>

        <div className="flex flex-wrap items-center gap-1 text-xs">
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
                onClick={() => {
                  setHqTab(t.id);
                  if (t.id === 'inbox' && unreadCount > 0) markInboxRead();
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-bold transition ${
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

      {/* SUB-ROOM: DAILY QUESTS & LOGIN STREAK */}
      {hqTab === 'quests' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
          <section className="surface-card space-y-3 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-amber-400" />
                <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                  Daily Missions &amp; Login Streak
                </h2>
              </div>
              <button
                type="button"
                disabled={franchise.daily.loginClaimed}
                onClick={claimDailyLogin}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                  franchise.daily.loginClaimed
                    ? 'border border-slate-800 bg-slate-900 text-slate-500'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                <Gift className="h-4 w-4" />
                <span>
                  {franchise.daily.loginClaimed
                    ? `Day ${franchise.daily.streak} Claimed`
                    : `Claim Day ${franchise.daily.streak} Gift`}
                </span>
              </button>
            </div>

            <div className="space-y-2.5">
              {franchise.daily.quests.map((q) => {
                const done = q.progress >= q.target;
                return (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-100">{q.title}</p>
                      <p className="mt-0.5 font-mono-num text-[11px] text-slate-400">
                        {Math.min(q.progress, q.target)}/{q.target} · +{formatCurrency(q.rewardCash, true)} · +{q.rewardTokens} Tokens · +80 Pass XP
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!done || q.claimed}
                      onClick={() => claimQuest(q.id)}
                      className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold ${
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

          <section className="surface-card space-y-3 rounded-2xl p-5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
              Principal Club Sponsor
            </p>
            <h3 className="font-display text-2xl font-extrabold uppercase text-white">
              {franchise.sponsor.name}
            </h3>
            <p className="text-xs text-slate-400">
              {SPONSOR_TIERS[franchise.sponsor.tierIndex]?.tagline}
            </p>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
              <p className="font-mono-num text-xl font-extrabold text-emerald-300">
                +{formatCurrency(franchise.sponsor.payoutPerClaim, true)} / Claim
              </p>
              <p className="mt-1 text-slate-400">
                Win Bonus: +{formatCurrency(franchise.sponsor.winBonus ?? 15_000, true)} ·{' '}
                {nextSponsorTier
                  ? `Next Tier: ${nextSponsorTier.name} (${nextSponsorTier.minPrestige}P)`
                  : 'Max Global Sponsor'}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!sponsorReady}
                onClick={claimSponsor}
                className={`flex-1 rounded-xl py-2.5 text-xs font-bold ${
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200"
              >
                <Tv className="h-4 w-4" />
                <span>2× Ad</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SUB-ROOM: EXPAND TO ALL 8 SPORTS */}
      {hqTab === 'expand' && (
        <section className="surface-card space-y-4 rounded-2xl p-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
              Multi-Sport Franchise Expansion ({franchise.unlockedSports.length}/{SPORT_ORDER.length} Active)
            </p>
            <h2 className="font-display text-3xl font-extrabold uppercase text-white">
              Found New Sport Divisions
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {lockedSports.map((sportId) => {
              const cfg = getSportConfig(sportId);
              const check = checkSportUnlock(franchise, sportId, now);
              const req = cfg.unlockRequirements;
              return (
                <div
                  key={sportId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/75 p-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: cfg.accentColor }} />
                      <h3 className="font-display text-xl font-bold uppercase text-white">{cfg.name}</h3>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{cfg.tagline}</p>
                    <p className="mt-1.5 font-mono-num text-[11px] text-sky-300">
                      {req.prestige} Prestige · {formatCurrency(req.cost, true)}
                      {req.facilityId && req.facilityLevel
                        ? ` · ${FACILITY_SPECS[req.facilityId].shortName} Lv.${req.facilityLevel}`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!check.canUnlock}
                    onClick={() => unlockSport(sportId)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold ${
                      check.canUnlock
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    {check.canUnlock ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    <span>{check.canUnlock ? 'Found Division' : 'Locked'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SUB-ROOM: FM MANAGER INBOX, PRESS CONFERENCES & BOARD CONFIDENCE */}
      {hqTab === 'inbox' && (
        <div className="space-y-4">
          {franchise.activeDilemma && (
            <ManagerDilemmaCard
              dilemma={franchise.activeDilemma}
              treasury={franchise.treasury}
              onResolve={resolveDilemma}
            />
          )}
          {franchise.dilemmaMatchBuff && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/45 bg-emerald-950/30 px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-200">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                Active Next-Match Buff: {franchise.dilemmaMatchBuff.label}
              </span>
              <span className="font-mono-num text-[11px] text-emerald-300">
                Applies to your next official match
              </span>
            </div>
          )}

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
        </div>
      )}

      {/* SUB-ROOM: CLUB STAFF DIRECTORS (LV.8), TICKETS, SPONSORS & KIT STUDIO */}
      {hqTab === 'operations' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
            <section className="surface-card space-y-3 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    Cross-Sport Technical &amp; Executive Department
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

            <div className="space-y-4">
              <section className="surface-card space-y-3 rounded-2xl p-4">
                <div className="flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-emerald-400" />
                  <h3 className="font-display text-xl font-bold uppercase text-white">
                    Matchday Ticket Strategy
                  </h3>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'low', title: 'Fan Friendly', desc: '99% Fill · +3% Home Boost' },
                    { id: 'standard', title: 'Balanced', desc: 'Steady attendance & revenue' },
                    { id: 'premium', title: 'VIP Pricing', desc: '+28% Price/Seat · Peak cash' },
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

          {/* Phase 4: Home & Away Kit Pattern Designer Studio */}
          <KitDesignerPanel club={franchise.club} onSaveKits={saveClubKits} />
        </div>
      )}

      {/* SUB-ROOM: OMNI-DYNASTY, TROPHY MUSEUM, CLUB RECORDS & CAREER ACHIEVEMENTS */}
      {hqTab === 'dynasty' && (() => {
        const hallOfFame = franchise.hallOfFame ?? [];
        const hofAura = getHallOfFameAuraPct(franchise);
        const monumentLvl = franchise.legacyMonumentLevel ?? 0;
        const monumentCost = getLegacyMonumentCost(monumentLvl);
        const legendTrophies = franchise.legendTrophies ?? 0;
        const bankableLegend = Math.max(0, (franchise.pvp?.elo ?? 1000) - 1200);
        const records = franchise.clubRecords ?? createInitialClubRecords();

        return (
          <div className="space-y-4">
            {/* Full-Width Photorealistic Trophy Museum + Global Rarity Career Achievements */}
            <TrophyAndAchievementsPanel
              franchise={franchise}
              onlineClubs={onlineClubs}
              currentUid={user?.uid}
              onClaimAchievement={claimAchievement}
            />

            {/* Phase 3: All-Time Club Records Book */}
            <section className="surface-card rounded-2xl border border-amber-500/25 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    Franchise History &amp; Hall of Milestones
                  </p>
                  <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                    All-Time Club Records Book
                  </h3>
                </div>
                <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 font-mono-num text-xs font-bold text-emerald-300">
                  Streak: {records.currentWinStreak}W
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Biggest Win</p>
                  <p className="mt-1 truncate text-xs font-bold text-white" title={records.biggestWinSummary}>
                    {records.biggestWinSummary}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Longest Win Streak</p>
                  <p className="mt-1 font-mono-num text-lg font-extrabold text-amber-300">
                    {records.longestWinStreak} Matches
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Peak Match Rating</p>
                  <p className="mt-1 truncate text-xs font-bold text-sky-300" title={records.highestMatchRatingSummary}>
                    {records.highestMatchRatingSummary}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">All-Time Wins</p>
                  <p className="mt-1 font-mono-num text-lg font-extrabold text-emerald-300">
                    {records.totalWins}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Total Goals / Pts</p>
                  <p className="mt-1 font-mono-num text-lg font-extrabold text-white">
                    {records.totalGoalsOrPoints.toLocaleString()}
                  </p>
                </div>
              </div>
            </section>

            {/* Dynasty Progression, Monuments, Legends Reset & Hall of Fame */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr]">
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
                      8–12 month road to Lv.15 Campus, Lv.8 Staff &amp; all 8 sports — then eternal glory via <strong>Hall of Fame Legends</strong>, <strong>Legacy Monuments</strong>, and <strong>Legends League Trophies</strong>.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-amber-500/35 bg-amber-950/30 px-4 py-2 text-center">
                    <p className="font-mono-num text-2xl font-extrabold text-amber-300">{dynasty.score}</p>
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
                    <p className="text-[10px] text-slate-400">Club Trophies</p>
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
                      Infinite post-max Euro sink. Each tier permanently adds <strong>+150 Prestige</strong> &amp; <strong>+300 Dynasty Pts</strong>.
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

              <section className="surface-card space-y-3 rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className="h-5 w-5 text-amber-400" />
                    <div>
                      <h3 className="font-display text-2xl font-bold uppercase text-white">
                        Hall of Fame &amp; Retired Jerseys
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Induct Age 30+ or 85+ OVR icons from any Player Dossier (+1% permanent Aura each, max +10%).
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-200">
                    +{hofAura}% Aura
                  </span>
                </div>

                {hallOfFame.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
                    No jerseys retired yet. Induct an Age 30+ veteran or 85+ OVR star via their Squad Dossier!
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
                              {cfg.shortName} · {leg.position} · Age {leg.retiredAge}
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
          </div>
        );
      })()}
    </div>
  );
};
