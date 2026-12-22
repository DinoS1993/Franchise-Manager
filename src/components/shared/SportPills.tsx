import React from 'react';
import { getSportConfig } from '../../data/sports';
import { useI18n } from '../../i18n';
import type { SportId } from '../../types/game';

interface SportPillsProps {
  unlockedSports: SportId[];
  activeSportId: SportId;
  onSelect: (sportId: SportId) => void;
  includeAllOption?: boolean;
  allSelected?: boolean;
  onSelectAll?: () => void;
}

export const SportPills: React.FC<SportPillsProps> = ({
  unlockedSports,
  activeSportId,
  onSelect,
  includeAllOption = false,
  allSelected = false,
  onSelectAll,
}) => {
  const { t, tt } = useI18n();

  return (
    <div
      className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
      role="tablist"
      aria-label={tt('Active sport divisions')}
      data-i18n-bound="true"
    >
      {includeAllOption && onSelectAll && (
        <button
          type="button"
          data-sfx="tab"
          onClick={onSelectAll}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            allSelected
              ? 'bg-slate-100 text-slate-950'
              : 'bg-slate-800/75 text-slate-300 hover:bg-slate-800'
          }`}
        >
          {tt('All Sports')}
        </button>
      )}
      {unlockedSports.map((sportId) => {
        const config = getSportConfig(sportId);
        const isActive = !allSelected && activeSportId === sportId;
        return (
          <button
            key={sportId}
            type="button"
            role="tab"
            data-sfx="tab"
            aria-selected={isActive}
            onClick={() => onSelect(sportId)}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              isActive
                ? 'bg-slate-100 text-slate-950 shadow-sm'
                : 'bg-slate-800/75 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: config.accentColor }}
            />
            <span>{t(`sports.${sportId}.short`)}</span>
          </button>
        );
      })}
    </div>
  );
};
