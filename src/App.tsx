import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { LandscapeGuard } from './components/layout/LandscapeGuard';
import { TopHeader } from './components/layout/TopHeader';
import { MatchCenterModal } from './components/match/MatchCenterModal';
import { FacilityRevealOverlay } from './components/cinematics/FacilityRevealOverlay';
import { StarSigningCinematic } from './components/cinematics/StarSigningCinematic';
import { TrophyCelebrationCinematic } from './components/cinematics/TrophyCelebrationCinematic';
import { RewardedAdModal } from './components/monetization/MonetizationUi';
import {
  FtueGuideBanner,
  loadFtueStep,
  saveFtueStep,
  type FtueStepId,
} from './components/onboarding/FtueGuideOverlay';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen';
import { FloatingFeedbackOverlay } from './components/shared/FloatingFeedbackOverlay';
import { SeasonRolloverRevealModal } from './components/shared/SeasonRolloverRevealModal';
import { ToastStack } from './components/shared/ToastStack';
import { useGame } from './context/GameContext';
import { FACILITY_ORDER, getFacilityRemainingMs } from './engine/facilities';
import { useI18n } from './i18n';
import { hapticsService } from './services/hapticsService';
import {
  exitNativeApp,
  isNativeAndroidPlatform,
  registerBackHandler,
  subscribeAppVisibility,
} from './services/nativeLifecycle';
import { ensureUmpConsent, logFtueAnalyticsEvent } from './services/nativeServices';
import { notificationService } from './services/notificationService';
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
  contract: 'ui_contract',
  upgrade: 'ui_upgrade',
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
    pendingSeasonReveal,
    promoteAnnualProspect,
    releaseAnnualProspect,
    dismissSeasonReveal,
  } = useGame();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<NavTab>('hq');
  const [dynastyOpenSignal, setDynastyOpenSignal] = useState(0);
  const [exitPromptVisible, setExitPromptVisible] = useState(false);
  const [ftueStep, setFtueStep] = useState<FtueStepId>('complete');
  const lastBackPressMsRef = useRef<number>(0);

  // Gently pre-parse core shared 3D GLBs (animations, crowd fans, grandstands, trophy, press studio)
  // during browser idle time after franchise boot so opening 3D Match & Cinematics hits warm caches.
  const hasFranchise = Boolean(franchise);
  useEffect(() => {
    if (hasFranchise) {
      prewarmShared3DAssets();
      void ensureUmpConsent();
    }
  }, [hasFranchise]);

  // Initialize guided 3-minute FTUE strictly for brand-new clubs (never interrupts existing saves)
  const clubCreatedAt = franchise?.createdAt ?? 0;
  const totalMatchesPlayed = franchise?.totalMatchesPlayed ?? 0;

  useEffect(() => {
    if (!clubCreatedAt) return;
    setFtueStep(loadFtueStep(clubCreatedAt, totalMatchesPlayed > 0));
  }, [clubCreatedAt]);

  const advanceFtue = (next: FtueStepId, skipped = false) => {
    setFtueStep(next);
    if (clubCreatedAt) {
      saveFtueStep(clubCreatedAt, next, skipped);
    }
  };

  // Auto-advance FTUE funnel milestones when real actions complete
  useEffect(() => {
    if (ftueStep === 'match' && totalMatchesPlayed > 0) {
      logFtueAnalyticsEvent('first_match_complete');
      advanceFtue('signing');
    }
  }, [ftueStep, totalMatchesPlayed]);

  useEffect(() => {
    if (ftueStep === 'signing' && activeCinematic?.kind === 'signing') {
      logFtueAnalyticsEvent('first_signing');
      advanceFtue('campus');
    }
  }, [ftueStep, activeCinematic]);

  // Capacitor Android & Web background/foreground lifecycle: suspend/resume audio & clear stale local reminders
  useEffect(() => {
    void notificationService.cancelAllTracked();
    return subscribeAppVisibility((isActive) => {
      soundEngine.setAppActive(isActive);
      if (isActive) {
        void notificationService.cancelAllTracked();
      }
    });
  }, []);

  // Android hardware back-button handler: close overlays first -> return to HQ -> confirm exit
  useEffect(() => {
    return registerBackHandler(() => {
      if (activeCinematic) {
        dismissCinematic();
        return true;
      }
      if (pendingSeasonReveal) {
        dismissSeasonReveal();
        return true;
      }
      if (activeMatchSession) {
        closeActiveMatch();
        return true;
      }
      if (activeTab !== 'hq') {
        setActiveTab('hq');
        return true;
      }
      if (isNativeAndroidPlatform()) {
        const nowMs = Date.now();
        if (nowMs - lastBackPressMsRef.current < 2400) {
          exitNativeApp();
          return true;
        }
        lastBackPressMsRef.current = nowMs;
        setExitPromptVisible(true);
        window.setTimeout(() => setExitPromptVisible(false), 2400);
        return true;
      }
      return false;
    });
  }, [
    activeCinematic,
    pendingSeasonReveal,
    activeMatchSession,
    activeTab,
    closeActiveMatch,
    dismissCinematic,
    dismissSeasonReveal,
  ]);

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
      if (sfxAttr === 'confirm' || sfxAttr === 'contract' || sfxAttr === 'upgrade') {
        hapticsService.medium();
      } else if (sfxAttr === 'tab' || interactive.getAttribute('role') === 'tab') {
        hapticsService.light();
      }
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

  useEffect(() => {
    if (ftueStep === 'campus' && upgradingCount > 0) {
      logFtueAnalyticsEvent('ftue_complete');
      advanceFtue('complete');
    }
  }, [ftueStep, upgradingCount]);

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
      <div className="safe-pad-all relative h-[100dvh] w-screen overflow-hidden bg-[#070B14]">
        <LandscapeGuard />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        <OnboardingScreen />
      </div>
    );
  }

  return (
    <div className="relative flex h-[100dvh] w-screen flex-row overflow-hidden bg-[#070B14] text-slate-100">
      <LandscapeGuard />

      {/* Docked Left Vertical Navigation Rail */}
      <BottomNav
        activeTab={activeTab}
        onChange={setActiveTab}
        onOpenDynasty={() => {
          setActiveTab('hq');
          setDynastyOpenSignal((n) => n + 1);
        }}
        upgradingCount={upgradingCount}
        hasSeasonReady={hasSeasonReady}
        unclaimedQuests={unclaimedQuests}
      />

      {/* Right Main Column: Top Resource Bar + FTUE Banner + Locked Viewport Canvas */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <TopHeader onOpenStore={() => setActiveTab('store')} />
        {ftueStep !== 'complete' && (
          <FtueGuideBanner
            step={ftueStep}
            activeTab={activeTab}
            onNavigate={setActiveTab}
            onAdvance={(next) => advanceFtue(next, false)}
            onSkip={() => advanceFtue('complete', true)}
          />
        )}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        <FloatingFeedbackOverlay />
        {exitPromptVisible && (
          <div className="pointer-events-none fixed bottom-6 left-1/2 z-[70] -translate-x-1/2 rounded-xl border border-sky-400/50 bg-slate-950/95 px-4 py-2 text-xs font-bold text-white shadow-2xl">
            Press Back again to exit Franchise Manager
          </div>
        )}

        {/* Locked Zero-Scroll Landscape Viewport Canvas */}
        <main className="safe-pad-right safe-pad-bottom relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden pl-2 py-1.5 sm:pl-3 sm:py-2">
          <div
            key={activeTab}
            className="fm-view-enter mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-hidden"
          >
            {activeTab === 'hq' && (
              <DashboardView
                onNavigate={setActiveTab}
                openDynastySignal={dynastyOpenSignal}
              />
            )}
            {activeTab === 'campus' && <CampusView />}
            {activeTab === 'roster' && <RosterView />}
            {activeTab === 'market' && <MarketView />}
            {activeTab === 'league' && <LeagueView />}
            {activeTab === 'pvp' && <PvpView />}
            {activeTab === 'store' && <StoreView />}
          </div>
        </main>
      </div>

      {activeMatchSession && (
        <MatchCenterModal
          session={activeMatchSession}
          onClose={closeActiveMatch}
          onNavigateTab={setActiveTab}
        />
      )}
      {pendingSeasonReveal && !activeCinematic && (
        <SeasonRolloverRevealModal
          reveal={pendingSeasonReveal}
          onPromote={promoteAnnualProspect}
          onRelease={releaseAnnualProspect}
          onClose={dismissSeasonReveal}
        />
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
