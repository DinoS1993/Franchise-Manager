import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BatteryCharging,
  Bell,
  Building2,
  Cloud,
  CloudOff,
  Coins,
  Crown,
  Gamepad2,
  Gauge,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
  UserCheck,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { getSportConfig, SPORT_ORDER } from '../../data/sports';
import { useGame } from '../../context/GameContext';
import { getDynastyRank } from '../../engine/clubOps';
import { FACILITY_ORDER, FACILITY_SPECS } from '../../engine/facilities';
import {
  getMatchLengthPreference,
  getMatchLengthPreset,
  getTacticalPromptAutoPause,
  MATCH_LENGTH_PRESETS,
  setMatchLengthPreference,
  setTacticalPromptAutoPause,
  type MatchLengthMode,
} from '../../engine/matchLength';
import { getNextEnergyMs } from '../../engine/retention';
import { useI18n } from '../../i18n';
import {
  emitFloatingFeedback,
  getCameraShakeEnabled,
  setCameraShakeEnabled,
  subscribeCameraShake,
} from '../../services/feedbackBus';
import { hapticsService } from '../../services/hapticsService';
import { notificationService } from '../../services/notificationService';
import {
  PLAY_GAMES_ACHIEVEMENT_MAP,
  playGamesService,
  type PlayGamesState,
} from '../../services/playGamesService';
import {
  soundEngine,
  type AudioSettings,
  type SoundEffectId,
} from '../../services/soundEngine';
import {
  getDeveloperModeEnabled,
  getGraphicsQuality,
  getPerfDebugEnabled,
  setDeveloperModeEnabled,
  setGraphicsQuality,
  setPerfDebugEnabled,
  subscribeDeveloperMode,
  subscribeGraphicsQuality,
  subscribePerfDebug,
  type GraphicsQuality,
} from '../../three/renderCore';
import type { FacilityId, SportId } from '../../types/game';
import { formatCountdown, formatCurrency } from '../../utils/format';
import {
  buildFacilityRevealPayload,
  buildTrophyCeremonyPayload,
} from '../cinematics/cinematicTypes';
import { LanguageSwitcher } from '../shared/LanguageSwitcher';
import { AccountAuthModal } from '../shared/AccountAuthModal';
import { RollingNumber } from '../shared/RollingNumber';

const AUDIO_PREVIEW_CUES: { id: SoundEffectId; label: string }[] = [
  { id: 'referee_whistle', label: 'Referee' },
  { id: 'goal_celebration', label: 'Goal' },
  { id: 'basket_celebration', label: 'Basket' },
  { id: 'yellow_card', label: 'Yellow Card' },
  { id: 'red_card', label: 'Red Card' },
  { id: 'injury', label: 'Injury' },
  { id: 'crowd_cheer', label: 'Crowd' },
];

interface TopHeaderProps {
  onOpenStore?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({ onOpenStore }) => {
  const {
    franchise,
    now,
    storageMode,
    saving,
    isOffline,
    hasPendingOfflineSync,
    user,
    resetClub,
    toggleDevFastMode,
    triggerRewardedAd,
    triggerCinematic,
    playScrimmage,
  } = useGame();
  const { t, tt } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    soundEngine.getSettings()
  );
  const [graphicsQuality, setLocalGraphicsQuality] = useState<GraphicsQuality>(() =>
    getGraphicsQuality()
  );
  const [perfDebug, setLocalPerfDebug] = useState<boolean>(() => getPerfDebugEnabled());
  const [devMode, setLocalDevMode] = useState<boolean>(() => getDeveloperModeEnabled());
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() => hapticsService.isEnabled());
  const [cameraShakeEnabled, setLocalCameraShake] = useState<boolean>(() => getCameraShakeEnabled());
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() =>
    notificationService.isEnabled()
  );
  const [matchLength, setLocalMatchLength] = useState<MatchLengthMode>(() =>
    getMatchLengthPreference()
  );
  const [tacticalAutoPause, setLocalTacticalAutoPause] = useState<boolean>(() =>
    getTacticalPromptAutoPause()
  );
  const [playGames, setPlayGames] = useState<PlayGamesState>(() => playGamesService.getState());
  const [versionTapCount, setVersionTapCount] = useState<number>(0);
  const [showcaseSport, setShowcaseSport] = useState<SportId>('football');
  const [showcaseFacility, setShowcaseFacility] = useState<FacilityId>('stadium');
  const [showcaseFacilityLevel, setShowcaseFacilityLevel] = useState<number>(2);
  const prevTreasuryRef = useRef<number | null>(null);
  const prevPrestigeRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubAudio = soundEngine.subscribe(setAudioSettings);
    const unsubGfx = subscribeGraphicsQuality(setLocalGraphicsQuality);
    const unsubPerf = subscribePerfDebug(setLocalPerfDebug);
    const unsubDev = subscribeDeveloperMode(setLocalDevMode);
    const unsubHaptics = hapticsService.subscribe(setHapticsEnabled);
    const unsubShake = subscribeCameraShake(setLocalCameraShake);
    const unsubNotif = notificationService.subscribe(setNotificationsEnabled);
    const unsubPlayGames = playGamesService.subscribe(setPlayGames);
    return () => {
      unsubAudio();
      unsubGfx();
      unsubPerf();
      unsubDev();
      unsubHaptics();
      unsubShake();
      unsubNotif();
      unsubPlayGames();
    };
  }, []);

  useEffect(() => {
    if (!franchise) return;
    if (prevTreasuryRef.current !== null) {
      const cashDelta = franchise.treasury - prevTreasuryRef.current;
      if (cashDelta >= 1000) {
        emitFloatingFeedback(`+${formatCurrency(cashDelta, true)}`, 'cash');
      }
    }
    prevTreasuryRef.current = franchise.treasury;

    if (prevPrestigeRef.current !== null) {
      const fansDelta = franchise.prestige - prevPrestigeRef.current;
      if (fansDelta >= 1) {
        emitFloatingFeedback(`+${fansDelta} Fans`, 'fans');
      }
    }
    prevPrestigeRef.current = franchise.prestige;
  }, [franchise?.treasury, franchise?.prestige]);

  if (!franchise) return null;

  const nextEnergyMs = getNextEnergyMs(franchise, now);
  const dynasty = getDynastyRank(franchise);

  return (
    <>
      <header className="safe-pad-top relative z-30 shrink-0 border-b border-sky-500/20 bg-gradient-to-b from-[#070C18] via-[#0A1224] to-[#080E1C]">
        <div
          className="h-[2px] w-full opacity-90"
          style={{
            background: `linear-gradient(90deg, ${franchise.club.primaryColor} 0%, #FBBF24 50%, ${franchise.club.secondaryColor} 100%)`,
          }}
        />
        <div className="safe-pad-right flex items-center justify-between gap-2 pl-2.5 py-1 sm:pl-3.5">
          {/* LEFT: Club Name & Status (Crest anchored at top of Left Rail) */}
          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1
                  data-i18n-ignore="true"
                  title={franchise.club.name}
                  className={`truncate font-display font-extrabold uppercase leading-none tracking-wide text-white ${
                    franchise.club.name.length > 20
                      ? 'text-xs sm:text-sm'
                      : franchise.club.name.length > 13
                        ? 'text-sm sm:text-base'
                        : 'text-base sm:text-lg'
                  }`}
                >
                  {franchise.club.name}
                </h1>
                {franchise.vip.active && (
                  <span
                    data-i18n-bound="true"
                    className="inline-flex items-center gap-0.5 rounded-md border border-amber-400/50 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-300"
                  >
                    <Crown className="h-2.5 w-2.5" />
                    {t('header.vip')}
                  </span>
                )}
                {franchise.devFastMode && (
                  <span
                    data-i18n-bound="true"
                    className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyan-300"
                  >
                    {t('header.fast')}
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                <span className={`font-bold ${dynasty.current.colorClass}`}>
                  {tt(dynasty.current.title)}
                </span>
                <span className="text-slate-600">•</span>
                <span
                  data-i18n-bound="true"
                  className={`inline-flex items-center gap-1 font-medium ${
                    isOffline || hasPendingOfflineSync ? 'text-amber-300' : 'text-slate-400'
                  }`}
                >
                  {isOffline || hasPendingOfflineSync ? (
                    <CloudOff className="h-2.5 w-2.5 text-amber-400" />
                  ) : storageMode === 'firebase' ? (
                    <Cloud className="h-2.5 w-2.5 text-emerald-400" />
                  ) : (
                    <CloudOff className="h-2.5 w-2.5 text-slate-500" />
                  )}
                  {isOffline || hasPendingOfflineSync
                    ? tt('Offline · Syncs Automatically')
                    : saving
                      ? t('header.syncing')
                      : storageMode === 'firebase'
                        ? t('header.online')
                        : t('header.demo')}
                </span>
              </p>
            </div>
          </div>

          {/* RIGHT: Slanted MLBB-Style Resource Crystals */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Match Energy */}
            <button
              type="button"
              data-i18n-bound="true"
              onClick={() => {
                if (franchise.energy.current < franchise.energy.max) {
                  triggerRewardedAd(
                    'energy_refill',
                    t('header.rechargeEnergy'),
                    t('header.plusTwoEnergy')
                  );
                }
              }}
              title={
                nextEnergyMs > 0
                  ? t('header.nextEnergy', { time: formatCountdown(nextEnergyMs) })
                  : t('header.fullEnergy')
              }
              className="group flex items-center gap-1.5 -skew-x-12 rounded-md border border-sky-400/35 bg-slate-950/85 px-2.5 py-1 shadow-inner transition hover:border-sky-400"
            >
              <div className="flex skew-x-12 items-center gap-1">
                <BatteryCharging className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-mono-num text-xs font-extrabold text-sky-200">
                  {franchise.devFastMode ? '∞' : `${franchise.energy.current}/${franchise.energy.max}`}
                </span>
                {!franchise.devFastMode && franchise.energy.current < franchise.energy.max && (
                  <span className="ml-0.5 flex h-3.5 w-3.5 items-center justify-center rounded bg-sky-400 text-slate-950">
                    <Plus className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
            </button>

            {/* Treasury (€) */}
            <div
              data-i18n-ignore="true"
              className="flex items-center -skew-x-12 rounded-md border border-emerald-400/35 bg-slate-950/85 px-2.5 py-1 shadow-inner"
            >
              <div className="flex skew-x-12 items-center gap-1">
                <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                <RollingNumber
                  value={franchise.treasury}
                  format={(v) => formatCurrency(v, true)}
                  className="font-mono-num text-xs font-extrabold text-emerald-300"
                />
              </div>
            </div>

            {/* Club Tokens + Quick Shop '+' */}
            <button
              type="button"
              data-i18n-ignore="true"
              onClick={onOpenStore}
              className="flex items-center -skew-x-12 rounded-md border border-amber-400/45 bg-slate-950/85 px-2.5 py-1 shadow-inner transition hover:border-amber-300"
            >
              <div className="flex skew-x-12 items-center gap-1">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <RollingNumber
                  value={franchise.tokens}
                  className="font-mono-num text-xs font-extrabold text-amber-300"
                />
                {onOpenStore && (
                  <span className="ml-0.5 flex h-3.5 w-3.5 items-center justify-center rounded bg-amber-400 text-slate-950">
                    <Plus className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
            </button>

            {/* Prestige */}
            <div
              data-i18n-ignore="true"
              className="hidden items-center -skew-x-12 rounded-md border border-cyan-400/30 bg-slate-950/85 px-2.5 py-1 sm:flex"
            >
              <div className="flex skew-x-12 items-center gap-1">
                <Award className="h-3.5 w-3.5 text-cyan-400" />
                <RollingNumber
                  value={franchise.prestige}
                  className="font-mono-num text-xs font-extrabold text-cyan-200"
                />
              </div>
            </div>

            {/* Quick Sound Mute / Unmute */}
            <button
              id="quick-mute-btn"
              type="button"
              data-sfx="none"
              onClick={() => {
                const next = soundEngine.toggleMute();
                if (!next.muted) soundEngine.play('ui_click');
              }}
              className={`rounded-lg border p-1.5 transition ${
                audioSettings.muted
                  ? 'border-rose-500/40 bg-rose-950/50 text-rose-300 hover:text-white'
                  : 'border-slate-700/80 bg-slate-950/85 text-emerald-300 hover:border-emerald-400/60 hover:text-white'
              }`}
              title={audioSettings.muted ? tt('Unmute Sound') : tt('Mute Sound')}
              aria-label={audioSettings.muted ? tt('Unmute Sound') : tt('Mute Sound')}
            >
              {audioSettings.muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <button
              id="club-settings-btn"
              type="button"
              onClick={() => setMenuOpen(true)}
              className="rounded-lg border border-slate-700/80 bg-slate-950/85 p-1.5 text-slate-300 transition hover:border-sky-400/60 hover:text-white"
              aria-label={t('header.settingsAria')}
              data-i18n-bound="true"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm"
          data-i18n-bound="true"
        >
          <div className="surface-card flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl p-3.5 shadow-2xl">
            <div className="mb-2.5 flex shrink-0 items-center justify-between border-b border-slate-800/80 pb-2">
              <h2 className="font-display text-lg font-bold uppercase text-white">
                {t('header.settingsTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                aria-label={t('common.close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="fm-scroll-pane grid min-h-0 flex-1 grid-cols-2 gap-3 pr-1 text-xs">
              {/* LEFT COLUMN: Language + Audio & Match SFX */}
              <div className="space-y-2.5">
                <LanguageSwitcher variant="settings-row" />

                <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                      {audioSettings.muted ? (
                        <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                      <span>{tt('Audio & Match SFX')}</span>
                    </div>
                    <button
                      type="button"
                      data-sfx="none"
                      onClick={() => {
                        const next = soundEngine.toggleMute();
                        if (!next.muted) soundEngine.play('ui_click');
                      }}
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition ${
                        audioSettings.muted
                          ? 'border border-rose-500/40 bg-rose-950/40 text-rose-200'
                          : 'bg-emerald-400 text-slate-950'
                      }`}
                    >
                      {audioSettings.muted ? t('header.off') : t('header.on')}
                    </button>
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{tt('Master Volume')}</span>
                      <span className="font-mono-num font-bold text-slate-200">
                        {Math.round(audioSettings.masterVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audioSettings.masterVolume * 100)}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        soundEngine.updateSettings({
                          masterVolume: pct / 100,
                          muted: pct === 0 ? true : false,
                        });
                      }}
                      className="h-1.5 w-full cursor-pointer accent-emerald-400"
                      aria-label={tt('Master Volume')}
                    />
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span>{tt('Music & Crowd')}</span>
                          <span className="font-mono-num font-bold text-slate-200">
                            {Math.round((audioSettings.musicVolume ?? 0.7) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round((audioSettings.musicVolume ?? 0.7) * 100)}
                          onChange={(e) => {
                            const pct = Number(e.target.value);
                            soundEngine.updateSettings({
                              musicVolume: pct / 100,
                              crowdEnabled: pct > 0,
                            });
                          }}
                          className="h-1.5 w-full cursor-pointer accent-amber-400"
                          aria-label={tt('Music & Crowd')}
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span>{tt('Match & UI SFX')}</span>
                          <span className="font-mono-num font-bold text-slate-200">
                            {Math.round((audioSettings.sfxVolume ?? 0.85) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round((audioSettings.sfxVolume ?? 0.85) * 100)}
                          onChange={(e) => {
                            const pct = Number(e.target.value);
                            soundEngine.updateSettings({
                              sfxVolume: pct / 100,
                              sfxEnabled: pct > 0,
                            });
                          }}
                          className="h-1.5 w-full cursor-pointer accent-sky-400"
                          aria-label={tt('Match & UI SFX')}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-sfx="none"
                      onClick={() => {
                        const next = soundEngine.updateSettings({
                          sfxEnabled: !audioSettings.sfxEnabled,
                        });
                        if (next.sfxEnabled && !next.muted) soundEngine.play('ui_click');
                      }}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                        audioSettings.sfxEnabled
                          ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {tt('Sound Effects')}: {audioSettings.sfxEnabled ? t('header.on') : t('header.off')}
                    </button>
                    <button
                      type="button"
                      data-sfx="none"
                      onClick={() => {
                        const next = soundEngine.updateSettings({
                          crowdEnabled: !audioSettings.crowdEnabled,
                        });
                        if (next.crowdEnabled && !next.muted) soundEngine.play('crowd_cheer');
                      }}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                        audioSettings.crowdEnabled
                          ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {tt('Stadium Crowd')}: {audioSettings.crowdEnabled ? t('header.on') : t('header.off')}
                    </button>
                  </div>

                  <div className="space-y-1 border-t border-slate-800/80 pt-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {tt('Preview Match Sounds')}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {AUDIO_PREVIEW_CUES.map((cue) => (
                        <button
                          key={cue.id}
                          type="button"
                          data-sfx="none"
                          onClick={() => {
                            if (audioSettings.muted) {
                              soundEngine.updateSettings({ muted: false });
                            }
                            soundEngine.play(cue.id);
                          }}
                          className="rounded-md border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 transition hover:border-sky-400/60 hover:bg-slate-800 hover:text-white"
                        >
                          {tt(cue.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: 3D Graphics Quality + Dev 3D Showcase + Dev Fast Mode + Cloud Sync + Reset Club */}
              <div className="space-y-2.5">
                {/* 3D Graphics Quality (Bloom High vs Performance) */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-slate-950/75 p-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-100">
                      <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                      <span>3D Graphics &amp; Bloom</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {graphicsQuality === 'high'
                        ? 'High: Half-res Bloom & shadow maps active'
                        : 'Performance: Crisp mobile WebGL (Bloom off)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next: GraphicsQuality =
                        graphicsQuality === 'high' ? 'performance' : 'high';
                      setLocalGraphicsQuality(next);
                      setGraphicsQuality(next);
                      hapticsService.light();
                    }}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      graphicsQuality === 'high'
                        ? 'bg-amber-400 text-slate-950'
                        : 'border border-sky-400/40 bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    {graphicsQuality === 'high' ? 'High' : 'Performance'}
                  </button>
                </div>

                {/* Default Match Length & Highlights (5-tier selector) */}
                <div className="space-y-1.5 rounded-xl border border-amber-400/25 bg-slate-950/75 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-100">
                      <Gauge className="h-3.5 w-3.5 text-amber-400" />
                      <span>Match Length</span>
                    </p>
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono-num text-[9.5px] font-extrabold text-amber-300">
                      {getMatchLengthPreset(matchLength).approxDuration}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {MATCH_LENGTH_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        data-sfx="none"
                        onClick={() => {
                          setLocalMatchLength(setMatchLengthPreference(preset.id));
                          hapticsService.light();
                          soundEngine.play('ui_click');
                        }}
                        className={`rounded-lg border px-1 py-1 text-center text-[9.5px] font-extrabold transition ${
                          matchLength === preset.id
                            ? 'border-amber-300 bg-amber-400 text-slate-950 shadow'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        {preset.shortLabel}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {getMatchLengthPreset(matchLength).description}
                  </p>
                </div>

                {/* Native Tactile Haptics, 3D Camera Shake, 5s Tactical Pause & Smart Reminders (clean 2x2 grid) */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-2">
                  <button
                    type="button"
                    data-sfx="none"
                    onClick={() => {
                      const next = hapticsService.toggle();
                      setHapticsEnabled(next);
                      soundEngine.play('ui_click');
                    }}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold transition ${
                      hapticsEnabled
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    <span className="truncate">{tt('Haptics')}</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                        hapticsEnabled ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {hapticsEnabled ? t('header.on') : t('header.off')}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-sfx="none"
                    onClick={() => {
                      const next = setCameraShakeEnabled(!cameraShakeEnabled);
                      setLocalCameraShake(next);
                      hapticsService.light();
                      soundEngine.play('ui_click');
                    }}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold transition ${
                      cameraShakeEnabled
                        ? 'border-sky-400/50 bg-sky-500/15 text-sky-100'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    <span className="truncate">{tt('Cam Shake')}</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                        cameraShakeEnabled ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {cameraShakeEnabled ? t('header.on') : t('header.off')}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-sfx="none"
                    onClick={() => {
                      const next = setTacticalPromptAutoPause(!tacticalAutoPause);
                      setLocalTacticalAutoPause(next);
                      hapticsService.light();
                      soundEngine.play('ui_click');
                    }}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold transition ${
                      tacticalAutoPause
                        ? 'border-violet-400/50 bg-violet-500/15 text-violet-100'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    <span className="truncate">5s Tac Pause</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                        tacticalAutoPause ? 'bg-violet-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {tacticalAutoPause ? t('header.on') : t('header.off')}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-sfx="none"
                    onClick={() => {
                      const next = notificationService.toggle();
                      setNotificationsEnabled(next);
                      hapticsService.light();
                      soundEngine.play('ui_click');
                    }}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold transition ${
                      notificationsEnabled
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-100'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <Bell className="h-3 w-3 shrink-0" />
                      <span className="truncate">{tt('Reminders')}</span>
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                        notificationsEnabled ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {notificationsEnabled ? t('header.on') : t('header.off')}
                    </span>
                  </button>
                </div>

                {/* Google Play Games Services & Achievements Sync Hook */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-slate-950/75 p-2.5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate font-semibold text-slate-100">
                      <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span className="truncate">{tt('Play Games')}</span>
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono-num text-[9.5px] font-extrabold text-emerald-300">
                        {playGames.syncedAchievementIds.length}/{PLAY_GAMES_ACHIEVEMENT_MAP.length}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-[10.5px] text-slate-400">
                      {playGames.signedIn
                        ? `${playGames.playerName ?? tt('Signed In')} · Cloud & Achievements`
                        : 'Sign in for Play Games Achievements & Cloud Sync'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      hapticsService.medium();
                      if (!playGames.signedIn) {
                        void playGamesService.signIn(franchise.club.name).then(() => {
                          void playGamesService.syncCloudSnapshot(franchise);
                        });
                      } else {
                        void playGamesService.syncCloudSnapshot(franchise).then(() => {
                          emitFloatingFeedback('PLAY GAMES SYNCED', 'sync');
                        });
                      }
                    }}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition ${
                      playGames.signedIn
                        ? 'border border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    }`}
                  >
                    {playGames.signedIn ? tt('Sync Achievements') : tt('Sign In')}
                  </button>
                </div>

                {/* Developer-Only Tools (Unlocked by tapping app version 5x; defaults OFF in production) */}
                {devMode && (
                  <>
                    {/* 3D Match PERF Debug Strip (FPS, Draw Calls, Tris, DPR + 5 GPU isolation switches) */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-slate-950/75 p-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-100">
                          <Gauge className="h-3.5 w-3.5 text-emerald-400" />
                          <span>3D Match PERF Strip</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {perfDebug
                            ? 'ON: Live FPS, Draws, Tris, DPR & GPU isolation toggles'
                            : 'OFF: Clean broadcast HUD (hides dev badges)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !perfDebug;
                          setLocalPerfDebug(next);
                          setPerfDebugEnabled(next);
                        }}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          perfDebug
                            ? 'bg-emerald-400 text-slate-950'
                            : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-400/50 hover:text-white'
                        }`}
                      >
                        {perfDebug ? 'PERF ON' : 'OFF'}
                      </button>
                    </div>

                    {/* Dev 3D Showcase Tester */}
                    <div className="space-y-2 rounded-xl border border-amber-400/35 bg-amber-950/15 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-amber-300">
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>3D Showcase Tester</span>
                        </p>
                        <span className="text-[10px] text-slate-300">All 8 Divisions</span>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {SPORT_ORDER.map((sid) => {
                          const cfg = getSportConfig(sid);
                          const active = showcaseSport === sid;
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => setShowcaseSport(sid)}
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                                active
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400'
                              }`}
                            >
                              {cfg.shortName}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const div = franchise.sports[showcaseSport];
                            const sampleAthlete =
                              div?.roster[0] ??
                              franchise.sports[franchise.activeSportId]!.roster[0];
                            setMenuOpen(false);
                            triggerCinematic({
                              kind: 'signing',
                              athlete: {
                                ...sampleAthlete,
                                sportId: showcaseSport,
                                overall: Math.max(82, sampleAthlete.overall),
                                potential: Math.max(90, sampleAthlete.potential),
                              },
                              sourceLabel: '3D Showcase Transfer',
                              feeLabel: '€18.5M',
                            });
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-1.5 text-[10px] font-extrabold text-sky-200 hover:bg-sky-500/30"
                        >
                          <UserCheck className="h-3 w-3" />
                          <span>Signing 3D</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            triggerCinematic(
                              buildTrophyCeremonyPayload({
                                category: 'league',
                                sportId: showcaseSport,
                                season: franchise.sports[showcaseSport]?.season ?? 1,
                                tier: franchise.sports[showcaseSport]?.divisionTier ?? 1,
                              })
                            );
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/20 px-2 py-1.5 text-[10px] font-extrabold text-amber-200 hover:bg-amber-500/30"
                        >
                          <Trophy className="h-3 w-3" />
                          <span>Trophy Lift</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            triggerCinematic(
                              buildFacilityRevealPayload({
                                facilityId: showcaseFacility,
                                newLevel: showcaseFacilityLevel,
                                prestigeGained: showcaseFacilityLevel >= 12 ? 75 : 25,
                              })
                            );
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2 py-1.5 text-[10px] font-extrabold text-emerald-200 hover:bg-emerald-500/30"
                        >
                          <Building2 className="h-3 w-3" />
                          <span>2.5D Facility (Lv.{showcaseFacilityLevel})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            playScrimmage(showcaseSport, { allowPreview: true, force3D: true });
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-violet-400/40 bg-violet-500/20 px-2 py-1.5 text-[10px] font-extrabold text-violet-200 hover:bg-violet-500/30"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>Live 3D Match</span>
                        </button>
                      </div>

                      {/* Facility & Tier Progression Selector for 2.5D Reveal Preview */}
                      <div className="space-y-1.5 border-t border-amber-400/20 pt-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            Facility Preview
                          </span>
                          <div className="flex items-center gap-1">
                            {[
                              { lvl: 2, label: 'Early (T1)' },
                              { lvl: 5, label: 'Pro (T2)' },
                              { lvl: 9, label: 'Elite (T3)' },
                              { lvl: 12, label: 'Iconic (T4)' },
                            ].map((opt) => (
                              <button
                                key={opt.lvl}
                                type="button"
                                onClick={() => setShowcaseFacilityLevel(opt.lvl)}
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                                  showcaseFacilityLevel === opt.lvl
                                    ? 'bg-emerald-400 text-slate-950'
                                    : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {FACILITY_ORDER.map((fid) => {
                            const active = showcaseFacility === fid;
                            return (
                              <button
                                key={fid}
                                type="button"
                                onClick={() => setShowcaseFacility(fid)}
                                className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold transition ${
                                  active
                                    ? 'bg-emerald-400 text-slate-950'
                                    : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-400'
                                }`}
                              >
                                {FACILITY_SPECS[fid].shortName}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-100">
                          <Gauge className="h-3.5 w-3.5 text-cyan-400" />
                          <span>{t('header.devFastTitle')}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">{t('header.devFastDesc')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={toggleDevFastMode}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          franchise.devFastMode
                            ? 'bg-cyan-400 text-slate-950'
                            : 'border border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {franchise.devFastMode ? t('header.on') : t('header.off')}
                      </button>
                    </div>
                  </>
                )}

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <p className="font-semibold text-slate-200">
                    {t('header.storageMode')}:{' '}
                    <span className="text-sky-400">
                      {storageMode === 'firebase'
                        ? t('header.firebaseCloud')
                        : t('header.localDemo')}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    {storageMode === 'firebase'
                      ? user && !user.isAnonymous
                        ? `Signed in: ${user.displayName || user.email || user.uid.slice(0, 8)}`
                        : t('header.syncedTo', { uid: user?.uid.slice(0, 8) ?? '' })
                      : t('header.localHint')}
                  </p>
                  {storageMode === 'firebase' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setAuthModalOpen(true);
                      }}
                      className="mt-2 w-full rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                    >
                      {user?.isAnonymous
                        ? 'Sign In / Create Cloud Account (Google or Email)'
                        : 'Manage Cloud Account / Sign Out'}
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/20 bg-rose-950/20 p-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-rose-200">{t('header.resetTitle')}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">{t('header.resetDesc')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await resetClub();
                      setMenuOpen(false);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('header.resetBtn')}</span>
                  </button>
                </div>

                {/* App Version Footer — 5-tap hidden Developer Mode unlock */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[10px] text-slate-500">
                  <button
                    type="button"
                    onClick={() => {
                      const nextTaps = versionTapCount + 1;
                      if (nextTaps >= 5) {
                        const nextDev = !devMode;
                        setDeveloperModeEnabled(nextDev);
                        setLocalDevMode(nextDev);
                        setVersionTapCount(0);
                      } else {
                        setVersionTapCount(nextTaps);
                      }
                    }}
                    className="select-none rounded px-1 py-0.5 text-left font-mono-num text-[10px] text-slate-400 transition hover:text-slate-200"
                    title="App build version"
                  >
                    Franchise Manager v1.0.0
                    {versionTapCount >= 2 && versionTapCount < 5 && (
                      <span className="ml-1.5 font-sans text-[9px] text-sky-400">
                        ({5 - versionTapCount} more)
                      </span>
                    )}
                  </button>
                  {devMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeveloperModeEnabled(false);
                        setLocalDevMode(false);
                        setVersionTapCount(0);
                      }}
                      className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300 hover:bg-amber-500/25"
                    >
                      Dev Mode ON · Hide
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {authModalOpen && <AccountAuthModal onClose={() => setAuthModalOpen(false)} />}
    </>
  );
};
