import { GameZone } from '../types/game';

// Separated BGM (Infinite 4-Layer Mountain Forest Web Audio) + SFX Sound Manager for "Sắc Màu Đại Ngàn"
const STORAGE_MUTED_KEY = 'sacmau_audio_muted';
const STORAGE_VOLUME_KEY = 'sacmau_audio_volume';

const BGM_TRACK_URL = `${import.meta.env.BASE_URL}assets/audio/bgm-dai-ngan.mp3`;
const GONG_INTRO_URL = `${import.meta.env.BASE_URL}assets/audio/gong-intro.mp3`;
const ZONE_BGM_OUTDOOR = 0.85;
const ZONE_BGM_INDOOR = 0.45;

type SfxChannel = 'click' | 'feedback' | 'door' | 'gong' | 'victory';

interface ChannelHandle {
  stop: (now: number) => void;
}

function readStoredMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

function readStoredVolume(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_VOLUME_KEY);
    if (raw === null) return 0.85;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return 0.85;
    return Math.min(1, Math.max(0, parsed));
  } catch {
    return 0.85;
  }
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Strictly separated BGM and SFX buses
  private bgmBusGain: GainNode | null = null;
  private bgmZoneGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private melodyGain: GainNode | null = null;
  private gongBgmGain: GainNode | null = null;
  private nightAmbienceGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;

  // Continuous infinite nodes
  private windSource: AudioBufferSourceNode | null = null;
  private windLfoOsc: OscillatorNode | null = null;
  private padLfoOsc: OscillatorNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private padStarted = false;
  private crackleBuffer: AudioBuffer | null = null;

  // Optional external BGM soundtrack & intro gong SFX buffers + fallbacks
  private bgmBuffer: AudioBuffer | null = null;
  private bgmLoadState: 'idle' | 'loading' | 'loaded' | 'fallback' = 'idle';
  private bgmTrackSource: AudioBufferSourceNode | null = null;
  private bgmTrackGain: GainNode | null = null;

  private gongBuffer: AudioBuffer | null = null;
  private gongLoadState: 'idle' | 'loading' | 'loaded' | 'fallback' = 'idle';
  private gongPlayPendingAfterLoad = false;

  private muted: boolean = readStoredMuted();
  private volume: number = readStoredVolume();
  private zone: GameZone = 'forest';
  private isNight = false;
  private gameAudioStarted = false;
  private pendingStart = false;
  private pendingIntroGong = false;

  private musicTimerId: number | null = null;
  private gongTimerId: number | null = null;
  private ambientIntervalId: number | null = null;
  private cricketStep = 0;

  private activeChannels = new Map<SfxChannel, ChannelHandle>();
  private lastChannelTime = new Map<SfxChannel, number>();

  private effectiveMasterGain(): number {
    if (this.muted || this.volume <= 0) return 0;
    return Math.min(1, Math.max(0, this.volume));
  }

  private targetZoneScale(): number {
    return this.zone === 'rong_interior' ? ZONE_BGM_INDOOR : ZONE_BGM_OUTDOOR;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return null;

      const ctx = new AudioContextClass();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.effectiveMasterGain();
      this.masterGain.connect(ctx.destination);

      // BGM Bus (smooth zone scaling: ~0.85 outdoor <-> ~0.45 indoor)
      this.bgmZoneGain = ctx.createGain();
      this.bgmZoneGain.gain.value = this.targetZoneScale();
      this.bgmZoneGain.connect(this.masterGain);

      this.bgmBusGain = ctx.createGain();
      this.bgmBusGain.gain.value = 0.72;
      this.bgmBusGain.connect(this.bgmZoneGain);

      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.22;
      this.windGain.connect(this.bgmBusGain);

      this.padGain = ctx.createGain();
      this.padGain.gain.value = 0.0;
      this.padGain.connect(this.bgmBusGain);

      this.melodyGain = ctx.createGain();
      this.melodyGain.gain.value = 0.9;
      this.melodyGain.connect(this.bgmBusGain);

      this.gongBgmGain = ctx.createGain();
      this.gongBgmGain.gain.value = 0.75;
      this.gongBgmGain.connect(this.bgmBusGain);

      this.nightAmbienceGain = ctx.createGain();
      this.nightAmbienceGain.gain.value = this.isNight ? 0.85 : 0.0;
      this.nightAmbienceGain.connect(this.bgmBusGain);

      // Dedicated SFX Bus (independent of BGM ducking)
      this.sfxBusGain = ctx.createGain();
      this.sfxBusGain.gain.value = 0.92;
      this.sfxBusGain.connect(this.masterGain);

      this.bgmTrackGain = ctx.createGain();
      this.bgmTrackGain.gain.value = 0.0;
      this.bgmTrackGain.connect(this.bgmBusGain);

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      void this.preloadBgmTrack();
      void this.preloadIntroGong();
      return ctx;
    } catch {
      return null;
    }
  }

  private syncMasterGain() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.effectiveMasterGain(), now, 0.045);
  }

  /**
   * Unlocks the browser AudioContext on first user touch/click/keydown.
   */
  public unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume()
        .then(() => {
          this.onContextResumed();
        })
        .catch(() => {});
    } else {
      this.onContextResumed();
    }
  }

  /**
   * Explicitly resumes AudioContext when returning to tab (visibilitychange / focus) or switching zones.
   */
  public resume() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume()
        .then(() => {
          this.onContextResumed();
        })
        .catch(() => {});
    } else {
      this.onContextResumed();
    }
  }

  private onContextResumed() {
    if (this.pendingStart) {
      this.pendingStart = false;
      const playGong = this.pendingIntroGong;
      this.pendingIntroGong = false;
      this.startGameAudio(playGong);
    } else if (this.gameAudioStarted) {
      this.ensureInfiniteBgmRunning();
    }
  }

  /**
   * Legacy alias for backward compatibility.
   */
  public init() {
    this.startGameAudio(false);
  }

  /**
   * Starts infinite 4-layer mountain-forest Web Audio BGM and optional opening bronze gong SFX.
   */
  public startGameAudio(withIntroGong = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      this.pendingStart = true;
      this.pendingIntroGong = this.pendingIntroGong || withIntroGong;
      void ctx.resume()
        .then(() => {
          this.onContextResumed();
        })
        .catch(() => {});
    }

    this.gameAudioStarted = true;
    this.ensureInfiniteBgmRunning();

    if (withIntroGong && ctx.state === 'running') {
      this.playIntroGong();
    }
  }

  private ensureInfiniteBgmRunning() {
    if (!this.ctx) return;
    if (this.bgmLoadState === 'idle') {
      void this.preloadBgmTrack();
    }
    if (this.gongLoadState === 'idle') {
      void this.preloadIntroGong();
    }
    this.initContinuousWindBrook();
    this.initCrackleBuffer();
    if (this.bgmLoadState === 'loaded' && this.bgmBuffer) {
      this.startBgmTrackLoop();
    } else {
      this.startWarmPadSynth();
      this.startMelodyScheduler();
      this.startDistantGongScheduler();
    }
    this.startNightAmbienceInterval();
  }

  private async preloadBgmTrack() {
    if (this.bgmLoadState !== 'idle' || !this.ctx) return;
    const targetCtx = this.ctx;
    this.bgmLoadState = 'loading';
    try {
      const response = await fetch(BGM_TRACK_URL);
      if (!response.ok || this.ctx !== targetCtx) {
        if (this.ctx === targetCtx) this.bgmLoadState = 'fallback';
        return;
      }
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        if (this.ctx === targetCtx) this.bgmLoadState = 'fallback';
        return;
      }
      const arrayBuffer = await response.arrayBuffer();
      if (!arrayBuffer || arrayBuffer.byteLength < 256 || this.ctx !== targetCtx) {
        if (this.ctx === targetCtx) this.bgmLoadState = 'fallback';
        return;
      }
      const decoded = await targetCtx.decodeAudioData(arrayBuffer);
      if (this.ctx !== targetCtx) return;
      this.bgmBuffer = decoded;
      this.bgmLoadState = 'loaded';
      if (this.gameAudioStarted) {
        this.startBgmTrackLoop();
      }
    } catch {
      if (this.ctx === targetCtx) {
        this.bgmLoadState = 'fallback';
        if (this.gameAudioStarted) {
          this.startWarmPadSynth();
          this.startMelodyScheduler();
          this.startDistantGongScheduler();
        }
      }
    }
  }

  private startBgmTrackLoop() {
    if (!this.ctx || !this.bgmTrackGain || !this.bgmBuffer || this.bgmTrackSource) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.bgmBuffer;
      src.loop = true;
      src.connect(this.bgmTrackGain);
      const now = this.ctx.currentTime;
      src.start(now);
      this.bgmTrackSource = src;

      // Smooth fade-in of real soundtrack & fade-out of fallback synth melody/pad so they never clash
      this.bgmTrackGain.gain.cancelScheduledValues(now);
      this.bgmTrackGain.gain.setValueAtTime(Math.max(0.001, this.bgmTrackGain.gain.value), now);
      this.bgmTrackGain.gain.linearRampToValueAtTime(0.68, now + 1.2);

      if (this.padGain) {
        this.padGain.gain.cancelScheduledValues(now);
        this.padGain.gain.setTargetAtTime(0.0, now, 0.6);
      }
      if (this.melodyGain) {
        this.melodyGain.gain.cancelScheduledValues(now);
        this.melodyGain.gain.setTargetAtTime(0.0, now, 0.6);
      }
      if (this.gongBgmGain) {
        this.gongBgmGain.gain.cancelScheduledValues(now);
        this.gongBgmGain.gain.setTargetAtTime(0.0, now, 0.6);
      }
      if (this.musicTimerId !== null) {
        window.clearTimeout(this.musicTimerId);
        this.musicTimerId = null;
      }
      if (this.gongTimerId !== null) {
        window.clearTimeout(this.gongTimerId);
        this.gongTimerId = null;
      }
      if (this.windGain) {
        this.windGain.gain.cancelScheduledValues(now);
        this.windGain.gain.setTargetAtTime(0.11, now, 0.6);
      }
    } catch {
      this.bgmTrackSource = null;
    }
  }

  /**
   * Smoothly adapts BGM volume between outdoor courtyard (~0.85) and Rumah Rông interior (~0.45)
   * without stopping playback or prematurely creating AudioContext before user interaction.
   */
  public setZone(nextZone: GameZone) {
    this.zone = nextZone;
    if (!this.ctx) return;
    if (this.gameAudioStarted && this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => this.onContextResumed()).catch(() => {});
    }
    if (!this.bgmZoneGain) return;

    const now = this.ctx.currentTime;
    this.bgmZoneGain.gain.cancelScheduledValues(now);
    this.bgmZoneGain.gain.setTargetAtTime(this.targetZoneScale(), now, 0.45);
  }

  private async preloadIntroGong() {
    if (this.gongLoadState !== 'idle' || !this.ctx) return;
    const targetCtx = this.ctx;
    this.gongLoadState = 'loading';
    try {
      const response = await fetch(GONG_INTRO_URL);
      if (!response.ok || this.ctx !== targetCtx) {
        if (this.ctx === targetCtx) this.gongLoadState = 'fallback';
        return;
      }
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        if (this.ctx === targetCtx) this.gongLoadState = 'fallback';
        return;
      }
      const arrayBuffer = await response.arrayBuffer();
      if (!arrayBuffer || arrayBuffer.byteLength < 256 || this.ctx !== targetCtx) {
        if (this.ctx === targetCtx) this.gongLoadState = 'fallback';
        return;
      }
      const decoded = await targetCtx.decodeAudioData(arrayBuffer);
      if (this.ctx !== targetCtx) return;
      this.gongBuffer = decoded;
      this.gongLoadState = 'loaded';
      if (this.gongPlayPendingAfterLoad) {
        this.gongPlayPendingAfterLoad = false;
        this.playIntroGong();
      }
    } catch {
      if (this.ctx === targetCtx) {
        this.gongLoadState = 'fallback';
        if (this.gongPlayPendingAfterLoad) {
          this.gongPlayPendingAfterLoad = false;
          this.playIntroGong();
        }
      }
    }
  }

  // Layer 1: Mountain wind & gentle brook via LFO-filtered pink noise loop
  private initContinuousWindBrook() {
    if (!this.ctx || !this.windGain || this.windSource) return;

    const sr = this.ctx.sampleRate;
    const len = sr * 5;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
      b6 = white * 0.115926;
      data[i] = pink * 0.92;
    }

    // Seamless circular crossfade at loop boundaries
    const fadeSamples = 512;
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[i] = data[i] * t + data[len - fadeSamples + i] * (1 - t);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bandFilter = this.ctx.createBiquadFilter();
    bandFilter.type = 'bandpass';
    bandFilter.frequency.value = 520;
    bandFilter.Q.value = 0.55;

    const lowFilter = this.ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 1400;

    const lfo = this.ctx.createOscillator();
    const lfoDepth = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.16;
    lfoDepth.gain.value = 210;
    lfo.connect(lfoDepth);
    lfoDepth.connect(bandFilter.frequency);
    lfo.start();

    src.connect(bandFilter);
    bandFilter.connect(lowFilter);
    lowFilter.connect(this.windGain);
    src.start();

    this.windSource = src;
    this.windLfoOsc = lfo;
  }

  // Layer 2: Warm D3–A3–E4 pentatonic pad
  private startWarmPadSynth() {
    if (!this.ctx || !this.padGain || this.padStarted) return;
    this.padStarted = true;
    const now = this.ctx.currentTime;

    // Warm D3 (146.83 Hz), A3 (220.0 Hz), E4 (329.63 Hz) + subtle D2 bass foundation (73.42 Hz)
    const voices = [
      { freq: 146.83, type: 'sine' as OscillatorType, amp: 0.34, detune: -3 },
      { freq: 220.0, type: 'triangle' as OscillatorType, amp: 0.22, detune: 3 },
      { freq: 329.63, type: 'sine' as OscillatorType, amp: 0.18, detune: -2 },
      { freq: 73.42, type: 'sine' as OscillatorType, amp: 0.18, detune: 2 },
    ];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.value = 0.65;
    filter.connect(this.padGain);

    const padLfo = this.ctx.createOscillator();
    const padLfoGain = this.ctx.createGain();
    padLfo.type = 'sine';
    padLfo.frequency.value = 0.09;
    padLfoGain.gain.value = 130;
    padLfo.connect(padLfoGain);
    padLfoGain.connect(filter.frequency);
    padLfo.start(now);
    this.padLfoOsc = padLfo;

    for (const v of voices) {
      const osc = this.ctx.createOscillator();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.freq, now);
      osc.detune.setValueAtTime(v.detune, now);

      const g = this.ctx.createGain();
      g.gain.value = v.amp;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      this.padOscs.push(osc);
    }

    this.padGain.gain.cancelScheduledValues(now);
    this.padGain.gain.setValueAtTime(0.001, now);
    this.padGain.gain.linearRampToValueAtTime(0.24, now + 1.8);
  }

  // Layer 3: Random pentatonic Sáo Trúc (flute) & Đàn T'rưng plucks
  private playTrungPluck(freq: number, now: number) {
    if (!this.ctx || !this.melodyGain) return;

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const bodyFilter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    // Bamboo resonance: warm triangle fundamental + soft hollow 2.75x overtone
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.0, now);

    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(Math.min(2600, freq * 3.4), now);
    bodyFilter.Q.value = 1.4;

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.22, now);
    overGain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    osc.connect(bodyFilter);
    overtone.connect(overGain);
    overGain.connect(bodyFilter);
    bodyFilter.connect(g);
    g.connect(this.melodyGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.0);
    overtone.stop(now + 1.0);
  }

  private playBambooFluteNote(freq: number, now: number) {
    if (!this.ctx || !this.melodyGain) return;

    const osc = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibDepth = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sine';
    // Gentle upward breath pitch bend like traditional bamboo flute
    osc.frequency.setValueAtTime(freq * 0.975, now);
    osc.frequency.linearRampToValueAtTime(freq, now + 0.22);

    vib.type = 'sine';
    vib.frequency.setValueAtTime(4.8, now);
    vibDepth.gain.setValueAtTime(0, now);
    vibDepth.gain.linearRampToValueAtTime(4.5, now + 0.55);
    vib.connect(vibDepth);
    vibDepth.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1750, now);

    const dur = 1.9 + Math.random() * 0.7;
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.068, now + 0.36);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.melodyGain);

    osc.start(now);
    vib.start(now);
    osc.stop(now + dur + 0.08);
    vib.stop(now + dur + 0.08);
  }

  private startMelodyScheduler() {
    if (this.musicTimerId !== null) return;

    // D pentatonic scale (D4, E4, G4, A4, C5, D5, E5)
    const pentatonicNotes = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

    const scheduleNext = () => {
      if (!this.gameAudioStarted || this.bgmTrackSource) return;
      const delayMs = 950 + Math.random() * 1450;
      this.musicTimerId = window.setTimeout(() => {
        this.musicTimerId = null;
        if (this.ctx && this.ctx.state === 'running') {
          const now = this.ctx.currentTime;
          const note = pentatonicNotes[Math.floor(Math.random() * pentatonicNotes.length)];
          const roll = Math.random();

          if (roll < 0.54) {
            this.playTrungPluck(note, now);
            // Occasional graceful pentatonic echo pluck
            if (Math.random() < 0.38) {
              const secondNote =
                pentatonicNotes[Math.floor(Math.random() * pentatonicNotes.length)];
              this.playTrungPluck(secondNote, now + 0.34);
            }
          } else if (roll < 0.86) {
            this.playBambooFluteNote(note, now);
          }

          // Subtle daytime highland birdsong
          if (!this.isNight && Math.random() < 0.22 && this.melodyGain) {
            const birdOsc = this.ctx.createOscillator();
            const birdGain = this.ctx.createGain();
            birdOsc.type = 'triangle';
            birdOsc.frequency.setValueAtTime(1480 + Math.random() * 420, now);
            birdOsc.frequency.exponentialRampToValueAtTime(2050 + Math.random() * 450, now + 0.11);

            birdGain.gain.setValueAtTime(0.001, now);
            birdGain.gain.linearRampToValueAtTime(0.028, now + 0.025);
            birdGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

            birdOsc.connect(birdGain);
            birdGain.connect(this.melodyGain);
            birdOsc.start(now);
            birdOsc.stop(now + 0.22);
          }
        }
        scheduleNext();
      }, delayMs);
    };

    scheduleNext();
  }

  // Layer 4: Distant soft bronze gong accent
  private playDistantBronzeGong(now: number) {
    if (!this.ctx || !this.gongBgmGain) return;

    const baseFreqs = [110.0, 146.83];
    const fundamental = baseFreqs[Math.floor(Math.random() * baseFreqs.length)];
    const partials = [
      { ratio: 1.0, amp: 0.11, decay: 3.6, type: 'sine' as OscillatorType },
      { ratio: 1.414, amp: 0.035, decay: 2.5, type: 'triangle' as OscillatorType },
      { ratio: 2.01, amp: 0.028, decay: 1.9, type: 'sine' as OscillatorType },
    ];

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(480, now);
    lowpass.connect(this.gongBgmGain);

    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(fundamental * p.ratio, now);

      // Soft far-away swell rather than harsh close strike
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.085);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

      osc.connect(g);
      g.connect(lowpass);
      osc.start(now);
      osc.stop(now + p.decay + 0.1);
    }
  }

  private startDistantGongScheduler() {
    if (this.gongTimerId !== null) return;

    const scheduleNextGong = () => {
      if (!this.gameAudioStarted || this.bgmTrackSource) return;
      const delayMs = this.isNight ? 4800 + Math.random() * 2600 : 7200 + Math.random() * 3800;
      this.gongTimerId = window.setTimeout(() => {
        this.gongTimerId = null;
        if (this.ctx && this.ctx.state === 'running') {
          this.playDistantBronzeGong(this.ctx.currentTime);
        }
        scheduleNextGong();
      }, delayMs);
    };

    scheduleNextGong();
  }

  private initCrackleBuffer() {
    if (!this.ctx || this.crackleBuffer) return;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 0.08);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.5);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    this.crackleBuffer = buf;
  }

  private triggerCampfireCrackle(now: number) {
    if (!this.ctx || !this.nightAmbienceGain || !this.crackleBuffer) return;

    const burstCount = Math.random() < 0.4 ? 2 : 1;
    for (let b = 0; b < burstCount; b++) {
      const t = now + b * (0.04 + Math.random() * 0.08);
      const src = this.ctx.createBufferSource();
      src.buffer = this.crackleBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100 + Math.random() * 1900, t);
      filter.Q.value = 2.2;

      const gain = this.ctx.createGain();
      const peak = 0.045 + Math.random() * 0.055;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.nightAmbienceGain);
      src.start(t);
      src.stop(t + 0.06);
    }
  }

  private triggerRhythmicCricket(now: number) {
    if (!this.ctx || !this.nightAmbienceGain) return;

    const baseFreq = 3850 + (this.cricketStep % 2) * 240;
    for (let p = 0; p < 4; p++) {
      const t = now + p * 0.052;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.linearRampToValueAtTime(baseFreq + 280, t + 0.028);

      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(0.026, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);

      osc.connect(gain);
      gain.connect(this.nightAmbienceGain);
      osc.start(t);
      osc.stop(t + 0.045);
    }
    this.cricketStep++;
  }

  private startNightAmbienceInterval() {
    if (this.ambientIntervalId !== null) return;
    this.ambientIntervalId = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.isNight) return;
      const now = this.ctx.currentTime;
      if (Math.random() < 0.6) {
        this.triggerCampfireCrackle(now);
      }
      if (Math.random() < 0.35) {
        this.triggerRhythmicCricket(now + 0.06);
      }
    }, 340);
  }

  private canTriggerChannel(channel: SfxChannel, cooldownMs: number): boolean {
    const perfNow = performance.now();
    const last = this.lastChannelTime.get(channel) ?? 0;
    if (perfNow - last < cooldownMs) {
      return false;
    }
    this.lastChannelTime.set(channel, perfNow);
    return true;
  }

  private registerChannel(channel: SfxChannel, stop: (now: number) => void) {
    const prev = this.activeChannels.get(channel);
    if (prev && this.ctx) {
      try {
        prev.stop(this.ctx.currentTime);
      } catch {
        // ignore already stopped
      }
    }
    this.activeChannels.set(channel, { stop });
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    try {
      window.localStorage.setItem(STORAGE_MUTED_KEY, String(muted));
    } catch {
      // ignore storage errors
    }
    this.syncMasterGain();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(volume: number) {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 0.85));
    this.volume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
      try {
        window.localStorage.setItem(STORAGE_MUTED_KEY, 'false');
      } catch {
        // ignore
      }
    }
    try {
      window.localStorage.setItem(STORAGE_VOLUME_KEY, clamped.toFixed(2));
    } catch {
      // ignore storage errors
    }
    this.syncMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  public setNight(night: boolean) {
    this.isNight = night;
    if (!this.ctx || !this.nightAmbienceGain) return;
    const now = this.ctx.currentTime;
    this.nightAmbienceGain.gain.cancelScheduledValues(now);
    this.nightAmbienceGain.gain.setTargetAtTime(night ? 0.85 : 0.0, now, 0.65);
  }

  /**
   * Opening bronze gong strike when starting the game (synced cleanly on SFX bus).
   */
  public playIntroGong() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBusGain || this.muted || this.volume <= 0) return;
    if (this.gongLoadState === 'loading') {
      this.gongPlayPendingAfterLoad = true;
      return;
    }
    if (!this.canTriggerChannel('gong', 180)) return;

    const now = ctx.currentTime;
    if (this.gongLoadState === 'loaded' && this.gongBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.gongBuffer;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.7, now);
        src.connect(g);
        g.connect(this.sfxBusGain);
        src.start(now);

        this.registerChannel('gong', (t) => {
          g.gain.cancelScheduledValues(t);
          g.gain.setTargetAtTime(0.0001, t, 0.02);
          src.stop(t + 0.08);
        });
        return;
      } catch {
        // fallback below
      }
    }

    const partials: Array<{ ratio: number; amp: number; decay: number; type: OscillatorType }> = [
      { ratio: 1.0, amp: 0.34, decay: 3.1, type: 'sine' },
      { ratio: 1.414, amp: 0.14, decay: 2.2, type: 'triangle' },
      { ratio: 2.02, amp: 0.12, decay: 1.8, type: 'sine' },
      { ratio: 2.76, amp: 0.07, decay: 1.25, type: 'sine' },
    ];
    const baseFreq = 110.0;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxBusGain);

    const oscs: OscillatorNode[] = [];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(channelGain);
      osc.start(now);
      osc.stop(now + p.decay + 0.05);
      oscs.push(osc);
    }

    const mallet = ctx.createOscillator();
    const malletGain = ctx.createGain();
    mallet.type = 'sine';
    mallet.frequency.setValueAtTime(92, now);
    mallet.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    malletGain.gain.setValueAtTime(0.001, now);
    malletGain.gain.linearRampToValueAtTime(0.28, now + 0.008);
    malletGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    mallet.connect(malletGain);
    malletGain.connect(channelGain);
    mallet.start(now);
    mallet.stop(now + 0.26);
    oscs.push(mallet);

    this.registerChannel('gong', (t) => {
      channelGain.gain.cancelScheduledValues(t);
      channelGain.gain.setTargetAtTime(0.0001, t, 0.02);
      for (const o of oscs) {
        try {
          o.stop(t + 0.08);
        } catch {
          // ignore
        }
      }
    });
  }

  public playClickSfx() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBusGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('click', 65)) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.sfxBusGain);
    osc.start(now);
    osc.stop(now + 0.07);

    this.registerChannel('click', (t) => {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0.0001, t, 0.008);
      try {
        osc.stop(t + 0.03);
      } catch {
        // ignore
      }
    });
  }

  public playSuccessChime() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBusGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('feedback', 120)) return;

    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxBusGain);

    const oscs: OscillatorNode[] = [];
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.17, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(channelGain);
      osc.start(t);
      osc.stop(t + 0.6);
      oscs.push(osc);
    });

    this.registerChannel('feedback', (t) => {
      channelGain.gain.cancelScheduledValues(t);
      channelGain.gain.setTargetAtTime(0.0001, t, 0.015);
      for (const o of oscs) {
        try {
          o.stop(t + 0.06);
        } catch {
          // ignore
        }
      }
    });
  }

  public playWrongSfx() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBusGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('feedback', 140)) return;

    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxBusGain);

    const oscs: OscillatorNode[] = [];
    const pulses = [
      { offset: 0, startFreq: 196.0, endFreq: 146.83 },
      { offset: 0.11, startFreq: 155.56, endFreq: 110.0 },
    ];
    for (const p of pulses) {
      const t = now + p.offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(p.endFreq, t + 0.13);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

      osc.connect(g);
      g.connect(channelGain);
      osc.start(t);
      osc.stop(t + 0.2);
      oscs.push(osc);
    }

    this.registerChannel('feedback', (t) => {
      channelGain.gain.cancelScheduledValues(t);
      channelGain.gain.setTargetAtTime(0.0001, t, 0.015);
      for (const o of oscs) {
        try {
          o.stop(t + 0.05);
        } catch {
          // ignore
        }
      }
    });
  }

  public playDoorOpenChime() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBusGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('door', 180)) return;

    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxBusGain);

    const oscs: OscillatorNode[] = [];
    const notes = [293.66, 392.0, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(gain);
      gain.connect(channelGain);
      osc.start(t);
      osc.stop(t + 0.9);
      oscs.push(osc);
    });

    this.registerChannel('door', (t) => {
      channelGain.gain.cancelScheduledValues(t);
      channelGain.gain.setTargetAtTime(0.0001, t, 0.015);
      for (const o of oscs) {
        try {
          o.stop(t + 0.06);
        } catch {
          // ignore
        }
      }
    });
  }

  public playVictoryFanfare() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBusGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('victory', 350)) return;

    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxBusGain);

    const oscs: OscillatorNode[] = [];
    const notes = [293.66, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.028);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
      osc.connect(gain);
      gain.connect(channelGain);
      osc.start(t);
      osc.stop(t + 1.3);
      oscs.push(osc);
    });

    this.registerChannel('victory', (t) => {
      channelGain.gain.cancelScheduledValues(t);
      channelGain.gain.setTargetAtTime(0.0001, t, 0.02);
      for (const o of oscs) {
        try {
          o.stop(t + 0.08);
        } catch {
          // ignore
        }
      }
    });
  }

  public dispose() {
    if (this.musicTimerId !== null) {
      window.clearTimeout(this.musicTimerId);
      this.musicTimerId = null;
    }
    if (this.gongTimerId !== null) {
      window.clearTimeout(this.gongTimerId);
      this.gongTimerId = null;
    }
    if (this.ambientIntervalId !== null) {
      window.clearInterval(this.ambientIntervalId);
      this.ambientIntervalId = null;
    }

    for (const handle of this.activeChannels.values()) {
      try {
        handle.stop(this.ctx?.currentTime ?? 0);
      } catch {
        // ignore
      }
    }
    this.activeChannels.clear();
    this.lastChannelTime.clear();

    try {
      this.bgmTrackSource?.stop();
      this.windSource?.stop();
      this.windLfoOsc?.stop();
      this.padLfoOsc?.stop();
    } catch {
      // ignore
    }
    for (const osc of this.padOscs) {
      try {
        osc.stop();
      } catch {
        // ignore
      }
    }
    this.padOscs = [];
    this.padStarted = false;

    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.bgmBusGain = null;
    this.bgmZoneGain = null;
    this.bgmTrackGain = null;
    this.bgmTrackSource = null;
    this.bgmBuffer = null;
    this.bgmLoadState = 'idle';
    this.gongBuffer = null;
    this.gongLoadState = 'idle';
    this.gongPlayPendingAfterLoad = false;
    this.windGain = null;
    this.padGain = null;
    this.melodyGain = null;
    this.gongBgmGain = null;
    this.nightAmbienceGain = null;
    this.sfxBusGain = null;
    this.windSource = null;
    this.windLfoOsc = null;
    this.padLfoOsc = null;
    this.crackleBuffer = null;
    this.gameAudioStarted = false;
    this.pendingStart = false;
    this.pendingIntroGong = false;
  }
}

export const soundManager = new SoundManager();
