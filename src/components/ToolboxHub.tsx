import { useMemo, useState } from 'react';
import {
  AlignLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Calculator,
  Code2,
  Compass,
  FileText,
  HelpCircle,
  Languages,
  ListChecks,
  Mail,
  NotebookPen,
  Search,
  SpellCheck,
  X,
} from 'lucide-react';
import type { ToolDefinition, ToolId } from '../types.ts';

type ToolboxCategory =
  | 'All'
  | 'Study & Learning'
  | 'Research & Discovery'
  | 'Documents & Writing'
  | 'Coding & Development'
  | 'Career & Productivity';

interface ToolboxItem {
  id: string;
  name: string;
  description: string;
  category: Exclude<ToolboxCategory, 'All'>;
  icon: typeof FileText;
  action: () => void;
  note?: string;
}

interface ToolboxHubProps {
  tools: ToolDefinition[];
  onOpenTool: (toolId: ToolId) => void;
  onOpenView: (view: 'study' | 'docs' | 'code' | 'career' | 'planner' | 'utilities') => void;
  onStartResearchChat: () => void;
}

const TOOL_ICON_MAP: Record<ToolId, typeof FileText> = {
  summarizer: FileText,
  grammar: SpellCheck,
  email: Mail,
  translator: Languages,
  simplifier: AlignLeft,
  notes: NotebookPen,
  quiz: HelpCircle,
  resume: Briefcase,
};

const TOOL_CATEGORY_MAP: Record<ToolId, Exclude<ToolboxCategory, 'All'>> = {
  quiz: 'Study & Learning',
  notes: 'Study & Learning',
  simplifier: 'Study & Learning',
  summarizer: 'Documents & Writing',
  grammar: 'Documents & Writing',
  translator: 'Documents & Writing',
  email: 'Documents & Writing',
  resume: 'Career & Productivity',
};

const CATEGORIES: ToolboxCategory[] = [
  'All',
  'Study & Learning',
  'Research & Discovery',
  'Documents & Writing',
  'Coding & Development',
  'Career & Productivity',
];

export function ToolboxHub({
  tools,
  onOpenTool,
  onOpenView,
  onStartResearchChat,
}: ToolboxHubProps) {
  const [category, setCategory] = useState<ToolboxCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const allItems = useMemo<ToolboxItem[]>(() => {
    const coreItems: ToolboxItem[] = [
      {
        id: 'study-mode',
        name: 'Study Companion',
        description: 'Explanations, mark-scheme answers, MCQs, flashcards, and revision plans.',
        category: 'Study & Learning',
        icon: BookOpen,
        action: () => onOpenView('study'),
      },
      {
        id: 'research-assistant',
        name: 'Research Assistant',
        description: 'Structured synthesis, comparison tables, and linked URL reading.',
        category: 'Research & Discovery',
        icon: Compass,
        note: 'Uses model knowledge unless you paste a webpage link.',
        action: onStartResearchChat,
      },
      {
        id: 'doc-lab',
        name: 'PDF & Document Lab',
        description: 'Upload PDFs or DOCX files to ask questions, summarize, and extract key points.',
        category: 'Documents & Writing',
        icon: FileText,
        action: () => onOpenView('docs'),
      },
      {
        id: 'code-lab',
        name: 'Code Lab',
        description: 'Generate, explain line-by-line, debug, and prepare viva questions in 7 languages.',
        category: 'Coding & Development',
        icon: Code2,
        action: () => onOpenView('code'),
      },
      {
        id: 'career-prep',
        name: 'Career Prep',
        description: 'Resume matcher, cover letters, interview questions, and mock interview practice.',
        category: 'Career & Productivity',
        icon: Briefcase,
        action: () => onOpenView('career'),
      },
      {
        id: 'planner',
        name: 'Planner & Notes',
        description: 'Offline to-do list, daily planner, notes, study timetable, Pomodoro, and reminders.',
        category: 'Career & Productivity',
        icon: ListChecks,
        note: 'Runs locally in your browser',
        action: () => onOpenView('planner'),
      },
      {
        id: 'utilities',
        name: 'Everyday Utilities',
        description: 'Scientific calculator, converters, JSON formatter, QR codes, and image tools.',
        category: 'Career & Productivity',
        icon: Calculator,
        note: 'Runs locally in your browser',
        action: () => onOpenView('utilities'),
      },
    ];

    const dynamicToolItems: ToolboxItem[] = tools.map((tool) => ({
      id: `tool-${tool.id}`,
      name: tool.name,
      description: tool.shortDesc,
      category: TOOL_CATEGORY_MAP[tool.id],
      icon: TOOL_ICON_MAP[tool.id] ?? FileText,
      action: () => onOpenTool(tool.id),
    }));

    return [...coreItems, ...dynamicToolItems];
  }, [tools, onOpenTool, onOpenView, onStartResearchChat]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleItems = useMemo(() => {
    return allItems.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!normalizedQuery) return true;
      return (
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.description.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [allItems, category, normalizedQuery]);

  const groupedSections = useMemo(() => {
    const order: Array<Exclude<ToolboxCategory, 'All'>> = [
      'Study & Learning',
      'Research & Discovery',
      'Documents & Writing',
      'Coding & Development',
      'Career & Productivity',
    ];
    return order
      .map((cat) => ({
        category: cat,
        items: visibleItems.filter((i) => i.category === cat),
      }))
      .filter((s) => s.items.length > 0);
  }, [visibleItems]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 space-y-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Toolbox
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Every working study, document, coding, career, and everyday tool organized in one place.
          </p>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Toolbox categories"
            className="flex items-center gap-1 overflow-x-auto rounded-xl border border-line bg-subtle p-1"
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              const shortLabel =
                cat === 'All'
                  ? 'All'
                  : cat === 'Study & Learning'
                    ? 'Study'
                    : cat === 'Research & Discovery'
                      ? 'Research'
                      : cat === 'Documents & Writing'
                        ? 'Docs & Writing'
                        : cat === 'Coding & Development'
                          ? 'Coding'
                          : 'Career & Tools';
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`min-h-[34px] shrink-0 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-elevated text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tools…"
              aria-label="Search toolbox"
              className="w-full min-h-[40px] rounded-xl border border-line bg-elevated pl-9 pr-9 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {groupedSections.length === 0 ? (
        <div className="rounded-2xl border border-line bg-elevated px-6 py-12 text-center">
          <p className="text-sm font-medium text-ink">No tools match your search.</p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              setSearchQuery('');
            }}
            className="mt-4 min-h-[38px] rounded-lg border border-line-strong bg-canvas px-4 text-xs font-medium text-ink hover:bg-hover"
          >
            Show all tools
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedSections.map((section) => (
            <section key={section.category} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-line pb-2">
                <h2 className="text-sm font-semibold text-ink">{section.category}</h2>
                <span className="text-xs text-ink-subtle tabular-nums">
                  {section.items.length} {section.items.length === 1 ? 'tool' : 'tools'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.action}
                      className="group flex flex-col justify-between rounded-2xl border border-line bg-elevated p-4 text-left hover:border-line-strong transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                            <Icon className="h-4 w-4" />
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
                        </div>
                        <h3 className="mt-3 text-sm font-semibold text-ink">{item.name}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                          {item.description}
                        </p>
                      </div>
                      {item.note && (
                        <p className="mt-3 text-[11px] text-ink-subtle">{item.note}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
