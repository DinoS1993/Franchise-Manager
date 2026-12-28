import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  BarChart3,
  Box,
  Camera,
  Clock,
  Flame,
  Maximize2,
  Megaphone,
  Minimize2,
  Pause,
  Play,
  Scale,
  Shield,
  SkipForward,
  Star,
  Swords,
  Ticket,
  TrendingUp,
  Trophy,
  Tv,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import { useGame, type ActiveMatchSession } from '../../context/GameContext';
import { getResolvedClubKits } from '../../engine/kitDesigner';
import { computeLiveWinProbability, predictMatchProbability } from '../../engine/matchSimulator';
import { SPORT_FORMATIONS, SPORT_SUB_RULES } from '../../engine/tactics';
import { TEAM_TALK_OPTIONS, type TeamTalkOption } from '../../engine/fmSystems';
import {
  resolveMatchEventSound,
  soundEngine,
  type SoundEffectId,
} from '../../services/soundEngine';
import { registerBackHandler, subscribeAppVisibility } from '../../services/nativeLifecycle';
import type { LiveShoutType, MatchEvent, MatchResult, TacticStyle } from '../../types/game';
import { formatCurrency } from '../../utils/format';
import { preloadCustomArena } from '../../three/customArenaLoader';
import { Match3DScene, type CameraMode } from './Match3DScene';
import { MatchBroadcastView } from './MatchBroadcastView';
import { MatchPenaltyOverlay } from './MatchPenaltyOverlay';

interface MatchCenterModalProps {
  session: ActiveMatchSession;
  onClose: () => void;
}

type Speed = 0.5 | 1 | 2 | 4;
type MatchVisualEngine = 'broadcast' | '3d';

const SPEED_INTERVAL_MS: Record<Speed, number> = {
  0.5: 6200,
  1: 4200,
  2: 1800,
  4: 650,
};

export const MatchCenterModal: React.FC<MatchCenterModalProps> = ({ session, onClose }) => {
  const {
    franchise,
    recalculateLiveMatch,
    finalizeLiveMatch,
    updateDetailedTactics,
  } = useGame();
  const config = getSportConfig(session.sportId);
  const division = franchise?.sports[session.sportId] ?? session.previewDivision;
  const subRules = SPORT_SUB_RULES[session.sportId];
  const formations = SPORT_FORMATIONS[session.sportId];

  useEffect(() => {
    preloadCustomArena(session.sportId);
  }, [session.sportId]);

  const isReplay = session.mode === 'replay';

  const [match, setMatch] = useState<MatchResult>(session.match);
  const [visibleCount, setVisibleCount] = useState(1);
  // Wait for pre-match team talk before kicking off live matches!
  const [playing, setPlaying] = useState(isReplay);
  const [speed, setSpeed] = useState<Speed>(1);
  const [highlightsOnly, setHighlightsOnly] = useState<boolean>(false);
  const [visualEngine, setVisualEngineState] = useState<MatchVisualEngine>(() => {
    if (session.force3D) return '3d';
    try {
      const saved = localStorage.getItem('fm_match_visual_engine');
      return saved === '3d' ? '3d' : 'broadcast';
    } catch {
      return 'broadcast';
    }
  });
  const setVisualEngine = (next: MatchVisualEngine) => {
    setVisualEngineState(next);
    try {
      localStorage.setItem('fm_match_visual_engine', next);
    } catch {
      // ignore storage quota
    }
  };
  const [cameraMode, setCameraMode] = useState<CameraMode>('broadcast');
  const [cameraZoom, setCameraZoom] = useState<number>(1);
  const [expandedPitch, setExpandedPitch] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 1024 && window.innerHeight <= 540
  );
  const [liveTactic, setLiveTactic] = useState<TacticStyle>(division?.tactic ?? 'balanced');
  const [liveFormation, setLiveFormation] = useState<string>(
    division?.detailedTactics?.formation ?? formations[0]?.id ?? 'default'
  );
  const [liveStarterIds, setLiveStarterIds] = useState<string[]>(division?.starterIds ?? []);
  const [subbedOutIds, setSubbedOutIds] = useState<string[]>([]);
  const [attackDelta, setAttackDelta] = useState(0);
  const [defenseDelta, setDefenseDelta] = useState(0);
  const [shoutUsedPeriod, setShoutUsedPeriod] = useState<number>(0);
  const [activeShout, setActiveShout] = useState<LiveShoutType | null>(null);
  const [subsUsed, setSubsUsed] = useState(0);
  const [timeoutsUsed, setTimeoutsUsed] = useState(0);
  const [subsOpen, setSubsOpen] = useState(false);
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const [teamTalkDone, setTeamTalkDone] = useState(isReplay);
  const [periodBreakPrompt, setPeriodBreakPrompt] = useState<string | null>(null);
  const [bannerAlert, setBannerAlert] = useState<string | null>(null);
  const [activePenaltyEvent, setActivePenaltyEvent] = useState<MatchEvent | null>(null);
  const [knockedStarterId, setKnockedStarterId] = useState<string | null>(null);
  const [rightPaneTab, setRightPaneTab] = useState<'commentary' | 'stats'>('commentary');
  const [audioMuted, setAudioMuted] = useState<boolean>(() => soundEngine.getSettings().muted);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const finalizedRef = useRef(session.committed);
  const wasPlayingBeforeSubsRef = useRef(false);
  const wasPlayingBeforeBgRef = useRef(false);
  const handledPeriodBreakIdRef = useRef<string>('');
  const lastPlayedEventIdRef = useRef<string>('');
  const playedVictoryRef = useRef<boolean>(false);
  const speedRef = useRef<Speed>(speed);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    return soundEngine.subscribe((settings) => {
      setAudioMuted(settings.muted);
    });
  }, []);

  // Auto-pause live match cleanly when Android app is backgrounded; resume on return
  useEffect(() => {
    return subscribeAppVisibility((isActive) => {
      if (!isActive) {
        setPlaying((prev) => {
          wasPlayingBeforeBgRef.current = prev;
          return false;
        });
      } else if (wasPlayingBeforeBgRef.current) {
        wasPlayingBeforeBgRef.current = false;
        setPlaying(true);
      }
    });
  }, []);

  // Hardware Back closes Subs drawer first, then commentary drawer if open
  useEffect(() => {
    return registerBackHandler(() => {
      if (subsOpen) {
        setSubsOpen(false);
        return true;
      }
      return false;
    });
  }, [subsOpen]);

  const isFinished = visibleCount >= match.events.length;
  const visibleEvents = useMemo(
    () => match.events.slice(0, visibleCount),
    [match.events, visibleCount]
  );
  const latestEvent = visibleEvents[visibleEvents.length - 1] ?? match.events[0];
  const currentPeriod = latestEvent?.period ?? 1;
  const progressPct = Math.min(100, Math.round((visibleCount / Math.max(1, match.events.length)) * 100));

  const canSkipToEnd =
    isReplay || Boolean(franchise?.devFastMode) || visibleCount >= Math.ceil(match.events.length * 0.5);

  const subsRemaining =
    subRules.maxSubs === null ? null : Math.max(0, subRules.maxSubs - subsUsed);
  const canSubMore =
    !isFinished &&
    !isReplay &&
    (subRules.maxSubs === null || subsUsed < subRules.maxSubs) &&
    subRules.maxSubs !== 0;

  const initSessionIdRef = useRef<string>(session.match.id);
  useEffect(() => {
    if (initSessionIdRef.current === session.match.id) return;
    initSessionIdRef.current = session.match.id;
    setMatch(session.match);
    setVisibleCount(1);
    setPlaying(session.mode === 'replay');
    setTeamTalkDone(session.mode === 'replay');
    if (session.force3D) {
      setVisualEngineState('3d');
    }
    setPeriodBreakPrompt(null);
    setKnockedStarterId(null);
    handledPeriodBreakIdRef.current = '';
    lastPlayedEventIdRef.current = '';
    playedVictoryRef.current = false;
    finalizedRef.current = session.committed;
  }, [session.match, session.mode, session.committed, session.force3D]);

  // Manage live ambient stadium crowd bed during active match playback
  useEffect(() => {
    if (playing && !isFinished) {
      soundEngine.startMatchAmbience(Boolean(match.isDerby));
    } else {
      soundEngine.stopMatchAmbience();
    }
    return () => {
      soundEngine.stopMatchAmbience();
    };
  }, [playing, isFinished, match.isDerby]);

  // Play sport-specific match SFX synced to each live event (goals, baskets, cards, injuries, whistles, saves)
  useEffect(() => {
    if (!latestEvent) return;
    // Wait for manager to kick off before firing the opening kickoff whistle
    if (!playing && !isReplay && visibleCount === 1 && latestEvent.type === 'kickoff') {
      return;
    }
    if (lastPlayedEventIdRef.current === latestEvent.id) return;
    lastPlayedEventIdRef.current = latestEvent.id;

    const soundId = resolveMatchEventSound(latestEvent, config.id, match.userIsHome);
    if (!soundId) return;

    if (latestEvent.type === 'score' || latestEvent.type === 'defense') {
      const impactDelayMs = speedRef.current <= 1 ? 1550 : 200;
      const timer = window.setTimeout(() => {
        soundEngine.play(soundId);
      }, impactDelayMs);
      return () => window.clearTimeout(timer);
    }

    soundEngine.play(soundId);
  }, [latestEvent, playing, isReplay, visibleCount, config.id, match.userIsHome]);

  // Full-time victory fanfare right after the final whistle/buzzer
  useEffect(() => {
    if (!isFinished || playedVictoryRef.current) return;
    playedVictoryRef.current = true;
    const finalUser = match.userIsHome ? match.homeScore : match.awayScore;
    const finalOpp = match.userIsHome ? match.awayScore : match.homeScore;
    if (finalUser > finalOpp) {
      const timer = window.setTimeout(() => {
        soundEngine.play('victory_fanfare');
      }, 550);
      return () => window.clearTimeout(timer);
    }
  }, [isFinished, match.userIsHome, match.homeScore, match.awayScore]);

  useEffect(() => {
    if (!playing || isFinished) return;
    const currentEv = match.events[Math.max(0, visibleCount - 1)];
    const isRoutineEvent =
      highlightsOnly &&
      currentEv &&
      currentEv.type !== 'score' &&
      currentEv.type !== 'defense' &&
      currentEv.type !== 'drama' &&
      currentEv.type !== 'period_end' &&
      currentEv.type !== 'full_time';
    const intervalMs = isRoutineEvent ? 220 : SPEED_INTERVAL_MS[speed];
    const id = window.setTimeout(() => {
      setVisibleCount((prev) => (prev >= match.events.length ? prev : prev + 1));
    }, intervalMs);
    return () => window.clearTimeout(id);
  }, [playing, speed, highlightsOnly, isFinished, visibleCount, match.events]);

  // Auto-pause at Half-Time / Period Breaks so the manager can adjust tactics & bring on subs
  useEffect(() => {
    if (
      !isReplay &&
      !isFinished &&
      latestEvent?.type === 'period_end' &&
      latestEvent.id !== handledPeriodBreakIdRef.current
    ) {
      handledPeriodBreakIdRef.current = latestEvent.id;
      setPlaying(false);
      setPeriodBreakPrompt(
        latestEvent.clock === 'HT'
          ? 'HALF-TIME BREAK — Adjust tactics or make substitutions before 2nd Half kickoff'
          : `${latestEvent.clock.toUpperCase()} — Review lineup & tactics before the next period`
      );
    }
  }, [latestEvent?.id, latestEvent?.type, latestEvent?.clock, isReplay, isFinished]);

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
      const impactDelayMs = speed <= 1 ? 1550 : 200;
      const showTimer = window.setTimeout(() => {
        setBannerAlert(`${label} ${latestEvent.actorName ?? ''}`);
      }, impactDelayMs);
      const clearTimer = window.setTimeout(() => setBannerAlert(null), impactDelayMs + 2200);
      return () => {
        window.clearTimeout(showTimer);
        window.clearTimeout(clearTimer);
      };
    }
    if (latestEvent?.type === 'drama') {
      if (latestEvent.dramaKind === 'knock' && latestEvent.injuredAthleteId) {
        setKnockedStarterId(latestEvent.injuredAthleteId);
      }
      setActivePenaltyEvent(latestEvent);
      const alertText =
        latestEvent.dramaKind === 'knock'
          ? `MEDICAL KNOCK · ${latestEvent.actorName ?? 'Starter'} — Sub Recommended!`
          : latestEvent.dramaKind === 'red_card'
            ? `RED CARD! ${latestEvent.actorName ?? 'Player'} — Sent Off!`
            : latestEvent.dramaKind === 'card'
              ? `YELLOW CARD · ${latestEvent.actorName ?? 'Booking'}`
              : latestEvent.dramaKind === 'derby'
                ? 'HEATED DERBY · +18% GATE RECEIPTS'
                : `MATCH DRAMA · ${latestEvent.actorName ?? 'Foul / Booking'}`;
      setBannerAlert(alertText);
      const clearTimer = window.setTimeout(() => {
        setBannerAlert(null);
        setActivePenaltyEvent(null);
      }, 2900);
      return () => window.clearTimeout(clearTimer);
    }
    if (latestEvent?.type === 'defense' && speed <= 1) {
      const showTimer = window.setTimeout(() => {
        setBannerAlert(`BIG SAVE / STOP · ${latestEvent.actorName ?? ''}`);
      }, 1550);
      const clearTimer = window.setTimeout(() => setBannerAlert(null), 3400);
      return () => {
        window.clearTimeout(showTimer);
        window.clearTimeout(clearTimer);
      };
    }
  }, [
    latestEvent?.id,
    latestEvent?.type,
    latestEvent?.dramaKind,
    latestEvent?.injuredAthleteId,
    latestEvent?.actorName,
    config.id,
    speed,
  ]);

  useEffect(() => {
    if (isFinished && !finalizedRef.current && !isReplay) {
      finalizedRef.current = true;
      setPeriodBreakPrompt(null);
      finalizeLiveMatch(match);
    }
  }, [isFinished, isReplay, finalizeLiveMatch, match]);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [visibleCount]);

  const applyLiveCoachingImpact = (
    nextTactic: TacticStyle,
    nextStarters: string[],
    nextAtt: number,
    nextDef: number,
    calloutText: string,
    nextFormation: string = liveFormation,
    overrideSound?: SoundEffectId
  ) => {
    if (isFinished || isReplay) return;
    const playedSoFar = match.events.slice(0, visibleCount);
    const curHome = latestEvent?.homeScore ?? 0;
    const curAway = latestEvent?.awayScore ?? 0;

    const recalc = recalculateLiveMatch({
      tactic: nextTactic,
      formation: nextFormation,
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

    if (overrideSound) {
      lastPlayedEventIdRef.current = tacticEvent.id;
      soundEngine.play(overrideSound);
    }

    setMatch({
      ...recalc,
      homeScore: runH,
      awayScore: runA,
      events: [...playedSoFar, tacticEvent, ...rebasedTail],
    });
    setVisibleCount((c) => c + 1);
  };

  const handleTacticSwitch = (next: TacticStyle) => {
    if (next === liveTactic || isFinished || isReplay) return;
    setLiveTactic(next);
    if (!session.previewDivision) {
      updateDetailedTactics(session.sportId, { mentality: next });
    }
    applyLiveCoachingImpact(
      next,
      liveStarterIds,
      attackDelta,
      defenseDelta,
      `TACTICAL SHIFT: ${franchise?.club.name ?? 'Club'} switch to ${next.toUpperCase()} mentality!`
    );
  };

  const handleFormationSwitch = (formationId: string) => {
    if (formationId === liveFormation || isFinished || isReplay) return;
    const preset = formations.find((f) => f.id === formationId);
    if (!preset) return;
    setLiveFormation(formationId);
    if (!session.previewDivision) {
      updateDetailedTactics(session.sportId, { formation: formationId });
    }
    applyLiveCoachingImpact(
      liveTactic,
      liveStarterIds,
      attackDelta,
      defenseDelta,
      `FORMATION CHANGE: Team reorganizes into ${preset.name}!`,
      formationId
    );
  };

  const handleShout = (shout: LiveShoutType) => {
    if (shoutUsedPeriod >= currentPeriod || isFinished || isReplay) return;
    setShoutUsedPeriod(currentPeriod);
    setActiveShout(shout);
    window.setTimeout(() => {
      setActiveShout((prev) => (prev === shout ? null : prev));
    }, 14_000);
    const attGain =
      shout === 'push_forward' ? 5 : shout === 'demand_more' ? 4 : shout === 'calm_control' ? 2 : 0;
    const defGain =
      shout === 'tighten_up' ? 5 : shout === 'calm_control' ? 4 : shout === 'demand_more' ? 2 : 0;
    const nextAtt = attackDelta + attGain;
    const nextDef = defenseDelta + defGain;
    setAttackDelta(nextAtt);
    setDefenseDelta(nextDef);
    const bannerLabel =
      shout === 'push_forward'
        ? 'SHOUT: PUSH FORWARD! High Line + Attacking Surge'
        : shout === 'tighten_up'
          ? 'SHOUT: TIGHTEN UP! Compact Low Block Locked'
          : shout === 'demand_more'
            ? 'SHOUT: DEMAND MORE! High Press & Intensity Surge'
            : 'SHOUT: CALM DOWN! Composed Possession Tempo';
    setBannerAlert(bannerLabel);
    window.setTimeout(() => {
      setBannerAlert((prev) => (prev === bannerLabel ? null : prev));
    }, 2200);
    const msg =
      shout === 'push_forward'
        ? 'TOUCHLINE SHOUT: "PUSH FORWARD!" Players push higher up the pitch (+5 ATT)!'
        : shout === 'tighten_up'
          ? 'TOUCHLINE SHOUT: "TIGHTEN UP!" Defensive line drops compact (+5 DEF)!'
          : shout === 'demand_more'
            ? 'TOUCHLINE SHOUT: "DEMAND MORE!" Squad triggers fierce high press (+4 ATT / +2 DEF)!'
            : 'TOUCHLINE SHOUT: "CALM DOWN!" Squad slows tempo and controls possession (+2 ATT / +4 DEF)!';
    applyLiveCoachingImpact(liveTactic, liveStarterIds, nextAtt, nextDef, msg);
  };

  const handleTimeout = () => {
    if (timeoutsUsed >= subRules.timeoutsPerMatch || isFinished || isReplay) return;
    setTimeoutsUsed((t) => t + 1);
    const nextAtt = attackDelta + 3;
    const nextDef = defenseDelta + 3;
    setAttackDelta(nextAtt);
    setDefenseDelta(nextDef);
    const timeoutSound: SoundEffectId =
      config.id === 'basketball' || config.id === 'ice_hockey' || config.id === 'handball'
        ? 'arena_buzzer'
        : 'referee_whistle';
    applyLiveCoachingImpact(
      liveTactic,
      liveStarterIds,
      nextAtt,
      nextDef,
      `COACHING TIMEOUT (${timeoutsUsed + 1}/${subRules.timeoutsPerMatch}): Coach draws up a set play & restores squad composure (+3 ATT / +3 DEF)!`,
      liveFormation,
      timeoutSound
    );
  };

  const toggleSubsDrawer = (openNext?: boolean) => {
    setSubsOpen((prev) => {
      const next = openNext !== undefined ? openNext : !prev;
      if (next && !prev) {
        wasPlayingBeforeSubsRef.current = playing;
        if (playing) setPlaying(false);
      } else if (!next && prev) {
        if (wasPlayingBeforeSubsRef.current && !periodBreakPrompt && !isFinished) {
          setPlaying(true);
        }
        wasPlayingBeforeSubsRef.current = false;
      }
      return next;
    });
  };

  const handleSubstitution = (outId: string, inId: string) => {
    if (!canSubMore || !division) return;
    if (!subRules.allowReEntry && subbedOutIds.includes(inId)) return;
    const outP = division.roster.find((a) => a.id === outId);
    const inP = division.roster.find((a) => a.id === inId);
    if (!outP || !inP) return;

    const isSuperSub =
      outId === knockedStarterId ||
      (outP.condition ?? 90) < 74 ||
      inP.specialAbility === 'clutch' ||
      inP.specialAbility === 'iron_lungs';

    const nextStarters = liveStarterIds.map((id) => (id === outId ? inId : id));
    const nextAtt = attackDelta + (isSuperSub ? 4 : 2);
    const nextDef = defenseDelta + (isSuperSub ? 3 : 2);
    setLiveStarterIds(nextStarters);
    if (!subRules.allowReEntry) {
      setSubbedOutIds((prev) => [...prev, outId]);
    }
    if (outId === knockedStarterId) {
      setKnockedStarterId(null);
    }
    setAttackDelta(nextAtt);
    setDefenseDelta(nextDef);
    setSubsUsed((s) => s + 1);
    setSelectedOutId(null);
    toggleSubsDrawer(false);
    if (isSuperSub) {
      setBannerAlert(`SUPER-SUB IMPACT! ${inP.name} injects fresh energy!`);
      window.setTimeout(() => setBannerAlert(null), 2400);
    }
    applyLiveCoachingImpact(
      liveTactic,
      nextStarters,
      nextAtt,
      nextDef,
      `${isSuperSub ? 'SUPER-SUB IMPACT' : 'SUBSTITUTION'} (${subRules.allowReEntry ? 'Rolling Rotation' : `Sub ${subsUsed + 1}/${subRules.maxSubs}`}): ${inP.name} (${inP.overall} OVR) replaces ${outP.name}!`,
      liveFormation,
      isSuperSub ? 'crowd_cheer' : 'ui_confirm'
    );
  };

  const liveHomeScore = isFinished ? match.homeScore : (latestEvent?.homeScore ?? 0);
  const liveAwayScore = isFinished ? match.awayScore : (latestEvent?.awayScore ?? 0);
  const userScore = match.userIsHome ? match.homeScore : match.awayScore;
  const oppScore = match.userIsHome ? match.awayScore : match.homeScore;
  const liveUserScore = match.userIsHome ? liveHomeScore : liveAwayScore;
  const liveOppScore = match.userIsHome ? liveAwayScore : liveHomeScore;
  const outcomeLabel =
    userScore > oppScore ? 'VICTORY' : userScore === oppScore ? 'DRAW' : 'DEFEAT';

  const liveOdds = useMemo(() => {
    if (!franchise || !division) return null;
    const effectiveState = franchise.sports[session.sportId]
      ? franchise
      : {
          ...franchise,
          sports: { ...franchise.sports, [session.sportId]: division },
        };
    const basePrediction = predictMatchProbability({
      state: effectiveState,
      sportId: session.sportId,
      homeTeam: session.homeTeam,
      awayTeam: session.awayTeam,
      allowDrawsOverride: session.mode === 'cup' ? false : undefined,
      overrideUserTactic: liveTactic,
      overrideFormation: liveFormation,
      overrideStarterIds: liveStarterIds,
      liveBoost: { attackDelta, defenseDelta },
    });
    return {
      allowDraws: basePrediction.allowDraws,
      ...computeLiveWinProbability({
        basePrediction,
        userScore: liveUserScore,
        oppScore: liveOppScore,
        progressFraction: isFinished ? 1 : progressPct / 100,
        sportId: session.sportId,
        allowDrawsOverride: session.mode === 'cup' ? false : undefined,
      }),
    };
  }, [
    franchise,
    division,
    session.sportId,
    session.homeTeam,
    session.awayTeam,
    session.mode,
    liveTactic,
    liveFormation,
    liveStarterIds,
    attackDelta,
    defenseDelta,
    liveUserScore,
    liveOppScore,
    isFinished,
    progressPct,
  ]);

  const activeStarters = useMemo(
    () => (division?.roster ?? []).filter((a) => liveStarterIds.includes(a.id)),
    [division?.roster, liveStarterIds]
  );
  const benchPlayers = useMemo(
    () => (division?.roster ?? []).filter((a) => !liveStarterIds.includes(a.id)),
    [division?.roster, liveStarterIds]
  );

  const resolvedKits = franchise ? getResolvedClubKits(franchise.club) : null;
  const userActiveKit = resolvedKits
    ? match.userIsHome
      ? resolvedKits.home
      : resolvedKits.away
    : null;
  const effectiveHomeColor =
    match.userIsHome && userActiveKit
      ? userActiveKit.primary
      : (match.homeColor ?? '#0EA5E9');
  const effectiveAwayColor =
    !match.userIsHome && userActiveKit
      ? userActiveKit.primary
      : (match.awayColor ?? '#EF4444');

  const isPitchExpanded = expandedPitch && !isFinished && teamTalkDone;

  return (
    <div
      className="safe-pad-all fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 sm:p-2"
      role="dialog"
      aria-modal="true"
      aria-label="3D Live Broadcast Match Center"
    >
      <div className="flex h-[98dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B101B] shadow-2xl sm:h-[96dvh] sm:rounded-2xl [@media(max-height:540px)]:h-[98dvh]">
        {/* Compact Single-Row Top Broadcast Bar */}
        <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-slate-800 bg-[#11192B] px-2.5 py-1.5 [@media(max-height:540px)]:py-1">
          <div className="flex min-w-0 items-center gap-1.5 text-xs">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: config.accentColor }}
            />
            <span className="truncate font-display text-xs font-bold uppercase tracking-wider text-white sm:text-sm">
              {session.mode === 'pvp'
                ? 'Online PvP 3D Broadcast'
                : session.mode === 'cup'
                  ? `${config.shortName} Cup · ${
                      session.cupStage === 'final'
                        ? 'FINAL'
                        : session.cupStage === 'semifinal'
                          ? 'Semifinal'
                          : 'Quarterfinal'
                    }`
                  : session.mode === 'scrimmage'
                    ? `Scrimmage · ${config.shortName}`
                    : `${config.shortName} · S${match.season} R${match.round}`}
            </span>
            {match.isDerby && (
              <span className="hidden shrink-0 items-center gap-1 rounded-md border border-rose-400/60 bg-rose-500/20 px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-rose-200 md:inline-flex">
                <Flame className="h-2.5 w-2.5 text-rose-400" />
                Derby
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* Photorealistic TV Broadcast vs 3D Stadium (GLB) Switcher */}
            <div className="flex items-center rounded-lg border border-slate-700 bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setVisualEngine('broadcast')}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold transition sm:px-2 ${
                  visualEngine === 'broadcast'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Tv className="h-3 w-3" />
                <span className="hidden md:inline">TV Broadcast</span>
                <span className="md:hidden">2D</span>
              </button>
              <button
                type="button"
                onClick={() => setVisualEngine('3d')}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold transition sm:px-2 ${
                  visualEngine === '3d'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Box className="h-3 w-3" />
                <span className="hidden md:inline">3D Engine</span>
                <span className="md:hidden">3D</span>
              </button>
            </div>

            {formations.length > 1 && !isReplay && !isFinished && (
              <select
                value={liveFormation}
                onChange={(e) => handleFormationSwitch(e.target.value)}
                className="max-w-[116px] truncate rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 outline-none sm:max-w-[150px]"
                aria-label="Live formation selector"
              >
                {formations.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
            {visualEngine === '3d' && (
              <>
                {(['broadcast', 'tactical', 'endzone'] as CameraMode[]).map((cam) => (
                  <button
                    key={cam}
                    type="button"
                    onClick={() => setCameraMode(cam)}
                    className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold capitalize transition sm:px-2 ${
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
                  type="button"
                  onClick={() => setCameraZoom((z) => (z > 1.1 ? 1 : 1.35))}
                  title={cameraZoom > 1.1 ? 'Reset to Standard Broadcast Zoom' : 'Close-Up Pitch Zoom (or pinch/scroll)'}
                  className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10px] font-bold transition ${
                    cameraZoom > 1.1
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  {cameraZoom > 1.1 ? <ZoomOut className="h-3 w-3" /> : <ZoomIn className="h-3 w-3" />}
                  <span className="hidden sm:inline">{cameraZoom > 1.1 ? '1.35x' : 'Close'}</span>
                </button>
              </>
            )}
            {!isFinished && (
              <button
                type="button"
                onClick={() => setExpandedPitch((v) => !v)}
                title={isPitchExpanded ? 'Show Commentary Panel' : 'Expand Pitch Full-Width'}
                aria-label={isPitchExpanded ? 'Show Commentary Panel' : 'Expand Pitch Full-Width'}
                className={`rounded-lg border p-1 transition ${
                  isPitchExpanded
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                {isPitchExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            )}
            <button
              type="button"
              data-sfx="none"
              onClick={() => {
                const next = soundEngine.toggleMute();
                if (!next.muted) soundEngine.play('ui_click');
              }}
              className={`rounded-lg border p-1 transition ${
                audioMuted
                  ? 'border-rose-500/40 bg-rose-950/40 text-rose-300 hover:text-white'
                  : 'border-slate-700 bg-slate-900 text-emerald-300 hover:border-emerald-400/60 hover:text-white'
              }`}
              title={audioMuted ? 'Unmute Match Audio' : 'Mute Match Audio'}
              aria-label={audioMuted ? 'Unmute Match Audio' : 'Mute Match Audio'}
            >
              {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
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
        </div>

        {/* Landscape 2-Pane Body (Wider 3D Viewport + Optional Full-Width Expand on Mobile) */}
        <div
          className={`grid min-h-0 flex-1 overflow-hidden ${
            isPitchExpanded ? 'grid-cols-1' : 'grid-cols-[1.85fr_1fr]'
          }`}
        >
          {/* LEFT: Photorealistic Broadcast Tactical Cam OR 3D Stadium (GLB Rigged) + Touchline Controls */}
          <div className="relative flex min-h-0 flex-col overflow-hidden border-r border-slate-800">
            <div className="relative min-h-0 flex-1 overflow-hidden bg-[#080F1D] p-1">
              {visualEngine === 'broadcast' ? (
                <MatchBroadcastView
                  sportId={match.sportId}
                  homeColor={effectiveHomeColor}
                  awayColor={effectiveAwayColor}
                  userKit={userActiveKit}
                  homeTeamName={match.homeTeamName}
                  awayTeamName={match.awayTeamName}
                  userIsHome={match.userIsHome}
                  userTactic={liveTactic}
                  userFormation={liveFormation}
                  userStarters={activeStarters}
                  latestEvent={latestEvent}
                  isPlaying={playing && !isFinished}
                  isFinished={isFinished}
                />
              ) : (
                <Match3DScene
                  sportId={match.sportId}
                  homeColor={effectiveHomeColor}
                  homeSecondaryColor={
                    match.userIsHome ? userActiveKit?.secondary ?? franchise?.club.secondaryColor : undefined
                  }
                  awayColor={effectiveAwayColor}
                  homeTeamName={match.homeTeamName}
                  awayTeamName={match.awayTeamName}
                  homeScore={liveHomeScore}
                  awayScore={liveAwayScore}
                  clockLabel={isFinished ? 'FT' : latestEvent?.clock ?? '00:00'}
                  isFinished={isFinished}
                  userIsHome={match.userIsHome}
                  userTactic={liveTactic}
                  userFormation={liveFormation}
                  activeShout={activeShout}
                  cameraMode={cameraMode}
                  cameraZoom={cameraZoom}
                  theme={franchise?.vip.theme ?? 'classic_night'}
                  latestEvent={latestEvent}
                  isPlaying={playing && !isFinished}
                  playbackSpeed={speed}
                />
              )}

              {/* Compact TV Broadcast Scorebug */}
              <div className="pointer-events-none absolute left-2 top-1.5 z-20 flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-slate-950/92 px-2 py-0.5 shadow-xl">
                <div className="flex items-center gap-1">
                  <span
                    className="h-3 w-1.5 rounded-sm"
                    style={{ backgroundColor: effectiveHomeColor }}
                  />
                  <span className="max-w-[80px] truncate font-display text-xs font-bold uppercase text-white">
                    {match.homeTeamName}
                  </span>
                </div>
                <div className="flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 font-mono-num text-sm font-extrabold text-amber-300">
                  {(config.matchFormat === 'sets' || config.matchFormat === 'club_tie') && (
                    <span className="text-[8.5px] font-bold uppercase tracking-wider text-slate-400">
                      {config.matchFormat === 'sets' ? 'SETS' : 'TIE'}
                    </span>
                  )}
                  <span>
                    {liveHomeScore} – {liveAwayScore}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="max-w-[80px] truncate font-display text-xs font-bold uppercase text-white">
                    {match.awayTeamName}
                  </span>
                  <span
                    className="h-3 w-1.5 rounded-sm"
                    style={{ backgroundColor: effectiveAwayColor }}
                  />
                </div>
                <span className="ml-0.5 rounded bg-sky-500/25 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-200">
                  {isFinished ? 'FT' : latestEvent?.clock ?? 'LIVE'}
                </span>
              </div>

              {/* Sport-Specific Animated Penalty / Card / Flagrant Foul / Injury Overlay */}
              {activePenaltyEvent && (
                <MatchPenaltyOverlay
                  sportId={config.id}
                  event={activePenaltyEvent}
                  teamName={
                    activePenaltyEvent.team === 'home'
                      ? match.homeTeamName
                      : match.awayTeamName
                  }
                  teamColor={
                    activePenaltyEvent.team === 'home'
                      ? effectiveHomeColor
                      : effectiveAwayColor
                  }
                />
              )}

              {bannerAlert && !activePenaltyEvent && visualEngine === '3d' && (
                <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
                  <div className="rounded-lg border border-amber-400/80 bg-slate-950/92 px-4 py-1.5 font-display text-xl font-extrabold uppercase tracking-wider text-amber-300 shadow-2xl">
                    {bannerAlert}
                  </div>
                </div>
              )}

              {/* Pre-Match Kickoff Prompt (Always Visible in BOTH TV Broadcast & 3D Engine) */}
              {!teamTalkDone && !isReplay && !isFinished && !playing && (
                <div className="absolute inset-x-2 bottom-2 z-20 flex items-center justify-between gap-2 rounded-lg border border-amber-400/70 bg-slate-950/95 px-3 py-1.5 shadow-2xl">
                  <div className="min-w-0">
                    <p className="truncate font-display text-xs font-extrabold uppercase tracking-wider text-amber-300">
                      Ready for Kickoff
                    </p>
                    <p className="truncate text-[10px] text-slate-200">
                      Pick a Team Talk on the right or press Kick Off now.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTeamTalkDone(true);
                      setPlaying(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-400 to-green-500 px-3.5 py-1.5 text-xs font-black uppercase tracking-wider text-slate-950 shadow-lg shadow-emerald-500/25 hover:brightness-110"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Kick Off</span>
                  </button>
                </div>
              )}

              {/* Half-Time / Period-Break Auto-Pause Coaching Banner */}
              {periodBreakPrompt && !isFinished && !playing && (
                <div className="absolute inset-x-2 bottom-2 z-20 flex items-center justify-between gap-2 rounded-lg border border-sky-400/70 bg-slate-950/95 px-3 py-1.5 shadow-2xl">
                  <div className="min-w-0">
                    <p className="truncate font-display text-xs font-extrabold uppercase tracking-wider text-sky-300">
                      Tactical Break · Paused
                    </p>
                    <p className="truncate text-[10px] text-slate-200">{periodBreakPrompt}</p>
                  </div>
                  <button
                    type="button"
                    data-sfx="none"
                    onClick={() => {
                      soundEngine.play(
                        config.id === 'basketball' || config.id === 'ice_hockey'
                          ? 'arena_buzzer'
                          : 'referee_whistle'
                      );
                      setPeriodBreakPrompt(null);
                      setPlaying(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-sky-300"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Resume</span>
                  </button>
                </div>
              )}
            </div>

            {/* Authentic Sport-Rule Substitution Drawer (pick OUT starter -> pick IN bench player) */}
            {subsOpen && !isFinished && (
              <div className="absolute inset-x-3 bottom-2 z-20 max-h-64 overflow-y-auto rounded-xl border border-slate-700 bg-slate-950/96 p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-white">Live Substitution Bench · Clock Paused</p>
                    <p className="text-[10px] text-sky-300">{subRules.ruleSummary}</p>
                  </div>
                  <button type="button" onClick={() => toggleSubsDrawer(false)} className="text-slate-400 hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase text-rose-300">
                      1. Select Player Coming OFF
                    </p>
                    <div className="space-y-1">
                      {activeStarters.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedOutId(p.id)}
                          className={`flex w-full items-center justify-between rounded-lg border px-2 py-1.5 text-left text-[11px] ${
                            selectedOutId === p.id
                              ? 'border-rose-400 bg-rose-950/40 text-white'
                              : 'border-slate-800 bg-slate-900 text-slate-300'
                          }`}
                        >
                          <span className="truncate">
                            <strong>{p.position}</strong> {p.name}
                          </span>
                          <span className="font-mono-num text-slate-400">{p.overall}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase text-emerald-300">
                      2. Select Bench Player Coming ON
                    </p>
                    <div className="space-y-1">
                      {benchPlayers.map((p) => {
                        const lockedNoReEntry = !subRules.allowReEntry && subbedOutIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={!selectedOutId || lockedNoReEntry}
                            onClick={() => selectedOutId && handleSubstitution(selectedOutId, p.id)}
                            className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-left text-[11px] text-emerald-200 hover:border-emerald-400 disabled:opacity-40"
                          >
                            <span className="truncate">
                              <strong>{p.position}</strong> {p.name}
                              {lockedNoReEntry && ' (Subbed Off)'}
                            </span>
                            <span className="font-mono-num">{p.overall}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANE: Live Win Probability + Commentary / Box Score & Ratings */}
          <div className={`${isPitchExpanded ? 'hidden' : 'flex'} min-h-0 flex-col bg-[#0E1525]`}>
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-950/80 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRightPaneTab('commentary')}
                  className={`rounded-md px-2.5 py-1 font-bold transition ${
                    rightPaneTab === 'commentary'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Commentary
                </button>
                <button
                  type="button"
                  onClick={() => setRightPaneTab('stats')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold transition ${
                    rightPaneTab === 'stats'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <BarChart3 className="h-3 w-3" />
                  <span>Stats &amp; Ratings</span>
                </button>
              </div>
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

            {/* Live Shifting Win Probability & Momentum Strip */}
            {liveOdds && (
              <div className="border-b border-slate-800/90 bg-slate-950/65 px-3 py-2">
                <div className="mb-1 flex items-center justify-between text-[10px]">
                  <span className="font-bold uppercase tracking-wider text-slate-400">
                    Live Win Odds ·{' '}
                    <span className="text-sky-300">{liveOdds.momentumLabel}</span>
                  </span>
                  <span className="font-mono-num font-extrabold">
                    <span className="text-emerald-300">{liveOdds.winPct}%</span>
                    {liveOdds.allowDraws && liveOdds.drawPct > 0 && (
                      <span className="text-slate-400"> / {liveOdds.drawPct}%</span>
                    )}
                    <span className="text-rose-300"> / {liveOdds.lossPct}%</span>
                  </span>
                </div>
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-900 ring-1 ring-white/10">
                  <div
                    className="bg-emerald-400 transition-all duration-500"
                    style={{ width: `${liveOdds.winPct}%` }}
                  />
                  {liveOdds.allowDraws && liveOdds.drawPct > 0 && (
                    <div
                      className="bg-slate-500 transition-all duration-500"
                      style={{ width: `${liveOdds.drawPct}%` }}
                    />
                  )}
                  <div
                    className="bg-rose-400 transition-all duration-500"
                    style={{ width: `${liveOdds.lossPct}%` }}
                  />
                </div>
              </div>
            )}

            {!teamTalkDone && !isFinished && !isReplay && (
              <div className="border-b border-amber-500/30 bg-amber-950/20 p-3">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Locker Room Team Talk (1-Time Match Boost)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {TEAM_TALK_OPTIONS.map((opt: TeamTalkOption) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTeamTalkDone(true);
                        const nextAtt = attackDelta + opt.attackDelta;
                        const nextDef = defenseDelta + opt.defenseDelta;
                        setAttackDelta(nextAtt);
                        setDefenseDelta(nextDef);
                        applyLiveCoachingImpact(
                          liveTactic,
                          liveStarterIds,
                          nextAtt,
                          nextDef,
                          `TEAM TALK — ${opt.title.toUpperCase()}: ${opt.quote} (${opt.reaction})`
                        );
                        setPlaying(true);
                      }}
                      className="rounded-lg border border-amber-500/35 bg-slate-950/80 px-2 py-1.5 text-left transition hover:border-amber-400"
                    >
                      <p className="text-[11px] font-bold text-white">{opt.title}</p>
                      <p className="text-[9px] text-amber-200/80">
                        +{opt.attackDelta} ATT · +{opt.defenseDelta} DEF
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {rightPaneTab === 'commentary' ? (
              <div ref={feedRef} className="flex-1 space-y-1.5 overflow-y-auto p-3">
                {visibleEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-snug ${
                      ev.type === 'score'
                        ? 'border-sky-500/40 bg-sky-950/35 text-white'
                        : ev.type === 'drama'
                          ? ev.dramaKind === 'red_card'
                            ? 'border-rose-500/80 bg-rose-950/60 font-semibold text-rose-100'
                            : ev.dramaKind === 'card'
                              ? 'border-yellow-400/50 bg-yellow-950/30 text-yellow-200'
                              : 'border-rose-500/50 bg-rose-950/35 text-rose-200'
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
            ) : (
              <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
                {/* Match Box Score */}
                {match.stats && (
                  <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span className="truncate text-sky-300">{match.homeTeamName}</span>
                      <span>Match Stats</span>
                      <span className="truncate text-rose-300">{match.awayTeamName}</span>
                    </div>
                    {[
                      {
                        label: 'Possession %',
                        h: match.stats.homePossession,
                        a: match.stats.awayPossession,
                        suffix: '%',
                      },
                      {
                        label: 'Chances',
                        h: isFinished ? match.stats.homeChances : Math.max(1, Math.round(match.stats.homeChances * (progressPct / 100))),
                        a: isFinished ? match.stats.awayChances : Math.max(1, Math.round(match.stats.awayChances * (progressPct / 100))),
                        suffix: '',
                      },
                      {
                        label: 'Saves / Stops',
                        h: isFinished ? match.stats.homeSaves : Math.round(match.stats.homeSaves * (progressPct / 100)),
                        a: isFinished ? match.stats.awaySaves : Math.round(match.stats.awaySaves * (progressPct / 100)),
                        suffix: '',
                      },
                      {
                        label: 'Expected (xG)',
                        h: isFinished ? match.stats.homeXg : Math.round(match.stats.homeXg * (progressPct / 100) * 10) / 10,
                        a: isFinished ? match.stats.awayXg : Math.round(match.stats.awayXg * (progressPct / 100) * 10) / 10,
                        suffix: '',
                      },
                    ].map((stat) => {
                      const tot = Math.max(0.1, Number(stat.h) + Number(stat.a));
                      const hPct = Math.round((Number(stat.h) / tot) * 100);
                      return (
                        <div key={stat.label} className="space-y-1">
                          <div className="flex items-center justify-between font-mono-num text-[11px]">
                            <span className="font-bold text-white">
                              {stat.h}
                              {stat.suffix}
                            </span>
                            <span className="font-sans text-[10px] text-slate-400">{stat.label}</span>
                            <span className="font-bold text-white">
                              {stat.a}
                              {stat.suffix}
                            </span>
                          </div>
                          <div className="flex h-1.5 overflow-hidden rounded-full bg-slate-900">
                            <div className="bg-sky-400" style={{ width: `${hPct}%` }} />
                            <div className="bg-rose-400" style={{ width: `${100 - hPct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Player Match Ratings (6.0 - 10.0) & MOTM */}
                {match.playerRatings && match.playerRatings.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <Star className="h-3 w-3" />
                        Squad Match Ratings (6.0–10.0)
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {isFinished ? 'Final' : 'Projected Live'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {match.playerRatings.map((pr) => {
                        const badgeClass =
                          pr.rating >= 8.0
                            ? 'bg-emerald-500/25 text-emerald-300 ring-emerald-400/40'
                            : pr.rating >= 7.0
                              ? 'bg-sky-500/20 text-sky-300 ring-sky-400/35'
                              : pr.rating >= 6.4
                                ? 'bg-amber-500/20 text-amber-300 ring-amber-400/30'
                                : 'bg-slate-800 text-slate-300 ring-slate-700';
                        return (
                          <div
                            key={pr.athleteId}
                            className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] ${
                              pr.isMotm
                                ? 'border border-amber-400/40 bg-amber-500/10'
                                : 'bg-slate-900/70'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="rounded bg-slate-950 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                                {pr.position}
                              </span>
                              <span className="truncate font-semibold text-white">{pr.name}</span>
                              {pr.isMotm && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-400/25 px-1 py-0.5 text-[9px] font-extrabold text-amber-300">
                                  <Trophy className="h-2.5 w-2.5" />
                                  MOTM
                                </span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-2 font-mono-num">
                              {pr.goalsOrPoints > 0 && (
                                <span className="text-[10px] text-emerald-300">
                                  +{pr.goalsOrPoints}
                                </span>
                              )}
                              {pr.stops > 0 && (
                                <span className="text-[10px] text-sky-300">
                                  {pr.stops}S
                                </span>
                              )}
                              <span
                                className={`rounded px-1.5 py-0.5 font-extrabold ring-1 ${badgeClass}`}
                              >
                                {pr.rating.toFixed(1)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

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
                  className={`w-full rounded-xl py-2.5 text-xs font-extrabold transition ${
                    session.mode === 'cup' && session.cupStage === 'final' && userScore > oppScore
                      ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.45)] hover:brightness-110'
                      : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                  }`}
                >
                  {session.mode === 'cup' && session.cupStage === 'final' && userScore > oppScore
                    ? 'Lift the Trophy · Watch Ceremony'
                    : 'Return to Club HQ'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Full-Width Live Match Progress Timeline */}
        <div className="relative h-1.5 w-full shrink-0 bg-slate-900">
          <div
            className="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
          <div
            className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] bg-amber-300/60"
            title="Half-Time / Midpoint"
          />
        </div>

        {/* Full-Width Touchline Bar (Left: Tactics/Shouts/TO/Subs · Right: Pinned Playback & Speed Setter) */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-[#101829] px-2 py-1 [@media(max-height:540px)]:py-0.5">
          {/* Touchline Tactics, Shouts, Timeouts & Substitutions */}
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            <div className="flex shrink-0 items-center gap-1">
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
                    className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[10px] font-bold transition sm:px-2 ${
                      active
                        ? 'bg-sky-500 text-slate-950'
                        : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white disabled:opacity-40'
                    }`}
                  >
                    <Icon className="h-2.5 w-2.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={shoutUsedPeriod >= currentPeriod || isFinished || isReplay}
                onClick={() => handleShout('push_forward')}
                title="+5 ATT surge this period"
                className="inline-flex items-center gap-0.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-1 text-[10px] font-bold text-amber-300 disabled:opacity-35"
              >
                <Flame className="h-2.5 w-2.5" />
                <span>Push!</span>
              </button>
              <button
                type="button"
                disabled={shoutUsedPeriod >= currentPeriod || isFinished || isReplay}
                onClick={() => handleShout('demand_more')}
                title="+4 ATT / +2 DEF comeback intensity"
                className="inline-flex items-center gap-0.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-1.5 py-1 text-[10px] font-bold text-rose-300 disabled:opacity-35"
              >
                <Megaphone className="h-2.5 w-2.5" />
                <span>Demand!</span>
              </button>
              <button
                type="button"
                disabled={shoutUsedPeriod >= currentPeriod || isFinished || isReplay}
                onClick={() => handleShout('tighten_up')}
                title="+5 DEF lockdown this period"
                className="inline-flex items-center gap-0.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-1 text-[10px] font-bold text-emerald-300 disabled:opacity-35"
              >
                <Shield className="h-2.5 w-2.5" />
                <span>Tighten!</span>
              </button>
              <button
                type="button"
                disabled={shoutUsedPeriod >= currentPeriod || isFinished || isReplay}
                onClick={() => handleShout('calm_control')}
                title="+2 ATT / +4 DEF calm composure"
                className="inline-flex items-center gap-0.5 rounded-md border border-sky-500/40 bg-sky-500/15 px-1.5 py-1 text-[10px] font-bold text-sky-300 disabled:opacity-35"
              >
                <Scale className="h-2.5 w-2.5" />
                <span>Calm</span>
              </button>

              {subRules.timeoutsPerMatch > 0 && (
                <button
                  type="button"
                  disabled={timeoutsUsed >= subRules.timeoutsPerMatch || isFinished || isReplay}
                  onClick={handleTimeout}
                  className="inline-flex items-center gap-0.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-1.5 py-1 text-[10px] font-bold text-cyan-200 disabled:opacity-35"
                >
                  <Clock className="h-2.5 w-2.5" />
                  <span>TO ({subRules.timeoutsPerMatch - timeoutsUsed})</span>
                </button>
              )}

              <button
                type="button"
                disabled={!canSubMore || benchPlayers.length === 0}
                onClick={() => {
                  if (knockedStarterId) setSelectedOutId(knockedStarterId);
                  toggleSubsDrawer();
                }}
                title={subRules.ruleSummary}
                className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-1 text-[10px] font-bold disabled:opacity-35 ${
                  knockedStarterId && canSubMore
                    ? 'animate-pulse border-rose-400 bg-rose-500/25 text-rose-100'
                    : subsOpen
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <ArrowLeftRight className="h-2.5 w-2.5 text-sky-400" />
                <span>
                  {knockedStarterId && canSubMore
                    ? 'Sub Knock!'
                    : subRules.maxSubs === 0
                      ? 'No Subs'
                      : subRules.maxSubs === null
                        ? 'Rotate ∞'
                        : `Subs (${subsRemaining})`}
                </span>
              </button>
            </div>
          </div>

          {/* Dedicated Pinned Playback & Speed Controls (always visible, never inside a scrollable strip) */}
          <div className="flex shrink-0 items-center gap-1 border-l border-slate-700/80 pl-2">
            <button
              type="button"
              disabled={isFinished}
              onClick={() => {
                if (!playing) {
                  setPeriodBreakPrompt(null);
                  if (!teamTalkDone) setTeamTalkDone(true);
                }
                setPlaying((p) => !p);
              }}
              className="rounded-md border border-slate-700 bg-slate-900 p-1 text-slate-200 hover:border-sky-400"
              title={playing ? 'Pause Match & 3D Animations' : 'Resume Match'}
            >
              {playing && !isFinished ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            {([0.5, 1, 2, 4] as Speed[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                  speed === s ? 'bg-slate-100 text-slate-950' : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                {s}x
              </button>
            ))}
            <button
              type="button"
              onClick={() => setHighlightsOnly((h) => !h)}
              title="Key Highlights Only: breeze past routine ticks and watch full 3D replays on goals, saves & cards"
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition ${
                highlightsOnly
                  ? 'border-amber-400/80 bg-amber-400/20 text-amber-200'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              Key
            </button>
            {!isFinished && (
              <button
                id="skip-match-btn"
                type="button"
                disabled={!canSkipToEnd}
                onClick={() => {
                  setVisibleCount(match.events.length);
                  setPeriodBreakPrompt(null);
                  setPlaying(false);
                }}
                className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 disabled:opacity-35"
              >
                <SkipForward className="h-2.5 w-2.5" />
                <span>{canSkipToEnd ? 'Skip' : 'HT'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
