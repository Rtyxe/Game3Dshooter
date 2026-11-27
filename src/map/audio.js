/**
 * 100% Procedural Web Audio API Soundscape & Surface-Aware Footsteps (src/map/audio.js)
 * Zero external audio files. Lazy-initializes safely on first user gesture.
 */

export function createProceduralAudio() {
  let ctx = null;
  let masterGain = null;
  let windGain = null;
  let windFilter = null;
  let sewerDripTimer = 0;
  let muted = false;
  let started = false;

  const ensureContext = () => {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.35;
      masterGain.connect(ctx.destination);

      // Continuous subtle desert wind bed (filtered noise buffer)
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.4;

      windGain = ctx.createGain();
      windGain.gain.value = 0.14;

      noiseSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);
      noiseSrc.start();

      started = true;
      return true;
    } catch {
      return false;
    }
  };

  const unlock = () => {
    if (!ensureContext()) return;
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };

  const playFootstep = (surface = 'sand') => {
    if (!started || !ctx || !masterGain || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    if (surface === 'metal') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240 + Math.random() * 45, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
      filter.type = 'highpass';
      filter.frequency.value = 180;
      gain.gain.setValueAtTime(0.18, now);
    } else if (surface === 'water') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.11);
      filter.type = 'bandpass';
      filter.frequency.value = 850;
      gain.gain.setValueAtTime(0.16, now);
    } else if (surface === 'asphalt' || surface === 'concrete') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      gain.gain.setValueAtTime(0.22, now);
    } else {
      // Compacted desert sand crunch
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150 + Math.random() * 40, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.075);
      filter.type = 'bandpass';
      filter.frequency.value = 520;
      gain.gain.setValueAtTime(0.11, now);
    }

    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  };

  const playDrip = () => {
    if (!started || !ctx || !masterGain || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880 + Math.random() * 260, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.06);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  };

  const update = (dt, elapsed, zoneId, playerY) => {
    if (!started || !ctx || ctx.state !== 'running') return;
    const inSewers = zoneId === 'SEWERS' || playerY < -0.8;

    if (windGain && windFilter) {
      const gust = 0.1 + Math.sin(elapsed * 0.45) * 0.045;
      windGain.gain.setTargetAtTime(inSewers ? 0.02 : gust, ctx.currentTime, 0.25);
      windFilter.frequency.setTargetAtTime(inSewers ? 140 : 320 + Math.sin(elapsed * 0.7) * 90, ctx.currentTime, 0.25);
    }

    if (inSewers) {
      sewerDripTimer -= dt;
      if (sewerDripTimer <= 0) {
        sewerDripTimer = 0.8 + Math.random() * 1.4;
        playDrip();
      }
    }
  };

  const setMuted = (nextMuted) => {
    muted = nextMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, ctx.currentTime, 0.08);
    }
  };

  return {
    unlock,
    playFootstep,
    update,
    setMuted,
    isMuted: () => muted,
    dispose: () => {
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
