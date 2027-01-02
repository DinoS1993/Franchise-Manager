import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coins,
  Crown,
  Flame,
  Gift,
  Globe2,
  Inbox,
  Landmark,
  Layers,
  Lock,
  Palette,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Swords,
  Ticket,
  Trash2,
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
import { getCountryFlag, getLineupAverageRating } from '../engine/athlete';
import {
  computeStaffWagePerMatch,
  createInitialStaff,
  generateStaffMarket,
  getDynastyRank,
  getHallOfFameAuraPct,
  getLegacyMonumentCost,
  getTotalStaffMatchWage,
  MAX_STAFF_LEVEL,
  STAFF_ROLE_SPECS,
  STAFF_ROLES_ORDER,
} from '../engine/clubOps';
import {
  canClaimSponsor,
  checkSportUnlock,
  generateSponsorOffers,
} from '../engine/economy';
import { FACILITY_SPECS } from '../engine/facilities';
import {
  buildOppositionScoutReport,
  createInitialBoard,
} from '../engine/fmSystems';
import {
  getSocietySurgeModifiers,
  resolveSupporterPulse,
} from '../engine/clubCulture';
import {
  detectCrossSportGrudge,
  DOCTRINE_PERKS,
  DOCTRINE_PILLARS,
  getDoctrineProgress,
  getSortedRivalries,
} from '../engine/clubDepthPhase2';
import { EXPRESS_MATCH_TOKEN_COST, getNextLeagueFixtureWaitMs } from '../engine/franchise';
import { computeStandings, getDivisionTierMeta } from '../engine/league';
import { canPlayFreeDrawFrenzy } from '../engine/miniEvent';
import { createInitialClubRecords } from '../engine/seasonLifecycle';
import { buildTrophyCabinetSlots } from '../engine/trophies';
import type { NavTab } from '../components/layout/BottomNav';
import { AthleteCard } from '../components/shared/AthleteCard';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { resolveAthleteCardTheme } from '../components/shared/athleteCardThemes';
import { ClubShield } from '../components/shared/ClubShield';
import { KitDesignerPanel } from '../components/shared/KitDesignerPanel';
import { ManagerDilemmaCard } from '../components/shared/ManagerDilemmaCard';
import { MatchOddsBar } from '../components/shared/MatchOddsBar';
import { useCompactLandscape } from '../components/shared/PagerBar';
import { RewardsHubModal } from '../components/shared/RewardsHubModal';
import { SponsorLogo } from '../components/shared/SponsorLogo';
import { SportPills } from '../components/shared/SportPills';
import { TrophyAndAchievementsPanel } from '../components/shared/TrophyAndAchievementsPanel';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';
import { getSportVenueBackdrop } from '../utils/venueArt';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  openDynastySignal?: number;
}

type HqTab = 'overview' | 'inbox' | 'operations' | 'dynasty' | 'expand';
type OpsSubPage = 'staff' | 'commercial' | 'kits';
type DynastySubPage = 'trophies' | 'rank' | 'achievements' | 'records';
type InboxSubPage = 'dilemma' | 'mail' | 'board';

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  openDynastySignal = 0,
}) => {
  const {
    franchise,
    user,
    onlineClubs,
    now,
    setActiveSport,
    setTactic,
    claimSponsor,
    signSponsorDeal,
    claimDailyLogin,
    claimQuest,
    claimAchievement,
    resolveDilemma,
    markInboxRead,
    claimBoardGoal,
    playMatch,
    playScrimmage,
    hireOrUpgradeStaff,
    hireStaffFromMarket,
    fireStaff,
    refreshStaffCandidates,
    upgradeLegacyMonument,
    claimLegendCycle,
    unlockClubDoctrine,
    setTicketTier,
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
  const [staffViewTab, setStaffViewTab] = useState<'roster' | 'market'>('roster');
  const [dynastySubPage, setDynastySubPage] = useState<DynastySubPage>('trophies');
  const [recordsRightTab, setRecordsRightTab] = useState<'hof' | 'rivalries' | 'honors'>('hof');
  const [inboxSubPage, setInboxSubPage] = useState<InboxSubPage>('mail');
  const [rewardsModalOpen, setRewardsModalOpen] = useState(false);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const sectionMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (openDynastySignal > 0) {
      setHqTab('dynasty');
      setSectionMenuOpen(false);
    }
  }, [openDynastySignal]);

  useEffect(() => {
    if (!sectionMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (sectionMenuRef.current && !sectionMenuRef.current.contains(e.target as Node)) {
        setSectionMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSectionMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sectionMenuOpen]);

  const lockedSports = franchise
    ? SPORT_ORDER.filter((id) => !franchise.unlockedSports.includes(id))
    : [];
  const inbox = franchise?.inbox ?? [];
  const board = franchise?.board ?? createInitialBoard();
  const hallOfFame = franchise?.hallOfFame ?? [];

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

  const unlockableReadyCount = lockedSports.filter(
    (id) => checkSportUnlock(franchise, id, now).canUnlock
  ).length;

  const dynasty = getDynastyRank(franchise);
  const staff = franchise.staff ?? createInitialStaff();
  const cabinetSlots = buildTrophyCabinetSlots(franchise);
  const unlockedTrophyTypes = cabinetSlots.filter((s) => s.unlocked).length;
  const unreadCount = inbox.filter((m) => !m.read).length;
  const oppReport = buildOppositionScoutReport(franchise, franchise.activeSportId);
  const venueBackdrop = getSportVenueBackdrop(franchise.activeSportId);

  const claimableQuestsCount = franchise.daily.quests.filter(
    (q) => !q.claimed && q.progress >= q.target
  ).length;
  const achievementsMeta = computeAchievementsWithRarity(
    franchise,
    onlineClubs,
    user?.uid
  ).meta;
  const claimableAchievementsCount = achievementsMeta.claimableCount;

  const starCaptain = [...activeDivision.roster].sort((a, b) => b.overall - a.overall)[0];
  const frenzyFree = canPlayFreeDrawFrenzy(franchise, now);
  const rewardsBadgeCount =
    (!franchise.daily.loginClaimed ? 1 : 0) + claimableQuestsCount + (frenzyFree ? 1 : 0);
  const pulse = resolveSupporterPulse(franchise, now);
  const activeSurge = getSocietySurgeModifiers(franchise, franchise.activeSportId, now);
  const nextGrudge = oppReport
    ? detectCrossSportGrudge(franchise, oppReport.opponentName, franchise.activeSportId)
    : null;
  const doctrineProgress = getDoctrineProgress(franchise, dynasty.current.tier);
  const sortedRivalries = getSortedRivalries(franchise);
  const seasonHonorsArchive = franchise.seasonHonorsArchive ?? [];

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
        <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-2.5 pt-1.5 sm:px-3.5">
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

        {/* PANORAMIC FULL-WIDTH LANDSCAPE LOBBY: Full-Width Club Hero -> Horizontal Match/PvP Action Row -> 8-Tile Dock */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-1 overflow-hidden px-2.5 py-1 sm:gap-1.5 sm:px-3.5 sm:py-1.5">
          {/* 1. FULL-WIDTH DOMINANT CLUB HERO SHOWCASE (Fixed in place — zero scroll, 100% visible Sponsor Bar!) */}
          <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_215px] items-stretch gap-2 overflow-hidden rounded-xl border border-sky-400/30 bg-gradient-to-br from-[#0e1e3d]/88 via-[#09152b]/84 to-[#071124]/94 px-2 py-1.5 shadow-[0_10px_28px_rgba(2,6,23,0.45)] sm:grid-cols-[minmax(0,1fr)_258px] sm:gap-2.5 sm:p-2 lg:grid-cols-[minmax(0,1fr)_315px]">
            {/* LEFT ZONE: Club Identity -> 4 Live Club Snapshot KPI Tiles -> Sponsor & Last Match Bar */}
            <div className="flex min-h-0 min-w-0 flex-col justify-between gap-1 overflow-hidden">
              {/* Top Block: Club Identity Header + Full-Width Status Tags Strip */}
              <div className="min-w-0 shrink-0 space-y-1">
                <div className="flex min-w-0 items-center justify-between gap-1.5 sm:gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                    <div className="shrink-0">
                      <ClubShield
                        shortCode={franchise.club.shortCode}
                        primaryColor={franchise.club.primaryColor}
                        secondaryColor={franchise.club.secondaryColor}
                        crest={franchise.club.crest}
                        size="sm"
                      />
                    </div>
                    <h2
                      data-i18n-ignore="true"
                      title={franchise.club.name}
                      className={`min-w-0 flex-1 truncate font-display font-black uppercase leading-none tracking-wide text-white drop-shadow ${
                        franchise.club.name.length > 26
                          ? 'text-sm sm:text-base lg:text-2xl'
                          : franchise.club.name.length > 16
                            ? 'text-sm sm:text-lg lg:text-2xl'
                            : 'text-base sm:text-xl lg:text-3xl'
                      }`}
                    >
                      {franchise.club.name}
                    </h2>
                  </div>

                  {/* 1-Tap Dynasty / Trophy Museum / HoF Pill */}
                  <button
                    type="button"
                    onClick={() => setHqTab('dynasty')}
                    className={`relative shrink-0 inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[9.5px] font-black uppercase transition sm:gap-1.5 sm:px-2.5 sm:text-[10px] ${
                      claimableAchievementsCount > 0
                        ? 'border-amber-300 bg-gradient-to-b from-amber-500/40 to-orange-600/30 text-amber-100 shadow'
                        : 'border-amber-400/40 bg-[#122242]/90 text-amber-200 hover:border-amber-300'
                    }`}
                  >
                    <Crown className="h-3 w-3 text-amber-300 sm:h-3.5 sm:w-3.5" />
                    <span>{`Dynasty T${dynasty.current.tier}`}</span>
                    {claimableAchievementsCount > 0 && (
                      <span className="flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[8.5px] font-black text-slate-950">
                        {claimableAchievementsCount}
                      </span>
                    )}
                  </button>
                </div>

                {/* Full-Width Single-Row Status Tags (Zero horizontal clipping on Pulse/Board/Surge!) */}
                <div className="flex w-full min-w-0 flex-nowrap items-center gap-1 overflow-hidden text-[9px] sm:text-[9.5px]">
                  <span className="shrink-0 rounded border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 font-extrabold uppercase leading-none text-sky-200">
                    {activeConfig.shortName}
                  </span>
                  <span className="shrink-0 rounded border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 font-mono-num font-bold leading-none text-emerald-200">
                    Board {board.confidence}%
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 font-bold leading-none ${pulse.meta.badgeClass}`}
                    title={`Club Supporter Pulse (${pulse.state.score}/100) · Powered by Fan Plaza & winning runs`}
                  >
                    <Flame className="h-2.5 w-2.5 shrink-0" />
                    <span>{`Pulse: ${pulse.meta.shortLabel}`}</span>
                  </span>
                  <span className="hidden shrink-0 rounded border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 font-mono-num font-bold leading-none text-amber-200 lg:inline-block">
                    {`+${activeDivision.prep?.attackBonus ?? 2}% ATT · +${activeDivision.prep?.defenseBonus ?? 2}% DEF`}
                  </span>
                  {pulse.surgeActive && (
                    <span
                      className="inline-flex min-w-0 items-center gap-1 rounded border border-amber-300/65 bg-gradient-to-r from-amber-500/25 to-orange-500/25 px-1.5 py-0.5 font-extrabold leading-none text-amber-100"
                      title={
                        activeSurge.activeForSport
                          ? `Cross-Sport Society Surge active from ${activeSurge.sourceSportName}: +${activeSurge.gateBonusPct}% Gate Income & +${pulse.crowdMomentumPct.toFixed(1)}% Home Momentum`
                          : `Society Surge triggered by ${pulse.surgeSourceName} — boosting gate income & crowd momentum across all other divisions`
                      }
                    >
                      <Zap className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                      <span className="truncate">
                        {activeSurge.activeForSport
                          ? `Surge +${activeSurge.gateBonusPct}%`
                          : `Surge ${formatCountdown(pulse.surgeRemainingMs)}`}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Middle Band: 4 Interactive Club Snapshot KPI Tiles */}
              {(() => {
                const userRow = activeStandings.find((s) => s.isUser);
                const recentForm = (userRow?.form ?? []).slice(-5);
                const recText = userRow
                  ? activeConfig.allowDraws
                    ? `${userRow.won}W-${userRow.drawn}D-${userRow.lost}L`
                    : `${userRow.won}W-${userRow.lost}L`
                  : '0W-0L';
                return (
                  <div className="grid shrink-0 grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('league')}
                      className="flex min-w-0 flex-col justify-center rounded-lg border border-white/10 bg-slate-950/60 px-2 py-0.5 text-left transition hover:border-amber-400/45 sm:py-1"
                    >
                      <span className="truncate text-[7.5px] font-bold uppercase tracking-wider text-slate-400 sm:text-[8px]">
                        League Rank
                      </span>
                      <div className="mt-0.5 flex items-baseline gap-1">
                        <span className="font-mono-num text-xs font-black leading-none text-amber-300 sm:text-sm">
                          {`#${userRank || '-'}`}
                        </span>
                        <span className="truncate text-[8.5px] font-bold text-slate-300 sm:text-[9px]">
                          {activeTierMeta.shortName}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('league')}
                      className="flex min-w-0 flex-col justify-center rounded-lg border border-white/10 bg-slate-950/60 px-2 py-0.5 text-left transition hover:border-emerald-400/45 sm:py-1"
                    >
                      <span className="truncate text-[7.5px] font-bold uppercase tracking-wider text-slate-400 sm:text-[8px]">
                        Season Form
                      </span>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="truncate font-mono-num text-[11px] font-black leading-none text-white sm:text-xs">
                          {recText}
                        </span>
                        {recentForm.length > 0 && (
                          <div className="hidden items-center gap-0.5 sm:flex">
                            {recentForm.map((res, idx) => (
                              <span
                                key={idx}
                                className={`h-1.5 w-1.5 rounded-full ${
                                  res === 'W'
                                    ? 'bg-emerald-400'
                                    : res === 'L'
                                      ? 'bg-rose-400'
                                      : 'bg-amber-300'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('roster')}
                      className="flex min-w-0 flex-col justify-center rounded-lg border border-white/10 bg-slate-950/60 px-2 py-0.5 text-left transition hover:border-sky-400/45 sm:py-1"
                    >
                      <span className="truncate text-[7.5px] font-bold uppercase tracking-wider text-slate-400 sm:text-[8px]">
                        Starting Lineup
                      </span>
                      <div className="mt-0.5 flex items-baseline gap-1">
                        <span className="font-mono-num text-xs font-black leading-none text-sky-300 sm:text-sm">
                          {activeOvr}
                        </span>
                        <span className="truncate text-[8.5px] font-bold text-slate-300 sm:text-[9px]">
                          {activeDivision.formation || 'OVR'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDynastySubPage('trophies');
                        setHqTab('dynasty');
                      }}
                      className="flex min-w-0 flex-col justify-center rounded-lg border border-white/10 bg-slate-950/60 px-2 py-0.5 text-left transition hover:border-amber-400/45 sm:py-1"
                    >
                      <span className="truncate text-[7.5px] font-bold uppercase tracking-wider text-slate-400 sm:text-[8px]">
                        Museum
                      </span>
                      <div className="mt-0.5 flex items-baseline gap-1">
                        <span className="font-mono-num text-xs font-black leading-none text-amber-200 sm:text-sm">
                          {`${unlockedTrophyTypes}/${cabinetSlots.length}`}
                        </span>
                        <span className="truncate text-[8.5px] font-bold text-slate-300 sm:text-[9px]">
                          Cups
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })()}

              {/* Bottom Band: Single-Row Sponsor Payout Bar + Last Match Replay Pill (Never wraps or clips!) */}
              <div className="flex min-w-0 shrink-0 flex-nowrap items-center justify-between gap-1.5 overflow-hidden rounded-lg border border-sky-400/25 bg-[#0a162c]/90 px-2 py-1 text-[9.5px] sm:gap-2 sm:px-2.5 sm:text-[10px]">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span data-i18n-ignore="true" className="min-w-0 truncate font-extrabold text-amber-300">
                    {franchise.sponsor.name}
                  </span>
                  <span data-i18n-ignore="true" className="shrink-0 font-mono-num font-black text-emerald-300">
                    +{formatCurrency(franchise.sponsor.payoutPerClaim, true)}
                  </span>
                  <button
                    id="claim-sponsor-btn"
                    type="button"
                    disabled={!sponsorReady}
                    onClick={claimSponsor}
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[9.5px] font-black uppercase transition sm:px-2.5 sm:text-[10px] ${
                      sponsorReady
                        ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                        : 'bg-slate-800 text-slate-300'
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
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/60 bg-amber-500/25 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-200 hover:bg-amber-500/35 sm:px-2 sm:text-[10px]"
                  >
                    <Tv className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                    <span>2× Ad</span>
                  </button>
                </div>

                {activeDivision.lastMatchResult && (() => {
                  const lr = activeDivision.lastMatchResult!;
                  const userScore = lr.userIsHome ? lr.homeScore : lr.awayScore;
                  const oppScore = lr.userIsHome ? lr.awayScore : lr.homeScore;
                  const rawOpp = lr.userIsHome ? lr.awayTeamName : lr.homeTeamName;
                  const oppWords = rawOpp.trim().split(/\s+/);
                  const shortOpp =
                    oppWords.length >= 3
                      ? `${oppWords.slice(0, -1).map((w) => w[0]).join('')} ${oppWords[oppWords.length - 1]}`
                      : rawOpp;
                  const outcomeTag = userScore > oppScore ? 'W' : userScore < oppScore ? 'L' : 'D';
                  const outcomeColor =
                    outcomeTag === 'W'
                      ? 'text-emerald-300'
                      : outcomeTag === 'L'
                        ? 'text-[#FF6B6B]'
                        : 'text-amber-300';
                  return (
                    <button
                      type="button"
                      onClick={() => openMatchReplay(lr)}
                      className="flex min-w-0 max-w-[155px] shrink-0 items-center gap-1 rounded-md border border-white/15 bg-slate-950/85 px-1.5 py-0.5 text-[9.5px] text-slate-200 hover:border-sky-400/50 hover:text-white sm:max-w-[205px] sm:gap-1.5 sm:px-2 sm:text-[10px]"
                    >
                      <span className="min-w-0 truncate">
                        <span className="text-slate-400">Last:</span>{' '}
                        <strong className="font-mono-num text-white">
                          {userScore}–{oppScore}
                        </strong>{' '}
                        <strong className={outcomeColor}>{outcomeTag}</strong>{' '}
                        <span data-i18n-ignore="true" className="hidden text-slate-200 sm:inline">
                          vs {shortOpp}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold text-sky-400">Replay</span>
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* RIGHT ZONE: Full-Height OVR-Tiered Collectible Star Captain Showcase Card */}
            {starCaptain && (() => {
              const cond = Math.round(starCaptain.condition ?? 92);
              const condColor =
                cond >= 80 ? 'bg-emerald-400' : cond >= 60 ? 'bg-amber-400' : 'bg-rose-500';
              const capTheme = resolveAthleteCardTheme(starCaptain);
              return (
                <button
                  type="button"
                  onClick={() => onNavigate('roster')}
                  className={`group relative flex h-full min-h-0 flex-row items-center gap-2 overflow-hidden rounded-xl border p-2 text-left transition sm:gap-2.5 sm:p-2.5 ${capTheme.borderClass}`}
                  style={{ background: capTheme.cardBg }}
                  title="Inspect Star Captain & Squad Tactics"
                >
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ background: capTheme.patternBg }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 opacity-40"
                    style={{
                      background: `radial-gradient(circle at 22% 32%, ${franchise.club.primaryColor}55 0%, transparent 62%)`,
                    }}
                  />
                  {capTheme.foilGradient && (
                    <div
                      className={capTheme.fastFoil ? 'fm-card-sheen-fast' : 'fm-card-sheen'}
                      style={{ background: capTheme.foilGradient }}
                    />
                  )}
                  <div
                    className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-b-full"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${capTheme.accentHex}, transparent)`,
                    }}
                  />
                  {capTheme.showSparkles && (
                    <span
                      className="fm-card-sparkle pointer-events-none absolute right-2 top-2 h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: capTheme.accentHex,
                        boxShadow: `0 0 8px ${capTheme.accentHex}`,
                      }}
                    />
                  )}

                  <div className="relative z-10 shrink-0 transition-transform duration-200 group-hover:scale-[1.04]">
                    <div className="xl:hidden">
                      <AthletePortrait
                        athlete={starCaptain}
                        clubPrimary={franchise.club.primaryColor}
                        clubSecondary={franchise.club.secondaryColor}
                        size="lg"
                      />
                    </div>
                    <div className="hidden xl:block">
                      <AthletePortrait
                        athlete={starCaptain}
                        clubPrimary={franchise.club.primaryColor}
                        clubSecondary={franchise.club.secondaryColor}
                        size="xl"
                      />
                    </div>
                  </div>

                  <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between gap-1 self-stretch py-0.5">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-black leading-none ${capTheme.tierBadgeClass}`}
                        >
                          {capTheme.showCrown ? '👑 ' : '★ '}
                          {starCaptain.overall} OVR
                        </span>
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-sky-300">
                          {starCaptain.position}
                        </span>
                      </div>
                      <p
                        data-i18n-ignore="true"
                        className="mt-1 line-clamp-2 break-words font-display text-sm font-black uppercase leading-tight text-white sm:text-base"
                      >
                        {starCaptain.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[8.5px] font-bold uppercase tracking-wider text-slate-300">
                        <span>{capTheme.label} · Age {starCaptain.age}</span>
                        {capTheme.isProdigy && (
                          <span className="rounded border border-fuchsia-400/70 bg-fuchsia-500/20 px-1 py-0.5 text-[7.5px] font-black leading-none text-fuchsia-200">
                            Prodigy
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Mini Stat Pills + Condition Bar */}
                    <div className="space-y-1">
                      <div className="grid grid-cols-3 gap-1 text-center font-mono-num text-[9px]">
                        <div className="rounded bg-slate-950/75 px-1 py-0.5">
                          <span className="block text-[7.5px] font-bold text-slate-400">ATT</span>
                          <span className="font-black text-emerald-300">{starCaptain.attack}</span>
                        </div>
                        <div className="rounded bg-slate-950/75 px-1 py-0.5">
                          <span className="block text-[7.5px] font-bold text-slate-400">DEF</span>
                          <span className="font-black text-sky-300">{starCaptain.defense}</span>
                        </div>
                        <div className="rounded bg-slate-950/75 px-1 py-0.5">
                          <span className="block text-[7.5px] font-bold text-slate-400">PHY</span>
                          <span className="font-black text-amber-200">{starCaptain.physical}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${condColor}`}
                            style={{ width: `${Math.min(100, Math.max(0, cond))}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-[9px] font-bold text-slate-300">
                          {cond}%
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })()}
          </div>

          {/* 2. HORIZONTAL MATCHDAY & ACTION BAR: Next Match Preview + Play Match CTA + Online PvP Arena */}
          <div className="flex shrink-0 items-stretch gap-2">
            {/* Next Match Preview (or Season Complete Banner) */}
            {oppReport && !activeDivision.pendingSeasonSummary ? (
              <div className="flex min-w-0 flex-1 flex-col justify-center rounded-xl border border-sky-400/35 bg-[#0e1c36]/95 px-2.5 py-1.5 text-left text-[11px] shadow sm:px-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 text-white">
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono-num text-[9px] font-black uppercase leading-none ${
                        oppReport.userIsHome
                          ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                          : 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40'
                      }`}
                      title={oppReport.userIsHome ? 'Home Fixture' : 'Away Fixture'}
                    >
                      {oppReport.userIsHome ? 'H' : 'A'}
                    </span>
                    <span data-i18n-ignore="true" className="min-w-0 truncate font-extrabold">
                      vs {oppReport.opponentName}
                    </span>
                    <span className="shrink-0 rounded bg-slate-900/90 px-1.5 py-0.5 font-mono-num text-[9.5px] font-black text-sky-300 ring-1 ring-sky-400/30">
                      {oppReport.opponentRating} OVR
                    </span>
                    {nextGrudge?.active && (
                      <span
                        title={nextGrudge.summary}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-400/70 bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-rose-100"
                      >
                        <Swords className="h-2.5 w-2.5 text-rose-300" />
                        <span>Grudge</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTactic(franchise.activeSportId, oppReport.recommendedCounter)}
                    disabled={(activeDivision.detailedTactics?.mentality ?? activeDivision.tactic) === oppReport.recommendedCounter}
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-black uppercase transition sm:px-2.5 ${
                      (activeDivision.detailedTactics?.mentality ?? activeDivision.tactic) === oppReport.recommendedCounter
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                        : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    }`}
                  >
                    {(activeDivision.detailedTactics?.mentality ?? activeDivision.tactic) === oppReport.recommendedCounter
                      ? 'Match Ready'
                      : `Counter · ${oppReport.recommendedCounter}`}
                  </button>
                </div>
                <div className="mt-1">
                  <MatchOddsBar
                    prediction={oppReport.prediction}
                    compact
                    showEdges={false}
                    userLabel="Win"
                    oppLabel="Loss"
                  />
                </div>
              </div>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-emerald-400/35 bg-[#0e2236]/95 px-3 py-1.5 text-xs font-bold text-emerald-200">
                <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
                <span className="truncate">
                  {`Season ${activeDivision.season} complete — claim your trophy & start Season ${activeDivision.season + 1}!`}
                </span>
              </div>
            )}

            {/* Center Slot: Full-Height Primary Play Match CTA */}
            <div className="flex w-[195px] shrink-0 sm:w-[230px] lg:w-[260px]">
              {activeDivision.pendingSeasonSummary ? (
                <button
                  type="button"
                  onClick={() => advanceSeason(franchise.activeSportId)}
                  className="mlbb-tile relative flex h-full w-full items-center overflow-hidden border-emerald-200 bg-gradient-to-r from-emerald-400 via-teal-400 to-green-500 px-3 py-2 text-left shadow-[0_8px_22px_rgba(16,185,129,0.38)]"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[9px] font-black uppercase tracking-wider text-slate-950/80">
                        {`Season ${activeDivision.season} Complete!`}
                      </p>
                      <p className="mt-0.5 truncate font-display text-base font-black uppercase leading-tight text-slate-950 sm:text-lg">
                        {`Claim Trophy & S${activeDivision.season + 1}`}
                      </p>
                    </div>
                    <Sparkles className="h-5 w-5 shrink-0 text-slate-950" />
                  </div>
                </button>
              ) : nextWaitMs > 0 ? (
                <button
                  type="button"
                  onClick={() => playMatch(franchise.activeSportId, true)}
                  className="mlbb-tile relative flex h-full w-full items-center overflow-hidden border-orange-200 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 px-3 py-2 text-left shadow-[0_8px_20px_rgba(234,88,12,0.4)]"
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-slate-950/90">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span className="truncate font-mono-num">
                          {`R${activeDivision.currentRound}/${totalRounds} · ${formatCountdown(nextWaitMs)}`}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-display text-base font-black uppercase leading-none text-white drop-shadow-sm sm:text-lg">
                        Play Match Now
                      </p>
                      <p className="mt-0.5 truncate text-[9px] font-bold text-slate-950/85">
                        {`Express · ${EXPRESS_MATCH_TOKEN_COST} Tokens`}
                      </p>
                    </div>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-950/20 text-white">
                      <Coins className="h-4 w-4" />
                    </div>
                  </div>
                </button>
              ) : (
                <button
                  id="play-active-match-btn"
                  type="button"
                  onClick={() => playMatch(franchise.activeSportId)}
                  className="mlbb-tile relative flex h-full w-full items-center overflow-hidden border-orange-300/90 bg-gradient-to-r from-orange-600 via-amber-500 to-orange-500 px-3 py-2 text-left shadow-[0_8px_24px_rgba(234,88,12,0.45)]"
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[9px] font-black uppercase tracking-wider text-slate-950/85">
                        {`${activeConfig.shortName} · R${activeDivision.currentRound}/${totalRounds}`}
                      </p>
                      <p className="mt-0.5 truncate font-display text-base font-black uppercase leading-none tracking-wide text-slate-950 sm:text-lg">
                        Play Match
                      </p>
                      {oppReport && (
                        <p className="mt-0.5 truncate text-[9px] font-bold text-slate-950/80">
                          vs {oppReport.opponentName}
                        </p>
                      )}
                    </div>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-950/20 text-slate-950">
                      <Play className="h-4 w-4 fill-current" />
                    </div>
                  </div>
                </button>
              )}
            </div>

            {/* Right Slot: 50/50 Vertical Stack — Online PvP Arena (Top) + Scrimmage Free 3D (Bottom) */}
            <div className="flex w-[166px] shrink-0 flex-col gap-1.5 sm:w-[196px] lg:w-[222px]">
              <button
                type="button"
                onClick={() => onNavigate('pvp')}
                className="mlbb-tile relative flex flex-1 items-center justify-between gap-1.5 overflow-hidden border-sky-300/75 bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 px-2.5 py-1.5 text-left shadow-[0_6px_18px_rgba(37,99,235,0.38)] sm:px-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-[8.5px] font-extrabold uppercase leading-none tracking-wider text-sky-100">
                    {`Ranked · ELO ${franchise.pvp.elo}`}
                  </p>
                  <p className="mt-0.5 truncate font-display text-xs font-black uppercase leading-tight text-white sm:text-sm">
                    Online PvP Arena
                  </p>
                </div>
                <Globe2 className="h-4 w-4 shrink-0 text-sky-100" />
              </button>

              <button
                type="button"
                onClick={() => playScrimmage(franchise.activeSportId)}
                title="Free 3D Scrimmage · Zero energy · Test tactics"
                className="mlbb-tile relative flex flex-1 items-center justify-between gap-1.5 overflow-hidden border-emerald-400/65 bg-gradient-to-r from-teal-900/95 via-emerald-900/90 to-[#0c2630] px-2.5 py-1.5 text-left shadow-[0_6px_16px_rgba(16,185,129,0.22)] hover:border-emerald-300 sm:px-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-[8.5px] font-extrabold uppercase leading-none tracking-wider text-emerald-200/90">
                    Practice · Zero Energy
                  </p>
                  <p className="mt-0.5 truncate font-display text-xs font-black uppercase leading-tight text-emerald-200 sm:text-sm">
                    Scrimmage · Free 3D
                  </p>
                </div>
                <Zap className="h-4 w-4 shrink-0 text-emerald-300" />
              </button>
            </div>
          </div>

          {/* 3. CLEAN 4-TILE BOTTOM UTILITY DOCK (Rewards | Inbox & Press | Staff & Ops | Dynasty & Museum) */}
          <div className="grid shrink-0 grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setRewardsModalOpen(true)}
              className={`mlbb-tile relative flex min-h-[42px] items-center justify-center gap-2 overflow-visible px-2.5 py-1.5 text-left sm:min-h-[46px] ${
                rewardsBadgeCount > 0
                  ? 'border-amber-300 bg-gradient-to-r from-amber-500/35 via-orange-600/25 to-[#162344]/95 text-white'
                  : 'border-amber-400/40 bg-[#142444]/95 text-slate-100 hover:border-amber-300'
              }`}
            >
              <Gift className="h-4 w-4 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <span className="block truncate text-[10.5px] font-black uppercase tracking-wide text-white sm:text-[11px]">
                  Rewards
                </span>
                <span className="hidden truncate text-[8.5px] font-semibold text-amber-200/85 sm:block">
                  Daily · Quests · Draw
                </span>
              </div>
              {rewardsBadgeCount > 0 && (
                <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white shadow ring-2 ring-[#060B16]">
                  {rewardsBadgeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setInboxSubPage(franchise.activeDilemma ? 'dilemma' : 'mail');
                setHqTab('inbox');
                if (unreadCount > 0) markInboxRead();
              }}
              className={`mlbb-tile relative flex min-h-[42px] items-center justify-center gap-2 overflow-visible px-2.5 py-1.5 text-left sm:min-h-[46px] ${
                franchise.activeDilemma
                  ? 'border-amber-300 bg-gradient-to-r from-amber-500/30 to-sky-900/90 text-white'
                  : 'border-sky-400/40 bg-gradient-to-r from-sky-600/25 to-[#122242]/95 text-slate-100 hover:border-sky-300'
              }`}
            >
              <Inbox className="h-4 w-4 shrink-0 text-sky-300" />
              <div className="min-w-0">
                <span className="block truncate text-[10.5px] font-black uppercase tracking-wide text-white sm:text-[11px]">
                  Inbox &amp; Press
                </span>
                <span className="hidden truncate text-[8.5px] font-semibold text-sky-200/80 sm:block">
                  Press · Mail · Board
                </span>
              </div>
              {(unreadCount > 0 || franchise.activeDilemma) && (
                <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white shadow ring-2 ring-[#060B16]">
                  {unreadCount + (franchise.activeDilemma ? 1 : 0)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setHqTab('operations')}
              className="mlbb-tile flex min-h-[42px] items-center justify-center gap-2 border-cyan-400/40 bg-gradient-to-r from-cyan-600/25 to-[#112340]/95 px-2.5 py-1.5 text-left text-slate-100 hover:border-cyan-300 sm:min-h-[46px]"
            >
              <Briefcase className="h-4 w-4 shrink-0 text-cyan-300" />
              <div className="min-w-0">
                <span className="block truncate text-[10.5px] font-black uppercase tracking-wide text-white sm:text-[11px]">
                  Staff &amp; Ops
                </span>
                <span className="hidden truncate text-[8.5px] font-semibold text-cyan-200/80 sm:block">
                  Directors · Deals · Kits
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setHqTab('dynasty')}
              className="mlbb-tile relative flex min-h-[42px] items-center justify-center gap-2 overflow-visible border-indigo-400/50 bg-gradient-to-r from-indigo-600/30 to-[#122242]/95 px-2.5 py-1.5 text-left text-slate-100 hover:border-indigo-300 sm:min-h-[46px]"
            >
              <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <span className="block truncate text-[10.5px] font-black uppercase tracking-wide text-white sm:text-[11px]">
                  Dynasty &amp; Museum
                </span>
                <span className="hidden truncate text-[8.5px] font-semibold text-indigo-200/80 sm:block">
                  {`${unlockedTrophyTypes}/${cabinetSlots.length} Cups · T${dynasty.current.tier}`}
                </span>
              </div>
              {claimableAchievementsCount > 0 && (
                <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white shadow ring-2 ring-[#060B16]">
                  {claimableAchievementsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {rewardsModalOpen && (
          <RewardsHubModal
            franchise={franchise}
            now={now}
            onClaimDailyLogin={claimDailyLogin}
            onClaimQuest={claimQuest}
            onClaimSponsor={claimSponsor}
            onTriggerSponsorAd={() =>
              triggerRewardedAd(
                'sponsor_double',
                '2× Sponsor Broadcast Bonus',
                `+${formatCurrency(franchise.sponsor.payoutPerClaim, true)}`
              )
            }
            onCollectDrawFrenzy={collectDrawFrenzy}
            onClose={() => setRewardsModalOpen(false)}
          />
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // LANDSCAPE LEFT-RAIL HQ SUB-ROOMS (Zero Stacked Top Bars · Full Breathing Room!)
  // -------------------------------------------------------------------------
  const hofAura = getHallOfFameAuraPct(franchise);
  const monumentLvl = franchise.legacyMonumentLevel ?? 0;
  const monumentCost = getLegacyMonumentCost(monumentLvl);
  const legendTrophies = franchise.legendTrophies ?? 0;
  const bankableLegend = Math.max(0, (franchise.pvp?.elo ?? 1000) - 1200);
  const records = franchise.clubRecords ?? createInitialClubRecords();

  const hqRooms: {
    id: Exclude<HqTab, 'overview'>;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'inbox',
      label: 'Inbox & Press',
      icon: Inbox,
      badge: unreadCount + (franchise.activeDilemma ? 1 : 0) || undefined,
    },
    { id: 'operations', label: 'Staff & Ops', icon: Briefcase },
    {
      id: 'dynasty',
      label: 'Dynasty & HoF',
      icon: Crown,
      badge: claimableAchievementsCount || undefined,
    },
    {
      id: 'expand',
      label: `Sports (${franchise.unlockedSports.length}/${SPORT_ORDER.length})`,
      icon: Layers,
      badge: unlockableReadyCount || undefined,
    },
  ];

  const activeRoom = hqRooms.find((r) => r.id === hqTab) ?? hqRooms[0];
  const ActiveRoomIcon = activeRoom.icon;
  const otherRoomsBadgeCount = hqRooms.reduce(
    (sum, r) => (r.id === hqTab ? sum : sum + (r.badge ?? 0)),
    0
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden">
      {/* SINGLE COMPACT UNIFIED SUB-BAR (~42px): [ ← Lobby ] | [ Section ▾ ] | [ Active Section Sub-Tabs ] */}
      <div className="relative z-30 flex h-[42px] shrink-0 items-center justify-between gap-1.5 rounded-xl border border-slate-800 bg-slate-950/95 px-2">
        {/* Left Cluster: Back to Lobby + Section Switcher Dropdown */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSectionMenuOpen(false);
              setHqTab('overview');
            }}
            className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-lg border border-sky-300/70 bg-gradient-to-r from-sky-400 to-blue-500 px-2.5 text-[10.5px] font-black uppercase text-slate-950 shadow-sm transition hover:brightness-110"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span>Lobby</span>
          </button>

          <div className="h-4 w-px shrink-0 bg-slate-800" />

          <div ref={sectionMenuRef} className="relative">
            <button
              type="button"
              data-sfx="tab"
              aria-haspopup="menu"
              aria-expanded={sectionMenuOpen}
              onClick={() => setSectionMenuOpen((prev) => !prev)}
              className={`relative inline-flex h-[30px] items-center gap-1.5 rounded-lg border px-2.5 text-[10.5px] font-extrabold transition sm:text-[11px] ${
                sectionMenuOpen
                  ? 'border-sky-300 bg-[#122647] text-white'
                  : 'border-sky-400/35 bg-[#0c1a34] text-sky-100 hover:border-sky-300/70 hover:text-white'
              }`}
            >
              <ActiveRoomIcon className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span className="max-w-[108px] truncate sm:max-w-[140px]">{activeRoom.label}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-sky-300 transition-transform ${
                  sectionMenuOpen ? 'rotate-180' : ''
                }`}
              />
              {otherRoomsBadgeCount > 0 && (
                <span className="pointer-events-none absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[8px] font-black text-white ring-2 ring-slate-950">
                  {otherRoomsBadgeCount}
                </span>
              )}
            </button>

            {sectionMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full z-40 mt-1.5 w-52 space-y-0.5 rounded-xl border border-sky-400/40 bg-[#0a1326] p-1 shadow-[0_14px_34px_rgba(0,0,0,0.88)]"
              >
                {hqRooms.map((room) => {
                  const Icon = room.icon;
                  const isActive = hqTab === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      role="menuitem"
                      data-sfx="tab"
                      onClick={() => {
                        setSectionMenuOpen(false);
                        setHqTab(room.id);
                        if (room.id === 'inbox') {
                          setInboxSubPage(franchise.activeDilemma ? 'dilemma' : 'mail');
                          if (unreadCount > 0) markInboxRead();
                        }
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-extrabold transition ${
                        isActive
                          ? 'bg-sky-400 text-slate-950'
                          : 'text-slate-200 hover:bg-slate-800/90 hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{room.label}</span>
                      </span>
                      {room.badge ? (
                        <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white">
                          {room.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right/Center of SAME Row: Active Section's Sub-Tabs */}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
          {hqTab === 'inbox' && (
            <div className="flex min-w-0 items-center gap-0.5 rounded-lg border border-slate-800 bg-[#081224] p-0.5">
              {(
                [
                  {
                    id: 'dilemma' as const,
                    label: 'Press Decision',
                    icon: Sparkles,
                    meta: franchise.activeDilemma ? 'Action' : 'Clear',
                    badge: franchise.activeDilemma ? 1 : 0,
                  },
                  {
                    id: 'mail' as const,
                    label: 'Manager Inbox',
                    icon: Inbox,
                    meta: `${inbox.length}`,
                    badge: unreadCount,
                  },
                  {
                    id: 'board' as const,
                    label: 'Board Vision',
                    icon: ShieldCheck,
                    meta: `${board.confidence}%`,
                    badge: 0,
                  },
                ]
              ).map((item) => {
                const Icon = item.icon;
                const active = inboxSubPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-sfx="tab"
                    onClick={() => setInboxSubPage(item.id)}
                    className={`inline-flex h-[26px] min-w-0 items-center gap-1 rounded-md px-2 text-[10px] font-extrabold transition sm:gap-1.5 sm:px-2.5 sm:text-[10.5px] ${
                      active
                        ? 'bg-sky-400 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    <span
                      className={`hidden font-mono-num text-[9.5px] font-bold lg:inline ${
                        active ? 'text-slate-900/80' : 'text-slate-400'
                      }`}
                    >
                      {item.meta}
                    </span>
                    {item.badge > 0 && (
                      <span className="flex h-3.5 min-w-3.5 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[8px] font-black text-white">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {hqTab === 'operations' && (
            <div className="flex min-w-0 items-center gap-0.5 rounded-lg border border-slate-800 bg-[#081224] p-0.5">
              {(
                [
                  {
                    id: 'staff' as const,
                    label: 'Club Directors',
                    icon: Users,
                    meta: `${STAFF_ROLES_ORDER.length}`,
                  },
                  {
                    id: 'commercial' as const,
                    label: 'Tickets & Deals',
                    icon: Ticket,
                    meta:
                      (franchise.ticketPriceTier ?? 'standard') === 'premium'
                        ? 'VIP'
                        : (franchise.ticketPriceTier ?? 'standard') === 'low'
                          ? 'Fan'
                          : 'Std',
                  },
                  {
                    id: 'kits' as const,
                    label: 'Kit Designer',
                    icon: Palette,
                    meta: 'Home/Away',
                  },
                ]
              ).map((item) => {
                const Icon = item.icon;
                const active = opsSubPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-sfx="tab"
                    onClick={() => setOpsSubPage(item.id)}
                    className={`inline-flex h-[26px] min-w-0 items-center gap-1 rounded-md px-2 text-[10px] font-extrabold transition sm:gap-1.5 sm:px-2.5 sm:text-[10.5px] ${
                      active
                        ? 'bg-sky-400 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    <span
                      className={`hidden font-mono-num text-[9.5px] font-bold lg:inline ${
                        active ? 'text-slate-900/80' : 'text-slate-400'
                      }`}
                    >
                      {item.meta}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {hqTab === 'dynasty' && (
            <div className="flex min-w-0 items-center gap-0.5 rounded-lg border border-slate-800 bg-[#081224] p-0.5">
              {(
                [
                  {
                    id: 'trophies' as const,
                    label: 'Trophy Museum',
                    icon: Trophy,
                    meta: `${unlockedTrophyTypes}/${cabinetSlots.length}`,
                    badge: 0,
                  },
                  {
                    id: 'rank' as const,
                    label: 'Dynasty Rank',
                    icon: Crown,
                    meta: `T${dynasty.current.tier}`,
                    badge: doctrineProgress.availablePoints,
                  },
                  {
                    id: 'achievements' as const,
                    label: 'Achievements',
                    icon: Sparkles,
                    meta: `${achievementsMeta.unlockedCount}/${achievementsMeta.totalCount}`,
                    badge: claimableAchievementsCount,
                  },
                  {
                    id: 'records' as const,
                    label: 'Records & HoF',
                    icon: Award,
                    meta: `${hallOfFame.length}`,
                    badge: 0,
                  },
                ]
              ).map((item) => {
                const Icon = item.icon;
                const active = dynastySubPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-sfx="tab"
                    onClick={() => setDynastySubPage(item.id)}
                    className={`inline-flex h-[26px] min-w-0 items-center gap-1 rounded-md px-1.5 text-[10px] font-extrabold transition sm:gap-1.5 sm:px-2 sm:text-[10.5px] ${
                      active
                        ? 'bg-sky-400 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    <span
                      className={`hidden font-mono-num text-[9.5px] font-bold lg:inline ${
                        active ? 'text-slate-900/80' : 'text-slate-400'
                      }`}
                    >
                      {item.meta}
                    </span>
                    {item.badge > 0 && (
                      <span className="flex h-3.5 min-w-3.5 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[8px] font-black text-white">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {hqTab === 'expand' && (
            <span className="rounded-lg border border-sky-400/30 bg-[#0d1930] px-2.5 py-1 font-mono-num text-[10px] font-bold text-sky-200">
              {franchise.unlockedSports.length}/{SPORT_ORDER.length} Active ·{' '}
              {lockedSports.length === 0 ? 'All Unlocked' : `${lockedSports.length} Remaining`}
            </span>
          )}
        </div>
      </div>

      {/* FULL-WIDTH CONTENT STAGE */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* SUB-ROOM: EXPAND TO ALL 8 SPORTS */}
        {hqTab === 'expand' && (
          <section className="surface-card flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-2xl p-3.5">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/20 pb-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Multi-Sport Expansion ({franchise.unlockedSports.length}/{SPORT_ORDER.length} Active)
                </p>
                <h2 className="font-display text-lg font-extrabold uppercase text-white sm:text-xl">
                  Found New Sport Divisions
                </h2>
              </div>
              <span className="rounded-lg border border-sky-400/30 bg-[#0d1930] px-2.5 py-1 text-xs font-bold text-sky-200">
                {lockedSports.length === 0 ? 'All 8 Active' : `${lockedSports.length} Remaining`}
              </span>
            </div>

            {lockedSports.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-950/20 p-6 text-center">
                <Trophy className="h-8 w-8 text-amber-300" />
                <p className="font-display text-lg font-extrabold uppercase text-white">
                  Complete 8-Division Omni-Club Active!
                </p>
                <p className="max-w-md text-xs text-slate-300">
                  Every sport division is founded and competing. Switch between all 8 divisions anytime from the Lobby or Squad tabs.
                </p>
              </div>
            ) : (
              <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1 lg:grid-cols-3">
                {lockedSports.map((sportId) => {
                  const cfg = getSportConfig(sportId);
                  const check = checkSportUnlock(franchise, sportId, now);
                  const req = cfg.unlockRequirements;
                  return (
                    <div
                      key={sportId}
                      className="mlbb-tile flex flex-col justify-between gap-2 border-sky-400/25 bg-[#0d1930] p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: cfg.accentColor }} />
                          <h3 className="font-display text-base font-extrabold uppercase text-white">{cfg.name}</h3>
                        </div>
                        <p className="mt-1 text-xs leading-snug text-slate-200">{cfg.tagline}</p>
                        <p className="mt-1.5 font-mono-num text-[11px] font-bold text-sky-300">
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
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black uppercase ${
                          check.canUnlock
                            ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                            : 'border border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {check.canUnlock ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                        <span>{check.canUnlock ? 'Found Division' : 'Locked'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SUB-ROOM: INBOX, PRESS CONFERENCES & BOARD CONFIDENCE */}
        {hqTab === 'inbox' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {inboxSubPage === 'dilemma' ? (
              franchise.activeDilemma ? (
                <div className="fm-scroll-pane flex min-h-0 flex-1 justify-center px-1 py-1">
                  <div className="my-auto w-full max-w-3xl">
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
              ) : (
                <section className="surface-card flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 rounded-2xl p-6 text-center">
                  <Sparkles className="h-7 w-7 text-sky-400" />
                  <h3 className="font-display text-lg font-extrabold uppercase text-white">
                    No Urgent Press Decisions
                  </h3>
                  <p className="max-w-md text-xs text-slate-300">
                    All media briefings and locker-room questions are settled. New press dilemmas appear after key matches and transfers.
                  </p>
                  <button
                    type="button"
                    onClick={() => setInboxSubPage('mail')}
                    className="rounded-lg bg-sky-400 px-3.5 py-1.5 text-xs font-extrabold uppercase text-slate-950 hover:bg-sky-300"
                  >
                    Open Manager Inbox
                  </button>
                </section>
              )
            ) : inboxSubPage === 'board' ? (
              <section className="surface-card flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-2xl p-3.5">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-sky-400/20 pb-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-emerald-400" />
                    <h3 className="font-display text-lg font-extrabold uppercase text-white">
                      Board Confidence · {board.confidence}%
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {franchise.dilemmaMatchBuff && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-950/35 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                        <Sparkles className="h-3 w-3 text-emerald-400" />
                        {franchise.dilemmaMatchBuff.label}
                      </span>
                    )}
                    <div className="h-2.5 w-40 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          board.confidence >= 65 ? 'bg-emerald-400' : board.confidence >= 45 ? 'bg-amber-400' : 'bg-rose-500'
                        }`}
                        style={{ width: `${board.confidence}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1">
                  {board.objectives.map((obj) => (
                    <div
                      key={obj.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-sky-400/20 bg-[#0d1930] p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white">{obj.title}</p>
                        <p className="mt-1 font-mono-num text-[11px] text-emerald-300">
                          +{formatCurrency(obj.rewardCash, true)} · +{obj.rewardPrestige} Prestige
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!obj.completed || obj.claimed}
                        onClick={() => claimBoardGoal(obj.id)}
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                          obj.claimed
                            ? 'bg-slate-900 text-slate-400'
                            : obj.completed
                              ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                              : 'border border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {obj.claimed ? 'Claimed' : obj.completed ? 'Claim Grant' : 'Pending'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <section className="surface-card flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-2xl p-3.5">
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/20 pb-2">
                  <div className="flex items-center gap-2">
                    <Inbox className="h-4 w-4 text-sky-400" />
                    <h3 className="font-display text-lg font-extrabold uppercase text-white">
                      Manager Inbox ({inbox.length})
                    </h3>
                  </div>
                  {franchise.dilemmaMatchBuff && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-950/35 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                      <Sparkles className="h-3 w-3 text-emerald-400" />
                      {franchise.dilemmaMatchBuff.label}
                    </span>
                  )}
                </div>
                <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1">
                  {inbox.map((msg) => (
                    <div
                      key={msg.id}
                      className="flex flex-col justify-between rounded-xl border border-sky-400/20 bg-[#0d1930] p-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-sky-500/25 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-200">
                            {msg.sender}
                          </span>
                          <span className="font-mono-num text-[10px] text-slate-300">
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-white">{msg.subject}</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-200">{msg.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* SUB-ROOM: STAFF, COMMERCIAL OPS & KIT STUDIO */}
        {hqTab === 'operations' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {opsSubPage === 'staff' && (
              <section className="surface-card flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-2xl p-3.5">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 pb-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-sky-400" />
                    <h2 className="font-display text-lg font-extrabold uppercase text-white">
                      Backroom Staff &amp; Coaches
                    </h2>
                    <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono-num text-[10px] font-bold text-amber-300">
                      Payroll: {formatCurrency(getTotalStaffMatchWage(staff), true)}/M
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[10.5px]">
                      <button
                        type="button"
                        onClick={() => setStaffViewTab('roster')}
                        className={`rounded-md px-2.5 py-0.5 font-bold ${
                          staffViewTab === 'roster' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Current Staff (8)
                      </button>
                      <button
                        type="button"
                        onClick={() => setStaffViewTab('market')}
                        className={`rounded-md px-2.5 py-0.5 font-bold ${
                          staffViewTab === 'market' ? 'bg-emerald-400 text-slate-950' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Hire Market ({(franchise.staffMarket ?? []).length})
                      </button>
                    </div>
                    {staffViewTab === 'market' && (
                      <button
                        type="button"
                        disabled={franchise.treasury < 15_000}
                        onClick={refreshStaffCandidates}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-bold text-slate-200 hover:text-white disabled:opacity-40"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Scout €15k</span>
                      </button>
                    )}
                  </div>
                </div>

                {staffViewTab === 'roster' ? (
                  <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1 lg:grid-cols-4">
                    {STAFF_ROLES_ORDER.map((role) => {
                      const spec = STAFF_ROLE_SPECS[role];
                      const mem = staff[role] ?? { role, level: 0, name: 'Vacant' };
                      const nextCost =
                        Math.round((spec.baseHireCost * Math.pow(1.62, mem.level)) / 5000) * 5000;
                      const isMax = mem.level >= MAX_STAFF_LEVEL;
                      const wage = mem.wagePerMatch ?? computeStaffWagePerMatch(role, mem.level);
                      const stars = mem.stars ?? (mem.level > 0 ? Math.min(5, Math.max(1, Math.ceil((mem.level / MAX_STAFF_LEVEL) * 5))) : 0);
                      return (
                        <div
                          key={role}
                          className="mlbb-tile flex flex-col justify-between gap-2 border-sky-400/25 bg-[#0d1930] p-2.5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <div className="flex min-w-0 items-center gap-1">
                                <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                <h3 className="truncate text-xs font-extrabold text-white">{spec.title}</h3>
                              </div>
                              {mem.level > 0 && (
                                <button
                                  type="button"
                                  onClick={() => fireStaff(role)}
                                  title="Release staff to save per-match wages"
                                  className="rounded p-0.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="rounded bg-sky-500/25 px-1.5 py-0.5 font-mono-num text-[9.5px] font-bold text-sky-200">
                                {mem.level === 0 ? 'Vacant' : `Lv.${mem.level}/${MAX_STAFF_LEVEL} · ${mem.name}`}
                              </span>
                              {stars > 0 && (
                                <span className="text-[9.5px] text-amber-400">{formatStars(stars)}</span>
                              )}
                            </div>
                            {mem.level > 0 && (
                              <p className="mt-1 font-mono-num text-[9.5px] text-amber-300">
                                Wage: {formatCurrency(wage, true)}/match
                                {mem.specialty ? ` · ${mem.specialty}` : ''}
                              </p>
                            )}
                            <p className="mt-1 text-[10.5px] leading-snug text-slate-200">{spec.effect}</p>
                          </div>
                          <button
                            type="button"
                            disabled={isMax || franchise.treasury < nextCost}
                            onClick={() => hireOrUpgradeStaff(role)}
                            className="w-full rounded-lg bg-sky-400 py-1.5 text-[10.5px] font-black uppercase text-slate-950 hover:bg-sky-300 disabled:bg-slate-900 disabled:text-slate-400"
                          >
                            {isMax ? 'Mythic Max' : `${mem.level === 0 ? 'Hire' : 'Promote'} · ${formatCurrency(nextCost, true)}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1 lg:grid-cols-4">
                    {(franchise.staffMarket && franchise.staffMarket.length > 0
                      ? franchise.staffMarket
                      : generateStaffMarket(franchise.prestige)
                    ).map((cand) => {
                      const spec = STAFF_ROLE_SPECS[cand.role];
                      const canAfford = franchise.treasury >= cand.hireFee;
                      return (
                        <div
                          key={cand.id}
                          className="mlbb-tile flex flex-col justify-between gap-2 border-emerald-400/25 bg-[#0d1930] p-2.5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                                {spec.title}
                              </span>
                              <span className="text-[10px] text-amber-400">{formatStars(cand.stars)}</span>
                            </div>
                            <p className="mt-1 truncate text-xs font-extrabold text-white">
                              {getCountryFlag(cand.nationality)} {cand.name}
                            </p>
                            <p className="mt-0.5 font-mono-num text-[10px] text-sky-300">
                              Lv.{cand.level} · {cand.specialty}
                            </p>
                            <p className="mt-0.5 font-mono-num text-[10px] text-amber-300">
                              Salary: {formatCurrency(cand.wagePerMatch, true)}/match
                            </p>
                            <p className="mt-1 text-[10px] leading-snug text-slate-300">{spec.effect}</p>
                          </div>
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => hireStaffFromMarket(cand.id)}
                            className="w-full rounded-lg bg-emerald-400 py-1.5 text-[10.5px] font-black uppercase text-slate-950 hover:bg-emerald-300 disabled:bg-slate-900 disabled:text-slate-400"
                          >
                            Hire · {formatCurrency(cand.hireFee, true)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {opsSubPage === 'commercial' && (
              <div className="grid min-h-0 flex-1 grid-cols-[0.82fr_1.18fr] gap-2.5 overflow-hidden">
                <section className="surface-card fm-scroll-pane flex min-h-0 flex-col gap-2.5 rounded-2xl p-3.5">
                  <div className="flex shrink-0 items-center gap-2 border-b border-sky-400/20 pb-2">
                    <Ticket className="h-4 w-4 text-emerald-400" />
                    <h3 className="font-display text-lg font-bold uppercase text-white">
                      Matchday Ticket Strategy
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {([
                      { id: 'low', title: 'Fan Friendly', desc: '99% Fill · +3% Home Boost' },
                      { id: 'standard', title: 'Balanced', desc: 'Steady attendance & revenue' },
                      { id: 'premium', title: 'VIP Pricing', desc: '+28% Price/Seat · Peak cash' },
                    ] as const).map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setTicketTier(tier.id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                          (franchise.ticketPriceTier ?? 'standard') === tier.id
                            ? 'border-emerald-400 bg-emerald-500/20 text-white'
                            : 'border-sky-400/20 bg-[#0d1930] text-slate-200 hover:border-sky-400/50'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold">{tier.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-200">{tier.desc}</p>
                        </div>
                        {(franchise.ticketPriceTier ?? 'standard') === tier.id && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        )}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="surface-card fm-scroll-pane flex min-h-0 flex-col gap-2.5 rounded-2xl p-3.5">
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/20 pb-2">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-amber-400" />
                      <h3 className="font-display text-lg font-bold uppercase text-white">
                        Multi-Clause Sponsor Offers
                      </h3>
                    </div>
                    <span className="text-[10px] font-bold text-slate-300">
                      Active: {franchise.sponsor.name}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {(franchise.sponsorOffers && franchise.sponsorOffers.length > 0
                      ? franchise.sponsorOffers
                      : generateSponsorOffers(franchise.prestige, staff.commercial_dir?.level ?? 0)
                    ).map((offer) => (
                      <div
                        key={offer.id}
                        className="rounded-xl border border-sky-400/25 bg-[#0d1930] p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <SponsorLogo brandId={offer.brandId} name={offer.name} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-extrabold text-white">{offer.name}</p>
                              <p className="truncate text-[10px] text-slate-300">
                                {offer.durationMatches} Matches · Upfront{' '}
                                <strong className="text-emerald-300">+{formatCurrency(offer.signingBonus, true)}</strong> · Base{' '}
                                <strong className="text-sky-300">+{formatCurrency(offer.basePerMatch, true)}/M</strong>
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => signSponsorDeal(offer.id)}
                            className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-[10.5px] font-black uppercase text-slate-950 hover:bg-amber-300"
                          >
                            Sign Deal
                          </button>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {offer.clauses.map((cl) => (
                            <span
                              key={cl.id}
                              className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                                cl.amount < 0
                                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                                  : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                              }`}
                            >
                              {cl.label}
                            </span>
                          ))}
                        </div>
                      </div>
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

        {/* SUB-ROOM: DYNASTY, MUSEUM, ACHIEVEMENTS, RECORDS & HALL OF FAME */}
        {hqTab === 'dynasty' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {(dynastySubPage === 'trophies' || dynastySubPage === 'achievements') && (
              <div className="min-h-0 flex-1 overflow-hidden">
                <TrophyAndAchievementsPanel
                  franchise={franchise}
                  onlineClubs={onlineClubs}
                  currentUid={user?.uid}
                  onClaimAchievement={claimAchievement}
                  mode={dynastySubPage}
                />
              </div>
            )}

            {dynastySubPage === 'rank' && (
              <section className="surface-card fm-scroll-pane flex min-h-0 flex-1 flex-col gap-2.5 rounded-2xl p-3.5">
                {/* Dynasty Rank Header: Tier + Available Doctrine Points + Key Counters */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-sky-400/20 pb-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono-num text-[10px] font-extrabold uppercase text-amber-300">
                        Tier {dynasty.current.tier}/10
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono-num text-[10px] font-extrabold ${
                          doctrineProgress.availablePoints > 0
                            ? 'border-rose-400/80 bg-rose-500/20 text-rose-100 shadow-[0_0_12px_rgba(244,63,94,0.3)] ring-1 ring-rose-500/45'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {doctrineProgress.availablePoints > 0 && (
                          <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e]" />
                        )}
                        <span>
                          {doctrineProgress.availablePoints} Doctrine Pt{doctrineProgress.availablePoints === 1 ? '' : 's'} Available
                        </span>
                      </span>
                      <span className="rounded-md border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono-num text-[10px] font-bold text-sky-200">
                        {doctrineProgress.spentPoints}/9 Active
                      </span>
                    </div>
                    <h2 className={`mt-1 font-display text-xl font-extrabold uppercase leading-tight sm:text-2xl ${dynasty.current.colorClass}`}>
                      {dynasty.current.title}
                    </h2>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="rounded-lg border border-sky-400/20 bg-[#0d1930] px-2.5 py-1.5">
                      <p className="font-mono-num text-sm font-extrabold text-amber-300">{dynasty.score}</p>
                      <p className="text-[9.5px] font-semibold text-slate-300">Dynasty Pts</p>
                    </div>
                    <div className="rounded-lg border border-sky-400/20 bg-[#0d1930] px-2.5 py-1.5">
                      <p className="font-mono-num text-sm font-extrabold text-white">{franchise.prestige}</p>
                      <p className="text-[9.5px] font-semibold text-slate-300">Prestige</p>
                    </div>
                    <div className="rounded-lg border border-sky-400/20 bg-[#0d1930] px-2.5 py-1.5">
                      <p className="font-mono-num text-sm font-extrabold text-white">
                        {unlockedTrophyTypes}/{cabinetSlots.length}
                      </p>
                      <p className="text-[9.5px] font-semibold text-slate-300">Museum</p>
                    </div>
                    <div className="rounded-lg border border-sky-400/20 bg-[#0d1930] px-2.5 py-1.5">
                      <p className="font-mono-num text-sm font-extrabold text-emerald-300">+{hofAura}%</p>
                      <p className="text-[9.5px] font-semibold text-slate-300">HoF Aura</p>
                    </div>
                  </div>
                </div>

                {/* Compact 2-Column Legacy Row ABOVE President's Doctrine */}
                <div className="grid shrink-0 grid-cols-2 gap-2.5">
                  <div className="flex flex-col justify-between gap-2 rounded-xl border border-amber-400/40 bg-gradient-to-br from-amber-950/35 to-[#0b152b] p-2.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-amber-300 sm:text-sm">
                          <Landmark className="h-3.5 w-3.5 shrink-0" /> Club Legacy Monument
                        </span>
                        <span className="shrink-0 rounded-md bg-amber-500/20 px-2 py-0.5 font-mono-num text-[10.5px] font-bold text-amber-200">
                          Tier {monumentLvl} · ∞
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-200">
                        Each tier permanently adds <strong>+150 Prestige</strong> &amp; <strong>+300 Dynasty Pts</strong> to your club&apos;s legacy score.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={franchise.treasury < monumentCost}
                      onClick={upgradeLegacyMonument}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-400 py-1.5 text-[11px] font-black uppercase text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-400"
                    >
                      <Landmark className="h-3.5 w-3.5" />
                      <span>Build Tier {monumentLvl + 1} · {formatCurrency(monumentCost, true)}</span>
                    </button>
                  </div>

                  <div className="flex flex-col justify-between gap-2 rounded-xl border border-sky-400/40 bg-gradient-to-br from-sky-950/35 to-[#0b152b] p-2.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-sky-300 sm:text-sm">
                          <Crown className="h-3.5 w-3.5 shrink-0" /> Legends League Reset
                        </span>
                        <span className="shrink-0 rounded-md bg-sky-500/20 px-2 py-0.5 font-mono-num text-[10.5px] font-bold text-sky-200">
                          ELO {franchise.pvp.elo} · {legendTrophies} 🏆
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-200">
                        Bank PvP ELO above 1,200 into permanent <strong>Legend Trophies</strong> plus a cash &amp; token bounty.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={bankableLegend < 25}
                      onClick={claimLegendCycle}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-400 py-1.5 text-[11px] font-black uppercase text-slate-950 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-400"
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

                {/* President's Doctrine — 3-Column Executive Philosophy Grid */}
                <div
                  className={`rounded-xl border bg-[#0a1529]/95 p-3 transition-colors ${
                    doctrineProgress.availablePoints > 0
                      ? 'border-rose-400/65 shadow-[0_0_20px_rgba(244,63,94,0.16)] ring-1 ring-rose-500/30'
                      : 'border-cyan-400/35'
                  }`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {doctrineProgress.availablePoints > 0 && (
                          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e]" />
                        )}
                        <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-white sm:text-base">
                          President&apos;s Doctrine
                        </h3>
                      </div>
                      <p className="text-[10.5px] text-slate-300">
                        Each new Dynasty Tier grants +1 free Doctrine Point for permanent club-wide executive perks.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono-num text-[10.5px] font-bold">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 ${
                          doctrineProgress.availablePoints > 0
                            ? 'border-rose-400/80 bg-rose-500/20 text-rose-100 shadow-[0_0_12px_rgba(244,63,94,0.3)] ring-1 ring-rose-500/45'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {doctrineProgress.availablePoints > 0 && (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                            {doctrineProgress.availablePoints}
                          </span>
                        )}
                        <span>
                          {doctrineProgress.availablePoints > 0
                            ? `Pt${doctrineProgress.availablePoints === 1 ? '' : 's'} Available`
                            : '0 Pts Available'}
                        </span>
                      </span>
                      <span className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-sky-200">
                        {doctrineProgress.spentPoints}/9 Active
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {DOCTRINE_PILLARS.map((pillar) => (
                      <div
                        key={pillar.id}
                        className="flex flex-col gap-1.5 rounded-xl border border-slate-800 bg-[#0d1930]/95 p-2.5"
                      >
                        <div className="shrink-0">
                          <p className={`inline-block rounded border px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${pillar.accentClass}`}>
                            {pillar.title}
                          </p>
                          <p className="mt-1 min-h-[26px] text-[9.5px] leading-snug text-slate-400">
                            {pillar.subtitle}
                          </p>
                        </div>
                        <div className="grid flex-1 grid-rows-3 gap-1.5">
                          {pillar.perks.map((perkId) => {
                            const perk = DOCTRINE_PERKS[perkId];
                            const unlocked = doctrineProgress.unlockedPerks.includes(perkId);
                            const canUnlock = !unlocked && doctrineProgress.availablePoints > 0;
                            return (
                              <div
                                key={perkId}
                                className={`flex flex-col justify-between rounded-lg border p-2 ${
                                  unlocked
                                    ? 'border-emerald-400/50 bg-emerald-500/12'
                                    : 'border-slate-800 bg-slate-950/75'
                                }`}
                              >
                                <div>
                                  <div className="space-y-0.5">
                                    <p className="text-[11px] font-extrabold leading-tight text-white">
                                      {perk.title}
                                    </p>
                                    <span className="inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono-num text-[9px] font-bold leading-none text-emerald-300 ring-1 ring-emerald-400/25">
                                      {perk.shortEffect}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-[9.5px] leading-snug text-slate-300">
                                    {perk.description}
                                  </p>
                                </div>
                                <div className="mt-1.5">
                                  {unlocked ? (
                                    <span className="inline-flex items-center gap-1 text-[9.5px] font-extrabold uppercase text-emerald-300">
                                      <CheckCircle2 className="h-3 w-3" /> Active Club-Wide
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canUnlock}
                                      onClick={() => unlockClubDoctrine(perkId)}
                                      className={`w-full rounded-md py-1 text-[10px] font-extrabold uppercase transition ${
                                        canUnlock
                                          ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                                          : 'border border-slate-800 bg-slate-900 text-slate-400'
                                      }`}
                                    >
                                      {canUnlock
                                        ? 'Unlock · 1 Doctrine Pt'
                                        : `Unlock at Tier ${dynasty.current.tier + 1}`}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {dynastySubPage === 'records' && (
              <div className="grid min-h-0 flex-1 grid-cols-[1fr_1.35fr] gap-2.5 overflow-hidden">
                <section className="surface-card fm-scroll-pane flex min-h-0 flex-col gap-3 rounded-2xl border border-amber-400/30 p-3.5">
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/20 pb-2.5">
                    <h3 className="min-w-0 font-display text-base font-extrabold uppercase leading-tight text-white sm:text-lg">
                      All-Time Club Records Book
                    </h3>
                    <span className="shrink-0 whitespace-nowrap rounded-md border border-emerald-400/30 bg-emerald-500/20 px-2 py-0.5 font-mono-num text-xs font-bold text-emerald-300">
                      Streak: {records.currentWinStreak}W
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] p-3">
                      <p className="text-[10px] font-bold uppercase text-slate-300">Biggest Win</p>
                      <p className="mt-1 text-xs font-bold leading-snug text-white">
                        {records.biggestWinSummary}
                      </p>
                    </div>
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] p-3">
                      <p className="text-[10px] font-bold uppercase text-slate-300">Longest Win Streak</p>
                      <p className="mt-1 font-mono-num text-lg font-extrabold text-amber-300">
                        {records.longestWinStreak} Matches
                      </p>
                    </div>
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] p-3">
                      <p className="text-[10px] font-bold uppercase text-slate-300">Peak Match Rating</p>
                      <p className="mt-1 text-xs font-bold leading-snug text-sky-300">
                        {records.highestMatchRatingSummary}
                      </p>
                    </div>
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] p-3">
                      <p className="text-[10px] font-bold uppercase text-slate-300">All-Time Wins / Goals</p>
                      <p className="mt-1 font-mono-num text-base font-extrabold text-emerald-300">
                        {records.totalWins}W · {records.totalGoalsOrPoints.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="surface-card flex min-h-0 flex-col gap-2.5 overflow-hidden rounded-2xl p-3.5">
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 pb-2">
                    <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/85 p-0.5 text-[10.5px]">
                      <button
                        type="button"
                        data-sfx="tab"
                        onClick={() => setRecordsRightTab('hof')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition ${
                          recordsRightTab === 'hof'
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <Award className="h-3 w-3" />
                        <span>Hall of Fame</span>
                      </button>
                      <button
                        type="button"
                        data-sfx="tab"
                        onClick={() => setRecordsRightTab('rivalries')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition ${
                          recordsRightTab === 'rivalries'
                            ? 'bg-rose-500 text-white'
                            : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <Swords className="h-3 w-3" />
                        <span>Rivalries ({sortedRivalries.length})</span>
                      </button>
                      <button
                        type="button"
                        data-sfx="tab"
                        onClick={() => setRecordsRightTab('honors')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition ${
                          recordsRightTab === 'honors'
                            ? 'bg-sky-400 text-slate-950'
                            : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <Trophy className="h-3 w-3" />
                        <span>Season Honors ({seasonHonorsArchive.length})</span>
                      </button>
                    </div>
                    {recordsRightTab === 'hof' && (
                      <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono-num text-xs font-bold text-amber-200">
                        +{hofAura}% Aura
                      </span>
                    )}
                  </div>

                  {recordsRightTab === 'hof' && (
                    hallOfFame.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0d1930] p-5 text-center text-xs leading-relaxed text-slate-200">
                        No jerseys retired yet. Induct an Age 30+ veteran or 85+ OVR star via their Squad Dossier!
                      </div>
                    ) : (
                      <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1">
                        {hallOfFame.map((leg) => {
                          const cfg = getSportConfig(leg.sportId);
                          return (
                            <AthleteCard
                              key={leg.id}
                              variant="compact"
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
                              subtitle={`${cfg.shortName} · Peak ${leg.peakOverall} OVR · Retired`}
                            />
                          );
                        })}
                      </div>
                    )
                  )}

                  {recordsRightTab === 'rivalries' && (
                    sortedRivalries.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0d1930] p-5 text-center text-xs leading-relaxed text-slate-200">
                        Play League &amp; Cup fixtures across your divisions to build your all-time Multi-Sport Rivalry Ledger!
                      </div>
                    ) : (
                      <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 pr-1">
                        {sortedRivalries.map((riv) => {
                          const latestLoss = riv.lastThree[0]?.outcome === 'L';
                          const streakLabel =
                            riv.currentStreak > 0
                              ? `${riv.currentStreak}W Streak`
                              : riv.currentStreak < 0
                                ? `${Math.abs(riv.currentStreak)}L Skid`
                                : 'Even';
                          return (
                            <div
                              key={riv.key}
                              className="rounded-xl border border-slate-800 bg-[#0d1930] p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/20"
                                    style={{ backgroundColor: riv.primaryColor }}
                                  />
                                  <span className="truncate text-xs font-extrabold text-white">
                                    {riv.clubName}
                                  </span>
                                  {latestLoss && (
                                    <span className="rounded border border-rose-400/60 bg-rose-500/20 px-1.5 py-0.5 text-[8.5px] font-black uppercase text-rose-200">
                                      Grudge Live
                                    </span>
                                  )}
                                </div>
                                <div className="flex shrink-0 items-center gap-2 font-mono-num text-[11px]">
                                  <span className="font-extrabold text-white">
                                    {riv.wins}W–{riv.draws}D–{riv.losses}L
                                  </span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                      riv.currentStreak > 0
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : riv.currentStreak < 0
                                          ? 'bg-rose-500/20 text-rose-300'
                                          : 'bg-slate-800 text-slate-300'
                                    }`}
                                  >
                                    {streakLabel}
                                  </span>
                                </div>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {riv.lastThree.map((snap, i) => {
                                  const spName = getSportConfig(snap.sportId).shortName;
                                  const resTone =
                                    snap.outcome === 'W'
                                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                                      : snap.outcome === 'L'
                                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                                        : 'border-amber-500/40 bg-amber-500/15 text-amber-200';
                                  return (
                                    <span
                                      key={`${riv.key}-${i}`}
                                      className={`rounded-md border px-1.5 py-0.5 font-mono-num text-[9.5px] font-bold ${resTone}`}
                                    >
                                      {spName}: {snap.outcome} {snap.userScore}–{snap.oppScore}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  )}

                  {recordsRightTab === 'honors' && (
                    seasonHonorsArchive.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0d1930] p-5 text-center text-xs leading-relaxed text-slate-200">
                        Complete a 22-round season in any sport division to archive your Club MVPs &amp; Top Performers here.
                      </div>
                    ) : (
                      <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 pr-1">
                        {seasonHonorsArchive.map((h) => {
                          const cfg = getSportConfig(h.sportId);
                          return (
                            <div
                              key={h.id}
                              className="rounded-xl border border-sky-400/25 bg-[#0d1930] p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full"
                                    style={{ backgroundColor: cfg.accentColor }}
                                  />
                                  <span className="text-xs font-extrabold text-white">
                                    {cfg.shortName} · Season {h.season}
                                  </span>
                                </div>
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[9.5px] font-bold text-amber-200">
                                  Finished #{h.userRank} · Tier {h.divisionTier}
                                </span>
                              </div>
                              <div className="mt-1.5 grid grid-cols-2 gap-2 text-[10.5px]">
                                <div className="rounded-lg border border-amber-400/25 bg-slate-950/70 px-2 py-1">
                                  <span className="block text-[9px] font-bold uppercase text-amber-300">Club MVP</span>
                                  <span className="block truncate font-bold text-white">{h.mvpName}</span>
                                  <span className="font-mono-num text-[9.5px] text-slate-400">{h.mvpStatLine}</span>
                                </div>
                                <div className="rounded-lg border border-emerald-400/25 bg-slate-950/70 px-2 py-1">
                                  <span className="block text-[9px] font-bold uppercase text-emerald-300">Top Performer</span>
                                  <span className="block truncate font-bold text-white">{h.topPerformerName}</span>
                                  <span className="font-mono-num text-[9.5px] text-slate-400">{h.topPerformerStatLine}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
