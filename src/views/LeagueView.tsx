import React from 'react';
import { Award, Calendar, Crown, History, Play, Sparkles } from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import { computeStandings } from '../engine/league';
import { SportPills } from '../components/shared/SportPills';
import { formatCurrency } from '../utils/format';

export const LeagueView: React.FC = () => {
  const { franchise, setActiveSport, playMatch, advanceSeason, openMatchReplay } = useGame();
  if (!franchise) return null;

  const sportId = franchise.activeSportId;
  const config = getSportConfig(sportId);
  const division = franchise.sports[sportId]!;
  const standings = computeStandings(division);
  const teamMap = new Map(division.teams.map((t) => [t.id, t]));

  const currentRoundFixtures = division.fixtures.filter((f) => f.round === division.currentRound);
  const previousRoundFixtures =
    division.currentRound > 1
      ? division.fixtures.filter((f) => f.round === division.currentRound - 1 && f.played)
      : [];

  const teamCount = division.teams.length;
  const totalRounds = Math.max(1, (teamCount - 1) * 2);

  return (
    <div className="space-y-4">
      <SportPills
        unlockedSports={franchise.unlockedSports}
        activeSportId={sportId}
        onSelect={setActiveSport}
      />

      {/* League Banner */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              Season {division.season} · Division Tier {division.divisionTier} · {teamCount} Clubs · {totalRounds} Rounds
            </p>
            <h2 className="font-display text-2xl font-extrabold uppercase text-white">
              {config.name} League
            </h2>
          </div>

          {!division.pendingSeasonSummary && (
            <button
              type="button"
              onClick={() => playMatch(sportId)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Play R{division.currentRound}/{totalRounds}</span>
            </button>
          )}
        </div>

        {/* Season Complete Rollover Banner */}
        {division.pendingSeasonSummary && (
          <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4">
            <div className="flex items-center gap-2 text-emerald-300">
              <Crown className="h-5 w-5 text-amber-400" />
              <h3 className="font-display text-xl font-bold uppercase">
                Season {division.pendingSeasonSummary.season} Complete!
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-200">
              Champion: <strong>{division.pendingSeasonSummary.championName}</strong> · Your Finish:{' '}
              <strong className="font-mono-num">#{division.pendingSeasonSummary.userRank}</strong> (
              {division.pendingSeasonSummary.userPoints} pts)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg bg-slate-900/90 px-2.5 py-1 font-mono-num font-bold text-emerald-300">
                +{formatCurrency(division.pendingSeasonSummary.prizeMoney, true)} Prize
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900/90 px-2.5 py-1 font-mono-num font-bold text-amber-300">
                <Award className="h-3.5 w-3.5" />+{division.pendingSeasonSummary.prestigeBonus}{' '}
                Prestige
              </span>
              {division.pendingSeasonSummary.userRank <= 2 && (
                <span className="rounded-lg bg-sky-500/20 px-2.5 py-1 font-bold text-sky-300">
                  Promoted to Tier {division.divisionTier + 1}!
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => advanceSeason(sportId)}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Sparkles className="h-4 w-4" />
              <span>Collect Rewards, Develop Squad & Start Season {division.season + 1}</span>
            </button>
          </div>
        )}
      </section>

      {/* Dynamic League Table */}
      <section className="surface-card overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h3 className="font-display text-lg font-bold uppercase text-white">
            {teamCount}-Club Standings
          </h3>
          <span className="text-[11px] text-slate-400">Top 2 promote next season</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800/90 bg-slate-950/60 font-mono-num text-[10px] uppercase text-slate-400">
                <th className="py-2.5 pl-4 pr-2">#</th>
                <th className="py-2.5 font-sans">Club</th>
                <th className="px-2 py-2.5 text-center">P</th>
                <th className="px-2 py-2.5 text-center">W</th>
                <th className="px-2 py-2.5 text-center">D</th>
                <th className="px-2 py-2.5 text-center">L</th>
                <th className="px-2 py-2.5 text-center">Diff</th>
                <th className="py-2.5 pl-2 pr-4 text-right text-white">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {standings.map((row, idx) => {
                const rank = idx + 1;
                return (
                  <tr
                    key={row.teamId}
                    className={
                      row.isUser
                        ? 'bg-sky-500/15 font-semibold text-white'
                        : 'text-slate-300 hover:bg-slate-900/40'
                    }
                  >
                    <td className="py-2.5 pl-4 pr-2 font-mono-num">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                          rank === 1
                            ? 'bg-amber-400/20 text-amber-300'
                            : rank === 2
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {rank}
                      </span>
                    </td>
                    <td className="max-w-[140px] truncate py-2.5">
                      <span className="truncate">{row.teamName}</span>
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-num">{row.played}</td>
                    <td className="px-2 py-2.5 text-center font-mono-num text-emerald-300">
                      {row.won}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-num text-slate-400">
                      {row.drawn}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-num text-rose-300">
                      {row.lost}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono-num">
                      {row.diff > 0 ? `+${row.diff}` : row.diff}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right font-mono-num text-sm font-bold text-white">
                      {row.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Current Round Fixtures */}
      <section className="surface-card rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-sky-400" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Round {division.currentRound} Fixtures
            </h3>
          </div>
          {division.lastMatchResult && (
            <button
              type="button"
              onClick={() => openMatchReplay(division.lastMatchResult!)}
              className="text-xs font-semibold text-sky-400 hover:text-sky-300"
            >
              Replay Last Match
            </button>
          )}
        </div>

        <div className="space-y-2">
          {currentRoundFixtures.map((fix) => {
            const h = teamMap.get(fix.homeTeamId);
            const a = teamMap.get(fix.awayTeamId);
            const involvesUser = h?.isUser || a?.isUser;
            return (
              <div
                key={fix.id}
                className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                  involvesUser
                    ? 'border-sky-500/40 bg-sky-950/30 font-semibold text-white'
                    : 'border-slate-800/80 bg-slate-950/50 text-slate-300'
                }`}
              >
                <span className="truncate text-right">{h?.name}</span>
                <span className="rounded bg-slate-900 px-2 py-0.5 font-mono-num text-[11px] font-bold text-slate-200">
                  {fix.played ? `${fix.homeScore}–${fix.awayScore}` : 'vs'}
                </span>
                <span className="truncate text-left">{a?.name}</span>
              </div>
            );
          })}
        </div>

        {previousRoundFixtures.length > 0 && (
          <div className="mt-4 border-t border-slate-800 pt-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Round {division.currentRound - 1} Results
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {previousRoundFixtures.map((fix) => {
                const h = teamMap.get(fix.homeTeamId);
                const a = teamMap.get(fix.awayTeamId);
                return (
                  <div
                    key={fix.id}
                    className="flex items-center justify-between rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-400"
                  >
                    <span className="truncate">{h?.shortCode}</span>
                    <span className="font-mono-num font-bold text-slate-200">
                      {fix.homeScore}–{fix.awayScore}
                    </span>
                    <span className="truncate">{a?.shortCode}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Season History Archive */}
      {division.history.length > 0 && (
        <section className="surface-card rounded-2xl p-4">
          <div className="mb-2.5 flex items-center gap-1.5">
            <History className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-lg font-bold uppercase text-white">Club Honours</h3>
          </div>
          <div className="space-y-2">
            {division.history.map((entry) => (
              <div
                key={`${entry.sportId}-s${entry.season}`}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    Season {entry.season} · Finished #{entry.userRank} ({entry.userPoints} pts)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Champion: {entry.championName} · Star: {entry.topScorerOrMvp}
                  </p>
                </div>
                <span className="font-mono-num text-xs font-bold text-emerald-300">
                  +{formatCurrency(entry.prizeMoney, true)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
