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
import { deriveClubShortCode } from '../../engine/shortCode';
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
import { AccountAuthModal } from '../shared/AccountAuthModal';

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
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const shortCode = deriveClubShortCode(name.trim() || 'AC Valen');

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
    <div className="relative flex h-full w-full min-h-0 min-w-0 flex-col overflow-hidden bg-[#070B14] px-2 py-1.5 text-slate-100 sm:px-3 sm:py-2">
      {/* Subtle Floodlit Night Stadium Photography Background */}
      <img
        src="/assets/venues/stadium.jpg"
        alt=""
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-20"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#070B14]/92 via-[#0B1222]/86 to-[#070B14]/96" />

      <div className="relative z-10 mx-auto flex h-full min-h-0 w-full min-w-0 max-w-6xl flex-col gap-1.5 sm:gap-2">
        {/* Top Masthead */}
        <header className="flex shrink-0 items-center justify-between gap-2 min-w-0">
          <div className="flex min-w-0 items-baseline gap-2">
            <h1
              data-i18n-ignore="true"
              className="truncate font-display text-lg font-extrabold uppercase tracking-tight text-white sm:text-xl lg:text-2xl"
            >
              Franchise Manager
            </h1>
            <p
              data-i18n-bound="true"
              className="hidden truncate text-[10px] font-bold uppercase tracking-[0.18em] text-sky-400 lg:inline"
            >
              {t('onboarding.eyebrow')}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher variant="pill" />
            {storageMode === 'firebase' && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="whitespace-nowrap rounded-lg border border-sky-400/50 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/30 sm:px-2.5"
              >
                Sign In / Restore Club
              </button>
            )}
            <span
              data-i18n-bound="true"
              className="hidden whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-slate-300 backdrop-blur-md md:inline-block"
            >
              {storageMode === 'firebase'
                ? t('onboarding.cloudBadge')
                : t('onboarding.demoBadge')}
            </span>
          </div>
        </header>

        {/* Landscape 2-Column Pro Club Studio (Always Horizontal, Strictly Clamped to Viewport) */}
        <form
          onSubmit={handleSubmit}
          className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,0.92fr)_minmax(0,1.38fr)] gap-2 overflow-hidden sm:gap-2.5"
        >
          {/* LEFT STAGE: Live Metallic Crest Showcase + Presets */}
          <div className="surface-card fm-scroll-pane flex min-h-0 min-w-0 flex-col justify-between gap-1.5 rounded-2xl p-2.5 backdrop-blur-md sm:gap-2 sm:p-3">
            <div className="flex shrink-0 items-center justify-between gap-1.5">
              <span
                data-i18n-bound="true"
                className="truncate text-[10px] font-bold uppercase tracking-wider text-sky-400"
              >
                {t('onboarding.liveStage')}
              </span>
              <button
                type="button"
                onClick={randomizeCrest}
                data-i18n-bound="true"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/25"
              >
                <Dices className="h-3 w-3" />
                <span>{t('onboarding.randomizeCrest')}</span>
              </button>
            </div>

            {/* Hero Badge Showcase Card (Horizontal on compact landscape phones, centered on tall screens) */}
            <div
              className="relative flex min-h-0 flex-1 flex-row items-center gap-2.5 rounded-xl border border-white/10 px-3 py-2 text-left lg:flex-col lg:justify-center lg:gap-1.5 lg:p-3 lg:text-center"
              style={{
                background: `radial-gradient(circle at 30% 40%, ${primaryColor}38, rgba(7,11,20,0.94) 74%)`,
              }}
            >
              <div className="shrink-0">
                <div className="lg:hidden">
                  <ClubShield
                    shortCode={shortCode}
                    primaryColor={primaryColor}
                    secondaryColor={secondaryColor}
                    crest={crest}
                    size="md"
                  />
                </div>
                <div className="hidden lg:block">
                  <ClubShield
                    shortCode={shortCode}
                    primaryColor={primaryColor}
                    secondaryColor={secondaryColor}
                    crest={crest}
                    size="lg"
                  />
                </div>
              </div>
              <div className="min-w-0 flex-1 lg:w-full lg:flex-none">
                <h2
                  data-i18n-ignore="true"
                  className="line-clamp-2 break-words font-display text-base font-extrabold uppercase leading-tight tracking-wide text-white drop-shadow sm:text-lg lg:mt-1 lg:text-2xl"
                >
                  {name.trim() || t('onboarding.yourFranchise')}
                </h2>
                <p
                  data-i18n-bound="true"
                  className="mt-0.5 truncate text-[10px] font-medium text-slate-300"
                >
                  {city.trim() || t('onboarding.homeCityPlaceholder')} · {t('onboarding.estSeason')} · [{shortCode}]
                </p>

                {/* Live Home & Away Kit Swatch Preview */}
                <div
                  data-i18n-bound="true"
                  className="mt-1.5 flex flex-wrap items-center gap-1 text-[9px] font-bold uppercase lg:justify-center lg:gap-1.5"
                >
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/75 px-1.5 py-0.5 text-slate-200 sm:px-2">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: primaryColor }} />
                    {t('onboarding.homeKit')}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/75 px-1.5 py-0.5 text-slate-200 sm:px-2">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: secondaryColor }} />
                    {t('onboarding.awayKit')}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/75 px-1.5 py-0.5 text-slate-200 sm:px-2">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: crest.accentColor }} />
                    {t('onboarding.emblem')}
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Quick-Start Pro Presets */}
            <div className="shrink-0">
              <p
                data-i18n-bound="true"
                className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400"
              >
                {t('onboarding.presetsTitle')}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {CLUB_PRESETS.map((preset) => {
                  const selected = name === preset.name && city === preset.city;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className={`flex min-w-0 items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition sm:gap-2 sm:px-2 ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <div className="shrink-0">
                        <ClubShield
                          shortCode={deriveClubShortCode(preset.name)}
                          primaryColor={preset.primaryColor}
                          secondaryColor={preset.secondaryColor}
                          crest={preset.crest}
                          size="sm"
                        />
                      </div>
                      <div className="min-w-0 flex-1" data-i18n-ignore="true">
                        <p className="truncate text-[10px] font-bold text-white">{preset.name}</p>
                        <p className="truncate text-[9px] text-slate-400">{preset.city}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT CUSTOMIZER: Tabbed Modern Crest & Identity Designer */}
          <div className="surface-card flex min-h-0 min-w-0 flex-col justify-between gap-1.5 overflow-hidden rounded-2xl p-2.5 backdrop-blur-md sm:gap-2 sm:p-3">
            {/* Customizer Tabs */}
            <div
              data-i18n-bound="true"
              className="grid shrink-0 grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-950/80 p-1"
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
                    className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                      studioTab === tab.id
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="fm-scroll-pane min-h-0 flex-1 pr-1">
              {/* TAB 1: IDENTITY & COLORS */}
              {studioTab === 'identity' && (
                <div className="flex flex-col justify-between gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="club-name-input"
                        data-i18n-bound="true"
                        className="mb-0.5 block text-[10px] font-semibold text-slate-300"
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
                        placeholder="e.g. AC Valen"
                        data-i18n-ignore="true"
                        className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="club-city-input"
                        data-i18n-bound="true"
                        className="mb-0.5 block text-[10px] font-semibold text-slate-300"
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
                        className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {/* Primary Color + Custom Picker */}
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span data-i18n-bound="true" className="text-[10px] font-semibold text-slate-300">
                        {t('onboarding.primaryColor')}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-sky-300">
                        <span>Custom</span>
                        <input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="h-4 w-5 cursor-pointer rounded border border-slate-700 bg-transparent"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5 px-1.5 py-1">
                      {COLOR_SWATCHES.map((hex) => (
                        <button
                          key={`p-${hex}`}
                          type="button"
                          onClick={() => setPrimaryColor(hex)}
                          className={`h-6 w-6 rounded-md transition-transform ${
                            primaryColor === hex
                              ? 'scale-110 ring-2 ring-white ring-offset-1 ring-offset-slate-900'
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
                    <div className="mb-1 flex items-center justify-between">
                      <span data-i18n-bound="true" className="text-[10px] font-semibold text-slate-300">
                        {t('onboarding.secondaryColor')}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-sky-300">
                        <span>Custom</span>
                        <input
                          type="color"
                          value={secondaryColor}
                          onChange={(e) => setSecondaryColor(e.target.value)}
                          className="h-4 w-5 cursor-pointer rounded border border-slate-700 bg-transparent"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5 px-1.5 py-1">
                      {COLOR_SWATCHES.map((hex) => (
                        <button
                          key={`s-${hex}`}
                          type="button"
                          onClick={() => setSecondaryColor(hex)}
                          className={`h-6 w-6 rounded-md transition-transform ${
                            secondaryColor === hex
                              ? 'scale-110 ring-2 ring-white ring-offset-1 ring-offset-slate-900'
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
                <div className="flex flex-col gap-2">
                  <div>
                    <span
                      data-i18n-bound="true"
                      className="mb-1 block text-[10px] font-semibold text-slate-300"
                    >
                      {t('onboarding.shieldSilhouette')}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-6">
                      {SHAPES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setCrest((c) => ({ ...c, shape: s.id }))}
                          className={`flex min-w-0 flex-col items-center gap-0.5 rounded-lg border p-1 transition ${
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
                          <span className="w-full truncate text-center text-[9px] font-bold">{s.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span
                      data-i18n-bound="true"
                      className="mb-1 block text-[10px] font-semibold text-slate-300"
                    >
                      {t('onboarding.kitPattern')}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {PATTERNS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setCrest((c) => ({ ...c, pattern: p.id }))}
                          className={`min-w-0 truncate rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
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
                <div className="flex flex-col gap-2">
                  <div>
                    <span
                      data-i18n-bound="true"
                      className="mb-1 block text-[10px] font-semibold text-slate-300"
                    >
                      {t('onboarding.centerEmblem')}
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {ICONS.map((ic) => (
                        <button
                          key={ic.id}
                          type="button"
                          onClick={() => setCrest((c) => ({ ...c, icon: ic.id }))}
                          className={`flex min-w-0 items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 transition ${
                            crest.icon === ic.id
                              ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                              : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <span className="truncate text-[10px] font-bold">{ic.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <span
                        data-i18n-bound="true"
                        className="mb-1 block text-[10px] font-semibold text-slate-300"
                      >
                        {t('onboarding.frameFinish')}
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {FRAMES.map((fr) => (
                          <button
                            key={fr.id}
                            type="button"
                            onClick={() => setCrest((c) => ({ ...c, frame: fr.id }))}
                            className={`min-w-0 rounded-lg border p-1 text-center text-[9px] font-bold transition ${
                              crest.frame === fr.id
                                ? 'border-white bg-slate-800 text-white'
                                : 'border-slate-800 bg-slate-950/60 text-slate-400'
                            }`}
                          >
                            <div className={`mx-auto mb-0.5 h-1.5 w-full max-w-8 rounded-full bg-gradient-to-r ${fr.swatch}`} />
                            <span className="block truncate">{fr.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <span
                        data-i18n-bound="true"
                        className="mb-1 block text-[10px] font-semibold text-slate-300"
                      >
                        {t('onboarding.emblemAccent')}
                      </span>
                      <div className="flex flex-wrap gap-1.5 px-1.5 py-1">
                        {ACCENT_SWATCHES.map((hex) => (
                          <button
                            key={`a-${hex}`}
                            type="button"
                            onClick={() => setCrest((c) => ({ ...c, accentColor: hex }))}
                            className={`h-6 w-6 rounded-md transition-transform ${
                              crest.accentColor === hex
                                ? 'scale-110 ring-2 ring-white ring-offset-1 ring-offset-slate-900'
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
            <div className="shrink-0 space-y-1.5 border-t border-slate-800 pt-1.5">
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[10px] text-slate-400">
                <div className="flex min-w-0 items-center gap-1" data-i18n-ignore="true">
                  <Trophy className="h-3 w-3 shrink-0 text-emerald-400" />
                  <span className="truncate">
                    <strong className="font-mono-num text-slate-200">{formatCurrency(STARTING_TREASURY, true)}</strong> ·{' '}
                    <strong className="font-mono-num text-slate-200">{STARTING_PRESTIGE}</strong>P
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-1">
                  <Users className="h-3 w-3 shrink-0 text-sky-400" />
                  <span className="truncate">Football &amp; Basketball Starters</span>
                </div>
                <div className="flex min-w-0 items-center gap-1">
                  <Building2 className="h-3 w-3 shrink-0 text-cyan-400" />
                  <span className="truncate">8-Building Lv.15 Shared Campus</span>
                </div>
                <div className="flex min-w-0 items-center gap-1">
                  <Sparkles className="h-3 w-3 shrink-0 text-amber-400" />
                  <span className="truncate">6 Unlockable Sports + Endgame</span>
                </div>
              </div>

              <button
                id="found-franchise-btn"
                type="submit"
                data-i18n-bound="true"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.99]"
                style={{ backgroundColor: primaryColor === '#0F172A' ? '#38BDF8' : primaryColor }}
              >
                <span className="truncate">{t('onboarding.foundCta')}</span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </form>
      </div>
      {authModalOpen && (
        <AccountAuthModal initialMode="signin" onClose={() => setAuthModalOpen(false)} />
      )}
    </div>
  );
};
