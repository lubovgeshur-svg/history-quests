// Сумісна обгортка — усі виклики проходять через суворий український TTS-модуль
export {
  stopUkrainianSpeech as stopSpeaking,
  toggleUkrainianSpeech as toggleSpeak,
  speakUkrainian,
  cleanTextForSpeech,
  pickBestUkrainianVoice,
  NO_UKRAINIAN_VOICE_MESSAGE,
} from '../utils/ukrainianTTS';
