import React, { useState } from 'react';
import { Building2, ChevronRight, Shield, Sparkles, Trophy, Users } from 'lucide-react';
import { CLUB_PRESETS, STARTING_PRESTIGE, STARTING_TREASURY } from '../../engine/franchise';
import { useGame } from '../../context/GameContext';
import { formatCurrency } from '../../utils/format';
import { ClubShield } from '../shared/ClubShield';

const COLOR_SWATCHES = [
  '#0EA5E9',
  '#EF4444',
  '#10B981',
  '#F59E0B',
  '#2563EB',
  '#EC4899',
  '#14B8A6',
  '#F8FAFC',
  '#1E293B',
  '#DC2626',
];

export const OnboardingScreen: React.FC = () => {
  const { createClub, storageMode } = useGame();
  const [name, setName] = useState(CLUB_PRESETS[0].name);
  const [city, setCity] = useState(CLUB_PRESETS[0].city);
  const [primaryColor, setPrimaryColor] = useState(CLUB_PRESETS[0].primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(CLUB_PRESETS[0].secondaryColor);

  const shortCode = (name.trim() || 'FMC')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();

  const applyPreset = (presetId: string) => {
    const found = CLUB_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setName(found.name);
    setCity(found.city);
    setPrimaryColor(found.primaryColor);
    setSecondaryColor(found.secondaryColor);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || city.trim().length < 2) return;
    createClub({
      name: name.trim(),
      city: city.trim(),
      primaryColor,
      secondaryColor,
    });
  };

  return (
    <div className="min-h-screen bg-[#0B101B] px-4 py-6 text-slate-100">
      <div className="mx-auto max-w-lg">
        {/* Top Masthead */}
        <header className="mb-6 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-400">
              Multi-Sport Franchise PWA
            </p>
            <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight text-white">
              Franchise Manager
            </h1>
          </div>
          <span className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300">
            {storageMode === 'firebase' ? 'Firebase Cloud' : 'Local Demo Mode'}
          </span>
        </header>

        {/* Quick-Start Presets */}
        <section className="mb-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quick-Start Club Presets
            </h2>
            <span className="text-[11px] text-slate-500">1-tap identity fill</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CLUB_PRESETS.map((preset) => {
              const selected = name === preset.name && city === preset.city;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-all ${
                    selected
                      ? 'border-sky-400/70 bg-slate-800/95'
                      : 'border-slate-800 bg-slate-900/75 hover:border-slate-700'
                  }`}
                >
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 rounded-full border border-white/25"
                      style={{ backgroundColor: preset.primaryColor }}
                    />
                    <span
                      className="h-3 w-3 rounded-full border border-white/25"
                      style={{ backgroundColor: preset.secondaryColor }}
                    />
                  </div>
                  <span className="line-clamp-1 text-xs font-bold text-white">{preset.name}</span>
                  <span className="text-[11px] text-slate-400">{preset.city}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main Identity Form */}
        <form onSubmit={handleSubmit} className="surface-card space-y-5 rounded-2xl p-5">
          <div className="flex items-center gap-4 border-b border-slate-800/90 pb-4">
            <ClubShield
              shortCode={shortCode}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Franchise Preview
              </p>
              <p className="truncate font-display text-2xl font-bold uppercase text-white">
                {name.trim() || 'Your Club Name'}
              </p>
              <p className="truncate text-xs text-slate-400">
                {city.trim() || 'Home City'} · Est. Season 1
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="club-name-input"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Franchise Name
              </label>
              <input
                id="club-name-input"
                type="text"
                required
                minLength={2}
                maxLength={36}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. FC Cataluna"
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-sky-400"
              />
            </div>
            <div>
              <label
                htmlFor="club-city-input"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Home City
              </label>
              <input
                id="club-city-input"
                type="text"
                required
                minLength={2}
                maxLength={36}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Barcelona"
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-sky-400"
              />
            </div>
          </div>

          {/* Club Colors */}
          <div className="space-y-3">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                Primary Club Color
              </span>
              <div className="flex flex-wrap gap-2">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={`p-${hex}`}
                    type="button"
                    onClick={() => setPrimaryColor(hex)}
                    className={`h-7 w-7 rounded-lg transition-transform ${
                      primaryColor === hex
                        ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select primary color ${hex}`}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                Secondary Accent Color
              </span>
              <div className="flex flex-wrap gap-2">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={`s-${hex}`}
                    type="button"
                    onClick={() => setSecondaryColor(hex)}
                    className={`h-7 w-7 rounded-lg transition-transform ${
                      secondaryColor === hex
                        ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select secondary color ${hex}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Fair-Start Tier 1 Briefing */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>Tier 1 Fair-Start Franchise Package</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <Trophy className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  <strong className="font-mono-num text-slate-200">
                    {formatCurrency(STARTING_TREASURY, true)}
                  </strong>{' '}
                  Treasury · <strong className="font-mono-num text-slate-200">{STARTING_PRESTIGE}</strong> Prestige
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span>Football (15) & Basketball (9) ~59 OVR</span>
              </div>
              <div className="flex items-center gap-2">
                <Shield className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>1 Wonderkid + 1 Captain per starter sport</span>
              </div>
              <div className="flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span>6 expandable sports + shared campus</span>
              </div>
            </div>
          </div>

          <button
            id="found-franchise-btn"
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold text-slate-950 transition hover:brightness-110 active:scale-[0.99]"
            style={{ backgroundColor: primaryColor === '#1E293B' ? '#38BDF8' : primaryColor }}
          >
            <span>Found Multi-Sport Franchise</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
