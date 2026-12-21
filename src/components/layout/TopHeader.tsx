import React, { useState } from 'react';
import { Award, Cloud, CloudOff, RotateCcw, Settings, Wallet, X } from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { formatCurrency } from '../../utils/format';
import { ClubShield } from '../shared/ClubShield';

export const TopHeader: React.FC = () => {
  const { franchise, storageMode, saving, user, resetClub, signInGoogle } = useGame();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!franchise) return null;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0B101B]/95 backdrop-blur-md">
        {/* Subtle club color top ribbon */}
        <div
          className="h-1 w-full"
          style={{
            background: `linear-gradient(90deg, ${franchise.club.primaryColor} 0%, ${franchise.club.secondaryColor} 100%)`,
          }}
        />
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <ClubShield
              shortCode={franchise.club.shortCode}
              primaryColor={franchise.club.primaryColor}
              secondaryColor={franchise.club.secondaryColor}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate font-display text-lg font-bold uppercase leading-none tracking-wide text-white">
                  {franchise.club.name}
                </h1>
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
                  {saving ? 'Saving…' : storageMode === 'firebase' ? 'Spark Sync' : 'Demo'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5">
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-mono-num text-xs font-bold text-emerald-300">
                {formatCurrency(franchise.treasury, true)}
              </span>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5">
              <Award className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-mono-num text-xs font-bold text-amber-300">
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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-4 backdrop-blur-sm sm:items-center">
          <div className="surface-card w-full max-w-md rounded-2xl p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Club Settings & Storage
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
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <p className="font-semibold text-slate-200">
                  Storage Mode:{' '}
                  <span className="text-sky-400">
                    {storageMode === 'firebase'
                      ? 'Firebase Spark Cloud Firestore'
                      : 'Local Demo Mode (localStorage)'}
                  </span>
                </p>
                <p className="mt-1 leading-relaxed text-slate-400">
                  {storageMode === 'firebase'
                    ? `Synced to compact single-document franchises/${user?.uid.slice(0, 8)}… (1 read on launch, 1 write per save).`
                    : 'Running locally with zero backend required. Add VITE_FIREBASE_* keys in .env to switch automatically to Firebase Auth + Cloud Firestore.'}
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
