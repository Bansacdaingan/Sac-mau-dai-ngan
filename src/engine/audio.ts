// Procedural Web Audio API Sound Manager for Sắc Màu Đại Ngàn
export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dayGain: GainNode | null = null;
  private nightGain: GainNode | null = null;
  private streamGain: GainNode | null = null;

  private streamSource: AudioBufferSourceNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private crackleBuffer: AudioBuffer | null = null;

  private muted = false;
  private isNight = false;
  private isRunning = false;
  private musicIntervalId: number | null = null;
  private ambientIntervalId: number | null = null;
  private melodyIndex = 0;
  private nightBeat = 0;
  private cricketStep = 0;

  constructor() {}

  public init() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (this.ctx || this.isRunning) return;

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;

      this.ctx = new AudioContextClass();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.78;
      this.masterGain.connect(this.ctx.destination);

      this.dayGain = this.ctx.createGain();
      this.dayGain.gain.value = this.isNight ? 0.0 : 1.0;
      this.dayGain.connect(this.masterGain);

      this.nightGain = this.ctx.createGain();
      this.nightGain.gain.value = this.isNight ? 1.0 : 0.0;
      this.nightGain.connect(this.masterGain);

      this.streamGain = this.ctx.createGain();
      this.streamGain.gain.value = this.isNight ? 0.08 : 0.18;
      this.streamGain.connect(this.masterGain);

      this.initContinuousStream();
      this.initCrackleBuffer();
      this.startAudioLoop();
      this.isRunning = true;
    } catch (e) {
      console.warn('Web Audio initialization error:', e);
    }
  }

  private initContinuousStream() {
    if (!this.ctx || !this.streamGain) return;

    // 4-second seamless pink/white filtered noise buffer for gentle flowing stream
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

    // Crossfade buffer loop boundaries smoothly over 256 samples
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

    // Gentle LFO to give the stream subtle natural ebb and flow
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
    if (!this.ctx) return;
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

    // Occasional warm wood ember pop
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

    // Rhythmic 4-pulse cricket trill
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

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setNight(night: boolean) {
    this.isNight = night;
    if (!this.ctx || !this.dayGain || !this.nightGain) return;

    const now = this.ctx.currentTime;
    const fadeTime = 1.5; // 1.5s fade out / fade in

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
        this.streamGain.gain.linearRampToValueAtTime(0.08, now + fadeTime);
      }
    } else {
      this.nightGain.gain.linearRampToValueAtTime(0.0, now + fadeTime);
      this.dayGain.gain.linearRampToValueAtTime(1.0, now + fadeTime);
      if (this.streamGain) {
        this.streamGain.gain.cancelScheduledValues(now);
        this.streamGain.gain.setValueAtTime(this.streamGain.gain.value, now);
        this.streamGain.gain.linearRampToValueAtTime(0.18, now + fadeTime);
      }
    }
  }

  public playSuccessChime() {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  public playDoorOpenChime() {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 392.0, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.8);
    });
  }

  public playVictoryFanfare() {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }

  private startAudioLoop() {
    if (!this.ctx) return;

    // Central Highlands pentatonic scale frequencies (Hz) for T'rưng / flute (~80 BPM feel -> 750ms)
    const dayPentatonic = [261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 440.0, 392.0, 587.33, 523.25];
    // Deep festival gong & drum notes for night
    const nightGongs = [110.0, 146.83, 164.81, 220.0]; // A2, D3, E3, A3

    // Musical pulse loop (every 750ms ~ 80 BPM)
    this.musicIntervalId = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;

      // --- DAY MUSIC & FOREST BIRDS ---
      if (this.dayGain && this.dayGain.gain.value > 0.03) {
        // Gentle T'rưng pentatonic note on most beats
        if (this.melodyIndex % 3 !== 2) {
          const freq = dayPentatonic[this.melodyIndex % dayPentatonic.length];
          const osc = this.ctx.createOscillator();
          const noteGain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);

          noteGain.gain.setValueAtTime(0.001, now);
          noteGain.gain.linearRampToValueAtTime(0.16, now + 0.04);
          noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

          osc.connect(noteGain);
          noteGain.connect(this.dayGain);
          osc.start(now);
          osc.stop(now + 1.45);
        }

        // Occasional warm bamboo flute sustain
        if (this.melodyIndex % 8 === 0) {
          const fluteFreq = dayPentatonic[(this.melodyIndex + 2) % dayPentatonic.length] * 1.5;
          const fluteOsc = this.ctx.createOscillator();
          const fluteGain = this.ctx.createGain();
          fluteOsc.type = 'triangle';
          fluteOsc.frequency.setValueAtTime(fluteFreq * 0.98, now);
          fluteOsc.frequency.linearRampToValueAtTime(fluteFreq, now + 0.25);

          fluteGain.gain.setValueAtTime(0.001, now);
          fluteGain.gain.linearRampToValueAtTime(0.055, now + 0.35);
          fluteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

          fluteOsc.connect(fluteGain);
          fluteGain.connect(this.dayGain);
          fluteOsc.start(now);
          fluteOsc.stop(now + 2.2);
        }

        // Sporadic daytime forest bird chirp
        if (Math.random() < 0.22) {
          const birdOsc = this.ctx.createOscillator();
          const birdGain = this.ctx.createGain();
          birdOsc.type = 'triangle';
          birdOsc.frequency.setValueAtTime(1450 + Math.random() * 450, now);
          birdOsc.frequency.exponentialRampToValueAtTime(1950 + Math.random() * 500, now + 0.11);

          birdGain.gain.setValueAtTime(0.001, now);
          birdGain.gain.linearRampToValueAtTime(0.05, now + 0.025);
          birdGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

          birdOsc.connect(birdGain);
          birdGain.connect(this.dayGain);
          birdOsc.start(now);
          birdOsc.stop(now + 0.22);
        }
        this.melodyIndex++;
      }

      // --- NIGHT FESTIVAL GONG & DRUM ---
      if (this.nightGain && this.nightGain.gain.value > 0.03) {
        // Steady festival drum thump on alternating beats
        if (this.nightBeat % 2 === 0) {
          const drumOsc = this.ctx.createOscillator();
          const drumGain = this.ctx.createGain();
          drumOsc.type = 'sine';
          drumOsc.frequency.setValueAtTime(88, now);
          drumOsc.frequency.exponentialRampToValueAtTime(48, now + 0.22);

          drumGain.gain.setValueAtTime(0.001, now);
          drumGain.gain.linearRampToValueAtTime(0.22, now + 0.015);
          drumGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

          drumOsc.connect(drumGain);
          drumGain.connect(this.nightGain);
          drumOsc.start(now);
          drumOsc.stop(now + 0.45);
        }

        // Deep resonant gong every 2–3 beats
        if (this.nightBeat % 3 === 0 || Math.random() < 0.35) {
          const gongFreq = nightGongs[this.nightBeat % nightGongs.length];
          const gongOsc = this.ctx.createOscillator();
          const gongGain = this.ctx.createGain();
          gongOsc.type = 'triangle';
          gongOsc.frequency.setValueAtTime(gongFreq, now);

          gongGain.gain.setValueAtTime(0.001, now);
          gongGain.gain.linearRampToValueAtTime(0.2, now + 0.045);
          gongGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

          gongOsc.connect(gongGain);
          gongGain.connect(this.nightGain);
          gongOsc.start(now);
          gongOsc.stop(now + 2.5);
        }

        // Rhythmic night cricket trill every ~1.5s (every 2 musical ticks)
        if (this.nightBeat % 2 === 1) {
          this.triggerRhythmicCricket(now + 0.12);
        }

        this.nightBeat++;
      }
    }, 750);

    // High-frequency ambient tick for organic campfire crackles (every 280ms)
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
    try {
      this.streamSource?.stop();
      this.lfoOsc?.stop();
    } catch {
      // ignore already-stopped nodes
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.dayGain = null;
    this.nightGain = null;
    this.streamGain = null;
    this.streamSource = null;
    this.lfoOsc = null;
    this.crackleBuffer = null;
    this.isRunning = false;
  }
}

export const soundManager = new SoundManager();
