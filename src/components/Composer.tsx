import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  FileText,
  Globe,
  Mic,
  MicOff,
  Paperclip,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AssistantModeId, PendingAttachment, ResponseMode } from '../types.ts';
import type { VoiceLanguageOption } from '../hooks/useVoiceLanguage.ts';

interface ComposerProps {
  placeholder: string;
  mode: AssistantModeId;
  responseMode: ResponseMode;
  onChangeResponseMode: (next: ResponseMode) => void;
  disabled: boolean;
  loading: boolean;
  onSend: (prompt: string, attachment: PendingAttachment | null) => Promise<boolean | void>;
  onStop?: () => void;
  quotaNote?: string | null;
  prefillRequest?: { text: string; seq: number } | null;
  language: string;
  languages: VoiceLanguageOption[];
  speechLang: string;
  onChangeLanguage: (code: string) => void;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  speechSupported: boolean;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ACCEPTED_EXT = '.pdf,.docx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp';
const MAX_BYTES = 8 * 1024 * 1024;
const DRAFT_STORAGE_KEY = 'nexora_chat_draft_v1';

function readDraft(): string {
  try {
    return window.localStorage.getItem(DRAFT_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeDraft(value: string) {
  try {
    if (value) {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, value);
    } else {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function Composer({
  placeholder,
  responseMode,
  onChangeResponseMode,
  disabled,
  loading,
  onSend,
  onStop,
  quotaNote,
  prefillRequest,
  language,
  languages,
  speechLang,
  onChangeLanguage,
  autoSpeak,
  onToggleAutoSpeak,
  speechSupported,
}: ComposerProps) {
  const [prompt, setPrompt] = useState<string>(() => readDraft());
  const [interimText, setInterimText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [recognitionSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const optionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    writeDraft(prompt);
  }, [prompt]);

  useEffect(() => {
    if (!prefillRequest) return;
    setPrompt(prefillRequest.text);
    const el = textareaRef.current;
    if (el) {
      el.focus();
      const len = prefillRequest.text.length;
      el.setSelectionRange(len, len);
    }
  }, [prefillRequest]);

  useEffect(() => {
    if (!optionsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (optionsRef.current && !optionsRef.current.contains(e.target as Node)) {
        setOptionsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOptionsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [optionsOpen]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const stopVoiceInput = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    setListening(false);
    setInterimText('');
  };

  const toggleVoiceInput = () => {
    if (listening) {
      stopVoiceInput();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError('Speech-to-text is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    setVoiceError(null);
    setInterimText('');

    try {
      const recognition = new Ctor();
      recognition.lang = speechLang || 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const transcript = res?.[0]?.transcript ?? '';
          if (!transcript) continue;
          if (res.isFinal) finalChunk += transcript;
          else interimChunk += transcript;
        }
        if (finalChunk.trim()) {
          setPrompt((prev) =>
            prev.trim() ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim(),
          );
          setInterimText('');
          textareaRef.current?.focus();
        } else {
          setInterimText(interimChunk.trim());
        }
      };

      recognition.onerror = (event) => {
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          setVoiceError('Microphone access was blocked. Allow microphone permission in your browser settings.');
        } else if (event?.error === 'no-speech') {
          setVoiceError('No speech detected. Tap the mic and try again.');
        } else if (event?.error && event.error !== 'aborted') {
          setVoiceError('Could not transcribe audio in the selected language.');
        }
        setListening(false);
        setInterimText('');
      };

      recognition.onend = () => {
        setListening(false);
        setInterimText('');
      };

      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setVoiceError('Unable to start microphone right now.');
      setListening(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileError(null);
    if (file.size > MAX_BYTES) {
      setFileError('File exceeds the 8 MB limit. Please upload a smaller document or image.');
      return;
    }

    const lowerName = file.name.toLowerCase();
    const mimeType =
      file.type ||
      (lowerName.endsWith('.md')
        ? 'text/markdown'
        : lowerName.endsWith('.txt')
          ? 'text/plain'
          : lowerName.endsWith('.csv')
            ? 'text/csv'
            : lowerName.endsWith('.json')
              ? 'application/json'
              : lowerName.endsWith('.pdf')
                ? 'application/pdf'
                : lowerName.endsWith('.docx')
                  ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                  : '');

    if (!mimeType) {
      setFileError(
        'Unsupported file format. Please upload PDF, DOCX, TXT, MD, CSV, JSON, PNG, JPG, or WEBP.',
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (!base64) {
        setFileError('Could not read the selected file.');
        return;
      }
      setAttachment({
        name: file.name,
        mimeType,
        base64,
        size: file.size,
      });
    };
    reader.onerror = () => {
      setFileError('Could not read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || disabled || loading) return;
    if (listening) stopVoiceInput();
    const nextAttachment = attachment;
    setPrompt('');
    setAttachment(null);
    setFileError(null);
    setVoiceError(null);
    writeDraft('');
    const ok = await onSend(trimmed, nextAttachment);
    if (ok === false) {
      setPrompt((curr) => (curr ? curr : trimmed));
      if (nextAttachment) {
        setAttachment((curr) => curr ?? nextAttachment);
      }
      writeDraft(trimmed);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const activeLang = languages.find((l) => l.code === language);
  const activeLangLabel = activeLang?.label ?? 'English';
  const isDefaultLang = language === 'en';

  return (
    <div className="shrink-0 bg-canvas px-3 pt-2 pb-2 md:pb-safe sm:px-6">
      <div className="mx-auto max-w-3xl">
        {(fileError || voiceError) && (
          <p role="alert" className="mb-2 px-2 text-xs text-danger">
            {fileError || voiceError}
          </p>
        )}

        {listening && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-line bg-elevated px-3.5 py-2 text-xs text-ink nexora-enter">
            <span className="truncate">
              <span className="font-medium">Listening ({activeLangLabel})…</span>{' '}
              <span className="text-ink-muted">{interimText || 'Speak now'}</span>
            </span>
            <button
              type="button"
              onClick={stopVoiceInput}
              className="shrink-0 font-medium text-ink underline underline-offset-2 whitespace-nowrap"
            >
              Stop
            </button>
          </div>
        )}

        <div className="rounded-[22px] border border-line bg-elevated transition-colors duration-150 focus-within:border-line-strong">
          {attachment && (
            <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2 text-ink">
                <FileText className="h-4 w-4 shrink-0 text-ink-subtle" />
                <span className="truncate font-medium">{attachment.name}</span>
                <span className="shrink-0 text-ink-subtle tabular-nums">
                  {formatBytes(attachment.size)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                aria-label="Remove attachment"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="px-4 pt-3 pb-1.5">
            <textarea
              ref={textareaRef}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                listening
                  ? `Listening in ${activeLangLabel}…`
                  : language === 'hinglish'
                    ? 'Hinglish mein apna sawal poochho…'
                    : language === 'hi'
                      ? 'अपना प्रश्न लिखें या बोलें…'
                      : language === 'mr'
                        ? 'तुमचा प्रश्न लिहा किंवा बोला…'
                        : placeholder
              }
              rows={1}
              disabled={disabled || loading}
              aria-label="Message input"
              className="max-h-40 min-h-[28px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-ink placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none disabled:opacity-50"
              style={{ fieldSizing: 'content' } as React.CSSProperties}
            />
          </div>

          <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_EXT}
                onChange={handleFileChange}
                className="hidden"
                aria-label="Attach PDF, DOCX, document, or image"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled || loading}
                aria-label="Attach file"
                title="Attach file"
                className="flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-hover hover:text-ink disabled:opacity-40 transition-colors"
              >
                <Paperclip className="h-[18px] w-[18px]" />
              </button>

              {recognitionSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  disabled={disabled || loading}
                  aria-label={listening ? 'Stop voice input' : `Speak in ${activeLangLabel}`}
                  title={listening ? 'Stop listening' : `Voice input (${activeLangLabel})`}
                  className={`flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                    listening
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-muted hover:bg-hover hover:text-ink disabled:opacity-40'
                  }`}
                >
                  {listening ? (
                    <MicOff className="h-[18px] w-[18px]" />
                  ) : (
                    <Mic className="h-[18px] w-[18px]" />
                  )}
                </button>
              )}

              {/* Compact NEXORA Auto response-mode selector */}
              <div
                role="group"
                aria-label="Response depth"
                className="ml-0.5 inline-flex items-center rounded-lg border border-line bg-subtle p-0.5"
              >
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'quick', label: 'Quick' },
                    { id: 'detailed', label: 'Detailed' },
                  ] as const
                ).map((opt) => {
                  const active = responseMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeResponseMode(opt.id)}
                      aria-pressed={active}
                      className={`min-h-[30px] rounded-md px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-elevated text-accent shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Overflow menu for less-frequent options (Language & Auto-read) */}
              <div className="relative" ref={optionsRef}>
                <button
                  type="button"
                  onClick={() => setOptionsOpen((v) => !v)}
                  aria-expanded={optionsOpen}
                  aria-label="Chat options"
                  title="Language and voice options"
                  className={`flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    optionsOpen || !isDefaultLang || autoSpeak
                      ? 'bg-subtle text-ink'
                      : 'text-ink-muted hover:bg-hover hover:text-ink'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">
                    {!isDefaultLang ? activeLang?.nativeLabel : autoSpeak ? 'Auto-read' : 'Options'}
                  </span>
                </button>

                {optionsOpen && (
                  <div
                    role="menu"
                    className="nexora-enter absolute bottom-full left-0 z-30 mb-2 w-60 rounded-2xl border border-line bg-elevated p-3 space-y-3"
                  >
                    <label className="block space-y-1.5">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                        <Globe className="h-3.5 w-3.5" />
                        <span>Response language</span>
                      </span>
                      <select
                        value={language}
                        onChange={(e) => onChangeLanguage(e.target.value)}
                        aria-label="Response and voice language"
                        className="min-h-[38px] w-full rounded-lg border border-line bg-canvas px-2.5 text-xs font-medium text-ink focus:border-line-strong focus:outline-none"
                      >
                        {languages.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.nativeLabel}
                          </option>
                        ))}
                      </select>
                    </label>

                    {speechSupported && (
                      <button
                        type="button"
                        onClick={onToggleAutoSpeak}
                        aria-pressed={autoSpeak}
                        className="flex min-h-[38px] w-full items-center justify-between rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink hover:bg-hover transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          {autoSpeak ? (
                            <Volume2 className="h-3.5 w-3.5" />
                          ) : (
                            <VolumeX className="h-3.5 w-3.5 text-ink-subtle" />
                          )}
                          <span>Read replies aloud</span>
                        </span>
                        <span className="text-[11px] text-ink-subtle">
                          {autoSpeak ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    <p className="border-t border-line pt-2 text-[11px] leading-relaxed text-ink-subtle">
                      Attachments: PDF, DOCX, TXT, MD, CSV, JSON, PNG, JPG, WEBP · max 8 MB.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {loading && onStop ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating"
                title="Stop generating"
                className="flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink hover:bg-accent-hover transition-transform active:scale-95"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={!prompt.trim() || disabled || loading}
                aria-label="Send message"
                className="flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink hover:bg-accent-hover disabled:bg-subtle disabled:text-ink-subtle transition-all duration-150 active:scale-95"
              >
                <ArrowUp className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-2 flex items-center justify-center px-2 text-[11px] text-ink-subtle">
          <span className="truncate tabular-nums">
            {quotaNote ? quotaNote : 'NEXORA AI can make mistakes. Verify important facts.'}
          </span>
        </div>
      </div>
    </div>
  );
}
