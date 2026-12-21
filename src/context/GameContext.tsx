import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getSportConfig } from '../data/sports';
import {
  claimSponsorPayout,
  promoteYouthProspect,
  scoutYouthAcademy,
} from '../engine/economy';
import {
  FACILITY_SPECS,
  resolveCompletedUpgrades,
  startFacilityUpgrade,
} from '../engine/facilities';
import {
  createNewFranchise,
  playFullClubMatchday,
  playNextMatch,
  setDivisionTactic,
  swapLineupPlayers,
  trainDivisionAthlete,
  unlockSportDivision,
  type CreateClubInput,
} from '../engine/franchise';
import { startNextSeason } from '../engine/league';
import {
  buyTransferTarget,
  forceRefreshTransferMarket,
  refreshTransferMarketIfDue,
  sellOrReleaseAthlete,
} from '../engine/transfers';
import {
  createStorageAdapter,
  type AuthUserInfo,
  type StorageAdapter,
  type StorageMode,
} from '../services/storage';
import type { FacilityId, FranchiseState, MatchResult, SportId, TacticStyle } from '../types/game';
import { formatCurrency } from '../utils/format';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'error';
}

export interface GameContextValue {
  loading: boolean;
  saving: boolean;
  storageMode: StorageMode;
  user: AuthUserInfo | null;
  franchise: FranchiseState | null;
  now: number;
  toasts: ToastMessage[];
  activeMatch: MatchResult | null;
  dismissToast: (id: string) => void;
  openMatchReplay: (match: MatchResult) => void;
  closeActiveMatch: () => void;
  createClub: (input: CreateClubInput) => void;
  resetClub: () => Promise<void>;
  setActiveSport: (sportId: SportId) => void;
  startUpgrade: (facilityId: FacilityId) => void;
  claimSponsor: () => void;
  scoutAcademy: () => void;
  promoteProspect: (prospectId: string) => void;
  buyTarget: (targetId: string) => void;
  forceRefreshMarket: () => void;
  sellOrRelease: (sportId: SportId, athleteId: string, mode: 'sell' | 'release') => void;
  swapPlayers: (sportId: SportId, playerAId: string, playerBId: string) => void;
  setTactic: (sportId: SportId, tactic: TacticStyle) => void;
  trainPlayer: (sportId: SportId, athleteId: string) => void;
  unlockSport: (sportId: SportId) => void;
  playMatch: (sportId: SportId) => void;
  playMatchday: () => void;
  advanceSeason: (sportId: SportId) => void;
  signInGoogle: () => Promise<void>;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const adapterRef = useRef<StorageAdapter>(createStorageAdapter());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState<AuthUserInfo | null>(null);
  const [franchise, setFranchise] = useState<FranchiseState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [activeMatch, setActiveMatch] = useState<MatchResult | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const franchiseRef = useRef<FranchiseState | null>(null);
  franchiseRef.current = franchise;

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistState = useCallback(
    (next: FranchiseState) => {
      const uid = user?.uid;
      if (!uid) return;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(async () => {
        setSaving(true);
        try {
          await adapterRef.current.saveFranchise(uid, next);
        } catch {
          pushToast('Could not sync franchise save.', 'error');
        } finally {
          setSaving(false);
        }
      }, 350);
    },
    [user?.uid, pushToast]
  );

  const commitFranchise = useCallback(
    (next: FranchiseState) => {
      setFranchise(next);
      persistState(next);
    },
    [persistState]
  );

  // Initial 1-read bootstrap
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
          const { state: upgraded } = resolveCompletedUpgrades(saved, ts);
          const refreshed = refreshTransferMarketIfDue(upgraded, ts);
          setFranchise(refreshed);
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

  // Dynamic club primary/secondary CSS variables
  useEffect(() => {
    const root = document.documentElement;
    if (franchise) {
      root.style.setProperty('--club-primary', franchise.club.primaryColor);
      root.style.setProperty('--club-secondary', franchise.club.secondaryColor);
    } else {
      root.style.setProperty('--club-primary', '#0EA5E9');
      root.style.setProperty('--club-secondary', '#F59E0B');
    }
  }, [franchise?.club.primaryColor, franchise?.club.secondaryColor, franchise]);

  // 1-second live timer loop for facility countdowns & market refresh
  useEffect(() => {
    const id = window.setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      const current = franchiseRef.current;
      if (!current) return;

      const { state: afterUpgrades, completed } = resolveCompletedUpgrades(current, ts);
      const afterMarket = refreshTransferMarketIfDue(afterUpgrades, ts);

      if (completed.length > 0) {
        const names = completed.map((fid) => FACILITY_SPECS[fid].shortName).join(', ');
        pushToast(`Construction complete: ${names} upgraded! (+${completed.length * 15} Prestige)`, 'success');
        commitFranchise(afterMarket);
      } else if (afterMarket !== current) {
        commitFranchise(afterMarket);
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [commitFranchise, pushToast]);

  const createClub = useCallback(
    (input: CreateClubInput) => {
      const ts = Date.now();
      const fresh = createNewFranchise(input, ts);
      commitFranchise(fresh);
      pushToast(`${fresh.club.name} founded! Welcome to Franchise HQ.`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const resetClub = useCallback(async () => {
    if (user?.uid) {
      await adapterRef.current.deleteFranchise(user.uid);
    }
    setActiveMatch(null);
    setFranchise(null);
    pushToast('Club reset. Ready to found a new franchise.', 'info');
  }, [user?.uid, pushToast]);

  const setActiveSport = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current || !current.unlockedSports.includes(sportId)) return;
      if (current.activeSportId === sportId) return;
      commitFranchise({ ...current, activeSportId: sportId, updatedAt: Date.now() });
    },
    [commitFranchise]
  );

  const startUpgrade = useCallback(
    (facilityId: FacilityId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = startFacilityUpgrade(current, facilityId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Upgrade unavailable.', 'error');
        return;
      }
      commitFranchise(res.state);
      pushToast(`Upgrading ${FACILITY_SPECS[facilityId].shortName}…`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const claimSponsor = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = claimSponsorPayout(current, Date.now());
    if (!res.ok) {
      pushToast(res.reason ?? 'Sponsor not ready.', 'error');
      return;
    }
    commitFranchise(res.state);
    pushToast(`Sponsor payout collected: +${formatCurrency(res.amount ?? 0, true)}`, 'success');
  }, [commitFranchise, pushToast]);

  const scoutAcademy = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = scoutYouthAcademy(current, Date.now());
    if (!res.ok) {
      pushToast(res.reason ?? 'Scouts are busy.', 'error');
      return;
    }
    commitFranchise(res.state);
    pushToast('New multi-sport Youth Academy prospects scouted!', 'success');
  }, [commitFranchise, pushToast]);

  const promoteProspect = useCallback(
    (prospectId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = promoteYouthProspect(current, prospectId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Cannot sign prospect.', 'error');
        return;
      }
      commitFranchise(res.state);
      pushToast('Youth prospect promoted to the senior squad!', 'success');
    },
    [commitFranchise, pushToast]
  );

  const buyTarget = useCallback(
    (targetId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = buyTransferTarget(current, targetId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Transfer failed.', 'error');
        return;
      }
      commitFranchise(res.state);
      pushToast('Transfer completed! New signing joined the roster.', 'success');
    },
    [commitFranchise, pushToast]
  );

  const forceRefreshMarket = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const res = forceRefreshTransferMarket(current, Date.now());
    if (!res.ok) {
      pushToast(res.reason ?? 'Could not refresh market.', 'error');
      return;
    }
    commitFranchise(res.state);
    pushToast('Transfer pool refreshed with fresh targets.', 'info');
  }, [commitFranchise, pushToast]);

  const sellOrRelease = useCallback(
    (sportId: SportId, athleteId: string, mode: 'sell' | 'release') => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = sellOrReleaseAthlete(current, sportId, athleteId, mode, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Action blocked.', 'error');
        return;
      }
      commitFranchise(res.state);
      pushToast(
        mode === 'sell'
          ? `Player sold for ${formatCurrency(res.proceeds ?? 0, true)}.`
          : 'Player released from contract.',
        'info'
      );
    },
    [commitFranchise, pushToast]
  );

  const swapPlayers = useCallback(
    (sportId: SportId, playerAId: string, playerBId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const next = swapLineupPlayers(current, sportId, playerAId, playerBId, Date.now());
      if (next !== current) {
        commitFranchise(next);
        pushToast('Starting lineup updated.', 'info');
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

  const trainPlayer = useCallback(
    (sportId: SportId, athleteId: string) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = trainDivisionAthlete(current, sportId, athleteId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Cannot train yet.', 'error');
        return;
      }
      commitFranchise(res.state);
      pushToast(`Training complete: ${(res.improvedStats ?? []).join(', ')}`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const unlockSport = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = unlockSportDivision(current, sportId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Requirements not met.', 'error');
        return;
      }
      commitFranchise(res.state);
      pushToast(`${getSportConfig(sportId).name} founded! (+25 Prestige)`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const playMatch = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = playNextMatch(current, sportId, Date.now());
      if (!res.ok || !res.match) {
        pushToast(res.reason ?? 'No fixture available.', 'error');
        return;
      }
      commitFranchise(res.state);
      setActiveMatch(res.match);
    },
    [commitFranchise, pushToast]
  );

  const playMatchday = useCallback(() => {
    const current = franchiseRef.current;
    if (!current) return;
    const { results, state } = playFullClubMatchday(current, Date.now());
    if (results.length === 0) {
      pushToast('Complete or roll over finished seasons first.', 'info');
      return;
    }
    commitFranchise(state);
    const preferred = results.find((r) => r.sportId === state.activeSportId) ?? results[0];
    setActiveMatch(preferred);
    if (results.length > 1) {
      pushToast(`Played ${results.length} club fixtures across your active divisions!`, 'success');
    }
  }, [commitFranchise, pushToast]);

  const advanceSeason = useCallback(
    (sportId: SportId) => {
      const current = franchiseRef.current;
      if (!current) return;
      const res = startNextSeason(current, sportId, Date.now());
      if (!res.ok) {
        pushToast(res.reason ?? 'Season not ready.', 'error');
        return;
      }
      commitFranchise(res.state);
      const nextSeasonNum = res.state.sports[sportId]?.season ?? 2;
      pushToast(`${getSportConfig(sportId).shortName} Season ${nextSeasonNum} is live!`, 'success');
    },
    [commitFranchise, pushToast]
  );

  const signInGoogle = useCallback(async () => {
    if (!adapterRef.current.signInWithGoogle) {
      pushToast('Add Firebase .env keys to enable Google Cloud Sync.', 'info');
      return;
    }
    try {
      const signedIn = await adapterRef.current.signInWithGoogle();
      setUser(signedIn);
      const cloudSave = await adapterRef.current.loadFranchise(signedIn.uid);
      if (cloudSave) {
        setFranchise(cloudSave);
      } else if (franchiseRef.current) {
        await adapterRef.current.saveFranchise(signedIn.uid, franchiseRef.current);
      }
      pushToast(`Signed in as ${signedIn.displayName ?? signedIn.email ?? 'Manager'}`, 'success');
    } catch {
      pushToast('Google Sign-In was cancelled or failed.', 'error');
    }
  }, [pushToast]);

  const value = useMemo<GameContextValue>(
    () => ({
      loading,
      saving,
      storageMode: adapterRef.current.mode,
      user,
      franchise,
      now,
      toasts,
      activeMatch,
      dismissToast,
      openMatchReplay: setActiveMatch,
      closeActiveMatch: () => setActiveMatch(null),
      createClub,
      resetClub,
      setActiveSport,
      startUpgrade,
      claimSponsor,
      scoutAcademy,
      promoteProspect,
      buyTarget,
      forceRefreshMarket,
      sellOrRelease,
      swapPlayers,
      setTactic,
      trainPlayer,
      unlockSport,
      playMatch,
      playMatchday,
      advanceSeason,
      signInGoogle,
    }),
    [
      loading,
      saving,
      user,
      franchise,
      now,
      toasts,
      activeMatch,
      dismissToast,
      createClub,
      resetClub,
      setActiveSport,
      startUpgrade,
      claimSponsor,
      scoutAcademy,
      promoteProspect,
      buyTarget,
      forceRefreshMarket,
      sellOrRelease,
      swapPlayers,
      setTactic,
      trainPlayer,
      unlockSport,
      playMatch,
      playMatchday,
      advanceSeason,
      signInGoogle,
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
