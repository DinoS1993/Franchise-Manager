import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Camera,
  Flame,
  Megaphone,
  Pause,
  Play,
  Scale,
  Shield,
  SkipForward,
  Swords,
  Ticket,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import { useGame, type ActiveMatchSession } from '../../context/GameContext';
import type { LiveShoutType, MatchEvent, MatchResult, TacticStyle } from '../../types/game';
import { formatCurrency } from '../../utils/format';
import { Match3DScene, type CameraMode } from './Match3DScene';

interface MatchCenterModalProps {
  session: ActiveMatchSession;
  onClose: () => void;
}

type Speed = 1 | 2 | 4;

export const MatchCenterModal: React.FC<MatchCenterModalProps> = ({ session, onClose }) => {
  const { franchise, recalculateLiveMatch, finalizeLiveMatch, setTactic } = useGame();
  const config = getSportConfig(session.sportId);
  const division = franchise?.sports[session.sportId];

  const [match, setMatch] = useState<MatchResult>(session.match);
  const [visibleCount, setVisibleCount] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<Speed>(1);
  const [cameraMode, setCameraMode] = useState<CameraMode>('broadcast');
  const [liveTactic, setLiveTactic] = useState<TacticStyle>(division?.tactic ?? 'balanced');
  const [liveStarterIds, setLiveStarterIds] = useState<string[]>(division?.starterIds ?? []);
  const [attackDelta, setAttackDelta] = useState(0);
  const [defenseDelta, setDefenseDelta] = useState(0);
  const [shoutUsedPeriod, setShoutUsedPeriod] = useState<number>(0);
  const [subsUsed, setSubsUsed] = useState(0);
  const [subsOpen, setSubsOpen] = useState(false);
  const [bannerAlert, setBannerAlert] = useState<string | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const finalizedRef = useRef(session.committed);

  const isReplay = session.mode === 'replay';
  const isFinished = visibleCount >= match.events.length;
  const visibleEvents = useMemo(
    () => match.events.slice(0, visibleCount),
    [match.events, visibleCount]
  );
  const latestEvent = visibleEvents[visibleEvents.length - 1] ?? match.events[0];
  const currentPeriod = latestEvent?.period ?? 1;

  // Slower, dramatic broadcast pacing (1x ≈ 2–2.5 min full match; skip unlocks after Period 1 or Dev Fast Mode)
  const canSkipToEnd =
    isReplay || Boolean(franchise?.devFastMode) || visibleCount >= Math.ceil(match.events.length * 0.5);

  useEffect(() => {
    setMatch(session.match);
    setVisibleCount(1);
    setPlaying(true);
    finalizedRef.current = session.committed;
  }, [session.match.id, session.committed]);

  useEffect(() => {
    if (!playing || isFinished) return;
    const intervalMs = speed === 1 ? 1550 : speed === 2 ? 780 : 340;
    const id = window.setInterval(() => {
      setVisibleCount((prev) => {
        if (prev >= match.events.length) return prev;
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [playing, speed, isFinished, match.events.length]);

  // Flash TV Broadcast Goal / Score Banner
  useEffect(() => {
    if (latestEvent?.type === 'score') {
      const label =
        config.id === 'basketball'
          ? 'BUCKET!'
          : config.id === 'tennis'
            ? 'RUBBER CLINCHED!'
            : config.id === 'volleyball'
              ? 'POINT!'
              : 'GOAL!!';
      setBannerAlert(`${label} ${latestEvent.actorName ?? ''}`);
      const t = window.setTimeout(() => setBannerAlert(null), 1900);
      return () => window.clearTimeout(t);
    }
  }, [latestEvent?.id, latestEvent?.type, latestEvent?.actorName, config.id]);

  // Commit final score to franchise/league/PvP as soon as Full Time arrives
  useEffect(() => {
    if (isFinished && !finalizedRef.current && !isReplay) {
      finalizedRef.current = true;
      finalizeLiveMatch(match);
    }
  }, [isFinished, isReplay, finalizeLiveMatch, match]);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [visibleCount]);

  /**
   * Splice live coaching decision into the remaining events so tactics, shouts, and subs
   * genuinely impact the rest of the match!
   */
  const applyLiveCoachingImpact = (
    nextTactic: TacticStyle,
    nextStarters: string[],
    nextAtt: number,
    nextDef: number,
    calloutText: string
  ) => {
    if (isFinished || isReplay) return;
    const playedSoFar = match.events.slice(0, visibleCount);
    const curHome = latestEvent?.homeScore ?? 0;
    const curAway = latestEvent?.awayScore ?? 0;

    const recalc = recalculateLiveMatch({
      tactic: nextTactic,
      starterIds: nextStarters,
      attackDelta: nextAtt,
      defenseDelta: nextDef,
    });
    if (!recalc) return;

    const tacticEvent: MatchEvent = {
      id: `tac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      clock: latestEvent?.clock ?? 'LIVE',
      period: currentPeriod,
      team: match.userIsHome ? 'home' : 'away',
      type: 'tactic',
      homeScore: curHome,
      awayScore: curAway,
      text: calloutText,
    };

    const remainingFraction = Math.max(1, recalc.events.length - visibleCount);
    const tailTemplate = recalc.events.slice(-remainingFraction);

    // Rebase tail scores cleanly from the live scoreline so there's never a score jump
    let runH = curHome;
    let runA = curAway;
    const rebasedTail: MatchEvent[] = tailTemplate.map((ev) => {
      if (ev.type === 'score' && ev.points) {
        if (ev.team === 'home') runH += ev.points;
        else if (ev.team === 'away') runA += ev.points;
      }
      return {
        ...ev,
        homeScore: runH,
        awayScore: runA,
        text:
          ev.type === 'full_time'
            ? `Full time! Final score: ${match.homeTeamName} ${runH}–${runA} ${match.awayTeamName}.`
            : ev.text,
      };
    });

    const combinedEvents = [...playedSoFar, tacticEvent, ...rebasedTail];
    setMatch({
      ...recalc,
      homeScore: runH,
      awayScore: runA,
      events: combinedEvents,
    });
    setVisibleCount((c) => c + 1);
  };

  const handleTacticSwitch = (next: TacticStyle) => {
    if (next === liveTactic || isFinished || isReplay) return;
    setLiveTactic(next);
    setTactic(session.sportId, next);
    applyLiveCoachingImpact(
      next,
      liveStarterIds,
      attackDelta,
      defenseDelta,
      `TOUCHLINE SWITCH: Manager shifts ${franchise?.club.name ?? 'Club'} to ${next.toUpperCase()} shape!`
    );
  };

  const handleShout = (shout: LiveShoutType) => {
    if (shoutUsedPeriod >= currentPeriod || isFinished || isReplay) return;
    setShoutUsedPeriod(currentPeriod);
    const nextAtt = attackDelta + (shout === 'push_forward' ? 5 : shout === 'calm_control' ? 2 : 0);
    const nextDef = defenseDelta + (shout === 'tighten_up' ? 5 : shout === 'calm_control' ? 2 : 0);
    setAttackDelta(nextAtt);
    setDefenseDelta(nextDef);
    const msg =
      shout === 'push_forward'
        ? 'TOUCHLINE SHOUT: "PUSH FORWARD!" Players surge aggressively into attacking lanes (+ATT)!'
        : shout === 'tighten_up'
          ? 'TOUCHLINE SHOUT: "TIGHTEN UP!" Defensive line locks down compactly (+DEF)!'
          : 'TOUCHLINE SHOUT: "CALM POSSESSION!" Composed tempo stabilizes both ends (+CTRL)!';
    applyLiveCoachingImpact(liveTactic, liveStarterIds, nextAtt, nextDef, msg);
  };

  const handleSubstitution = (outId: string, inId: string) => {
    if (subsUsed >= 3 || isFinished || isReplay || !division) return;
    const outP = division.roster.find((a) => a.id === outId);
    const inP = division.roster.find((a) => a.id === inId);
    if (!outP || !inP) return;

    const nextStarters = liveStarterIds.map((id) => (id === outId ? inId : id));
    const nextAtt = attackDelta + 2;
    const nextDef = defenseDelta + 2;
    setLiveStarterIds(nextStarters);
    setAttackDelta(nextAtt);
    setDefenseDelta(nextDef);
    setSubsUsed((s) => s + 1);
    setSubsOpen(false);
    applyLiveCoachingImpact(
      liveTactic,
      nextStarters,
      nextAtt,
      nextDef,
      `SUBSTITUTION: Fresh legs! ${inP.name} (${inP.overall} OVR) replaces ${outP.name}.`
    );
  };

  const liveHomeScore = isFinished ? match.homeScore : (latestEvent?.homeScore ?? 0);
  const liveAwayScore = isFinished ? match.awayScore : (latestEvent?.awayScore ?? 0);

  const userScore = match.userIsHome ? match.homeScore : match.awayScore;
  const oppScore = match.userIsHome ? match.awayScore : match.homeScore;
  const outcomeLabel =
    userScore > oppScore ? 'VICTORY' : userScore === oppScore ? 'DRAW' : 'DEFEAT';

  const benchPlayers = useMemo(
    () => (division?.roster ?? []).filter((a) => !liveStarterIds.includes(a.id)),
    [division?.roster, liveStarterIds]
  );
  const activeStarters = useMemo(
    () => (division?.roster ?? []).filter((a) => liveStarterIds.includes(a.id)),
    [division?.roster, liveStarterIds]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-2 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="3D Live Broadcast Match Center"
    >
      <div className="flex h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0B101B] shadow-2xl">
        {/* Top Broadcast Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#11192B] px-3.5 py-2">
          <div className="flex items-center gap-2 text-xs">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: config.accentColor }}
            />
            <span className="font-display text-base font-bold uppercase tracking-wider text-white">
              {session.mode === 'pvp' ? 'Online PvP 3D Broadcast' : `${config.name} · S${match.season} R${match.round}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {(['broadcast', 'tactical', 'endzone'] as CameraMode[]).map((cam) => (
              <button
                key={cam}
                type="button"
                onClick={() => setCameraMode(cam)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold capitalize transition ${
                  cameraMode === cam
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                <Camera className="h-3 w-3" />
                <span className="hidden sm:inline">{cam}</span>
              </button>
            ))}
            <button
              id="close-match-modal-btn"
              type="button"
              onClick={onClose}
              className="ml-2 rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close 3D Match Center"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Landscape 2-Pane Body: 3D Arena (Left) + Commentary & Box Score (Right) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1.65fr_1fr]">
          {/* LEFT PANE: Three.js WebGL 3D Stadium + Live Touchline Controls */}
          <div className="relative flex min-h-[260px] flex-col border-b border-slate-800 lg:border-b-0 lg:border-r">
            <div className="relative flex-1 bg-[#090F1D] p-2">
              <Match3DScene
                sportId={match.sportId}
                homeColor={match.homeColor ?? '#0EA5E9'}
                awayColor={match.awayColor ?? '#EF4444'}
                userIsHome={match.userIsHome}
                userTactic={liveTactic}
                cameraMode={cameraMode}
                theme={franchise?.vip.theme ?? 'classic_night'}
                latestEvent={latestEvent}
                isPlaying={playing && !isFinished}
              />

              {/* Floating TV Broadcast Scorebug */}
              <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/88 px-3 py-1.5 shadow-xl backdrop-blur-md">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-3 w-1.5 rounded-full"
                    style={{ backgroundColor: match.homeColor ?? '#0EA5E9' }}
                  />
                  <span className="max-w-[90px] truncate font-display text-sm font-bold uppercase text-white">
                    {match.homeTeamName}
                  </span>
                </div>
                <div className="rounded-lg bg-slate-900 px-2.5 py-0.5 font-mono-num text-lg font-extrabold text-white">
                  {liveHomeScore} – {liveAwayScore}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="max-w-[90px] truncate font-display text-sm font-bold uppercase text-white">
                    {match.awayTeamName}
                  </span>
                  <span
                    className="h-3 w-1.5 rounded-full"
                    style={{ backgroundColor: match.awayColor ?? '#EF4444' }}
                  />
                </div>
                <span className="ml-1 rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-sky-300">
                  {isFinished ? 'FT' : latestEvent?.clock ?? 'LIVE'}
                </span>
              </div>

              {/* Dramatic Goal / Score Broadcast Flash */}
              {bannerAlert && (
                <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center">
                  <div className="rounded-xl border border-amber-400/70 bg-slate-950/92 px-5 py-2 font-display text-2xl font-extrabold uppercase tracking-wider text-amber-300 shadow-2xl">
                    {bannerAlert}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Touchline Manager Deck */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#101829] px-3 py-2">
              {/* Live Tactics */}
              <div className="flex items-center gap-1">
                {([
                  { id: 'attacking', label: 'ATT', icon: Swords },
                  { id: 'balanced', label: 'BAL', icon: Scale },
                  { id: 'defensive', label: 'DEF', icon: Shield },
                ] as const).map((t) => {
                  const Icon = t.icon;
                  const active = liveTactic === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={isFinished || isReplay}
                      onClick={() => handleTacticSwitch(t.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                        active
                          ? 'bg-sky-500 text-slate-950'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white disabled:opacity-40'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Touchline Shouts & Subs */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={shoutUsedPeriod >= currentPeriod || isFinished || isReplay}
                  onClick={() => handleShout('push_forward')}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-35"
                >
                  <Flame className="h-3 w-3" />
                  <span>Push!</span>
                </button>
                <button
                  type="button"
                  disabled={shoutUsedPeriod >= currentPeriod || isFinished || isReplay}
                  onClick={() => handleShout('tighten_up')}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-35"
                >
                  <Megaphone className="h-3 w-3" />
                  <span>Tighten!</span>
                </button>
                <button
                  type="button"
                  disabled={subsUsed >= 3 || benchPlayers.length === 0 || isFinished || isReplay}
                  onClick={() => setSubsOpen((o) => !o)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                >
                  <ArrowLeftRight className="h-3 w-3 text-sky-400" />
                  <span>Subs ({3 - subsUsed})</span>
                </button>
              </div>

              {/* Playback Speed */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isFinished}
                  onClick={() => setPlaying((p) => !p)}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  aria-label="Play or pause broadcast"
                >
                  {playing && !isFinished ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                {([1, 2, 4] as Speed[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className={`rounded-lg px-2 py-1 font-mono-num text-[11px] font-bold ${
                      speed === s ? 'bg-slate-100 text-slate-950' : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
                {!isFinished && (
                  <button
                    id="skip-match-btn"
                    type="button"
                    disabled={!canSkipToEnd}
                    title={canSkipToEnd ? 'Jump to Full Time' : 'Available from Halftime onwards'}
                    onClick={() => {
                      setVisibleCount(match.events.length);
                      setPlaying(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-white disabled:opacity-35"
                  >
                    <SkipForward className="h-3 w-3" />
                    <span>{canSkipToEnd ? 'Skip' : 'HT'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Live Substitution Picker Overlay */}
            {subsOpen && !isFinished && (
              <div className="absolute inset-x-3 bottom-14 z-20 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-white">Bring On Fresh Legs (+2 ATT / +2 DEF)</span>
                  <button type="button" onClick={() => setSubsOpen(false)} className="text-slate-400 hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {benchPlayers.slice(0, 4).map((subIn) => {
                    const lowestStarter = [...activeStarters].sort((a, b) => a.overall - b.overall)[0];
                    if (!lowestStarter) return null;
                    return (
                      <button
                        key={subIn.id}
                        type="button"
                        onClick={() => handleSubstitution(lowestStarter.id, subIn.id)}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2 text-left text-xs hover:border-sky-400"
                      >
                        <div>
                          <p className="font-bold text-emerald-300">IN: {subIn.name} ({subIn.overall})</p>
                          <p className="text-[10px] text-slate-400">OUT: {lowestStarter.name} ({lowestStarter.overall})</p>
                        </div>
                        <ArrowLeftRight className="h-3.5 w-3.5 text-sky-400" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANE: Play-by-Play Commentary + Full-Time Box Score & Financials */}
          <div className="flex min-h-0 flex-col bg-[#0E1525]">
            <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Live Commentary
              </span>
              {isFinished && (
                <span
                  className={`rounded-md px-2 py-0.5 font-display text-xs font-bold tracking-wider ${
                    userScore > oppScore
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : userScore === oppScore
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {outcomeLabel}
                </span>
              )}
            </div>

            <div ref={feedRef} className="flex-1 space-y-1.5 overflow-y-auto p-3">
              {visibleEvents.map((ev) => (
                <div
                  key={ev.id}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-snug ${
                    ev.type === 'score'
                      ? 'border-sky-500/40 bg-sky-950/35 text-white'
                      : ev.type === 'tactic'
                        ? 'border-amber-500/40 bg-amber-950/25 text-amber-200'
                        : 'border-slate-800/80 bg-slate-900/60 text-slate-300'
                  }`}
                >
                  <span className="mt-0.5 shrink-0 rounded bg-slate-950 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-400">
                    {ev.clock}
                  </span>
                  <span className="flex-1">{ev.text}</span>
                </div>
              ))}
            </div>

            {isFinished && (
              <div className="space-y-2.5 border-t border-slate-800 bg-[#0B101B] p-3">
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-1.5">
                    <Users className="mx-auto h-3 w-3 text-slate-400" />
                    <p className="font-mono-num text-xs font-bold text-white">
                      {match.financials.attendance.toLocaleString()}
                    </p>
                    <p className="text-[9px] text-slate-400">Crowd</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-1.5">
                    <Ticket className="mx-auto h-3 w-3 text-emerald-400" />
                    <p className="font-mono-num text-xs font-bold text-emerald-300">
                      +{formatCurrency(match.financials.ticketIncome, true)}
                    </p>
                    <p className="text-[9px] text-slate-400">Tickets</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-1.5">
                    <TrendingUp className="mx-auto h-3 w-3 text-sky-400" />
                    <p className="font-mono-num text-xs font-bold text-slate-200">
                      {match.financials.netProfit >= 0 ? '+' : ''}
                      {formatCurrency(match.financials.netProfit, true)}
                    </p>
                    <p className="text-[9px] text-slate-400">Net Gate</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-1.5">
                    <Award className="mx-auto h-3 w-3 text-amber-400" />
                    <p className="font-mono-num text-xs font-bold text-amber-300">
                      +{match.financials.prestigeDelta}
                    </p>
                    <p className="text-[9px] text-slate-400">Prestige</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                >
                  Continue to Club HQ
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
