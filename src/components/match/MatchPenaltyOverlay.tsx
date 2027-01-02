import React from 'react';
import {
  AlertTriangle,
  Clock,
  Flame,
  HeartPulse,
  ShieldAlert,
  Waves,
} from 'lucide-react';
import type { MatchEvent, SportId } from '../../types/game';

interface MatchPenaltyOverlayProps {
  sportId: SportId;
  event: MatchEvent;
  teamName: string;
  teamColor: string;
}

export interface PenaltyVisualSpec {
  badge: string;
  title: string;
  subtitle: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  visualType:
    | 'yellow_card'
    | 'red_card'
    | 'flagrant_foul'
    | 'technical_foul'
    | 'hockey_minor'
    | 'hockey_major'
    | 'handball_2min'
    | 'water_polo_excl'
    | 'tennis_code'
    | 'medical_knock'
    | 'derby_hype';
}

/**
 * Pure mapper returning sport-authentic penalty animation styling & copy for all 8 sports.
 */
export function resolvePenaltyVisualSpec(
  sportId: SportId,
  event: MatchEvent
): PenaltyVisualSpec | null {
  if (event.type !== 'drama') return null;

  if (event.dramaKind === 'knock') {
    return {
      badge: 'MEDICAL ALERT',
      title: 'INJURY KNOCK',
      subtitle: 'Trainer called · Fresh substitution recommended',
      accentBg: 'from-rose-950/95 via-slate-950/95 to-rose-950/90',
      accentBorder: 'border-rose-400/80',
      accentText: 'text-rose-200',
      visualType: 'medical_knock',
    };
  }

  if (event.dramaKind === 'derby') {
    return {
      badge: 'HEATED DERBY',
      title: 'ELECTRIC ATMOSPHERE',
      subtitle: '+18% Matchday Gate Receipts · High-Intensity Clash',
      accentBg: 'from-amber-950/95 via-slate-950/95 to-rose-950/90',
      accentBorder: 'border-amber-400/80',
      accentText: 'text-amber-200',
      visualType: 'derby_hype',
    };
  }

  const isSevere = event.dramaKind === 'red_card';

  switch (sportId) {
    case 'basketball':
      return isSevere
        ? {
            badge: 'FLAGRANT FOUL 2',
            title: 'FLAGRANT FOUL!',
            subtitle: '2 Free Throws & Possession · Player Ejected',
            accentBg: 'from-red-950/95 via-orange-950/95 to-slate-950/95',
            accentBorder: 'border-red-400/85',
            accentText: 'text-red-200',
            visualType: 'flagrant_foul',
          }
        : {
            badge: 'OFFICIAL CALL',
            title: 'TECHNICAL FOUL!',
            subtitle: 'Bonus Free Throw Awarded · Bench Warning',
            accentBg: 'from-amber-950/95 via-slate-950/95 to-orange-950/90',
            accentBorder: 'border-amber-400/80',
            accentText: 'text-amber-200',
            visualType: 'technical_foul',
          };

    case 'ice_hockey':
      return isSevere
        ? {
            badge: 'GAME MISCONDUCT',
            title: '5-MIN MAJOR PENALTY!',
            subtitle: 'Extended Power Play · Sent to Penalty Box',
            accentBg: 'from-rose-950/95 via-slate-950/95 to-red-950/95',
            accentBorder: 'border-rose-400/85',
            accentText: 'text-rose-200',
            visualType: 'hockey_major',
          }
        : {
            badge: 'SIN BIN · 2:00',
            title: '2-MIN PENALTY BOX!',
            subtitle: 'Roughing Minor · Opponent Power Play',
            accentBg: 'from-amber-950/95 via-slate-950/95 to-sky-950/90',
            accentBorder: 'border-amber-400/80',
            accentText: 'text-amber-200',
            visualType: 'hockey_minor',
          };

    case 'handball':
      return isSevere
        ? {
            badge: 'DIRECT DISQUALIFICATION',
            title: 'RED CARD!',
            subtitle: 'Disqualified from Match · 2-Min Team Shorthanded',
            accentBg: 'from-rose-950/95 via-slate-950/95 to-red-950/95',
            accentBorder: 'border-rose-400/85',
            accentText: 'text-rose-200',
            visualType: 'red_card',
          }
        : {
            badge: "2' BENCH EXCLUSION",
            title: '2-MIN SUSPENSION!',
            subtitle: 'Two-Finger Referee Signal · 6v5 Power Play',
            accentBg: 'from-amber-950/95 via-slate-950/95 to-amber-900/90',
            accentBorder: 'border-amber-400/80',
            accentText: 'text-amber-200',
            visualType: 'handball_2min',
          };

    case 'water_polo':
      return isSevere
        ? {
            badge: 'BRUTALITY CALL',
            title: 'RED CARD · EJECTED!',
            subtitle: '5-Meter Penalty Throw · 4-Min Man-Down',
            accentBg: 'from-rose-950/95 via-slate-950/95 to-cyan-950/90',
            accentBorder: 'border-rose-400/85',
            accentText: 'text-rose-200',
            visualType: 'red_card',
          }
        : {
            badge: 'POOL EXCLUSION · 20s',
            title: 'EXCLUSION FOUL!',
            subtitle: 'Sent to Re-Entry Corner · 6-on-5 Man-Up',
            accentBg: 'from-cyan-950/95 via-slate-950/95 to-amber-950/90',
            accentBorder: 'border-cyan-400/80',
            accentText: 'text-cyan-200',
            visualType: 'water_polo_excl',
          };

    case 'volleyball':
      return isSevere
        ? {
            badge: 'REFEREE SANCTION',
            title: 'RED CARD · POINT PENALTY!',
            subtitle: 'Opponent Awarded Free Point & Serve',
            accentBg: 'from-rose-950/95 via-slate-950/95 to-red-950/95',
            accentBorder: 'border-rose-400/85',
            accentText: 'text-rose-200',
            visualType: 'red_card',
          }
        : {
            badge: 'FIRST REFEREE',
            title: 'YELLOW WARNING CARD!',
            subtitle: 'Official Net Conduct Caution Issued',
            accentBg: 'from-yellow-950/95 via-slate-950/95 to-amber-950/90',
            accentBorder: 'border-yellow-400/80',
            accentText: 'text-yellow-200',
            visualType: 'yellow_card',
          };

    case 'tennis':
      return isSevere
        ? {
            badge: 'CHAIR UMPIRE',
            title: 'CODE VIOLATION · POINT PENALTY!',
            subtitle: 'Point Awarded to Opponent',
            accentBg: 'from-rose-950/95 via-slate-950/95 to-red-950/95',
            accentBorder: 'border-rose-400/85',
            accentText: 'text-rose-200',
            visualType: 'tennis_code',
          }
        : {
            badge: 'CHAIR UMPIRE',
            title: 'CODE VIOLATION · WARNING!',
            subtitle: 'Official Racket Abuse Warning',
            accentBg: 'from-amber-950/95 via-slate-950/95 to-yellow-950/90',
            accentBorder: 'border-amber-400/80',
            accentText: 'text-amber-200',
            visualType: 'tennis_code',
          };

    default:
      return isSevere
        ? {
            badge: 'MATCH OFFICIAL',
            title: 'RED CARD!',
            subtitle: 'Sent Off! Down to 10 Players',
            accentBg: 'from-rose-950/95 via-slate-950/95 to-red-950/95',
            accentBorder: 'border-rose-400/85',
            accentText: 'text-rose-200',
            visualType: 'red_card',
          }
        : {
            badge: 'MATCH OFFICIAL',
            title: 'YELLOW CARD!',
            subtitle: 'Booked for Late Tactical Challenge',
            accentBg: 'from-yellow-950/95 via-slate-950/95 to-amber-950/90',
            accentBorder: 'border-yellow-400/80',
            accentText: 'text-yellow-200',
            visualType: 'yellow_card',
          };
  }
}

export const MatchPenaltyOverlay: React.FC<MatchPenaltyOverlayProps> = ({
  sportId,
  event,
  teamName,
  teamColor,
}) => {
  const spec = resolvePenaltyVisualSpec(sportId, event);
  if (!spec) return null;

  const isSevere =
    spec.visualType === 'red_card' ||
    spec.visualType === 'flagrant_foul' ||
    spec.visualType === 'hockey_major' ||
    spec.visualType === 'medical_knock';

  return (
    <div
      key={event.id}
      className={`animate-penalty-banner pointer-events-none relative flex w-fit max-w-[270px] items-center gap-2.5 overflow-hidden rounded-xl border bg-gradient-to-r px-3 py-2 shadow-[0_12px_30px_rgba(0,0,0,0.78)] sm:max-w-[330px] ${spec.accentBg} ${spec.accentBorder} ${
        isSevere ? 'ring-1 ring-rose-400/55' : ''
      }`}
    >
      {/* Subtle pulsing edge accent for severe calls (never covers pitch) */}
      {isSevere && (
        <div className="animate-siren-flash pointer-events-none absolute inset-0 rounded-xl border-2 border-rose-400/70" />
      )}

      {/* Left: Compact Sport-Specific Animated Visual Graphic */}
      <div className="relative flex h-10 w-9 shrink-0 items-center justify-center">
        <span
          className={`animate-whistle-ripple absolute h-8 w-8 rounded-full border-2 ${
            isSevere ? 'border-rose-400/70' : 'border-amber-300/70'
          }`}
        />

        {spec.visualType === 'yellow_card' && (
          <div className="animate-penalty-card relative h-9 w-6 rounded border border-yellow-100/90 bg-gradient-to-br from-yellow-300 via-yellow-400 to-amber-500 shadow-[0_0_16px_rgba(250,204,21,0.75)]">
            <div className="absolute inset-x-1 top-1 h-0.5 rounded-full bg-white/50" />
          </div>
        )}

        {spec.visualType === 'red_card' && (
          <div className="animate-penalty-card relative h-9 w-6 rounded border border-rose-200/90 bg-gradient-to-br from-rose-500 via-red-600 to-rose-800 shadow-[0_0_18px_rgba(244,63,94,0.85)]">
            <div className="absolute inset-x-1 top-1 h-0.5 rounded-full bg-white/45" />
          </div>
        )}

        {(spec.visualType === 'flagrant_foul' || spec.visualType === 'technical_foul') && (
          <div
            className={`animate-penalty-card flex h-9 w-9 flex-col items-center justify-center rounded-lg border shadow-lg ${
              spec.visualType === 'flagrant_foul'
                ? 'border-red-300 bg-gradient-to-br from-red-600 to-orange-600 text-white shadow-[0_0_16px_rgba(239,68,68,0.8)]'
                : 'border-amber-200 bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.75)]'
            }`}
          >
            {spec.visualType === 'flagrant_foul' ? (
              <>
                <ShieldAlert className="h-4 w-4" />
                <span className="font-mono-num text-[7.5px] font-black leading-none">F2</span>
              </>
            ) : (
              <span className="font-display text-xl font-black leading-none">T</span>
            )}
          </div>
        )}

        {(spec.visualType === 'hockey_minor' || spec.visualType === 'hockey_major') && (
          <div
            className={`animate-penalty-card flex h-9 w-9 flex-col items-center justify-center rounded-lg border font-mono-num font-black shadow-lg ${
              spec.visualType === 'hockey_major'
                ? 'border-rose-300 bg-gradient-to-br from-rose-600 to-red-800 text-white shadow-[0_0_16px_rgba(244,63,94,0.8)]'
                : 'border-amber-200 bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.7)]'
            }`}
          >
            <Clock className="h-3 w-3" />
            <span className="text-[9px] leading-tight">
              {spec.visualType === 'hockey_major' ? '5:00' : '2:00'}
            </span>
          </div>
        )}

        {spec.visualType === 'handball_2min' && (
          <div className="animate-penalty-card flex h-9 w-9 flex-col items-center justify-center rounded-lg border border-amber-200 bg-gradient-to-br from-amber-400 to-orange-500 font-display text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.75)]">
            <span className="text-base font-black leading-none">2&apos;</span>
            <span className="text-[6.5px] font-extrabold uppercase tracking-wider">SUSP</span>
          </div>
        )}

        {spec.visualType === 'water_polo_excl' && (
          <div className="animate-penalty-card flex h-9 w-9 flex-col items-center justify-center rounded-lg border border-cyan-200 bg-gradient-to-br from-cyan-400 to-sky-600 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.75)]">
            <Waves className="h-3.5 w-3.5" />
            <span className="font-mono-num text-[8.5px] font-black leading-none">20s</span>
          </div>
        )}

        {spec.visualType === 'tennis_code' && (
          <div
            className={`animate-penalty-card flex h-9 w-9 flex-col items-center justify-center rounded-lg border shadow-lg ${
              event.dramaKind === 'red_card'
                ? 'border-rose-200 bg-gradient-to-br from-rose-600 to-red-800 text-white'
                : 'border-amber-200 bg-gradient-to-br from-yellow-400 to-amber-500 text-slate-950'
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
            <span className="text-[6.5px] font-black uppercase">CODE</span>
          </div>
        )}

        {spec.visualType === 'medical_knock' && (
          <div className="animate-penalty-card flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-gradient-to-br from-rose-500 to-red-700 text-white shadow-[0_0_16px_rgba(244,63,94,0.85)]">
            <HeartPulse className="h-5 w-5 animate-pulse" />
          </div>
        )}

        {spec.visualType === 'derby_hype' && (
          <div className="animate-penalty-card flex h-9 w-9 items-center justify-center rounded-lg border border-amber-200 bg-gradient-to-br from-amber-400 via-orange-500 to-rose-600 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.85)]">
            <Flame className="h-5 w-5" />
          </div>
        )}
      </div>

      {/* Right: Broadcast Text Stack */}
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full ring-1 ring-white/40"
            style={{ backgroundColor: teamColor }}
          />
          <span className="truncate text-[8.5px] font-extrabold uppercase tracking-wider text-slate-300 sm:text-[9px]">
            {`${spec.badge} · ${event.clock}`}
          </span>
        </div>
        <h4
          className={`truncate font-display text-sm font-black uppercase leading-tight tracking-wide sm:text-base ${spec.accentText}`}
        >
          {spec.title}
        </h4>
        {event.actorName && (
          <p className="truncate text-[10.5px] font-extrabold leading-tight text-white sm:text-[11px]">
            {`${event.actorName} (${teamName})`}
          </p>
        )}
        <p className="truncate text-[9px] font-medium leading-tight text-slate-300">
          {spec.subtitle}
        </p>
      </div>
    </div>
  );
};
