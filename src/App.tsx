import React, { useEffect, useMemo, useState } from 'react';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { LandscapeGuard } from './components/layout/LandscapeGuard';
import { TopHeader } from './components/layout/TopHeader';
import { MatchCenterModal } from './components/match/MatchCenterModal';
import { FacilityRevealOverlay } from './components/cinematics/FacilityRevealOverlay';
import { StarSigningCinematic } from './components/cinematics/StarSigningCinematic';
import { TrophyCelebrationCinematic } from './components/cinematics/TrophyCelebrationCinematic';
import { RewardedAdModal } from './components/monetization/MonetizationUi';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen';
import { ToastStack } from './components/shared/ToastStack';
import { useGame } from './context/GameContext';
import { FACILITY_ORDER, getFacilityRemainingMs } from './engine/facilities';
import { useI18n } from './i18n';
import { soundEngine, type SoundEffectId } from './services/soundEngine';
import { prewarmShared3DAssets } from './three/playerAssetManager';
import { CampusView } from './views/CampusView';
import { DashboardView } from './views/DashboardView';
import { LeagueView } from './views/LeagueView';
import { MarketView } from './views/MarketView';
import { PvpView } from './views/PvpView';
import { RosterView } from './views/RosterView';
import { StoreView } from './views/StoreView';

const DATA_SFX_MAP: Record<string, SoundEffectId> = {
  click: 'ui_click',
  tab: 'ui_tab',
  confirm: 'ui_confirm',
  cancel: 'ui_cancel',
  reward: 'ui_reward',
};

export const App: React.FC = () => {
  const {
    loading,
    franchise,
    now,
    toasts,
    dismissToast,
    activeMatchSession,
    closeActiveMatch,
    activeCinematic,
    dismissCinematic,
  } = useGame();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<NavTab>('hq');

  // Gently pre-parse core shared 3D GLBs (animations, crowd fans, grandstands, trophy, press studio)
  // during browser idle time after franchise boot so opening 3D Match & Cinematics hits warm caches.
  const hasFranchise = Boolean(franchise);
  useEffect(() => {
    if (hasFranchise) {
      prewarmShared3DAssets();
    }
  }, [hasFranchise]);

  // Global tactile menu click & tab switch SFX (unlocks Web Audio on first user gesture)
  useEffect(() => {
    const handleGlobalClick = (event: MouseEvent) => {
      soundEngine.unlock();
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const interactive = target.closest(
        'button, [role="tab"], [role="button"], a[href], select'
      );
      if (!interactive) return;
      if (interactive instanceof HTMLButtonElement && interactive.disabled) return;
      if (interactive.getAttribute('aria-disabled') === 'true') return;

      const sfxAttr =
        interactive.getAttribute('data-sfx') ??
        target.closest('[data-sfx]')?.getAttribute('data-sfx');
      if (sfxAttr === 'none') return;

      const soundId = (sfxAttr && DATA_SFX_MAP[sfxAttr]) || 'ui_click';
      soundEngine.play(soundId);
    };

    document.addEventListener('click', handleGlobalClick);
    return () => {
      document.removeEventListener('click', handleGlobalClick);
    };
  }, []);

  const upgradingCount = useMemo(() => {
    if (!franchise) return 0;
    return FACILITY_ORDER.filter((id) => getFacilityRemainingMs(franchise.facilities[id], now) > 0)
      .length;
  }, [franchise, now]);

  const hasSeasonReady = useMemo(() => {
    if (!franchise) return false;
    return franchise.unlockedSports.some((id) => Boolean(franchise.sports[id]?.pendingSeasonSummary));
  }, [franchise]);

  const unclaimedQuests = useMemo(() => {
    if (!franchise?.daily) return 0;
    const questReady = franchise.daily.quests.filter(
      (q) => !q.claimed && q.progress >= q.target
    ).length;
    const unreadMail = (franchise.inbox ?? []).filter((m) => !m.read).length;
    return questReady + (franchise.daily.loginClaimed ? 0 : 1) + (unreadMail > 0 ? 1 : 0);
  }, [franchise?.daily, franchise?.inbox]);

  if (loading) {
    return (
      <div className="flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-[#070B14] text-slate-300">
        <LandscapeGuard />
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
          <p
            data-i18n-bound="true"
            className="font-display text-lg font-bold uppercase tracking-wider text-white"
          >
            {t('app.entering')}
          </p>
        </div>
      </div>
    );
  }

  if (!franchise) {
    return (
      <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#070B14]">
        <LandscapeGuard />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        <OnboardingScreen />
      </div>
    );
  }

  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#070B14] text-slate-100">
      <LandscapeGuard />
      <TopHeader onOpenStore={() => setActiveTab('store')} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Locked Zero-Scroll Landscape Viewport Canvas */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden px-2.5 py-1.5 sm:px-4 sm:py-2">
        <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-hidden">
          {activeTab === 'hq' && <DashboardView onNavigate={setActiveTab} />}
          {activeTab === 'campus' && <CampusView />}
          {activeTab === 'roster' && <RosterView />}
          {activeTab === 'market' && <MarketView />}
          {activeTab === 'league' && <LeagueView />}
          {activeTab === 'pvp' && <PvpView />}
          {activeTab === 'store' && <StoreView />}
        </div>
      </main>

      {/* Docked Landscape Bottom Navigation Bar */}
      <BottomNav
        activeTab={activeTab}
        onChange={setActiveTab}
        upgradingCount={upgradingCount}
        hasSeasonReady={hasSeasonReady}
        unclaimedQuests={unclaimedQuests}
      />

      {activeMatchSession && (
        <MatchCenterModal session={activeMatchSession} onClose={closeActiveMatch} />
      )}
      {activeCinematic?.kind === 'trophy' && (
        <TrophyCelebrationCinematic
          payload={activeCinematic}
          club={franchise.club}
          onClose={dismissCinematic}
        />
      )}
      {activeCinematic?.kind === 'signing' && (
        <StarSigningCinematic
          payload={activeCinematic}
          club={franchise.club}
          onClose={dismissCinematic}
        />
      )}
      {activeCinematic?.kind === 'facility' && (
        <FacilityRevealOverlay
          payload={activeCinematic}
          club={franchise.club}
          onClose={dismissCinematic}
        />
      )}
      <RewardedAdModal />
    </div>
  );
};

export default App;
