import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { SPECIAL_ABILITY_META } from '../../engine/tactics';
import type { Athlete } from '../../types/game';

interface PlayerSelectDropdownProps {
  /** Role title shown inside the trigger button & dropdown header. */
  label: string;
  /** Icon rendered beside the role title. */
  icon?: React.ReactNode;
  /** Accent theme matching the slot (amber = Captain/Mentor, emerald = Specialist, sky = Prospect). */
  accent?: 'amber' | 'emerald' | 'sky';
  /** Athletes available for selection. */
  athletes: Athlete[];
  /** Currently selected athlete ID. */
  selectedId: string;
  /** Optional starter IDs so starters appear first with a subtle badge. */
  starterIds?: string[];
  /** Optional secondary badge ID (e.g. show who currently holds the other role). */
  secondaryBadge?: { athleteId?: string; label: string };
  /** Show compact inline bar trigger (Tactics header) or stacked card trigger (Mentorship). */
  variant?: 'inline' | 'field';
  ariaLabel?: string;
  onSelect: (athleteId: string) => void;
}

const ACCENT_STYLES = {
  amber: {
    trigger: 'border-amber-400/35 bg-amber-950/20 hover:border-amber-300/70',
    label: 'text-amber-300',
    panelBorder: 'border-amber-400/50',
    headerText: 'text-amber-300',
    activeRow: 'border-amber-400/70 bg-amber-500/20 text-white',
    ovrBadge: 'bg-amber-400/20 text-amber-200',
  },
  emerald: {
    trigger: 'border-emerald-400/35 bg-emerald-950/20 hover:border-emerald-300/70',
    label: 'text-emerald-300',
    panelBorder: 'border-emerald-400/50',
    headerText: 'text-emerald-300',
    activeRow: 'border-emerald-400/70 bg-emerald-500/20 text-white',
    ovrBadge: 'bg-emerald-400/20 text-emerald-200',
  },
  sky: {
    trigger: 'border-sky-400/35 bg-sky-950/20 hover:border-sky-300/70',
    label: 'text-sky-300',
    panelBorder: 'border-sky-400/50',
    headerText: 'text-sky-300',
    activeRow: 'border-sky-400/70 bg-sky-500/20 text-white',
    ovrBadge: 'bg-sky-400/20 text-sky-200',
  },
} as const;

export const PlayerSelectDropdown: React.FC<PlayerSelectDropdownProps> = ({
  label,
  icon,
  accent = 'amber',
  athletes,
  selectedId,
  starterIds,
  secondaryBadge,
  variant = 'inline',
  ariaLabel,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const styles = ACCENT_STYLES[accent];
  const starterSet = useMemo(() => new Set(starterIds ?? []), [starterIds]);

  const sortedAthletes = useMemo(() => {
    return [...athletes].sort((a, b) => {
      const aStarter = starterSet.has(a.id) ? 1 : 0;
      const bStarter = starterSet.has(b.id) ? 1 : 0;
      if (bStarter !== aStarter) return bStarter - aStarter;
      return b.overall - a.overall;
    });
  }, [athletes, starterSet]);

  const selectedAthlete = useMemo(
    () => athletes.find((a) => a.id === selectedId) ?? sortedAthletes[0],
    [athletes, selectedId, sortedAthletes]
  );

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;

    const updatePosition = () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const menuWidth = Math.min(Math.max(rect.width, 250), vw - 16);
      const maxHeight = Math.min(260, vh - 24);

      let left = rect.left;
      if (left + menuWidth > vw - 8) {
        left = Math.max(8, vw - menuWidth - 8);
      }

      const spaceBelow = vh - rect.bottom - 10;
      const spaceAbove = rect.top - 10;
      const openUpward = spaceBelow < 165 && spaceAbove > spaceBelow;

      if (openUpward) {
        setMenuStyle({
          position: 'fixed',
          left,
          bottom: vh - rect.top + 6,
          width: menuWidth,
          maxHeight: Math.min(maxHeight, spaceAbove),
        });
      } else {
        setMenuStyle({
          position: 'fixed',
          left,
          top: rect.bottom + 6,
          width: menuWidth,
          maxHeight: Math.min(maxHeight, Math.max(140, spaceBelow)),
        });
      }
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleChoose = (athleteId: string) => {
    onSelect(athleteId);
    setOpen(false);
  };

  return (
    <>
      {variant === 'inline' ? (
        <button
          ref={triggerRef}
          type="button"
          aria-label={ariaLabel ?? label}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={`flex w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-left transition ${styles.trigger} ${
            open ? 'ring-1 ring-white/40' : ''
          }`}
        >
          <span className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-extrabold uppercase ${styles.label}`}>
            {icon}
            <span className="max-w-[92px] truncate sm:max-w-[125px]">{label}</span>
          </span>

          <span className="flex min-w-0 items-center gap-1 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {selectedAthlete ? (
              <>
                <span className={`shrink-0 rounded px-1 font-mono-num text-[9px] font-black ${styles.ovrBadge}`}>
                  {selectedAthlete.overall}
                </span>
                <span className="truncate">{selectedAthlete.name}</span>
              </>
            ) : (
              <span className="text-slate-400">Select</span>
            )}
            <ChevronDown
              className={`h-3 w-3 shrink-0 text-slate-300 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </span>
        </button>
      ) : (
        <div className="text-[10px] text-slate-400">
          <span className={`mb-1 block font-bold uppercase ${styles.label}`}>{label}</span>
          <button
            ref={triggerRef}
            type="button"
            aria-label={ariaLabel ?? label}
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold text-white transition ${styles.trigger} ${
              open ? 'ring-1 ring-white/40' : ''
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {selectedAthlete ? (
                <>
                  <span className={`shrink-0 rounded px-1 py-0.5 font-mono-num text-[10px] font-black ${styles.ovrBadge}`}>
                    {selectedAthlete.overall}
                  </span>
                  <span className="truncate font-bold text-white">{selectedAthlete.name}</span>
                  {selectedAthlete.specialAbility && (
                    <span className="hidden truncate text-[9px] text-amber-300 sm:inline">
                      ★ {SPECIAL_ABILITY_META[selectedAthlete.specialAbility].label}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-slate-400">Select Player</span>
              )}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      )}

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[85]" onClick={() => setOpen(false)}>
            <div
              role="listbox"
              aria-label={ariaLabel ?? label}
              style={menuStyle}
              onClick={(e) => e.stopPropagation()}
              className={`flex flex-col overflow-hidden rounded-xl border bg-[#091326]/98 shadow-[0_18px_48px_rgba(0,0,0,0.85)] backdrop-blur-md ${styles.panelBorder}`}
            >
              {/* Compact Dropdown Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-sky-400/20 bg-[#0d1b36] px-2.5 py-1.5">
                <span className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider ${styles.headerText}`}>
                  {icon}
                  <span>{label}</span>
                </span>
                <span className="font-mono-num text-[9px] font-bold text-slate-300">
                  {sortedAthletes.length} Players
                </span>
              </div>

              {/* Smooth Scrollable In-Game Player List */}
              <div className="fm-scroll-pane min-h-0 flex-1 space-y-1 p-1.5">
                {sortedAthletes.map((ath) => {
                  const isSelected = ath.id === selectedAthlete?.id;
                  const isStarter = starterSet.has(ath.id);
                  const hasSecondary = secondaryBadge?.athleteId === ath.id;
                  return (
                    <button
                      key={ath.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleChoose(ath.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left transition ${
                        isSelected
                          ? styles.activeRow
                          : 'border-sky-400/15 bg-[#0e1b35] text-slate-200 hover:border-sky-400/50 hover:bg-[#142547] hover:text-white'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`flex h-6 w-7 shrink-0 items-center justify-center rounded-md font-mono-num text-[11px] font-black ${styles.ovrBadge}`}>
                          {ath.overall}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                              {ath.position}
                            </span>
                            <span className="truncate text-xs font-bold text-white">
                              {ath.name}
                            </span>
                            {isStarter && (
                              <span className="shrink-0 rounded bg-emerald-500/20 px-1 py-0.5 text-[8px] font-black uppercase text-emerald-300">
                                XI
                              </span>
                            )}
                            {hasSecondary && secondaryBadge && (
                              <span className="shrink-0 rounded bg-slate-800 px-1 py-0.5 text-[8px] font-bold uppercase text-slate-300">
                                {secondaryBadge.label}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[9px] text-slate-300">
                            Age {ath.age} · POT {ath.potential}
                            {ath.specialAbility
                              ? ` · ★ ${SPECIAL_ABILITY_META[ath.specialAbility].label}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      {isSelected && (
                        <Check className={`h-4 w-4 shrink-0 ${styles.label}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
