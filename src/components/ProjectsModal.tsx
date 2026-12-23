import { useEffect, useState } from 'react';
import { FolderPlus, Trash2, X } from 'lucide-react';
import type { AssistantMode, AssistantModeId, Project } from '../types.ts';

interface ProjectsModalProps {
  open: boolean;
  onClose: () => void;
  projects: Project[];
  modes: AssistantMode[];
  activeProjectId: number | null;
  onSelectProject: (projectId: number | null) => void;
  onCreateProject: (input: { name: string; description: string; mode: AssistantModeId }) => Promise<void>;
  onDeleteProject: (projectId: number) => Promise<void>;
}

export function ProjectsModal({
  open,
  onClose,
  projects,
  modes,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
}: ProjectsModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<AssistantModeId>('project');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await onCreateProject({ name: name.trim(), description: description.trim(), mode });
      setName('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-dialog-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-elevated"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 id="projects-dialog-title" className="text-base font-semibold text-ink">
              Saved Projects
            </h2>
            <p className="mt-0.5 text-xs text-ink-subtle">
              Group coursework, research topics, and work threads together.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 rounded-lg border border-line bg-subtle p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-ink">
              <FolderPlus className="h-4 w-4" />
              <span>Create new project</span>
            </div>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project name (e.g., Operating Systems Capstone)"
              maxLength={80}
              required
              className="w-full min-h-[42px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note or goal (optional)"
              maxLength={400}
              className="w-full min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as AssistantModeId)}
                aria-label="Default assistant mode"
                className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink focus:border-ink focus:outline-none"
              >
                {modes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={submitting || !name.trim()}
                className="min-h-[40px] rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {submitting ? 'Saving…' : 'Save project'}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-xs text-danger">
                {error}
              </p>
            )}
          </form>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-ink-subtle">
              <span>Your projects ({projects.length})</span>
              {activeProjectId !== null && (
                <button
                  type="button"
                  onClick={() => onSelectProject(null)}
                  className="underline hover:text-ink"
                >
                  Show all chats
                </button>
              )}
            </div>

            {projects.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line py-8 text-center text-sm text-ink-subtle">
                No saved projects yet.
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {projects.map((p) => {
                  const isActive = activeProjectId === p.id;
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-3.5 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(isActive ? null : p.id);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-sm font-medium text-ink">
                          {p.name}
                          {isActive ? ' · Active filter' : ''}
                        </div>
                        {p.description && (
                          <div className="mt-0.5 truncate text-xs text-ink-subtle">
                            {p.description}
                          </div>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteProject(p.id)}
                        aria-label={`Delete ${p.name}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
