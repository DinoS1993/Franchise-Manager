import type { MatchEvent, SportId } from '../types/game';

export type SoundEffectId =
  | 'ui_click'
  | 'ui_tab'
  | 'ui_confirm'
  | 'ui_cancel'
  | 'ui_reward'
  | 'ui_error'
  | 'ui_contract'
  | 'ui_upgrade'
  | 'trophy_brass'
  | 'referee_whistle'
  | 'referee_kickoff'
  | 'referee_halftime'
  | 'referee_fulltime'
  | 'arena_buzzer'
  | 'goal_celebration'
  | 'basket_celebration'
  | 'hockey_goal'
  | 'volleyball_point'
  | 'tennis_point'
  | 'opponent_score'
  | 'yellow_card'
  | 'red_card'
  | 'injury'
  | 'crowd_cheer'
  | 'derby_hype'
  | 'defense_save'
  | 'coach_shout'
  | 'victory_fanfare'
  | 'walkout_reveal';

export interface AudioSettings {
  muted: boolean;
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1 (stadium ambience / crowd bed)
  sfxVolume: number; // 0..1 (whistles, buzzers, horns, UI clicks)
  sfxEnabled: boolean;
  crowdEnabled: boolean;
}

export const AUDIO_STORAGE_KEY = 'franchise_manager_audio_v1';

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  muted: false,
  masterVolume: 0.72,
  musicVolume: 0.7,
  sfxVolume: 0.85,
  sfxEnabled: true,
  crowdEnabled: true,
};

type SettingsListener = (settings: AudioSettings) => void;

class SportsSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private settings: AudioSettings;
  private listeners = new Set<SettingsListener>();

  // Ambient live-match crowd bed
  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdActive = false;
  private crowdPulseMultiplier = 1.0;
  private crowdIsDerby = false;
  private crowdDuckRatio = 1.0;
  private crowdDuckTimer: number | null = null;

  // Throttle menu click spam slightly (min 35ms between rapid clicks)
  private lastClickMs = 0;

  constructor() {
    this.settings = this.loadSettings();
  }

  private loadSettings(): AudioSettings {
    if (typeof window === 'undefined') return { ...DEFAULT_AUDIO_SETTINGS };
    try {
      const raw = window.localStorage.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      return {
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_AUDIO_SETTINGS.muted,
        masterVolume:
          typeof parsed.masterVolume === 'number' && Number.isFinite(parsed.masterVolume)
            ? Math.max(0, Math.min(1, parsed.masterVolume))
            : DEFAULT_AUDIO_SETTINGS.masterVolume,
        musicVolume:
          typeof parsed.musicVolume === 'number' && Number.isFinite(parsed.musicVolume)
            ? Math.max(0, Math.min(1, parsed.musicVolume))
            : DEFAULT_AUDIO_SETTINGS.musicVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)
            ? Math.max(0, Math.min(1, parsed.sfxVolume))
            : DEFAULT_AUDIO_SETTINGS.sfxVolume,
        sfxEnabled:
          typeof parsed.sfxEnabled === 'boolean'
            ? parsed.sfxEnabled
            : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
        crowdEnabled:
          typeof parsed.crowdEnabled === 'boolean'
            ? parsed.crowdEnabled
            : DEFAULT_AUDIO_SETTINGS.crowdEnabled,
      };
    } catch {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
  }

  private saveSettings(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage failures
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public updateSettings(patch: Partial<AudioSettings>): AudioSettings {
    this.settings = {
      ...this.settings,
      ...patch,
      masterVolume:
        patch.masterVolume !== undefined
          ? Math.max(0, Math.min(1, patch.masterVolume))
          : this.settings.masterVolume,
      musicVolume:
        patch.musicVolume !== undefined
          ? Math.max(0, Math.min(1, patch.musicVolume))
          : this.settings.musicVolume,
      sfxVolume:
        patch.sfxVolume !== undefined
          ? Math.max(0, Math.min(1, patch.sfxVolume))
          : this.settings.sfxVolume,
    };
    this.saveSettings();
    this.syncAmbienceVolume();
    for (const listener of this.listeners) {
      listener(this.getSettings());
    }
    return this.getSettings();
  }

  public toggleMute(): AudioSettings {
    return this.updateSettings({ muted: !this.settings.muted });
  }

  public subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Lazily creates and unlocks the Web Audio context after a user gesture.
   */
  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  /**
   * Suspends Web Audio cleanly when app is minimized/backgrounded on Android or mobile web,
   * and resumes automatically on return without dropping the crowd bed.
   */
  public setAppActive(isActive: boolean): void {
    if (!this.ctx) return;
    if (!isActive) {
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => undefined);
      }
    } else if (!this.settings.muted && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  private getNoiseBuffer(ctx: AudioContext, pink: boolean): AudioBuffer {
    if (pink && this.pinkNoiseBuffer && this.pinkNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.pinkNoiseBuffer;
    }
    if (!pink && this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const seconds = pink ? 4 : 2;
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      if (!pink) {
        for (let i = 0; i < length; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
      } else {
        // Paul Kellet's refined pink noise filter for warm, organic stadium crowd sound
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          b4 = 0.55 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
      }
    }

    if (pink) this.pinkNoiseBuffer = buffer;
    else this.noiseBuffer = buffer;
    return buffer;
  }

  private getEffectiveGain(scale = 1, channel: 'sfx' | 'music' = 'sfx'): number {
    if (this.settings.muted || this.settings.masterVolume <= 0.001) return 0;
    const channelVol =
      channel === 'music' ? (this.settings.musicVolume ?? 0.7) : (this.settings.sfxVolume ?? 0.85);
    return Math.max(0, Math.min(1, this.settings.masterVolume * channelVol * scale));
  }

  // ---------------------------------------------------------------------------
  // Low-level acoustic synthesis primitives
  // ---------------------------------------------------------------------------

  private playTone(
    ctx: AudioContext,
    opts: {
      freq: number;
      endFreq?: number;
      type?: OscillatorType;
      startTime: number;
      duration: number;
      gain: number;
      attack?: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freq, opts.startTime);
    if (opts.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.endFreq),
        opts.startTime + opts.duration
      );
    }

    const attack = opts.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, opts.startTime);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, opts.gain), opts.startTime + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.02);
  }

  /**
   * Authentic referee pea-whistle: dual detuned high oscillators modulated by a ~29Hz pea trill
   * layered with narrow-band breath noise.
   */
  private playPeaWhistleBlast(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    volume: number,
    baseFreq = 2860
  ): void {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, startTime);
    master.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    master.gain.setValueAtTime(volume * 0.92, startTime + Math.max(0.02, duration - 0.04));
    master.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    master.connect(ctx.destination);

    // Pea-ball trill LFO (~29 Hz amplitude/pitch warble)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(29, startTime);
    lfoGain.gain.setValueAtTime(115, startTime);
    lfo.connect(lfoGain);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(baseFreq, startTime);
    osc2.frequency.setValueAtTime(baseFreq * 1.045, startTime);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    g1.gain.value = 0.65;
    g2.gain.value = 0.25;
    osc1.connect(g1).connect(master);
    osc2.connect(g2).connect(master);

    // Breath air hiss around whistle resonance
    const breath = ctx.createBufferSource();
    breath.buffer = this.getNoiseBuffer(ctx, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(baseFreq, startTime);
    bp.Q.value = 6;
    const bg = ctx.createGain();
    bg.gain.value = 0.22;
    breath.connect(bp).connect(bg).connect(master);

    lfo.start(startTime);
    osc1.start(startTime);
    osc2.start(startTime);
    breath.start(startTime);

    const stopAt = startTime + duration + 0.03;
    lfo.stop(stopAt);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    breath.stop(stopAt);
  }

  /**
   * Organic stadium crowd swell/roar/gasp using filtered pink noise.
   */
  private playCrowdBurst(
    ctx: AudioContext,
    opts: {
      startTime: number;
      duration: number;
      volume: number;
      startFreq: number;
      peakFreq: number;
      endFreq: number;
      q?: number;
      attack?: number;
    }
  ): void {
    if (!this.settings.crowdEnabled) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx, true);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = opts.q ?? 1.25;
    filter.frequency.setValueAtTime(opts.startFreq, opts.startTime);
    filter.frequency.exponentialRampToValueAtTime(
      opts.peakFreq,
      opts.startTime + opts.duration * 0.28
    );
    filter.frequency.exponentialRampToValueAtTime(
      opts.endFreq,
      opts.startTime + opts.duration
    );

    const g = ctx.createGain();
    const attack = opts.attack ?? Math.min(0.18, opts.duration * 0.2);
    g.gain.setValueAtTime(0.0001, opts.startTime);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, opts.volume), opts.startTime + attack);
    g.gain.setValueAtTime(
      Math.max(0.0002, opts.volume * 0.85),
      opts.startTime + opts.duration * 0.62
    );
    g.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(opts.startTime);
    src.stop(opts.startTime + opts.duration + 0.05);
  }

  private playBrassChord(
    ctx: AudioContext,
    freqs: number[],
    startTime: number,
    duration: number,
    volume: number,
    cutoff = 1900
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff * 0.65, startTime);
    filter.frequency.exponentialRampToValueAtTime(cutoff, startTime + 0.08);
    filter.frequency.exponentialRampToValueAtTime(cutoff * 0.55, startTime + duration);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, startTime);
    master.gain.linearRampToValueAtTime(volume, startTime + 0.03);
    master.gain.setValueAtTime(volume * 0.85, startTime + duration * 0.65);
    master.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    filter.connect(master).connect(ctx.destination);

    const perOsc = 1 / Math.max(1, freqs.length);
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, startTime);
      const g = ctx.createGain();
      g.gain.value = perOsc;
      osc.connect(g).connect(filter);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.03);
    }
  }

  // ---------------------------------------------------------------------------
  // Live Match Ambient Stadium Bed
  // ---------------------------------------------------------------------------

  public setCrowdPulseMultiplier(multiplier: number): void {
    this.crowdPulseMultiplier = Math.max(0.85, Math.min(1.5, multiplier));
    this.syncAmbienceVolume(this.crowdIsDerby);
  }

  public startMatchAmbience(isDerby = false, pulseMultiplier?: number): void {
    this.crowdIsDerby = isDerby;
    if (pulseMultiplier !== undefined) {
      this.crowdPulseMultiplier = Math.max(0.85, Math.min(1.5, pulseMultiplier));
    }
    if (this.settings.muted || !this.settings.crowdEnabled) {
      this.stopMatchAmbience();
      return;
    }
    const ctx = this.unlock();
    if (!ctx) return;
    if (this.crowdActive && this.crowdGain) {
      this.syncAmbienceVolume(isDerby);
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx, true);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isDerby ? 680 : 520 + (this.crowdPulseMultiplier - 1) * 240;
    filter.Q.value = 0.85;

    const g = ctx.createGain();
    const baseLevel = isDerby ? 0.14 : 0.09;
    const target = this.getEffectiveGain(Math.min(0.22, baseLevel * this.crowdPulseMultiplier), 'music');
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, target), ctx.currentTime + 0.6);

    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(ctx.currentTime);

    this.crowdSource = src;
    this.crowdGain = g;
    this.crowdActive = true;
  }

  private syncAmbienceVolume(isDerby = this.crowdIsDerby, timeConstant = 0.12): void {
    if (!this.crowdActive || !this.crowdGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const baseLevel = isDerby ? 0.14 : 0.09;
    const target =
      this.settings.muted || !this.settings.crowdEnabled
        ? 0.0001
        : Math.max(
            0.0001,
            this.getEffectiveGain(
              Math.min(0.22, baseLevel * this.crowdPulseMultiplier) * this.crowdDuckRatio,
              'music'
            )
          );
    this.crowdGain.gain.cancelScheduledValues(now);
    this.crowdGain.gain.setTargetAtTime(target, now, timeConstant);
  }

  /**
   * Smoothly ducks the ambient stadium/music bed during commentary peaks,
   * crowd roars, and cinematic reveals, then restores cleanly.
   */
  public duckAmbience(durationMs = 1500, targetRatio = 0.34): void {
    if (!this.crowdActive || !this.crowdGain || !this.ctx || typeof window === 'undefined') return;
    const clampedRatio = Math.max(0.12, Math.min(0.9, targetRatio));
    this.crowdDuckRatio = Math.min(this.crowdDuckRatio, clampedRatio);
    this.syncAmbienceVolume(this.crowdIsDerby, 0.08);
    if (this.crowdDuckTimer !== null) {
      window.clearTimeout(this.crowdDuckTimer);
    }
    this.crowdDuckTimer = window.setTimeout(() => {
      this.crowdDuckTimer = null;
      this.crowdDuckRatio = 1.0;
      this.syncAmbienceVolume(this.crowdIsDerby, 0.28);
    }, Math.max(250, durationMs));
  }

  public stopMatchAmbience(): void {
    if (this.crowdDuckTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.crowdDuckTimer);
      this.crowdDuckTimer = null;
    }
    this.crowdDuckRatio = 1.0;
    if (!this.crowdActive) return;
    const src = this.crowdSource;
    const g = this.crowdGain;
    this.crowdSource = null;
    this.crowdGain = null;
    this.crowdActive = false;

    if (this.ctx && g && src) {
      const now = this.ctx.currentTime;
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        src.stop(now + 0.38);
      } catch {
        // Ignore already-stopped nodes
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Public High-Level Sound Effect Triggers
  // ---------------------------------------------------------------------------

  public play(id: SoundEffectId): void {
    if (this.settings.muted || this.settings.masterVolume <= 0.001) return;
    const isCrowdOnly = id === 'crowd_cheer';
    if (!isCrowdOnly && !this.settings.sfxEnabled) return;
    if (isCrowdOnly && !this.settings.crowdEnabled) return;

    if (id === 'ui_click') {
      const nowMs = Date.now();
      if (nowMs - this.lastClickMs < 35) return;
      this.lastClickMs = nowMs;
    }

    const ctx = this.unlock();
    if (!ctx) return;
    const t = ctx.currentTime;
    const vol = this.getEffectiveGain(1);

    // Smoothly duck background ambience bed during loud peaks & cinematic reveals
    if (
      id === 'goal_celebration' ||
      id === 'hockey_goal' ||
      id === 'basket_celebration' ||
      id === 'victory_fanfare' ||
      id === 'trophy_brass' ||
      id === 'walkout_reveal' ||
      id === 'red_card'
    ) {
      this.duckAmbience(2000, 0.3);
    } else if (id === 'coach_shout' || id === 'crowd_cheer' || id === 'volleyball_point') {
      this.duckAmbience(1200, 0.48);
    }

    switch (id) {
      case 'ui_click': {
        this.playTone(ctx, {
          freq: 760,
          endFreq: 320,
          type: 'triangle',
          startTime: t,
          duration: 0.036,
          gain: vol * 0.11,
          attack: 0.003,
        });
        break;
      }

      case 'ui_tab': {
        this.playTone(ctx, {
          freq: 460,
          endFreq: 720,
          type: 'sine',
          startTime: t,
          duration: 0.055,
          gain: vol * 0.12,
          attack: 0.004,
        });
        break;
      }

      case 'ui_confirm': {
        this.playTone(ctx, {
          freq: 523.25,
          type: 'triangle',
          startTime: t,
          duration: 0.09,
          gain: vol * 0.16,
        });
        this.playTone(ctx, {
          freq: 783.99,
          type: 'triangle',
          startTime: t + 0.065,
          duration: 0.14,
          gain: vol * 0.18,
        });
        break;
      }

      case 'ui_cancel': {
        this.playTone(ctx, {
          freq: 410,
          endFreq: 230,
          type: 'sine',
          startTime: t,
          duration: 0.07,
          gain: vol * 0.11,
          attack: 0.004,
        });
        break;
      }

      case 'ui_reward': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          this.playTone(ctx, {
            freq,
            type: 'triangle',
            startTime: t + idx * 0.065,
            duration: 0.24,
            gain: vol * 0.16,
          });
        });
        break;
      }

      case 'ui_contract': {
        // Crisp parchment/contract rustle followed by warm approval stamp
        const rustle = ctx.createBufferSource();
        rustle.buffer = this.getNoiseBuffer(ctx, false);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(3400, t);
        bp.frequency.exponentialRampToValueAtTime(1600, t + 0.11);
        bp.Q.value = 1.8;
        const rg = ctx.createGain();
        rg.gain.setValueAtTime(0.0001, t);
        rg.gain.linearRampToValueAtTime(vol * 0.16, t + 0.02);
        rg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        rustle.connect(bp).connect(rg).connect(ctx.destination);
        rustle.start(t);
        rustle.stop(t + 0.14);

        this.playTone(ctx, {
          freq: 210,
          endFreq: 95,
          type: 'sine',
          startTime: t + 0.09,
          duration: 0.075,
          gain: vol * 0.22,
          attack: 0.003,
        });
        this.playTone(ctx, {
          freq: 659.25,
          type: 'triangle',
          startTime: t + 0.12,
          duration: 0.14,
          gain: vol * 0.12,
        });
        break;
      }

      case 'ui_upgrade': {
        // Ascending stadium steel/architectural chime
        const notes = [440, 554.37, 659.25, 880];
        notes.forEach((freq, idx) => {
          this.playTone(ctx, {
            freq,
            type: 'triangle',
            startTime: t + idx * 0.055,
            duration: idx === 3 ? 0.34 : 0.16,
            gain: vol * 0.15,
            attack: 0.005,
          });
          this.playTone(ctx, {
            freq: freq * 2,
            type: 'sine',
            startTime: t + idx * 0.055,
            duration: 0.14,
            gain: vol * 0.05,
          });
        });
        break;
      }

      case 'trophy_brass': {
        // Ceremonial championship horn swell + harmonic shimmer
        this.playBrassChord(ctx, [196.0, 246.94, 293.66, 392.0], t, 0.48, vol * 0.17, 1950);
        this.playBrassChord(ctx, [261.63, 329.63, 392.0, 523.25], t + 0.44, 1.15, vol * 0.22, 2650);
        this.playTone(ctx, {
          freq: 1046.5,
          type: 'sine',
          startTime: t + 0.52,
          duration: 0.95,
          gain: vol * 0.09,
          attack: 0.08,
        });
        break;
      }

      case 'ui_error': {
        this.playTone(ctx, {
          freq: 195,
          endFreq: 150,
          type: 'sawtooth',
          startTime: t,
          duration: 0.09,
          gain: vol * 0.11,
        });
        this.playTone(ctx, {
          freq: 155,
          endFreq: 120,
          type: 'sawtooth',
          startTime: t + 0.1,
          duration: 0.11,
          gain: vol * 0.11,
        });
        break;
      }

      case 'referee_whistle':
      case 'referee_kickoff': {
        this.playPeaWhistleBlast(ctx, t, 0.44, vol * 0.22, 2860);
        this.playCrowdBurst(ctx, {
          startTime: t + 0.05,
          duration: 1.0,
          volume: vol * 0.18,
          startFreq: 420,
          peakFreq: 950,
          endFreq: 520,
        });
        break;
      }

      case 'referee_halftime': {
        this.playPeaWhistleBlast(ctx, t, 0.18, vol * 0.21, 2880);
        this.playPeaWhistleBlast(ctx, t + 0.24, 0.5, vol * 0.22, 2820);
        break;
      }

      case 'referee_fulltime': {
        this.playPeaWhistleBlast(ctx, t, 0.16, vol * 0.21, 2900);
        this.playPeaWhistleBlast(ctx, t + 0.22, 0.16, vol * 0.21, 2880);
        this.playPeaWhistleBlast(ctx, t + 0.44, 0.68, vol * 0.24, 2820);
        this.playCrowdBurst(ctx, {
          startTime: t + 0.35,
          duration: 1.9,
          volume: vol * 0.28,
          startFreq: 380,
          peakFreq: 1350,
          endFreq: 600,
        });
        break;
      }

      case 'arena_buzzer': {
        this.playBrassChord(ctx, [116, 174, 232, 348], t, 0.72, vol * 0.2, 1100);
        break;
      }

      case 'goal_celebration': {
        // Ball-net impact thud
        this.playTone(ctx, {
          freq: 145,
          endFreq: 48,
          type: 'sine',
          startTime: t,
          duration: 0.14,
          gain: vol * 0.32,
          attack: 0.003,
        });
        // Explosive stadium roar
        this.playCrowdBurst(ctx, {
          startTime: t + 0.04,
          duration: 2.4,
          volume: vol * 0.42,
          startFreq: 300,
          peakFreq: 1550,
          endFreq: 620,
          q: 0.95,
          attack: 0.14,
        });
        // Triumphant stadium brass horn stinger
        this.playBrassChord(ctx, [261.63, 329.63, 392.0, 523.25], t + 0.14, 0.42, vol * 0.16, 2200);
        this.playBrassChord(ctx, [329.63, 392.0, 523.25, 659.25], t + 0.56, 0.78, vol * 0.18, 2500);
        break;
      }

      case 'hockey_goal': {
        // Classic deep NHL/IIHF arena goal horn
        this.playBrassChord(ctx, [98, 123.47, 146.83, 196], t, 1.25, vol * 0.24, 1300);
        this.playCrowdBurst(ctx, {
          startTime: t + 0.06,
          duration: 2.2,
          volume: vol * 0.38,
          startFreq: 320,
          peakFreq: 1480,
          endFreq: 580,
        });
        break;
      }

      case 'basket_celebration': {
        // Crisp nylon net swish (filtered white noise swoosh)
        const swish = ctx.createBufferSource();
        swish.buffer = this.getNoiseBuffer(ctx, false);
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(5800, t);
        hp.frequency.exponentialRampToValueAtTime(2400, t + 0.18);
        hp.Q.value = 1.6;
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.0001, t);
        sg.gain.linearRampToValueAtTime(vol * 0.26, t + 0.025);
        sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
        swish.connect(hp).connect(sg).connect(ctx.destination);
        swish.start(t);
        swish.stop(t + 0.21);

        // Arena Hammond-style organ charge riff (G4 -> C5 -> E5 -> G5)
        const riff = [392.0, 523.25, 659.25, 783.99];
        riff.forEach((f, i) => {
          this.playTone(ctx, {
            freq: f,
            type: 'triangle',
            startTime: t + 0.1 + i * 0.075,
            duration: i === 3 ? 0.36 : 0.11,
            gain: vol * 0.15,
          });
          this.playTone(ctx, {
            freq: f * 2,
            type: 'sine',
            startTime: t + 0.1 + i * 0.075,
            duration: i === 3 ? 0.34 : 0.1,
            gain: vol * 0.06,
          });
        });

        // Indoor arena crowd cheer
        this.playCrowdBurst(ctx, {
          startTime: t + 0.06,
          duration: 1.5,
          volume: vol * 0.3,
          startFreq: 420,
          peakFreq: 1650,
          endFreq: 720,
        });
        break;
      }

      case 'volleyball_point': {
        // Sharp leather spike impact
        this.playTone(ctx, {
          freq: 280,
          endFreq: 75,
          type: 'triangle',
          startTime: t,
          duration: 0.08,
          gain: vol * 0.28,
          attack: 0.002,
        });
        this.playPeaWhistleBlast(ctx, t + 0.09, 0.22, vol * 0.16, 3020);
        this.playCrowdBurst(ctx, {
          startTime: t + 0.08,
          duration: 1.25,
          volume: vol * 0.27,
          startFreq: 450,
          peakFreq: 1450,
          endFreq: 680,
        });
        break;
      }

      case 'tennis_point': {
        // Woody racket pop
        this.playTone(ctx, {
          freq: 480,
          endFreq: 190,
          type: 'triangle',
          startTime: t,
          duration: 0.065,
          gain: vol * 0.24,
          attack: 0.002,
        });
        // Polite centre-court applause wave
        this.playCrowdBurst(ctx, {
          startTime: t + 0.1,
          duration: 1.4,
          volume: vol * 0.22,
          startFreq: 900,
          peakFreq: 2100,
          endFreq: 1100,
          q: 0.8,
        });
        break;
      }

      case 'opponent_score': {
        // Stunned home crowd groan ("oooooh...")
        this.playCrowdBurst(ctx, {
          startTime: t,
          duration: 1.35,
          volume: vol * 0.28,
          startFreq: 720,
          peakFreq: 540,
          endFreq: 240,
          q: 1.8,
        });
        this.playTone(ctx, {
          freq: 220,
          endFreq: 146.83,
          type: 'triangle',
          startTime: t + 0.06,
          duration: 0.35,
          gain: vol * 0.11,
        });
        break;
      }

      case 'yellow_card': {
        // Sharp referee stop-whistle
        this.playPeaWhistleBlast(ctx, t, 0.28, vol * 0.22, 2940);
        // Card flick snap
        this.playTone(ctx, {
          freq: 1400,
          endFreq: 520,
          type: 'square',
          startTime: t + 0.3,
          duration: 0.03,
          gain: vol * 0.09,
          attack: 0.002,
        });
        // Caution brass sting (A3 -> F3)
        this.playBrassChord(ctx, [220, 277.18], t + 0.32, 0.22, vol * 0.14, 1500);
        this.playBrassChord(ctx, [174.61, 220], t + 0.54, 0.38, vol * 0.15, 1300);
        // Crowd murmur/boos
        this.playCrowdBurst(ctx, {
          startTime: t + 0.25,
          duration: 1.2,
          volume: vol * 0.22,
          startFreq: 550,
          peakFreq: 420,
          endFreq: 280,
          q: 1.5,
        });
        break;
      }

      case 'red_card': {
        // Urgent double referee blast
        this.playPeaWhistleBlast(ctx, t, 0.18, vol * 0.24, 2980);
        this.playPeaWhistleBlast(ctx, t + 0.22, 0.34, vol * 0.26, 2920);
        // Dramatic dark sending-off low-brass descent (D3 -> C#3 -> G2)
        this.playBrassChord(ctx, [146.83, 220], t + 0.42, 0.24, vol * 0.2, 1200);
        this.playBrassChord(ctx, [138.59, 207.65], t + 0.66, 0.24, vol * 0.21, 1100);
        this.playBrassChord(ctx, [98.0, 146.83, 185.0], t + 0.9, 0.72, vol * 0.24, 950);
        // Massive stunned stadium gasp & uproar
        this.playCrowdBurst(ctx, {
          startTime: t + 0.35,
          duration: 2.0,
          volume: vol * 0.35,
          startFreq: 950,
          peakFreq: 1300,
          endFreq: 340,
          q: 1.1,
        });
        break;
      }

      case 'injury': {
        // Heavy dull impact knock
        this.playTone(ctx, {
          freq: 105,
          endFreq: 34,
          type: 'sine',
          startTime: t,
          duration: 0.22,
          gain: vol * 0.34,
          attack: 0.004,
        });
        // Urgent stop-play referee whistle
        this.playPeaWhistleBlast(ctx, t + 0.16, 0.3, vol * 0.21, 2960);
        // Sympathetic crowd gasp
        this.playCrowdBurst(ctx, {
          startTime: t + 0.08,
          duration: 1.3,
          volume: vol * 0.26,
          startFreq: 850,
          peakFreq: 600,
          endFreq: 260,
          q: 1.9,
        });
        // Subtle 2-beat medical monitor pulse
        this.playTone(ctx, {
          freq: 880,
          type: 'sine',
          startTime: t + 0.52,
          duration: 0.11,
          gain: vol * 0.11,
        });
        this.playTone(ctx, {
          freq: 660,
          type: 'sine',
          startTime: t + 0.68,
          duration: 0.16,
          gain: vol * 0.1,
        });
        break;
      }

      case 'crowd_cheer': {
        this.playCrowdBurst(ctx, {
          startTime: t,
          duration: 1.85,
          volume: Math.min(0.48, vol * 0.34 * this.crowdPulseMultiplier),
          startFreq: 380,
          peakFreq: 1450,
          endFreq: 620,
          q: 0.9,
        });
        break;
      }

      case 'derby_hype': {
        // Ultras drum cadence: BOOM - BOOM - CLAP
        this.playTone(ctx, {
          freq: 92,
          endFreq: 42,
          type: 'sine',
          startTime: t,
          duration: 0.16,
          gain: vol * 0.34,
          attack: 0.003,
        });
        this.playTone(ctx, {
          freq: 92,
          endFreq: 42,
          type: 'sine',
          startTime: t + 0.24,
          duration: 0.16,
          gain: vol * 0.34,
          attack: 0.003,
        });
        this.playCrowdBurst(ctx, {
          startTime: t + 0.1,
          duration: 2.1,
          volume: vol * 0.36,
          startFreq: 320,
          peakFreq: 1380,
          endFreq: 580,
        });
        break;
      }

      case 'defense_save': {
        // Leather glove/pad impact
        this.playTone(ctx, {
          freq: 190,
          endFreq: 65,
          type: 'triangle',
          startTime: t,
          duration: 0.1,
          gain: vol * 0.25,
          attack: 0.003,
        });
        this.playCrowdBurst(ctx, {
          startTime: t + 0.06,
          duration: 1.0,
          volume: vol * 0.22,
          startFreq: 520,
          peakFreq: 1250,
          endFreq: 640,
        });
        break;
      }

      case 'coach_shout': {
        this.playPeaWhistleBlast(ctx, t, 0.13, vol * 0.15, 3100);
        this.playCrowdBurst(ctx, {
          startTime: t + 0.08,
          duration: 0.85,
          volume: vol * 0.2,
          startFreq: 460,
          peakFreq: 1200,
          endFreq: 620,
        });
        break;
      }

      case 'victory_fanfare': {
        const chord1 = [261.63, 329.63, 392.0];
        const chord2 = [293.66, 369.99, 440.0];
        const chord3 = [329.63, 392.0, 523.25, 659.25];
        this.playBrassChord(ctx, chord1, t, 0.24, vol * 0.16, 2200);
        this.playBrassChord(ctx, chord2, t + 0.26, 0.24, vol * 0.17, 2300);
        this.playBrassChord(ctx, chord3, t + 0.52, 0.95, vol * 0.2, 2600);
        this.playCrowdBurst(ctx, {
          startTime: t + 0.15,
          duration: 2.5,
          volume: vol * 0.36,
          startFreq: 380,
          peakFreq: 1600,
          endFreq: 680,
        });
        break;
      }

      case 'walkout_reveal': {
        // Dramatic cinema sub-bass boom
        this.playTone(ctx, {
          freq: 110,
          endFreq: 38,
          type: 'sine',
          startTime: t,
          duration: 0.55,
          gain: vol * 0.36,
          attack: 0.006,
        });
        // Shimmering stadium reveal brass chord
        this.playBrassChord(ctx, [220.0, 277.18, 329.63, 440.0], t + 0.06, 0.52, vol * 0.16, 2200);
        this.playBrassChord(ctx, [293.66, 369.99, 440.0, 587.33], t + 0.45, 0.92, vol * 0.19, 2800);
        // Crowd gasp + press-room applause swell
        this.playCrowdBurst(ctx, {
          startTime: t + 0.1,
          duration: 2.1,
          volume: vol * 0.32,
          startFreq: 420,
          peakFreq: 1750,
          endFreq: 680,
        });
        break;
      }
    }
  }
}

export const soundEngine = new SportsSoundEngine();

/**
 * Pure event-to-sound mapper (easy to unit test and reuse across 2D/3D match views).
 */
export function resolveMatchEventSound(
  event: MatchEvent,
  sportId: SportId,
  userIsHome: boolean
): SoundEffectId | null {
  const isUserTeamEvent =
    (event.team === 'home' && userIsHome) || (event.team === 'away' && !userIsHome);
  const isArenaHornSport =
    sportId === 'basketball' ||
    sportId === 'ice_hockey' ||
    sportId === 'handball' ||
    sportId === 'water_polo';

  switch (event.type) {
    case 'kickoff':
      return sportId === 'basketball' || sportId === 'ice_hockey'
        ? 'arena_buzzer'
        : 'referee_kickoff';

    case 'period_end':
      return isArenaHornSport ? 'arena_buzzer' : 'referee_halftime';

    case 'full_time':
      return isArenaHornSport ? 'arena_buzzer' : 'referee_fulltime';

    case 'score': {
      if (!isUserTeamEvent) return 'opponent_score';
      if (sportId === 'basketball') return 'basket_celebration';
      if (sportId === 'ice_hockey') return 'hockey_goal';
      if (sportId === 'volleyball') return 'volleyball_point';
      if (sportId === 'tennis') return 'tennis_point';
      return 'goal_celebration';
    }

    case 'defense':
      return 'defense_save';

    case 'highlight':
      return 'crowd_cheer';

    case 'drama': {
      if (event.dramaKind === 'red_card') return 'red_card';
      if (event.dramaKind === 'card') {
        return /red card/i.test(event.text) ? 'red_card' : 'yellow_card';
      }
      if (event.dramaKind === 'knock') return 'injury';
      if (event.dramaKind === 'derby') return 'derby_hype';
      return 'yellow_card';
    }

    case 'tactic':
      return 'coach_shout';

    default:
      return null;
  }
}
