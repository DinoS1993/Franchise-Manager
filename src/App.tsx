import React, { useMemo, useState } from 'react';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { TopHeader } from './components/layout/TopHeader';
import { MatchCenterModal } from './components/match/MatchCenterModal';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen';
import { ToastStack } from './components/shared/ToastStack';
import { useGame } from './context/GameContext';
import { FACILITY_ORDER, getFacilityRemainingMs } from './engine/facilities';
import { CampusView } from './views/CampusView';
import { DashboardView } from './views/DashboardView';
import { LeagueView } from './views/LeagueView';
import { MarketView } from './views/MarketView';
import { RosterView } from './views/RosterView';

export const App: React.FC = () => {
  const { loading, franchise, now, toasts, dismissToast, activeMatch, closeActiveMatch } =
    useGame();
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
    <div className="min-h-screen bg-[#0B101B] text-slate-100">
      <TopHeader />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <main className="mx-auto max-w-2xl px-3.5 pb-24 pt-4">
        {activeTab === 'hq' && <DashboardView onNavigate={setActiveTab} />}
        {activeTab === 'campus' && <CampusView />}
        {activeTab === 'roster' && <RosterView />}
        {activeTab === 'market' && <MarketView />}
        {activeTab === 'league' && <LeagueView />}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChange={setActiveTab}
        upgradingCount={upgradingCount}
        hasSeasonReady={hasSeasonReady}
      />

      {activeMatch && <MatchCenterModal match={activeMatch} onClose={closeActiveMatch} />}
    </div>
  );
};

export default App;
