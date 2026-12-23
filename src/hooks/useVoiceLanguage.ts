import { useCallback, useEffect, useState } from 'react';

export interface VoiceLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  speechLang: string;
}

export const VOICE_LANGUAGES: VoiceLanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', speechLang: 'en-IN' },
  { code: 'hinglish', label: 'Hinglish', nativeLabel: 'Hinglish (Roman)', speechLang: 'en-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी · Hindi', speechLang: 'hi-IN' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी · Marathi', speechLang: 'mr-IN' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা · Bengali', speechLang: 'bn-IN' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ் · Tamil', speechLang: 'ta-IN' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు · Telugu', speechLang: 'te-IN' },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી · Gujarati', speechLang: 'gu-IN' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ · Kannada', speechLang: 'kn-IN' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം · Malayalam', speechLang: 'ml-IN' },
  { code: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ · Punjabi', speechLang: 'pa-IN' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', speechLang: 'es-ES' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', speechLang: 'fr-FR' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', speechLang: 'de-DE' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語', speechLang: 'ja-JP' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', speechLang: 'ar-SA' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', speechLang: 'pt-BR' },
];

const LANG_STORAGE_KEY = 'nexora_voice_language';
const AUTO_SPEAK_KEY = 'nexora_auto_speak';

function cleanForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_`>~|]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function pickVoiceForLang(
  voices: SpeechSynthesisVoice[],
  targetBcp47: string,
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const targetLower = targetBcp47.toLowerCase();
  const prefix = targetLower.split('-')[0]!;

  // 1. Exact locale match (e.g., hi-IN, mr-IN)
  const exact = voices.find((v) => v.lang.toLowerCase() === targetLower);
  if (exact) return exact;

  // 2. Language prefix match (e.g., mr, hi, en)
  const byPrefix = voices.find((v) =>
    v.lang.toLowerCase().startsWith(`${prefix}-`) || v.lang.toLowerCase() === prefix,
  );
  if (byPrefix) return byPrefix;

  return null;
}

export function useVoiceLanguage() {
  const [language, setLanguageState] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved && VOICE_LANGUAGES.some((l) => l.code === saved)) return saved;
    } catch {
      // Storage unavailable
    }
    return 'en';
  });

  const [autoSpeak, setAutoSpeakState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(AUTO_SPEAK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [lastSpokenId, setLastSpokenId] = useState<string | null>(null);

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!speechSupported) return;
    const loadVoices = () => {
      try {
        setVoices(window.speechSynthesis.getVoices());
      } catch {
        // Ignore browser voice errors
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
    };
  }, [speechSupported]);

  const setLanguage = useCallback((next: string) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage failure
    }
  }, []);

  const setAutoSpeak = useCallback((next: boolean) => {
    setAutoSpeakState(next);
    try {
      window.localStorage.setItem(AUTO_SPEAK_KEY, String(next));
    } catch {
      // Ignore storage failure
    }
  }, []);

  const currentLanguage =
    VOICE_LANGUAGES.find((l) => l.code === language) ?? VOICE_LANGUAGES[0]!;

  const stopSpeech = useCallback(() => {
    if (!speechSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
    setSpeakingId(null);
  }, [speechSupported]);

  const speakText = useCallback(
    (id: string, text: string, langOverride?: string) => {
      if (!speechSupported) return;
      const spec =
        VOICE_LANGUAGES.find((l) => l.code === (langOverride ?? language)) ??
        VOICE_LANGUAGES[0]!;
      const cleaned = cleanForSpeech(text);
      if (!cleaned) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.lang = spec.speechLang;
        utterance.rate = spec.code === 'en' || spec.code === 'hinglish' ? 1 : 0.96;
        const matchedVoice = pickVoiceForLang(voices, spec.speechLang);
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }
        utterance.onend = () => {
          setSpeakingId((curr) => (curr === id ? null : curr));
        };
        utterance.onerror = () => {
          setSpeakingId((curr) => (curr === id ? null : curr));
        };
        setSpeakingId(id);
        setLastSpokenId(id);
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeakingId(null);
      }
    },
    [speechSupported, language, voices],
  );

  const hasDeviceVoice = useCallback(
    (langCode: string): boolean => {
      if (!speechSupported) return false;
      const spec = VOICE_LANGUAGES.find((l) => l.code === langCode);
      if (!spec) return false;
      if (voices.length === 0) return true; // Voices still loading
      return Boolean(pickVoiceForLang(voices, spec.speechLang));
    },
    [speechSupported, voices],
  );

  return {
    language,
    setLanguage,
    currentLanguage,
    languages: VOICE_LANGUAGES,
    autoSpeak,
    setAutoSpeak,
    speechSupported,
    speakingId,
    lastSpokenId,
    speakText,
    stopSpeech,
    hasDeviceVoice,
  };
}
