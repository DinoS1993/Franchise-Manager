import React from 'react';
import { Building2, LayoutDashboard, ShoppingBag, Trophy, Users } from 'lucide-react';

export type NavTab = 'hq' | 'campus' | 'roster' | 'market' | 'league';

interface BottomNavProps {
  activeTab: NavTab;
  onChange: (tab: NavTab) => void;
  upgradingCount: number;
  hasSeasonReady: boolean;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'hq', label: 'Club HQ', icon: LayoutDashboard },
  { id: 'campus', label: 'Campus', icon: Building2 },
  { id: 'roster', label: 'Squad', icon: Users },
  { id: 'market', label: 'Market', icon: ShoppingBag },
  { id: 'league', label: 'League', icon: Trophy },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChange,
  upgradingCount,
  hasSeasonReady,
}) => {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-[#0B101B]/95 backdrop-blur-md"
      aria-label="Primary navigation"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-5 px-1.5 pb-[env(safe-area-inset-bottom)]">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              type="button"
              onClick={() => onChange(item.id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
                isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 h-0.5 w-10 rounded-full"
                  style={{ backgroundColor: 'var(--club-primary)' }}
                />
              )}
              <div className="relative">
                <Icon className={`h-5 w-5 ${isActive ? 'text-sky-400' : ''}`} />
                {item.id === 'campus' && upgradingCount > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 font-mono-num text-[9px] font-bold text-slate-950">
                    {upgradingCount}
                  </span>
                )}
                {item.id === 'league' && hasSeasonReady && (
                  <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-emerald-400" />
                )}
              </div>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
