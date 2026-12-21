import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, FastForward, Pause, Play, SkipForward, Ticket, TrendingUp, Users, X } from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import type { MatchResult } from '../../types/game';
import { formatCurrency } from '../../utils/format';

interface MatchCenterModalProps {
  match: MatchResult;
  onClose: () => void;
}

type Speed = 1 | 2 | 4;

export const MatchCenterModal: React.FC<MatchCenterModalProps> = ({ match, onClose }) => {
  const config = getSportConfig(match.sportId);
  const [visibleCount, setVisibleCount] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<Speed>(2);
  const feedRef = useRef<HTMLDivElement | null>(null);

  const isFinished = visibleCount >= match.events.length;

  useEffect(() => {
    setVisibleCount(1);
    setPlaying(true);
  }, [match.id]);

  useEffect(() => {
    if (!playing || isFinished) return;
    const intervalMs = speed === 1 ? 850 : speed === 2 ? 420 : 180;
    const id = window.setInterval(() => {
      setVisibleCount((prev) => {
        if (prev >= match.events.length) return prev;
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [playing, speed, isFinished, match.events.length]);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [visibleCount]);

  const visibleEvents = useMemo(
    () => match.events.slice(0, visibleCount),
    [match.events, visibleCount]
  );

  const latestEvent = visibleEvents[visibleEvents.length - 1] ?? match.events[0];
  const liveHomeScore = isFinished ? match.homeScore : (latestEvent?.homeScore ?? 0);
  const liveAwayScore = isFinished ? match.awayScore : (latestEvent?.awayScore ?? 0);

  const userScore = match.userIsHome ? match.homeScore : match.awayScore;
  const oppScore = match.userIsHome ? match.awayScore : match.homeScore;
  const outcomeLabel =
    userScore > oppScore ? 'VICTORY' : userScore === oppScore ? 'DRAW' : 'DEFEAT';
  const outcomeClass =
    userScore > oppScore
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : userScore === oppScore
        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
        : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/85 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Live Match Center"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-slate-700/80 bg-[#0E1525] shadow-2xl sm:rounded-2xl">
        {/* Broadcast Scoreboard Header */}
        <div className="relative border-b border-slate-800 bg-[#121C31] px-4 pb-4 pt-3">
          <div
            className="absolute inset-x-0 top-0 h-1"
            style={{ backgroundColor: config.accentColor }}
          />
          <div className="mb-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: config.accentColor }}
              />
              <span className="font-semibold uppercase tracking-wider text-slate-300">
                {config.name} · S{match.season} R{match.round}
              </span>
            </div>
            <button
              id="close-match-modal-btn"
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close Match Center"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="min-w-0 text-right">
              <p className="truncate font-display text-lg font-bold uppercase text-white sm:text-xl">
                {match.homeTeamName}
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                {match.userIsHome ? 'Your Club · Home' : 'Home'}
              </p>
            </div>

            <div className="flex flex-col items-center">
              <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/90 px-4 py-2">
                <span className="font-mono-num text-3xl font-bold text-white">{liveHomeScore}</span>
                <span className="font-mono-num text-lg text-slate-500">–</span>
                <span className="font-mono-num text-3xl font-bold text-white">{liveAwayScore}</span>
              </div>
              <span className="mt-1 font-mono-num text-[11px] font-semibold text-sky-400">
                {isFinished
                  ? match.overtime
                    ? 'FINAL (OT)'
                    : 'FULL TIME'
                  : latestEvent?.clock ?? 'LIVE'}
              </span>
            </div>

            <div className="min-w-0 text-left">
              <p className="truncate font-display text-lg font-bold uppercase text-white sm:text-xl">
                {match.awayTeamName}
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                {!match.userIsHome ? 'Your Club · Away' : 'Away'}
              </p>
            </div>
          </div>

          {/* Playback Controls */}
          <div className="mt-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                disabled={isFinished}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                {playing && !isFinished ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{playing && !isFinished ? 'Pause' : 'Play'}</span>
              </button>
              {([1, 2, 4] as Speed[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`rounded-lg px-2.5 py-1.5 font-mono-num text-xs font-bold transition ${
                    speed === s
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>

            {!isFinished ? (
              <button
                id="skip-match-btn"
                type="button"
                onClick={() => {
                  setVisibleCount(match.events.length);
                  setPlaying(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-white"
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span>Instant Result</span>
              </button>
            ) : (
              <span className={`rounded-lg border px-2.5 py-1 font-display text-sm font-bold tracking-wider ${outcomeClass}`}>
                {outcomeLabel}
              </span>
            )}
          </div>
        </div>

        {/* Play-by-Play Ticker */}
        <div
          ref={feedRef}
          className="flex-1 space-y-2 overflow-y-auto px-4 py-3"
          style={{ minHeight: '210px' }}
        >
          {visibleEvents.map((ev) => {
            const isScore = ev.type === 'score';
            const isBreak = ev.type === 'period_end' || ev.type === 'full_time' || ev.type === 'kickoff';
            return (
              <div
                key={ev.id}
                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                  isScore
                    ? 'border-sky-500/35 bg-sky-950/35 text-slate-100'
                    : isBreak
                      ? 'border-slate-700/70 bg-slate-900/90 text-slate-300'
                      : 'border-slate-800/70 bg-slate-900/50 text-slate-300'
                }`}
              >
                <span className="mt-0.5 shrink-0 rounded bg-slate-950/90 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-400">
                  {ev.clock}
                </span>
                <div className="flex-1">
                  <p className={isScore ? 'font-semibold text-white' : ''}>{ev.text}</p>
                  {isScore && (
                    <p className="mt-0.5 font-mono-num text-[10px] text-slate-400">
                      Score: {ev.homeScore}–{ev.awayScore}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Box Score & Financials (shown upon Full Time) */}
        {isFinished && (
          <div className="space-y-3 border-t border-slate-800 bg-[#0B101B] p-4">
            {/* Period / Set / Rubber Box Score */}
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
              <table className="w-full text-center font-mono-num text-xs">
                <thead>
                  <tr className="text-[10px] uppercase text-slate-400">
                    <th className="py-1 text-left font-sans font-semibold">Team</th>
                    {match.periodScores.map((ps) => (
                      <th key={ps.label} className="px-2 py-1">
                        {ps.label}
                      </th>
                    ))}
                    <th className="px-2 py-1 text-white">TOT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  <tr>
                    <td className="max-w-[120px] truncate py-1.5 text-left font-sans font-semibold text-slate-200">
                      {match.homeTeamName}
                    </td>
                    {match.periodScores.map((ps) => (
                      <td key={`h-${ps.label}`} className="px-2 py-1.5 text-slate-300">
                        {ps.home}
                      </td>
                    ))}
                    <td className="px-2 py-1.5 font-bold text-white">{match.homeScore}</td>
                  </tr>
                  <tr>
                    <td className="max-w-[120px] truncate py-1.5 text-left font-sans font-semibold text-slate-200">
                      {match.awayTeamName}
                    </td>
                    {match.periodScores.map((ps) => (
                      <td key={`a-${ps.label}`} className="px-2 py-1.5 text-slate-300">
                        {ps.away}
                      </td>
                    ))}
                    <td className="px-2 py-1.5 font-bold text-white">{match.awayScore}</td>
                  </tr>
                </tbody>
              </table>
              {config.matchFormat === 'club_tie' && (
                <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-2">
                  {match.periodScores.map((ps) => (
                    <span
                      key={`det-${ps.label}`}
                      className="rounded bg-slate-950 px-2 py-0.5 font-mono-num text-[10px] text-slate-300"
                    >
                      {ps.detail}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Financials & Prestige Strip */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
                <Users className="mx-auto mb-0.5 h-3.5 w-3.5 text-slate-400" />
                <p className="font-mono-num text-xs font-bold text-white">
                  {match.financials.attendance.toLocaleString()}
                </p>
                <p className="text-[10px] text-slate-400">Crowd</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
                <Ticket className="mx-auto mb-0.5 h-3.5 w-3.5 text-emerald-400" />
                <p className="font-mono-num text-xs font-bold text-emerald-300">
                  +{formatCurrency(match.financials.ticketIncome, true)}
                </p>
                <p className="text-[10px] text-slate-400">Tickets</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
                <TrendingUp className="mx-auto mb-0.5 h-3.5 w-3.5 text-sky-400" />
                <p
                  className={`font-mono-num text-xs font-bold ${
                    match.financials.netProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {match.financials.netProfit >= 0 ? '+' : ''}
                  {formatCurrency(match.financials.netProfit, true)}
                </p>
                <p className="text-[10px] text-slate-400">Net Gate</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
                <Award className="mx-auto mb-0.5 h-3.5 w-3.5 text-amber-400" />
                <p className="font-mono-num text-xs font-bold text-amber-300">
                  +{match.financials.prestigeDelta}
                </p>
                <p className="text-[10px] text-slate-400">Prestige</p>
              </div>
            </div>

            {match.topPerformers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                <FastForward className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-semibold text-slate-300">Stars:</span>
                {match.topPerformers.map((tp) => (
                  <span
                    key={`${tp.name}-${tp.team}`}
                    className="rounded-md bg-slate-800/90 px-2 py-0.5 text-slate-200"
                  >
                    {tp.name} ({tp.contribution})
                  </span>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-950 hover:bg-white"
            >
              Return to Club HQ
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
