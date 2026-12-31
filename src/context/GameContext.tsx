import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getSportConfig } from '../data/sports';
import {
  applySupplyToAthlete,
  buildLegacyMonument,
  claimScoutMissionAthlete,
  claimSeasonPassBonusVault,
  claimSeasonPassReward,
  convertSeasonalLegendTrophies,
  fireStaffRole,
  getDynastyRank,
  hireStaffCandidate,
  inductIntoHallOfFame,
  launchRegionalScoutMission,
  placeAuctionBid,
  refreshStaffMarket,
  resolveExpiredAuctions,
  runTeamTrainingDrill,
  setClubTicketPrice,
  setSponsorContractStyle,
  toggleDivisionAutoManage,
  unlockAthleteSpecialAbility,
  updateDivisionDetailedTactics,
  upgradeStaffRole,
  type TrainingDrillType,
} from '../engine/clubOps';
import {
  claimSponsorPayout,
  generateAnnualAcademyIntakeForSport,
  promoteAnnualIntakeProspect,
  promoteYouthProspect,
  scoutYouthAcademy,
  signSponsorOffer,
} from '../engine/economy';
import {
  FACILITY_SPECS,
  getFacilityRemainingMs,
  getInstantFinishTokenCost,
  resolveCompletedUpgrades,
  speedUpFacilityUpgrade,
  startFacilityUpgrade,
  upgradeFacilitySubWing,
} from '../engine/facilities';
import {
  claimBoardObjective,
  evaluateBoardObjectives,
  markAllInboxRead,
  praiseOrChatAthlete,
  renewAthleteContract,
  updateAthleteFmSettings,
  type ContractProposal,
} from '../engine/fmSystems';
import {
  autoPickBestLineup,
  commitLeagueMatchResult,
  createNewFranchise,
  migrateFranchiseState,
  playFullClubMatchday,
  prepareNextLeagueMatch,
  setDivisionTactic,
  swapLineupPlayers,
  trainDivisionAthlete,
  unlockSportDivision,
  type CreateClubInput,
} from '../engine/franchise';
import {
  commitContinentalCupMatchResult,
  commitCupMatchResult,
  prepareContinentalCupMatch,
  prepareCupMatch,
} from '../engine/cup';
import { resolveManagerDilemma } from '../engine/dilemmas';
import {
  createSportDivision,
  resolveDivisionLeadership,
  setDivisionLeadership,
  startNextSeason,
} from '../engine/league';
import { createRng } from '../engine/rng';
import {
  buildFacilityRevealPayload,
  buildTrophyCeremonyPayload,
  shouldTriggerStarSigningCinematic,
  type ActiveCinematic,
} from '../components/cinematics/cinematicTypes';
import { simulateMatch } from '../engine/matchSimulator';
import { claimAchievementReward } from '../engine/achievements';
import {
  applyPvpMatchResult,
  claimPvpRankReward,
  SEED_ONLINE_CLUBS,
  snapshotToLeagueTeam,
} from '../engine/pvp';
import {
  applyRewardedAdGrant,
  applyStorePurchase,
  claimDailyAdMilestone,
  claimDailyLoginReward,
  claimDailyQuest,
  consumeMatchEnergy,
  getAdCardRemainingClaims,
  getNextEnergyMs,
  isTokenCurrencySku,
  recordQuestProgress,
  syncDailyState,
  syncEnergy,
} from '../engine/retention';
import {
  claimAssociationWeeklyChest,
  createClubAssociation,
  joinClubAssociation,
  leaveClubAssociation,
  playAssociationTournamentMatch,
  recruitPartnerClubIntoAssociation,
  syncAssociationWeek,
} from '../engine/associations';
import { updateClubKits } from '../engine/kitDesigner';
import {
  commitDrawFrenzyResult,
  type DrawFrenzyStash,
} from '../engine/miniEvent';
import {
  clearFinishedOmniShowdown,
  playFullOmniShowdown,
  playNextOmniShowdownLeg,
  startOmniShowdown,
} from '../engine/omniShowdown';
import {
  activateSecretTrainingCamp,
  negotiateTransferTarget,
  recallLoanedAthlete,
  runVeteranMentorship,
  sendAthleteOnSeasonLoan,
} from '../engine/seasonLifecycle';
import {
  buyTransferTarget,
  forceRefreshTransferMarket,
  refreshTransferMarketIfDue,
  respondToIncomingOffer,
  sellOrReleaseAthlete,
  submitRealisticTransferOffer,
  togglePlayerTransferList,
  type RealisticBidInput,
} from '../engine/transfers';
import {
  clearOfflinePendingState,
  createStorageAdapter,
  loadOfflinePendingState,
  saveOfflinePendingState,
  type AuthUserInfo,
  type StorageAdapter,
  type StorageMode,
} from '../services/storage';
import {
  purchaseNativePlaySku,
  showNativeRewardedAd,
} from '../services/nativeServices';
import { assignHqDirective, HQ_DIRECTIVE_SPECS } from '../engine/clubCulture';
import {
  computeDivisionUnitSync,
  DOCTRINE_PERKS,
  unlockDoctrinePerk,
} from '../engine/clubDepthPhase2';
import { emitFloatingFeedback } from '../services/feedbackBus';
import { hapticsService } from '../services/hapticsService';
import { notificationService } from '../services/notificationService';
import { playGamesService } from '../services/playGamesService';
import { soundEngine } from '../services/soundEngine';
import { telemetryService } from '../services/telemetryService';
import type {
  CampusDirectiveId,
  ClubAssociation,
  ClubKitsConfig,
  DivisionTactics,
  DoctrinePerkId,
  FacilityId,
  FranchiseState,
  LeagueTeam,
  MatchResult,
  PublicClubSnapshot,
  RewardedAdType,
  SeasonRolloverReveal,
  SponsorContractStyle,
  SportDivisionState,
  SportId,
  StaffRoleId,
  StoreSkuId,
  TacticStyle,
  TrainingFocus,
} from '../types/game';
import { formatCurrency } from '../utils/format';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'error';
}

export interface ActiveMatchSession {
  mode: 'league' | 'pvp' | 'scrimmage' | 'cup' | 'replay';
  sportId: SportId;
  fixtureId?: string;
  cupMatchId?: string;
  cupStage?: 'quarterfinal' | 'semifinal' | 'final';
  isContinentalCup?: boolean;
  pvpOpponent?: PublicClubSnapshot;
  /** Ephemeral division used when previewing a locked sport in the 3D Showcase Tester. */
  previewDivision?: SportDivisionState;
  /** Opens directly in the 3D Match Engine view (used by 3D Showcase Tester). */
  force3D?: boolean;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
  match: MatchResult;
  committed: boolean;
}

export interface PendingRewardedAd {
  rewardType: RewardedAdType;
  targetFacilityId?: FacilityId;
  title: string;
  rewardLabel: string;
}

export interface GameContextValue {
  loading: boolean;
  saving: boolean;
  isOffline: boolean;
  hasPendingOfflineSync: boolean;
  storageMode: StorageMode;
  user: AuthUserInfo | null;
  franchise: FranchiseState | null;
  now: number;
  toasts: ToastMessage[];
  activeMatchSession: ActiveMatchSession | null;
  onlineClubs: PublicClubSnapshot[];
  loadingOnlineClubs: boolean;
  pendingAd: PendingRewardedAd | null;
  activeCinematic: ActiveCinematic | null;
  triggerCinematic: (payload: ActiveCinematic) => void;
  dismissCinematic: () => void;
  dismissToast: (id: string) => void;
  openMatchReplay: (match: MatchResult) => void;
  closeActiveMatch: () => void;
  recalculateLiveMatch: (opts: {
    tactic: TacticStyle;
    formation?: string;
    starterIds: string[];
    attackDelta: number;
    defenseDelta: number;
  }) => MatchResult | null;
  finalizeLiveMatch: (finalMatch: MatchResult) => void;
  createClub: (input: CreateClubInput) => void;
  resetClub: () => Promise<void>;
  setActiveSport: (sportId: SportId) => void;
  toggleDevFastMode: () => void;
  startUpgrade: (facilityId: FacilityId) => void;
  upgradeSubWing: (facilityId: FacilityId, subId: string) => void;
  instantFinishUpgrade: (facilityId: FacilityId) => void;
  setCampusDirective: (directiveId: CampusDirectiveId, targetSportId: SportId) => void;
  markInboxRead: () => void;
  claimBoardGoal: (objectiveId: string) => void;
  praiseAthlete: (sportId: SportId, athleteId: string) => void;
  renewContract: (sportId: SportId, athleteId: string, proposal?: ContractProposal) => boolean;
  setAthleteFmSettings: (
    sportId: SportId,
    athleteId: string,
    patch: { playerRole?: string; trainingFocus?: TrainingFocus }
  ) => void;
  claimSponsor: () => void;
  signSponsorDeal: (offerId: string) => void;
  claimDailyLogin: () => void;
  claimQuest: (questId: string) => void;
  scoutAcademy: () => void;
  promoteProspect: (prospectId: string) => void;
  buyTarget: (targetId: string) => void;
  submitTransferOffer: (targetId: string, bid: RealisticBidInput) => { ok: boolean; status: string; counterPrice?: number };
  setPlayerTransferListed: (sportId: SportId, athleteId: string, listed: boolean, askingPrice?: number) => void;
  handleIncomingTransferOffer: (offerId: string, action: 'accept' | 'counter' | 'reject') => void;
  forceRefreshMarket: () => void;
  sellOrRelease: (sportId: SportId, athleteId: string, mode: 'sell' | 'release') => void;
  swapPlayers: (sportId: SportId, playerAId: string, playerBId: string) => void;
  autoPickLineup: (sportId: SportId) => void;
  setTactic: (sportId: SportId, tactic: TacticStyle) => void;
  updateDetailedTactics: (sportId: SportId, patch: Partial<DivisionTactics>) => void;
  toggleAutoManage: (sportId: SportId, enabled: boolean) => void;
  runTeamDrill: (sportId: SportId, drill: TrainingDrillType) => void;
  useSupply: (
    sportId: SportId,
    athleteId: string | 'all',
    supply: 'restPacks' | 'moralePacks' | 'medicalKits'
  ) => void;
  unlockAbility: (sportId: SportId, athleteId: string) => void;
  hireOrUpgradeStaff: (role: StaffRoleId) => void;
  hireStaffFromMarket: (candidateId: string) => void;
  fireStaff: (role: StaffRoleId) => void;
  refreshStaffCandidates: () => void;
  inductHallOfFame: (sportId: SportId, athleteId: string) => void;
  upgradeLegacyMonument: () => void;
  claimLegendCycle: () => void;
  setTicketTier: (tier: 'low' | 'standard' | 'premium') => void;
  setSponsorStyle: (style: SponsorContractStyle) => void;
  bidOnAuction: (auctionId: string, buyout?: boolean) => void;
  startScoutMission: (regionId: string, sportId: SportId) => void;
  claimScoutReport: () => void;
  claimPassTier: (tier: number, track: 'free' | 'premium', chosenSportId?: SportId) => void;
  claimPassBonusVault: () => void;
  trainPlayer: (sportId: SportId, athleteId: string) => void;
  unlockSport: (sportId: SportId) => void;
  playMatch: (sportId: SportId, useExpressTokens?: boolean) => void;
  playCupMatch: (sportId: SportId) => void;
  playContinentalMatch: (sportId: SportId) => void;
  playScrimmage: (sportId: SportId, opts?: { allowPreview?: boolean; force3D?: boolean }) => void;
  playMatchday: () => void;
  challengeOnlineClub: (opponent: PublicClubSnapshot, sportId: SportId) => void;
  challengeClubByCode: (codeOrQuery: string, sportId: SportId) => Promise<boolean>;
  claimPvpRank: (rankId: string) => void;
  claimAchievement: (achievementId: string) => void;
  resolveDilemma: (choiceId: string) => void;
  assignLeadership: (sportId: SportId, role: 'captain' | 'specialist', athleteId: string) => void;
  association: ClubAssociation | null;
  loadingAssociation: boolean;
  launchOmniShowdown: (opponent: PublicClubSnapshot) => void;
  simOmniShowdownLeg: () => void;
  simFullOmniShowdown: () => void;
  dismissOmniShowdown: () => void;
  refreshAssociation: () => Promise<void>;
  createAssociation: (name: string, tag: string, emblemColor: string) => Promise<void>;
  joinAssociationByCode: (code: string) => Promise<boolean>;
  recruitAssociationPartner: () => Promise<void>;
  leaveAssociation: () => Promise<void>;
  playAssociationMatch: (sportId: SportId) => Promise<void>;
  claimAssociationChest: (tier: 1 | 2 | 3) => void;
  bookSecretCamp: (sportId: SportId) => void;
  mentorProspect: (sportId: SportId, mentorId: string, menteeId: string) => void;
  loanOutAthlete: (sportId: SportId, athleteId: string) => void;
  recallAthlete: (sportId: SportId, athleteId: string) => void;
  negotiateTarget: (targetId: string, offerType: 'cash_discount' | 'cash_plus_tokens') => void;
  collectDrawFrenzy: (
    stash: DrawFrenzyStash,
    opts?: { spentExtraTicketTokens?: number; spentRescueTokens?: number }
  ) => void;
  saveClubKits: (kits: ClubKitsConfig) => void;
  refreshOnlineClubs: () => Promise<void>;
  advanceSeason: (sportId: SportId) => void;
  triggerRewardedAd: (
    rewardType: RewardedAdType,
    title: string,
    rewardLabel: string,
    targetFacilityId?: FacilityId
  ) => void;
  completeRewardedAd: () => void;
  cancelRewardedAd: () => void;
  claimAdMilestone: (threshold: 2 | 5 | 8) => void;
  purchaseStoreSku: (sku: StoreSkuId, chosenSportId?: SportId) => void;
  unlockClubDoctrine: (perkId: DoctrinePerkId) => void;
  pendingSeasonReveal: SeasonRolloverReveal | null;
  promoteAnnualProspect: (prospectId: string) => void;
  releaseAnnualProspect: (prospectId: string) => void;
  dismissSeasonReveal: () => void;
  signInGoogle: () => Promise<void>;
  signUpEmail: (email: string, password: string, displayName?: string) => Promise<{ ok: boolean; error?: string }>;
  signInEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  sendResetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  signOutUser: () => Promise<void>;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const adapterRef = useRef<StorageAdapter>(createStorageAdapter());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [hasPendingOfflineSync, setHasPendingOfflineSync] = useState<boolean>(() =>
    Boolean(loadOfflinePendingState())
  );
  const [user, setUser] = useState<AuthUserInfo | null>(null);
  const [franchise, setFranchise] = useState<FranchiseState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [activeMatchSession, setActiveMatchSession] = useState<ActiveMatchSession | null>(null);
  const [onlineClubs, setOnlineClubs] = useState<PublicClubSnapshot[]>(SEED_ONLINE_CLUBS);
  const [loadingOnlineClubs, setLoadingOnlineClubs] = useState(false);
  const [association, setAssociation] = useState<ClubAssociation | null>(null);
  const [loadingAssociation, setLoadingAssociation] = useState(false);
  const [pendingAd, setPendingAd] = useState<PendingRewardedAd | null>(null);
  const [activeCinematic, setActiveCinematic] = useState<ActiveCinematic | null>(null);
  const [pendingSeasonReveal, setPendingSeasonReveal] = useState<SeasonRolloverReveal | null>(null);
  const pendingPostMatchCinematicRef = useRef<ActiveCinematic | null>(null);

  const triggerCinematic = useCallback((payload: ActiveCinematic) => {
    setActiveCinematic(payload);
  }, []);

  const dismissCinematic = useCallback(() => {
    setActiveCinematic(null);
  }, []);

  const saveTimerRef = useRef<number | null>(null);
  const franchiseRef = useRef<FranchiseState | null>(null);
  franchiseRef.current = franchise;
  const sessionRef = useRef<ActiveMatchSession | null>(null);
  sessionRef.current = activeMatchSession;

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pendingSaveRef = useRef<{ uid: string; state: FranchiseState } | null>(null);

  const flushPendingSave = useCallback(async () => {
    const pending = pendingSaveRef.current;
    if (!pending) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    // If offline in Firebase mode, keep save safely queued locally without blocking gameplay
    if (
      adapterRef.current.mode === 'firebase' &&
      typeof navigator !== 'undefined' &&
      navigator.onLine === false
    ) {
      saveOfflinePendingState(pending.uid, pending.state);
      setIsOffline(true);
      setHasPendingOfflineSync(true);
      telemetryService.record('offline_save_queued', 'info', 'Queued save while offline');
      return;
    }

    pendingSaveRef.current = null;
    setSaving(true);
    try {
      await adapterRef.current.saveFranchise(pending.uid, pending.state);
      clearOfflinePendingState();
      setHasPendingOfflineSync(false);
    } catch {
      // Protect local progress & queue for automatic sync once connection recovers
      pendingSaveRef.current = pending;
      saveOfflinePendingState(pending.uid, pending.state);
      setHasPendingOfflineSync(true);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true);
      }
      telemetryService.record('offline_save_queued', 'warn', 'Save queued after network error');
    } finally {
      setSaving(false);
    }
  }, []);

  const persistState = useCallback(
    (next: FranchiseState) => {
      const uid = user?.uid;
      if (!uid) return;
      pendingSaveRef.current = { uid, state: next };
      // Mirror locally right away when offline so closing the app offline never loses progress
      if (
        adapterRef.current.mode === 'firebase' &&
        typeof navigator !== 'undefined' &&
        navigator.onLine === false
      ) {
        saveOfflinePendingState(uid, next);
        setIsOffline(true);
        setHasPendingOfflineSync(true);
      }
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      // Local mode saves immediately (300ms); Firebase batches rapid taps into 1 write per 4.5s
      // (and flushes immediately on tab hide/close so zero progress is ever lost!)
      const debounceMs = adapterRef.current.mode === 'firebase' ? 4500 : 300;
      saveTimerRef.current = window.setTimeout(() => {
        void flushPendingSave();
      }, debounceMs);
    },
    [user?.uid, flushPendingSave]
  );

  // Offline Grace: monitor browser network status & auto-flush queued saves on reconnect
  useEffect(() => {
    const onOffline = () => {
      setIsOffline(true);
    };
    const onOnline = () => {
      setIsOffline(false);
      const stored = loadOfflinePendingState(user?.uid);
      if (stored && !pendingSaveRef.current) {
        pendingSaveRef.current = { uid: stored.uid, state: stored.state };
      }
      if (pendingSaveRef.current) {
        void flushPendingSave().then(() => {
          if (!pendingSaveRef.current) {
            telemetryService.record('offline_save_synced', 'info', 'Offline save synced on reconnect');
            pushToast('Back online — club progress synced automatically.', 'success');
          }
        });
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [user?.uid, flushPendingSave, pushToast]);

  // Flush any queued cloud save immediately when switching apps/tabs or closing browser
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingSave();
      }
    };
    const onPageHide = () => {
      void flushPendingSave();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushPendingSave]);

  const commitFranchise = useCallback(
    (next: FranchiseState) => {
      setFranchise(next);
      persistState(next);
    },
    [persistState]
  );

  const refreshOnlineClubs = useCallback(async () => {
    const uid = user?.uid ?? 'local-demo-manager';
    setLoadingOnlineClubs(true);
    try {
      const clubs = await adapterRef.current.fetchOnlineClubs(uid);
      setOnlineClubs(clubs);
    } finally {
      setLoadingOnlineClubs(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const authUser = await adapterRef.current.init();
        if (!active) return;
        setUser(authUser);
        const saved = await adapterRef.current.loadFranchise(authUser.uid);
        if (!active) return;
        if (saved) {
          const ts = Date.now();
          const migrated = migrateFranchiseState(saved, ts);
          const { state: upgraded } = resolveCompletedUpgrades(migrated, ts);
          const { state: auctioned } = resolveExpiredAuctions(upgraded, ts);
          const refreshed = refreshTransferMarketIfDue(auctioned, ts);
          setFranchise(refreshed);
        }
        // Only load online clubs eagerly in local mode; Firebase fetches lazily when PvP tab opens (saves 20 reads/open!)
        if (adapterRef.current.mode === 'local') {
          const clubs = await adapterRef.current.fetchOnlineClubs(authUser.uid);
          if (active) setOnlineClubs(clubs);
        }
      } catch {
        pushToast('Started in local offline mode.', 'info');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [pushToast]);

  useEffect(() => {
    const root = document.documentElement;
    if (franchise) {
      root.style.setProperty('--club-primary', franchise.club.primaryColor);
      root.style.setProperty('--club-secondary', franchise.club.secondaryColor);
    }
  }, [franchise?.club.primaryColor, franchise?.club.secondaryColor, franchise]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      const current = franchiseRef.current;
      if (!current) return;

      const afterEnergy = syncDailyState(syncEnergy(current, ts), ts);
      const { state: afterUpgrades, completed } = resolveCompletedUpgrades(afterEnergy, ts);
      const { state: afterAuctions, wonNames } = resolveExpiredAuctions(afterUpgrades, ts);
      const afterMarket = refreshTransferMarketIfDue(afterAuctions, ts);

      if (completed.length > 0) {
        const names = completed.map((fid) => FACILITY_SPECS[fid].shortName).join(', ');
        pushToast(`Construction complete: ${names} upgraded! (+${completed.length * 15} Prestige)`, 'success');
      }
      if (wonNames.length > 0) {
        pushToast(`AUCTION WON! ${wonNames.join(', ')} joined your squad!`, 'success');
      }
      if (completed.length > 0 || wonNames.length > 0) {
        commitFranchise(afterMarket);
      } else if (afterMarket !== current) {
        setFranchise(afterMarket);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [commitFranchise, pushToast]);

  const createClub = useCallback(
    (input: CreateClubInput) => {
      const fresh = createNewFranchise(input, Date.now(), undefined, onlineClubs);
      commitFranchise(fresh);
      pushToast(`${fresh.club.name} founded! Welcome to Franchise HQ.`, 'success');
    },
    [commitFranchise, pushToast, onlineClubs]
  );

  const resetClub = useCallback(async () => {
    if (user?.uid) await adapterRef.current.deleteFranchise(user.uid);
    setActiveMatchSession(null);
    setFranchise(null);
    pushToast('Club reset. Ready to found a new franchise.', 'info');
  }, [user?.uid, pushToast]);

  const setActiveSport = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current || !current.unlockedSports.includes(sportId) || current.activeSportId === sportId) return;
      commitFranchise({ ...current, activeSportId: sportId, updatedAt: Date.now() });
    },
    [commitFranchise]
  );

  const toggleDevFastMode = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const nextVal = !current.devFastMode;
    commitFranchise({ ...current, devFastMode: nextVal, updatedAt: Date.now() });
    pushToast(
      nextVal
        ? 'Dev Fast Mode ON: 15s builds, unlimited energy & instant daily fixtures.'
        : 'Retention Mode ON: 1 League Match/Day, real timers & Match Energy active.',
      'info'
    );
  }, [commitFranchise, pushToast]);

  const startUpgrade = useCallback(
    (facilityId: FacilityId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = startFacilityUpgrade(current, facilityId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Upgrade unavailable.', 'error');
      commitFranchise(res.state);
      hapticsService.medium();
      soundEngine.play('ui_upgrade');
      const spec = FACILITY_SPECS[facilityId];
      const endsAt = res.state.facilities[facilityId]?.upgradeEndsAt;
      if (endsAt) {
        void notificationService.scheduleFacilityUpgradeComplete(
          facilityId,
          current.club.name,
          spec.shortName,
          endsAt
        );
      }
      pushToast(`Construction started: ${spec.shortName}`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const upgradeSubWing = useCallback(
    (facilityId: FacilityId, subId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = upgradeFacilitySubWing(current, facilityId, subId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Sub-upgrade locked.', 'error');
      commitFranchise(evaluateBoardObjectives(res.state));
      hapticsService.medium();
      soundEngine.play('ui_upgrade');
      pushToast(`Campus Department upgraded to Lv.${res.newLevel}! (+8 Prestige)`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const setCampusDirective = useCallback(
    (directiveId: CampusDirectiveId, targetSportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = assignHqDirective(current, directiveId, targetSportId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Could not assign HQ Directive.', 'error');
      commitFranchise(res.state);
      const spec = HQ_DIRECTIVE_SPECS[directiveId];
      const sportName = getSportConfig(targetSportId).shortName;
      pushToast(`${spec.title} assigned to ${sportName} division!`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const markInboxRead = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    commitFranchise(markAllInboxRead(current));
  }, [commitFranchise]);

  const claimBoardGoal = useCallback(
    (objectiveId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = claimBoardObjective(current, objectiveId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Objective not complete.', 'error');
      commitFranchise(res.state);
      pushToast('Board Vision Objective rewarded! Confidence boosted.', 'success');
    },
    [commitFranchise, pushToast]
  );

  const praiseAthlete = useCallback(
    (sportId: SportId, athleteId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = praiseOrChatAthlete(current, sportId, athleteId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Talk unavailable.', 'info');
      commitFranchise(res.state);
      pushToast('1-on-1 Manager Chat boosted player Morale (+7%) & Team Cohesion!', 'success');
    },
    [commitFranchise, pushToast]
  );

  const renewContract = useCallback(
    (sportId: SportId, athleteId: string, proposal?: ContractProposal): boolean => {
      const current = franchiseRef.current;
      if (!current) return false;
      const res = renewAthleteContract(current, sportId, athleteId, Date.now(), proposal);
      if (!res.ok) {
        pushToast(res.reason ?? 'Renewal failed.', 'error');
        return false;
      }
      commitFranchise(res.state);
      pushToast(
        proposal
          ? `New contract agreed (+${proposal.addSeasons ?? 2}S · €${(proposal.proposedWage ?? 0).toLocaleString()}/match)!`
          : 'Contract extended (+2 seasons)! Player delighted.',
        'success'
      );
      return true;
    },
    [commitFranchise, pushToast]
  );

  const setAthleteFmSettings = useCallback(
    (
      sportId: SportId,
      athleteId: string,
      patch: { playerRole?: string; trainingFocus?: TrainingFocus }
    ) => {
      const current = franchiseRef.current;
      if (!current) return;
      commitFranchise(updateAthleteFmSettings(current, sportId, athleteId, patch, Date.now()));
    },
    [commitFranchise]
  );

  const instantFinishUpgrade = useCallback(
    (facilityId: FacilityId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const ts = Date.now();
      const rem = getFacilityRemainingMs(current.facilities[facilityId], ts);
      const tokenCost = getInstantFinishTokenCost(rem);
      const res = speedUpFacilityUpgrade(current, facilityId, rem + 5000, tokenCost, ts);
      if (!res.ok) return pushToast(res.reason ?? 'Could not finish construction.', 'error');
      const prevLevel = current.facilities[facilityId]?.level ?? 0;
      const newLevel = res.state.facilities[facilityId]?.level ?? prevLevel;
      commitFranchise(res.state);
      void notificationService.cancelFacilityUpgrade(facilityId);
      pushToast(`${FACILITY_SPECS[facilityId].shortName} finished instantly! (-${tokenCost} Tokens)`, 'success');
      if (newLevel > prevLevel) {
        setActiveCinematic(
          buildFacilityRevealPayload({
            facilityId,
            newLevel,
            prestigeGained: Math.max(0, res.state.prestige - current.prestige) || 25,
          })
        );
      }
    },
    [commitFranchise, pushToast]
  );

  const claimSponsor = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = claimSponsorPayout(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Sponsor not ready.', 'error');
    commitFranchise(res.state);
    pushToast(`Sponsor payout collected: +${formatCurrency(res.amount ?? 0, true)}`, 'success');
  }, [commitFranchise, pushToast]);

  const signSponsorDeal = useCallback(
    (offerId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = signSponsorOffer(current, offerId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Sponsor deal unavailable.', 'error');
      commitFranchise(res.state);
      pushToast(
        `Signed ${res.state.sponsor.name}! Upfront signing bonus: +${formatCurrency(res.signingBonus ?? 0, true)}`,
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const claimDailyLogin = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = claimDailyLoginReward(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Already claimed today.', 'info');
    commitFranchise(res.state);
    pushToast(`Day ${res.state.daily.streak} Gift: +${formatCurrency(res.cash ?? 0, true)}, +${res.tokens} Tokens & +2 Recovery Kits!`, 'success');
  }, [commitFranchise, pushToast]);

  const claimQuest = useCallback(
    (questId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = claimDailyQuest(current, questId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Quest not ready.', 'error');
      commitFranchise(res.state);
      pushToast(`Quest claimed: +${formatCurrency(res.quest?.rewardCash ?? 0, true)}, +${res.quest?.rewardTokens ?? 0} Tokens & +80 Pass XP!`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const scoutAcademy = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = scoutYouthAcademy(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Scouts are busy.', 'error');
    commitFranchise(res.state);
    pushToast('New multi-sport Youth Academy prospects scouted!', 'success');
  }, [commitFranchise, pushToast]);

  const promoteProspect = useCallback(
    (prospectId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const prospect = current.academy.prospects.find((p) => p.id === prospectId);
      const res = promoteYouthProspect(current, prospectId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Cannot sign prospect.', 'error');
      commitFranchise(res.state);
      pushToast('Youth prospect promoted to the senior squad!', 'success');
      if (prospect && shouldTriggerStarSigningCinematic(prospect.athlete)) {
        setActiveCinematic({
          kind: 'signing',
          athlete: prospect.athlete,
          sourceLabel: 'ACADEMY WONDERKID PROMOTED',
          feeLabel: `Academy Graduate · Signing Fee ${formatCurrency(prospect.signingFee, true)}`,
        });
      }
    },
    [commitFranchise, pushToast]
  );

  const buyTarget = useCallback(
    (targetId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const target = current.transferMarket.targets.find((t) => t.id === targetId);
      const res = buyTransferTarget(current, targetId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Transfer failed.', 'error');
      commitFranchise(res.state);
      pushToast('Transfer completed! New signing joined the roster.', 'success');
      if (target && shouldTriggerStarSigningCinematic(target.athlete)) {
        setActiveCinematic({
          kind: 'signing',
          athlete: target.athlete,
          sourceLabel: 'BLOCKBUSTER TRANSFER SIGNING',
          feeLabel: `Transfer Fee: ${formatCurrency(target.price, true)}`,
        });
      }
    },
    [commitFranchise, pushToast]
  );

  const submitTransferOffer = useCallback(
    (targetId: string, bid: RealisticBidInput) => {
      const current = franchiseRef.current;
      if (!current) return { ok: false, status: 'rejected' };
      const res = submitRealisticTransferOffer(current, targetId, bid, Date.now());
      if (res.state !== current) commitFranchise(res.state);
      pushToast(res.reason, res.ok ? 'success' : res.status === 'countered' ? 'info' : 'error');
      if (res.ok && res.signedAthlete && shouldTriggerStarSigningCinematic(res.signedAthlete)) {
        setActiveCinematic({
          kind: 'signing',
          athlete: res.signedAthlete,
          sourceLabel: 'OFFICIAL CONTRACT SIGNING',
          feeLabel: `Transfer Fee: ${formatCurrency(bid.offerFee, true)} · ${bid.contractSeasons}S Deal`,
        });
      }
      return { ok: res.ok, status: res.status, counterPrice: res.counterPrice };
    },
    [commitFranchise, pushToast]
  );

  const setPlayerTransferListed = useCallback(
    (sportId: SportId, athleteId: string, listed: boolean, askingPrice?: number) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = togglePlayerTransferList(current, sportId, athleteId, listed, askingPrice, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Could not update transfer list.', 'error');
      commitFranchise(res.state);
      pushToast(
        listed
          ? `Player placed on Transfer List${askingPrice ? ` (${formatCurrency(askingPrice, true)})` : ''}. AI clubs are reviewing!`
          : 'Player removed from Transfer List.',
        'info'
      );
    },
    [commitFranchise, pushToast]
  );

  const handleIncomingTransferOffer = useCallback(
    (offerId: string, action: 'accept' | 'counter' | 'reject') => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = respondToIncomingOffer(current, offerId, action, Date.now());
      if (!res.ok) return pushToast(res.reason, 'error');
      commitFranchise(res.state);
      pushToast(res.reason, action === 'accept' ? 'success' : 'info');
    },
    [commitFranchise, pushToast]
  );

  const forceRefreshMarket = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = forceRefreshTransferMarket(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Could not refresh market.', 'error');
    commitFranchise(res.state);
    pushToast('Transfer pool refreshed with fresh targets.', 'info');
  }, [commitFranchise, pushToast]);

  const sellOrRelease = useCallback(
    (sportId: SportId, athleteId: string, mode: 'sell' | 'release') => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = sellOrReleaseAthlete(current, sportId, athleteId, mode, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Action blocked.', 'error');
      commitFranchise(res.state);
      pushToast(mode === 'sell' ? `Player sold for ${formatCurrency(res.proceeds ?? 0, true)}.` : 'Player released.', 'info');
    },
    [commitFranchise, pushToast]
  );

  const swapPlayers = useCallback(
    (sportId: SportId, playerAId: string, playerBId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const div = current.sports[sportId];
      const bothStarters = Boolean(
        div && div.starterIds.includes(playerAId) && div.starterIds.includes(playerBId)
      );
      const next = swapLineupPlayers(current, sportId, playerAId, playerBId, Date.now());
      if (next !== current) {
        commitFranchise(next);
        pushToast(
          bothStarters ? 'Formation positions swapped.' : 'Starting lineup updated.',
          'info'
        );
      }
    },
    [commitFranchise, pushToast]
  );

  const autoPickLineup = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const next = autoPickBestLineup(current, sportId, Date.now());
      if (next !== current) {
        commitFranchise(next);
        pushToast('Best lineup selected & aligned to formation.', 'success');
      } else {
        pushToast('Best lineup is already active for this formation.', 'info');
      }
    },
    [commitFranchise, pushToast]
  );

  const setTactic = useCallback(
    (sportId: SportId, tactic: TacticStyle) => {
      const current = franchiseRef.current;
      if (!current) return;
      commitFranchise(setDivisionTactic(current, sportId, tactic, Date.now()));
    },
    [commitFranchise]
  );

  const updateDetailedTactics = useCallback(
    (sportId: SportId, patch: Partial<DivisionTactics>) => {
      const current = franchiseRef.current;
      if (!current) return;
      const beforeDiv = current.sports[sportId];
      const beforeSync = beforeDiv ? computeDivisionUnitSync(beforeDiv).averageScore : 0;
      const next = updateDivisionDetailedTactics(current, sportId, patch, Date.now());
      commitFranchise(next);
      hapticsService.medium();
      const afterDiv = next.sports[sportId];
      const afterSync = afterDiv ? computeDivisionUnitSync(afterDiv).averageScore : beforeSync;
      if (afterSync > beforeSync) {
        emitFloatingFeedback(`UNIT SYNC +${afterSync - beforeSync}%`, 'sync');
      } else if (patch.formation) {
        emitFloatingFeedback(`FORMATION · ${patch.formation}`, 'sync');
      }
    },
    [commitFranchise]
  );

  const toggleAutoManage = useCallback(
    (sportId: SportId, enabled: boolean) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = toggleDivisionAutoManage(current, sportId, enabled, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Cannot toggle Auto-Manage.', 'error');
      commitFranchise(res.state);
      pushToast(
        enabled
          ? 'Head Coach Auto-Manage ON: lineup rotation & counter-tactics automated.'
          : 'Full Manual Control ON: maximum tactical mastery (+2.8% edge) active!',
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const hireStaffFromMarket = useCallback(
    (candidateId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = hireStaffCandidate(current, candidateId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Could not hire staff candidate.', 'error');
      commitFranchise(res.state);
      pushToast('Specialist hired and joined your backroom staff!', 'success');
    },
    [commitFranchise, pushToast]
  );

  const fireStaff = useCallback(
    (role: StaffRoleId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = fireStaffRole(current, role, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Position already vacant.', 'info');
      commitFranchise(res.state);
      pushToast('Staff member released from payroll.', 'info');
    },
    [commitFranchise, pushToast]
  );

  const refreshStaffCandidates = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = refreshStaffMarket(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Could not scout new staff.', 'error');
    commitFranchise(res.state);
    pushToast('New specialist staff candidates scouted!', 'info');
  }, [commitFranchise, pushToast]);

  const runTeamDrill = useCallback(
    (sportId: SportId, drill: TrainingDrillType) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = runTeamTrainingDrill(current, sportId, drill, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Drill unavailable.', 'error');
      commitFranchise(recordQuestProgress(res.state, 'train', 1));
      pushToast(res.summary ?? 'Team drill complete!', 'success');
    },
    [commitFranchise, pushToast]
  );

  const useSupply = useCallback(
    (sportId: SportId, athleteId: string | 'all', supply: 'restPacks' | 'moralePacks' | 'medicalKits') => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = applySupplyToAthlete(current, sportId, athleteId, supply, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Out of supplies.', 'error');
      commitFranchise(res.state);
      pushToast(
        supply === 'restPacks'
          ? 'Recovery Kit applied (+18% Condition)!'
          : supply === 'moralePacks'
            ? 'Morale Boost applied (+18% Morale)!'
            : 'Med-Lab Pack applied across full squad!',
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const unlockAbility = useCallback(
    (sportId: SportId, athleteId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = unlockAthleteSpecialAbility(current, sportId, athleteId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Cannot unlock ability.', 'error');
      commitFranchise(res.state);
      pushToast('Special Ability mastered (-20 Tokens)!', 'success');
    },
    [commitFranchise, pushToast]
  );

  const hireOrUpgradeStaff = useCallback(
    (role: StaffRoleId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = upgradeStaffRole(current, role, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Cannot hire staff.', 'error');
      commitFranchise(res.state);
      pushToast('Club Executive Staff upgraded! (+12 Prestige)', 'success');
    },
    [commitFranchise, pushToast]
  );

  const inductHallOfFame = useCallback(
    (sportId: SportId, athleteId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = inductIntoHallOfFame(current, sportId, athleteId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Cannot induct player yet.', 'error');
      commitFranchise(res.state);
      pushToast(res.summary ?? 'Legend inducted into Club Hall of Fame!', 'success');
    },
    [commitFranchise, pushToast]
  );

  const upgradeLegacyMonument = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = buildLegacyMonument(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Not enough treasury.', 'error');
    commitFranchise(res.state);
    pushToast(res.summary ?? 'Club Legacy Monument constructed!', 'success');
  }, [commitFranchise, pushToast]);

  const claimLegendCycle = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = convertSeasonalLegendTrophies(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Need 1,225+ ELO to bank Legend Trophies.', 'info');
    commitFranchise(res.state);
    pushToast(res.summary ?? 'Seasonal Legend Trophies banked!', 'success');
  }, [commitFranchise, pushToast]);

  const setTicketTier = useCallback(
    (tier: 'low' | 'standard' | 'premium') => {
      const current = franchiseRef.current;
      if (!current) return;
      commitFranchise(setClubTicketPrice(current, tier, Date.now()));
      pushToast(`Ticket pricing set to ${tier.toUpperCase()}.`, 'info');
    },
    [commitFranchise, pushToast]
  );

  const setSponsorStyle = useCallback(
    (style: SponsorContractStyle) => {
      const current = franchiseRef.current;
      if (!current) return;
      commitFranchise(setSponsorContractStyle(current, style, Date.now()));
      pushToast(`Sponsor contract updated to ${style.toUpperCase()} bonus structure.`, 'info');
    },
    [commitFranchise, pushToast]
  );

  const bidOnAuction = useCallback(
    (auctionId: string, buyout = false) => {
      const current = franchiseRef.current;
      if (!current) return;
      const auction = (current.transferMarket.auctions ?? []).find((a) => a.id === auctionId);
      const res = placeAuctionBid(current, auctionId, buyout, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Bid rejected.', 'error');
      commitFranchise(res.state);
      hapticsService.medium();
      soundEngine.play('ui_contract');
      pushToast(res.summary ?? 'Bid placed!', 'success');
      if (auction) {
        const joinedRoster = res.state.sports[auction.athlete.sportId]?.roster.some(
          (a) => a.id === auction.athlete.id
        );
        if (!joinedRoster && !buyout && auction.endsAt) {
          void notificationService.scheduleAuctionEndingSoon(
            auction.id,
            auction.athlete.name,
            auction.endsAt
          );
        }
        if (joinedRoster && shouldTriggerStarSigningCinematic(auction.athlete)) {
          setActiveCinematic({
            kind: 'signing',
            athlete: auction.athlete,
            sourceLabel: 'AUCTION MARQUEE SIGNING',
            feeLabel: buyout
              ? `Buyout Clause: ${formatCurrency(auction.buyoutPrice, true)}`
              : `Winning Bid: ${formatCurrency(auction.currentBid, true)}`,
          });
        }
      }
    },
    [commitFranchise, pushToast]
  );

  const startScoutMission = useCallback(
    (regionId: string, sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = launchRegionalScoutMission(current, regionId, sportId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Scout unavailable.', 'error');
      commitFranchise(res.state);
      pushToast('Chief Scout dispatched on regional assignment!', 'success');
    },
    [commitFranchise, pushToast]
  );

  const claimScoutReport = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const foundAthlete = current.transferMarket.scoutMission?.foundAthlete;
    const regionName = current.transferMarket.scoutMission?.regionName;
    const res = claimScoutMissionAthlete(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Report not ready.', 'error');
    commitFranchise(res.state);
    pushToast(res.summary ?? 'Scouted player signed!', 'success');
    if (foundAthlete && shouldTriggerStarSigningCinematic(foundAthlete)) {
      setActiveCinematic({
        kind: 'signing',
        athlete: foundAthlete,
        sourceLabel: 'GLOBAL SCOUT DISCOVERY',
        feeLabel: regionName ? `Discovered in ${regionName} · Free Signing` : 'Regional Scout Discovery',
      });
    }
  }, [commitFranchise, pushToast]);

  const claimPassTier = useCallback(
    (tier: number, track: 'free' | 'premium', chosenSportId?: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = claimSeasonPassReward(current, tier, track, Date.now(), undefined, chosenSportId);
      if (!res.ok) return pushToast(res.reason ?? 'Reward locked.', 'error');
      commitFranchise(res.state);
      pushToast(res.summary ?? 'Season Pass reward claimed!', 'success');
      if (res.signedAthlete) {
        setActiveCinematic({
          kind: 'signing',
          athlete: res.signedAthlete,
          sourceLabel:
            tier >= 12 ? 'PRESIDENT’S ROAD · GENERATIONAL WONDERKID' : 'PRESIDENT’S ROAD · RISING PROSPECT',
          feeLabel: `U19 Academy Contract · ${res.signedAthlete.potential} POT`,
        });
      }
    },
    [commitFranchise, pushToast]
  );

  const claimPassBonusVault = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = claimSeasonPassBonusVault(current, Date.now());
    if (!res.ok) return pushToast(res.reason ?? 'Bonus Vault not ready yet.', 'info');
    commitFranchise(res.state);
    pushToast(res.summary ?? 'Bonus Vault claimed!', 'success');
  }, [commitFranchise, pushToast]);

  const trainPlayer = useCallback(
    (sportId: SportId, athleteId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = trainDivisionAthlete(current, sportId, athleteId, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Cannot train yet.', 'error');
      commitFranchise(res.state);
      pushToast(`Training complete: ${(res.improvedStats ?? []).join(', ')}`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const unlockSport = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = unlockSportDivision(current, sportId, Date.now(), undefined, onlineClubs);
      if (!res.ok) return pushToast(res.reason ?? 'Requirements not met.', 'error');
      commitFranchise(res.state);
      pushToast(`${getSportConfig(sportId).name} founded! (+25 Prestige)`, 'success');
    },
    [commitFranchise, pushToast, onlineClubs]
  );

  const playMatch = useCallback(
    (sportId: SportId, useExpressTokens = false) => {
      const current = franchiseRef.current;
      if (!current || sessionRef.current) return;
      const ts = Date.now();
      const prep = prepareNextLeagueMatch(current, sportId, ts, useExpressTokens);
      if (!prep.ok || !prep.prepared) {
        pushToast(prep.reason ?? 'Cannot start fixture.', 'error');
        return;
      }
      commitFranchise(prep.state);
      const match = simulateMatch({
        state: prep.state,
        sportId,
        mode: 'league',
        season: prep.prepared.season,
        round: prep.prepared.round,
        homeTeam: prep.prepared.homeTeam,
        awayTeam: prep.prepared.awayTeam,
        now: ts,
      });
      const nextSession: ActiveMatchSession = {
        mode: 'league',
        sportId,
        fixtureId: prep.prepared.fixtureId,
        homeTeam: prep.prepared.homeTeam,
        awayTeam: prep.prepared.awayTeam,
        match,
        committed: false,
      };
      sessionRef.current = nextSession;
      setActiveMatchSession(nextSession);
    },
    [commitFranchise, pushToast]
  );

  const playScrimmage = useCallback(
    (sportId: SportId, opts?: { allowPreview?: boolean; force3D?: boolean }) => {
      const current = franchiseRef.current;
      if (!current || sessionRef.current) return;
      const ts = Date.now();
      const existingDiv = current.sports[sportId];
      if (!existingDiv && !opts?.allowPreview) return;

      const previewDivision = existingDiv
        ? undefined
        : createSportDivision(sportId, current.club, 1, createRng(ts), []);
      const div = existingDiv ?? previewDivision!;
      const simState = existingDiv
        ? current
        : {
            ...current,
            sports: {
              ...current.sports,
              [sportId]: div,
            },
          };

      const userTeam = div.teams.find((t) => t.isUser)!;
      const sparringOpp = div.teams.find((t) => !t.isUser) ?? div.teams[1];
      const match = simulateMatch({
        state: simState,
        sportId,
        mode: 'scrimmage',
        season: div.season,
        round: 0,
        homeTeam: userTeam,
        awayTeam: sparringOpp,
        now: ts,
      });
      const nextSession: ActiveMatchSession = {
        mode: 'scrimmage',
        sportId,
        previewDivision,
        force3D: opts?.force3D,
        homeTeam: userTeam,
        awayTeam: sparringOpp,
        match,
        committed: false,
      };
      sessionRef.current = nextSession;
      setActiveMatchSession(nextSession);
    },
    []
  );

  const challengeOnlineClub = useCallback(
    (opponent: PublicClubSnapshot, sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current || sessionRef.current) return;
      const division = current.sports[sportId];
      if (!division) {
        pushToast(`Unlock ${getSportConfig(sportId).shortName} first.`, 'error');
        return;
      }
      const ts = Date.now();
      const energyRes = consumeMatchEnergy(current, 1, ts);
      if (!energyRes.ok) return pushToast(energyRes.reason ?? 'Not enough Match Energy.', 'error');
      commitFranchise(energyRes.state);

      const userTeam = division.teams.find((t) => t.isUser)!;
      const oppTeam = snapshotToLeagueTeam(opponent, sportId);
      const match = simulateMatch({
        state: energyRes.state,
        sportId,
        mode: 'pvp',
        season: division.season,
        round: 0,
        homeTeam: userTeam,
        awayTeam: oppTeam,
        now: ts,
      });
      const nextSession: ActiveMatchSession = {
        mode: 'pvp',
        sportId,
        pvpOpponent: opponent,
        homeTeam: userTeam,
        awayTeam: oppTeam,
        match,
        committed: false,
      };
      sessionRef.current = nextSession;
      setActiveMatchSession(nextSession);
    },
    [commitFranchise, pushToast]
  );

  const playCupMatch = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current || sessionRef.current) return;
      const ts = Date.now();
      const prep = prepareCupMatch(current, sportId, ts);
      if (!prep.ok || !prep.prepared) {
        pushToast(prep.reason ?? 'Cannot start Cup match.', 'error');
        return;
      }
      commitFranchise(prep.state);
      const match = simulateMatch({
        state: prep.state,
        sportId,
        mode: 'cup',
        allowDrawsOverride: false,
        season: prep.prepared.season,
        round: prep.prepared.stage === 'quarterfinal' ? 1 : prep.prepared.stage === 'semifinal' ? 2 : 3,
        homeTeam: prep.prepared.homeTeam,
        awayTeam: prep.prepared.awayTeam,
        now: ts,
      });
      const nextSession: ActiveMatchSession = {
        mode: 'cup',
        sportId,
        cupMatchId: prep.prepared.cupMatchId,
        cupStage: prep.prepared.stage,
        homeTeam: prep.prepared.homeTeam,
        awayTeam: prep.prepared.awayTeam,
        match,
        committed: false,
      };
      sessionRef.current = nextSession;
      setActiveMatchSession(nextSession);
    },
    [commitFranchise, pushToast]
  );

  const playContinentalMatch = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current || sessionRef.current) return;
      const ts = Date.now();
      const prep = prepareContinentalCupMatch(current, sportId, ts);
      if (!prep.ok || !prep.prepared) {
        pushToast(prep.reason ?? 'Cannot start Continental Champions Cup match.', 'error');
        return;
      }
      commitFranchise(prep.state);
      const match = simulateMatch({
        state: prep.state,
        sportId,
        mode: 'cup',
        allowDrawsOverride: false,
        season: prep.prepared.season,
        round: prep.prepared.stage === 'quarterfinal' ? 1 : prep.prepared.stage === 'semifinal' ? 2 : 3,
        homeTeam: prep.prepared.homeTeam,
        awayTeam: prep.prepared.awayTeam,
        now: ts,
      });
      const nextSession: ActiveMatchSession = {
        mode: 'cup',
        sportId,
        cupMatchId: prep.prepared.cupMatchId,
        cupStage: prep.prepared.stage,
        isContinentalCup: true,
        homeTeam: prep.prepared.homeTeam,
        awayTeam: prep.prepared.awayTeam,
        match,
        committed: false,
      };
      sessionRef.current = nextSession;
      setActiveMatchSession(nextSession);
    },
    [commitFranchise, pushToast]
  );

  const recalculateLiveMatch = useCallback(
    (opts: {
      tactic: TacticStyle;
      formation?: string;
      starterIds: string[];
      attackDelta: number;
      defenseDelta: number;
    }): MatchResult | null => {
      const current = franchiseRef.current;
      const sess = sessionRef.current;
      if (!current || !sess || sess.committed || sess.mode === 'replay') return null;
      const simState =
        current.sports[sess.sportId] || !sess.previewDivision
          ? current
          : {
              ...current,
              sports: {
                ...current.sports,
                [sess.sportId]: sess.previewDivision,
              },
            };
      return simulateMatch({
        state: simState,
        sportId: sess.sportId,
        mode: sess.mode,
        allowDrawsOverride: sess.mode === 'cup' ? false : undefined,
        season: sess.match.season,
        round: sess.match.round,
        homeTeam: sess.homeTeam,
        awayTeam: sess.awayTeam,
        now: Date.now(),
        overrideUserTactic: opts.tactic,
        overrideFormation: opts.formation,
        overrideStarterIds: opts.starterIds,
        liveBoost: { attackDelta: opts.attackDelta, defenseDelta: opts.defenseDelta },
      });
    },
    []
  );

  const finalizeLiveMatch = useCallback(
    (finalMatch: MatchResult) => {
      const current = franchiseRef.current;
      const sess = sessionRef.current;
      if (!current || !sess || sess.committed || sess.mode === 'replay') return;

      const ts = Date.now();
      if (sess.mode === 'league' && sess.fixtureId) {
        commitFranchise(commitLeagueMatchResult(current, sess.sportId, sess.fixtureId, finalMatch, ts));
      } else if (sess.mode === 'cup' && sess.cupMatchId) {
        commitFranchise(
          sess.isContinentalCup
            ? commitContinentalCupMatchResult(current, sess.sportId, sess.cupMatchId, finalMatch, ts)
            : commitCupMatchResult(current, sess.sportId, sess.cupMatchId, finalMatch, ts)
        );
        const userScore = finalMatch.userIsHome ? finalMatch.homeScore : finalMatch.awayScore;
        const oppScore = finalMatch.userIsHome ? finalMatch.awayScore : finalMatch.homeScore;
        if (sess.cupStage === 'final' && userScore > oppScore) {
          const div = current.sports[sess.sportId];
          const captainName = div ? resolveDivisionLeadership(div).captain?.name : undefined;
          pendingPostMatchCinematicRef.current = buildTrophyCeremonyPayload({
            category: 'cup',
            sportId: sess.sportId,
            season: div?.season ?? finalMatch.season,
            tier: div?.divisionTier,
            captainName,
            scoreline: `${finalMatch.homeScore}–${finalMatch.awayScore}`,
          });
        }
      } else if (sess.mode === 'pvp' && sess.pvpOpponent) {
        commitFranchise(applyPvpMatchResult(current, sess.pvpOpponent, finalMatch, ts));
      } else if (sess.mode === 'scrimmage' && !sess.previewDivision) {
        // Scrimmage gives tactical sharpness + quest progress + Pass XP with zero league risk!
        const next = recordQuestProgress(
          {
            ...current,
            treasury: current.treasury + 25_000,
            seasonPass: {
              ...(current.seasonPass ?? { seasonNumber: 1, xp: 0, premiumUnlocked: false, claimedFreeTiers: [], claimedPremiumTiers: [] }),
              xp: (current.seasonPass?.xp ?? 0) + 35,
            },
            updatedAt: ts,
          },
          'match',
          1
        );
        commitFranchise(next);
      }

      setActiveMatchSession((prev) =>
        prev ? { ...prev, match: { ...finalMatch, id: prev.match.id }, committed: true } : null
      );

      // Schedule next League match cooldown reminder & quietly sync Play Games achievements
      const latestState = franchiseRef.current;
      if (latestState) {
        if (sess.mode === 'league' && !latestState.devFastMode) {
          const nextEnergyMs = getNextEnergyMs(latestState, ts);
          if (nextEnergyMs > 15_000) {
            void notificationService.scheduleNextLeagueMatchReady(
              sess.sportId,
              latestState.club.name,
              getSportConfig(sess.sportId).shortName,
              ts + nextEnergyMs
            );
          }
        }
        if (playGamesService.getState().signedIn) {
          void playGamesService.syncAchievements(latestState);
        }
      }
    },
    [commitFranchise]
  );

  const openMatchReplay = useCallback((match: MatchResult) => {
    setActiveMatchSession({
      mode: 'replay',
      sportId: match.sportId,
      homeTeam: {
        id: match.homeTeamId,
        name: match.homeTeamName,
        shortCode: match.homeTeamName.slice(0, 3).toUpperCase(),
        isUser: match.userIsHome,
        rating: 60,
        tactic: 'balanced',
        primaryColor: match.homeColor ?? '#0EA5E9',
      },
      awayTeam: {
        id: match.awayTeamId,
        name: match.awayTeamName,
        shortCode: match.awayTeamName.slice(0, 3).toUpperCase(),
        isUser: !match.userIsHome,
        rating: 60,
        tactic: 'balanced',
        primaryColor: match.awayColor ?? '#EF4444',
      },
      match,
      committed: true,
    });
  }, []);

  const closeActiveMatch = useCallback(() => {
    const sess = sessionRef.current;
    if (sess && !sess.committed && sess.mode !== 'replay') {
      finalizeLiveMatch(sess.match);
    }
    sessionRef.current = null;
    setActiveMatchSession(null);
    if (pendingPostMatchCinematicRef.current) {
      const nextCin = pendingPostMatchCinematicRef.current;
      pendingPostMatchCinematicRef.current = null;
      setActiveCinematic(nextCin);
    }
  }, [finalizeLiveMatch]);

  const playMatchday = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const { results, state } = playFullClubMatchday(current, Date.now());
    if (results.length === 0) {
      pushToast('Daily fixtures are on cooldown (play PvP/Scrimmage, use Express Tokens, or toggle Dev Fast Mode).', 'info');
      return;
    }
    commitFranchise(state);
    const preferred = results.find((r) => r.sportId === state.activeSportId) ?? results[0];
    openMatchReplay(preferred);
  }, [commitFranchise, pushToast, openMatchReplay]);

  const challengeClubByCode = useCallback(
    async (codeOrQuery: string, sportId: SportId): Promise<boolean> => {
      const trimmed = codeOrQuery.trim();
      if (!trimmed) {
        pushToast('Enter a Friend Club Code or club name.', 'info');
        return false;
      }
      const found = await adapterRef.current.lookupOnlineClub(trimmed, user?.uid ?? 'me');
      if (!found) {
        pushToast(`No club found matching "${trimmed}".`, 'error');
        return false;
      }
      if (!found.sportRatings[sportId]) {
        pushToast(
          `${found.clubName} hasn't unlocked ${getSportConfig(sportId).shortName} yet.`,
          'info'
        );
        return false;
      }
      setOnlineClubs((prev) =>
        prev.some((c) => c.uid === found.uid) ? prev : [found, ...prev]
      );
      challengeOnlineClub(found, sportId);
      return true;
    },
    [user?.uid, challengeOnlineClub, pushToast]
  );

  const claimPvpRank = useCallback(
    (rankId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = claimPvpRankReward(current, rankId, Date.now());
      if (!res.ok || !res.tier) {
        pushToast(res.reason ?? 'Rank reward unavailable.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast(
        `${res.tier.name} milestone claimed! +${formatCurrency(res.tier.rewardCash, true)} · +${res.tier.rewardTokens} Tokens · +${res.tier.rewardPrestige} Prestige`,
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const claimAchievement = useCallback(
    (achievementId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = claimAchievementReward(current, achievementId, Date.now());
      if (!res.ok || !res.spec) {
        pushToast(res.reason ?? 'Achievement reward unavailable.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast(
        `Achievement Claimed: ${res.spec.title}! +${formatCurrency(res.spec.rewardCash, true)} · +${res.spec.rewardTokens} Tokens · +${res.spec.rewardPrestige} Prestige`,
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const resolveDilemma = useCallback(
    (choiceId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = resolveManagerDilemma(current, choiceId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Could not resolve decision.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast(res.outcomeNote ?? 'Manager decision recorded.', 'success');
    },
    [commitFranchise, pushToast]
  );

  const assignLeadership = useCallback(
    (sportId: SportId, role: 'captain' | 'specialist', athleteId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const athlete = current.sports[sportId]?.roster.find((a) => a.id === athleteId);
      if (!athlete) return;
      commitFranchise(setDivisionLeadership(current, sportId, role, athleteId, Date.now()));
      pushToast(
        role === 'captain'
          ? `${athlete.name} appointed Team Captain (+2% DEF / +1.5% CTRL)!`
          : `${athlete.name} appointed Designated Specialist (+2.5% ATT)!`,
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const resolveShowdownOpponent = useCallback(
    (opponentUid: string): PublicClubSnapshot => {
      const found = onlineClubs.find((c) => c.uid === opponentUid);
      if (found) return found;
      const active = franchiseRef.current?.activeOmniShowdown;
      return {
        uid: opponentUid,
        clubName: active?.opponentName ?? 'Rival Club',
        shortCode: active?.opponentShortCode ?? 'RVL',
        city: active?.opponentCity ?? 'Metro',
        primaryColor: active?.opponentColor ?? '#EF4444',
        secondaryColor: '#F8FAFC',
        prestige: 200,
        pvpElo: 1050,
        unlockedSports: ['football', 'basketball'],
        sportRatings: {},
        isBot: true,
        updatedAt: Date.now(),
      };
    },
    [onlineClubs]
  );

  const launchOmniShowdown = useCallback(
    (opponent: PublicClubSnapshot) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = startOmniShowdown(current, opponent, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Could not start Omni-Sport Showdown.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast(
        `Best-of-${res.state.activeOmniShowdown?.bestOf} Omni-Sport Showdown vs ${opponent.clubName} is LIVE!`,
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const simOmniShowdownLeg = useCallback(() => {
    const current = franchiseRef.current;
    if (!current?.activeOmniShowdown) return;
    const opp = resolveShowdownOpponent(current.activeOmniShowdown.opponentUid);
    const res = playNextOmniShowdownLeg(current, opp, Date.now());
    if (!res.ok) {
      pushToast(res.reason ?? 'Could not play next leg.', 'info');
      return;
    }
    commitFranchise(res.state);
    const updated = res.state.activeOmniShowdown;
    if (res.completedSeries && updated) {
      pushToast(
        updated.status === 'won'
          ? `OMNI-DERBY VICTORY (${updated.userWins}–${updated.oppWins})! +${formatCurrency(updated.rewardCash ?? 0, true)} · +${updated.rewardTokens ?? 0} Tokens · +${updated.rewardPrestige ?? 0} Prestige`
          : `Omni-Derby finished (${updated.userWins}–${updated.oppWins}). +${formatCurrency(updated.rewardCash ?? 0, true)} consolation gate.`,
        updated.status === 'won' ? 'success' : 'info'
      );
    } else if (res.legMatch) {
      const legCfg = getSportConfig(res.legMatch.sportId);
      pushToast(
        `${legCfg.shortName} Leg: ${res.legMatch.homeTeamName} ${res.legMatch.homeScore}–${res.legMatch.awayScore} ${res.legMatch.awayTeamName}`,
        'info'
      );
    }
  }, [commitFranchise, pushToast, resolveShowdownOpponent]);

  const simFullOmniShowdown = useCallback(() => {
    const current = franchiseRef.current;
    if (!current?.activeOmniShowdown) return;
    const opp = resolveShowdownOpponent(current.activeOmniShowdown.opponentUid);
    const res = playFullOmniShowdown(current, opp, Date.now());
    if (!res.ok) {
      pushToast(res.reason ?? 'Could not simulate series.', 'info');
      return;
    }
    commitFranchise(res.state);
    const updated = res.state.activeOmniShowdown;
    if (updated) {
      pushToast(
        updated.status === 'won'
          ? `OMNI-DERBY VICTORY (${updated.userWins}–${updated.oppWins})! +${formatCurrency(updated.rewardCash ?? 0, true)} · +${updated.rewardTokens ?? 0} Tokens`
          : `Omni-Derby concluded (${updated.userWins}–${updated.oppWins}).`,
        updated.status === 'won' ? 'success' : 'info'
      );
    }
  }, [commitFranchise, pushToast, resolveShowdownOpponent]);

  const dismissOmniShowdown = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    commitFranchise(clearFinishedOmniShowdown(current));
  }, [commitFranchise]);

  const refreshAssociation = useCallback(async () => {
    const assocId = franchiseRef.current?.associationId;
    if (!assocId) {
      setAssociation(null);
      return;
    }
    setLoadingAssociation(true);
    try {
      const loaded = await adapterRef.current.loadAssociation(assocId);
      if (loaded) {
        const synced = syncAssociationWeek(loaded, Date.now());
        setAssociation(synced);
        if (synced.seasonWeekKey !== loaded.seasonWeekKey) {
          await adapterRef.current.saveAssociation(synced);
        }
      } else {
        setAssociation(null);
      }
    } finally {
      setLoadingAssociation(false);
    }
  }, []);

  const createAssociation = useCallback(
    async (name: string, tag: string, emblemColor: string) => {
      const current = franchiseRef.current;
      const uid = user?.uid ?? 'local-demo-manager';
      if (!current) return;
      const created = createClubAssociation(current, uid, name, tag, emblemColor, Date.now());
      await adapterRef.current.saveAssociation(created);
      setAssociation(created);
      commitFranchise({ ...current, associationId: created.id, updatedAt: Date.now() });
      pushToast(`Founded Association "${created.name}" [${created.tag}] · Code: ${created.code}`, 'success');
    },
    [commitFranchise, pushToast, user?.uid]
  );

  const joinAssociationByCode = useCallback(
    async (code: string): Promise<boolean> => {
      const current = franchiseRef.current;
      const uid = user?.uid ?? 'local-demo-manager';
      if (!current || !code.trim()) return false;
      const found = await adapterRef.current.findAssociationByCode(code);
      if (!found) {
        pushToast(`No Association found for code "${code.trim().toUpperCase()}".`, 'info');
        return false;
      }
      const res = joinClubAssociation(found, current, uid, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Could not join Association.', 'info');
        return false;
      }
      await adapterRef.current.saveAssociation(res.association);
      setAssociation(res.association);
      commitFranchise({ ...current, associationId: res.association.id, updatedAt: Date.now() });
      pushToast(`Joined Association "${res.association.name}" [${res.association.tag}]!`, 'success');
      return true;
    },
    [commitFranchise, pushToast, user?.uid]
  );

  const recruitAssociationPartner = useCallback(async () => {
    if (!association) return;
    const res = recruitPartnerClubIntoAssociation(association, onlineClubs, Date.now());
    if (!res.ok) {
      pushToast(res.reason ?? 'Could not recruit partner club.', 'info');
      return;
    }
    await adapterRef.current.saveAssociation(res.association);
    setAssociation(res.association);
    pushToast(`${res.recruitedName} joined your Association roster!`, 'success');
  }, [association, onlineClubs, pushToast]);

  const leaveAssociation = useCallback(async () => {
    const current = franchiseRef.current;
    const uid = user?.uid ?? 'local-demo-manager';
    if (!current || !association) return;
    const { association: remaining } = leaveClubAssociation(association, uid, Date.now());
    if (remaining) {
      await adapterRef.current.saveAssociation(remaining);
    } else {
      await adapterRef.current.deleteAssociation(association.id);
    }
    setAssociation(null);
    commitFranchise({ ...current, associationId: null, updatedAt: Date.now() });
    pushToast(`Left Association "${association.name}".`, 'info');
  }, [association, commitFranchise, pushToast, user?.uid]);

  const playAssociationMatch = useCallback(
    async (sportId: SportId) => {
      const current = franchiseRef.current;
      const uid = user?.uid ?? 'local-demo-manager';
      if (!current || !association) return;
      const res = playAssociationTournamentMatch(current, association, uid, sportId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Cannot play Association match right now.', 'info');
        return;
      }
      await adapterRef.current.saveAssociation(res.association);
      setAssociation(res.association);
      commitFranchise(res.state);
      const partnerNote =
        res.partnerBonusPoints && res.partnerBonusPoints > 0
          ? ` (+${res.partnerBonusPoints} partner pts!)`
          : '';
      pushToast(
        `Association Tie: ${res.match?.homeScore}–${res.match?.awayScore} · +${res.pointsEarned} Assoc Pts${partnerNote}`,
        'success'
      );
    },
    [association, commitFranchise, pushToast, user?.uid]
  );

  const claimAssociationChest = useCallback(
    (tier: 1 | 2 | 3) => {
      const current = franchiseRef.current;
      if (!current || !association) return;
      const res = claimAssociationWeeklyChest(current, association, tier, Date.now());
      if (!res.ok || !res.chest) {
        pushToast(res.reason ?? 'Chest not ready yet.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast(
        `${res.chest.label} Claimed! +${formatCurrency(res.chest.rewardCash, true)} · +${res.chest.rewardTokens} Tokens · +${res.chest.rewardPrestige} Prestige`,
        'success'
      );
    },
    [association, commitFranchise, pushToast]
  );

  const bookSecretCamp = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = activateSecretTrainingCamp(current, sportId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Could not activate Secret Training Camp.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast('Secret Training Camp active! +5% ATT / +5% DEF / +4% CTRL next match.', 'success');
    },
    [commitFranchise, pushToast]
  );

  const mentorProspect = useCallback(
    (sportId: SportId, mentorId: string, menteeId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = runVeteranMentorship(current, sportId, mentorId, menteeId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Mentorship unavailable.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast(
        `Mentorship Complete! Passed "${res.traitLabel}" trait + OVR/Potential boost!`,
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const loanOutAthlete = useCallback(
    (sportId: SportId, athleteId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = sendAthleteOnSeasonLoan(current, sportId, athleteId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Could not loan athlete.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast(
        `Loan Agreed! Player sent to ${res.loanClub} (wages waived, returns next season +3–5 OVR).`,
        'success'
      );
    },
    [commitFranchise, pushToast]
  );

  const recallAthlete = useCallback(
    (sportId: SportId, athleteId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = recallLoanedAthlete(current, sportId, athleteId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Could not recall athlete.', 'info');
        return;
      }
      commitFranchise(res.state);
      pushToast('Player recalled from loan back to active bench.', 'info');
    },
    [commitFranchise, pushToast]
  );

  const negotiateTarget = useCallback(
    (targetId: string, offerType: 'cash_discount' | 'cash_plus_tokens') => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = negotiateTransferTarget(current, targetId, offerType, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Negotiation unavailable.', 'info');
        return;
      }
      commitFranchise(res.state);
      if (res.accepted) {
        pushToast(
          `Counter-Offer Accepted! Fee lowered to ${formatCurrency(res.newPrice ?? 0, true)}!`,
          'success'
        );
      } else {
        pushToast('Selling club rejected your counter-offer — asking price stands.', 'info');
      }
    },
    [commitFranchise, pushToast]
  );

  const collectDrawFrenzy = useCallback(
    (
      stash: DrawFrenzyStash,
      opts: { spentExtraTicketTokens?: number; spentRescueTokens?: number } = {}
    ) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = commitDrawFrenzyResult(current, stash, opts, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Could not collect Draw Frenzy rewards.', 'info');
        return;
      }
      commitFranchise(res.state);
      const totalItems = stash.cash + stash.tokens + stash.restPacks + stash.moralePacks + stash.passXp;
      if (totalItems > 0) {
        pushToast(
          `Draw Frenzy Cashed Out! +${formatCurrency(stash.cash, true)} · +${stash.tokens}T · +${stash.restPacks + stash.moralePacks} Packs`,
          'success'
        );
      } else {
        pushToast('Red Card Bust! Better luck in tomorrow’s free Draw Frenzy.', 'info');
      }
    },
    [commitFranchise, pushToast]
  );

  const saveClubKits = useCallback(
    (kits: ClubKitsConfig) => {
      const current = franchiseRef.current;
      if (!current) return;
      commitFranchise(updateClubKits(current, kits, Date.now()));
      pushToast('Custom Home & Away Kits saved! Applied to 2D & 3D matchdays.', 'success');
    },
    [commitFranchise, pushToast]
  );

  const advanceSeason = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const prevDiv = current.sports[sportId];
      const prevSummary = prevDiv?.pendingSeasonSummary;
      const wasChampion = prevSummary?.userRank === 1;
      const prevSeason = prevDiv?.season ?? 1;
      const prevTier = prevDiv?.divisionTier ?? 1;
      const captainName = prevDiv ? resolveDivisionLeadership(prevDiv).captain?.name : undefined;

      const ts = Date.now();
      const res = startNextSeason(current, sportId, ts, undefined, onlineClubs);
      if (!res.ok) return pushToast(res.reason ?? 'Season not ready.', 'error');
      commitFranchise(res.state);
      const liveCount =
        res.state.sports[sportId]?.teams.filter((t) => t.isOnlineGhost).length ?? 0;
      pushToast(
        `${getSportConfig(sportId).shortName} Season ${res.state.sports[sportId]?.season ?? 2} is live!${liveCount > 0 ? ` (${liveCount} Live Clubs joined)` : ''}`,
        'success'
      );

      // Build crisp client-side Season Honors & Annual Academy Class Intake reveal
      if (res.honor && prevSummary) {
        const intakeProspects = generateAnnualAcademyIntakeForSport(res.state, sportId, ts);
        setPendingSeasonReveal({
          sportId,
          completedSeason: prevSeason,
          nextSeason: res.state.sports[sportId]?.season ?? prevSeason + 1,
          userRank: prevSummary.userRank,
          prizeMoney: prevSummary.prizeMoney,
          prestigeBonus: prevSummary.prestigeBonus,
          honor: res.honor,
          intakeProspects,
        });
      }

      if (wasChampion) {
        setActiveCinematic(
          buildTrophyCeremonyPayload({
            category: 'league',
            sportId,
            season: prevSeason,
            tier: prevTier,
            captainName,
          })
        );
      }
    },
    [commitFranchise, pushToast, onlineClubs]
  );

  const unlockClubDoctrine = useCallback(
    (perkId: DoctrinePerkId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const dynastyTier = getDynastyRank(current).current.tier;
      const res = unlockDoctrinePerk(current, perkId, dynastyTier, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Cannot unlock Doctrine perk.', 'error');
      commitFranchise(res.state);
      const spec = DOCTRINE_PERKS[perkId];
      pushToast(`President's Doctrine unlocked: ${spec.title} (${spec.shortEffect})!`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const promoteAnnualProspect = useCallback(
    (prospectId: string) => {
      const current = franchiseRef.current;
      if (!current || !pendingSeasonReveal) return;
      const prospect = pendingSeasonReveal.intakeProspects.find((p) => p.id === prospectId);
      if (!prospect) return;
      const res = promoteAnnualIntakeProspect(current, prospect, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Could not promote graduate.', 'error');
      commitFranchise(res.state);
      setPendingSeasonReveal((prev) =>
        prev
          ? {
              ...prev,
              intakeProspects: prev.intakeProspects.filter((p) => p.id !== prospectId),
            }
          : null
      );
      pushToast(
        `${prospect.athlete.name} (${prospect.athlete.overall} OVR / ${prospect.athlete.potential} POT) promoted to senior squad!`,
        'success'
      );
    },
    [commitFranchise, pendingSeasonReveal, pushToast]
  );

  const releaseAnnualProspect = useCallback(
    (prospectId: string) => {
      setPendingSeasonReveal((prev) =>
        prev
          ? {
              ...prev,
              intakeProspects: prev.intakeProspects.filter((p) => p.id !== prospectId),
            }
          : null
      );
      pushToast('Academy graduate released.', 'info');
    },
    [pushToast]
  );

  const dismissSeasonReveal = useCallback(() => {
    setPendingSeasonReveal(null);
  }, []);

  const triggerRewardedAd = useCallback(
    (rewardType: RewardedAdType, title: string, rewardLabel: string, targetFacilityId?: FacilityId) => {
      const current = franchiseRef.current;
      if (!current) return;
      if (current.daily.adsWatchedToday >= current.daily.maxAdsPerDay) {
        pushToast('Daily rewarded broadcast limit reached. Resets tomorrow!', 'info');
        return;
      }
      if (getAdCardRemainingClaims(current, rewardType) <= 0) {
        pushToast('Daily limit reached for this reward (2/2). Try another broadcast or return tomorrow!', 'info');
        return;
      }

      // Active VIP Manager Convenience Pass holders claim immediately with zero ad playback
      if (current.vip.active) {
        const grant = applyRewardedAdGrant(current, rewardType, Date.now(), targetFacilityId);
        if (!grant.ok) return pushToast(grant.reason ?? 'Reward could not be claimed.', 'error');
        commitFranchise(grant.state);
        pushToast(`VIP Instant Claim · ${grant.summary ?? 'Reward credited!'}`, 'success');
        return;
      }

      // On native Android with @capacitor-community/admob installed, launch the real AdMob video ad;
      // on web/PWA (handledByNative: false), open the built-in RewardedAdModal preview.
      void showNativeRewardedAd().then((nativeRes) => {
        if (!nativeRes.handledByNative) {
          setPendingAd({ rewardType, title, rewardLabel, targetFacilityId });
          return;
        }
        if (!nativeRes.rewarded) {
          pushToast('Ad closed early — watch to completion to claim reward.', 'info');
          return;
        }
        const latest = franchiseRef.current;
        if (!latest) return;
        const grant = applyRewardedAdGrant(latest, rewardType, Date.now(), targetFacilityId);
        if (!grant.ok) return pushToast(grant.reason ?? 'Reward could not be claimed.', 'error');
        commitFranchise(grant.state);
        pushToast(grant.summary ?? 'Reward credited!', 'success');
      });
    },
    [commitFranchise, pushToast]
  );

  const completeRewardedAd = useCallback(() => {
    const current = franchiseRef.current;
    if (!current || !pendingAd) return;
    const res = applyRewardedAdGrant(current, pendingAd.rewardType, Date.now(), pendingAd.targetFacilityId);
    setPendingAd(null);
    if (!res.ok) return pushToast(res.reason ?? 'Reward could not be claimed.', 'error');
    commitFranchise(res.state);
    pushToast(res.summary ?? 'Reward credited!', 'success');
  }, [commitFranchise, pendingAd, pushToast]);

  const cancelRewardedAd = useCallback(() => setPendingAd(null), []);

  const claimAdMilestone = useCallback(
    (threshold: 2 | 5 | 8) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = claimDailyAdMilestone(current, threshold, Date.now());
      if (!res.ok) return pushToast(res.reason ?? 'Milestone not unlocked yet.', 'info');
      commitFranchise(res.state);
      pushToast(res.summary ?? 'Broadcast milestone claimed!', 'success');
    },
    [commitFranchise, pushToast]
  );

  const purchaseStoreSku = useCallback(
    (sku: StoreSkuId, chosenSportId?: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;

      const finishPurchase = () => {
        const latest = franchiseRef.current;
        if (!latest) return;
        const res = applyStorePurchase(latest, sku, Date.now(), chosenSportId);
        if (!res.ok) return pushToast(res.reason ?? 'Purchase unavailable.', 'error');
        commitFranchise(res.state);
        pushToast(res.summary ?? 'Purchase complete!', 'success');
        if (res.signedAthlete) {
          setActiveCinematic({
            kind: 'signing',
            athlete: res.signedAthlete,
            sourceLabel:
              sku === 'prodigy_academy_contract'
                ? 'PRODIGY ACADEMY CONTRACT'
                : sku === 'elite_youth_trialist'
                  ? 'ELITE YOUTH TRIALIST'
                  : 'CLUB STORE SIGNING',
            feeLabel: `U19 Prospect · ${res.signedAthlete.potential} POT`,
          });
        }
      };

      if (isTokenCurrencySku(sku)) {
        finishPurchase();
        return;
      }

      // On native Android with Google Play Billing installed, process real Play Store checkout first
      void purchaseNativePlaySku(sku).then((nativeRes) => {
        if (nativeRes.handledByNative && !nativeRes.purchased) {
          pushToast('Google Play purchase was cancelled or could not be completed.', 'info');
          return;
        }
        finishPurchase();
      });
    },
    [commitFranchise, pushToast]
  );

  const syncAfterAuthSwitch = useCallback(
    async (signedIn: AuthUserInfo) => {
      setUser(signedIn);
      const cloudSave = await adapterRef.current.loadFranchise(signedIn.uid);
      if (cloudSave) {
        const migrated = migrateFranchiseState(cloudSave, Date.now());
        franchiseRef.current = migrated;
        setFranchise(migrated);
      } else if (franchiseRef.current) {
        await adapterRef.current.saveFranchise(signedIn.uid, franchiseRef.current);
      }
      pushToast(`Signed in as ${signedIn.displayName ?? signedIn.email ?? 'Manager'}`, 'success');
    },
    [pushToast]
  );

  const signInGoogle = useCallback(async () => {
    if (!adapterRef.current.signInWithGoogle) {
      pushToast('Add Firebase .env keys to enable Google Cloud Sync.', 'info');
      return;
    }
    try {
      const signedIn = await adapterRef.current.signInWithGoogle();
      await syncAfterAuthSwitch(signedIn);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.',
        'error'
      );
    }
  }, [pushToast, syncAfterAuthSwitch]);

  const signUpEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!adapterRef.current.signUpWithEmail) {
        return { ok: false, error: 'Cloud accounts require Firebase configuration.' };
      }
      try {
        const signedIn = await adapterRef.current.signUpWithEmail(email, password, displayName);
        await syncAfterAuthSwitch(signedIn);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Account creation failed.';
        return { ok: false, error: msg };
      }
    },
    [syncAfterAuthSwitch]
  );

  const signInEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!adapterRef.current.signInWithEmail) {
        return { ok: false, error: 'Cloud accounts require Firebase configuration.' };
      }
      try {
        const signedIn = await adapterRef.current.signInWithEmail(email, password);
        await syncAfterAuthSwitch(signedIn);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed.';
        return { ok: false, error: msg };
      }
    },
    [syncAfterAuthSwitch]
  );

  const sendResetPassword = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      if (!adapterRef.current.sendPasswordReset) {
        return { ok: false, error: 'Cloud accounts require Firebase configuration.' };
      }
      try {
        await adapterRef.current.sendPasswordReset(email);
        pushToast('Password reset email sent! Check your inbox.', 'success');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not send reset email.';
        return { ok: false, error: msg };
      }
    },
    [pushToast]
  );

  const signOutUser = useCallback(async () => {
    if (!adapterRef.current.signOutAccount) return;
    try {
      const guest = await adapterRef.current.signOutAccount();
      setUser(guest);
      const guestSave = await adapterRef.current.loadFranchise(guest.uid);
      const nextFranchise = guestSave ? migrateFranchiseState(guestSave, Date.now()) : null;
      franchiseRef.current = nextFranchise;
      setFranchise(nextFranchise);
      pushToast('Signed out. Switched to a fresh guest session.', 'info');
    } catch {
      pushToast('Sign-out failed. Please try again.', 'error');
    }
  }, [pushToast]);

  const value = useMemo<GameContextValue>(
    () => ({
      loading,
      saving,
      isOffline,
      hasPendingOfflineSync,
      storageMode: adapterRef.current.mode,
      user,
      franchise,
      now,
      toasts,
      activeMatchSession,
      onlineClubs,
      loadingOnlineClubs,
      pendingAd,
      activeCinematic,
      triggerCinematic,
      dismissCinematic,
      dismissToast,
      openMatchReplay,
      closeActiveMatch,
      recalculateLiveMatch,
      finalizeLiveMatch,
      createClub,
      resetClub,
      setActiveSport,
      toggleDevFastMode,
      startUpgrade,
      upgradeSubWing,
      instantFinishUpgrade,
      setCampusDirective,
      markInboxRead,
      claimBoardGoal,
      praiseAthlete,
      renewContract,
      setAthleteFmSettings,
      claimSponsor,
      signSponsorDeal,
      claimDailyLogin,
      claimQuest,
      scoutAcademy,
      promoteProspect,
      buyTarget,
      submitTransferOffer,
      setPlayerTransferListed,
      handleIncomingTransferOffer,
      forceRefreshMarket,
      sellOrRelease,
      swapPlayers,
      autoPickLineup,
      setTactic,
      updateDetailedTactics,
      toggleAutoManage,
      runTeamDrill,
      useSupply,
      unlockAbility,
      hireOrUpgradeStaff,
      hireStaffFromMarket,
      fireStaff,
      refreshStaffCandidates,
      inductHallOfFame,
      upgradeLegacyMonument,
      claimLegendCycle,
      setTicketTier,
      setSponsorStyle,
      bidOnAuction,
      startScoutMission,
      claimScoutReport,
      claimPassTier,
      claimPassBonusVault,
      trainPlayer,
      unlockSport,
      playMatch,
      playCupMatch,
      playContinentalMatch,
      playScrimmage,
      playMatchday,
      challengeOnlineClub,
      challengeClubByCode,
      claimPvpRank,
      claimAchievement,
      resolveDilemma,
      assignLeadership,
      association,
      loadingAssociation,
      launchOmniShowdown,
      simOmniShowdownLeg,
      simFullOmniShowdown,
      dismissOmniShowdown,
      refreshAssociation,
      createAssociation,
      joinAssociationByCode,
      recruitAssociationPartner,
      leaveAssociation,
      playAssociationMatch,
      claimAssociationChest,
      bookSecretCamp,
      mentorProspect,
      loanOutAthlete,
      recallAthlete,
      negotiateTarget,
      collectDrawFrenzy,
      saveClubKits,
      refreshOnlineClubs,
      advanceSeason,
      triggerRewardedAd,
      completeRewardedAd,
      cancelRewardedAd,
      claimAdMilestone,
      purchaseStoreSku,
      unlockClubDoctrine,
      pendingSeasonReveal,
      promoteAnnualProspect,
      releaseAnnualProspect,
      dismissSeasonReveal,
      signInGoogle,
      signUpEmail,
      signInEmail,
      sendResetPassword,
      signOutUser,
    }),
    [
      loading, saving, isOffline, hasPendingOfflineSync, user, franchise, now, toasts, activeMatchSession, onlineClubs,
      loadingOnlineClubs, association, loadingAssociation, pendingAd, activeCinematic, pendingSeasonReveal, triggerCinematic, dismissCinematic,
      dismissToast, openMatchReplay, closeActiveMatch,
      recalculateLiveMatch, finalizeLiveMatch, createClub, resetClub, setActiveSport,
      toggleDevFastMode, startUpgrade, upgradeSubWing, instantFinishUpgrade, setCampusDirective, markInboxRead,
      claimBoardGoal, praiseAthlete, renewContract, setAthleteFmSettings, claimSponsor, signSponsorDeal, claimDailyLogin,
      claimQuest, scoutAcademy, promoteProspect, buyTarget, submitTransferOffer, setPlayerTransferListed,
      handleIncomingTransferOffer, forceRefreshMarket, sellOrRelease,
      swapPlayers, autoPickLineup, setTactic, updateDetailedTactics, toggleAutoManage, runTeamDrill, useSupply, unlockAbility,
      hireOrUpgradeStaff, hireStaffFromMarket, fireStaff, refreshStaffCandidates, inductHallOfFame, upgradeLegacyMonument, claimLegendCycle, setTicketTier,
      setSponsorStyle, bidOnAuction, startScoutMission,
      claimScoutReport, claimPassTier, claimPassBonusVault, trainPlayer, unlockSport, playMatch, playCupMatch, playContinentalMatch, playScrimmage,
      playMatchday, challengeOnlineClub, challengeClubByCode, claimPvpRank, claimAchievement, resolveDilemma, assignLeadership,
      launchOmniShowdown, simOmniShowdownLeg, simFullOmniShowdown, dismissOmniShowdown,
      refreshAssociation, createAssociation, joinAssociationByCode, recruitAssociationPartner,
      leaveAssociation, playAssociationMatch, claimAssociationChest,
      bookSecretCamp, mentorProspect, loanOutAthlete, recallAthlete, negotiateTarget, collectDrawFrenzy, saveClubKits,
      refreshOnlineClubs, advanceSeason, triggerRewardedAd,
      completeRewardedAd, cancelRewardedAd, claimAdMilestone, purchaseStoreSku,
      unlockClubDoctrine, promoteAnnualProspect, releaseAnnualProspect, dismissSeasonReveal,
      signInGoogle, signUpEmail, signInEmail, sendResetPassword, signOutUser,
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
