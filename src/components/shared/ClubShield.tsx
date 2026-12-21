import React from 'react';

interface ClubShieldProps {
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  size?: 'sm' | 'md' | 'lg';
}

export const ClubShield: React.FC<ClubShieldProps> = ({
  shortCode,
  primaryColor,
  secondaryColor,
  size = 'md',
}) => {
  const dims =
    size === 'sm' ? 'h-9 w-9 text-xs' : size === 'lg' ? 'h-16 w-16 text-xl' : 'h-11 w-11 text-sm';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-xl font-display font-extrabold tracking-wider text-white shadow-sm ${dims}`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${primaryColor} 56%, ${secondaryColor} 56%, ${secondaryColor} 100%)`,
        border: '1.5px solid rgba(255,255,255,0.22)',
      }}
      aria-label={`Club crest ${shortCode}`}
    >
      <span className="rounded bg-slate-950/65 px-1.5 py-0.5 leading-none backdrop-blur-[2px]">
        {shortCode.slice(0, 3).toUpperCase()}
      </span>
    </div>
  );
};
