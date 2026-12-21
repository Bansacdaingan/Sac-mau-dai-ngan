// Web Audio API + External MP3 Hybrid Sound Manager for "Sắc Màu Đại Ngàn"
const STORAGE_MUTED_KEY = 'sacmau_audio_muted';
const STORAGE_VOLUME_KEY = 'sacmau_audio_volume';

const BGM_URL = '/assets/audio/bgm-dai-ngan.mp3';
const GONG_INTRO_URL = '/assets/audio/gong-intro.mp3';
const DEFAULT_BGM_GAIN = 0.35;

type SfxChannel = 'click' | 'feedback' | 'gong' | 'victory';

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
    if (raw === null) return 1.0;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return 1.0;
    return Math.min(1, Math.max(0, parsed));
  } catch {
    return 1.0;
  }
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private dayGain: GainNode | null = null;
  private nightGain: GainNode | null = null;
  private streamGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private streamSource: AudioBufferSourceNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private crackleBuffer: AudioBuffer | null = null;

  private bgmBuffer: AudioBuffer | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmLoadState: 'idle' | 'loading' | 'loaded' | 'fallback' = 'idle';

  private gongBuffer: AudioBuffer | null = null;
  private gongLoadState: 'idle' | 'loading' | 'loaded' | 'fallback' = 'idle';

  private padOscs: OscillatorNode[] = [];
  private padStarted = false;

  private muted: boolean = readStoredMuted();
  private volume: number = readStoredVolume();
  private isNight = false;
  private gameAudioStarted = false;
  private pendingStart = false;
  private pendingIntroGong = false;

  private musicIntervalId: number | null = null;
  private ambientIntervalId: number | null = null;
  private melodyIndex = 0;
  private nightBeat = 0;
  private cricketStep = 0;

  private activeChannels = new Map<SfxChannel, ChannelHandle>();
  private lastChannelTime = new Map<SfxChannel, number>();

  constructor() {}

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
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

      this.bgmGain = ctx.createGain();
      this.bgmGain.gain.value = DEFAULT_BGM_GAIN;
      this.bgmGain.connect(this.masterGain);

      this.padGain = ctx.createGain();
      this.padGain.gain.value = 0.0;
      this.padGain.connect(this.masterGain);

      this.dayGain = ctx.createGain();
      this.dayGain.gain.value = this.isNight ? 0.0 : 1.0;
      this.dayGain.connect(this.masterGain);

      this.nightGain = ctx.createGain();
      this.nightGain.gain.value = this.isNight ? 1.0 : 0.0;
      this.nightGain.connect(this.masterGain);

      this.streamGain = ctx.createGain();
      this.streamGain.gain.value = this.isNight ? 0.05 : 0.11;
      this.streamGain.connect(this.masterGain);

      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.masterGain);

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      // Preload external audio assets gracefully without blocking or throwing
      void this.preloadAssets();
      return ctx;
    } catch {
      return null;
    }
  }

  private effectiveMasterGain(): number {
    if (this.muted || this.volume <= 0) return 0;
    return Math.min(1, Math.max(0, this.volume));
  }

  private syncMasterGain() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.effectiveMasterGain(), now, 0.04);
  }

  /**
   * Unlocks the browser AudioContext on the very first user touch/click/keydown.
   */
  public unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (this.pendingStart) {
      this.pendingStart = false;
      this.startGameAudio(this.pendingIntroGong);
      this.pendingIntroGong = false;
    }
  }

  /**
   * Legacy alias: unlocks and ensures game audio loops are running.
   */
  public init() {
    this.startGameAudio(false);
  }

  /**
   * Starts looping BGM (MP3 or warm gong/pentatonic Web Audio fallback) and ambient sounds.
   */
  public startGameAudio(withIntroGong = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
      if (!this.gameAudioStarted) {
        this.pendingStart = true;
        this.pendingIntroGong = this.pendingIntroGong || withIntroGong;
      }
    }

    if (!this.gameAudioStarted) {
      this.gameAudioStarted = true;
      this.initContinuousStream();
      this.initCrackleBuffer();
      this.startAudioLoop();
      this.startBgmOrFallback();
    }

    if (withIntroGong) {
      this.playIntroGong();
    }
  }

  private async fetchAndDecodeAudio(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      // Guard against Vite SPA fallback returning index.html with 200 OK
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        return null;
      }
      const arrayBuffer = await response.arrayBuffer();
      if (!arrayBuffer || arrayBuffer.byteLength < 256 || !this.ctx) return null;
      return await this.ctx.decodeAudioData(arrayBuffer);
    } catch {
      return null;
    }
  }

  private async preloadAssets() {
    if (this.bgmLoadState === 'idle') {
      this.bgmLoadState = 'loading';
      const decodedBgm = await this.fetchAndDecodeAudio(BGM_URL);
      if (decodedBgm) {
        this.bgmBuffer = decodedBgm;
        this.bgmLoadState = 'loaded';
        if (this.gameAudioStarted && !this.bgmSource) {
          this.playDecodedBgm();
        }
      } else {
        this.bgmLoadState = 'fallback';
        if (this.gameAudioStarted) {
          this.startWarmPadSynth();
        }
      }
    }

    if (this.gongLoadState === 'idle') {
      this.gongLoadState = 'loading';
      const decodedGong = await this.fetchAndDecodeAudio(GONG_INTRO_URL);
      if (decodedGong) {
        this.gongBuffer = decodedGong;
        this.gongLoadState = 'loaded';
      } else {
        this.gongLoadState = 'fallback';
      }
    }
  }

  private startBgmOrFallback() {
    if (this.bgmLoadState === 'loaded' && this.bgmBuffer) {
      this.playDecodedBgm();
    } else if (this.bgmLoadState === 'fallback') {
      this.startWarmPadSynth();
    } else {
      // Start warm pad softly while MP3 is loading; playDecodedBgm fades pad out if MP3 loads
      this.startWarmPadSynth();
    }
  }

  private playDecodedBgm() {
    if (!this.ctx || !this.bgmGain || !this.bgmBuffer || this.bgmSource) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.bgmBuffer;
      src.loop = true;

      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(0.001, now);
      this.bgmGain.gain.linearRampToValueAtTime(DEFAULT_BGM_GAIN, now + 0.8);

      src.connect(this.bgmGain);
      src.start(now);
      this.bgmSource = src;

      // Crossfade out procedural pad if it was temporarily active
      this.stopWarmPadSynth();
    } catch {
      this.startWarmPadSynth();
    }
  }

  private startWarmPadSynth() {
    if (!this.ctx || !this.padGain || this.padStarted) return;
    this.padStarted = true;
    const now = this.ctx.currentTime;

    // Warm D-pentatonic drone/pad (D2, A2, D3, F#3/E3 warm fifth & octave)
    const freqs = [73.42, 110.0, 146.83, 220.0];
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.value = 0.7;
    filter.connect(this.padGain);

    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.detune.setValueAtTime((i % 2 === 0 ? -4 : 4), now);

      const voiceGain = this.ctx.createGain();
      voiceGain.gain.value = i === 0 ? 0.36 : 0.16;
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      this.padOscs.push(osc);
    }

    this.padGain.gain.cancelScheduledValues(now);
    this.padGain.gain.setValueAtTime(0.001, now);
    this.padGain.gain.linearRampToValueAtTime(0.18, now + 1.4);
  }

  private stopWarmPadSynth() {
    if (!this.ctx || !this.padGain || !this.padStarted) return;
    const now = this.ctx.currentTime;
    this.padGain.gain.cancelScheduledValues(now);
    this.padGain.gain.setTargetAtTime(0.0001, now, 0.25);
    const oscs = [...this.padOscs];
    this.padOscs = [];
    this.padStarted = false;
    window.setTimeout(() => {
      for (const osc of oscs) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      }
    }, 800);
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
    const clamped = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 1));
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
    if (!this.ctx || !this.dayGain || !this.nightGain) return;

    const now = this.ctx.currentTime;
    const fadeTime = 1.5;

    this.dayGain.gain.cancelScheduledValues(now);
    this.dayGain.gain.setValueAtTime(this.dayGain.gain.value, now);
    this.nightGain.gain.cancelScheduledValues(now);
    this.nightGain.gain.setValueAtTime(this.nightGain.gain.value, now);

    if (night) {
      this.dayGain.gain.linearRampToValueAtTime(0.0, now + fadeTime);
      this.nightGain.gain.linearRampToValueAtTime(1.0, now + fadeTime);
      if (this.streamGain) {
        this.streamGain.gain.cancelScheduledValues(now);
        this.streamGain.gain.setValueAtTime(this.streamGain.gain.value, now);
        this.streamGain.gain.linearRampToValueAtTime(0.05, now + fadeTime);
      }
    } else {
      this.nightGain.gain.linearRampToValueAtTime(0.0, now + fadeTime);
      this.dayGain.gain.linearRampToValueAtTime(1.0, now + fadeTime);
      if (this.streamGain) {
        this.streamGain.gain.cancelScheduledValues(now);
        this.streamGain.gain.setValueAtTime(this.streamGain.gain.value, now);
        this.streamGain.gain.linearRampToValueAtTime(0.11, now + fadeTime);
      }
    }
  }

  /**
   * Opening bronze gong strike when starting the game (uses /assets/audio/gong-intro.mp3 or Web Audio fallback).
   */
  public playIntroGong() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('gong', 180)) return;

    const now = ctx.currentTime;
    if (this.gongLoadState === 'loaded' && this.gongBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.gongBuffer;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.7, now);
        src.connect(g);
        g.connect(this.sfxGain);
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

    // Procedural resonant Central Highlands bronze gong
    const partials: Array<{ ratio: number; amp: number; decay: number; type: OscillatorType }> = [
      { ratio: 1.0, amp: 0.34, decay: 3.1, type: 'sine' },
      { ratio: 1.414, amp: 0.14, decay: 2.2, type: 'triangle' },
      { ratio: 2.02, amp: 0.12, decay: 1.8, type: 'sine' },
      { ratio: 2.76, amp: 0.07, decay: 1.25, type: 'sine' },
    ];
    const baseFreq = 110.0; // A2 deep bronze gong
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxGain);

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

    // Soft mallet strike body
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

  /**
   * Crisp wooden/bamboo tap for selecting quiz options, brocade tiles, or UI buttons.
   */
  public playClickSfx() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted || this.volume <= 0) return;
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
    gain.connect(this.sfxGain);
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

  /**
   * Bright chime / shimmering gong for correct answers.
   */
  public playSuccessChime() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('feedback', 120)) return;

    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxGain);

    const oscs: OscillatorNode[] = [];
    // Bright pentatonic bell + warm bronze undertone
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

  /**
   * Warm gentle low thud for wrong answers (encouraging, never harsh).
   */
  public playWrongSfx() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('feedback', 140)) return;

    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxGain);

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
    if (!ctx || !this.sfxGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('feedback', 180)) return;

    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxGain);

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

  public playVictoryFanfare() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.muted || this.volume <= 0) return;
    if (!this.canTriggerChannel('victory', 350)) return;

    const now = ctx.currentTime;
    const channelGain = ctx.createGain();
    channelGain.gain.setValueAtTime(1.0, now);
    channelGain.connect(this.sfxGain);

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

  private initContinuousStream() {
    if (!this.ctx || !this.streamGain || this.streamSource) return;

    const sr = this.ctx.sampleRate;
    const len = sr * 4;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
      data[i] = pink * 0.8 + white * 0.06;
    }

    const fadeSamples = 256;
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[i] = data[i] * t + data[len - fadeSamples + i] * (1 - t);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bandFilter = this.ctx.createBiquadFilter();
    bandFilter.type = 'bandpass';
    bandFilter.frequency.value = 680;
    bandFilter.Q.value = 0.65;

    const lowFilter = this.ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 1850;

    const lfo = this.ctx.createOscillator();
    const lfoDepth = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.22;
    lfoDepth.gain.value = 140;
    lfo.connect(lfoDepth);
    lfoDepth.connect(bandFilter.frequency);
    lfo.start();

    src.connect(bandFilter);
    bandFilter.connect(lowFilter);
    lowFilter.connect(this.streamGain);
    src.start();

    this.streamSource = src;
    this.lfoOsc = lfo;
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
    if (!this.ctx || !this.nightGain || !this.crackleBuffer) return;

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
      const peak = 0.055 + Math.random() * 0.065;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.nightGain);
      src.start(t);
      src.stop(t + 0.06);
    }

    if (Math.random() < 0.25) {
      const popOsc = this.ctx.createOscillator();
      const popGain = this.ctx.createGain();
      popOsc.type = 'sine';
      popOsc.frequency.setValueAtTime(240 + Math.random() * 140, now);
      popOsc.frequency.exponentialRampToValueAtTime(90, now + 0.04);

      popGain.gain.setValueAtTime(0.001, now);
      popGain.gain.linearRampToValueAtTime(0.06, now + 0.004);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      popOsc.connect(popGain);
      popGain.connect(this.nightGain);
      popOsc.start(now);
      popOsc.stop(now + 0.06);
    }
  }

  private triggerRhythmicCricket(now: number) {
    if (!this.ctx || !this.nightGain) return;

    const baseFreq = 3850 + (this.cricketStep % 2) * 240;
    const pulseCount = 4;
    for (let p = 0; p < pulseCount; p++) {
      const t = now + p * 0.052;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.linearRampToValueAtTime(baseFreq + 280, t + 0.028);

      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(0.032, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);

      osc.connect(gain);
      gain.connect(this.nightGain);
      osc.start(t);
      osc.stop(t + 0.045);
    }
    this.cricketStep++;
  }

  private startAudioLoop() {
    if (!this.ctx || this.musicIntervalId !== null) return;

    const dayPentatonic = [261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 440.0, 392.0, 587.33, 523.25];
    const nightGongs = [110.0, 146.83, 164.81, 220.0];

    this.musicIntervalId = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const usingMp3Bgm = this.bgmLoadState === 'loaded' && this.bgmSource !== null;

      // --- DAY AMBIENCE & PROCEDURAL FALLBACK MELODY ---
      if (this.dayGain && this.dayGain.gain.value > 0.03) {
        if (!usingMp3Bgm && this.melodyIndex % 3 !== 2) {
          const freq = dayPentatonic[this.melodyIndex % dayPentatonic.length];
          const osc = this.ctx.createOscillator();
          const noteGain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);

          noteGain.gain.setValueAtTime(0.001, now);
          noteGain.gain.linearRampToValueAtTime(0.12, now + 0.04);
          noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

          osc.connect(noteGain);
          noteGain.connect(this.dayGain);
          osc.start(now);
          osc.stop(now + 1.45);
        }

        if (!usingMp3Bgm && this.melodyIndex % 8 === 0) {
          const fluteFreq = dayPentatonic[(this.melodyIndex + 2) % dayPentatonic.length] * 1.5;
          const fluteOsc = this.ctx.createOscillator();
          const fluteGain = this.ctx.createGain();
          fluteOsc.type = 'triangle';
          fluteOsc.frequency.setValueAtTime(fluteFreq * 0.98, now);
          fluteOsc.frequency.linearRampToValueAtTime(fluteFreq, now + 0.25);

          fluteGain.gain.setValueAtTime(0.001, now);
          fluteGain.gain.linearRampToValueAtTime(0.048, now + 0.35);
          fluteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

          fluteOsc.connect(fluteGain);
          fluteGain.connect(this.dayGain);
          fluteOsc.start(now);
          fluteOsc.stop(now + 2.2);
        }

        if (Math.random() < 0.22) {
          const birdOsc = this.ctx.createOscillator();
          const birdGain = this.ctx.createGain();
          birdOsc.type = 'triangle';
          birdOsc.frequency.setValueAtTime(1450 + Math.random() * 450, now);
          birdOsc.frequency.exponentialRampToValueAtTime(1950 + Math.random() * 500, now + 0.11);

          birdGain.gain.setValueAtTime(0.001, now);
          birdGain.gain.linearRampToValueAtTime(0.045, now + 0.025);
          birdGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

          birdOsc.connect(birdGain);
          birdGain.connect(this.dayGain);
          birdOsc.start(now);
          birdOsc.stop(now + 0.22);
        }
        this.melodyIndex++;
      }

      // --- NIGHT FESTIVAL GONG, DRUM & CRICKETS ---
      if (this.nightGain && this.nightGain.gain.value > 0.03) {
        if (!usingMp3Bgm && this.nightBeat % 2 === 0) {
          const drumOsc = this.ctx.createOscillator();
          const drumGain = this.ctx.createGain();
          drumOsc.type = 'sine';
          drumOsc.frequency.setValueAtTime(88, now);
          drumOsc.frequency.exponentialRampToValueAtTime(48, now + 0.22);

          drumGain.gain.setValueAtTime(0.001, now);
          drumGain.gain.linearRampToValueAtTime(0.18, now + 0.015);
          drumGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

          drumOsc.connect(drumGain);
          drumGain.connect(this.nightGain);
          drumOsc.start(now);
          drumOsc.stop(now + 0.45);
        }

        if (!usingMp3Bgm && (this.nightBeat % 3 === 0 || Math.random() < 0.35)) {
          const gongFreq = nightGongs[this.nightBeat % nightGongs.length];
          const gongOsc = this.ctx.createOscillator();
          const gongGain = this.ctx.createGain();
          gongOsc.type = 'triangle';
          gongOsc.frequency.setValueAtTime(gongFreq, now);

          gongGain.gain.setValueAtTime(0.001, now);
          gongGain.gain.linearRampToValueAtTime(0.16, now + 0.045);
          gongGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

          gongOsc.connect(gongGain);
          gongGain.connect(this.nightGain);
          gongOsc.start(now);
          gongOsc.stop(now + 2.5);
        }

        if (this.nightBeat % 2 === 1) {
          this.triggerRhythmicCricket(now + 0.12);
        }

        this.nightBeat++;
      }
    }, 750);

    this.ambientIntervalId = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (this.nightGain && this.nightGain.gain.value > 0.03) {
        if (Math.random() < 0.65) {
          this.triggerCampfireCrackle(this.ctx.currentTime);
        }
      }
    }, 280);
  }

  public dispose() {
    if (this.musicIntervalId !== null) {
      window.clearInterval(this.musicIntervalId);
      this.musicIntervalId = null;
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
      this.streamSource?.stop();
      this.lfoOsc?.stop();
      this.bgmSource?.stop();
    } catch {
      // ignore already-stopped nodes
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
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.padGain = null;
    this.dayGain = null;
    this.nightGain = null;
    this.streamGain = null;
    this.sfxGain = null;
    this.streamSource = null;
    this.lfoOsc = null;
    this.bgmSource = null;
    this.crackleBuffer = null;
    this.gameAudioStarted = false;
    this.pendingStart = false;
    this.pendingIntroGong = false;
  }
}

export const soundManager = new SoundManager();
