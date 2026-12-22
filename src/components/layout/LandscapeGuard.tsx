import React, { useEffect, useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';

/**
 * Enforces Landscape-only gameplay on phones and narrow portrait screens.
 * Attempts native Screen Orientation API lock when entering fullscreen, and displays
 * a clean rotate-to-landscape prompt whenever the viewport is held vertically.
 */
export const LandscapeGuard: React.FC = () => {
  const [isPortrait, setIsPortrait] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerHeight > window.innerWidth;
  });

  useEffect(() => {
    const check = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isPortrait) return null;

  const handleTryLandscapeFullscreen = async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
      if (orient?.lock) {
        await orient.lock('landscape');
      }
    } catch {
      // Some mobile browsers (e.g., iOS Safari) require physical rotation
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#060A14] px-6 text-center text-slate-100"
      role="alertdialog"
      aria-modal="true"
      aria-label="Rotate device to landscape mode"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(14,165,233,0.18),transparent_62%)]" />

      <div className="relative z-10 flex max-w-xs flex-col items-center rounded-3xl border border-sky-400/25 bg-[#0C1426]/95 p-7 shadow-2xl backdrop-blur-xl">
        <div className="relative mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/10">
          <Smartphone className="h-10 w-10 animate-[fmRotatePhone_2.2s_ease-in-out_infinite] text-sky-300" />
          <RotateCw className="absolute -bottom-2 -right-2 h-6 w-6 rounded-full bg-amber-400 p-1 text-slate-950 shadow" />
        </div>

        <p className="text-[11px] font-black uppercase tracking-[0.22em] text-amber-300">
          Landscape Mode Required
        </p>
        <h2 className="mt-1.5 font-display text-2xl font-extrabold uppercase tracking-wide text-white">
          Rotate Your Device
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          Franchise Manager is designed as a widescreen landscape game so every pitch, tactical
          board, and 3D match fits cleanly on one screen with zero scrolling.
        </p>

        <button
          type="button"
          onClick={handleTryLandscapeFullscreen}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-slate-950 shadow-lg shadow-sky-500/25 transition hover:brightness-110"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Fullscreen Landscape</span>
        </button>
      </div>
    </div>
  );
};
