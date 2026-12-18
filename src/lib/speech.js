// UDL-озвучка тексту українською через Web Speech API (усі виклики в try/catch)

let activeText = null;

export function stopSpeaking() {
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ігноруємо помилки браузера
  }
  activeText = null;
}

export function toggleSpeak(text, onStateChange) {
  const clean = String(text || '').trim();
  if (!clean) return;
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const synth = window.speechSynthesis;
    if (synth.speaking && activeText === clean) {
      synth.cancel();
      activeText = null;
      onStateChange?.(false);
      return;
    }
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'uk-UA';
    utter.rate = 0.96;
    activeText = clean;
    utter.onend = () => {
      if (activeText === clean) activeText = null;
      onStateChange?.(false);
    };
    utter.onerror = () => {
      if (activeText === clean) activeText = null;
      onStateChange?.(false);
    };
    onStateChange?.(true);
    synth.speak(utter);
  } catch {
    activeText = null;
    onStateChange?.(false);
  }
}
