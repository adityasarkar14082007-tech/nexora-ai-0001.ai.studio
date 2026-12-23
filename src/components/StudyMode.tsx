import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  RotateCcw,
  Shuffle,
  Square,
  Volume2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { MarkdownContent } from './MarkdownContent.tsx';
import {
  downloadMarkdown,
  exportAnswerToDocx,
  exportAnswerToPdf,
} from '../utils/exportDocs.ts';

type StudyTabId =
  | 'easy'
  | 'marks'
  | 'mcqs'
  | 'flashcards'
  | 'unit_notes'
  | 'code_tutor'
  | 'schedule'
  | 'exam';

interface StudyMcqItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface StudyFlashcardItem {
  front: string;
  back: string;
}

interface StudyModeProps {
  responseLanguage?: string;
  onQuotaUpdate?: (note: string) => void;
}

const STUDY_TABS: Array<{ id: StudyTabId; label: string; subtitle: string }> = [
  { id: 'exam', label: 'Exam Mode', subtitle: 'Short, exam-oriented answers built strictly from your own notes.' },
  { id: 'easy', label: 'Easy Explain', subtitle: 'Understand any tough concept in plain everyday language.' },
  { id: 'marks', label: '2 / 5 / 10-Mark', subtitle: 'Generate properly proportioned answers ready for your exam sheet.' },
  { id: 'mcqs', label: 'MCQs', subtitle: 'Interactive multiple-choice practice with instant explanations.' },
  { id: 'flashcards', label: 'Flashcards', subtitle: 'Flip cards for fast recall and self-testing.' },
  { id: 'unit_notes', label: 'Unit Notes', subtitle: 'Structured unit-wise revision sheets ready for your notebook.' },
  { id: 'code_tutor', label: 'Code Tutor', subtitle: 'Beginner-friendly programming explanations and examples.' },
  { id: 'schedule', label: 'Schedule', subtitle: 'Realistic day-by-day revision timetable until your exam.' },
];

export function StudyMode({ responseLanguage, onQuotaUpdate }: StudyModeProps) {
  const [activeTab, setActiveTab] = useState<StudyTabId>('exam');

  // Shared streaming state for text tabs
  const [inputs, setInputs] = useState<Record<string, string>>({
    easyTopic: '',
    easyLevel: 'beginner',
    marksQuestion: '',
    marksValue: '5',
    marksSubject: '',
    unitName: '',
    unitContent: '',
    codeLanguage: 'Python',
    codeContent: '',
    schedSubjects: '',
    schedDays: '7',
    schedHours: '3',
    examNotes: '',
    examFormat: 'crisp_bullets',
  });
  const [outputs, setOutputs] = useState<
    Record<string, { content: string; modelLabel?: string; error?: string }>
  >({});
  const [runningTab, setRunningTab] = useState<StudyTabId | null>(null);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Interactive MCQ state
  const [mcqTopic, setMcqTopic] = useState('');
  const [mcqCount, setMcqCount] = useState<'5' | '10' | '15'>('5');
  const [mcqDiff, setMcqDiff] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [mcqs, setMcqs] = useState<StudyMcqItem[]>([]);
  const [mcqSelections, setMcqSelections] = useState<Record<number, number>>({});
  const [mcqLoading, setMcqLoading] = useState(false);
  const [mcqError, setMcqError] = useState<string | null>(null);

  // Interactive Flashcards state
  const [cardTopic, setCardTopic] = useState('');
  const [cardCount, setCardCount] = useState<'6' | '8' | '12'>('8');
  const [cards, setCards] = useState<StudyFlashcardItem[]>([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [knownSet, setKnownSet] = useState<Set<number>>(new Set());
  const [cardLoading, setCardLoading] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Keyboard navigation for flashcards
  useEffect(() => {
    if (activeTab !== 'flashcards' || cards.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        setFlipped(false);
        setCardIdx((i) => (i + 1) % cards.length);
      } else if (e.key === 'ArrowLeft') {
        setFlipped(false);
        setCardIdx((i) => (i - 1 + cards.length) % cards.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, cards.length]);

  const setField = (key: string, value: string) => {
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const runStreamingStudy = async (
    toolId: 'easy' | 'marks' | 'unit_notes' | 'code_tutor' | 'schedule' | 'exam',
    payloadInputs: Record<string, string>,
    requiredLabel: string,
    requiredValue: string,
  ) => {
    if (!requiredValue.trim()) {
      setOutputs((prev) => ({
        ...prev,
        [toolId]: { content: '', error: `Please enter ${requiredLabel}.` },
      }));
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunningTab(toolId);
    setOutputs((prev) => ({
      ...prev,
      [toolId]: { content: '', modelLabel: 'Choosing best model…' },
    }));
    setCopied(false);

    try {
      const res = await authFetch('/api/study/run', {
        method: 'POST',
        body: JSON.stringify({ toolId, inputs: payloadInputs, responseLanguage }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setOutputs((prev) => ({
          ...prev,
          [toolId]: { content: '', error: err.error || 'Could not generate answer.' },
        }));
        return;
      }

      if (!res.body) return;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      let label = 'Gemini';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          let eventName = 'message';
          let dataRaw = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataRaw) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'route') {
            label = String(payload['label'] ?? 'Gemini');
            setOutputs((prev) => ({ ...prev, [toolId]: { content: text, modelLabel: label } }));
          } else if (eventName === 'delta') {
            const delta = typeof payload['text'] === 'string' ? payload['text'] : '';
            if (delta) {
              text += delta;
              const snap = text;
              setOutputs((prev) => ({ ...prev, [toolId]: { content: snap, modelLabel: label } }));
            }
          } else if (eventName === 'reset') {
            text = '';
            setOutputs((prev) => ({ ...prev, [toolId]: { content: '', modelLabel: label } }));
          } else if (eventName === 'done') {
            const finalContent = typeof payload['content'] === 'string' ? payload['content'] : text;
            const modelLabel = typeof payload['modelLabel'] === 'string' ? payload['modelLabel'] : label;
            const quota = payload['quota'] as { remainingHour: number; limitHour: number } | undefined;
            setOutputs((prev) => ({ ...prev, [toolId]: { content: finalContent, modelLabel } }));
            if (quota && onQuotaUpdate) {
              onQuotaUpdate(`${quota.remainingHour}/${quota.limitHour} hourly requests left`);
            }
          } else if (eventName === 'error') {
            setOutputs((prev) => ({
              ...prev,
              [toolId]: { content: text, error: String(payload['error'] ?? 'Failed to generate.') },
            }));
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setOutputs((prev) => ({
        ...prev,
        [toolId]: { content: '', error: err instanceof Error ? err.message : 'Network error.' },
      }));
    } finally {
      if (abortRef.current === controller) {
        setRunningTab(null);
      }
    }
  };

  const handleGenerateMcqs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcqTopic.trim()) {
      setMcqError('Please enter a topic or paste your notes.');
      return;
    }
    setMcqLoading(true);
    setMcqError(null);
    setMcqs([]);
    setMcqSelections({});
    try {
      const res = await authFetch('/api/study/mcqs', {
        method: 'POST',
        body: JSON.stringify({ topic: mcqTopic.trim(), count: mcqCount, difficulty: mcqDiff }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        questions?: StudyMcqItem[];
        quota?: { remainingHour: number; limitHour: number };
      };
      if (!res.ok) {
        setMcqError(data.error || 'Could not generate MCQs.');
        return;
      }
      setMcqs(data.questions ?? []);
      if (data.quota && onQuotaUpdate) {
        onQuotaUpdate(`${data.quota.remainingHour}/${data.quota.limitHour} hourly requests left`);
      }
    } catch {
      setMcqError('Network error while generating MCQs.');
    } finally {
      setMcqLoading(false);
    }
  };

  const handleGenerateCards = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardTopic.trim()) {
      setCardError('Please enter a topic or paste your notes.');
      return;
    }
    setCardLoading(true);
    setCardError(null);
    setCards([]);
    setCardIdx(0);
    setFlipped(false);
    setKnownSet(new Set());
    try {
      const res = await authFetch('/api/study/flashcards', {
        method: 'POST',
        body: JSON.stringify({ topic: cardTopic.trim(), count: cardCount }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        cards?: StudyFlashcardItem[];
        quota?: { remainingHour: number; limitHour: number };
      };
      if (!res.ok) {
        setCardError(data.error || 'Could not generate flashcards.');
        return;
      }
      setCards(data.cards ?? []);
      if (data.quota && onQuotaUpdate) {
        onQuotaUpdate(`${data.quota.remainingHour}/${data.quota.limitHour} hourly requests left`);
      }
    } catch {
      setCardError('Network error while generating flashcards.');
    } finally {
      setCardLoading(false);
    }
  };

  const handleShuffleCards = () => {
    if (cards.length <= 1) return;
    const copy = [...cards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setCards(copy);
    setCardIdx(0);
    setFlipped(false);
    setKnownSet(new Set());
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeak = (text: string) => {
    if (!speechSupported) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text
        .replace(/```[\s\S]*?```/g, ' Code omitted. ')
        .replace(/[#*_`>~]/g, '');
      const u = new SpeechSynthesisUtterance(plain);
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(u);
    } catch {
      setSpeaking(false);
    }
  };

  const currentTabInfo = STUDY_TABS.find((t) => t.id === activeTab)!;
  const activeOutput = outputs[activeTab];
  const isTabRunning = runningTab === activeTab;

  const renderOutputPanel = (title: string) => (
    <section className="flex min-h-[300px] flex-col rounded-xl border border-line bg-elevated">
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">
          {title}
        </h2>
        {activeOutput?.modelLabel && (
          <span className="truncate text-xs text-ink-subtle">{activeOutput.modelLabel}</span>
        )}
      </div>

      <div className="flex-1 p-5">
        {activeOutput?.error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-line-strong bg-subtle px-3.5 py-2.5 text-xs text-ink"
          >
            {activeOutput.error}
          </div>
        )}

        {activeOutput?.content ? (
          <MarkdownContent content={activeOutput.content} />
        ) : isTabRunning ? (
          <p className="text-sm text-ink-muted">Preparing your study material…</p>
        ) : (
          <p className="text-sm leading-relaxed text-ink-subtle">
            Enter your topic or notes and generate clean, exam-ready material here.
          </p>
        )}
      </div>

      {activeOutput?.content && !isTabRunning && (
        <div className="flex flex-wrap items-center gap-1 border-t border-line px-4 py-2.5">
          <button
            type="button"
            onClick={() => void handleCopy(activeOutput.content)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {speechSupported && (
            <button
              type="button"
              onClick={() => handleSpeak(activeOutput.content)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            >
              {speaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{speaking ? 'Stop' : 'Listen'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadMarkdown(title, activeOutput.content)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Markdown</span>
          </button>
          <button
            type="button"
            onClick={() => void exportAnswerToPdf(title, activeOutput.content)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => void exportAnswerToDocx(title, activeOutput.content)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>DOCX</span>
          </button>
        </div>
      )}
    </section>
  );

  const mcqAnsweredCount = Object.keys(mcqSelections).length;
  const mcqCorrectCount = mcqs.reduce(
    (acc, q, idx) => acc + (mcqSelections[idx] === q.correctIndex ? 1 : 0),
    0,
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6">
      <div className="mb-6 border-b border-line pb-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-subtle">
          Student Study Mode
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {currentTabInfo.label}
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">{currentTabInfo.subtitle}</p>

        {/* Scrollable underline tab bar */}
        <div className="mt-5 flex items-center gap-5 overflow-x-auto pb-0.5">
          {STUDY_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (speechSupported) {
                    window.speechSynthesis.cancel();
                    setSpeaking(false);
                  }
                }}
                className={`border-b-2 pb-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-ink text-ink'
                    : 'border-transparent text-ink-subtle hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* EXAM MODE */}
      {activeTab === 'exam' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamingStudy(
                'exam',
                { notes: inputs.examNotes, format: inputs.examFormat },
                'your study notes',
                inputs.examNotes,
              );
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Paste your class or textbook notes *
              </span>
              <textarea
                value={inputs.examNotes}
                onChange={(e) => setField('examNotes', e.target.value)}
                rows={9}
                placeholder="Paste your chapter notes here. Exam Mode keeps every answer strictly grounded in your material…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Answer style</span>
              <select
                value={inputs.examFormat}
                onChange={(e) => setField('examFormat', e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="crisp_bullets">Rapid-revision recall &amp; short Q&amp;A</option>
                <option value="2_mark">Short 2-mark exam answers</option>
                <option value="5_mark">Structured 5-mark exam answers</option>
              </select>
            </label>

            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Building exam answers…' : 'Generate Exam Answers'}
            </button>
          </form>
          {renderOutputPanel('Exam Mode Sheet')}
        </div>
      )}

      {/* EASY EXPLAIN */}
      {activeTab === 'easy' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamingStudy(
                'easy',
                { topic: inputs.easyTopic, level: inputs.easyLevel },
                'a topic',
                inputs.easyTopic,
              );
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Topic or confusing concept *
              </span>
              <textarea
                value={inputs.easyTopic}
                onChange={(e) => setField('easyTopic', e.target.value)}
                rows={7}
                placeholder="e.g. Recursion, Quantum Entanglement, Supply and Demand, Normalization in DBMS…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Student level</span>
              <select
                value={inputs.easyLevel}
                onChange={(e) => setField('easyLevel', e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="beginner">Complete beginner (ELI5)</option>
                <option value="high school">School student</option>
                <option value="college">College student</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Explaining…' : 'Explain simply'}
            </button>
          </form>
          {renderOutputPanel('Simple Explanation')}
        </div>
      )}

      {/* 2 / 5 / 10 MARK ANSWERS */}
      {activeTab === 'marks' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamingStudy(
                'marks',
                {
                  question: inputs.marksQuestion,
                  marks: inputs.marksValue,
                  subject: inputs.marksSubject,
                },
                'your exam question',
                inputs.marksQuestion,
              );
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Exam question *</span>
              <textarea
                value={inputs.marksQuestion}
                onChange={(e) => setField('marksQuestion', e.target.value)}
                rows={6}
                placeholder="Paste the exact exam question or topic…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Marks weight</span>
                <select
                  value={inputs.marksValue}
                  onChange={(e) => setField('marksValue', e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="2">2 Marks (Short)</option>
                  <option value="5">5 Marks (Medium)</option>
                  <option value="10">10 Marks (Long)</option>
                  <option value="all">All three (2, 5 &amp; 10 Marks)</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Subject (optional)</span>
                <input
                  type="text"
                  value={inputs.marksSubject}
                  onChange={(e) => setField('marksSubject', e.target.value)}
                  placeholder="e.g. Operating Systems"
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Writing answer…' : 'Generate Answer'}
            </button>
          </form>
          {renderOutputPanel(`${inputs.marksValue === 'all' ? '2, 5 & 10' : inputs.marksValue}-Mark Answer`)}
        </div>
      )}

      {/* INTERACTIVE MCQs */}
      {activeTab === 'mcqs' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleGenerateMcqs(e)}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Topic or pasted notes *
              </span>
              <textarea
                value={mcqTopic}
                onChange={(e) => setMcqTopic(e.target.value)}
                rows={4}
                placeholder="e.g. TCP vs UDP, Cell Division, Indian Constitution Fundamental Rights, or paste notes…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap items-end gap-4">
              <label className="block min-w-[140px]">
                <span className="mb-1.5 block text-xs font-medium text-ink">Questions</span>
                <select
                  value={mcqCount}
                  onChange={(e) => setMcqCount(e.target.value as '5' | '10' | '15')}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="5">5 MCQs</option>
                  <option value="10">10 MCQs</option>
                  <option value="15">15 MCQs</option>
                </select>
              </label>
              <label className="block min-w-[140px]">
                <span className="mb-1.5 block text-xs font-medium text-ink">Difficulty</span>
                <select
                  value={mcqDiff}
                  onChange={(e) => setMcqDiff(e.target.value as 'easy' | 'medium' | 'hard')}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <button
                type="submit"
                disabled={mcqLoading}
                className="min-h-[42px] rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
              >
                {mcqLoading ? 'Generating MCQs…' : 'Create Practice Quiz'}
              </button>
            </div>
            {mcqError && <p className="text-xs text-ink-muted">{mcqError}</p>}
          </form>

          {mcqs.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
                <span>
                  Answered {mcqAnsweredCount} of {mcqs.length} · Score {mcqCorrectCount}/{mcqs.length}
                </span>
                <button
                  type="button"
                  onClick={() => setMcqSelections({})}
                  className="inline-flex items-center gap-1 text-ink-subtle hover:text-ink transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset answers</span>
                </button>
              </div>

              {mcqs.map((q, qIdx) => {
                const picked = mcqSelections[qIdx];
                const answered = picked !== undefined;
                return (
                  <div
                    key={qIdx}
                    className="rounded-xl border border-line bg-elevated p-5 space-y-3"
                  >
                    <div className="flex items-start gap-2.5 text-sm font-medium text-ink">
                      <span className="font-mono text-xs text-ink-subtle tabular-nums pt-0.5">
                        {String(qIdx + 1).padStart(2, '0')}
                      </span>
                      <span>{q.question}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => {
                        const isPicked = picked === oIdx;
                        const isCorrect = oIdx === q.correctIndex;
                        let style =
                          'border-line bg-canvas text-ink-muted hover:border-line-strong hover:text-ink';
                        if (answered) {
                          if (isCorrect) {
                            style = 'border-ink bg-subtle font-medium text-ink';
                          } else if (isPicked) {
                            style = 'border-line-strong bg-hover text-ink line-through';
                          }
                        }
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={answered}
                            onClick={() =>
                              setMcqSelections((prev) => ({ ...prev, [qIdx]: oIdx }))
                            }
                            className={`min-h-[42px] rounded-lg border px-3.5 py-2 text-left text-xs leading-relaxed transition-colors ${style}`}
                          >
                            <span className="mr-2 font-mono text-[10px] uppercase text-ink-subtle">
                              {String.fromCharCode(65 + oIdx)}.
                            </span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <div className="border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">
                        <span className="font-semibold text-ink">
                          {picked === q.correctIndex ? 'Correct.' : 'Not quite.'}{' '}
                        </span>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* INTERACTIVE FLASHCARDS */}
      {activeTab === 'flashcards' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleGenerateCards(e)}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Topic or pasted notes *
              </span>
              <textarea
                value={cardTopic}
                onChange={(e) => setCardTopic(e.target.value)}
                rows={4}
                placeholder="Paste key terms, definitions, formulas, or a chapter topic to build flip flashcards…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap items-end gap-4">
              <label className="block min-w-[140px]">
                <span className="mb-1.5 block text-xs font-medium text-ink">Deck size</span>
                <select
                  value={cardCount}
                  onChange={(e) => setCardCount(e.target.value as '6' | '8' | '12')}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="6">6 cards</option>
                  <option value="8">8 cards</option>
                  <option value="12">12 cards</option>
                </select>
              </label>
              <button
                type="submit"
                disabled={cardLoading}
                className="min-h-[42px] rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
              >
                {cardLoading ? 'Creating deck…' : 'Create Flashcards'}
              </button>
            </div>
            {cardError && <p className="text-xs text-ink-muted">{cardError}</p>}
          </form>

          {cards.length > 0 && (
            <div className="mx-auto max-w-xl space-y-4">
              <div className="flex items-center justify-between text-xs text-ink-subtle tabular-nums">
                <span>
                  Card {cardIdx + 1} of {cards.length} · {knownSet.size} mastered
                </span>
                <button
                  type="button"
                  onClick={handleShuffleCards}
                  className="inline-flex items-center gap-1 hover:text-ink transition-colors"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Shuffle</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                aria-label="Flip flashcard"
                className="flex min-h-[220px] w-full flex-col items-center justify-center rounded-xl border border-line-strong bg-elevated p-8 text-center transition-colors hover:bg-subtle"
              >
                <span className="mb-3 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                  {flipped ? 'Answer · Tap to flip back' : 'Question · Tap to reveal'}
                </span>
                <p className="max-w-md text-base font-medium leading-relaxed text-ink sm:text-lg">
                  {flipped ? cards[cardIdx].back : cards[cardIdx].front}
                </p>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCardIdx((i) => (i - 1 + cards.length) % cards.length);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-line bg-elevated px-3.5 text-xs font-medium text-ink hover:bg-hover transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Prev</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setKnownSet((prev) => {
                      const next = new Set(prev);
                      if (next.has(cardIdx)) next.delete(cardIdx);
                      else next.add(cardIdx);
                      return next;
                    });
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-4 text-xs font-medium transition-colors ${
                    knownSet.has(cardIdx)
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line-strong bg-canvas text-ink hover:bg-hover'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{knownSet.has(cardIdx) ? 'Mastered' : 'Mark known'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCardIdx((i) => (i + 1) % cards.length);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-line bg-elevated px-3.5 text-xs font-medium text-ink hover:bg-hover transition-colors"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* UNIT NOTES */}
      {activeTab === 'unit_notes' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamingStudy(
                'unit_notes',
                { unitName: inputs.unitName, content: inputs.unitContent },
                'a syllabus unit or notes',
                inputs.unitContent,
              );
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Unit title (optional)
              </span>
              <input
                type="text"
                value={inputs.unitName}
                onChange={(e) => setField('unitName', e.target.value)}
                placeholder="e.g. Unit 3 — Deadlocks & Memory Management"
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Syllabus topics or chapter notes *
              </span>
              <textarea
                value={inputs.unitContent}
                onChange={(e) => setField('unitContent', e.target.value)}
                rows={7}
                placeholder="List topics from your syllabus or paste raw chapter notes…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Organizing unit notes…' : 'Generate Unit Notes'}
            </button>
          </form>
          {renderOutputPanel('Unit Revision Notes')}
        </div>
      )}

      {/* CODE TUTOR */}
      {activeTab === 'code_tutor' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamingStudy(
                'code_tutor',
                { language: inputs.codeLanguage, content: inputs.codeContent },
                'a coding topic or snippet',
                inputs.codeContent,
              );
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Language</span>
              <select
                value={inputs.codeLanguage}
                onChange={(e) => setField('codeLanguage', e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="Python">Python</option>
                <option value="JavaScript">JavaScript</option>
                <option value="TypeScript">TypeScript</option>
                <option value="Java">Java</option>
                <option value="C">C</option>
                <option value="C++">C++</option>
                <option value="SQL">SQL</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Concept or code snippet *
              </span>
              <textarea
                value={inputs.codeContent}
                onChange={(e) => setField('codeContent', e.target.value)}
                rows={7}
                placeholder="e.g. For loops, pointers, async/await, or paste code you want explained step by step…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Writing lesson…' : 'Explain Code'}
            </button>
          </form>
          {renderOutputPanel(`${inputs.codeLanguage} Lesson`)}
        </div>
      )}

      {/* REVISION SCHEDULE */}
      {activeTab === 'schedule' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamingStudy(
                'schedule',
                {
                  subjects: inputs.schedSubjects,
                  days: inputs.schedDays,
                  hoursPerDay: inputs.schedHours,
                },
                'your subjects or chapters',
                inputs.schedSubjects,
              );
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Subjects, chapters &amp; weak topics *
              </span>
              <textarea
                value={inputs.schedSubjects}
                onChange={(e) => setField('schedSubjects', e.target.value)}
                rows={6}
                placeholder="e.g. Math (Calculus, Matrices — weak), DBMS (Units 1–4), English Essay prep…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Days until exam</span>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={inputs.schedDays}
                  onChange={(e) => setField('schedDays', e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Hours per day</span>
                <input
                  type="number"
                  min="1"
                  max="14"
                  value={inputs.schedHours}
                  onChange={(e) => setField('schedHours', e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none tabular-nums"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Building schedule…' : 'Create Revision Plan'}
            </button>
          </form>
          {renderOutputPanel('Revision Schedule')}
        </div>
      )}
    </div>
  );
}
