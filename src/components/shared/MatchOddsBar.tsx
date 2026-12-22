import React from 'react';
import type { MatchPrediction } from '../../types/game';

interface MatchOddsBarProps {
  prediction: MatchPrediction;
  compact?: boolean;
  showEdges?: boolean;
  showStrengthBars?: boolean;
  userLabel?: string;
  oppLabel?: string;
}

export const MatchOddsBar: React.FC<MatchOddsBarProps> = ({
  prediction,
  compact = false,
  showEdges = true,
  showStrengthBars = false,
  userLabel = 'Win',
  oppLabel = 'Loss',
}) => {
  const { winPct, drawPct, lossPct, allowDraws, edges } = prediction;

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {/* Percentages Header */}
      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide">
        <span className="font-mono-num text-emerald-300">
          {`${userLabel} ${winPct}%`}
        </span>
        {allowDraws && drawPct > 0 && (
          <span className="font-mono-num text-slate-400">{`Draw ${drawPct}%`}</span>
        )}
        <span className="font-mono-num text-rose-300">
          {`${oppLabel} ${lossPct}%`}
        </span>
      </div>

      {/* Segmented Probability Bar */}
      <div
        className={`flex w-full overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-white/10 ${
          compact ? 'h-1.5' : 'h-2.5'
        }`}
        aria-label={`Win ${winPct}%, ${allowDraws ? `Draw ${drawPct}%, ` : ''}Loss ${lossPct}%`}
      >
        <div
          className="bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-300"
          style={{ width: `${winPct}%` }}
        />
        {allowDraws && drawPct > 0 && (
          <div
            className="bg-slate-500/80 transition-all duration-300"
            style={{ width: `${drawPct}%` }}
          />
        )}
        <div
          className="bg-gradient-to-r from-rose-500 to-rose-400 transition-all duration-300"
          style={{ width: `${lossPct}%` }}
        />
      </div>

      {/* Optional ATT / DEF / CTRL Tale-of-the-Tape comparison */}
      {showStrengthBars && (
        <div className="grid grid-cols-3 gap-1.5 pt-0.5 text-center font-mono-num text-[10px]">
          {[
            { label: 'ATT', u: prediction.userAttack, o: prediction.oppAttack },
            { label: 'DEF', u: prediction.userDefense, o: prediction.oppDefense },
            { label: 'CTRL', u: prediction.userControl, o: prediction.oppControl },
          ].map((row) => {
            const ahead = row.u > row.o;
            const behind = row.u < row.o;
            return (
              <div
                key={row.label}
                className="rounded-lg border border-slate-800/90 bg-slate-950/75 px-2 py-1"
              >
                <p className="text-[9px] font-sans font-bold uppercase text-slate-500">
                  {row.label}
                </p>
                <p className="font-bold">
                  <span className={ahead ? 'text-emerald-300' : behind ? 'text-rose-300' : 'text-white'}>
                    {row.u}
                  </span>
                  <span className="mx-1 text-slate-600">vs</span>
                  <span className="text-slate-300">{row.o}</span>
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Key Edge Chips */}
      {showEdges && edges.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {edges.map((edge) => (
            <span
              key={edge.label}
              className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
                edge.tone === 'positive'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                  : edge.tone === 'negative'
                    ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
                    : 'bg-slate-800/90 text-slate-300 ring-1 ring-white/10'
              }`}
            >
              {edge.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
