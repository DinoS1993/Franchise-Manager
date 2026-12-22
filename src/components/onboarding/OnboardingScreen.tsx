import React, { useState } from 'react';
import {
  Building2,
  ChevronRight,
  Dices,
  Palette,
  Shield,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { CLUB_PRESETS, STARTING_PRESTIGE, STARTING_TREASURY } from '../../engine/franchise';
import { useGame } from '../../context/GameContext';
import { useI18n } from '../../i18n';
import type {
  ClubCrestConfig,
  CrestFrameStyle,
  CrestIconId,
  CrestPatternId,
  CrestShapeId,
} from '../../types/game';
import { formatCurrency } from '../../utils/format';
import { ClubShield } from '../shared/ClubShield';
import { LanguageSwitcher } from '../shared/LanguageSwitcher';

const COLOR_SWATCHES = [
  '#0284C7',
  '#DC2626',
  '#059669',
  '#F59E0B',
  '#2563EB',
  '#7C3AED',
  '#E11D48',
  '#0D9488',
  '#F8FAFC',
  '#0F172A',
];

const ACCENT_SWATCHES = ['#FDE047', '#FFFFFF', '#38BDF8', '#FB7185', '#34D399', '#F59E0B'];

const SHAPES: { id: CrestShapeId; label: string }[] = [
  { id: 'classic', label: 'European' },
  { id: 'vanguard', label: 'Vanguard' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'circle', label: 'Roundel' },
  { id: 'royal', label: 'Royal' },
  { id: 'diamond', label: 'Diamond' },
];

const PATTERNS: { id: CrestPatternId; label: string }[] = [
  { id: 'stripes', label: 'Stripes' },
  { id: 'sash', label: 'Sash' },
  { id: 'half', label: 'Half Split' },
  { id: 'chevron', label: 'Chevron' },
  { id: 'quartered', label: 'Quartered' },
  { id: 'solid', label: 'Gloss' },
];

const ICONS: { id: CrestIconId; label: string }[] = [
  { id: 'crown', label: 'Crown' },
  { id: 'wings', label: 'Wings' },
  { id: 'star', label: 'Star' },
  { id: 'laurel', label: 'Laurel' },
  { id: 'bolt', label: 'Bolt' },
  { id: 'flame', label: 'Flame' },
  { id: 'trophy', label: 'Trophy' },
  { id: 'swords', label: 'Swords' },
];

const FRAMES: { id: CrestFrameStyle; label: string; swatch: string }[] = [
  { id: 'gold', label: '24K Gold', swatch: 'from-yellow-200 via-amber-500 to-yellow-300' },
  { id: 'platinum', label: 'Platinum', swatch: 'from-slate-100 via-slate-400 to-slate-200' },
  { id: 'carbon', label: 'Cyber Carbon', swatch: 'from-sky-400 via-slate-900 to-sky-400' },
];

type StudioTab = 'identity' | 'shape' | 'emblem';

export const OnboardingScreen: React.FC = () => {
  const { createClub, storageMode } = useGame();
  const { t } = useI18n();
  const [name, setName] = useState(CLUB_PRESETS[0].name);
  const [city, setCity] = useState(CLUB_PRESETS[0].city);
  const [primaryColor, setPrimaryColor] = useState(CLUB_PRESETS[0].primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(CLUB_PRESETS[0].secondaryColor);
  const [crest, setCrest] = useState<ClubCrestConfig>(CLUB_PRESETS[0].crest);
  const [studioTab, setStudioTab] = useState<StudioTab>('identity');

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
    setCrest(found.crest);
  };

  const randomizeCrest = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const pCol = pick(COLOR_SWATCHES.slice(0, 8));
    let sCol = pick(COLOR_SWATCHES);
    if (sCol === pCol) sCol = '#F8FAFC';
    setPrimaryColor(pCol);
    setSecondaryColor(sCol);
    setCrest({
      shape: pick(SHAPES).id,
      pattern: pick(PATTERNS).id,
      icon: pick(ICONS).id,
      frame: pick(FRAMES).id,
      accentColor: pick(ACCENT_SWATCHES),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || city.trim().length < 2) return;
    createClub({
      name: name.trim(),
      city: city.trim(),
      primaryColor,
      secondaryColor,
      crest,
    });
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#070B14] px-4 py-5 text-slate-100">
      {/* Subtle Floodlit Night Stadium Photography Background */}
      <img
        src="/assets/venues/stadium.jpg"
        alt=""
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-20"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#070B14]/92 via-[#0B1222]/86 to-[#070B14]/96" />

      <div className="relative z-10 mx-auto max-w-5xl">
        {/* Top Masthead */}
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p
              data-i18n-bound="true"
              className="text-[11px] font-bold uppercase tracking-[0.22em] text-sky-400"
            >
              {t('onboarding.eyebrow')}
            </p>
            <h1
              data-i18n-ignore="true"
              className="font-display text-3xl font-extrabold uppercase tracking-tight text-white sm:text-4xl"
            >
              Franchise Manager
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher variant="pill" />
            <span
              data-i18n-bound="true"
              className="rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-slate-300 backdrop-blur-md"
            >
              {storageMode === 'firebase'
                ? t('onboarding.cloudBadge')
                : t('onboarding.demoBadge')}
            </span>
          </div>
        </header>

        {/* Landscape 2-Column Pro Club Studio */}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.35fr]">
          {/* LEFT STAGE: Live Metallic Crest Showcase + Home/Away Kits + Presets */}
          <div className="surface-card flex flex-col justify-between space-y-4 rounded-2xl p-5 backdrop-blur-md">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <span
                  data-i18n-bound="true"
                  className="text-[11px] font-bold uppercase tracking-wider text-sky-400"
                >
                  {t('onboarding.liveStage')}
                </span>
                <button
                  type="button"
                  onClick={randomizeCrest}
                  data-i18n-bound="true"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/25"
                >
                  <Dices className="h-3.5 w-3.5" />
                  <span>{t('onboarding.randomizeCrest')}</span>
                </button>
              </div>

              {/* Hero Badge Showcase Card */}
              <div
                className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 p-6 text-center"
                style={{
                  background: `radial-gradient(circle at 50% 35%, ${primaryColor}35, rgba(7,11,20,0.94) 72%)`,
                }}
              >
                <ClubShield
                  shortCode={shortCode}
                  primaryColor={primaryColor}
                  secondaryColor={secondaryColor}
                  crest={crest}
                  size="xl"
                />
                <h2
                  data-i18n-ignore="true"
                  className="mt-3 font-display text-3xl font-extrabold uppercase tracking-wide text-white drop-shadow"
                >
                  {name.trim() || t('onboarding.yourFranchise')}
                </h2>
                <p data-i18n-bound="true" className="text-xs font-medium text-slate-300">
                  {city.trim() || t('onboarding.homeCityPlaceholder')} · {t('onboarding.estSeason')} · [{shortCode}]
                </p>

                {/* Live Home & Away Kit Swatch Preview */}
                <div
                  data-i18n-bound="true"
                  className="mt-3.5 flex items-center gap-2 text-[10px] font-bold uppercase"
                >
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-slate-200">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: primaryColor }} />
                    {t('onboarding.homeKit')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-slate-200">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: secondaryColor }} />
                    {t('onboarding.awayKit')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-slate-200">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: crest.accentColor }} />
                    {t('onboarding.emblem')}
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Quick-Start Pro Presets */}
            <div>
              <p
                data-i18n-bound="true"
                className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400"
              >
                {t('onboarding.presetsTitle')}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {CLUB_PRESETS.map((preset) => {
                  const selected = name === preset.name && city === preset.city;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <ClubShield
                        shortCode={preset.name.slice(0, 3)}
                        primaryColor={preset.primaryColor}
                        secondaryColor={preset.secondaryColor}
                        crest={preset.crest}
                        size="sm"
                      />
                      <div className="min-w-0" data-i18n-ignore="true">
                        <p className="truncate text-xs font-bold text-white">{preset.name}</p>
                        <p className="truncate text-[10px] text-slate-400">{preset.city}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT CUSTOMIZER: Tabbed Modern Crest & Identity Designer */}
          <div className="surface-card flex flex-col justify-between space-y-4 rounded-2xl p-5 backdrop-blur-md">
            <div className="space-y-4">
              {/* Customizer Tabs */}
              <div
                data-i18n-bound="true"
                className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 p-1"
              >
                {([
                  { id: 'identity', label: t('onboarding.tabIdentity'), icon: Palette },
                  { id: 'shape', label: t('onboarding.tabShape'), icon: Shield },
                  { id: 'emblem', label: t('onboarding.tabEmblem'), icon: Sparkles },
                ] as const).map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStudioTab(tab.id)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                        studioTab === tab.id
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: IDENTITY & COLORS */}
              {studioTab === 'identity' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="club-name-input"
                        data-i18n-bound="true"
                        className="mb-1 block text-xs font-semibold text-slate-300"
                      >
                        {t('onboarding.franchiseName')}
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
                        data-i18n-ignore="true"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="club-city-input"
                        data-i18n-bound="true"
                        className="mb-1 block text-xs font-semibold text-slate-300"
                      >
                        {t('onboarding.homeCity')}
                      </label>
                      <input
                        id="club-city-input"
                        type="text"
                        required
                        minLength={2}
                        maxLength={36}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Belgrade"
                        data-i18n-ignore="true"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {/* Primary Color + Custom Picker */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span data-i18n-bound="true" className="text-xs font-semibold text-slate-300">
                        {t('onboarding.primaryColor')}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                        <span>Custom</span>
                        <input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="h-5 w-6 cursor-pointer rounded border border-slate-700 bg-transparent"
                        />
                      </label>
                    </div>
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
                          aria-label={`Primary color ${hex}`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Secondary Color + Custom Picker */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span data-i18n-bound="true" className="text-xs font-semibold text-slate-300">
                        {t('onboarding.secondaryColor')}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                        <span>Custom</span>
                        <input
                          type="color"
                          value={secondaryColor}
                          onChange={(e) => setSecondaryColor(e.target.value)}
                          className="h-5 w-6 cursor-pointer rounded border border-slate-700 bg-transparent"
                        />
                      </label>
                    </div>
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
                          aria-label={`Secondary color ${hex}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: SHIELD SILHOUETTE & PATTERN */}
              {studioTab === 'shape' && (
                <div className="space-y-4">
                  <div>
                    <span
                      data-i18n-bound="true"
                      className="mb-2 block text-xs font-semibold text-slate-300"
                    >
                      {t('onboarding.shieldSilhouette')}
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {SHAPES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setCrest((c) => ({ ...c, shape: s.id }))}
                          className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 transition ${
                            crest.shape === s.id
                              ? 'border-sky-400 bg-sky-500/15 text-white'
                              : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <ClubShield
                            shortCode={shortCode}
                            primaryColor={primaryColor}
                            secondaryColor={secondaryColor}
                            crest={{ ...crest, shape: s.id }}
                            size="sm"
                          />
                          <span className="text-[11px] font-bold">{s.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span
                      data-i18n-bound="true"
                      className="mb-2 block text-xs font-semibold text-slate-300"
                    >
                      {t('onboarding.kitPattern')}
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {PATTERNS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setCrest((c) => ({ ...c, pattern: p.id }))}
                          className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                            crest.pattern === p.id
                              ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                              : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: EMBLEM ICON, METALLIC TRIM & ACCENT */}
              {studioTab === 'emblem' && (
                <div className="space-y-4">
                  <div>
                    <span
                      data-i18n-bound="true"
                      className="mb-2 block text-xs font-semibold text-slate-300"
                    >
                      {t('onboarding.centerEmblem')}
                    </span>
                    <div className="grid grid-cols-4 gap-2">
                      {ICONS.map((ic) => (
                        <button
                          key={ic.id}
                          type="button"
                          onClick={() => setCrest((c) => ({ ...c, icon: ic.id }))}
                          className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition ${
                            crest.icon === ic.id
                              ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                              : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <ClubShield
                            shortCode={shortCode}
                            primaryColor={primaryColor}
                            secondaryColor={secondaryColor}
                            crest={{ ...crest, icon: ic.id }}
                            size="sm"
                          />
                          <span className="text-[10px] font-bold">{ic.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span
                        data-i18n-bound="true"
                        className="mb-1.5 block text-xs font-semibold text-slate-300"
                      >
                        {t('onboarding.frameFinish')}
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {FRAMES.map((fr) => (
                          <button
                            key={fr.id}
                            type="button"
                            onClick={() => setCrest((c) => ({ ...c, frame: fr.id }))}
                            className={`rounded-xl border p-2 text-center text-[11px] font-bold transition ${
                              crest.frame === fr.id
                                ? 'border-white bg-slate-800 text-white'
                                : 'border-slate-800 bg-slate-950/60 text-slate-400'
                            }`}
                          >
                            <div className={`mx-auto mb-1 h-2 w-10 rounded-full bg-gradient-to-r ${fr.swatch}`} />
                            {fr.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span
                        data-i18n-bound="true"
                        className="mb-1.5 block text-xs font-semibold text-slate-300"
                      >
                        {t('onboarding.emblemAccent')}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {ACCENT_SWATCHES.map((hex) => (
                          <button
                            key={`a-${hex}`}
                            type="button"
                            onClick={() => setCrest((c) => ({ ...c, accentColor: hex }))}
                            className={`h-7 w-7 rounded-lg transition-transform ${
                              crest.accentColor === hex
                                ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-label={`Accent color ${hex}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Fair-Start Summary + Launch CTA */}
            <div className="space-y-3 border-t border-slate-800 pt-3.5">
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
                <div className="flex items-center gap-1.5" data-i18n-ignore="true">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    <strong className="font-mono-num text-slate-200">{formatCurrency(STARTING_TREASURY, true)}</strong> ·{' '}
                    <strong className="font-mono-num text-slate-200">{STARTING_PRESTIGE}</strong>P
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span>Football &amp; Basketball Starters</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span>8-Building Lv.15 Shared Campus</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>6 Unlockable Sports + Endgame</span>
                </div>
              </div>

              <button
                id="found-franchise-btn"
                type="submit"
                data-i18n-bound="true"
                className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold uppercase tracking-wide text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.99]"
                style={{ backgroundColor: primaryColor === '#0F172A' ? '#38BDF8' : primaryColor }}
              >
                <span>{t('onboarding.foundCta')}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
