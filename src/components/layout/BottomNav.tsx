import React from 'react';
import {
  Building2,
  Crown,
  Globe2,
  LayoutDashboard,
  ShoppingBag,
  Trophy,
  Users,
} from 'lucide-react';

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
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'hq', label: 'HQ', icon: LayoutDashboard },
  { id: 'campus', label: 'Campus', icon: Building2 },
  { id: 'roster', label: 'Squad', icon: Users },
  { id: 'market', label: 'Market', icon: ShoppingBag },
  { id: 'league', label: 'League', icon: Trophy },
  { id: 'pvp', label: 'Online PvP', icon: Globe2 },
  { id: 'store', label: 'Store', icon: Crown },
];

/**
 * Landscape-first Navigation Rail:
 * Renders as a sleek left vertical game rail on landscape / md+ screens,
 * and falls back gracefully to a compact bottom nav bar on narrow portrait screens.
 */
export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChange,
  upgradingCount,
  hasSeasonReady,
  unclaimedQuests,
}) => {
  return (
    <>
      {/* Landscape / Tablet / Desktop Left Game Rail */}
      <aside
        className="hidden w-24 shrink-0 flex-col gap-1 border-r border-slate-800/90 bg-[#0D1424] px-2 py-3 md:flex"
        aria-label="Primary navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              type="button"
              onClick={() => onChange(item.id)}
              className={`relative flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-semibold transition-all ${
                isActive
                  ? 'bg-slate-800/95 text-white shadow-sm'
                  : 'text-slate-400 hover:bg-slate-900/80 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  className="absolute inset-y-2 left-0 w-1 rounded-r-full"
                  style={{ backgroundColor: 'var(--club-primary)' }}
                />
              )}
              <div className="relative">
                <Icon
                  className={`h-5 w-5 ${
                    isActive
                      ? item.id === 'store'
                        ? 'text-amber-400'
                        : 'text-sky-400'
                      : ''
                  }`}
                />
                {item.id === 'campus' && upgradingCount > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 font-mono-num text-[9px] font-bold text-slate-950">
                    {upgradingCount}
                  </span>
                )}
                {item.id === 'league' && hasSeasonReady && (
                  <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-emerald-400" />
                )}
                {item.id === 'hq' && unclaimedQuests > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-400 px-1 font-mono-num text-[9px] font-bold text-slate-950">
                    {unclaimedQuests}
                  </span>
                )}
              </div>
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Narrow Portrait Fallback Bottom Bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-[#0B101B]/95 backdrop-blur-md md:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-7 px-1 pb-[env(safe-area-inset-bottom)]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={`mob-${item.id}`}
                type="button"
                onClick={() => onChange(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[9px] font-semibold ${
                  isActive ? 'text-white' : 'text-slate-400'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-sky-400' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
