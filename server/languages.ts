export interface LanguageSpec {
  code: string;
  label: string;
  nativeLabel: string;
  speechLang: string;
  instruction: string;
}

export const RESPONSE_LANGUAGES: LanguageSpec[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    speechLang: 'en-IN',
    instruction: '',
  },
  {
    code: 'hinglish',
    label: 'Hinglish',
    nativeLabel: 'Hinglish (Hindi + English)',
    speechLang: 'en-IN',
    instruction:
      'Respond in natural, friendly, clear Hinglish — everyday conversational Hindi written strictly in the Roman (English) alphabet mixed naturally with common English terms (for example: "Iska matlab simple hai—jab aap file upload karte ho, toh system usko page by page read karta hai."). Keep code snippets, formulas, and key technical terms accurate and easy to read. Do NOT use Devanagari script for Hinglish.',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी (Hindi)',
    speechLang: 'hi-IN',
    instruction:
      'Respond completely in clear, natural, everyday Hindi written in Devanagari script. Keep programming code, URLs, and standard technical acronyms (like PDF, HTTP, SQL) in English where natural so the explanation stays easy to study and copy.',
  },
  {
    code: 'mr',
    label: 'Marathi',
    nativeLabel: 'मराठी (Marathi)',
    speechLang: 'mr-IN',
    instruction:
      'Respond completely in clear, natural, respectful Marathi written in Devanagari script. Keep programming code, URLs, and standard technical acronyms (like PDF, HTTP, SQL) in English where natural so the explanation stays easy for students and professionals to read.',
  },
  {
    code: 'bn',
    label: 'Bengali',
    nativeLabel: 'বাংলা (Bengali)',
    speechLang: 'bn-IN',
    instruction:
      'Respond in clear, natural Bengali script. Keep programming code and standard technical acronyms in English where helpful.',
  },
  {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ் (Tamil)',
    speechLang: 'ta-IN',
    instruction:
      'Respond in clear, natural Tamil script. Keep programming code and standard technical acronyms in English where helpful.',
  },
  {
    code: 'te',
    label: 'Telugu',
    nativeLabel: 'తెలుగు (Telugu)',
    speechLang: 'te-IN',
    instruction:
      'Respond in clear, natural Telugu script. Keep programming code and standard technical acronyms in English where helpful.',
  },
  {
    code: 'gu',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી (Gujarati)',
    speechLang: 'gu-IN',
    instruction:
      'Respond in clear, natural Gujarati script. Keep programming code and standard technical acronyms in English where helpful.',
  },
  {
    code: 'kn',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ (Kannada)',
    speechLang: 'kn-IN',
    instruction:
      'Respond in clear, natural Kannada script. Keep programming code and standard technical acronyms in English where helpful.',
  },
  {
    code: 'ml',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം (Malayalam)',
    speechLang: 'ml-IN',
    instruction:
      'Respond in clear, natural Malayalam script. Keep programming code and standard technical acronyms in English where helpful.',
  },
  {
    code: 'pa',
    label: 'Punjabi',
    nativeLabel: 'ਪੰਜਾਬੀ (Punjabi)',
    speechLang: 'pa-IN',
    instruction:
      'Respond in clear, natural Punjabi (Gurmukhi script). Keep programming code and standard technical acronyms in English where helpful.',
  },
  {
    code: 'es',
    label: 'Spanish',
    nativeLabel: 'Español',
    speechLang: 'es-ES',
    instruction: 'Respond clearly and naturally in Spanish.',
  },
  {
    code: 'fr',
    label: 'French',
    nativeLabel: 'Français',
    speechLang: 'fr-FR',
    instruction: 'Respond clearly and naturally in French.',
  },
  {
    code: 'de',
    label: 'German',
    nativeLabel: 'Deutsch',
    speechLang: 'de-DE',
    instruction: 'Respond clearly and naturally in German.',
  },
  {
    code: 'ja',
    label: 'Japanese',
    nativeLabel: '日本語',
    speechLang: 'ja-JP',
    instruction: 'Respond clearly and naturally in Japanese.',
  },
  {
    code: 'ar',
    label: 'Arabic',
    nativeLabel: 'العربية',
    speechLang: 'ar-SA',
    instruction: 'Respond clearly and naturally in Modern Standard Arabic.',
  },
  {
    code: 'pt',
    label: 'Portuguese',
    nativeLabel: 'Português',
    speechLang: 'pt-BR',
    instruction: 'Respond clearly and naturally in Portuguese.',
  },
];

const LANGUAGE_MAP = new Map<string, LanguageSpec>(
  RESPONSE_LANGUAGES.map((l) => [l.code, l]),
);

export function getLanguageInstruction(code?: string | null): string {
  const normalized = (code ?? 'en').trim().toLowerCase();
  const spec = LANGUAGE_MAP.get(normalized);
  if (!spec || !spec.instruction) return '';
  return `\n\nResponse Language Requirement (MANDATORY):\n- ${spec.instruction}`;
}
