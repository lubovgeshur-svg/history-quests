// Процедурний аудіо-рушій «Олімпійський Фінал» (Web Audio API, без зовнішніх файлів)

let audioCtx = null;
let isMuted = false;
const activeNodes = new Set();
const activeTimers = new Set();

function getContext() {
  if (isMuted) return null;
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function trackNode(node) {
  if (!node) return node;
  activeNodes.add(node);
  try {
    const prevEnded = node.onended;
    node.onended = () => {
      activeNodes.delete(node);
      if (typeof prevEnded === 'function') prevEnded();
    };
  } catch {
    // Деякі ноди не мають onended
  }
  return node;
}

function scheduleTimer(fn, ms) {
  const id = window.setTimeout(() => {
    activeTimers.delete(id);
    fn();
  }, ms);
  activeTimers.add(id);
  return id;
}

export function getOlympicMuted() {
  return isMuted;
}

export function setOlympicMuted(muted) {
  isMuted = Boolean(muted);
  if (isMuted) {
    stopOlympicAudio();
  }
}

export function unlockOlympicAudio() {
  const ctx = getContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      ctx.resume().catch(() => {});
    } catch {
      // Ігноруємо обмеження autoplay
    }
  }
}

export function stopOlympicAudio() {
  activeTimers.forEach((id) => window.clearTimeout(id));
  activeTimers.clear();
  activeNodes.forEach((node) => {
    try {
      if (typeof node.stop === 'function') node.stop();
      if (typeof node.disconnect === 'function') node.disconnect();
    } catch {
      // Нода вже зупинена
    }
  });
  activeNodes.clear();
}

function playTone(ctx, { freq, type = 'triangle', start, duration, gainPeak = 0.08, endFreq = null }) {
  const osc = trackNode(ctx.createOscillator());
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.06, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

/** Акт 1: теплий висхідний оркестровий синт-акорд */
export function playActSwell() {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 1.1);
    filter.frequency.exponentialRampToValueAtTime(900, now + 1.9);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.11, now + 0.65);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 1.95);

    filter.connect(master);
    master.connect(ctx.destination);

    // D major 9 chord: теплий тріумфальний тембр
    [146.83, 220.0, 293.66, 369.99, 440.0].forEach((freq, idx) => {
      const osc = trackNode(ctx.createOscillator());
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 2) * 5, now);
      osc.connect(filter);
      osc.start(now + idx * 0.04);
      osc.stop(now + 2.0);
    });
  } catch {
    // Безшумний фолбек
  }
}

/** Акт 2: наростаючий барабанний дріб із відфільтрованого білого шуму */
export function playDrumroll(durationMs = 1350) {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const durSec = Math.max(0.3, durationMs / 1000);
    const bufferSize = Math.floor(ctx.sampleRate * durSec);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      output[i] = Math.random() * 2 - 1;
    }

    const noise = trackNode(ctx.createBufferSource());
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + durSec);
    filter.Q.setValueAtTime(1.8, now);

    const rollGain = ctx.createGain();
    rollGain.gain.setValueAtTime(0.008, now);
    rollGain.gain.exponentialRampToValueAtTime(0.14, now + durSec * 0.92);
    rollGain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    noise.connect(filter);
    filter.connect(rollGain);
    rollGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + durSec + 0.02);

    // Наростаючий ритмічний пульс ударів
    const hitCount = Math.max(8, Math.floor(durationMs / 85));
    for (let i = 0; i < hitCount; i += 1) {
      const progress = i / hitCount;
      const offsetMs = Math.round(progress * (durationMs - 60));
      scheduleTimer(() => {
        const innerCtx = getContext();
        if (!innerCtx) return;
        const t = innerCtx.currentTime;
        playTone(innerCtx, {
          freq: 145 + progress * 35,
          endFreq: 72,
          type: 'triangle',
          start: t,
          duration: 0.075,
          gainPeak: 0.02 + progress * 0.055,
        });
      }, offsetMs);
    }
  } catch {
    // Безшумний фолбек
  }
}

/** Акт 2: окремі тональності для 3-го (бронза), 2-го (срібло) та фанфари для 1-го (золото) */
export function playPodiumReveal(rank) {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    if (rank === 3) {
      // Бронза: теплий нижній інтервал (A3 -> C#4 -> E4)
      [220.0, 277.18, 329.63].forEach((freq, i) => {
        playTone(ctx, {
          freq,
          type: 'triangle',
          start: now + i * 0.09,
          duration: 0.55,
          gainPeak: 0.075,
        });
      });
    } else if (rank === 2) {
      // Срібло: вищий прозорий акорд (C4 -> E4 -> G4 -> C5)
      [261.63, 329.63, 392.0, 523.25].forEach((freq, i) => {
        playTone(ctx, {
          freq,
          type: 'triangle',
          start: now + i * 0.08,
          duration: 0.65,
          gainPeak: 0.08,
        });
      });
    } else {
      // Золото Олімпу: урочисті мажорні фанфари
      const fanfare = [
        { freq: 392.0, start: 0.0, dur: 0.16, peak: 0.11 },
        { freq: 523.25, start: 0.15, dur: 0.16, peak: 0.12 },
        { freq: 659.25, start: 0.3, dur: 0.22, peak: 0.12 },
        { freq: 783.99, start: 0.5, dur: 1.05, peak: 0.13 },
        { freq: 523.25, start: 0.5, dur: 1.05, peak: 0.08 },
        { freq: 392.0, start: 0.5, dur: 1.05, peak: 0.07 },
        { freq: 261.63, start: 0.5, dur: 1.1, peak: 0.09 },
      ];
      fanfare.forEach((n) => {
        playTone(ctx, {
          freq: n.freq,
          type: n.freq >= 520 ? 'triangle' : 'sawtooth',
          start: now + n.start,
          duration: n.dur,
          gainPeak: n.peak,
        });
      });
    }
  } catch {
    // Безшумний фолбек
  }
}

/** Акт 3: кришталевий звук вручення номінації */
export function playMedalChime() {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    playTone(ctx, { freq: 1046.5, type: 'sine', start: now, duration: 0.42, gainPeak: 0.065 });
    playTone(ctx, { freq: 1567.98, type: 'sine', start: now + 0.055, duration: 0.55, gainPeak: 0.05 });
  } catch {
    // Безшумний фолбек
  }
}

/** Акт 4: глибокий аналітичний імпульс */
export function playBossReveal() {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    playTone(ctx, {
      freq: 110.0,
      endFreq: 55.0,
      type: 'sine',
      start: now,
      duration: 0.85,
      gainPeak: 0.16,
    });
    playTone(ctx, {
      freq: 220.0,
      type: 'triangle',
      start: now + 0.12,
      duration: 0.7,
      gainPeak: 0.06,
    });
    playTone(ctx, {
      freq: 261.63,
      type: 'sine',
      start: now + 0.22,
      duration: 0.65,
      gainPeak: 0.045,
    });
  } catch {
    // Безшумний фолбек
  }
}

/** Ігровий сигнал правильної відповіді */
export function playCorrect() {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    playTone(ctx, { freq: 659.25, type: 'triangle', start: now, duration: 0.16, gainPeak: 0.095 });
    playTone(ctx, { freq: 987.77, type: 'triangle', start: now + 0.09, duration: 0.34, gainPeak: 0.1 });
  } catch {
    // Безшумний фолбек
  }
}

/** Ігровий сигнал помилки */
export function playWrong() {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    playTone(ctx, { freq: 196.0, endFreq: 164.81, type: 'sawtooth', start: now, duration: 0.2, gainPeak: 0.05 });
    playTone(ctx, { freq: 155.56, endFreq: 130.81, type: 'triangle', start: now + 0.14, duration: 0.3, gainPeak: 0.075 });
  } catch {
    // Безшумний фолбек
  }
}
