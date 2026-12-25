import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Flame,
  Globe2,
  Lock,
  Play,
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
import { PagerBar, useCompactLandscape, usePagination } from './PagerBar';

interface TrophyAndAchievementsPanelProps {
  franchise: FranchiseState;
  onlineClubs: PublicClubSnapshot[];
  currentUid?: string;
  onClaimAchievement: (achievementId: string) => void;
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
}) => {
  const { triggerCinematic } = useGame();
  const compact = useCompactLandscape();
  const [panelTab, setPanelTab] = useState<'trophies' | 'achievements'>('trophies');
  const [trophyFilter, setTrophyFilter] = useState<'all' | TrophyCategory>('all');
  const [wonOnly, setWonOnly] = useState(false);
  const [selectedTrophyId, setSelectedTrophyId] = useState<string>('league_football');
  const [achFilter, setAchFilter] = useState<'all' | AchievementCategory>('all');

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

  const trophyPager = usePagination(visibleTrophies, compact ? 6 : 8);
  const achPager = usePagination(visibleAchievements, compact ? 4 : 6);

  return (
    <section className="surface-card flex h-full min-h-0 flex-col justify-between overflow-hidden rounded-2xl p-3">
      {/* Top Switcher: Trophy Museum vs Career Achievements */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-sfx="tab"
            onClick={() => setPanelTab('trophies')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
              panelTab === 'trophies'
                ? 'bg-amber-400 text-slate-950'
                : 'border border-slate-800 bg-slate-950/70 text-slate-300 hover:text-white'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>Trophy Museum ({unlockedSilverwareTypes}/{cabinetSlots.length})</span>
          </button>
          <button
            type="button"
            data-sfx="tab"
            onClick={() => setPanelTab('achievements')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
              panelTab === 'achievements'
                ? 'bg-emerald-400 text-slate-950'
                : 'border border-slate-800 bg-slate-950/70 text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Achievements ({achMeta.unlockedCount}/{achMeta.totalCount})</span>
            {achMeta.claimableCount > 0 && (
              <span className="rounded-full bg-amber-400 px-1.5 font-mono-num text-[9px] font-black text-slate-950">
                {achMeta.claimableCount}
              </span>
            )}
          </button>
        </div>

        {/* Filter pills for active tab */}
        {panelTab === 'trophies' ? (
          <div className="flex items-center gap-1 text-[10px]">
            {TROPHY_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setTrophyFilter(f.id);
                  trophyPager.reset();
                }}
                className={`rounded-md px-2 py-1 font-bold ${
                  trophyFilter === f.id
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50'
                    : 'bg-slate-950/70 text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
            <label className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-800 bg-slate-950/70 px-2 py-1 font-semibold text-slate-300">
              <input
                type="checkbox"
                checked={wonOnly}
                onChange={(e) => {
                  setWonOnly(e.target.checked);
                  trophyPager.reset();
                }}
                className="accent-amber-400"
              />
              Won
            </label>
          </div>
        ) : (
          <div className="flex items-center gap-1 text-[10px]">
            {ACHIEVEMENT_FILTERS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setAchFilter(cat.id);
                  achPager.reset();
                }}
                className={`rounded-md px-2 py-1 font-bold ${
                  achFilter === cat.id
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/50'
                    : 'bg-slate-950/70 text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* PANEL 1: TROPHY MUSEUM (Split Inspector Left + Scrollable Grid Right) */}
      {panelTab === 'trophies' && (
        <div className="mt-2 grid min-h-0 flex-1 grid-cols-[1fr_1.45fr] gap-2.5 overflow-hidden">
          {selectedSlot && (
            <div className="fm-scroll-pane flex min-h-0 flex-col justify-between rounded-xl border border-amber-400/35 bg-[#091326] p-3">
              <div className="flex items-center gap-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-[#070B14] sm:h-24 sm:w-24">
                  <img
                    src={selectedSlot.spec.imageUrl}
                    alt={selectedSlot.spec.officialName}
                    className={`h-full w-full object-cover ${selectedSlot.unlocked ? '' : 'opacity-55 saturate-50'}`}
                  />
                  <span className="absolute right-1 top-1 rounded bg-slate-950/85 px-1 py-0.5 font-mono-num text-[9px] font-black text-amber-300">
                    {selectedSlot.unlocked ? `×${selectedSlot.wonCount}` : <Lock className="h-2.5 w-2.5" />}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase" style={{ color: selectedSlot.spec.accentColor }}>
                    {selectedSlot.spec.sportLabel} · {selectedSlot.spec.competitionLabel}
                  </p>
                  <h4 className="truncate font-display text-lg font-extrabold uppercase text-white">
                    {selectedSlot.spec.officialName}
                  </h4>
                  <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-200">
                    {selectedSlot.spec.craftsmanshipLore}
                  </p>
                </div>
              </div>

              <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                <span className="truncate font-mono-num text-[10px] font-bold text-amber-200">
                  {selectedSlot.spec.dynastyPointsLabel}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const div =
                      selectedSlot.spec.sportId !== 'pvp'
                        ? franchise.sports[selectedSlot.spec.sportId]
                        : undefined;
                    const captainName = div ? resolveDivisionLeadership(div).captain?.name : undefined;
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
                  className="mlbb-tile inline-flex shrink-0 items-center gap-1 border-amber-200 bg-gradient-to-b from-amber-400 to-orange-500 px-3 py-1.5 text-[11px] font-black text-slate-950"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{selectedSlot.unlocked ? 'Play Ceremony' : 'Preview Ceremony'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex min-h-0 flex-col justify-between overflow-hidden">
            <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-3 gap-2 pr-1 lg:grid-cols-4">
              {trophyPager.pageItems.map((slot) => {
                const isSelected = selectedSlot?.spec.id === slot.spec.id;
                return (
                  <button
                    key={slot.spec.id}
                    type="button"
                    onClick={() => setSelectedTrophyId(slot.spec.id)}
                    className={`mlbb-tile group relative flex flex-col items-center justify-between p-1.5 text-center transition ${
                      isSelected
                        ? 'border-amber-300 bg-amber-500/20 ring-1 ring-amber-400/50'
                        : 'border-sky-400/20 bg-[#0d1930] hover:border-sky-400/60'
                    }`}
                  >
                    <div className="relative h-12 w-12 overflow-hidden rounded-md bg-[#070B14] sm:h-14 sm:w-14">
                      <img
                        src={slot.spec.imageUrl}
                        alt={slot.spec.officialName}
                        className={`h-full w-full object-cover ${slot.unlocked ? '' : 'opacity-45 grayscale'}`}
                      />
                    </div>
                    <p className="mt-1 w-full truncate text-[9px] font-bold text-slate-100">
                      {slot.spec.officialName}
                    </p>
                    <span className="text-[8px] font-semibold text-slate-300">
                      {slot.unlocked ? `×${slot.wonCount} Won` : slot.spec.sportLabel}
                    </span>
                  </button>
                );
              })}
            </div>
            <PagerBar page={trophyPager.page} totalPages={trophyPager.totalPages} onChange={trophyPager.setPage} compact />
          </div>
        </div>
      )}

      {/* PANEL 2: CAREER ACHIEVEMENTS (Scrollable Window — Bottom Row Never Clipped!) */}
      {panelTab === 'achievements' && (
        <div className="mt-2 flex min-h-0 flex-1 flex-col justify-between gap-1 overflow-hidden">
          <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2 pr-1 lg:grid-cols-3">
            {achPager.pageItems.map((ach) => {
              const progressPct = Math.min(100, Math.round((ach.current / Math.max(1, ach.target)) * 100));
              const claimable = ach.completed && !ach.claimed;
              return (
                <div
                  key={ach.id}
                  className={`mlbb-tile flex flex-col justify-between p-2.5 text-xs ${
                    claimable
                      ? 'border-amber-300 bg-amber-950/35'
                      : ach.completed
                        ? 'border-emerald-400/50 bg-emerald-950/25'
                        : 'border-sky-400/20 bg-[#0d1930]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-extrabold text-white">{ach.title}</span>
                      <span className={`shrink-0 rounded border px-1 py-0.5 text-[9px] font-extrabold uppercase ${ach.rarityBadgeClass}`}>
                        {ach.rarity}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-200">{ach.description}</p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${ach.completed ? 'bg-emerald-400' : 'bg-sky-400'}`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[9px] text-slate-300">
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="h-2.5 w-2.5 text-sky-300" />
                        {ach.globalPct.toFixed(1)}%
                      </span>
                      <span className="font-mono-num font-bold text-white">
                        {ach.current}/{ach.target}
                      </span>
                    </div>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-white/10 pt-1.5">
                    <span className="font-mono-num text-[9px] font-bold text-emerald-300">
                      +{formatCurrency(ach.rewardCash, true)} · +{ach.rewardTokens}T
                    </span>
                    {claimable ? (
                      <button
                        type="button"
                        onClick={() => onClaimAchievement(ach.id)}
                        className="inline-flex items-center gap-0.5 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                      >
                        <Flame className="h-3 w-3" /> Claim
                      </button>
                    ) : ach.claimed ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Claimed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-[9px] text-slate-300">
                        <Globe2 className="h-2.5 w-2.5" /> {progressPct}%
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center justify-between pt-0.5">
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-200">
              <Award className="h-3 w-3 text-emerald-400" />
              <Coins className="h-3 w-3 text-amber-400" />
              {achMeta.isBlended ? `Global Pool · ${achMeta.liveClubsCount} Live` : `${achMeta.liveClubsCount} Live Clubs`}
            </span>
            <PagerBar page={achPager.page} totalPages={achPager.totalPages} onChange={achPager.setPage} compact />
          </div>
        </div>
      )}
    </section>
  );
};
