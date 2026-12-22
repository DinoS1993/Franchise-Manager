import React, { useEffect, useMemo, useState } from 'react';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { TopHeader } from './components/layout/TopHeader';
import { MatchCenterModal } from './components/match/MatchCenterModal';
import { StarSigningCinematic } from './components/cinematics/StarSigningCinematic';
import { TrophyCelebrationCinematic } from './components/cinematics/TrophyCelebrationCinematic';
import {
  NonIntrusiveBannerSlot,
  RewardedAdModal,
} from './components/monetization/MonetizationUi';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen';
import { ToastStack } from './components/shared/ToastStack';
import { useGame } from './context/GameContext';
import { FACILITY_ORDER, getFacilityRemainingMs } from './engine/facilities';
import { useI18n } from './i18n';
import { soundEngine, type SoundEffectId } from './services/soundEngine';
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
      <div className="flex min-h-screen items-center justify-center bg-[#070B14] text-slate-300">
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
      <>
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        <OnboardingScreen />
      </>
    );
  }

  const isLobby = activeTab === 'hq';

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-[#070B14] text-slate-100">
      <TopHeader onOpenStore={() => setActiveTab('store')} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Full-Width Edge-to-Edge Game Viewport above the Floating MLBB Bottom Dock */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <main
          className={`flex-1 overflow-y-auto ${
            isLobby ? 'px-3 pb-24 pt-2 sm:px-5' : 'px-4 pb-24 pt-4'
          }`}
        >
          <div className={isLobby ? 'mx-auto h-full max-w-7xl' : 'mx-auto max-w-6xl'}>
            {activeTab === 'hq' && <DashboardView onNavigate={setActiveTab} />}
            {activeTab === 'campus' && <CampusView />}
            {activeTab === 'roster' && <RosterView />}
            {activeTab === 'market' && <MarketView />}
            {activeTab === 'league' && <LeagueView />}
            {activeTab === 'pvp' && <PvpView />}
            {activeTab === 'store' && <StoreView />}
          </div>
        </main>

        {/* Non-Obstructing Partner Ticker (auto-hidden on Lobby and for VIP holders) */}
        {!isLobby && <NonIntrusiveBannerSlot onOpenStore={() => setActiveTab('store')} />}
      </div>

      {/* Floating Mobile Legends–Style Bottom Lobby Dock */}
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
      <RewardedAdModal />
    </div>
  );
};

export default App;
