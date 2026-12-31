import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  CheckCircle2,
  Coins,
  Flame,
  Globe2,
  Lock,
  Maximize2,
  Play,
  Ruler,
  Scale,
  Sparkles,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  computeAchievementsWithRarity,
  type AchievementCategory,
} from '../../engine/achievements';
import { resolveDivisionLeadership } from '../../engine/league';
import {
  buildTrophyCabinetSlots,
  type TrophyCabinetSlot,
  type TrophyCategory,
} from '../../engine/trophies';
import { buildTrophyCeremonyPayload } from '../cinematics/cinematicTypes';
import { Trophy3DPreview } from './Trophy3DPreview';
import type { FranchiseState, PublicClubSnapshot } from '../../types/game';
import { formatCurrency } from '../../utils/format';

interface TrophyAndAchievementsPanelProps {
  franchise: FranchiseState;
  onlineClubs: PublicClubSnapshot[];
  currentUid?: string;
  onClaimAchievement: (achievementId: string) => void;
  /** Controlled externally by the HQ Left Navigation Rail to avoid stacked tab bars. */
  mode?: 'trophies' | 'achievements';
}

const TROPHY_FILTERS: { id: 'all' | TrophyCategory; label: string }[] = [
  { id: 'all', label: 'All (17)' },
  { id: 'league', label: 'League (8)' },
  { id: 'cup', label: 'Cup (8)' },
  { id: 'legend', label: 'Legend (1)' },
];

const ACHIEVEMENT_FILTERS: { id: 'all' | AchievementCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'matches', label: 'Matches' },
  { id: 'trophies', label: 'Trophies' },
  { id: 'campus', label: 'Campus' },
  { id: 'squad', label: 'Squad' },
  { id: 'dynasty', label: 'PvP' },
];

export const TrophyAndAchievementsPanel: React.FC<TrophyAndAchievementsPanelProps> = ({
  franchise,
  onlineClubs,
  currentUid,
  onClaimAchievement,
  mode,
}) => {
  const { triggerCinematic } = useGame();
  const [internalTab, setInternalTab] = useState<'trophies' | 'achievements'>('trophies');
  const [trophyFilter, setTrophyFilter] = useState<'all' | TrophyCategory>('all');
  const [wonOnly, setWonOnly] = useState(false);
  const [selectedTrophyId, setSelectedTrophyId] = useState<string>('league_football');
  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspect3D, setInspect3D] = useState(true);
  const [achFilter, setAchFilter] = useState<'all' | AchievementCategory>('all');

  const panelTab = mode ?? internalTab;

  const cabinetSlots = useMemo(() => buildTrophyCabinetSlots(franchise), [franchise]);

  const visibleTrophies = useMemo(() => {
    return cabinetSlots.filter((slot) => {
      if (trophyFilter !== 'all' && slot.spec.category !== trophyFilter) return false;
      if (wonOnly && !slot.unlocked) return false;
      return true;
    });
  }, [cabinetSlots, trophyFilter, wonOnly]);

  const selectedSlot = useMemo(() => {
    return (
      visibleTrophies.find((s) => s.spec.id === selectedTrophyId) ??
      cabinetSlots.find((s) => s.spec.id === selectedTrophyId) ??
      visibleTrophies[0] ??
      cabinetSlots[0]
    );
  }, [cabinetSlots, selectedTrophyId, visibleTrophies]);

  const unlockedSilverwareTypes = useMemo(
    () => cabinetSlots.filter((s) => s.unlocked).length,
    [cabinetSlots]
  );

  const { items: achievements, meta: achMeta } = useMemo(
    () => computeAchievementsWithRarity(franchise, onlineClubs, currentUid),
    [franchise, onlineClubs, currentUid]
  );

  const visibleAchievements = useMemo(() => {
    const filtered =
      achFilter === 'all'
        ? achievements
        : achievements.filter((a) => a.category === achFilter);
    return [...filtered].sort((a, b) => {
      const aClaimable = a.completed && !a.claimed ? 1 : 0;
      const bClaimable = b.completed && !b.claimed ? 1 : 0;
      if (bClaimable !== aClaimable) return bClaimable - aClaimable;
      if (Number(b.completed) !== Number(a.completed)) {
        return Number(b.completed) - Number(a.completed);
      }
      return b.current / Math.max(1, b.target) - a.current / Math.max(1, a.target);
    });
  }, [achievements, achFilter]);

  const launchCeremony = (slot: TrophyCabinetSlot) => {
    const div =
      slot.spec.sportId !== 'pvp'
        ? franchise.sports[slot.spec.sportId]
        : undefined;
    const captainName = div ? resolveDivisionLeadership(div).captain?.name : undefined;
    triggerCinematic(
      buildTrophyCeremonyPayload({
        category: slot.spec.category,
        sportId: slot.spec.sportId,
        season: slot.latestSeason ?? div?.season ?? 1,
        tier: slot.highestTier ?? div?.divisionTier ?? 1,
        captainName,
      })
    );
  };

  return (
    <section className="surface-card flex h-full min-h-0 flex-col overflow-hidden rounded-2xl p-3">
      {/* SINGLE SLIM TOOLBAR (Only shows filters — navigation lives in Left Rail!) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 pb-2">
        <div className="flex items-center gap-2">
          {!mode ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setInternalTab('trophies')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                  panelTab === 'trophies'
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-slate-700 bg-slate-950/70 text-slate-200 hover:text-white'
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>Trophy Museum ({unlockedSilverwareTypes}/{cabinetSlots.length})</span>
              </button>
              <button
                type="button"
                data-sfx="tab"
                onClick={() => setInternalTab('achievements')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                  panelTab === 'achievements'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'border border-slate-700 bg-slate-950/70 text-slate-200 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Achievements ({achMeta.unlockedCount}/{achMeta.totalCount})</span>
              </button>
            </div>
          ) : panelTab === 'trophies' ? (
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-base font-extrabold uppercase tracking-wide text-white sm:text-lg">
                Club Trophy Museum
              </h2>
              <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono-num text-[11px] font-bold text-amber-200">
                {unlockedSilverwareTypes} / {cabinetSlots.length} Collected
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <h2 className="font-display text-base font-extrabold uppercase tracking-wide text-white sm:text-lg">
                Career Achievements
              </h2>
              <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono-num text-[11px] font-bold text-emerald-200">
                {achMeta.unlockedCount} / {achMeta.totalCount}
              </span>
              <span className="hidden items-center gap-1 text-[11px] text-slate-300 md:inline-flex">
                <Globe2 className="h-3 w-3 text-sky-400" />
                {achMeta.liveClubsCount} Live Clubs
              </span>
            </div>
          )}
        </div>

        {/* Filter pills */}
        {panelTab === 'trophies' ? (
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            {TROPHY_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTrophyFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 font-bold transition ${
                  trophyFilter === f.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-sky-400/20 bg-[#0c1830] text-slate-200 hover:border-sky-400/50 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
            <label className="ml-0.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-400/25 bg-[#0c1830] px-2.5 py-1 font-bold text-slate-200 hover:border-amber-400/50">
              <input
                type="checkbox"
                checked={wonOnly}
                onChange={(e) => setWonOnly(e.target.checked)}
                className="accent-amber-400"
              />
              <span>Won</span>
            </label>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            {ACHIEVEMENT_FILTERS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setAchFilter(cat.id)}
                className={`rounded-lg px-2.5 py-1 font-bold transition ${
                  achFilter === cat.id
                    ? 'bg-sky-400 text-slate-950'
                    : 'border border-sky-400/20 bg-[#0c1830] text-slate-200 hover:border-sky-400/50 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* PANEL 1: TROPHY MUSEUM (Spacious Full-Info Showcase Left + Natural Scrollable Cabinet Right) */}
      {panelTab === 'trophies' && (
        <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-[1.05fr_1.35fr] gap-3 overflow-hidden">
          {/* LEFT: FULL-INFORMATION TROPHY PEDESTAL INSPECTOR */}
          {selectedSlot && (
            <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-amber-400/35 bg-gradient-to-b from-[#0f1d38] to-[#081124]">
              <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 p-2.5">
                {/* Hero Artwork + Title Block */}
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => setInspectOpen(true)}
                    title="Open Full Museum Showcase"
                    className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-amber-300/35 bg-[#060b16] shadow-lg sm:h-24 sm:w-24"
                  >
                    <div
                      className="pointer-events-none absolute inset-0 opacity-30"
                      style={{
                        background: `radial-gradient(circle at 50% 45%, ${selectedSlot.spec.accentColor}, transparent 72%)`,
                      }}
                    />
                    <img
                      src={selectedSlot.spec.imageUrl}
                      alt={selectedSlot.spec.officialName}
                      className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                        selectedSlot.unlocked ? '' : 'opacity-65 saturate-50'
                      }`}
                    />
                    <span className="absolute right-1.5 top-1.5 rounded bg-slate-950/90 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-amber-300">
                      {selectedSlot.unlocked ? `×${selectedSlot.wonCount}` : <Lock className="h-3 w-3" />}
                    </span>
                    <span className="absolute bottom-1 right-1 rounded bg-slate-950/85 p-1 text-slate-200 opacity-80 transition group-hover:opacity-100">
                      <Maximize2 className="h-3 w-3" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-950"
                        style={{ backgroundColor: selectedSlot.spec.accentColor }}
                      >
                        {selectedSlot.spec.sportLabel}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-300">
                        {selectedSlot.spec.competitionLabel}
                      </span>
                    </div>

                    <h3 className="mt-1 font-display text-base font-extrabold uppercase leading-snug tracking-wide text-white sm:text-xl">
                      {selectedSlot.spec.officialName}
                    </h3>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 font-mono-num text-amber-200">
                        {selectedSlot.spec.dynastyPointsLabel}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 ${
                          selectedSlot.unlocked
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800/90 text-slate-300'
                        }`}
                      >
                        {selectedSlot.unlocked
                          ? `Won ×${selectedSlot.wonCount}${selectedSlot.latestSeason ? ` · Latest S${selectedSlot.latestSeason}` : ''}`
                          : 'Not Yet Won'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Crisp 3-Line Preview Lore (Full unclipped lore available in Full View) */}
                <p className="line-clamp-3 text-[11.5px] leading-snug text-slate-200">
                  {selectedSlot.spec.craftsmanshipLore}
                </p>

                {/* Craftsmanship & Unlock Plaque Grid */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border border-sky-400/20 bg-[#0b162c] p-2">
                    <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-sky-300">
                      <Sparkles className="h-3 w-3" />
                      Materials
                    </p>
                    <p className="mt-0.5 leading-snug text-slate-100">
                      {selectedSlot.spec.materials}
                    </p>
                  </div>
                  <div className="rounded-lg border border-sky-400/20 bg-[#0b162c] p-2">
                    <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                      <Ruler className="h-3 w-3" />
                      Specs &amp; Weight
                    </p>
                    <p className="mt-0.5 leading-snug text-slate-100">
                      {selectedSlot.spec.dimensions}
                    </p>
                    <p className="mt-0.5 font-mono-num text-[10px] font-semibold text-amber-200">
                      {selectedSlot.spec.weightKg}
                    </p>
                  </div>
                </div>

                {/* Unlock Requirement / Honours History */}
                <div className="rounded-lg border border-emerald-400/25 bg-emerald-950/20 p-2 text-[11px]">
                  <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                    <Target className="h-3 w-3" />
                    How to Claim
                  </p>
                  <p className="mt-0.5 leading-snug text-slate-100">
                    {selectedSlot.spec.unlockRequirement}
                  </p>
                  {selectedSlot.records.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1 border-t border-emerald-400/20 pt-1.5">
                      {selectedSlot.records.map((rec) => (
                        <span
                          key={rec.id}
                          className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-200"
                        >
                          S{rec.season} · {rec.title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Anchored Footer CTA */}
              <div className="flex shrink-0 items-center gap-2 border-t border-sky-400/20 bg-[#091224] px-3 py-2">
                <button
                  type="button"
                  onClick={() => launchCeremony(selectedSlot)}
                  className="mlbb-tile inline-flex flex-1 items-center justify-center gap-1.5 border-amber-200 bg-gradient-to-b from-amber-400 to-orange-500 px-3 py-1.5 text-xs font-black uppercase text-slate-950"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{selectedSlot.unlocked ? 'Play 3D Ceremony' : 'Preview Ceremony'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectOpen(true)}
                  className="mlbb-tile inline-flex shrink-0 items-center gap-1 border-sky-400/40 bg-[#132548] px-3 py-1.5 text-xs font-bold text-sky-100 hover:border-sky-300 hover:text-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Full View</span>
                </button>
              </div>
            </div>
          )}

          {/* RIGHT: NATURAL SCROLLABLE TROPHY CABINET (No Forced Pagination!) */}
          <div className="fm-scroll-pane min-h-0 pr-1">
            {visibleTrophies.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0c172d] p-6 text-center text-xs text-slate-300">
                No silverware matches this filter yet. Win a League or Division Cup to fill your cabinet!
              </div>
            ) : (
              <div className="grid auto-rows-max grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                {visibleTrophies.map((slot) => {
                  const isSelected = selectedSlot?.spec.id === slot.spec.id;
                  return (
                    <button
                      key={slot.spec.id}
                      type="button"
                      onClick={() => setSelectedTrophyId(slot.spec.id)}
                      onDoubleClick={() => {
                        setSelectedTrophyId(slot.spec.id);
                        setInspectOpen(true);
                      }}
                      className={`mlbb-tile group relative flex flex-col items-center gap-1.5 px-2.5 py-2.5 text-center transition ${
                        isSelected
                          ? 'border-amber-300 bg-amber-500/20 ring-1 ring-amber-400/60'
                          : slot.unlocked
                            ? 'border-amber-400/35 bg-[#11203d] hover:border-amber-300/80'
                            : 'border-sky-400/20 bg-[#0d1930] hover:border-sky-400/60'
                      }`}
                    >
                      <div className="relative h-16 w-16 overflow-hidden rounded-lg border border-white/10 bg-[#060b16] sm:h-20 sm:w-20">
                        <img
                          src={slot.spec.imageUrl}
                          alt={slot.spec.officialName}
                          className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 ${
                            slot.unlocked ? '' : 'opacity-50 grayscale'
                          }`}
                        />
                        {slot.unlocked && (
                          <span className="absolute right-1 top-1 rounded bg-amber-400 px-1 py-0.5 font-mono-num text-[9px] font-black text-slate-950">
                            ×{slot.wonCount}
                          </span>
                        )}
                      </div>
                      <p className="line-clamp-2 min-h-[28px] w-full text-[11px] font-bold leading-snug text-white">
                        {slot.spec.officialName}
                      </p>
                      <span
                        className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                        style={{
                          backgroundColor: `${slot.spec.accentColor}22`,
                          color: slot.spec.accentColor,
                        }}
                      >
                        {slot.spec.sportLabel} · {slot.spec.category}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANEL 2: CAREER ACHIEVEMENTS (Spacious Scrollable Grid — No Forced Pagination!) */}
      {panelTab === 'achievements' && (
        <div className="fm-scroll-pane mt-2.5 min-h-0 flex-1 pr-1">
          <div className="grid auto-rows-max grid-cols-2 gap-2.5 lg:grid-cols-3">
            {visibleAchievements.map((ach) => {
              const progressPct = Math.min(100, Math.round((ach.current / Math.max(1, ach.target)) * 100));
              const claimable = ach.completed && !ach.claimed;
              return (
                <div
                  key={ach.id}
                  className={`mlbb-tile flex flex-col justify-between gap-2 p-3 text-xs ${
                    claimable
                      ? 'border-amber-300 bg-amber-950/35'
                      : ach.completed
                        ? 'border-emerald-400/50 bg-emerald-950/25'
                        : 'border-sky-400/20 bg-[#0d1930]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-sm font-extrabold leading-tight text-white">
                        {ach.title}
                      </span>
                      <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${ach.rarityBadgeClass}`}>
                        {ach.rarity}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-200">
                      {ach.description}
                    </p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${ach.completed ? 'bg-emerald-400' : 'bg-sky-400'}`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3 text-sky-300" />
                        {ach.globalPct.toFixed(1)}% of clubs
                      </span>
                      <span className="font-mono-num font-bold text-white">
                        {ach.current}/{ach.target}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 border-t border-white/10 pt-2">
                    <span className="inline-flex items-center gap-1 font-mono-num text-[10px] font-bold text-emerald-300">
                      <Award className="h-3 w-3 text-emerald-400" />
                      +{formatCurrency(ach.rewardCash, true)} ·
                      <Coins className="h-3 w-3 text-amber-400" />
                      +{ach.rewardTokens}T
                    </span>
                    {claimable ? (
                      <button
                        type="button"
                        onClick={() => onClaimAchievement(ach.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
                      >
                        <Flame className="h-3 w-3" /> Claim
                      </button>
                    ) : ach.claimed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Claimed
                      </span>
                    ) : (
                      <span className="font-mono-num text-[10px] font-bold text-slate-300">
                        {progressPct}%
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FULL-WINDOW MUSEUM EXHIBITION MODAL (Portaled to document.body so parent overflow/transforms never clip borders or X button!) */}
      {inspectOpen &&
        selectedSlot &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="safe-pad-all fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/90 p-3 backdrop-blur-md sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={selectedSlot.spec.officialName}
            onClick={() => setInspectOpen(false)}
          >
            <div
              className="surface-card flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-amber-400/45 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Modal Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-400/20 bg-[#0b152a] px-4 py-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-400" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  Museum Exhibition · {selectedSlot.spec.competitionLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectOpen(false)}
                className="rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:border-sky-400 hover:text-white"
                aria-label="Close trophy exhibition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Spacious 2-Column Exhibition Body */}
            <div className="grid min-h-0 flex-1 grid-cols-[0.88fr_1.32fr] gap-3.5 overflow-hidden p-3 sm:p-4">
              {/* Left Full Trophy Pedestal Showcase (3D GLB Registry + Shipped Artwork Toggle) */}
              <div className="relative flex min-h-0 flex-col items-center justify-center overflow-hidden rounded-2xl border border-amber-400/35 bg-[#060b16] px-2 py-2">
                <div
                  className="pointer-events-none absolute inset-0 opacity-35"
                  style={{
                    background: `radial-gradient(circle at 50% 45%, ${selectedSlot.spec.accentColor}, transparent 72%)`,
                  }}
                />
                {inspect3D ? (
                  <Trophy3DPreview
                    sportId={selectedSlot.spec.sportId}
                    category={selectedSlot.spec.category}
                    divisionTier={selectedSlot.highestTier ?? 1}
                    pedestalStyle={franchise.vip.trophyPedestal}
                    fallbackImageUrl={selectedSlot.spec.imageUrl}
                    alt={selectedSlot.spec.officialName}
                    className="relative z-10 h-full w-full"
                  />
                ) : (
                  <div className="relative z-10 flex h-full w-full items-center justify-center px-2 py-8">
                    <img
                      src={selectedSlot.spec.imageUrl}
                      alt={selectedSlot.spec.officialName}
                      className={`max-h-full max-w-full rounded-xl object-contain shadow-2xl ${
                        selectedSlot.unlocked ? '' : 'opacity-70 saturate-50'
                      }`}
                    />
                  </div>
                )}
                <div className="absolute left-2.5 top-2.5 z-20 flex items-center gap-1.5">
                  <span
                    className="rounded-md px-2 py-0.5 text-[10px] font-black uppercase text-slate-950"
                    style={{ backgroundColor: selectedSlot.spec.accentColor }}
                  >
                    {selectedSlot.spec.sportLabel}
                  </span>
                </div>
                <span className="absolute right-2.5 top-2.5 z-20 rounded-md border border-amber-400/50 bg-slate-950/90 px-2 py-0.5 font-mono-num text-xs font-black text-amber-300">
                  {selectedSlot.unlocked ? `Won ×${selectedSlot.wonCount}` : 'Locked'}
                </span>
                <div className="absolute bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/90 p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setInspect3D(true)}
                    className={`rounded-md px-2 py-0.5 transition ${
                      inspect3D ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    3D Model
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspect3D(false)}
                    className={`rounded-md px-2 py-0.5 transition ${
                      !inspect3D ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Artwork
                  </button>
                </div>
              </div>

              {/* Right Complete Information Plaque */}
              <div className="fm-scroll-pane flex min-h-0 flex-col justify-between gap-3 pr-1">
                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider" style={{ color: selectedSlot.spec.accentColor }}>
                      {selectedSlot.spec.competitionLabel}
                    </p>
                    <h3 className="mt-0.5 font-display text-2xl font-extrabold uppercase leading-tight text-white">
                      {selectedSlot.spec.officialName}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-200">
                      {selectedSlot.spec.craftsmanshipLore}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] p-2.5">
                      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        Craftsmanship &amp; Materials
                      </p>
                      <p className="mt-1 leading-snug text-white">{selectedSlot.spec.materials}</p>
                    </div>

                    <div className="rounded-xl border border-sky-400/20 bg-[#0d1930] p-2.5">
                      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <Scale className="h-3.5 w-3.5" />
                        Dimensions &amp; Weight
                      </p>
                      <p className="mt-1 text-white">{selectedSlot.spec.dimensions}</p>
                      <p className="mt-0.5 font-mono-num text-xs font-bold text-amber-300">
                        Weight: {selectedSlot.spec.weightKg}
                      </p>
                    </div>

                    <div className="rounded-xl border border-amber-400/25 bg-amber-950/20 p-2.5">
                      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <Trophy className="h-3.5 w-3.5" />
                        Dynasty Value
                      </p>
                      <p className="mt-1 font-mono-num text-sm font-extrabold text-amber-200">
                        {selectedSlot.spec.dynastyPointsLabel}
                      </p>
                    </div>

                    <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/20 p-2.5">
                      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        <Target className="h-3.5 w-3.5" />
                        How to Win
                      </p>
                      <p className="mt-1 leading-snug text-slate-100">
                        {selectedSlot.spec.unlockRequirement}
                      </p>
                    </div>
                  </div>

                  {/* Club Honours Roll */}
                  <div className="rounded-xl border border-sky-400/20 bg-[#0b162c] p-2.5 text-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      Club Honours Roll
                    </p>
                    {selectedSlot.records.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedSlot.records.map((rec) => (
                          <span
                            key={rec.id}
                            className="rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 font-mono-num text-[11px] font-bold text-amber-200"
                          >
                            Season {rec.season} · {rec.title}
                          </span>
                        ))}
                      </div>
                    ) : selectedSlot.unlocked ? (
                      <p className="mt-1 text-emerald-300">
                        Banked ×{selectedSlot.wonCount} permanent Legend Trophies in your club vault.
                      </p>
                    ) : (
                      <p className="mt-1 text-slate-400">
                        Not yet claimed by {franchise.club.name}. Complete the competition above to engrave your club&apos;s name on this pedestal!
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 border-t border-sky-400/20 pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectOpen(false);
                      launchCeremony(selectedSlot);
                    }}
                    className="mlbb-tile inline-flex flex-1 items-center justify-center gap-1.5 border-amber-200 bg-gradient-to-b from-amber-400 to-orange-500 py-2 text-xs font-black uppercase text-slate-950"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>{selectedSlot.unlocked ? 'Play 3D Trophy Ceremony' : 'Preview 3D Trophy Ceremony'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectOpen(false)}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
};
