import React from 'react';
import {
  Building2,
  Crown,
  Flame,
  Globe2,
  ShoppingBag,
  Trophy,
  Users,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { getDynastyRank } from '../../engine/clubOps';
import { useI18n } from '../../i18n';
import { hapticsService } from '../../services/hapticsService';
import { ClubShield } from '../shared/ClubShield';

export type NavTab = 'hq' | 'campus' | 'roster' | 'market' | 'league' | 'pvp' | 'store';

interface BottomNavProps {
  activeTab: NavTab;
  onChange: (tab: NavTab) => void;
  onOpenDynasty?: () => void;
  upgradingCount: number;
  hasSeasonReady: boolean;
  unclaimedQuests: number;
}

const NAV_ITEMS: {
  id: NavTab;
  labelKey: string;
  shortFallback: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'hq', labelKey: 'nav.hq', shortFallback: 'Lobby', icon: Flame },
  { id: 'campus', labelKey: 'nav.campus', shortFallback: 'Campus', icon: Building2 },
  { id: 'roster', labelKey: 'nav.roster', shortFallback: 'Squad', icon: Users },
  { id: 'market', labelKey: 'nav.market', shortFallback: 'Market', icon: ShoppingBag },
  { id: 'league', labelKey: 'nav.league', shortFallback: 'League', icon: Trophy },
  { id: 'pvp', labelKey: 'nav.pvp', shortFallback: 'PvP', icon: Globe2 },
  { id: 'store', labelKey: 'nav.store', shortFallback: 'Shop', icon: Crown },
];

/**
 * Slim Left Vertical Navigation Rail (replaces bottom dock across all management screens).
 * Frees ~48px of vertical screen height in mobile landscape while respecting
 * env(safe-area-inset-left) for Android 16 edge-to-edge camera cutouts.
 */
export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChange,
  onOpenDynasty,
  upgradingCount,
  hasSeasonReady,
  unclaimedQuests,
}) => {
  const { franchise } = useGame();
  const { t } = useI18n();
  const dynasty = franchise ? getDynastyRank(franchise) : null;

  return (
    <nav
      className="safe-pad-left safe-pad-y relative z-30 flex h-full shrink-0 flex-col items-center justify-between border-r border-sky-400/25 bg-gradient-to-b from-[#081124] via-[#0B1730] to-[#060E1F] pr-1.5 shadow-[4px_0_20px_rgba(2,6,23,0.55)]"
      aria-label={t('nav.ariaLabel')}
      data-i18n-bound="true"
    >
      {/* Top Club Crest Anchor + Dynasty Tier Badge */}
      {franchise && (
        <button
          type="button"
          data-sfx="tab"
          onClick={() => {
            if (onOpenDynasty) onOpenDynasty();
            else onChange('hq');
          }}
          title={`${franchise.club.name} · Dynasty T${dynasty?.current.tier ?? 1}`}
          className="group relative mb-1 flex shrink-0 flex-col items-center justify-center rounded-xl p-1 transition-transform hover:scale-105 active:scale-95"
        >
          <ClubShield
            shortCode={franchise.club.shortCode}
            primaryColor={franchise.club.primaryColor}
            secondaryColor={franchise.club.secondaryColor}
            crest={franchise.club.crest}
            size="sm"
          />
          <span
            data-i18n-ignore="true"
            className="absolute -bottom-0.5 right-0 rounded border border-amber-300/90 bg-gradient-to-br from-amber-400 to-orange-600 px-1 py-[0.5px] font-mono-num text-[8px] font-black leading-none text-slate-950 shadow"
          >
            T{dynasty?.current.tier ?? 1}
          </span>
        </button>
      )}

      {/* 7 Vertical Navigation Items */}
      <div className="no-scrollbar flex min-h-0 w-[62px] flex-1 flex-col items-center justify-between gap-1 overflow-y-auto py-0.5 sm:w-[68px]">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const isShop = item.id === 'store';
          const badgeCount =
            item.id === 'hq'
              ? unclaimedQuests
              : item.id === 'campus'
                ? upgradingCount
                : 0;
          const showDot = item.id === 'league' && hasSeasonReady;

          return (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              type="button"
              data-sfx="tab"
              onClick={() => {
                hapticsService.light();
                onChange(item.id);
              }}
              className={`group relative flex min-h-[40px] w-full flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-center transition-all [@media(max-height:420px)]:min-h-[34px] [@media(max-height:420px)]:py-0.5 ${
                isActive
                  ? isShop
                    ? 'border-amber-300 bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                    : 'border-sky-300 bg-gradient-to-b from-sky-400 to-blue-600 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
                  : isShop
                    ? 'border-amber-400/30 bg-[#142342]/85 text-amber-200 hover:border-amber-300/80 hover:text-white'
                    : 'border-sky-400/15 bg-[#101D38]/85 text-slate-300 hover:border-sky-400/50 hover:text-white'
              }`}
            >
              {/* Top-Right Anchored Notification Badge (never overlaps icon or label) */}
              {badgeCount > 0 && (
                <span
                  data-i18n-ignore="true"
                  className={`pointer-events-none absolute right-0.5 top-0.5 z-10 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 font-mono-num text-[8px] font-black leading-none shadow ${
                    item.id === 'hq'
                      ? 'bg-rose-500 text-white ring-1 ring-rose-200/70'
                      : 'bg-amber-400 text-slate-950 ring-1 ring-amber-200/70'
                  }`}
                >
                  {badgeCount > 9 ? '9+' : badgeCount}
                </span>
              )}
              {showDot && (
                <span className="pointer-events-none absolute right-1 top-1 z-10 h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
              )}

              <Icon
                className={`h-4 w-4 shrink-0 transition-transform group-hover:scale-110 [@media(max-height:420px)]:h-3.5 [@media(max-height:420px)]:w-3.5 ${
                  isActive
                    ? 'text-slate-950'
                    : isShop
                      ? 'text-amber-300'
                      : 'text-sky-300 group-hover:text-white'
                }`}
              />
              <span className="w-full truncate text-[8.5px] font-black uppercase leading-none tracking-tight sm:text-[9px]">
                {t(item.labelKey) || item.shortFallback}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export const LeftNavRail = BottomNav;
