import { useState } from 'react';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-dialog-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-neutral-200 bg-white"
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <div>
            <h2 id="projects-dialog-title" className="text-base font-semibold text-neutral-900">
              Saved Projects
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Group coursework, research topics, and work threads together.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-900">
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
              className="w-full min-h-[42px] rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note or goal (optional)"
              maxLength={400}
              className="w-full min-h-[40px] rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as AssistantModeId)}
                aria-label="Default assistant mode"
                className="min-h-[40px] rounded-lg border border-neutral-300 bg-white px-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-none"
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
                className="min-h-[40px] rounded-lg bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {submitting ? 'Saving…' : 'Save project'}
              </button>
            </div>
            {error && <p className="text-xs text-neutral-700">{error}</p>}
          </form>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-neutral-500">
              <span>Your projects ({projects.length})</span>
              {activeProjectId !== null && (
                <button
                  type="button"
                  onClick={() => onSelectProject(null)}
                  className="underline hover:text-neutral-900"
                >
                  Show all chats
                </button>
              )}
            </div>

            {projects.length === 0 ? (
              <p className="rounded-lg border border-dashed border-neutral-200 py-8 text-center text-sm text-neutral-500">
                No saved projects yet.
              </p>
            ) : (
              <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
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
                        <div className="truncate text-sm font-medium text-neutral-900">
                          {p.name}
                          {isActive ? ' · Active filter' : ''}
                        </div>
                        {p.description && (
                          <div className="mt-0.5 truncate text-xs text-neutral-500">
                            {p.description}
                          </div>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteProject(p.id)}
                        aria-label={`Delete ${p.name}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 transition-colors"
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
