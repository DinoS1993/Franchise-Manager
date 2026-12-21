import React, { useState } from 'react';
import {
  Award,
  BatteryCharging,
  Cloud,
  CloudOff,
  Coins,
  Crown,
  Gauge,
  Plus,
  RotateCcw,
  Settings,
  Wallet,
  X,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { getDynastyRank } from '../../engine/clubOps';
import { getNextEnergyMs } from '../../engine/retention';
import { formatCountdown, formatCurrency } from '../../utils/format';
import { ClubShield } from '../shared/ClubShield';

interface TopHeaderProps {
  onOpenStore?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({ onOpenStore }) => {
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
  const dynasty = getDynastyRank(franchise);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-sky-500/20 bg-gradient-to-b from-[#070C18]/95 via-[#0A1224]/90 to-[#080E1C]/85 backdrop-blur-xl">
        <div
          className="h-[2px] w-full opacity-90"
          style={{
            background: `linear-gradient(90deg, ${franchise.club.primaryColor} 0%, #FBBF24 50%, ${franchise.club.secondaryColor} 100%)`,
          }}
        />
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 sm:px-4">
          {/* LEFT: MLBB-Style Profile Emblem Plate */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative">
              <ClubShield
                shortCode={franchise.club.shortCode}
                primaryColor={franchise.club.primaryColor}
                secondaryColor={franchise.club.secondaryColor}
                crest={franchise.club.crest}
                size="sm"
              />
              <span className="absolute -bottom-1 -right-1 rounded-md border border-amber-300/80 bg-gradient-to-br from-amber-400 to-orange-600 px-1 py-[0.5px] font-mono-num text-[9px] font-black text-slate-950 shadow">
                T{dynasty.current.tier}
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate font-display text-base font-extrabold uppercase leading-none tracking-wider text-white sm:text-lg">
                  {franchise.club.name}
                </h1>
                {franchise.vip.active && (
                  <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-400/50 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-300">
                    <Crown className="h-2.5 w-2.5" />
                    VIP
                  </span>
                )}
                {franchise.devFastMode && (
                  <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyan-300">
                    Fast
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                <span className={`font-bold ${dynasty.current.colorClass}`}>
                  {dynasty.current.title}
                </span>
                <span className="text-slate-600">•</span>
                <span className="inline-flex items-center gap-1 font-medium text-slate-400">
                  {storageMode === 'firebase' ? (
                    <Cloud className="h-2.5 w-2.5 text-emerald-400" />
                  ) : (
                    <CloudOff className="h-2.5 w-2.5 text-slate-500" />
                  )}
                  {saving ? 'Syncing…' : storageMode === 'firebase' ? 'Online' : 'Demo'}
                </span>
              </p>
            </div>
          </div>

          {/* RIGHT: Slanted MLBB-Style Resource Crystals */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Match Energy */}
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
            <div className="flex items-center -skew-x-12 rounded-md border border-emerald-400/35 bg-slate-950/85 px-2.5 py-1 shadow-inner">
              <div className="flex skew-x-12 items-center gap-1">
                <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                <span className="font-mono-num text-xs font-extrabold text-emerald-300">
                  {formatCurrency(franchise.treasury, true)}
                </span>
              </div>
            </div>

            {/* Club Tokens + Quick Shop '+' */}
            <button
              type="button"
              onClick={onOpenStore}
              className="flex items-center -skew-x-12 rounded-md border border-amber-400/45 bg-slate-950/85 px-2.5 py-1 shadow-inner transition hover:border-amber-300"
            >
              <div className="flex skew-x-12 items-center gap-1">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-mono-num text-xs font-extrabold text-amber-300">
                  {franchise.tokens}
                </span>
                {onOpenStore && (
                  <span className="ml-0.5 flex h-3.5 w-3.5 items-center justify-center rounded bg-amber-400 text-slate-950">
                    <Plus className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
            </button>

            {/* Prestige */}
            <div className="hidden items-center -skew-x-12 rounded-md border border-cyan-400/30 bg-slate-950/85 px-2.5 py-1 sm:flex">
              <div className="flex skew-x-12 items-center gap-1">
                <Award className="h-3.5 w-3.5 text-cyan-400" />
                <span className="font-mono-num text-xs font-extrabold text-cyan-200">
                  {franchise.prestige}
                </span>
              </div>
            </div>

            <button
              id="club-settings-btn"
              type="button"
              onClick={() => setMenuOpen(true)}
              className="rounded-lg border border-slate-700/80 bg-slate-950/85 p-1.5 text-slate-300 transition hover:border-sky-400/60 hover:text-white"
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
                Club Settings &amp; Sync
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
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-slate-100">
                    <Gauge className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Dev Fast Test Mode</span>
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    Off = real 8–12 month pacing (up to 72h builds, 1 League match/day). On = 15s builds &amp; unlimited energy for testing.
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
                  Wipes your current club save and opens the Pro Club Crest Studio.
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
                  <span>Reset &amp; Start Fresh</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
