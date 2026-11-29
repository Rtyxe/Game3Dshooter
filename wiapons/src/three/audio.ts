// Studio-grade procedural Web Audio firearm synthesizer (zero external audio files)
import { WeaponId } from '../types/weapons';

interface WeaponAudioProfile {
  /** Overall blast gain multiplier */
  power: number;
  /** Primary blast duration (sec) */
  blastDur: number;
  /** Initial low-pass / band-pass brightness (Hz) */
  crackStartHz: number;
  /** Swept blast body settle frequency (Hz) */
  crackEndHz: number;
  /** Resonant chamber/barrel mid frequency (Hz) */
  bodyHz: number;
  /** Body resonance Q */
  bodyQ: number;
  /** Sub-bass punch start -> end (Hz) and gain */
  subStartHz: number;
  subEndHz: number;
  subGain: number;
  subDur: number;
  /** Range reverb tail send amount */
  reverbSend: number;
  /** Action mechanics */
  action: 'auto' | 'bolt' | 'garand' | 'suppressed' | 'revolver';
  /** Bolt / slide return delay (sec) and metallic pitch (Hz) */
  mechDelay: number;
  mechPitchHz: number;
  mechGain: number;
  /** Brass shell clink delay (0 = none) */
  brassDelay: number;
  /** Optional AR buffer spring twang */
  bufferSpring?: boolean;
  /** Optional dual-baffle brake slap (Barrett / heavy brakes) */
  brakeSlap?: boolean;
}

const WEAPON_AUDIO_PROFILES: Record<WeaponId, WeaponAudioProfile> = {
  // AK Series
  ak47: {
    power: 0.92,
    blastDur: 0.24,
    crackStartHz: 4600,
    crackEndHz: 320,
    bodyHz: 780,
    bodyQ: 1.15,
    subStartHz: 145,
    subEndHz: 38,
    subGain: 0.56,
    subDur: 0.13,
    reverbSend: 0.42,
    action: 'auto',
    mechDelay: 0.058,
    mechPitchHz: 1450,
    mechGain: 0.14,
    brassDelay: 0.26,
  },
  ak12: {
    power: 0.84,
    blastDur: 0.19,
    crackStartHz: 5600,
    crackEndHz: 410,
    bodyHz: 1050,
    bodyQ: 1.05,
    subStartHz: 155,
    subEndHz: 44,
    subGain: 0.44,
    subDur: 0.1,
    reverbSend: 0.36,
    action: 'auto',
    mechDelay: 0.05,
    mechPitchHz: 1750,
    mechGain: 0.12,
    brassDelay: 0.24,
  },
  ak15: {
    power: 0.94,
    blastDur: 0.23,
    crackStartHz: 5100,
    crackEndHz: 330,
    bodyHz: 820,
    bodyQ: 1.2,
    subStartHz: 148,
    subEndHz: 36,
    subGain: 0.58,
    subDur: 0.13,
    reverbSend: 0.44,
    action: 'auto',
    mechDelay: 0.054,
    mechPitchHz: 1560,
    mechGain: 0.13,
    brassDelay: 0.25,
    brakeSlap: true,
  },
  ak200: {
    power: 0.85,
    blastDur: 0.2,
    crackStartHz: 5400,
    crackEndHz: 390,
    bodyHz: 980,
    bodyQ: 1.1,
    subStartHz: 152,
    subEndHz: 43,
    subGain: 0.45,
    subDur: 0.105,
    reverbSend: 0.38,
    action: 'auto',
    mechDelay: 0.052,
    mechPitchHz: 1680,
    mechGain: 0.12,
    brassDelay: 0.24,
  },
  akr: {
    power: 0.88,
    blastDur: 0.175,
    crackStartHz: 6200,
    crackEndHz: 480,
    bodyHz: 1280,
    bodyQ: 1.25,
    subStartHz: 170,
    subEndHz: 48,
    subGain: 0.44,
    subDur: 0.09,
    reverbSend: 0.4,
    action: 'auto',
    mechDelay: 0.044,
    mechPitchHz: 1920,
    mechGain: 0.13,
    brassDelay: 0.22,
  },

  // US Rifle Series
  m1garand: {
    power: 0.98,
    blastDur: 0.28,
    crackStartHz: 4800,
    crackEndHz: 270,
    bodyHz: 690,
    bodyQ: 1.1,
    subStartHz: 140,
    subEndHz: 33,
    subGain: 0.64,
    subDur: 0.15,
    reverbSend: 0.48,
    action: 'garand',
    mechDelay: 0.072,
    mechPitchHz: 1380,
    mechGain: 0.15,
    brassDelay: 0.31,
  },
  m14: {
    power: 0.96,
    blastDur: 0.26,
    crackStartHz: 5100,
    crackEndHz: 290,
    bodyHz: 740,
    bodyQ: 1.15,
    subStartHz: 144,
    subEndHz: 35,
    subGain: 0.6,
    subDur: 0.14,
    reverbSend: 0.46,
    action: 'auto',
    mechDelay: 0.062,
    mechPitchHz: 1580,
    mechGain: 0.15,
    brassDelay: 0.28,
  },
  m16: {
    power: 0.84,
    blastDur: 0.185,
    crackStartHz: 6000,
    crackEndHz: 430,
    bodyHz: 1120,
    bodyQ: 1.05,
    subStartHz: 162,
    subEndHz: 46,
    subGain: 0.42,
    subDur: 0.095,
    reverbSend: 0.36,
    action: 'auto',
    mechDelay: 0.046,
    mechPitchHz: 1850,
    mechGain: 0.11,
    brassDelay: 0.23,
    bufferSpring: true,
  },
  m16a1: {
    power: 0.83,
    blastDur: 0.19,
    crackStartHz: 5800,
    crackEndHz: 410,
    bodyHz: 1080,
    bodyQ: 1.05,
    subStartHz: 158,
    subEndHz: 45,
    subGain: 0.42,
    subDur: 0.095,
    reverbSend: 0.36,
    action: 'auto',
    mechDelay: 0.048,
    mechPitchHz: 1790,
    mechGain: 0.11,
    brassDelay: 0.23,
    bufferSpring: true,
  },
  m4: {
    power: 0.86,
    blastDur: 0.175,
    crackStartHz: 6400,
    crackEndHz: 460,
    bodyHz: 1220,
    bodyQ: 1.15,
    subStartHz: 168,
    subEndHz: 48,
    subGain: 0.45,
    subDur: 0.09,
    reverbSend: 0.38,
    action: 'auto',
    mechDelay: 0.042,
    mechPitchHz: 1950,
    mechGain: 0.12,
    brassDelay: 0.22,
    bufferSpring: true,
  },

  // Pistols Series
  glock17: {
    power: 0.72,
    blastDur: 0.125,
    crackStartHz: 5200,
    crackEndHz: 490,
    bodyHz: 1320,
    bodyQ: 1.0,
    subStartHz: 185,
    subEndHz: 55,
    subGain: 0.34,
    subDur: 0.07,
    reverbSend: 0.26,
    action: 'auto',
    mechDelay: 0.036,
    mechPitchHz: 2250,
    mechGain: 0.11,
    brassDelay: 0.2,
  },
  deagle: {
    power: 0.96,
    blastDur: 0.22,
    crackStartHz: 5500,
    crackEndHz: 310,
    bodyHz: 860,
    bodyQ: 1.2,
    subStartHz: 165,
    subEndHz: 36,
    subGain: 0.62,
    subDur: 0.135,
    reverbSend: 0.48,
    action: 'auto',
    mechDelay: 0.056,
    mechPitchHz: 1620,
    mechGain: 0.15,
    brassDelay: 0.26,
    brakeSlap: true,
  },
  usp: {
    power: 0.48,
    blastDur: 0.065,
    crackStartHz: 1750,
    crackEndHz: 380,
    bodyHz: 520,
    bodyQ: 0.85,
    subStartHz: 195,
    subEndHz: 58,
    subGain: 0.22,
    subDur: 0.05,
    reverbSend: 0.12,
    action: 'suppressed',
    mechDelay: 0.032,
    mechPitchHz: 2450,
    mechGain: 0.14,
    brassDelay: 0.21,
  },
  r8: {
    power: 0.88,
    blastDur: 0.19,
    crackStartHz: 5900,
    crackEndHz: 380,
    bodyHz: 1020,
    bodyQ: 1.25,
    subStartHz: 172,
    subEndHz: 42,
    subGain: 0.5,
    subDur: 0.11,
    reverbSend: 0.4,
    action: 'revolver',
    mechDelay: 0.0,
    mechPitchHz: 2900,
    mechGain: 0.13,
    brassDelay: 0,
  },
  tec9: {
    power: 0.75,
    blastDur: 0.135,
    crackStartHz: 5500,
    crackEndHz: 470,
    bodyHz: 1260,
    bodyQ: 1.1,
    subStartHz: 180,
    subEndHz: 52,
    subGain: 0.35,
    subDur: 0.075,
    reverbSend: 0.28,
    action: 'auto',
    mechDelay: 0.04,
    mechPitchHz: 1980,
    mechGain: 0.13,
    brassDelay: 0.21,
  },
  p250: {
    power: 0.76,
    blastDur: 0.13,
    crackStartHz: 5800,
    crackEndHz: 480,
    bodyHz: 1380,
    bodyQ: 1.05,
    subStartHz: 188,
    subEndHz: 52,
    subGain: 0.36,
    subDur: 0.075,
    reverbSend: 0.28,
    action: 'auto',
    mechDelay: 0.035,
    mechPitchHz: 2320,
    mechGain: 0.11,
    brassDelay: 0.2,
  },

  // Sniper Rifles Series
  m82a1: {
    power: 1.15,
    blastDur: 0.38,
    crackStartHz: 4900,
    crackEndHz: 210,
    bodyHz: 540,
    bodyQ: 1.15,
    subStartHz: 132,
    subEndHz: 25,
    subGain: 0.85,
    subDur: 0.22,
    reverbSend: 0.62,
    action: 'auto',
    mechDelay: 0.088,
    mechPitchHz: 1180,
    mechGain: 0.18,
    brassDelay: 0.34,
    brakeSlap: true,
  },
  ssg08: {
    power: 1.04,
    blastDur: 0.31,
    crackStartHz: 5500,
    crackEndHz: 255,
    bodyHz: 680,
    bodyQ: 1.2,
    subStartHz: 142,
    subEndHz: 30,
    subGain: 0.72,
    subDur: 0.17,
    reverbSend: 0.56,
    action: 'bolt',
    mechDelay: 0.175,
    mechPitchHz: 1620,
    mechGain: 0.15,
    brassDelay: 0.36,
    brakeSlap: true,
  },
  ssg3000: {
    power: 0.98,
    blastDur: 0.28,
    crackStartHz: 5300,
    crackEndHz: 275,
    bodyHz: 730,
    bodyQ: 1.15,
    subStartHz: 146,
    subEndHz: 33,
    subGain: 0.65,
    subDur: 0.155,
    reverbSend: 0.52,
    action: 'bolt',
    mechDelay: 0.175,
    mechPitchHz: 1700,
    mechGain: 0.15,
    brassDelay: 0.35,
    brakeSlap: true,
  },
  m40a5: {
    power: 0.99,
    blastDur: 0.275,
    crackStartHz: 5450,
    crackEndHz: 280,
    bodyHz: 750,
    bodyQ: 1.18,
    subStartHz: 148,
    subEndHz: 34,
    subGain: 0.66,
    subDur: 0.155,
    reverbSend: 0.52,
    action: 'bolt',
    mechDelay: 0.175,
    mechPitchHz: 1760,
    mechGain: 0.15,
    brassDelay: 0.35,
    brakeSlap: true,
  },
};

function makeSoftClipCurve(drive = 2.4): Float32Array<ArrayBuffer> {
  const n = 1024;
  const buffer = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buffer);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

class ArmoryAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private masterCompressor: DynamicsCompressorNode | null = null;
  private softClipper: WaveShaperNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (!this.ctx) return null;

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.masterCompressor) {
      this.initGraph(this.ctx);
    }

    return this.ctx;
  }

  private initGraph(ctx: AudioContext): void {
    // 1. Master dynamics compressor to prevent clipping and glue transients
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -13;
    comp.knee.value = 10;
    comp.ratio.value = 6.5;
    comp.attack.value = 0.002;
    comp.release.value = 0.14;

    const masterOut = ctx.createGain();
    masterOut.gain.value = 0.92;
    comp.connect(masterOut);
    masterOut.connect(ctx.destination);
    this.masterCompressor = comp;

    // 2. Warm analog-style soft-clipping bus for gunshot punch
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(2.35);
    shaper.oversample = '2x';
    shaper.connect(comp);
    this.softClipper = shaper;

    // 3. Synthesized firing-range / concrete armory stereo impulse response
    const irDur = 1.25;
    const irLen = Math.floor(ctx.sampleRate * irDur);
    const irBuffer = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = irBuffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < irLen; i++) {
        const t = i / ctx.sampleRate;
        // Early crisp concrete reflection tap around 18-32ms + smooth outdoor/range tail
        const early =
          t > 0.014 && t < 0.042 ? Math.exp(-(t - 0.014) * 90) * 0.65 : 0;
        const tail = Math.exp(-t * 3.8) * (1 - Math.exp(-t * 80));
        const white = Math.random() * 2 - 1;
        // Gentle 1-pole damping so tail gets darker over distance
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * (tail * 0.75 + early * 0.35);
      }
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = irBuffer;

    const revFilter = ctx.createBiquadFilter();
    revFilter.type = 'lowpass';
    revFilter.frequency.value = 2400;

    const revGain = ctx.createGain();
    revGain.gain.value = 0.55;

    revGain.connect(convolver);
    convolver.connect(revFilter);
    revFilter.connect(comp);

    this.reverbNode = convolver;
    this.reverbBus = revGain;

    // 4. Cached 2-second broadband white-noise buffer for zero-GC shot transients
    const nLen = ctx.sampleRate * 2;
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nData = nBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      nData[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = nBuf;
  }

  private spawnNoiseSlice(
    ctx: AudioContext,
    startTime: number,
    duration: number
  ): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const maxOffset = Math.max(0.01, (this.noiseBuffer?.duration ?? 2) - duration - 0.05);
    const offset = Math.random() * maxOffset;
    src.start(startTime, offset, duration + 0.02);
    return src;
  }

  /**
   * Crisp mechanical safety/selector switch detent click (replaces old triangle beep).
   */
  public playSelectorClick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterCompressor || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = this.spawnNoiseSlice(ctx, now, 0.018);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800 + (Math.random() - 0.5) * 300, now);
    bp.Q.setValueAtTime(3.2, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterCompressor);
    src.stop(now + 0.018);
  }

  /**
   * Plays a crisp mechanical metallic ping/click burst (used for bolt carrier, latch, brass clink, etc.)
   */
  private playMetallicClick(
    ctx: AudioContext,
    time: number,
    freqHz: number,
    dur: number,
    gainAmt: number,
    q = 4.5
  ): void {
    if (!this.masterCompressor || !this.noiseBuffer) return;

    const src = this.spawnNoiseSlice(ctx, time, dur);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freqHz, time);
    bp.frequency.exponentialRampToValueAtTime(freqHz * 0.72, time + dur);
    bp.Q.setValueAtTime(q, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gainAmt, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterCompressor);
    src.stop(time + dur + 0.005);
  }

  /**
   * Plays an authentic multi-layered procedural gunshot + mechanical cycle tailored to each weapon.
   */
  public playShot(weaponId: WeaponId): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.softClipper || !this.masterCompressor || !this.reverbBus || !this.noiseBuffer) {
      return;
    }

    const p = WEAPON_AUDIO_PROFILES[weaponId];
    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08; // subtle natural shot-to-shot variation

    // Pre-ignition cylinder click for R8 double-action trigger/cylinder lock
    if (p.action === 'revolver') {
      this.playMetallicClick(ctx, now, 3200 * jitter, 0.02, 0.16, 5.5);
    }

    const blastStart = p.action === 'revolver' ? now + 0.016 : now;

    // ------------------------------------------------------------------------
    // LAYER 1: High-pressure Supersonic Crack / Firing Ignition Snap
    // ------------------------------------------------------------------------
    if (p.action !== 'suppressed') {
      const crackDur = 0.032;
      const crackSrc = this.spawnNoiseSlice(ctx, blastStart, crackDur);
      const crackHp = ctx.createBiquadFilter();
      crackHp.type = 'highpass';
      crackHp.frequency.setValueAtTime(1650 * jitter, blastStart);

      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.65 * p.power, blastStart);
      crackGain.gain.exponentialRampToValueAtTime(0.0001, blastStart + crackDur);

      crackSrc.connect(crackHp);
      crackHp.connect(crackGain);
      crackGain.connect(this.softClipper);
      crackSrc.stop(blastStart + crackDur + 0.005);
    }

    // ------------------------------------------------------------------------
    // LAYER 2: Muzzle Blast Body (swept lowpass + resonant barrel/brake bark)
    // ------------------------------------------------------------------------
    const blastSrc = this.spawnNoiseSlice(ctx, blastStart, p.blastDur);

    const sweepLp = ctx.createBiquadFilter();
    sweepLp.type = 'lowpass';
    sweepLp.frequency.setValueAtTime(p.crackStartHz * jitter, blastStart);
    sweepLp.frequency.exponentialRampToValueAtTime(p.crackEndHz * jitter, blastStart + p.blastDur * 0.82);
    sweepLp.Q.setValueAtTime(0.9, blastStart);

    const bodyPeak = ctx.createBiquadFilter();
    bodyPeak.type = 'peaking';
    bodyPeak.frequency.setValueAtTime(p.bodyHz * jitter, blastStart);
    bodyPeak.Q.setValueAtTime(p.bodyQ, blastStart);
    bodyPeak.gain.setValueAtTime(p.action === 'suppressed' ? 2.5 : 5.5, blastStart);

    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(0.0001, blastStart);
    blastGain.gain.linearRampToValueAtTime(0.75 * p.power, blastStart + 0.0025);
    blastGain.gain.exponentialRampToValueAtTime(0.0001, blastStart + p.blastDur);

    blastSrc.connect(sweepLp);
    sweepLp.connect(bodyPeak);
    bodyPeak.connect(blastGain);
    blastGain.connect(this.softClipper);

    // Send part of blast to stereo range reverb tail
    if (p.reverbSend > 0) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = p.reverbSend;
      blastGain.connect(sendGain);
      sendGain.connect(this.reverbBus);
    }
    blastSrc.stop(blastStart + p.blastDur + 0.01);

    // Optional secondary baffle shockwave slap (Barrett .50, Deagle, AK-15, Bolt Sniper brakes)
    if (p.brakeSlap) {
      const slapTime = blastStart + 0.007;
      const slapDur = p.blastDur * 0.52;
      const slapSrc = this.spawnNoiseSlice(ctx, slapTime, slapDur);
      const slapBp = ctx.createBiquadFilter();
      slapBp.type = 'bandpass';
      slapBp.frequency.setValueAtTime(p.bodyHz * 1.45 * jitter, slapTime);
      slapBp.Q.setValueAtTime(1.1, slapTime);

      const slapGain = ctx.createGain();
      slapGain.gain.setValueAtTime(0.42 * p.power, slapTime);
      slapGain.gain.exponentialRampToValueAtTime(0.0001, slapTime + slapDur);

      slapSrc.connect(slapBp);
      slapBp.connect(slapGain);
      slapGain.connect(this.softClipper);
      slapSrc.stop(slapTime + slapDur + 0.01);
    }

    // ------------------------------------------------------------------------
    // LAYER 3: Chest-Thumping Sub-Bass Pressure Punch
    // ------------------------------------------------------------------------
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(p.subStartHz * jitter, blastStart);
    subOsc.frequency.exponentialRampToValueAtTime(p.subEndHz, blastStart + p.subDur);

    subGain.gain.setValueAtTime(0.0001, blastStart);
    subGain.gain.linearRampToValueAtTime(p.subGain, blastStart + 0.003);
    subGain.gain.exponentialRampToValueAtTime(0.0001, blastStart + p.subDur);

    subOsc.connect(subGain);
    subGain.connect(this.softClipper);
    subOsc.start(blastStart);
    subOsc.stop(blastStart + p.subDur + 0.01);

    // ------------------------------------------------------------------------
    // LAYER 4: Mechanical Action Cycle (Bolt carrier / AR buffer spring / Bolt action / Garand PING)
    // ------------------------------------------------------------------------
    if (p.bufferSpring) {
      // Subtle AR-15 buffer tube spring zip/resonance
      const sprOsc = ctx.createOscillator();
      const sprGain = ctx.createGain();
      sprOsc.type = 'triangle';
      sprOsc.frequency.setValueAtTime(640 * jitter, blastStart + 0.015);
      sprOsc.frequency.exponentialRampToValueAtTime(420, blastStart + 0.095);
      sprGain.gain.setValueAtTime(0.032, blastStart + 0.015);
      sprGain.gain.exponentialRampToValueAtTime(0.0001, blastStart + 0.1);
      sprOsc.connect(sprGain);
      sprGain.connect(this.masterCompressor);
      sprOsc.start(blastStart + 0.015);
      sprOsc.stop(blastStart + 0.105);
    }

    if (p.action === 'auto' || p.action === 'suppressed') {
      // Slide / bolt carrier opening & slamming forward
      this.playMetallicClick(
        ctx,
        blastStart + p.mechDelay,
        p.mechPitchHz * jitter,
        0.022,
        p.mechGain,
        3.6
      );
      this.playMetallicClick(
        ctx,
        blastStart + p.mechDelay + 0.038,
        p.mechPitchHz * 0.78 * jitter,
        0.026,
        p.mechGain * 0.85,
        3.2
      );
    } else if (p.action === 'bolt') {
      // Manual bolt-action: handle lift + pull back + push forward + lock down (synced to 0.42s anim)
      this.playMetallicClick(ctx, blastStart + 0.16, p.mechPitchHz * 1.15, 0.024, p.mechGain, 4.8);
      this.playMetallicClick(ctx, blastStart + 0.21, p.mechPitchHz * 0.82, 0.032, p.mechGain * 0.9, 3.4);
      this.playMetallicClick(ctx, blastStart + 0.31, p.mechPitchHz * 0.92, 0.026, p.mechGain * 0.95, 4.0);
      this.playMetallicClick(ctx, blastStart + 0.36, p.mechPitchHz * 1.25, 0.022, p.mechGain, 5.0);
    } else if (p.action === 'garand') {
      // Bolt back clack + authentic multi-partial steel en-bloc clip PING!
      this.playMetallicClick(ctx, blastStart + p.mechDelay, 1650, 0.025, 0.14, 4.2);

      const pingTime = blastStart + 0.088;
      const partials: Array<[number, number, number]> = [
        [2390 * jitter, 0.085, 0.56],
        [3785 * jitter, 0.055, 0.44],
        [5460 * jitter, 0.028, 0.28],
      ];
      for (const [freq, amp, decay] of partials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, pingTime);
        g.gain.setValueAtTime(0.0001, pingTime);
        g.gain.linearRampToValueAtTime(amp, pingTime + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, pingTime + decay);
        osc.connect(g);
        g.connect(this.masterCompressor);
        if (this.reverbBus) {
          const rg = ctx.createGain();
          rg.gain.value = 0.22;
          g.connect(rg);
          rg.connect(this.reverbBus);
        }
        osc.start(pingTime);
        osc.stop(pingTime + decay + 0.01);
      }
    }

    // ------------------------------------------------------------------------
    // LAYER 5: Subtle Delayed Brass Shell Casing Clink on Concrete Floor
    // ------------------------------------------------------------------------
    if (p.brassDelay > 0) {
      const t1 = blastStart + p.brassDelay + Math.random() * 0.04;
      const baseClink = (weaponId === 'm82a1' ? 3100 : 4400) * jitter;
      this.playMetallicClick(ctx, t1, baseClink, 0.018, 0.045, 7.5);
      this.playMetallicClick(ctx, t1 + 0.048, baseClink * 1.12, 0.014, 0.026, 8.0);
    }
  }
}

export const armoryAudio = new ArmoryAudioEngine();
