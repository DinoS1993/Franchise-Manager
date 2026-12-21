import React, { useState } from 'react';
import {
  Award,
  BatteryCharging,
  Cloud,
  CloudOff,
  Coins,
  Crown,
  Gauge,
  RotateCcw,
  Settings,
  Wallet,
  X,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { getNextEnergyMs } from '../../engine/retention';
import { formatCountdown, formatCurrency } from '../../utils/format';
import { ClubShield } from '../shared/ClubShield';

export const TopHeader: React.FC = () => {
  const {
    franchise,
    now,
    storageMode,
    saving,
    user,
    resetClub,
    signInGoogle,
    toggleDevFastMode,
    triggerRewardedAd,
  } = useGame();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!franchise) return null;

  const nextEnergyMs = getNextEnergyMs(franchise, now);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0B101B]/95 backdrop-blur-md">
        <div
          className="h-1 w-full"
          style={{
            background: `linear-gradient(90deg, ${franchise.club.primaryColor} 0%, ${franchise.club.secondaryColor} 100%)`,
          }}
        />
        <div className="flex items-center justify-between gap-2 px-3.5 py-2">
          {/* Left: Club Identity */}
          <div className="flex min-w-0 items-center gap-2.5">
            <ClubShield
              shortCode={franchise.club.shortCode}
              primaryColor={franchise.club.primaryColor}
              secondaryColor={franchise.club.secondaryColor}
              crest={franchise.club.crest}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate font-display text-lg font-bold uppercase leading-none tracking-wide text-white">
                  {franchise.club.name}
                </h1>
                {franchise.vip.active && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                    <Crown className="h-2.5 w-2.5" />
                    VIP
                  </span>
                )}
                {franchise.devFastMode && (
                  <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyan-300">
                    Fast Test
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                <span className="truncate">{franchise.club.city}</span>
                <span className="text-slate-600">•</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400">
                  {storageMode === 'firebase' ? (
                    <Cloud className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <CloudOff className="h-3 w-3 text-slate-500" />
                  )}
                  {saving ? 'Saving…' : storageMode === 'firebase' ? 'Spark Online' : 'Demo'}
                </span>
              </p>
            </div>
          </div>

          {/* Right: Landscape Game Resource HUD */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Match Energy Pill */}
            <button
              type="button"
              onClick={() => {
                if (franchise.energy.current < franchise.energy.max) {
                  triggerRewardedAd(
                    'energy_refill',
                    'Recharge Match Energy',
                    '+2 Match Energy'
                  );
                }
              }}
              title={
                nextEnergyMs > 0
                  ? `Next +1 Energy in ${formatCountdown(nextEnergyMs)} · Tap to refill via Ad`
                  : 'Full Match Energy'
              }
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 transition hover:border-sky-500/50"
            >
              <BatteryCharging className="h-3.5 w-3.5 text-sky-400" />
              <span className="font-mono-num text-xs font-bold text-sky-200">
                {franchise.devFastMode ? '∞' : `${franchise.energy.current}/${franchise.energy.max}`}
              </span>
              {!franchise.devFastMode && nextEnergyMs > 0 && (
                <span className="hidden font-mono-num text-[10px] text-slate-400 md:inline">
                  {formatCountdown(nextEnergyMs)}
                </span>
              )}
            </button>

            {/* Treasury (€) */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5">
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-mono-num text-xs font-bold text-emerald-300">
                {formatCurrency(franchise.treasury, true)}
              </span>
            </div>

            {/* Club Tokens (Premium Currency) */}
            <div className="flex items-center gap-1 rounded-lg border border-amber-500/25 bg-slate-900/90 px-2.5 py-1.5">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-mono-num text-xs font-bold text-amber-300">
                {franchise.tokens}
              </span>
            </div>

            {/* Prestige */}
            <div className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 sm:flex">
              <Award className="h-3.5 w-3.5 text-cyan-400" />
              <span className="font-mono-num text-xs font-bold text-cyan-200">
                {franchise.prestige}
              </span>
            </div>

            <button
              id="club-settings-btn"
              type="button"
              onClick={() => setMenuOpen(true)}
              className="rounded-lg border border-slate-800 bg-slate-900/90 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
              aria-label="Club settings and sync status"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-md rounded-2xl p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Club Settings & Sync
              </h2>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Dev Sandbox Pacing Toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-slate-100">
                    <Gauge className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Dev Fast Test Mode</span>
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    Off = real Clash/Top Eleven retention (5m–24h builds, Match Energy). On = 15s builds & unlimited energy for testing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleDevFastMode}
                  className={`shrink-0 rounded-lg px-3 py-1.5 font-bold transition ${
                    franchise.devFastMode
                      ? 'bg-cyan-400 text-slate-950'
                      : 'border border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                >
                  {franchise.devFastMode ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <p className="font-semibold text-slate-200">
                  Storage Mode:{' '}
                  <span className="text-sky-400">
                    {storageMode === 'firebase'
                      ? 'Firebase Spark Cloud + Online PvP'
                      : 'Local Demo Mode (localStorage)'}
                  </span>
                </p>
                <p className="mt-1 leading-relaxed text-slate-400">
                  {storageMode === 'firebase'
                    ? `Synced to franchises/${user?.uid.slice(0, 8)}… and clubs_public for PvP Arena.`
                    : 'Add VITE_FIREBASE_* keys in .env to enable Firebase Auth, Firestore saves, and Online PvP.'}
                </p>
                {storageMode === 'firebase' && user?.isAnonymous && (
                  <button
                    type="button"
                    onClick={async () => {
                      await signInGoogle();
                      setMenuOpen(false);
                    }}
                    className="mt-3 w-full rounded-lg bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                  >
                    Link Google Account
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-rose-500/20 bg-rose-950/20 p-3.5">
                <p className="font-semibold text-rose-200">Reset Franchise</p>
                <p className="mt-1 text-slate-400">
                  Wipes your current club save and returns to the onboarding creator.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await resetClub();
                    setMenuOpen(false);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset & Start Fresh</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
