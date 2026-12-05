// Procedural Web Audio API wood-and-brass workshop foley (zero external audio files).

/** Create a lightweight workshop audio controller (lazy-initializes AudioContext on gesture). */
export function createWorkshopAudio() {
  return {
    ctx: null,
    noiseBuffer: null,
    enabled: true,
    setEnabled(flag) {
      this.enabled = Boolean(flag);
    },
  };
}

/** Play a crisp wooden tile tap (adds a bright brass harmonic ping when gilded). */
export function playTileTap(audio, gilded = false) {
  const ctx = ensureContext(audio);
  if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.004;
    playNoiseBurst(ctx, audio.noiseBuffer, t, { freq: gilded ? 2100 : 1600, q: 2.2, dur: 0.024, gain: 0.13 });
    playPitchTone(ctx, t, {
      type: 'triangle',
      startFreq: gilded ? 470 : 405,
      endFreq: gilded ? 255 : 210,
      dur: 0.058,
      gain: 0.16,
      filterFreq: 1800,
    });
    playPitchTone(ctx, t, {
      type: 'sine',
      startFreq: 195,
      endFreq: 145,
      dur: 0.072,
      gain: 0.09,
    });
    if (gilded) {
      playBellNote(ctx, t + 0.004, 1318.51, 0.22, 0.075);
      playBellNote(ctx, t + 0.008, 2637.02, 0.18, 0.032);
    }
  } catch {
    // Ignore audio scheduling errors in restricted sandboxes.
  }
}

/** Play a tactile wood lock click followed by a warm brass chord scaled to seam overlap. */
export function playSeamSnap(audio, overlapLen = 2, gildedCount = 0) {
  const ctx = ensureContext(audio);
  if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.004;
    playNoiseBurst(ctx, audio.noiseBuffer, t, { freq: 1250, q: 1.8, dur: 0.028, gain: 0.15 });
    playPitchTone(ctx, t, {
      type: 'triangle',
      startFreq: 320,
      endFreq: 148,
      dur: 0.06,
      gain: 0.18,
      filterFreq: 1300,
    });

    const notes = overlapLen >= 4
      ? [392.0, 493.88, 587.33, 739.99, 880.0]
      : overlapLen === 3
        ? [349.23, 440.0, 523.25]
        : [329.63, 493.88];
    const noteDur = overlapLen >= 4 ? 0.56 : overlapLen === 3 ? 0.44 : 0.34;
    const baseGain = overlapLen >= 4 ? 0.065 : overlapLen === 3 ? 0.075 : 0.085;

    for (let i = 0; i < notes.length; i += 1) {
      const start = t + 0.018 + i * 0.024;
      playBrassBellVoice(ctx, start, notes[i], noteDur, baseGain);
    }

    if (gildedCount > 0) {
      playBellNote(ctx, t + 0.045, 1567.98, 0.42, 0.055);
      if (gildedCount > 1) {
        playBellNote(ctx, t + 0.085, 1975.53, 0.46, 0.05);
      }
    }
  } catch {
    // Ignore audio scheduling errors in restricted sandboxes.
  }
}

/** Play a celebratory warm marimba and brass 5-note ascending cadence on Keystone lock. */
export function playKeystoneLock(audio) {
  const ctx = ensureContext(audio);
  if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.005;
    playPitchTone(ctx, t, {
      type: 'sine',
      startFreq: 165,
      endFreq: 82,
      dur: 0.095,
      gain: 0.18,
    });
    playNoiseBurst(ctx, audio.noiseBuffer, t, { freq: 1850, q: 2.4, dur: 0.022, gain: 0.11 });

    const cadence = [523.25, 587.33, 659.25, 783.99, 1046.5];
    for (let i = 0; i < cadence.length; i += 1) {
      const start = t + 0.03 + i * 0.078;
      const isFinal = i === cadence.length - 1;
      const dur = isFinal ? 0.72 : 0.28;
      playMarimbaNote(ctx, start, cadence[i], dur, isFinal ? 0.13 : 0.1);
      if (i >= 2) {
        playBrassBellVoice(ctx, start + 0.006, cadence[i] * 0.5, isFinal ? 0.78 : 0.34, isFinal ? 0.08 : 0.055);
      }
    }
    playBrassBellVoice(ctx, t + 0.03 + 4 * 0.078, 261.63, 0.82, 0.09);
  } catch {
    // Ignore audio scheduling errors in restricted sandboxes.
  }
}

/** Play a soft, muted low double-wood thud for invalid word or missing tile feedback. */
export function playInvalidKnock(audio) {
  const ctx = ensureContext(audio);
  if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.004;
    playPitchTone(ctx, t, {
      type: 'triangle',
      startFreq: 175,
      endFreq: 112,
      dur: 0.066,
      gain: 0.11,
      filterFreq: 420,
    });
    playPitchTone(ctx, t + 0.082, {
      type: 'triangle',
      startFreq: 145,
      endFreq: 94,
      dur: 0.072,
      gain: 0.1,
      filterFreq: 380,
    });
  } catch {
    // Ignore audio scheduling errors in restricted sandboxes.
  }
}

/** Play a gentle descending wood slide tone when undoing a forged joint. */
export function playUndoSlide(audio) {
  const ctx = ensureContext(audio);
  if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.004;
    playNoiseBurst(ctx, audio.noiseBuffer, t, { freq: 720, q: 1.4, dur: 0.095, gain: 0.045 });
    playPitchTone(ctx, t, {
      type: 'triangle',
      startFreq: 390,
      endFreq: 215,
      dur: 0.125,
      gain: 0.1,
      filterFreq: 920,
    });
  } catch {
    // Ignore audio scheduling errors in restricted sandboxes.
  }
}

/** Play a delicate brass ratchet click when toggling or cycling seam overlap length. */
export function playSeamToggle(audio) {
  const ctx = ensureContext(audio);
  if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.003;
    playNoiseBurst(ctx, audio.noiseBuffer, t, { freq: 3400, q: 4.5, dur: 0.015, gain: 0.09 });
    playPitchTone(ctx, t, {
      type: 'sine',
      startFreq: 1760,
      endFreq: 1480,
      dur: 0.036,
      gain: 0.055,
    });
  } catch {
    // Ignore audio scheduling errors in restricted sandboxes.
  }
}

function ensureContext(audio) {
  if (!audio || audio.enabled === false) return null;
  try {
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return null;
    if (!audio.ctx) {
      audio.ctx = new AudioCtx();
    }
    if (audio.ctx.state === 'suspended') {
      const resumed = audio.ctx.resume();
      if (resumed && typeof resumed.catch === 'function') {
        resumed.catch(() => {});
      }
    }
    if (!audio.noiseBuffer) {
      audio.noiseBuffer = buildNoiseBuffer(audio.ctx);
    }
    return audio.ctx;
  } catch {
    return null;
  }
}

function buildNoiseBuffer(ctx) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.12));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x51a7c3d9;
  for (let i = 0; i < length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  return buffer;
}

function playNoiseBurst(ctx, noiseBuffer, startTime, { freq, q, dur, gain }) {
  if (!noiseBuffer) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, startTime);
  filter.Q.setValueAtTime(q, startTime);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + 0.003);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  src.connect(filter);
  filter.connect(env);
  env.connect(ctx.destination);
  src.start(startTime);
  src.stop(startTime + dur + 0.01);
}

function playPitchTone(ctx, startTime, { type, startFreq, endFreq, dur, gain, filterFreq = null }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, startTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + dur);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  if (filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    osc.connect(filter);
    filter.connect(env);
  } else {
    osc.connect(env);
  }
  env.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + dur + 0.015);
}

function playBellNote(ctx, startTime, freq, dur, gain) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startTime);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  osc.connect(env);
  env.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + dur + 0.02);
}

function playBrassBellVoice(ctx, startTime, freq, dur, gain) {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, startTime);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(3400, freq * 5.2), startTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 2.1), startTime + dur);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  osc.connect(filter);
  filter.connect(env);
  env.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + dur + 0.02);

  playBellNote(ctx, startTime + 0.004, freq * 2, dur * 0.65, gain * 0.36);
}

function playMarimbaNote(ctx, startTime, freq, dur, gain) {
  playBellNote(ctx, startTime, freq, dur, gain);
  playBellNote(ctx, startTime, freq * 4, Math.min(0.075, dur * 0.25), gain * 0.24);
}
