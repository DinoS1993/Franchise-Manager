import React, { useMemo, useState } from 'react';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { TopHeader } from './components/layout/TopHeader';
import { MatchCenterModal } from './components/match/MatchCenterModal';
import {
  NonIntrusiveBannerSlot,
  RewardedAdModal,
} from './components/monetization/MonetizationUi';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen';
import { ToastStack } from './components/shared/ToastStack';
import { useGame } from './context/GameContext';
import { FACILITY_ORDER, getFacilityRemainingMs } from './engine/facilities';
import { CampusView } from './views/CampusView';
import { DashboardView } from './views/DashboardView';
import { LeagueView } from './views/LeagueView';
import { MarketView } from './views/MarketView';
import { PvpView } from './views/PvpView';
import { RosterView } from './views/RosterView';
import { StoreView } from './views/StoreView';

export const App: React.FC = () => {
  const {
    loading,
    franchise,
    now,
    toasts,
    dismissToast,
    activeMatchSession,
    closeActiveMatch,
  } = useGame();
  const [activeTab, setActiveTab] = useState<NavTab>('hq');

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
    return questReady + (franchise.daily.loginClaimed ? 0 : 1);
  }, [franchise?.daily]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B101B] text-slate-300">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
          <p className="font-display text-lg font-bold uppercase tracking-wider text-white">
            Loading Franchise HQ…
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

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#0B101B] text-slate-100">
      <TopHeader />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Landscape Game Workspace: Left Navigation Rail + Wide Full-Bleed Main Stage */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <BottomNav
          activeTab={activeTab}
          onChange={setActiveTab}
          upgradingCount={upgradingCount}
          hasSeasonReady={hasSeasonReady}
          unclaimedQuests={unclaimedQuests}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <main className="flex-1 overflow-y-auto px-4 pb-20 pt-4 md:pb-6">
            <div className="mx-auto max-w-6xl">
              {activeTab === 'hq' && <DashboardView onNavigate={setActiveTab} />}
              {activeTab === 'campus' && <CampusView />}
              {activeTab === 'roster' && <RosterView />}
              {activeTab === 'market' && <MarketView />}
              {activeTab === 'league' && <LeagueView />}
              {activeTab === 'pvp' && <PvpView />}
              {activeTab === 'store' && <StoreView />}
            </div>
          </main>

          {/* Non-Obstructing Bottom Partner Banner (auto-hidden for VIP Pass holders) */}
          <NonIntrusiveBannerSlot onOpenStore={() => setActiveTab('store')} />
        </div>
      </div>

      {activeMatchSession && (
        <MatchCenterModal session={activeMatchSession} onClose={closeActiveMatch} />
      )}
      <RewardedAdModal />
    </div>
  );
};

export default App;
