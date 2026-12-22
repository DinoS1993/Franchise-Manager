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
      className="relative z-30 shrink-0 border-t border-sky-400/20 bg-gradient-to-t from-[#050914] via-[#0A1224] to-[#0D172E]/95 px-2 py-1 backdrop-blur-xl"
      aria-label={t('nav.ariaLabel')}
      data-i18n-bound="true"
    >
      <div className="mx-auto flex w-full max-w-5xl items-center justify-around gap-1">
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
              className={`group relative flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-extrabold uppercase tracking-wider transition-all ${
                isActive
                  ? isShop
                    ? 'bg-gradient-to-b from-amber-400/25 to-amber-500/10 text-amber-200 ring-1 ring-amber-400/50 shadow-[0_0_16px_rgba(251,191,36,0.22)]'
                    : 'bg-gradient-to-b from-sky-400/25 to-blue-600/15 text-white ring-1 ring-sky-400/50 shadow-[0_0_16px_rgba(56,189,248,0.22)]'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
              }`}
            >
              {isActive && (
                <span
                  className={`absolute inset-x-3 -top-[5px] h-[2.5px] rounded-full ${
                    isShop
                      ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                      : 'bg-sky-400 shadow-[0_0_8px_#38bdf8]'
                  }`}
                />
              )}

              <div className="relative shrink-0">
                <Icon
                  className={`h-3.5 w-3.5 transition-transform group-hover:scale-110 ${
                    isActive
                      ? isShop
                        ? 'text-amber-300'
                        : 'text-sky-300'
                      : isShop
                        ? 'text-amber-400/80'
                        : 'text-slate-400 group-hover:text-white'
                  }`}
                />
                {item.id === 'campus' && upgradingCount > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[8px] font-black text-slate-950 shadow">
                    {upgradingCount}
                  </span>
                )}
                {item.id === 'league' && hasSeasonReady && (
                  <span className="absolute -right-1.5 -top-1 h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                )}
                {item.id === 'hq' && unclaimedQuests > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[8px] font-black text-white shadow">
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
