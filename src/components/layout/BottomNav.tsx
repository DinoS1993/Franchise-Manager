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
import { useI18n } from '../../i18n';

export type NavTab = 'hq' | 'campus' | 'roster' | 'market' | 'league' | 'pvp' | 'store';

interface BottomNavProps {
  activeTab: NavTab;
  onChange: (tab: NavTab) => void;
  upgradingCount: number;
  hasSeasonReady: boolean;
  unclaimedQuests: number;
}

const NAV_ITEMS: {
  id: NavTab;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'hq', labelKey: 'nav.hq', icon: Flame },
  { id: 'campus', labelKey: 'nav.campus', icon: Building2 },
  { id: 'roster', labelKey: 'nav.roster', icon: Users },
  { id: 'market', labelKey: 'nav.market', icon: ShoppingBag },
  { id: 'league', labelKey: 'nav.league', icon: Trophy },
  { id: 'pvp', labelKey: 'nav.pvp', icon: Globe2 },
  { id: 'store', labelKey: 'nav.store', icon: Crown },
];

/**
 * Slim Landscape Console Bottom Dock.
 * Docked inside the 100dvh flex column (never overlaps page content) so every view
 * receives 100% of the exact remaining screen height with zero scrolling.
 */
export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChange,
  upgradingCount,
  hasSeasonReady,
  unclaimedQuests,
}) => {
  const { t } = useI18n();

  return (
    <nav
      className="safe-pad-bottom safe-pad-x relative z-30 shrink-0 border-t-2 border-sky-400/35 bg-gradient-to-t from-[#060E1F] via-[#0D1A35] to-[#122244] pt-1 shadow-[0_-6px_20px_rgba(2,6,23,0.6)]"
      aria-label={t('nav.ariaLabel')}
      data-i18n-bound="true"
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-around gap-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const isShop = item.id === 'store';

          return (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              type="button"
              data-sfx="tab"
              onClick={() => onChange(item.id)}
              className={`mlbb-tile group relative flex min-h-[44px] flex-1 items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-black uppercase tracking-wider transition-all [@media(max-height:430px)]:min-h-[38px] [@media(max-height:430px)]:py-1 ${
                isActive
                  ? isShop
                    ? 'border-amber-300 bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.4)]'
                    : 'border-sky-300 bg-gradient-to-b from-sky-400 to-blue-600 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.4)]'
                  : isShop
                    ? 'border-amber-400/35 bg-[#162647]/90 text-amber-200 hover:border-amber-300 hover:text-white'
                    : 'border-sky-400/20 bg-[#142342]/90 text-slate-200 hover:border-sky-400/60 hover:text-white'
              }`}
            >
              <div className="relative shrink-0">
                <Icon
                  className={`h-3.5 w-3.5 transition-transform group-hover:scale-110 ${
                    isActive
                      ? 'text-slate-950'
                      : isShop
                        ? 'text-amber-300'
                        : 'text-sky-300 group-hover:text-white'
                  }`}
                />
                {item.id === 'campus' && upgradingCount > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-sm bg-amber-400 px-1 font-mono-num text-[8px] font-black text-slate-950 shadow">
                    {upgradingCount}
                  </span>
                )}
                {item.id === 'league' && hasSeasonReady && (
                  <span className="absolute -right-1.5 -top-1 h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                )}
                {item.id === 'hq' && unclaimedQuests > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-sm bg-rose-500 px-1 font-mono-num text-[8px] font-black text-white shadow">
                    {unclaimedQuests}
                  </span>
                )}
              </div>
              <span className="truncate leading-none">{t(item.labelKey)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
