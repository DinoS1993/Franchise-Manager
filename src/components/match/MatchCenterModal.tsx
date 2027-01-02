import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  BarChart3,
  Box,
  Camera,
  ChevronDown,
  Clock,
  Flame,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  Scale,
  Share2,
  Shield,
  SkipForward,
  Sparkles,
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
} from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import { useGame, type ActiveMatchSession } from '../../context/GameContext';
import { getResolvedClubKits } from '../../engine/kitDesigner';
import {
  buildSportMatchStatRows,
  computeLiveWinProbability,
  predictMatchProbability,
} from '../../engine/matchSimulator';
import { buildMatchDeskAnalysis, resolveSupporterPulse } from '../../engine/clubCulture';
import { getDoctrineEffects } from '../../engine/clubDepthPhase2';
import { SPORT_FORMATIONS, SPORT_SUB_RULES } from '../../engine/tactics';
import {
  getPeriodBreakTalkOptions,
  TEAM_TALK_OPTIONS,
  type PeriodBreakTalkOption,
  type TeamTalkOption,
} from '../../engine/fmSystems';
import {
  resolveMatchEventSound,
  soundEngine,
  type SoundEffectId,
} from '../../services/soundEngine';
import { emitFloatingFeedback } from '../../services/feedbackBus';
import { hapticsService } from '../../services/hapticsService';
import { registerBackHandler, subscribeAppVisibility } from '../../services/nativeLifecycle';
import { shareBragCard } from '../../services/shareService';
import type { LiveShoutType, MatchEvent, MatchResult, TacticStyle } from '../../types/game';
import { formatCurrency } from '../../utils/format';
import {
  MATCH_LENGTH_PRESETS,
  applyMatchLengthToEvents,
  buildTouchlineDecisionPrompt,
  computeMatchMomentum,
  getMatchLengthPreference,
  getMatchLengthPreset,
  getShoutAvailability,
  getTacticalPromptAutoPause,
  type MatchLengthMode,
  type TouchlineDecisionOption,
  type TouchlineDecisionPrompt,
} from '../../engine/matchLength';
import { resolveMatchSideState } from '../../engine/sideSwitchRules';
import { preloadCustomArena } from '../../three/customArenaLoader';
import { RollingNumber } from '../shared/RollingNumber';
import { Match3DScene, type CameraMode } from './Match3DScene';
import { MatchBroadcastView } from './MatchBroadcastView';
import { MatchPenaltyOverlay } from './MatchPenaltyOverlay';

interface MatchCenterModalProps {
  session: ActiveMatchSession;
  onClose: () => void;
  onNavigateTab?: (tab: 'hq' | 'campus' | 'roster' | 'market' | 'league' | 'pvp' | 'store') => void;
}

type Speed = 0.5 | 1 | 2 | 4;
type MatchVisualEngine = 'broadcast' | '3d';

const SPEED_INTERVAL_MS: Record<Speed, number> = {
  0.5: 6200,
  1: 4200,
  2: 1800,
  4: 650,
};

const SPEED_CYCLE: ReadonlyArray<{ label: string; speed: Speed }> = [
  { label: '0.5x', speed: 0.5 },
  { label: '1x', speed: 1 },
  { label: '2x', speed: 2 },
  { label: '4x', speed: 4 },
];

const DECISION_WINDOW_MS = 5000;

function applyLengthToMatchResult(raw: MatchResult, mode: MatchLengthMode): MatchResult {
  return {
    ...raw,
    events: applyMatchLengthToEvents({
      events: raw.events,
      sportId: raw.sportId,
      homeTeamName: raw.homeTeamName,
      awayTeamName: raw.awayTeamName,
      mode,
      seedKey: raw.id,
    }),
  };
}

const CAMERA_OPTIONS: ReadonlyArray<{ id: CameraMode; label: string; shortLabel: string }> = [
  { id: 'broadcast', label: 'Broadcast 3D', shortLabel: 'Broadcast' },
  { id: 'tactical', label: 'Tactical Wide', shortLabel: 'Tactical' },
  { id: 'endzone', label: 'Endzone', shortLabel: 'Endzone' },
  { id: 'close', label: 'Close', shortLabel: 'Close' },
];

export const MatchCenterModal: React.FC<MatchCenterModalProps> = ({
  session,
  onClose,
  onNavigateTab,
}) => {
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

  const [matchLength, setMatchLength] = useState<MatchLengthMode>(() => getMatchLengthPreference());
  const [match, setMatch] = useState<MatchResult>(() =>
    isReplay ? session.match : applyLengthToMatchResult(session.match, getMatchLengthPreference())
  );
  const [visibleCount, setVisibleCount] = useState(1);
  // Wait for pre-match team talk before kicking off live matches!
  const [playing, setPlaying] = useState(isReplay);
  const [speed, setSpeed] = useState<Speed>(1);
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
    if (next === 'broadcast') {
      setCamMenuOpen(false);
      setLowFpsToastVisible(false);
    }
    try {
      localStorage.setItem('fm_match_visual_engine', next);
    } catch {
      // ignore storage quota
    }
  };
  const [cameraMode, setCameraMode] = useState<CameraMode>(() =>
    config.id === 'tennis' ? 'endzone' : 'broadcast'
  );
  const [camMenuOpen, setCamMenuOpen] = useState(false);
  const [formationMenuOpen, setFormationMenuOpen] = useState(false);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [rightDrawer, setRightDrawer] = useState<'commentary' | 'stats' | null>(null);
  const [shoutsOpen, setShoutsOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024
  );
  const [lowFpsToastVisible, setLowFpsToastVisible] = useState(false);
  const [lowFpsDismissed, setLowFpsDismissed] = useState(false);
  const [liveTactic, setLiveTactic] = useState<TacticStyle>(division?.tactic ?? 'balanced');
  const [liveFormation, setLiveFormation] = useState<string>(
    division?.detailedTactics?.formation ?? formations[0]?.id ?? 'default'
  );
  const [liveStarterIds, setLiveStarterIds] = useState<string[]>(division?.starterIds ?? []);
  const [subbedOutIds, setSubbedOutIds] = useState<string[]>([]);
  const [attackDelta, setAttackDelta] = useState(0);
  const [defenseDelta, setDefenseDelta] = useState(0);
  const [shoutUsedPeriod, setShoutUsedPeriod] = useState<number>(0);
  const [lastShoutEventCount, setLastShoutEventCount] = useState<number>(0);
  const [activeShout, setActiveShout] = useState<LiveShoutType | null>(null);
  const [activeDecisionPrompt, setActiveDecisionPrompt] = useState<TouchlineDecisionPrompt | null>(
    null
  );
  const [decisionTimeLeftMs, setDecisionTimeLeftMs] = useState<number>(DECISION_WINDOW_MS);
  const [decisionHeld, setDecisionHeld] = useState<boolean>(false);
  const [subsUsed, setSubsUsed] = useState(0);
  const [timeoutsUsed, setTimeoutsUsed] = useState(0);
  const [subsOpen, setSubsOpen] = useState(false);
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const [teamTalkDone, setTeamTalkDone] = useState(isReplay);
  const [periodBreakPrompt, setPeriodBreakPrompt] = useState<string | null>(null);
  const [bannerAlert, setBannerAlert] = useState<string | null>(null);
  const [activePenaltyEvent, setActivePenaltyEvent] = useState<MatchEvent | null>(null);
  const [knockedStarterId, setKnockedStarterId] = useState<string | null>(null);
  const [audioMuted, setAudioMuted] = useState<boolean>(() => soundEngine.getSettings().muted);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const finalizedRef = useRef(session.committed);
  const wasPlayingBeforeSubsRef = useRef(false);
  const wasPlayingBeforeBgRef = useRef(false);
  const wasPlayingBeforeDecisionRef = useRef(false);
  const triggeredDecisionSlotsRef = useRef<Set<number>>(new Set());
  const handledPeriodBreakIdRef = useRef<string>('');
  const lastPlayedEventIdRef = useRef<string>('');
  const playedVictoryRef = useRef<boolean>(false);
  const speedRef = useRef<Speed>(speed);
  const bannerShowTimerRef = useRef<number | null>(null);
  const bannerClearTimerRef = useRef<number | null>(null);
  const penaltyClearTimerRef = useRef<number | null>(null);
  const lastBannerEventIdRef = useRef<string>('');

  const matchLengthPreset = useMemo(() => getMatchLengthPreset(matchLength), [matchLength]);
  const handleSelectPreMatchLength = (nextMode: MatchLengthMode) => {
    setMatchLength(nextMode);
    if (!isReplay && visibleCount <= 1) {
      setMatch(applyLengthToMatchResult(session.match, nextMode));
    }
  };

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    return () => {
      if (bannerShowTimerRef.current !== null) window.clearTimeout(bannerShowTimerRef.current);
      if (bannerClearTimerRef.current !== null) window.clearTimeout(bannerClearTimerRef.current);
      if (penaltyClearTimerRef.current !== null) window.clearTimeout(penaltyClearTimerRef.current);
    };
  }, []);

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

  // Hardware Back closes floating match menus/drawers before leaving Match Center
  useEffect(() => {
    return registerBackHandler(() => {
      if (pauseMenuOpen) {
        setPauseMenuOpen(false);
        return true;
      }
      if (formationMenuOpen) {
        setFormationMenuOpen(false);
        return true;
      }
      if (camMenuOpen) {
        setCamMenuOpen(false);
        return true;
      }
      if (subsOpen) {
        setSubsOpen(false);
        return true;
      }
      if (rightDrawer !== null) {
        setRightDrawer(null);
        return true;
      }
      return false;
    });
  }, [pauseMenuOpen, formationMenuOpen, camMenuOpen, subsOpen, rightDrawer]);

  const isFinished = visibleCount >= match.events.length;
  const visibleEvents = useMemo(
    () => match.events.slice(0, visibleCount),
    [match.events, visibleCount]
  );
  const latestEvent = visibleEvents[visibleEvents.length - 1] ?? match.events[0];
  const currentPeriod = latestEvent?.period ?? 1;
  const progressPct = Math.min(100, Math.round((visibleCount / Math.max(1, match.events.length)) * 100));
  const matchMomentum = useMemo(() => computeMatchMomentum(visibleEvents), [visibleEvents]);
  const sideState = useMemo(
    () => resolveMatchSideState(match.sportId, visibleEvents),
    [match.sportId, visibleEvents]
  );
  const prevSidesSwappedRef = useRef<boolean>(sideState.sidesSwapped);
  const shoutStatus = useMemo(
    () =>
      getShoutAvailability({
        mode: matchLength,
        currentPeriod,
        lastShoutPeriod: shoutUsedPeriod,
        visibleEventCount: visibleCount,
        lastShoutEventCount,
      }),
    [matchLength, currentPeriod, shoutUsedPeriod, visibleCount, lastShoutEventCount]
  );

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
    const prefLen = getMatchLengthPreference();
    setMatchLength(prefLen);
    setMatch(
      session.mode === 'replay'
        ? session.match
        : applyLengthToMatchResult(session.match, prefLen)
    );
    setVisibleCount(1);
    setPlaying(session.mode === 'replay');
    setTeamTalkDone(session.mode === 'replay');
    if (session.force3D) {
      setVisualEngineState('3d');
    }
    setCamMenuOpen(false);
    setRightDrawer(null);
    setLowFpsToastVisible(false);
    setLowFpsDismissed(false);
    setPeriodBreakPrompt(null);
    setActiveDecisionPrompt(null);
    setDecisionHeld(false);
    setDecisionTimeLeftMs(DECISION_WINDOW_MS);
    setLastShoutEventCount(0);
    setShoutUsedPeriod(0);
    setKnockedStarterId(null);
    wasPlayingBeforeDecisionRef.current = false;
    triggeredDecisionSlotsRef.current.clear();
    handledPeriodBreakIdRef.current = '';
    lastPlayedEventIdRef.current = '';
    lastBannerEventIdRef.current = '';
    playedVictoryRef.current = false;
    finalizedRef.current = session.committed;
  }, [session.match, session.mode, session.committed, session.force3D]);

  // Manage live ambient stadium crowd bed during active match playback, scaled by Supporter Pulse
  const pulseAudioMultiplier = useMemo(() => {
    if (!franchise) return 1.0;
    return resolveSupporterPulse(franchise, Date.now()).meta.audioMultiplier;
  }, [franchise]);

  useEffect(() => {
    if (playing && !isFinished) {
      soundEngine.startMatchAmbience(Boolean(match.isDerby), pulseAudioMultiplier);
    } else {
      soundEngine.stopMatchAmbience();
    }
    return () => {
      soundEngine.stopMatchAmbience();
    };
  }, [playing, isFinished, match.isDerby, pulseAudioMultiplier]);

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
        if (latestEvent.type === 'score') {
          hapticsService.heavy();
        } else {
          hapticsService.medium();
        }
      }, impactDelayMs);
      return () => window.clearTimeout(timer);
    }

    soundEngine.play(soundId);
  }, [latestEvent, playing, isReplay, visibleCount, config.id, match.userIsHome]);

  // Full-time victory fanfare & celebratory double-pulse haptic right after the final whistle/buzzer
  useEffect(() => {
    if (!isFinished || playedVictoryRef.current) return;
    playedVictoryRef.current = true;
    const finalUser = match.userIsHome ? match.homeScore : match.awayScore;
    const finalOpp = match.userIsHome ? match.awayScore : match.homeScore;
    if (finalUser > finalOpp) {
      const timer = window.setTimeout(() => {
        soundEngine.play('victory_fanfare');
        hapticsService.celebrate();
      }, 550);
      return () => window.clearTimeout(timer);
    }
  }, [isFinished, match.userIsHome, match.homeScore, match.awayScore]);

  useEffect(() => {
    if (!playing || isFinished) return;
    const intervalMs = Math.max(
      450,
      Math.round(SPEED_INTERVAL_MS[speed] * matchLengthPreset.tickMultiplier)
    );
    const id = window.setTimeout(() => {
      setVisibleCount((prev) => (prev >= match.events.length ? prev : prev + 1));
    }, intervalMs);
    return () => window.clearTimeout(id);
  }, [playing, speed, matchLengthPreset.tickMultiplier, isFinished, visibleCount, match.events]);

  // Trigger AI Manager Tactical Shifts & Crunch-Time Dilemmas on Medium-Long (1) & Long (2) matches
  useEffect(() => {
    if (
      isReplay ||
      isFinished ||
      !playing ||
      !teamTalkDone ||
      periodBreakPrompt ||
      activeDecisionPrompt ||
      subsOpen ||
      pauseMenuOpen ||
      matchLengthPreset.tacticalPromptCount <= 0
    ) {
      return;
    }
    if (
      !latestEvent ||
      latestEvent.type === 'kickoff' ||
      latestEvent.type === 'period_end' ||
      latestEvent.type === 'full_time' ||
      latestEvent.type === 'tactic'
    ) {
      return;
    }

    const frac = visibleCount / Math.max(1, match.events.length);
    const slotToFire: 0 | 1 | null =
      matchLengthPreset.tacticalPromptCount === 1
        ? !triggeredDecisionSlotsRef.current.has(0) && frac >= 0.52 && frac <= 0.78
          ? 0
          : null
        : !triggeredDecisionSlotsRef.current.has(0) && frac >= 0.34 && frac <= 0.52
          ? 0
          : !triggeredDecisionSlotsRef.current.has(1) && frac >= 0.68 && frac <= 0.86
            ? 1
            : null;

    if (slotToFire === null) return;
    triggeredDecisionSlotsRef.current.add(slotToFire);

    const curHome = latestEvent.homeScore ?? 0;
    const curAway = latestEvent.awayScore ?? 0;
    const userScore = match.userIsHome ? curHome : curAway;
    const oppScore = match.userIsHome ? curAway : curHome;
    const oppName = match.userIsHome ? match.awayTeamName : match.homeTeamName;
    const userClubName = match.userIsHome ? match.homeTeamName : match.awayTeamName;
    const momentumAgainstUser = match.userIsHome
      ? matchMomentum.leader === 'away'
      : matchMomentum.leader === 'home';

    const prompt = buildTouchlineDecisionPrompt({
      sportId: config.id,
      promptIndex: slotToFire,
      clock: latestEvent.clock,
      scoreDiff: userScore - oppScore,
      opponentName: oppName,
      userClubName,
      momentumAgainstUser,
    });

    soundEngine.play('ui_click');
    hapticsService.light();
    setActiveDecisionPrompt(prompt);
    setDecisionTimeLeftMs(DECISION_WINDOW_MS);
    setDecisionHeld(false);
    if (getTacticalPromptAutoPause()) {
      wasPlayingBeforeDecisionRef.current = true;
      setPlaying(false);
    } else {
      wasPlayingBeforeDecisionRef.current = false;
    }
  }, [
    isReplay,
    isFinished,
    playing,
    teamTalkDone,
    periodBreakPrompt,
    activeDecisionPrompt,
    subsOpen,
    pauseMenuOpen,
    matchLengthPreset.tacticalPromptCount,
    latestEvent,
    visibleCount,
    match.events.length,
    match.userIsHome,
    match.homeTeamName,
    match.awayTeamName,
    matchMomentum.leader,
    config.id,
  ]);

  // 5-second auto-resume countdown for Touchline Decision / AI Shift card
  useEffect(() => {
    if (!activeDecisionPrompt || decisionHeld || isFinished) return;
    const timer = window.setInterval(() => {
      setDecisionTimeLeftMs((prev) => {
        if (prev <= 100) {
          window.clearInterval(timer);
          setActiveDecisionPrompt(null);
          setDecisionHeld(false);
          if (wasPlayingBeforeDecisionRef.current) {
            wasPlayingBeforeDecisionRef.current = false;
            setPlaying(true);
          }
          return 0;
        }
        return prev - 100;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [activeDecisionPrompt, decisionHeld, isFinished]);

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
    if (!isFinished && !periodBreakPrompt) return;
    if (bannerShowTimerRef.current !== null) {
      window.clearTimeout(bannerShowTimerRef.current);
      bannerShowTimerRef.current = null;
    }
    if (bannerClearTimerRef.current !== null) {
      window.clearTimeout(bannerClearTimerRef.current);
      bannerClearTimerRef.current = null;
    }
    if (penaltyClearTimerRef.current !== null) {
      window.clearTimeout(penaltyClearTimerRef.current);
      penaltyClearTimerRef.current = null;
    }
    wasPlayingBeforeDecisionRef.current = false;
    setBannerAlert(null);
    setActivePenaltyEvent(null);
    setActiveDecisionPrompt(null);
    setDecisionHeld(false);
  }, [isFinished, periodBreakPrompt]);

  useEffect(() => {
    if (!latestEvent || isFinished || latestEvent.id === lastBannerEventIdRef.current) return;
    lastBannerEventIdRef.current = latestEvent.id;

    if (latestEvent.type === 'score') {
      const label =
        config.id === 'basketball'
          ? latestEvent.points === 3
            ? '3PT SPLASH!'
            : latestEvent.points === 1
              ? 'FREE THROW!'
              : 'BUCKET!'
          : config.id === 'tennis'
            ? 'RUBBER CLINCHED!'
            : config.id === 'volleyball'
              ? 'POINT!'
              : 'GOAL!!';
      const impactDelayMs = speedRef.current <= 1 ? 1550 : 200;
      const msg = `${label} ${latestEvent.actorName ?? ''}`.trim();
      if (bannerShowTimerRef.current !== null) window.clearTimeout(bannerShowTimerRef.current);
      if (bannerClearTimerRef.current !== null) window.clearTimeout(bannerClearTimerRef.current);
      bannerShowTimerRef.current = window.setTimeout(() => {
        bannerShowTimerRef.current = null;
        setBannerAlert(msg);
      }, impactDelayMs);
      bannerClearTimerRef.current = window.setTimeout(() => {
        bannerClearTimerRef.current = null;
        setBannerAlert(null);
      }, impactDelayMs + 2200);
      return;
    }

    if (latestEvent.type === 'drama') {
      if (latestEvent.dramaKind === 'knock' && latestEvent.injuredAthleteId) {
        setKnockedStarterId(latestEvent.injuredAthleteId);
      }
      if (penaltyClearTimerRef.current !== null) {
        window.clearTimeout(penaltyClearTimerRef.current);
      }
      setActivePenaltyEvent(latestEvent);
      penaltyClearTimerRef.current = window.setTimeout(() => {
        penaltyClearTimerRef.current = null;
        setActivePenaltyEvent(null);
      }, 2800);
      return;
    }

    if (latestEvent.type === 'defense' && speedRef.current <= 1) {
      const msg = `BIG SAVE / STOP · ${latestEvent.actorName ?? ''}`.trim();
      if (bannerShowTimerRef.current !== null) window.clearTimeout(bannerShowTimerRef.current);
      if (bannerClearTimerRef.current !== null) window.clearTimeout(bannerClearTimerRef.current);
      bannerShowTimerRef.current = window.setTimeout(() => {
        bannerShowTimerRef.current = null;
        setBannerAlert(msg);
      }, 1550);
      bannerClearTimerRef.current = window.setTimeout(() => {
        bannerClearTimerRef.current = null;
        setBannerAlert(null);
      }, 3400);
    }
  }, [latestEvent, config.id, isFinished]);

  useEffect(() => {
    if (prevSidesSwappedRef.current === sideState.sidesSwapped) return;
    prevSidesSwappedRef.current = sideState.sidesSwapped;
    if (isFinished || latestEvent?.type === 'score') return;
    const msg = sideState.switchLabel ?? 'Teams Switch Ends';
    if (bannerShowTimerRef.current !== null) window.clearTimeout(bannerShowTimerRef.current);
    if (bannerClearTimerRef.current !== null) window.clearTimeout(bannerClearTimerRef.current);
    setBannerAlert(msg);
    bannerClearTimerRef.current = window.setTimeout(() => {
      bannerClearTimerRef.current = null;
      setBannerAlert(null);
    }, 2400);
  }, [sideState.sidesSwapped, sideState.switchLabel, isFinished, latestEvent?.type]);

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
  }, [visibleCount, rightDrawer]);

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

    const rawRecalc = recalculateLiveMatch({
      tactic: nextTactic,
      formation: nextFormation,
      starterIds: nextStarters,
      attackDelta: nextAtt,
      defenseDelta: nextDef,
    });
    if (!rawRecalc) return;
    const recalc = applyLengthToMatchResult(rawRecalc, matchLength);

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

    const remainingCount = Math.max(1, recalc.events.length - visibleCount);
    const tailTemplate = recalc.events.slice(-remainingCount);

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
    hapticsService.medium();
    emitFloatingFeedback(`FORMATION · ${preset.name}`, 'sync');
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
    if (!shoutStatus.available || isFinished || isReplay) return;
    hapticsService.medium();
    emitFloatingFeedback('SHOUT ACTIVE', 'shout');
    setShoutUsedPeriod(currentPeriod);
    setLastShoutEventCount(visibleCount);
    setActiveShout(shout);
    window.setTimeout(() => {
      setActiveShout((prev) => (prev === shout ? null : prev));
    }, 14_000);
    const shoutBonus = getDoctrineEffects(franchise?.doctrine).shoutBonusPoint;
    const attGain =
      shout === 'push_forward'
        ? 5 + shoutBonus
        : shout === 'demand_more'
          ? 4 + shoutBonus
          : shout === 'calm_control'
            ? 2
            : 0;
    const defGain =
      shout === 'tighten_up'
        ? 5 + shoutBonus
        : shout === 'calm_control'
          ? 4 + shoutBonus
          : shout === 'demand_more'
            ? 2
            : 0;
    // Cap cumulative live coaching delta so extra shout windows on Long mode let managers pivot without infinite stacking
    const nextAtt = Math.min(14, attackDelta + attGain);
    const nextDef = Math.min(14, defenseDelta + defGain);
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

  const handleDecisionChoice = (opt: TouchlineDecisionOption) => {
    setActiveDecisionPrompt(null);
    setDecisionHeld(false);
    const nextTactic = opt.tactic ?? liveTactic;
    if (opt.tactic && opt.tactic !== liveTactic) {
      setLiveTactic(opt.tactic);
      if (!session.previewDivision) {
        updateDetailedTactics(session.sportId, { mentality: opt.tactic });
      }
    }
    const nextAtt = Math.min(14, attackDelta + opt.attackDelta);
    const nextDef = Math.min(14, defenseDelta + opt.defenseDelta);
    setAttackDelta(nextAtt);
    setDefenseDelta(nextDef);
    hapticsService.medium();
    emitFloatingFeedback(`${opt.label.toUpperCase()} · ${opt.effectTag}`, 'shout');
    const confirmLabel = `TOUCHLINE CALL: ${opt.label.toUpperCase()} (${opt.effectTag})`;
    setBannerAlert(confirmLabel);
    window.setTimeout(() => {
      setBannerAlert((prev) => (prev === confirmLabel ? null : prev));
    }, 2100);
    applyLiveCoachingImpact(nextTactic, liveStarterIds, nextAtt, nextDef, opt.commentary);
    if (wasPlayingBeforeDecisionRef.current) {
      wasPlayingBeforeDecisionRef.current = false;
      setPlaying(true);
    }
  };

  const handleDismissDecision = () => {
    setActiveDecisionPrompt(null);
    setDecisionHeld(false);
    if (wasPlayingBeforeDecisionRef.current) {
      wasPlayingBeforeDecisionRef.current = false;
      setPlaying(true);
    }
  };

  const handleTimeout = () => {
    if (timeoutsUsed >= subRules.timeoutsPerMatch || isFinished || isReplay) return;
    hapticsService.medium();
    emitFloatingFeedback('TIMEOUT · +3 ATT/DEF', 'shout');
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

  const resolvedKits = useMemo(
    () => (franchise ? getResolvedClubKits(franchise.club) : null),
    [franchise?.club]
  );
  const userActiveKit = useMemo(
    () =>
      resolvedKits
        ? match.userIsHome
          ? resolvedKits.home
          : resolvedKits.away
        : null,
    [resolvedKits, match.userIsHome]
  );
  const effectiveHomeColor =
    match.userIsHome && userActiveKit
      ? userActiveKit.primary
      : (match.homeColor ?? '#0EA5E9');
  const effectiveAwayColor =
    !match.userIsHome && userActiveKit
      ? userActiveKit.primary
      : (match.awayColor ?? '#EF4444');

  const activeSpeedIndex = Math.max(
    0,
    SPEED_CYCLE.findIndex((entry) => entry.speed === speed)
  );
  const currentSpeedLabel = SPEED_CYCLE[activeSpeedIndex]?.label ?? '1x';
  const cycleSpeed = () => {
    const next = SPEED_CYCLE[(activeSpeedIndex + 1) % SPEED_CYCLE.length];
    setSpeed(next.speed);
  };
  const currentCameraShortLabel =
    CAMERA_OPTIONS.find((c) => c.id === cameraMode)?.shortLabel ?? 'Broadcast';
  const activeFormationObj = formations.find((f) => f.id === liveFormation);
  const activeFormationLabel = activeFormationObj?.name ?? liveFormation;

  const competitionTag =
    session.mode === 'pvp'
      ? 'PvP'
      : session.mode === 'cup'
        ? session.cupStage === 'final'
          ? 'CUP FINAL'
          : session.cupStage === 'semifinal'
            ? 'CUP SF'
            : 'CUP QF'
        : session.mode === 'scrimmage'
          ? 'SCRIMMAGE'
          : `S${match.season} R${match.round}`;

  const matchDeskReport = useMemo(() => {
    if (!isFinished) return null;
    const fullStatRows = buildSportMatchStatRows(match, 100, true);
    const shoutsCount = match.events.filter(
      (ev) => ev.type === 'tactic' && ev.text.includes('TOUCHLINE SHOUT')
    ).length;
    const avgStarterCond =
      activeStarters.length > 0
        ? Math.round(
            activeStarters.reduce((s, a) => s + a.condition, 0) / activeStarters.length
          )
        : undefined;
    return buildMatchDeskAnalysis(match, fullStatRows, {
      subsMade: subsUsed,
      shoutsUsed: shoutsCount,
      formationName: activeFormationLabel,
      avgCondition: avgStarterCond,
    });
  }, [isFinished, match, subsUsed, activeFormationLabel, activeStarters]);

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-[#060C1A]"
      role="dialog"
      aria-modal="true"
      aria-label="3D Live Broadcast Match Center"
    >
      {/* 100% Full-Viewport 3D Arena or 2D TV Broadcast Canvas */}
      <div className="absolute inset-0 h-full w-full bg-[#060C1A]">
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
            sidesSwapped={sideState.sidesSwapped}
            isPlaying={playing && !isFinished}
            isFinished={isFinished}
            playbackSpeed={speed}
          />
        ) : (
          <Match3DScene
            sportId={match.sportId}
            homeColor={effectiveHomeColor}
            homeSecondaryColor={
              match.userIsHome
                ? userActiveKit?.secondary ?? franchise?.club.secondaryColor
                : undefined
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
            theme={franchise?.vip.theme ?? 'classic_night'}
            latestEvent={latestEvent}
            sidesSwapped={sideState.sidesSwapped}
            isPlaying={playing && !isFinished}
            playbackSpeed={speed}
            onLowFpsDetected={() => {
              if (!lowFpsDismissed) setLowFpsToastVisible(true);
            }}
            onWebGLFallbackTo2D={(reason) => {
              setVisualEngine('broadcast');
              setBannerAlert(
                reason === 'context_lost'
                  ? '3D WebGL context interrupted — switched smoothly to 2D TV Broadcast'
                  : '3D WebGL unavailable — playing in 2D TV Broadcast'
              );
              window.setTimeout(() => setBannerAlert(null), 3200);
            }}
            suppressLoadingOverlay={!teamTalkDone && !isReplay && !isFinished && !playing}
          />
        )}
      </div>

      {/* Safe-Area-Aware Floating Corner HUD Layer (Zero backdrop-filter over WebGL!) */}
      <div className="safe-pad-all pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2 sm:p-2.5">
        {/* TOP ROW: Single-row Top-Left Scorebug (+ Tennis Tag) | Single-row Top-Right Floating Pills */}
        <div className="flex items-start justify-between gap-1.5">
          {/* TOP-LEFT: Compact Broadcast Scorebug + Clock + Docked Score/Card Chyrons */}
          <div className="pointer-events-none flex min-w-0 max-w-[54vw] flex-col items-start gap-1.5">
            <div className="pointer-events-auto flex min-w-0 max-w-[48vw] items-center gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-sky-400/35 bg-[#0a1222]/92 px-2 py-1 shadow-xl">
                <div className="flex min-w-0 items-center gap-1">
                  <span
                    className="h-3.5 w-1.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: effectiveHomeColor }}
                  />
                  {sideState.sidesSwapped && (
                    <span
                      title={`${match.homeTeamName} attacking left`}
                      className="shrink-0 text-[8px] leading-none text-sky-300/85"
                    >
                      ◀
                    </span>
                  )}
                  <span className="max-w-[66px] truncate font-display text-xs font-bold uppercase text-white sm:max-w-[104px]">
                    {match.homeTeamName}
                  </span>
                  {!sideState.sidesSwapped && (
                    <span
                      title={`${match.homeTeamName} attacking right`}
                      className="shrink-0 text-[8px] leading-none text-sky-300/85"
                    >
                      ▶
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-1.5 py-0.5 font-mono-num text-sm font-extrabold text-amber-300">
                  {(config.matchFormat === 'sets' || config.matchFormat === 'club_tie') && (
                    <span className="text-[8px] font-bold uppercase tracking-wider text-slate-400">
                      {config.matchFormat === 'sets' ? 'SETS' : 'TIE'}
                    </span>
                  )}
                  <span>
                    {liveHomeScore}–{liveAwayScore}
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-1">
                  {!sideState.sidesSwapped && (
                    <span
                      title={`${match.awayTeamName} attacking left`}
                      className="shrink-0 text-[8px] leading-none text-slate-400"
                    >
                      ◀
                    </span>
                  )}
                  <span className="max-w-[66px] truncate font-display text-xs font-bold uppercase text-white sm:max-w-[104px]">
                    {match.awayTeamName}
                  </span>
                  {sideState.sidesSwapped && (
                    <span
                      title={`${match.awayTeamName} attacking right`}
                      className="shrink-0 text-[8px] leading-none text-slate-400"
                    >
                      ▶
                    </span>
                  )}
                  <span
                    className="h-3.5 w-1.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: effectiveAwayColor }}
                  />
                </div>
                <span className="ml-0.5 shrink-0 rounded bg-sky-500/25 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-200">
                  {isFinished ? 'FT' : latestEvent?.clock ?? 'LIVE'}
                </span>
                {match.isDerby && (
                  <Flame
                    className="h-3 w-3 shrink-0 text-rose-400"
                    aria-label="Derby Match"
                  />
                )}
              </div>

              {/* Tennis Rubber Format Tag neatly anchored beside top-left scorebug (never collides with top-right) */}
              {config.id === 'tennis' && (
                <span className="hidden max-w-[138px] shrink-0 truncate rounded-lg border border-lime-400/40 bg-[#0a1222]/92 px-2 py-1 text-[9.5px] font-extrabold uppercase tracking-wider text-lime-300 shadow-lg sm:inline-block">
                  {(latestEvent?.period ?? 1) >= 5
                    ? 'R5 · Doubles'
                    : `R${Math.min(4, latestEvent?.period ?? 1)} · Singles`}
                </span>
              )}
            </div>

            {/* Live Match Momentum / Pressure Bar (compact broadcast strip tucked cleanly beneath scorebug) */}
            {teamTalkDone && !isFinished && visibleEvents.length >= 2 && (
              <div className="flex w-[210px] items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#0a1222]/90 px-2 py-0.5 shadow-md sm:w-[244px]">
                <span className="shrink-0 font-mono-num text-[9px] font-extrabold text-slate-200">
                  {matchMomentum.homePct}%
                </span>
                <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full transition-all duration-500"
                    style={{
                      width: `${matchMomentum.homePct}%`,
                      backgroundColor: effectiveHomeColor,
                    }}
                  />
                  <div
                    className="h-full transition-all duration-500"
                    style={{
                      width: `${matchMomentum.awayPct}%`,
                      backgroundColor: effectiveAwayColor,
                    }}
                  />
                </div>
                <span className="shrink-0 font-mono-num text-[9px] font-extrabold text-slate-200">
                  {matchMomentum.awayPct}%
                </span>
                {matchMomentum.hotStreak && (
                  <span className="shrink-0 rounded bg-amber-400/20 px-1 py-0.5 text-[8px] font-black uppercase tracking-wider text-amber-300">
                    SURGE
                  </span>
                )}
              </div>
            )}

            {/* TV Broadcast Score / Save / Tactical Chyron (tucked beneath scorebug — never blocks the pitch!) */}
            {bannerAlert && !isFinished && (() => {
              const isScoreEv = latestEvent?.type === 'score';
              const isDefEv = latestEvent?.type === 'defense';
              const stripeColor = isScoreEv
                ? latestEvent.team === 'home'
                  ? effectiveHomeColor
                  : effectiveAwayColor
                : isDefEv
                  ? '#38BDF8'
                  : '#FBBF24';
              const borderClass = isScoreEv
                ? 'border-amber-400/75'
                : isDefEv
                  ? 'border-sky-400/65'
                  : 'border-emerald-400/60';
              const textClass = isScoreEv
                ? 'text-amber-300'
                : isDefEv
                  ? 'text-sky-200'
                  : 'text-emerald-200';
              return (
                <div
                  className={`flex max-w-full items-center gap-2 rounded-xl border ${borderClass} bg-[#0a1222]/94 px-2.5 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.65)]`}
                >
                  <span
                    className="h-4 w-1 shrink-0 rounded-full"
                    style={{ backgroundColor: stripeColor }}
                  />
                  <span
                    className={`truncate font-display text-xs font-extrabold uppercase tracking-wider sm:text-sm ${textClass}`}
                  >
                    {bannerAlert}
                  </span>
                  {isScoreEv && latestEvent?.clock && (
                    <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 font-mono-num text-[9.5px] font-bold text-amber-200">
                      {latestEvent.clock}
                    </span>
                  )}
                </div>
              );
            })()}

            {/* Off-Center Side Broadcast Card: Yellow/Red Card, Penalty, Flagrant Foul, Injury Knock */}
            {activePenaltyEvent && !isFinished && (
              <MatchPenaltyOverlay
                sportId={config.id}
                event={activePenaltyEvent}
                teamName={
                  activePenaltyEvent.team === 'home' ? match.homeTeamName : match.awayTeamName
                }
                teamColor={
                  activePenaltyEvent.team === 'home' ? effectiveHomeColor : effectiveAwayColor
                }
              />
            )}

            {/* Off-Center 5-Second Touchline Decision / AI Manager Shift Card (auto-resumes cleanly at 0s) */}
            {activeDecisionPrompt && !isFinished && (
              <div className="animate-penalty-banner pointer-events-auto w-[min(86vw,345px)] overflow-hidden rounded-xl border border-amber-400/75 bg-[#0a1222]/96 p-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.85)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-amber-300">
                    <Sparkles className="h-2.5 w-2.5" />
                    {activeDecisionPrompt.badge}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDecisionHeld((h) => !h)}
                      className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase transition ${
                        decisionHeld
                          ? 'bg-sky-400 text-slate-950'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                      }`}
                      title="Hold timer for extra thinking time"
                    >
                      {decisionHeld ? 'Held' : 'Hold'}
                    </button>
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono-num text-[9.5px] font-black text-amber-200">
                      {decisionHeld ? '∞' : `${Math.max(1, Math.ceil(decisionTimeLeftMs / 1000))}s`}
                    </span>
                    <button
                      type="button"
                      onClick={handleDismissDecision}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                      aria-label="Hold shape and resume"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Smooth 5s auto-resume countdown bar */}
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-[width] duration-100 ease-linear ${
                      decisionHeld ? 'bg-sky-400' : 'bg-gradient-to-r from-amber-400 to-emerald-400'
                    }`}
                    style={{
                      width: `${decisionHeld ? 100 : Math.max(0, (decisionTimeLeftMs / DECISION_WINDOW_MS) * 100)}%`,
                    }}
                  />
                </div>

                <p className="mt-1.5 font-display text-xs font-black uppercase leading-tight text-white sm:text-sm">
                  {activeDecisionPrompt.title}
                </p>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                  {activeDecisionPrompt.description}
                </p>

                <div className="mt-2 grid grid-cols-3 gap-1">
                  {activeDecisionPrompt.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleDecisionChoice(opt)}
                      className={`rounded-lg border px-1.5 py-1.5 text-left transition ${
                        opt.recommended
                          ? 'border-emerald-400/75 bg-emerald-500/18 hover:bg-emerald-500/30'
                          : 'border-slate-700 bg-slate-900/95 hover:border-sky-400/60'
                      }`}
                    >
                      <p className="truncate text-[10px] font-extrabold leading-tight text-white">
                        {opt.label}
                      </p>
                      <p className="mt-0.5 truncate font-mono-num text-[8.5px] font-bold text-amber-200">
                        {opt.effectTag}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* TOP-RIGHT: Single Unclipped Horizontal Row (3D|2D, Broadcast ▾, 1x ▾, [swap] 5, Stats, Pause) */}
          <div className="pointer-events-auto relative flex shrink-0 flex-nowrap items-center justify-end gap-1">
            {/* Quick 3D | 2D Switch */}
            <div className="flex shrink-0 items-center rounded-xl border border-slate-700/80 bg-[#0a1222]/92 p-0.5 shadow-lg">
              <button
                type="button"
                onClick={() => setVisualEngine('3d')}
                className={`inline-flex min-h-[28px] items-center gap-0.5 rounded-lg px-1.5 py-1 text-[10px] font-extrabold transition ${
                  visualEngine === '3d'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="3D Live Match Engine"
              >
                <Box className="h-3 w-3" />
                <span>3D</span>
              </button>
              <button
                type="button"
                onClick={() => setVisualEngine('broadcast')}
                className={`inline-flex min-h-[28px] items-center gap-0.5 rounded-lg px-1.5 py-1 text-[10px] font-extrabold transition ${
                  visualEngine === 'broadcast'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="2D TV Broadcast Renderer"
              >
                <Tv className="h-3 w-3" />
                <span>2D</span>
              </button>
            </div>

            {/* Camera Dropdown (Shortened: "Broadcast ▾", hidden in 2D mode) */}
            {visualEngine === '3d' && (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPauseMenuOpen(false);
                    setCamMenuOpen((v) => !v);
                  }}
                  className={`inline-flex min-h-[32px] items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-bold shadow-lg transition ${
                    camMenuOpen
                      ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                      : 'border-slate-700/80 bg-[#0a1222]/92 text-slate-200 hover:border-sky-400/60 hover:text-white'
                  }`}
                  title="Switch 3D Camera Angle or 2D TV Broadcast"
                >
                  <Camera className="h-3 w-3 text-sky-400" />
                  <span>{currentCameraShortLabel}</span>
                  <ChevronDown className="h-3 w-3 opacity-80" />
                </button>
                {camMenuOpen && (
                  <div className="absolute right-0 top-full z-40 mt-1.5 w-44 rounded-xl border border-sky-400/35 bg-[#0a1222]/95 p-1 shadow-2xl">
                    {CAMERA_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCameraMode(opt.id);
                          setCamMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[11px] font-bold transition ${
                          cameraMode === opt.id
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {cameraMode === opt.id && (
                          <span className="text-[9px] font-black uppercase">ON</span>
                        )}
                      </button>
                    ))}
                    <div className="my-1 border-t border-slate-800" />
                    <button
                      type="button"
                      onClick={() => setVisualEngine('broadcast')}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-2 text-left text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-500/15"
                    >
                      <Tv className="h-3.5 w-3.5" />
                      <span>2D TV Broadcast</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Speed Cycle Pill (Shortened: "1x ▾") */}
            <button
              type="button"
              onClick={cycleSpeed}
              title="Tap to cycle playback speed: 0.5x · 1x · 2x · 4x"
              className="inline-flex min-h-[32px] shrink-0 items-center gap-0.5 rounded-xl border border-slate-700/80 bg-[#0a1222]/92 px-2 py-1 font-mono-num text-[10px] font-extrabold text-slate-100 shadow-lg transition hover:border-sky-400/60"
            >
              <span>{currentSpeedLabel}</span>
              <ChevronDown className="h-3 w-3 opacity-75" />
            </button>

            {/* Subs Drawer Toggle (Compact: [swap icon] 5; hidden for Tennis where maxSubs === 0) */}
            {!isFinished && !isReplay && subRules.maxSubs !== 0 && (
              <button
                type="button"
                disabled={!canSubMore || benchPlayers.length === 0}
                onClick={() => {
                  setCamMenuOpen(false);
                  setPauseMenuOpen(false);
                  setRightDrawer(null);
                  if (knockedStarterId) setSelectedOutId(knockedStarterId);
                  toggleSubsDrawer();
                }}
                title={subRules.ruleSummary}
                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-bold shadow-lg transition disabled:opacity-35 ${
                  knockedStarterId && canSubMore
                    ? 'animate-pulse border-rose-400 bg-rose-600/90 text-white'
                    : subsOpen
                      ? 'border-sky-400 bg-sky-500 text-slate-950'
                      : 'border-slate-700/80 bg-[#0a1222]/92 text-slate-200 hover:border-sky-400/60 hover:text-white'
                }`}
              >
                <ArrowLeftRight className="h-3 w-3" />
                <span className="font-mono-num">
                  {knockedStarterId && canSubMore
                    ? '!'
                    : subRules.maxSubs === 0
                      ? '0'
                      : subRules.maxSubs === null
                        ? '∞'
                        : `${subsRemaining}`}
                </span>
              </button>
            )}

            {/* Stats Drawer Toggle */}
            <button
              type="button"
              onClick={() => {
                setCamMenuOpen(false);
                setPauseMenuOpen(false);
                if (subsOpen) toggleSubsDrawer(false);
                setRightDrawer((cur) => (cur === 'stats' ? null : 'stats'));
              }}
              className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-bold shadow-lg transition ${
                rightDrawer === 'stats'
                  ? 'border-sky-400 bg-sky-500 text-slate-950'
                  : 'border-slate-700/80 bg-[#0a1222]/92 text-slate-200 hover:border-sky-400/60 hover:text-white'
              }`}
              title="Match Stats & Player Ratings"
            >
              <BarChart3 className="h-3 w-3" />
              <span className="hidden lg:inline">Stats</span>
            </button>

            {/* Pause Menu Button (Opens Pause Modal with Resume, Audio, Skip, Exit Match) */}
            <button
              id="match-pause-btn"
              type="button"
              onClick={() => {
                setCamMenuOpen(false);
                if (!pauseMenuOpen && playing && !isFinished) {
                  setPlaying(false);
                }
                setPauseMenuOpen((v) => !v);
              }}
              className={`inline-flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center gap-1 rounded-xl border px-2 py-1 text-[10px] font-extrabold shadow-lg transition ${
                pauseMenuOpen
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : 'border-slate-700/80 bg-[#0a1222]/92 text-slate-100 hover:border-sky-400'
              }`}
              title="Match Menu (Pause · Audio · Exit)"
              aria-label="Match Menu"
            >
              {playing && !isFinished && !pauseMenuOpen ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>
        </div>

        {/* FLOATING RIGHT DRAWER: Collapsible Commentary OR Stats & Ratings */}
        {rightDrawer !== null && (
          <div className="pointer-events-auto absolute bottom-14 right-2.5 top-14 z-30 flex w-[285px] max-w-[82vw] flex-col overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0a1222]/95 shadow-2xl sm:w-[330px]">
            {/* Drawer Tab Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-[#0d1629] px-2.5 py-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-950 p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setRightDrawer('commentary')}
                  className={`rounded-md px-2.5 py-1 font-bold transition ${
                    rightDrawer === 'commentary'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Commentary
                </button>
                <button
                  type="button"
                  onClick={() => setRightDrawer('stats')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold transition ${
                    rightDrawer === 'stats'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <BarChart3 className="h-3 w-3" />
                  <span>Stats</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setRightDrawer(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Pinned LIVE WIN ODDS Header (shrink-0 prevents overlap with cards below) */}
            {liveOdds && (
              <div className="shrink-0 border-b border-slate-800/90 bg-[#070d1b] px-3 py-2">
                <div className="mb-1 flex items-center justify-between text-[10px]">
                  <span className="font-bold uppercase tracking-wider text-slate-400">
                    Live Win Odds ·{' '}
                    <span className="text-sky-300">{liveOdds.momentumLabel}</span>
                  </span>
                  <span className="font-mono-num font-extrabold">
                    <span className="text-emerald-300">{liveOdds.winPct}%</span>
                    {liveOdds.allowDraws && liveOdds.drawPct > 0 && (
                      <span className="text-slate-300"> / {liveOdds.drawPct}%</span>
                    )}
                    <span className="text-[#FF6B6B]"> / {liveOdds.lossPct}%</span>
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
                    className="bg-[#FF6B6B] transition-all duration-500"
                    style={{ width: `${liveOdds.lossPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Drawer Body with generous top padding so top card never clips beneath Live Win Odds */}
            {rightDrawer === 'commentary' ? (
              <div
                ref={feedRef}
                className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3 pt-3"
              >
                {visibleEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-snug ${
                      ev.type === 'score'
                        ? 'border-sky-500/40 bg-sky-950/50 text-white'
                        : ev.type === 'drama'
                          ? ev.dramaKind === 'red_card'
                            ? 'border-rose-500/80 bg-rose-950/70 font-semibold text-rose-100'
                            : ev.dramaKind === 'card'
                              ? 'border-yellow-400/50 bg-yellow-950/40 text-yellow-200'
                              : 'border-rose-500/50 bg-rose-950/45 text-rose-200'
                          : ev.type === 'tactic'
                            ? 'border-amber-500/40 bg-amber-950/35 text-amber-200'
                            : 'border-slate-800/80 bg-slate-900/75 text-slate-200'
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
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-3 pt-3 text-xs">
                {match.stats && (
                  <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/85 p-3">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span className="truncate text-sky-300">{match.homeTeamName}</span>
                      <span>Match Stats</span>
                      <span className="truncate text-rose-300">{match.awayTeamName}</span>
                    </div>
                    {buildSportMatchStatRows(match, progressPct, isFinished).map((stat) => {
                      const tot = Math.max(0.1, Number(stat.h) + Number(stat.a));
                      const hPct = Math.round((Number(stat.h) / tot) * 100);
                      return (
                        <div key={stat.label} className="space-y-1">
                          <div className="flex items-center justify-between font-mono-num text-[11px]">
                            <span className="font-bold text-white">
                              {stat.h}
                              {stat.suffix}
                            </span>
                            <span className="font-sans text-[10px] text-slate-400">
                              {stat.label}
                            </span>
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

                {match.playerRatings && match.playerRatings.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/85 p-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <Star className="h-3 w-3" />
                        Squad Ratings
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {isFinished ? 'Final' : 'Projected'}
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
                                : 'bg-slate-900/80'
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
                            <div className="flex shrink-0 items-center gap-1.5 font-mono-num">
                              {pr.goalsOrPoints > 0 && (
                                <span className="text-[10px] text-emerald-300">
                                  +{pr.goalsOrPoints}
                                </span>
                              )}
                              {pr.stops > 0 && (
                                <span className="text-[10px] text-sky-300">{pr.stops}S</span>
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
          </div>
        )}

        {/* FLOATING SUBSTITUTION DRAWER */}
        {subsOpen && !isFinished && (
          <div className="pointer-events-auto absolute bottom-14 left-1/2 z-30 max-h-[62dvh] w-[min(92vw,540px)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-sky-400/40 bg-[#0a1222]/96 p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between text-xs">
              <div>
                <p className="font-bold text-white">Live Substitution Bench · Clock Paused</p>
                <p className="text-[10px] text-sky-300">{subRules.ruleSummary}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleSubsDrawer(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase text-rose-300">
                  1. Coming OFF
                </p>
                <div className="space-y-1">
                  {activeStarters.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedOutId(p.id)}
                      className={`flex w-full items-center justify-between rounded-lg border px-2 py-1.5 text-left text-[11px] ${
                        selectedOutId === p.id
                          ? 'border-rose-400 bg-rose-950/50 text-white'
                          : 'border-slate-800 bg-slate-900 text-slate-200'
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
                  2. Coming ON
                </p>
                <div className="space-y-1">
                  {benchPlayers.map((p) => {
                    const lockedNoReEntry =
                      !subRules.allowReEntry && subbedOutIds.includes(p.id);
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
                          {lockedNoReEntry && ' (Off)'}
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

        {/* MOBILE LOW-FPS NON-BLOCKING 2D HELPER TOAST */}
        {lowFpsToastVisible && visualEngine === '3d' && !isFinished && (
          <div className="pointer-events-auto absolute left-1/2 top-14 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-amber-400/50 bg-[#0a1222]/95 px-3 py-1.5 text-[11px] text-slate-100 shadow-2xl">
            <span className="font-semibold text-amber-200">
              Smooth 60 FPS tip: Switch to 2D TV Broadcast?
            </span>
            <button
              type="button"
              onClick={() => setVisualEngine('broadcast')}
              className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Switch 2D
            </button>
            <button
              type="button"
              onClick={() => {
                setLowFpsToastVisible(false);
                setLowFpsDismissed(true);
              }}
              className="rounded p-0.5 text-slate-400 hover:text-white"
              aria-label="Dismiss FPS tip"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* CENTER OVERLAYS: Pause Menu / Formation / Pre-Match Team Talk / Period Break / Full-Time Report */}
        <div className="pointer-events-none flex flex-col items-center justify-end gap-2">
          {/* Pause Modal (Resume, Audio Toggle, Skip to FT, Exit Match) */}
          {pauseMenuOpen && (
            <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-sky-400/50 bg-[#0a1222] p-3.5 shadow-2xl">
              <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-extrabold uppercase tracking-wider text-white">
                    Match Paused
                  </p>
                  <p className="truncate text-[10px] font-semibold text-sky-300">
                    {competitionTag}{activeFormationLabel ? ` · ${activeFormationLabel}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPauseMenuOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="Close pause menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {!isFinished && (
                  <button
                    type="button"
                    onClick={() => {
                      setPauseMenuOpen(false);
                      setPeriodBreakPrompt(null);
                      if (!teamTalkDone) setTeamTalkDone(true);
                      setPlaying(true);
                    }}
                    className="col-span-2 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-sky-400"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Resume Match</span>
                  </button>
                )}

                <button
                  type="button"
                  data-sfx="none"
                  onClick={() => {
                    const next = soundEngine.toggleMute();
                    if (!next.muted) soundEngine.play('ui_click');
                  }}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    audioMuted
                      ? 'border-rose-500/45 bg-rose-950/60 text-rose-200 hover:text-white'
                      : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200 hover:border-emerald-400'
                  }`}
                >
                  {audioMuted ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                  <span>{audioMuted ? 'Audio Off' : 'Audio On'}</span>
                </button>

                {!isFinished && canSkipToEnd ? (
                  <button
                    id="skip-match-btn"
                    type="button"
                    onClick={() => {
                      setPauseMenuOpen(false);
                      setVisibleCount(match.events.length);
                      setPeriodBreakPrompt(null);
                      setPlaying(false);
                    }}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/20 px-3 py-1.5 text-xs font-extrabold text-amber-200 hover:bg-amber-500/30"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>Skip to FT</span>
                  </button>
                ) : (
                  <div className="flex items-center justify-center rounded-xl border border-slate-800 bg-slate-950/60 px-2 py-1.5 text-[10px] font-semibold text-slate-400">
                    {isFinished ? 'Full-Time Reached' : 'Skip unlocks at 50%'}
                  </div>
                )}

                <button
                  id="close-match-modal-btn"
                  type="button"
                  onClick={onClose}
                  className="col-span-2 inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/50 px-3 py-1.5 text-xs font-extrabold text-rose-200 hover:bg-rose-600 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Exit Match</span>
                </button>
              </div>
            </div>
          )}

          {/* In-Game Tactical Formation Picker Modal (Replaces native Android <select> dialog) */}
          {!pauseMenuOpen && formationMenuOpen && !isFinished && !isReplay && (
            <div className="pointer-events-auto max-h-[82vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-sky-400/55 bg-[#0a1222] p-2 shadow-[0_18px_48px_rgba(2,6,23,0.92)]">
              <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5">
                <p className="truncate font-display text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                  {config.shortName} · Tactical Formation
                </p>
                <button
                  type="button"
                  onClick={() => setFormationMenuOpen(false)}
                  aria-label="Close formation picker"
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:border-sky-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {formations.map((f) => {
                  const isActive = f.id === liveFormation;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        handleFormationSwitch(f.id);
                        setFormationMenuOpen(false);
                      }}
                      className={`rounded-xl border p-1.5 text-left transition ${
                        isActive
                          ? 'border-sky-400 bg-sky-500/20 ring-1 ring-sky-400/50'
                          : 'border-slate-800 bg-slate-950/90 hover:border-sky-400/60 hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-[11px] font-extrabold leading-tight text-white">
                          {f.name}
                        </span>
                        {isActive && (
                          <span className="shrink-0 rounded bg-sky-400 px-1 py-[1px] text-[7.5px] font-black uppercase text-slate-950">
                            On
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[9px] leading-tight text-slate-300">
                        {f.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1 font-mono-num text-[8.5px] font-bold">
                        <span className="rounded bg-amber-500/15 px-1 py-[1px] text-amber-200">
                          ATT {f.attackMod >= 0 ? `+${f.attackMod}` : f.attackMod}
                        </span>
                        <span className="rounded bg-emerald-500/15 px-1 py-[1px] text-emerald-200">
                          DEF {f.defenseMod >= 0 ? `+${f.defenseMod}` : f.defenseMod}
                        </span>
                        <span className="rounded bg-sky-500/15 px-1 py-[1px] text-sky-200">
                          CTRL {f.controlMod >= 0 ? `+${f.controlMod}` : f.controlMod}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pre-Match Locker Room Team Talk + Sport-Accurate Start CTA Floating Card (Opaque solid surface — zero bleed-through) */}
          {!pauseMenuOpen && !formationMenuOpen && !teamTalkDone && !isReplay && !isFinished && !playing && (() => {
            const startCopy =
              config.id === 'basketball'
                ? { ready: 'Ready for Tip-Off', cta: 'Tip Off' }
                : config.id === 'ice_hockey'
                  ? { ready: 'Ready for Faceoff', cta: 'Drop Puck' }
                  : config.id === 'volleyball' || config.id === 'tennis'
                    ? { ready: 'Ready for First Serve', cta: 'First Serve' }
                    : config.id === 'water_polo'
                      ? { ready: 'Ready for Swim-Off', cta: 'Swim Off' }
                      : config.id === 'handball'
                        ? { ready: 'Ready for Throw-Off', cta: 'Throw Off' }
                        : { ready: 'Ready for Kickoff', cta: 'Kick Off' };
            return (
              <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-amber-400/60 bg-[#0a1222] p-2.5 shadow-[0_16px_44px_rgba(2,6,23,0.92)]">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-display text-xs font-extrabold uppercase tracking-wider text-amber-300">
                      Locker Room Team Talk · {startCopy.ready}
                    </p>
                    <p className="truncate text-[10px] text-slate-300">
                      Pick a 1-time motivational boost or start straight away.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTeamTalkDone(true);
                      setPlaying(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-green-500 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-slate-950 shadow-lg hover:brightness-110"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{startCopy.cta}</span>
                  </button>
                </div>

                {/* Per-Match Length Override (pre-selected from Settings default; instant 1-tap switch before kickoff) */}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-slate-800 bg-slate-950/90 px-2 py-1">
                  <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-300">
                    Match Length ·{' '}
                    <span className="font-mono-num text-amber-300">
                      {matchLengthPreset.approxDuration}
                    </span>
                  </span>
                  <div className="flex items-center gap-1">
                    {MATCH_LENGTH_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreMatchLength(preset.id)}
                        title={`${preset.label} (${preset.approxDuration}) — ${preset.description}`}
                        className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-extrabold transition ${
                          matchLength === preset.id
                            ? 'border-amber-300 bg-amber-400 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        {preset.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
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
                    className="rounded-xl border border-amber-500/35 bg-slate-950 px-2 py-1.5 text-left transition hover:border-amber-400"
                  >
                    <p className="truncate text-[10.5px] font-bold text-white">{opt.title}</p>
                    <p className="text-[9px] font-semibold text-amber-200/85">
                      +{opt.attackDelta} ATT · +{opt.defenseDelta} DEF
                    </p>
                  </button>
                ))}
                </div>
              </div>
            );
          })()}

          {/* Half-Time / Period-Break Auto-Pause Locker-Room Team Talk Panel */}
          {!pauseMenuOpen && !formationMenuOpen && periodBreakPrompt && !isFinished && !playing && (() => {
            const breakUserScore = match.userIsHome ? liveHomeScore : liveAwayScore;
            const breakOppScore = match.userIsHome ? liveAwayScore : liveHomeScore;
            const breakDiff = breakUserScore - breakOppScore;
            const talkOptions = getPeriodBreakTalkOptions(breakDiff);
            const resumeSfx: SoundEffectId =
              config.id === 'basketball' || config.id === 'ice_hockey'
                ? 'arena_buzzer'
                : 'referee_whistle';
            const statusTone =
              breakDiff > 0
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                : breakDiff < 0
                  ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                  : 'border-amber-400/50 bg-amber-500/20 text-amber-200';
            const statusText =
              breakDiff > 0
                ? `Leading +${breakDiff}`
                : breakDiff < 0
                  ? `Trailing ${breakDiff}`
                  : 'Level';

            return (
              <div className="pointer-events-auto w-full max-w-xl space-y-2 rounded-2xl border border-sky-400/70 bg-[#0a1222]/96 p-3 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-display text-xs font-extrabold uppercase tracking-wider text-sky-300">
                        Locker Room · Tactical Break
                      </p>
                      <span
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono-num text-[9px] font-black uppercase ${statusTone}`}
                      >
                        {statusText}
                      </span>
                    </div>
                    <p className="truncate text-[10.5px] text-slate-200">{periodBreakPrompt}</p>
                  </div>
                  <button
                    type="button"
                    data-sfx="none"
                    onClick={() => {
                      soundEngine.play(resumeSfx);
                      setPeriodBreakPrompt(null);
                      setPlaying(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-400 px-3 py-1.5 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-sky-300"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Resume</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {talkOptions.map((opt: PeriodBreakTalkOption) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-sfx="none"
                      onClick={() => {
                        const nextAtt = attackDelta + opt.attackDelta;
                        const nextDef = defenseDelta + opt.defenseDelta;
                        setAttackDelta(nextAtt);
                        setDefenseDelta(nextDef);
                        applyLiveCoachingImpact(
                          liveTactic,
                          liveStarterIds,
                          nextAtt,
                          nextDef,
                          `INTERVAL TALK — ${opt.title.toUpperCase()}: ${opt.quote} (${opt.reaction})`,
                          liveFormation,
                          resumeSfx
                        );
                        setPeriodBreakPrompt(null);
                        setPlaying(true);
                      }}
                      className={`relative rounded-xl border px-2.5 py-2 text-left transition ${
                        opt.recommended
                          ? 'border-emerald-400/75 bg-emerald-950/50 hover:border-emerald-300'
                          : 'border-sky-400/35 bg-slate-950/90 hover:border-sky-300'
                      }`}
                    >
                      {opt.recommended && (
                        <span className="absolute -top-2 right-2 rounded-full bg-emerald-400 px-1.5 py-[1px] text-[7.5px] font-black uppercase text-slate-950">
                          Recommended
                        </span>
                      )}
                      <p className="truncate text-[10.5px] font-extrabold text-white">{opt.title}</p>
                      <p className="truncate text-[9px] text-slate-300">{opt.subtitle}</p>
                      <p className="mt-0.5 font-mono-num text-[9px] font-bold text-emerald-300">
                        {opt.attackDelta > 0 ? `+${opt.attackDelta} ATT` : ''}
                        {opt.attackDelta > 0 && opt.defenseDelta > 0 ? ' · ' : ''}
                        {opt.defenseDelta > 0 ? `+${opt.defenseDelta} DEF` : ''}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Full-Time Floating Summary & Return / Trophy CTA */}
          {!pauseMenuOpen && isFinished && (
            <div className="pointer-events-auto max-h-[82vh] w-full max-w-xl space-y-2 overflow-y-auto rounded-2xl border border-sky-400/45 bg-[#0a1222]/96 p-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`shrink-0 rounded-lg px-2.5 py-0.5 font-display text-xs font-extrabold uppercase tracking-wider ${
                      userScore > oppScore
                        ? 'bg-emerald-500/25 text-emerald-300'
                        : userScore === oppScore
                          ? 'bg-amber-500/25 text-amber-300'
                          : 'bg-rose-500/25 text-[#FF6B6B]'
                    }`}
                  >
                    {outcomeLabel}
                  </span>
                  <span className="truncate font-mono-num text-sm font-black text-white">
                    {match.homeTeamName} {liveHomeScore} – {liveAwayScore} {match.awayTeamName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setRightDrawer((cur) => (cur === 'stats' ? null : 'stats'))}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-bold text-sky-300 hover:border-sky-400"
                >
                  <BarChart3 className="h-3 w-3" />
                  <span>Ratings</span>
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-1.5">
                  <Users className="mx-auto h-3 w-3 text-slate-400" />
                  <p className="font-mono-num text-xs font-bold text-white">
                    <RollingNumber value={match.financials.attendance} durationMs={520} />
                  </p>
                  <p className="text-[9px] text-slate-400">Crowd</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-1.5">
                  <Ticket className="mx-auto h-3 w-3 text-emerald-400" />
                  <p className="font-mono-num text-xs font-bold text-emerald-300">
                    <RollingNumber
                      value={match.financials.ticketIncome}
                      durationMs={560}
                      format={(v) => `+${formatCurrency(v, true)}`}
                    />
                  </p>
                  <p className="text-[9px] text-slate-400">Tickets</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-1.5">
                  <TrendingUp className="mx-auto h-3 w-3 text-sky-400" />
                  <p className="font-mono-num text-xs font-bold text-slate-200">
                    <RollingNumber
                      value={match.financials.netProfit}
                      durationMs={600}
                      format={(v) => `${v >= 0 ? '+' : ''}${formatCurrency(v, true)}`}
                    />
                  </p>
                  <p className="text-[9px] text-slate-400">Net Gate</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-1.5">
                  <Award className="mx-auto h-3 w-3 text-amber-400" />
                  <p className="font-mono-num text-xs font-bold text-amber-300">
                    <RollingNumber
                      value={match.financials.prestigeDelta}
                      durationMs={520}
                      format={(v) => `+${v}`}
                    />
                  </p>
                  <p className="text-[9px] text-slate-400">Prestige</p>
                </div>
              </div>

              {/* Compact 3-Bullet Match Desk Analysis (Telemetry-Driven, All 7 Sports) */}
              {matchDeskReport && (
                <div className="space-y-1.5 rounded-xl border border-slate-800/90 bg-slate-950/90 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                      Match Desk Analysis
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                      {config.shortName} Telemetry
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {matchDeskReport.bullets.map((bullet) => {
                      const dotClass =
                        bullet.tone === 'positive'
                          ? 'bg-emerald-400'
                          : bullet.tone === 'warning'
                            ? 'bg-amber-400'
                            : 'bg-sky-400';
                      const labelClass =
                        bullet.tone === 'positive'
                          ? 'text-emerald-300'
                          : bullet.tone === 'warning'
                            ? 'text-amber-300'
                            : 'text-sky-300';
                      return (
                        <li
                          key={bullet.category}
                          className="flex items-start gap-1.5 text-[10.5px] leading-snug text-slate-200"
                        >
                          <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
                          <span>
                            <strong className={`font-bold ${labelClass}`}>{bullet.category}:</strong>{' '}
                            {bullet.text}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div className="flex items-center gap-2">
                {userScore > oppScore && franchise && (
                  <button
                    type="button"
                    onClick={() => {
                      void shareBragCard({
                        kind: 'rivalry',
                        club: franchise.club,
                        eyebrow: match.isDerby
                          ? `${config.shortName} · Rivalry Victory`
                          : `${config.shortName} · Full-Time Victory`,
                        headline: `${match.homeTeamName} ${liveHomeScore} – ${liveAwayScore} ${match.awayTeamName}`,
                        subtitle: `${config.name} · Attendance ${match.financials.attendance.toLocaleString()}`,
                        highlightBadge: match.isDerby
                          ? `DERBY TRIUMPH · +${match.financials.prestigeDelta} PRESTIGE`
                          : `VICTORY · +${formatCurrency(match.financials.ticketIncome, true)} GATE`,
                        statPills: [
                          config.shortName,
                          `Crowd ${match.financials.attendance.toLocaleString()}`,
                          `+${match.financials.prestigeDelta} Prestige`,
                        ],
                        accentHex: match.isDerby ? '#F59E0B' : '#38BDF8',
                      });
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-2.5 text-xs font-extrabold text-sky-200 transition hover:bg-sky-500/25"
                    title="Share Match Victory Card"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </button>
                )}
                {matchDeskReport?.recommendedAction && onNavigateTab && !isReplay && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('roster');
                    }}
                    className="shrink-0 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2.5 text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/25"
                  >
                    {matchDeskReport.recommendedAction.label}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className={`flex-1 rounded-xl py-2.5 text-xs font-extrabold transition ${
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
            </div>
          )}
        </div>

        {/* BOTTOM ROW: Bottom-Left Posture/Formation/Shouts | Wide Bottom-Center Live Ticker | Bottom-Right Commentary Button */}
        <div className="flex items-end justify-between gap-2 pb-1">
          {/* BOTTOM-LEFT: Tactical Posture (ATT | BAL | DEF) + Live Formation Switcher + Collapsible Shouts */}
          <div className="pointer-events-auto flex shrink-0 flex-col items-start gap-1">
            {shoutsOpen && !isFinished && !isReplay && (
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-700/80 bg-[#0a1222]/92 p-1 shadow-xl">
                <button
                  type="button"
                  disabled={!shoutStatus.available}
                  onClick={() => {
                    handleShout('push_forward');
                    if (window.innerWidth < 1024) setShoutsOpen(false);
                  }}
                  title="+5 ATT surge"
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 disabled:opacity-35"
                >
                  <Flame className="h-3 w-3" />
                  <span>Push!</span>
                </button>
                <button
                  type="button"
                  disabled={!shoutStatus.available}
                  onClick={() => {
                    handleShout('demand_more');
                    if (window.innerWidth < 1024) setShoutsOpen(false);
                  }}
                  title="+4 ATT / +2 DEF comeback intensity"
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300 disabled:opacity-35"
                >
                  <Megaphone className="h-3 w-3" />
                  <span>Demand!</span>
                </button>
                <button
                  type="button"
                  disabled={!shoutStatus.available}
                  onClick={() => {
                    handleShout('tighten_up');
                    if (window.innerWidth < 1024) setShoutsOpen(false);
                  }}
                  title="+5 DEF lockdown"
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 disabled:opacity-35"
                >
                  <Shield className="h-3 w-3" />
                  <span>Tighten!</span>
                </button>
                <button
                  type="button"
                  disabled={!shoutStatus.available}
                  onClick={() => {
                    handleShout('calm_control');
                    if (window.innerWidth < 1024) setShoutsOpen(false);
                  }}
                  title="+2 ATT / +4 DEF calm composure"
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300 disabled:opacity-35"
                >
                  <Scale className="h-3 w-3" />
                  <span>Calm</span>
                </button>
                {!shoutStatus.available && shoutStatus.eventsRemaining > 0 && (
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-slate-400">
                    {shoutStatus.eventsRemaining} plays
                  </span>
                )}
                {subRules.timeoutsPerMatch > 0 && (
                  <button
                    type="button"
                    disabled={timeoutsUsed >= subRules.timeoutsPerMatch}
                    onClick={handleTimeout}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200 disabled:opacity-35"
                  >
                    <Clock className="h-3 w-3" />
                    <span>TO ({subRules.timeoutsPerMatch - timeoutsUsed})</span>
                  </button>
                )}
              </div>
            )}

            {!isFinished && !isReplay && (
              <div className="flex items-center gap-1 rounded-xl border border-slate-700/80 bg-[#0a1222]/92 p-1 shadow-xl">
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
                      onClick={() => handleTacticSwitch(t.id)}
                      className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${
                        active
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
                {formations.length > 1 && (
                  <>
                    <div className="mx-0.5 h-4 w-px bg-slate-700/80" />
                    <button
                      type="button"
                      onClick={() => {
                        setCamMenuOpen(false);
                        setPauseMenuOpen(false);
                        setFormationMenuOpen((v) => !v);
                      }}
                      className={`inline-flex min-h-[28px] max-w-[110px] items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition sm:max-w-[140px] ${
                        formationMenuOpen
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-slate-900/90 text-sky-300 hover:bg-slate-800 hover:text-white'
                      }`}
                      aria-label="Open live formation selector"
                      aria-expanded={formationMenuOpen}
                    >
                      <span className="truncate">{activeFormationLabel}</span>
                      <ChevronDown
                        className={`h-3 w-3 shrink-0 transition-transform ${
                          formationMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </>
                )}
                <div className="mx-0.5 h-4 w-px bg-slate-700/80" />
                <button
                  type="button"
                  onClick={() => setShoutsOpen((v) => !v)}
                  className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${
                    shoutsOpen
                      ? 'bg-amber-400 text-slate-950'
                      : shoutStatus.available
                        ? 'text-amber-300 hover:bg-slate-800'
                        : 'text-slate-500'
                  }`}
                  title={
                    shoutStatus.available
                      ? 'Toggle Touchline Shouts'
                      : shoutStatus.eventsRemaining > 0
                        ? `Shouts recharging (${shoutStatus.eventsRemaining} plays)`
                        : 'Shouts recharge next period'
                  }
                >
                  <Megaphone className="h-3 w-3" />
                  <span>
                    {shoutStatus.available || shoutStatus.eventsRemaining === 0
                      ? 'Shouts'
                      : `Shouts (${shoutStatus.eventsRemaining})`}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* BOTTOM-CENTER: Wide Live Commentary Ticker (reclaims ~140px with WIN ODDS moved inside drawer) */}
          {rightDrawer === null && latestEvent && teamTalkDone && !periodBreakPrompt && !isFinished && (
            <div className="pointer-events-none hidden min-w-0 flex-1 max-w-[54vw] items-center gap-1.5 rounded-xl border border-slate-700/75 bg-[#0a1222]/90 px-2.5 py-1.5 text-[10.5px] text-slate-100 shadow-lg sm:flex">
              <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 font-mono-num text-[9.5px] font-bold text-sky-400">
                {latestEvent.clock}
              </span>
              <span className="min-w-0 flex-1 truncate">{latestEvent.text}</span>
            </div>
          )}

          {/* BOTTOM-RIGHT: Collapsible Commentary & Win Odds Drawer Toggle */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCamMenuOpen(false);
                setPauseMenuOpen(false);
                if (subsOpen) toggleSubsDrawer(false);
                setRightDrawer((cur) => (cur === 'commentary' ? null : 'commentary'));
              }}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[10.5px] font-extrabold shadow-xl transition ${
                rightDrawer === 'commentary'
                  ? 'border-sky-400 bg-sky-500 text-slate-950'
                  : 'border-sky-400/35 bg-[#0a1222]/90 text-slate-100 hover:border-sky-400'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Commentary</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono-num text-[9px] font-black ${
                  rightDrawer === 'commentary'
                    ? 'bg-slate-950/25 text-slate-950'
                    : 'bg-sky-500/20 text-sky-300'
                }`}
              >
                {visibleEvents.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Slim Hairline Match Progress Bar Anchored Along Bottom Edge */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-1 bg-slate-900/90">
        <div
          className="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-emerald-400 transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
        <div
          className="absolute inset-y-0 left-1/2 w-[2px] bg-amber-300/70"
          title="Half-Time / Midpoint"
        />
      </div>
    </div>
  );
};
