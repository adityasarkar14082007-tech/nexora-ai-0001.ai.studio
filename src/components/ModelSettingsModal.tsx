import { useEffect, useState } from 'react';
import { Check, Volume2, X } from 'lucide-react';
import type { ModelsCatalog, ThemeId, UserPreferences } from '../types.ts';
import type { ThemePreset } from '../hooks/useTheme.ts';
import type { VoiceLanguageOption } from '../hooks/useVoiceLanguage.ts';
import { BrandMark } from './BrandMark.tsx';

interface ModelSettingsModalProps {
  open: boolean;
  onClose: () => void;
  catalog: ModelsCatalog | null;
  preferences: UserPreferences;
  theme: ThemeId;
  themePresets: ThemePreset[];
  onSelectTheme: (theme: ThemeId) => void;
  language?: string;
  languages?: VoiceLanguageOption[];
  onSelectLanguage?: (code: string) => void;
  autoSpeak?: boolean;
  onToggleAutoSpeak?: () => void;
  speechSupported?: boolean;
  onSave: (next: UserPreferences) => Promise<void>;
}

export function ModelSettingsModal({
  open,
  onClose,
  catalog,
  preferences,
  theme,
  themePresets,
  onSelectTheme,
  language,
  languages,
  onSelectLanguage,
  autoSpeak = false,
  onToggleAutoSpeak,
  speechSupported = false,
  onSave,
}: ModelSettingsModalProps) {
  const [draft, setDraft] = useState<UserPreferences>(preferences);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(preferences);
      setError(null);
    }
  }, [open, preferences]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !catalog) return null;

  const selectedModel = draft.geminiModel ?? catalog.gemini.defaultModel ?? 'auto';
  const geminiOptions = catalog.gemini.models;
  const paidInfo = catalog.gemini.paidTierInfo ?? [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({ geminiModel: selectedModel });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nexora-settings-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-elevated"
      >
        <div className="flex items-start justify-between border-b border-line px-5 py-4">
          <div>
            <h2
              id="nexora-settings-title"
              className="text-base font-semibold tracking-tight text-ink"
            >
              Settings
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Customize appearance, chat defaults, and model preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-subtle hover:bg-hover hover:text-ink transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-6 p-5">
          {/* 1. Appearance */}
          <section className="space-y-2.5">
            <div>
              <h3 className="text-sm font-medium text-ink">Appearance</h3>
              <p className="text-xs text-ink-subtle">
                Choose a light, dark, or system-matched workspace theme.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {themePresets.map((preset) => {
                const active = theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectTheme(preset.id)}
                    aria-pressed={active}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs transition-colors ${
                      active
                        ? 'border-ink bg-subtle font-medium text-ink'
                        : 'border-line bg-canvas text-ink-muted hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border"
                      style={{
                        backgroundColor: preset.swatch,
                        borderColor: preset.borderSwatch,
                      }}
                    />
                    <span className="leading-none">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Chat preferences */}
          {(onSelectLanguage || (speechSupported && onToggleAutoSpeak)) && (
            <section className="space-y-3 border-t border-line pt-5">
              <div>
                <h3 className="text-sm font-medium text-ink">Chat preferences</h3>
                <p className="text-xs text-ink-subtle">
                  Language and voice playback apply immediately.
                </p>
              </div>

              {onSelectLanguage && languages && languages.length > 0 && (
                <label className="flex items-center justify-between gap-4 rounded-xl border border-line bg-canvas px-3.5 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink">Response language</div>
                    <div className="text-xs text-ink-subtle">
                      Default language for replies and voice input.
                    </div>
                  </div>
                  <select
                    value={language ?? 'en-IN'}
                    onChange={(e) => onSelectLanguage(e.target.value)}
                    aria-label="Response language"
                    className="min-h-[38px] max-w-[160px] rounded-lg border border-line-strong bg-elevated px-2.5 text-xs font-medium text-ink focus:border-ink focus:outline-none"
                  >
                    {languages.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.nativeLabel}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {speechSupported && onToggleAutoSpeak && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSpeak}
                  onClick={onToggleAutoSpeak}
                  className="flex w-full items-center justify-between gap-4 rounded-xl border border-line bg-canvas px-3.5 py-3 text-left hover:border-line-strong transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Volume2 className="h-4 w-4 shrink-0 text-ink-muted" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink">Read replies aloud</div>
                      <div className="text-xs text-ink-subtle">
                        Automatically play new answers using your browser voice.
                      </div>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      autoSpeak ? 'bg-accent' : 'bg-hover border border-line-strong'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                        autoSpeak
                          ? 'translate-x-6 bg-accent-ink'
                          : 'translate-x-1 bg-ink-subtle'
                      }`}
                    />
                  </span>
                </button>
              )}
            </section>
          )}

          {/* 3. Model preferences */}
          <fieldset className="space-y-2.5 border-t border-line pt-5">
            <legend className="text-sm font-medium text-ink">Model preferences</legend>
            <p className="text-xs text-ink-subtle">
              Let NEXORA choose automatically, or pin a specific available model.
            </p>
            <div className="space-y-2 pt-1">
              {geminiOptions.map((option) => {
                const active = selectedModel === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setDraft({ geminiModel: option.id })}
                    aria-pressed={active}
                    className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                      active
                        ? 'border-ink bg-subtle'
                        : 'border-line bg-canvas hover:border-line-strong hover:bg-subtle/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-ink">{option.label}</span>
                        {option.badge && (
                          <span className="text-[11px] font-medium text-ink-subtle">
                            {option.badge}
                          </span>
                        )}
                      </div>
                      {option.description && (
                        <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                          {option.description}
                        </p>
                      )}
                      {option.id !== 'auto' && (
                        <div className="mt-1 font-mono text-[11px] text-ink-subtle">
                          {option.id}
                        </div>
                      )}
                    </div>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        active
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-line-strong bg-transparent'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {paidInfo.length > 0 && (
              <p className="pt-1 text-xs leading-relaxed text-ink-subtle">
                Not available on the free tier and never called automatically:{' '}
                {paidInfo.map((m) => m.label).join(', ')}.
              </p>
            )}
          </fieldset>

          {/* 4. About NEXORA AI */}
          <section className="flex items-start gap-3 border-t border-line pt-5">
            <BrandMark className="mt-0.5 h-7 w-7 shrink-0" />
            <div className="min-w-0 text-xs leading-relaxed text-ink-muted">
              <div className="text-sm font-semibold text-ink">NEXORA AI</div>
              <p className="mt-0.5">
                A calm, all-in-one workspace for chat, study, documents, career prep,
                coding, planning, and everyday tools — designed to stay fast and
                comfortable across desktop and mobile.
              </p>
            </div>
          </section>

          {error && (
            <p className="rounded-xl border border-line-strong bg-subtle px-3 py-2 text-xs text-ink">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-line-strong bg-canvas px-4 text-sm font-medium text-ink hover:bg-hover transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-xl bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
