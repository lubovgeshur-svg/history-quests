// Легкий звуковий фідбек через Web Audio API (без зовнішніх mp3, усе в try/catch)

const SFX_KEY = 'clio_sfx_enabled';
let audioCtx = null;

export function loadSfxEnabled() {
  try {
    const val = window.localStorage.getItem(SFX_KEY);
    return val === null ? true : val === '1';
  } catch {
    return true;
  }
}

export function saveSfxEnabled(enabled) {
  try {
    window.localStorage.setItem(SFX_KEY, enabled ? '1' : '0');
  } catch {
    // Ігноруємо
  }
}

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function playTone(freq, duration, startOffset = 0, gainVal = 0.08, type = 'sine') {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
    gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainVal, ctx.currentTime + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffset);
    osc.stop(ctx.currentTime + startOffset + duration + 0.02);
  } catch {
    // Ігноруємо помилки Web Audio API
  }
}

/** Приємний тихий «дзень» при правильній відповіді */
export function playDing(enabled = true) {
  if (!enabled) return;
  playTone(659.25, 0.14, 0, 0.07, 'sine');     // E5
  playTone(987.77, 0.22, 0.08, 0.07, 'sine');  // B5
}

/** М'який звук при помилці */
export function playSoftMiss(enabled = true) {
  if (!enabled) return;
  playTone(240, 0.14, 0, 0.05, 'triangle');
}

/** Легка фанфара на фініші */
export function playFanfare(enabled = true) {
  if (!enabled) return;
  playTone(523.25, 0.16, 0, 0.08, 'triangle');     // C5
  playTone(659.25, 0.16, 0.12, 0.08, 'triangle');  // E5
  playTone(783.99, 0.18, 0.24, 0.08, 'triangle');  // G5
  playTone(1046.5, 0.42, 0.36, 0.09, 'sine');      // C6
}
