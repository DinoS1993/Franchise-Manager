import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Globe2,
  Lock,
  Play,
  Scale,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  computeAchievementsWithRarity,
  type AchievementCategory,
} from '../../engine/achievements';
import { resolveDivisionLeadership } from '../../engine/league';
import {
  buildTrophyCabinetSlots,
  type TrophyCategory,
} from '../../engine/trophies';
import { buildTrophyCeremonyPayload } from '../cinematics/cinematicTypes';
import type { FranchiseState, PublicClubSnapshot } from '../../types/game';
import { formatCurrency } from '../../utils/format';

interface TrophyAndAchievementsPanelProps {
  franchise: FranchiseState;
  onlineClubs: PublicClubSnapshot[];
  currentUid?: string;
  onClaimAchievement: (achievementId: string) => void;
}

const TROPHY_FILTERS: { id: 'all' | TrophyCategory; label: string }[] = [
  { id: 'all', label: 'All (17)' },
  { id: 'league', label: 'League Titles (8)' },
  { id: 'cup', label: 'Knockout Cups (8)' },
  { id: 'legend', label: 'Legends (1)' },
];

const ACHIEVEMENT_FILTERS: { id: 'all' | AchievementCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'matches', label: 'Matches' },
  { id: 'trophies', label: 'Trophies' },
  { id: 'campus', label: 'Campus' },
  { id: 'squad', label: 'Squad' },
  { id: 'dynasty', label: 'PvP & Dynasty' },
];

export const TrophyAndAchievementsPanel: React.FC<TrophyAndAchievementsPanelProps> = ({
  franchise,
  onlineClubs,
  currentUid,
  onClaimAchievement,
}) => {
  const { triggerCinematic } = useGame();
  const [trophyFilter, setTrophyFilter] = useState<'all' | TrophyCategory>('all');
  const [wonOnly, setWonOnly] = useState(false);
  const [selectedTrophyId, setSelectedTrophyId] = useState<string>('league_football');
  const [achFilter, setAchFilter] = useState<'all' | AchievementCategory>('all');

  const cabinetSlots = useMemo(
    () => buildTrophyCabinetSlots(franchise),
    [franchise]
  );

  const visibleTrophies = useMemo(() => {
    return cabinetSlots.filter((slot) => {
      if (trophyFilter !== 'all' && slot.spec.category !== trophyFilter) return false;
      if (wonOnly && !slot.unlocked) return false;
      return true;
    });
  }, [cabinetSlots, trophyFilter, wonOnly]);

  const selectedSlot = useMemo(() => {
    return (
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
    // Surface claimable rewards first, then unlocked, then highest progress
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

  return (
    <div className="space-y-4">
      {/* ================================================================= */}
      {/* 1. MUSEUM-GRADE PHOTOREALISTIC TROPHY CABINET                     */}
      {/* ================================================================= */}
      <section className="surface-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
                Club Trophy Museum
              </h3>
              <p className="text-[11px] text-slate-400">
                Inspect bespoke silverware across all 8 sports, Division Knockout Cups &amp; PvP Legends.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-200">
              {unlockedSilverwareTypes}/{cabinetSlots.length} Unique Trophies
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
              <input
                type="checkbox"
                checked={wonOnly}
                onChange={(e) => setWonOnly(e.target.checked)}
                className="accent-amber-400"
              />
              Won Only
            </label>
          </div>
        </div>

        {/* Selected Trophy Museum Inspector */}
        {selectedSlot && (
          <div
            className="relative overflow-hidden rounded-2xl border border-amber-400/30 bg-[#060A13] p-4"
            style={{
              boxShadow: selectedSlot.unlocked
                ? `inset 0 0 60px ${selectedSlot.spec.accentColor}18`
                : undefined,
            }}
          >
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-[200px_1fr]">
              {/* High-Res Studio Render */}
              <div className="relative mx-auto w-full max-w-[210px] overflow-hidden rounded-xl border border-white/10 bg-[#070B14] aspect-square">
                <img
                  src={selectedSlot.spec.imageUrl}
                  alt={selectedSlot.spec.officialName}
                  className={`h-full w-full object-cover transition duration-500 ${
                    selectedSlot.unlocked ? '' : 'opacity-55 saturate-50'
                  }`}
                />
                {selectedSlot.spec.category === 'cup' && (
                  <div
                    className="pointer-events-none absolute inset-0 mix-blend-screen opacity-25"
                    style={{
                      background: `radial-gradient(circle at 50% 45%, ${selectedSlot.spec.accentColor}, transparent 70%)`,
                    }}
                  />
                )}
                <div className="absolute left-2 top-2 flex items-center gap-1">
                  <span
                    className="rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide backdrop-blur-md"
                    style={{
                      borderColor: `${selectedSlot.spec.accentColor}70`,
                      backgroundColor: 'rgba(6, 10, 19, 0.82)',
                      color: selectedSlot.spec.accentColor,
                    }}
                  >
                    {selectedSlot.spec.sportLabel}
                  </span>
                </div>
                <div className="absolute right-2 top-2">
                  {selectedSlot.unlocked ? (
                    <span className="rounded-md border border-amber-400/70 bg-amber-500/90 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-slate-950 shadow">
                      ×{selectedSlot.wonCount} WON
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-600/80 bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                      <Lock className="h-2.5 w-2.5" />
                      UNEARNED
                    </span>
                  )}
                </div>
              </div>

              {/* Museum Specifications & Engraved Club History */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p
                      className="text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: selectedSlot.spec.accentColor }}
                    >
                      {selectedSlot.spec.competitionLabel}
                    </p>
                    <h4 className="font-display text-2xl font-extrabold uppercase text-white">
                      {selectedSlot.spec.officialName}
                    </h4>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const div =
                          selectedSlot.spec.sportId !== 'pvp'
                            ? franchise.sports[selectedSlot.spec.sportId]
                            : undefined;
                        const captainName = div
                          ? resolveDivisionLeadership(div).captain?.name
                          : undefined;
                        triggerCinematic(
                          buildTrophyCeremonyPayload({
                            category: selectedSlot.spec.category,
                            sportId: selectedSlot.spec.sportId,
                            season: selectedSlot.latestSeason ?? div?.season ?? 1,
                            tier: selectedSlot.highestTier ?? div?.divisionTier ?? 1,
                            captainName,
                          })
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 transition hover:bg-amber-400/30 hover:text-white"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>{selectedSlot.unlocked ? 'Play Ceremony' : 'Preview Ceremony'}</span>
                    </button>
                    <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-200">
                      {selectedSlot.spec.dynastyPointsLabel}
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-300">
                  {selectedSlot.spec.craftsmanshipLore}
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Materials</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-slate-200">
                      {selectedSlot.spec.materials}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Dimensions</p>
                    <p className="mt-0.5 font-mono-num text-[11px] font-semibold text-slate-200">
                      {selectedSlot.spec.dimensions}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                    <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                      <Scale className="h-3 w-3" /> Weight
                    </p>
                    <p className="mt-0.5 font-mono-num text-[11px] font-semibold text-slate-200">
                      {selectedSlot.spec.weightKg}
                    </p>
                  </div>
                </div>

                {/* Engraved History or Unlock Guide */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-xs">
                  {selectedSlot.spec.category === 'legend' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-300">
                        {selectedSlot.unlocked
                          ? `Your club has banked ${selectedSlot.wonCount} permanent Legend Trophies.`
                          : selectedSlot.spec.unlockRequirement}
                      </span>
                      {selectedSlot.unlocked && (
                        <span className="font-mono-num font-bold text-sky-300">
                          +{selectedSlot.wonCount * 2} Dynasty Pts
                        </span>
                      )}
                    </div>
                  ) : selectedSlot.records.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Engraved Club Honours ({selectedSlot.records.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedSlot.records.slice(0, 8).map((rec) => (
                          <span
                            key={rec.id}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 font-mono-num text-[11px] font-bold text-amber-200"
                          >
                            <Crown className="h-3 w-3 text-amber-400" />
                            S{rec.season} · {rec.title}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-slate-300">
                      <strong className="text-amber-300">How to unlock:</strong>{' '}
                      {selectedSlot.spec.unlockRequirement}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {TROPHY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTrophyFilter(f.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                trophyFilter === f.id
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Trophy Pedestal Grid */}
        {visibleTrophies.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
            No won trophies match this filter yet. Uncheck <strong>Won Only</strong> to inspect every museum trophy you can earn!
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {visibleTrophies.map((slot) => {
              const isSelected = selectedSlot?.spec.id === slot.spec.id;
              return (
                <button
                  key={slot.spec.id}
                  type="button"
                  onClick={() => setSelectedTrophyId(slot.spec.id)}
                  className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition ${
                    isSelected
                      ? 'border-amber-400 bg-amber-950/25 ring-1 ring-amber-400/60'
                      : slot.unlocked
                        ? 'border-amber-500/35 bg-slate-950/85 hover:border-amber-400/70'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                  }`}
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-[#070B14]">
                    <img
                      src={slot.spec.imageUrl}
                      alt={slot.spec.officialName}
                      loading="lazy"
                      className={`h-full w-full object-cover transition duration-300 group-hover:scale-105 ${
                        slot.unlocked ? '' : 'opacity-45 grayscale-[35%]'
                      }`}
                    />
                    {slot.spec.category === 'cup' && (
                      <div
                        className="pointer-events-none absolute inset-0 mix-blend-screen opacity-20"
                        style={{
                          background: `radial-gradient(circle at 50% 45%, ${slot.spec.accentColor}, transparent 72%)`,
                        }}
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#060A13] via-[#060A13]/70 to-transparent" />
                    <span
                      className="absolute left-2 top-2 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide backdrop-blur-md"
                      style={{
                        backgroundColor: 'rgba(6, 10, 19, 0.8)',
                        color: slot.spec.accentColor,
                        border: `1px solid ${slot.spec.accentColor}55`,
                      }}
                    >
                      {slot.spec.sportLabel}
                    </span>
                    {slot.unlocked ? (
                      <span className="absolute right-2 top-2 rounded bg-amber-400 px-1.5 py-0.5 font-mono-num text-[9px] font-black text-slate-950">
                        ×{slot.wonCount}
                      </span>
                    ) : (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-slate-950/85 text-slate-400">
                        <Lock className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5 p-2.5">
                    <p className="truncate text-xs font-bold text-white">
                      {slot.spec.officialName}
                    </p>
                    <p className="truncate text-[10px] text-slate-400">
                      {slot.spec.category === 'league'
                        ? 'League Title'
                        : slot.spec.category === 'cup'
                          ? 'Knockout Cup'
                          : 'PvP Legends'}
                      {slot.latestSeason ? ` · S${slot.latestSeason}` : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* 2. CAREER ACHIEVEMENTS + GLOBAL PLAYER COMPLETION % (RARITY)      */}
      {/* ================================================================= */}
      <section className="surface-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
                Career Achievements &amp; Global Rarity
              </h3>
              <p className="text-[11px] text-slate-400">
                Track what percentage of players worldwide have unlocked each badge, and claim one-time Cash, Token &amp; Prestige bounties.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 font-mono-num font-bold text-emerald-200">
              <Award className="h-3.5 w-3.5" />
              {achMeta.unlockedCount}/{achMeta.totalCount} Unlocked
            </span>
            {achMeta.claimableCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-400/20 px-2.5 py-1 font-mono-num font-extrabold text-amber-200 animate-pulse">
                <Flame className="h-3.5 w-3.5" />
                {achMeta.claimableCount} Ready to Claim
              </span>
            )}
            <span
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200"
              title={
                achMeta.isBlended
                  ? `Blended global cohort + ${achMeta.liveClubsCount} live Firestore club${achMeta.liveClubsCount === 1 ? '' : 's'} (switches to 100% live at 10+ clubs)`
                  : `Pure live Firestore rarity calculated from ${achMeta.liveClubsCount} synced clubs`
              }
            >
              <Globe2 className="h-3.5 w-3.5" />
              {achMeta.isBlended
                ? `Global Pool · ${achMeta.liveClubsCount} Live`
                : `Live Rarity · ${achMeta.liveClubsCount} Clubs`}
            </span>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {ACHIEVEMENT_FILTERS.map((cat) => {
            const count =
              cat.id === 'all'
                ? achievements.length
                : achievements.filter((a) => a.category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setAchFilter(cat.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  achFilter === cat.id
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-white'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Achievements List */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleAchievements.map((ach) => {
            const progressPct = Math.min(
              100,
              Math.round((ach.current / Math.max(1, ach.target)) * 100)
            );
            const claimable = ach.completed && !ach.claimed;

            return (
              <div
                key={ach.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition ${
                  claimable
                    ? 'border-amber-400/65 bg-gradient-to-br from-amber-950/35 to-slate-950/90 shadow-[0_0_24px_rgba(251,191,36,0.12)]'
                    : ach.completed
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-sm font-bold ${
                            ach.completed ? 'text-emerald-200' : 'text-white'
                          }`}
                        >
                          {ach.title}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${ach.rarityBadgeClass}`}
                        >
                          {ach.rarity}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {ach.description}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono-num text-xs font-bold text-slate-200">
                      {ach.completed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        `${ach.current}/${ach.target}`
                      )}
                    </span>
                  </div>

                  {/* Personal Progress Bar */}
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        ach.completed ? 'bg-emerald-400' : 'bg-sky-400'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {/* Global Player Completion % Bar */}
                  <div className="rounded-lg border border-slate-800/90 bg-slate-900/70 px-2.5 py-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-400">
                        <Users className="h-3 w-3 text-sky-400" />
                        Global Players Unlocked
                      </span>
                      <span className="font-mono-num font-extrabold text-white">
                        {ach.globalPct.toFixed(1)}% of players
                      </span>
                    </div>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-400 to-amber-300"
                        style={{ width: `${Math.max(2, Math.min(100, ach.globalPct))}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Rewards & Claim CTA */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px] font-bold">
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                      +{formatCurrency(ach.rewardCash, true)}
                    </span>
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                      <Coins className="h-2.5 w-2.5" />+{ach.rewardTokens}
                    </span>
                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-cyan-300">
                      +{ach.rewardPrestige} Pres
                    </span>
                  </div>

                  {claimable ? (
                    <button
                      type="button"
                      onClick={() => onClaimAchievement(ach.id)}
                      className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 transition hover:bg-amber-300"
                    >
                      Claim Reward
                    </button>
                  ) : ach.claimed ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Claimed
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-500">
                      In Progress ({progressPct}%)
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
