import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Returns true when running on a compact landscape screen (e.g., phone landscape 360–520px tall)
 * so paginated views automatically reduce items-per-page to fit cleanly with ZERO vertical scrolling.
 */
export function useCompactLandscape(): boolean {
  const [compact, setCompact] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerHeight <= 560;
  });

  useEffect(() => {
    const update = () => setCompact(window.innerHeight <= 560);
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return compact;
}

/**
 * Paginates an array cleanly with clamped page index and returns current page items + controls metadata.
 */
export function usePagination<T>(items: T[], pageSize: number) {
  const [page, setPage] = useState(0);
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safePageSize));
  const clampedPage = Math.min(page, totalPages - 1);

  useEffect(() => {
    if (page !== clampedPage) setPage(clampedPage);
  }, [page, clampedPage]);

  const start = clampedPage * safePageSize;
  const pageItems = items.slice(start, start + safePageSize);

  return {
    page: clampedPage,
    totalPages,
    pageItems,
    setPage,
    next: () => setPage((p) => Math.min(totalPages - 1, p + 1)),
    prev: () => setPage((p) => Math.max(0, p - 1)),
    reset: () => setPage(0),
  };
}

interface PagerBarProps {
  page: number;
  totalPages: number;
  onChange: (nextPage: number) => void;
  label?: string;
  compact?: boolean;
}

export const PagerBar: React.FC<PagerBarProps> = ({
  page,
  totalPages,
  onChange,
  label,
  compact = false,
}) => {
  if (totalPages <= 1) return null;

  return (
    <div
      className={`flex shrink-0 items-center justify-center gap-2 ${
        compact ? 'py-0.5' : 'py-1'
      }`}
    >
      <button
        type="button"
        data-sfx="tab"
        disabled={page <= 0}
        onClick={() => onChange(Math.max(0, page - 1))}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:border-sky-400/60 hover:text-white disabled:opacity-35"
        aria-label="Previous page"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
        <span>Prev</span>
      </button>

      <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] font-bold text-slate-300">
        {label && <span className="hidden text-slate-400 sm:inline">{label}</span>}
        <div className="flex items-center gap-1">
          {totalPages <= 7 ? (
            Array.from({ length: totalPages }, (_, idx) => (
              <button
                key={idx}
                type="button"
                data-sfx="tab"
                onClick={() => onChange(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === page
                    ? 'w-5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.65)]'
                    : 'w-2 bg-slate-600 hover:bg-slate-400'
                }`}
                aria-label={`Page ${idx + 1}`}
              />
            ))
          ) : (
            <span className="font-mono-num text-white">
              {page + 1} / {totalPages}
            </span>
          )}
        </div>
        <span className="font-mono-num text-[10px] text-slate-400">
          {page + 1}/{totalPages}
        </span>
      </div>

      <button
        type="button"
        data-sfx="tab"
        disabled={page >= totalPages - 1}
        onClick={() => onChange(Math.min(totalPages - 1, page + 1))}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:border-sky-400/60 hover:text-white disabled:opacity-35"
        aria-label="Next page"
      >
        <span>Next</span>
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
