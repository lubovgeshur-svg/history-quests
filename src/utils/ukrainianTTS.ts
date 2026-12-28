// Надійний модуль суворої української озвучки (Strict Ukrainian TTS)
// Використовує виключно Web Speech API (window.speechSynthesis) без чужомовного фолбеку.

export const NO_UKRAINIAN_VOICE_MESSAGE =
  'У цьому браузері немає українського голосу. Відкрийте Clio.UA в Microsoft Edge (там є природні голоси Polina та Ostap) або додайте українське мовлення в налаштуваннях Windows.';

export interface SpeechResult {
  ok: boolean;
  reason?: 'stopped' | 'empty' | 'unsupported' | 'no-ukrainian-voice' | 'error';
  message?: string;
  voiceName?: string;
}

type StateCallback = (speaking: boolean) => void;

let cachedVoices: SpeechSynthesisVoice[] = [];
let listenersBound = false;
let activeSessionId = 0;
let activeText: string | null = null;
let activeCallback: StateCallback | null = null;

function isSpeechSupported(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.speechSynthesis);
  } catch {
    return false;
  }
}

function bindGlobalListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  try {
    if (window.speechSynthesis) {
      const refreshVoices = () => {
        try {
          const list = window.speechSynthesis.getVoices();
          if (Array.isArray(list) && list.length > 0) {
            cachedVoices = list;
          }
        } catch {
          // Ігноруємо помилки браузера
        }
      };

      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
      } else {
        window.speechSynthesis.onvoiceschanged = refreshVoices;
      }
      refreshVoices();
    }
  } catch {
    // Ігноруємо помилки Web Speech API
  }

  try {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopUkrainianSpeech();
      }
    });
    window.addEventListener('pagehide', () => {
      stopUkrainianSpeech();
    });
  } catch {
    // Ігноруємо обмеження середовища
  }
}

/**
 * Асинхронно отримує список системних голосів (чекає подію voiceschanged,
 * щоб список не був порожнім при першому кліку).
 */
export async function getVoicesAsync(timeoutMs = 350): Promise<SpeechSynthesisVoice[]> {
  if (!isSpeechSupported()) return [];
  bindGlobalListeners();

  try {
    const immediate = window.speechSynthesis.getVoices();
    if (Array.isArray(immediate) && immediate.length > 0) {
      cachedVoices = immediate;
      return immediate;
    }
  } catch {
    return [];
  }

  if (cachedVoices.length > 0) return cachedVoices;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (list: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      if (list.length > 0) cachedVoices = list;
      resolve(list);
    };

    const timer = window.setTimeout(() => {
      try {
        finish(window.speechSynthesis.getVoices() || []);
      } catch {
        finish([]);
      }
    }, timeoutMs);

    const onVoicesChanged = () => {
      window.clearTimeout(timer);
      try {
        window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
      } catch {
        // Ігноруємо
      }
      try {
        finish(window.speechSynthesis.getVoices() || []);
      } catch {
        finish([]);
      }
    };

    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesChanged);
    } catch {
      window.clearTimeout(timer);
      finish([]);
    }
  });
}

/**
 * Суворий відбір ТІЛЬКИ українських голосів.
 * Якщо жодного українського голосу немає — повертає null (заборонено чужомовний фолбек).
 */
export function pickBestUkrainianVoice(
  voices: SpeechSynthesisVoice[] = []
): SpeechSynthesisVoice | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  const ukVoices = voices.filter((voice) => {
    const lang = String(voice?.lang || '').toLowerCase().trim();
    const name = String(voice?.name || '').toLowerCase();
    return (
      lang.startsWith('uk') ||
      name.includes('ukrain') ||
      name.includes('україн') ||
      name.includes('polina') ||
      name.includes('ostap')
    );
  });

  if (ukVoices.length === 0) return null;

  const scoreVoice = (voice: SpeechSynthesisVoice): number => {
    const name = String(voice.name || '').toLowerCase();
    const lang = String(voice.lang || '').toLowerCase().trim();
    let score = 0;

    if (name.includes('polina') || name.includes('ostap')) score += 120;
    if (name.includes('natural')) score += 100;
    if (name.includes('online')) score += 60;
    if (name.includes('google') && (lang.startsWith('uk') || name.includes('україн'))) score += 85;
    if (lang === 'uk-ua' || lang === 'uk_ua') score += 20;
    else if (lang.startsWith('uk')) score += 10;
    if (voice.localService) score += 2;

    return score;
  };

  return [...ukVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
}

/**
 * Очищає текст від емодзі, спецсимволів та розгортає історичні скорочення для природного читання.
 */
export function cleanTextForSpeech(text: string): string {
  return String(text || '')
    // Прибираємо емодзі та невидимі модифікатори
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/[\uFE0F\u200D]/g, '')
    // Прибираємо спецсимволи інтерфейсу
    .replace(/[✓✗✘✔•→←↑↓★☆▪●◆◇▸▹]/g, ' ')
    // Прибираємо тире/дефіс на початку рядка
    .replace(/^\s*[—–\-]+\s*/gm, '')
    // Прибираємо зайві лапки
    .replace(/[«»"„“”]/g, '')
    // Розгортаємо типові скорочення (рр. обов'язково перед р.)
    .replace(/§/g, 'параграф ')
    .replace(/(^|[\s\d(\[])рр\.(?=$|[\s,;:.!?\)\]])/gi, '$1років')
    .replace(/(^|[\s\d(\[])р\.(?=$|[\s,;:.!?\)\]])/gi, '$1року')
    .replace(/(^|[\s\dIVXLCDM(\[])ст\.(?=$|[\s,;:.!?\)\]])/gi, '$1століття')
    // Нормалізуємо пробіли та розділові знаки
    .replace(/\s+([,;:.!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Миттєво зупиняє поточне озвучування й скидає стан активної кнопки.
 */
export function stopUkrainianSpeech(): void {
  activeSessionId += 1;
  const prevCb = activeCallback;
  activeCallback = null;
  activeText = null;

  try {
    if (isSpeechSupported()) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ігноруємо помилки браузера
  }

  prevCb?.(false);
}

/**
 * Озвучує український текст виключно українським голосом.
 * Якщо українського голосу в системі немає — повертає { ok: false, reason: 'no-ukrainian-voice', message }.
 */
export async function speakUkrainian(
  rawText: string,
  onStateChange?: StateCallback
): Promise<SpeechResult> {
  const clean = cleanTextForSpeech(rawText);
  if (!clean) {
    return { ok: false, reason: 'empty' };
  }

  if (!isSpeechSupported()) {
    onStateChange?.(false);
    return {
      ok: false,
      reason: 'no-ukrainian-voice',
      message: NO_UKRAINIAN_VOICE_MESSAGE,
    };
  }

  // Зупиняємо попереднє мовлення та відпускаємо попередню кнопку
  stopUkrainianSpeech();
  const sessionId = activeSessionId;

  const voices = await getVoicesAsync();
  // Якщо під час очікування голосів користувач уже встиг перемкнути слайд або скасувати
  if (sessionId !== activeSessionId) {
    return { ok: false, reason: 'stopped' };
  }

  const selectedVoice = pickBestUkrainianVoice(voices);
  if (!selectedVoice) {
    onStateChange?.(false);
    return {
      ok: false,
      reason: 'no-ukrainian-voice',
      message: NO_UKRAINIAN_VOICE_MESSAGE,
    };
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utter = new SpeechSynthesisUtterance(clean);
    utter.voice = selectedVoice;
    utter.lang = 'uk-UA';
    utter.rate = 0.95;
    utter.pitch = 1.0;

    activeText = clean;
    activeCallback = onStateChange || null;

    utter.onend = () => {
      if (sessionId !== activeSessionId) return;
      const cb = activeCallback;
      activeCallback = null;
      activeText = null;
      cb?.(false);
    };

    utter.onerror = () => {
      if (sessionId !== activeSessionId) return;
      const cb = activeCallback;
      activeCallback = null;
      activeText = null;
      cb?.(false);
    };

    onStateChange?.(true);
    synth.speak(utter);

    return { ok: true, voiceName: selectedVoice.name };
  } catch {
    if (sessionId === activeSessionId) {
      activeCallback = null;
      activeText = null;
    }
    onStateChange?.(false);
    return { ok: false, reason: 'error' };
  }
}

/**
 * Перемикає озвучування: якщо саме цей текст уже читається — зупиняє його, інакше починає нове читання.
 */
export async function toggleUkrainianSpeech(
  rawText: string,
  onStateChange?: StateCallback
): Promise<SpeechResult> {
  const clean = cleanTextForSpeech(rawText);
  if (!clean) return { ok: false, reason: 'empty' };

  try {
    if (
      isSpeechSupported() &&
      activeText === clean &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending)
    ) {
      stopUkrainianSpeech();
      onStateChange?.(false);
      return { ok: true, reason: 'stopped' };
    }
  } catch {
    // Продовжуємо безпечний запуск
  }

  return speakUkrainian(rawText, onStateChange);
}
