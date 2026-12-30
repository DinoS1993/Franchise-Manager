import React, { useEffect, useRef, useState } from 'react';

interface RollingNumberProps {
  value: number;
  durationMs?: number;
  format?: (val: number) => string;
  className?: string;
}

/**
 * Smooth requestAnimationFrame cubic ease-out rolling number counter
 * for Cash, Fans/Prestige, Tokens, XP, and PvP ELO updates.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  durationMs = 460,
  format,
  className,
}) => {
  const [display, setDisplay] = useState<number>(value);
  const currentRef = useRef<number>(value);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const startVal = currentRef.current;
    const endVal = Number.isFinite(value) ? value : 0;
    if (Math.abs(endVal - startVal) < 0.001) {
      currentRef.current = endVal;
      setDisplay(endVal);
      return;
    }

    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      currentRef.current = endVal;
      setDisplay(endVal);
      return;
    }

    const startTime = performance.now();
    const duration = Math.max(120, durationMs);

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (endVal - startVal) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        currentRef.current = endVal;
        setDisplay(endVal);
      }
    };

    window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafRef.current);
    };
  }, [value, durationMs]);

  const rounded = Math.round(display);
  return <span className={className}>{format ? format(rounded) : rounded.toLocaleString()}</span>;
};
