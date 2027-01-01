import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  CheckCircle2,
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
  SPONSOR_TIERS,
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
import { DrawFrenzyModal } from '../components/shared/DrawFrenzyModal';
import { KitDesignerPanel } from '../components/shared/KitDesignerPanel';
import { ManagerDilemmaCard } from '../components/shared/ManagerDilemmaCard';
import { MatchOddsBar } from '../components/shared/MatchOddsBar';
import { useCompactLandscape } from '../components/shared/PagerBar';
import { SponsorLogo } from '../components/shared/SponsorLogo';
import { SportPills } from '../components/shared/SportPills';
import { TrophyAndAchievementsPanel } from '../components/shared/TrophyAndAchievementsPanel';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';
import { getSportVenueBackdrop } from '../utils/venueArt';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  openDynastySignal?: number;
}

type HqTab = 'overview' | 'quests' | 'expand' | 'inbox' | 'operations' | 'dynasty';
type OpsSubPage = 'staff' | 'commercial' | 'kits';
type DynastySubPage = 'trophies' | 'achievements' | 'rank' | 'records';
type InboxSubPage = 'mail' | 'board' | 'dilemma';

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
  const [drawFrenzyOpen, setDrawFrenzyOpen] = useState(false);

  useEffect(() => {
    if (openDynastySignal > 0) {
      setHqTab('dynasty');
    }
  }, [openDynastySignal]);

  const questsList = franchise?.daily?.quests ?? [];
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
  const nextSponsorTier = SPONSOR_TIERS[franchise.sponsor.tierIndex + 1];

  const unlockableReadyCount = lockedSports.filter(
    (id) => checkSportUnlock(franchise, id, now).canUnlock
  ).length;

  const dynasty = getDynastyRank(franchise);
  const staff = franchise.staff ?? createInitialStaff();
  const trophies = franchise.trophies ?? [];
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
                      onClick={() => setHqTab('dynasty')}
                      className="flex min-w-0 flex-col justify-center rounded-lg border border-white/10 bg-slate-950/60 px-2 py-0.5 text-left transition hover:border-amber-400/45 sm:py-1"
                    >
                      <span className="truncate text-[7.5px] font-bold uppercase tracking-wider text-slate-400 sm:text-[8px]">
                        Museum
                      </span>
                      <div className="mt-0.5 flex items-baseline gap-1">
                        <span className="font-mono-num text-xs font-black leading-none text-amber-200 sm:text-sm">
                          {trophies.length}
                        </span>
                        <span className="truncate text-[8.5px] font-bold text-slate-300 sm:text-[9px]">
                          {`${unlockedTrophyTypes}/17 Cups`}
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

            {/* Primary Play Match CTA (Burnt-Orange / Emerald Season Claim) */}
            {activeDivision.pendingSeasonSummary ? (
              <button
                type="button"
                onClick={() => advanceSeason(franchise.activeSportId)}
                className="mlbb-tile relative w-[195px] shrink-0 overflow-hidden border-emerald-200 bg-gradient-to-r from-emerald-400 via-teal-400 to-green-500 px-3 py-1.5 text-left shadow-[0_8px_22px_rgba(16,185,129,0.38)] sm:w-[230px] lg:w-[260px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[9px] font-black uppercase tracking-wider text-slate-950/80">
                      {`Season ${activeDivision.season} Complete!`}
                    </p>
                    <p className="truncate font-display text-base font-black uppercase leading-tight text-slate-950 sm:text-lg">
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
                className="mlbb-tile relative w-[195px] shrink-0 overflow-hidden border-orange-200 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 px-3 py-1.5 text-left shadow-[0_8px_20px_rgba(234,88,12,0.4)] sm:w-[230px] lg:w-[260px]"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/20 to-transparent" />
                <div className="flex items-center justify-between gap-2">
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
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950/20 text-white">
                    <Coins className="h-4 w-4" />
                  </div>
                </div>
              </button>
            ) : (
              <button
                id="play-active-match-btn"
                type="button"
                onClick={() => playMatch(franchise.activeSportId)}
                className="mlbb-tile relative w-[195px] shrink-0 overflow-hidden border-orange-300/90 bg-gradient-to-r from-orange-600 via-amber-500 to-orange-500 px-3 py-1.5 text-left shadow-[0_8px_24px_rgba(234,88,12,0.45)] sm:w-[230px] lg:w-[260px]"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                <div className="flex items-center justify-between gap-2">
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
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950/20 text-slate-950">
                    <Play className="h-4 w-4 fill-current" />
                  </div>
                </div>
              </button>
            )}

            {/* Royal-Blue Online PvP Arena CTA */}
            <button
              type="button"
              onClick={() => onNavigate('pvp')}
              className="mlbb-tile relative w-[150px] shrink-0 overflow-hidden border-sky-300/75 bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 px-2.5 py-1.5 text-left shadow-[0_6px_18px_rgba(37,99,235,0.38)] sm:w-[180px] sm:px-3 lg:w-[215px]"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="min-w-0">
                  <p className="truncate text-[9px] font-extrabold uppercase tracking-wider text-sky-100">
                    {`Ranked · ELO ${franchise.pvp.elo}`}
                  </p>
                  <p className="mt-0.5 truncate font-display text-sm font-black uppercase leading-tight text-white sm:text-base">
                    Online PvP Arena
                  </p>
                </div>
                <Globe2 className="h-5 w-5 shrink-0 text-sky-100" />
              </div>
            </button>
          </div>

          {/* 3. FULL-WIDTH 8-TILE BOTTOM UTILITY & QUICK-LAUNCH DOCK */}
          <div className="grid shrink-0 grid-cols-8 gap-1.5">
            <button
              type="button"
              onClick={() => (franchise.daily.loginClaimed ? setHqTab('quests') : claimDailyLogin())}
              className={`mlbb-tile relative flex min-h-[40px] flex-col items-center justify-center px-1 py-1 text-center sm:min-h-[44px] ${
                !franchise.daily.loginClaimed
                  ? 'border-amber-300 bg-gradient-to-b from-amber-500/40 to-orange-600/30 text-white'
                  : 'border-amber-400/35 bg-[#142444]/95 text-slate-100 hover:border-amber-300'
              }`}
            >
              <Gift className="h-3.5 w-3.5 text-amber-300" />
              <span className="mt-0.5 w-full truncate text-[9px] font-black uppercase tracking-tight text-white">
                {franchise.daily.loginClaimed ? `Day ${franchise.daily.streak}` : 'Daily Gift'}
              </span>
              {!franchise.daily.loginClaimed && (
                <span className="absolute right-1 top-1 h-2 w-2 animate-ping rounded-full bg-amber-300" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setHqTab('quests')}
              className="mlbb-tile relative flex min-h-[40px] flex-col items-center justify-center border-emerald-400/45 bg-gradient-to-b from-emerald-600/30 to-[#12243f]/95 px-1 py-1 text-center hover:border-emerald-300 sm:min-h-[44px]"
            >
              <Flame className="h-3.5 w-3.5 text-emerald-300" />
              <span className="mt-0.5 w-full truncate text-[9px] font-black uppercase tracking-tight text-white">
                Quests
              </span>
              {claimableQuestsCount > 0 && (
                <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[8px] font-black text-slate-950">
                  {claimableQuestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawFrenzyOpen(true)}
              className={`mlbb-tile relative flex min-h-[40px] flex-col items-center justify-center px-1 py-1 text-center sm:min-h-[44px] ${
                frenzyFree
                  ? 'border-rose-400 bg-gradient-to-b from-rose-500/35 via-amber-500/25 to-[#1b1f3b]/95'
                  : 'border-rose-400/35 bg-[#192344]/95 hover:border-rose-300'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span className="mt-0.5 w-full truncate text-[9px] font-black uppercase tracking-tight text-amber-100">
                Draw Vault
              </span>
              {frenzyFree && (
                <span className="absolute right-0.5 top-0.5 rounded bg-amber-400 px-1 text-[7.5px] font-black text-slate-950">
                  FREE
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
              className={`mlbb-tile relative flex min-h-[40px] flex-col items-center justify-center px-1 py-1 text-center sm:min-h-[44px] ${
                franchise.activeDilemma
                  ? 'border-amber-300 bg-gradient-to-b from-amber-500/35 to-sky-900/85'
                  : 'border-sky-400/40 bg-gradient-to-b from-sky-600/25 to-[#122242]/95 hover:border-sky-300'
              }`}
            >
              <Inbox className="h-3.5 w-3.5 text-sky-300" />
              <span className="mt-0.5 w-full truncate text-[9px] font-black uppercase tracking-tight text-white">
                {franchise.activeDilemma ? 'Press!' : 'Press'}
              </span>
              {(unreadCount > 0 || franchise.activeDilemma) && (
                <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[8px] font-black text-white">
                  {unreadCount + (franchise.activeDilemma ? 1 : 0)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setHqTab('operations')}
              className="mlbb-tile flex min-h-[40px] flex-col items-center justify-center border-cyan-400/40 bg-gradient-to-b from-cyan-600/25 to-[#112340]/95 px-1 py-1 text-center hover:border-cyan-300 sm:min-h-[44px]"
            >
              <Briefcase className="h-3.5 w-3.5 text-cyan-300" />
              <span className="mt-0.5 w-full truncate text-[9px] font-black uppercase tracking-tight text-white">
                Staff &amp; Kits
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHqTab('expand')}
              className="mlbb-tile relative flex min-h-[40px] flex-col items-center justify-center border-indigo-400/55 bg-gradient-to-b from-indigo-600/35 to-[#122242]/95 px-1 py-1 text-center hover:border-indigo-300 sm:min-h-[44px]"
            >
              <Layers className="h-3.5 w-3.5 text-indigo-200" />
              <span className="mt-0.5 w-full truncate text-[9px] font-black uppercase tracking-tight text-white">
                {`Sports (${franchise.unlockedSports.length}/8)`}
              </span>
              {unlockableReadyCount > 0 && (
                <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[8px] font-black text-slate-950">
                  {unlockableReadyCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => playScrimmage(franchise.activeSportId)}
              title="Free 3D Scrimmage · Zero energy · Test tactics"
              className="mlbb-tile flex min-h-[40px] flex-col items-center justify-center border-emerald-400/45 bg-gradient-to-b from-emerald-600/25 to-[#0e2038]/95 px-1 py-1 text-center hover:border-emerald-300 sm:min-h-[44px]"
            >
              <Zap className="h-3.5 w-3.5 text-emerald-300" />
              <span className="mt-0.5 w-full truncate text-[9px] font-black uppercase tracking-tight text-white">
                Scrimmage
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('roster')}
              title="Top XI Tactics · Lineup, roles & instructions"
              className="mlbb-tile flex min-h-[40px] flex-col items-center justify-center border-sky-400/45 bg-gradient-to-b from-sky-600/25 to-[#0e2038]/95 px-1 py-1 text-center hover:border-sky-300 sm:min-h-[44px]"
            >
              <Swords className="h-3.5 w-3.5 text-sky-300" />
              <span className="mt-0.5 w-full truncate text-[9px] font-black uppercase tracking-tight text-white">
                Tactics
              </span>
            </button>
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
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'quests', label: 'Daily Quests', shortLabel: 'Quests', icon: Flame, badge: claimableQuestsCount || undefined },
    {
      id: 'inbox',
      label: 'Inbox & Board',
      shortLabel: 'Inbox',
      icon: Inbox,
      badge: unreadCount + (franchise.activeDilemma ? 1 : 0) || undefined,
    },
    { id: 'operations', label: 'Staff & Ops', shortLabel: 'Staff', icon: Briefcase },
    {
      id: 'dynasty',
      label: 'Dynasty & HoF',
      shortLabel: 'Dynasty',
      icon: Crown,
      badge: claimableAchievementsCount || undefined,
    },
    ...(lockedSports.length > 0
      ? [
          {
            id: 'expand' as const,
            label: `Expand (${franchise.unlockedSports.length}/8)`,
            shortLabel: 'Expand',
            icon: Layers,
            badge: unlockableReadyCount || undefined,
          },
        ]
      : []),
  ];

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* SLIM HORIZONTAL TOP TAB BAR (Fixed ← Lobby sibling + fade-masked scrollable sub-tabs) */}
      <div className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/92 px-2 py-1.5">
        {/* Pinned Return to Lobby Pill (Outside horizontal scroll container — never overlapped!) */}
        <button
          type="button"
          onClick={() => setHqTab('overview')}
          className="relative z-10 inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-sky-300/70 bg-gradient-to-r from-sky-400 to-blue-500 px-2.5 py-1 text-[11px] font-black uppercase text-slate-950 shadow-sm transition hover:brightness-110"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Lobby</span>
        </button>

        {/* Scrollable Horizontal Sub-Tabs with subtle left/right edge fade masks */}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-3 bg-gradient-to-r from-slate-950/95 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-4 bg-gradient-to-l from-slate-950/95 to-transparent" />
          <div className="fm-scroll-x no-scrollbar flex min-w-0 items-center gap-1.5 px-1">
          {hqTab === 'dynasty' &&
            ([
              {
                id: 'trophies' as const,
                label: 'Trophy Museum',
                meta: `${unlockedTrophyTypes}/${cabinetSlots.length}`,
                icon: Trophy,
                activeClass: 'border-amber-300 bg-amber-400 text-slate-950',
              },
              {
                id: 'achievements' as const,
                label: 'Achievements',
                meta: `${achievementsMeta.unlockedCount}/${achievementsMeta.totalCount}`,
                badge: claimableAchievementsCount,
                icon: Sparkles,
                activeClass: 'border-emerald-300 bg-emerald-400 text-slate-950',
              },
              {
                id: 'rank' as const,
                label: 'Dynasty Rank',
                meta: `T${dynasty.current.tier}`,
                icon: Crown,
                activeClass: 'border-sky-300 bg-sky-400 text-slate-950',
              },
              {
                id: 'records' as const,
                label: 'Records & HoF',
                meta: `${hallOfFame.length}`,
                icon: Award,
                activeClass: 'border-cyan-300 bg-cyan-400 text-slate-950',
              },
            ]).map((item) => {
              const Icon = item.icon;
              const isActive = dynastySubPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-sfx="tab"
                  onClick={() => setDynastySubPage(item.id)}
                  className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition ${
                    isActive
                      ? `${item.activeClass} shadow-sm`
                      : 'border-sky-400/20 bg-[#0c1830] text-slate-200 hover:border-sky-400/50 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                  <span
                    className={`font-mono-num text-[10px] font-bold ${
                      isActive ? 'text-slate-900/80' : 'text-slate-400'
                    }`}
                  >
                    {item.meta}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}

          {hqTab === 'operations' &&
            ([
              {
                id: 'staff' as const,
                label: 'Club Directors',
                meta: `${STAFF_ROLES_ORDER.length}`,
                icon: Users,
                activeClass: 'border-sky-300 bg-sky-400 text-slate-950',
              },
              {
                id: 'commercial' as const,
                label: 'Tickets & Deals',
                meta: franchise.ticketPriceTier ?? 'standard',
                icon: Ticket,
                activeClass: 'border-emerald-300 bg-emerald-400 text-slate-950',
              },
              {
                id: 'kits' as const,
                label: 'Kit Designer',
                meta: 'Home/Away',
                icon: Palette,
                activeClass: 'border-amber-300 bg-amber-400 text-slate-950',
              },
            ]).map((item) => {
              const Icon = item.icon;
              const isActive = opsSubPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-sfx="tab"
                  onClick={() => setOpsSubPage(item.id)}
                  className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition ${
                    isActive
                      ? `${item.activeClass} shadow-sm`
                      : 'border-sky-400/20 bg-[#0c1830] text-slate-200 hover:border-sky-400/50 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                  <span
                    className={`text-[10px] font-bold capitalize ${
                      isActive ? 'text-slate-900/80' : 'text-slate-400'
                    }`}
                  >
                    {item.meta}
                  </span>
                </button>
              );
            })}

          {hqTab === 'inbox' &&
            ([
              ...(franchise.activeDilemma
                ? [
                    {
                      id: 'dilemma' as const,
                      label: 'Press Decision!',
                      meta: 'Action',
                      icon: Sparkles,
                      activeClass: 'border-amber-300 bg-amber-400 text-slate-950',
                      urgent: true,
                    },
                  ]
                : []),
              {
                id: 'mail' as const,
                label: 'Manager Inbox',
                meta: `${inbox.length}`,
                icon: Inbox,
                activeClass: 'border-sky-300 bg-sky-400 text-slate-950',
                urgent: false,
              },
              {
                id: 'board' as const,
                label: 'Board Vision',
                meta: `${board.confidence}%`,
                icon: ShieldCheck,
                activeClass: 'border-emerald-300 bg-emerald-400 text-slate-950',
                urgent: false,
              },
            ]).map((item) => {
              const Icon = item.icon;
              const isActive = inboxSubPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-sfx="tab"
                  onClick={() => setInboxSubPage(item.id)}
                  className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition ${
                    isActive
                      ? `${item.activeClass} shadow-sm`
                      : item.urgent
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                        : 'border-sky-400/20 bg-[#0c1830] text-slate-200 hover:border-sky-400/50 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                  <span
                    className={`font-mono-num text-[10px] font-bold ${
                      isActive ? 'text-slate-900/80' : item.urgent ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {item.meta}
                  </span>
                </button>
              );
            })}

          {(hqTab === 'quests' || hqTab === 'expand') &&
            hqRooms.map((room) => {
              const Icon = room.icon;
              const isActive = hqTab === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  data-sfx="tab"
                  onClick={() => {
                    setHqTab(room.id);
                    if (room.id === 'inbox' && unreadCount > 0) markInboxRead();
                  }}
                  className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition ${
                    isActive
                      ? 'border-sky-300 bg-sky-400 text-slate-950 shadow-sm'
                      : 'border-sky-400/20 bg-[#0c1830] text-slate-200 hover:border-sky-400/50 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{room.label}</span>
                  {room.badge ? (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[9px] font-black text-slate-950">
                      {room.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Compact Right-Side HQ Room Switcher (visible when inside sub-tabbed rooms) */}
        {hqTab !== 'quests' && hqTab !== 'expand' && (
          <div className="hidden shrink-0 items-center gap-1 border-l border-slate-800 pl-2 sm:flex">
            {hqRooms.map((room) => {
              const Icon = room.icon;
              const isActive = hqTab === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  title={room.label}
                  aria-label={room.label}
                  data-sfx="tab"
                  onClick={() => {
                    setHqTab(room.id);
                    if (room.id === 'inbox' && unreadCount > 0) markInboxRead();
                  }}
                  className={`relative inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                    isActive
                      ? 'border-sky-400/70 bg-sky-500/25 text-sky-100'
                      : 'border-slate-800 bg-[#0b152a] text-slate-400 hover:border-sky-400/40 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden xl:inline">{room.shortLabel}</span>
                  {room.badge && !isActive ? (
                    <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400" />
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* FULL-WIDTH CONTENT STAGE (Reclaimed ~190px Horizontal Width!) */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* SUB-ROOM: DAILY QUESTS & SPONSOR */}
        {hqTab === 'quests' && (
          <div className="grid min-h-0 flex-1 grid-cols-[1.25fr_1fr] gap-2.5 overflow-hidden">
            <section className="surface-card flex min-h-0 flex-col overflow-hidden rounded-2xl p-3.5">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/20 pb-2">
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
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    franchise.daily.loginClaimed
                      ? 'border border-slate-700 bg-slate-900 text-slate-400'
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

              <div className="fm-scroll-pane mt-2.5 min-h-0 flex-1 space-y-2 pr-1">
                {questsList.map((q) => {
                  const done = q.progress >= q.target;
                  return (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/20 bg-[#0d1930] px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white">{q.title}</p>
                        <p className="mt-0.5 font-mono-num text-[11px] text-slate-300">
                          {Math.min(q.progress, q.target)}/{q.target} · +{formatCurrency(q.rewardCash, true)} · +{q.rewardTokens}T · +80 XP
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!done || q.claimed}
                        onClick={() => claimQuest(q.id)}
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                          q.claimed
                            ? 'bg-slate-900 text-slate-400'
                            : done
                              ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                              : 'border border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {q.claimed ? 'Done' : done ? 'Claim' : 'In Progress'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="surface-card fm-scroll-pane flex min-h-0 flex-col justify-between gap-3 rounded-2xl p-3.5">
              <div>
                <div className="flex items-center gap-3">
                  <SponsorLogo
                    brandId={franchise.sponsor.brandId}
                    name={franchise.sponsor.name}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      Principal Club Sponsor
                      {franchise.sponsor.matchesRemaining !== undefined && (
                        <span className="ml-1.5 text-sky-300">
                          · {franchise.sponsor.matchesRemaining}M Left
                        </span>
                      )}
                    </p>
                    <h3 className="font-display text-lg font-extrabold uppercase leading-tight text-white sm:text-xl">
                      {franchise.sponsor.name}
                    </h3>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-200">
                  {franchise.sponsor.tagline ?? SPONSOR_TIERS[franchise.sponsor.tierIndex]?.tagline}
                </p>
                <div className="mt-2.5 rounded-xl border border-sky-400/20 bg-[#0d1930] p-2.5 text-xs">
                  <p className="font-mono-num text-lg font-extrabold text-emerald-300">
                    +{formatCurrency(franchise.sponsor.payoutPerClaim, true)} / Claim
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-slate-200">
                    Base/Match: +{formatCurrency(franchise.sponsor.basePerMatch ?? 12_000, true)} · Win: +
                    {formatCurrency(franchise.sponsor.winBonus ?? 15_000, true)} ·{' '}
                    {nextSponsorTier
                      ? `Next Tier: ${nextSponsorTier.name} (${nextSponsorTier.minPrestige}P)`
                      : 'Max Global Sponsor'}
                  </p>
                  {franchise.sponsor.clauses && franchise.sponsor.clauses.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {franchise.sponsor.clauses.map((cl) => (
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
                  )}
                </div>
              </div>

              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={!sponsorReady}
                  onClick={claimSponsor}
                  className={`flex-1 rounded-xl py-2 text-xs font-bold ${
                    sponsorReady
                      ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                      : 'border border-slate-700 bg-slate-900 text-slate-300'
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
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-200"
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>2× Ad</span>
                </button>
              </div>
            </section>
          </div>
        )}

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
                {lockedSports.length} Remaining
              </span>
            </div>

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
          </section>
        )}

        {/* SUB-ROOM: INBOX, PRESS CONFERENCES & BOARD CONFIDENCE */}
        {hqTab === 'inbox' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
            {inboxSubPage === 'dilemma' && franchise.activeDilemma ? (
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
              <section className="surface-card fm-scroll-pane flex min-h-0 flex-1 flex-col gap-3 rounded-2xl p-4">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-sky-400/20 pb-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      10-Tier Omni-Dynasty · Tier {dynasty.current.tier}/10
                    </p>
                    <h2 className={`font-display text-2xl font-extrabold uppercase sm:text-3xl ${dynasty.current.colorClass}`}>
                      {dynasty.current.title}
                    </h2>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] px-3 py-2">
                      <p className="font-mono-num text-base font-extrabold text-amber-300">{dynasty.score}</p>
                      <p className="text-[10px] font-semibold text-slate-300">Dynasty Pts</p>
                    </div>
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] px-3 py-2">
                      <p className="font-mono-num text-base font-extrabold text-white">{franchise.prestige}</p>
                      <p className="text-[10px] font-semibold text-slate-300">Prestige</p>
                    </div>
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] px-3 py-2">
                      <p className="font-mono-num text-base font-extrabold text-white">{trophies.length}</p>
                      <p className="text-[10px] font-semibold text-slate-300">Trophies</p>
                    </div>
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] px-3 py-2">
                      <p className="font-mono-num text-base font-extrabold text-emerald-300">+{hofAura}%</p>
                      <p className="text-[10px] font-semibold text-slate-300">HoF Aura</p>
                    </div>
                  </div>
                </div>

                {/* President's Doctrine — Original 3-Pillar Executive Philosophy (100% Free Progression) */}
                <div className="rounded-xl border border-cyan-400/35 bg-[#0a1529]/95 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-white sm:text-base">
                        President&apos;s Doctrine
                      </h3>
                      <p className="text-[10.5px] text-slate-300">
                        Each new Dynasty Tier grants +1 free Doctrine Point for permanent club-wide executive perks.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono-num text-[10.5px] font-bold">
                      <span
                        className={`rounded-lg border px-2 py-0.5 ${
                          doctrineProgress.availablePoints > 0
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {doctrineProgress.availablePoints} Pt{doctrineProgress.availablePoints === 1 ? '' : 's'} Available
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
                        <div>
                          <p className={`inline-block rounded border px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${pillar.accentClass}`}>
                            {pillar.title}
                          </p>
                          <p className="mt-1 text-[9.5px] text-slate-400">{pillar.subtitle}</p>
                        </div>
                        <div className="space-y-1.5">
                          {pillar.perks.map((perkId) => {
                            const perk = DOCTRINE_PERKS[perkId];
                            const unlocked = doctrineProgress.unlockedPerks.includes(perkId);
                            const canUnlock = !unlocked && doctrineProgress.availablePoints > 0;
                            return (
                              <div
                                key={perkId}
                                className={`rounded-lg border p-2 ${
                                  unlocked
                                    ? 'border-emerald-400/50 bg-emerald-500/12'
                                    : 'border-slate-800 bg-slate-950/75'
                                }`}
                              >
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

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-400/40 bg-gradient-to-br from-amber-950/35 to-[#0b152b] p-3.5">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase text-amber-300">
                          <Landmark className="h-4 w-4" /> Club Legacy Monument
                        </span>
                        <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono-num text-xs font-bold text-amber-200">
                          Tier {monumentLvl} · ∞
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                        Each tier permanently adds <strong>+150 Prestige</strong> &amp; <strong>+300 Dynasty Pts</strong> to your club&apos;s global legacy score.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={franchise.treasury < monumentCost}
                      onClick={upgradeLegacyMonument}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2 text-xs font-black uppercase text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-400"
                    >
                      <Landmark className="h-4 w-4" />
                      <span>Build Tier {monumentLvl + 1} · {formatCurrency(monumentCost, true)}</span>
                    </button>
                  </div>

                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-sky-400/40 bg-gradient-to-br from-sky-950/35 to-[#0b152b] p-3.5">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase text-sky-300">
                          <Crown className="h-4 w-4" /> Legends League Reset
                        </span>
                        <span className="rounded-md bg-sky-500/20 px-2 py-0.5 font-mono-num text-xs font-bold text-sky-200">
                          ELO {franchise.pvp.elo} · {legendTrophies} 🏆
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                        Bank PvP ELO above 1,200 into permanent <strong>Legend Trophies</strong> plus a cash &amp; club token bounty!
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={bankableLegend < 25}
                      onClick={claimLegendCycle}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-400 py-2 text-xs font-black uppercase text-slate-950 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-400"
                    >
                      <Crown className="h-4 w-4" />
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
