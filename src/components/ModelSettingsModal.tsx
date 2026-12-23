import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ModelsCatalog, UserPreferences } from '../types.ts';

interface ModelSettingsModalProps {
  open: boolean;
  onClose: () => void;
  catalog: ModelsCatalog | null;
  preferences: UserPreferences;
  onSave: (next: UserPreferences) => Promise<void>;
}

export function ModelSettingsModal({
  open,
  onClose,
  catalog,
  preferences,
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

  if (!open || !catalog) return null;

  const geminiOptions = catalog.providers.gemini.models;
  const groqOptions = catalog.providers.groq.models;
  const orOptions = catalog.providers.openrouter.models;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save model selection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="models-dialog-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-line bg-elevated"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 id="models-dialog-title" className="text-base font-semibold text-ink">
              Models & Answer Manager
            </h2>
            <p className="mt-0.5 text-xs text-ink-subtle">
              Configure the four free-tier models queried for each question.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close model settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-5 p-5">
          {/* Provider Connection Summary */}
          <div className="rounded-lg border border-line bg-subtle p-3.5 text-xs text-ink-muted">
            <div className="font-medium text-ink mb-2">Server provider availability</div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <div>
                Google Gemini ·{' '}
                <span className={catalog.providers.gemini.configured ? 'font-medium text-ink' : 'text-ink-subtle'}>
                  {catalog.providers.gemini.configured ? 'Connected' : 'Not configured'}
                </span>
              </div>
              <div>
                GroqCloud ·{' '}
                <span className={catalog.providers.groq.configured ? 'font-medium text-ink' : 'text-ink-subtle'}>
                  {catalog.providers.groq.configured ? 'Connected' : 'Not configured'}
                </span>
              </div>
              <div>
                OpenRouter Free ·{' '}
                <span className={catalog.providers.openrouter.configured ? 'font-medium text-ink' : 'text-ink-subtle'}>
                  {catalog.providers.openrouter.configured ? 'Connected' : 'Not configured'}
                </span>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] text-ink-subtle">
              API keys are stored securely in server environment variables only. Paid models are blocked automatically.
            </p>
          </div>

          <div className="space-y-4">
            <label className="block">
              <span className="text-xs font-medium text-ink">
                Slot 1 · Google Gemini
              </span>
              <select
                value={draft.geminiModel ?? catalog.providers.gemini.defaultModel}
                onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                className="mt-1.5 w-full min-h-[42px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                {geminiOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink">
                Slot 2 · GroqCloud
              </span>
              {groqOptions.length > 0 ? (
                <select
                  value={draft.groqModel ?? catalog.providers.groq.defaultModel}
                  onChange={(e) => setDraft({ ...draft, groqModel: e.target.value })}
                  className="mt-1.5 w-full min-h-[42px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  {groqOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={draft.groqModel ?? ''}
                  onChange={(e) => setDraft({ ...draft, groqModel: e.target.value || null })}
                  placeholder="Auto-selected once GROQ_API_KEY is added"
                  className="mt-1.5 w-full min-h-[42px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              )}
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink">
                Slot 3 · OpenRouter Free Model A
              </span>
              <select
                value={draft.openrouterModelA ?? catalog.providers.openrouter.defaultModelA}
                onChange={(e) => setDraft({ ...draft, openrouterModelA: e.target.value })}
                className="mt-1.5 w-full min-h-[42px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                {orOptions.length === 0 && (
                  <option value="">Auto-select available free model</option>
                )}
                {orOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink">
                Slot 4 · OpenRouter Free Model B
              </span>
              <select
                value={draft.openrouterModelB ?? catalog.providers.openrouter.defaultModelB}
                onChange={(e) => setDraft({ ...draft, openrouterModelB: e.target.value })}
                className="mt-1.5 w-full min-h-[42px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                {orOptions.length === 0 && (
                  <option value="">Auto-select second free model</option>
                )}
                {orOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              {(draft.openrouterModelA ?? catalog.providers.openrouter.defaultModelA) &&
                (draft.openrouterModelA ?? catalog.providers.openrouter.defaultModelA) ===
                  (draft.openrouterModelB ?? catalog.providers.openrouter.defaultModelB) && (
                  <p className="mt-1.5 text-[11px] text-ink-muted">
                    Choose two different free models for better cross-model comparison. If left identical, the server automatically swaps Slot 4 to another free model.
                  </p>
                )}
            </label>

            <div>
              <span className="block text-xs font-medium text-ink">
                Final Answer Manager
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-subtle p-1">
                {(['auto', 'gemini', 'groq'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setDraft({ ...draft, managerPreference: opt })}
                    className={`min-h-[38px] rounded-md text-xs font-medium capitalize transition-colors ${
                      draft.managerPreference === opt
                        ? 'bg-elevated text-ink border border-line'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {opt === 'auto' ? 'Auto' : opt === 'gemini' ? 'Gemini' : 'Groq'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-line-strong bg-subtle px-3 py-2 text-xs text-ink">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-4 text-sm font-medium text-ink hover:bg-hover transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
