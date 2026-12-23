import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftToLine,
  Check,
  Copy,
  Download,
  FileText,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { CodeEditor } from './CodeEditor.tsx';
import { MarkdownContent } from './MarkdownContent.tsx';
import {
  downloadMarkdown,
  exportAnswerToDocx,
  exportAnswerToPdf,
} from '../utils/exportDocs.ts';

type CodingLanguageId =
  | 'python'
  | 'c'
  | 'cpp'
  | 'java'
  | 'javascript'
  | 'html_css'
  | 'sql';

type CodingActionId =
  | 'generate'
  | 'explain'
  | 'error'
  | 'io'
  | 'algorithm'
  | 'viva';

type SkillLevel = 'beginner' | 'intermediate' | 'exam';

interface CodeLabProps {
  responseLanguage?: string;
  onQuotaUpdate?: (note: string) => void;
}

const DRAFT_STORAGE_KEY = 'nexora_codelab_drafts_v1';

const LANGUAGES: Array<{
  id: CodingLanguageId;
  label: string;
  fileExt: string;
  highlightKey: string;
  sample: string;
}> = [
  {
    id: 'python',
    label: 'Python',
    fileExt: 'py',
    highlightKey: 'python',
    sample: `def binary_search(nums, target):\n    left, right = 0, len(nums) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        if nums[mid] == target:\n            return mid\n        elif nums[mid] < target:\n            left = mid + 1\n        else:\n            right = mid - 1\n    return -1\n\ndata = [4, 9, 15, 22, 31, 48]\nprint("Index:", binary_search(data, 22))`,
  },
  {
    id: 'c',
    label: 'C',
    fileExt: 'c',
    highlightKey: 'c',
    sample: `#include <stdio.h>\n\nint factorial(int n) {\n    if (n <= 1) return 1;\n    return n * factorial(n - 1);\n}\n\nint main(void) {\n    int num = 5;\n    printf("Factorial of %d = %d\\n", num, factorial(num));\n    return 0;\n}`,
  },
  {
    id: 'cpp',
    label: 'C++',
    fileExt: 'cpp',
    highlightKey: 'cpp',
    sample: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    vector<int> scores = {78, 92, 85, 69, 95};\n    int best = scores[0];\n    for (int s : scores) {\n        if (s > best) best = s;\n    }\n    cout << "Highest score: " << best << endl;\n    return 0;\n}`,
  },
  {
    id: 'java',
    label: 'Java',
    fileExt: 'java',
    highlightKey: 'java',
    sample: `public class Main {\n    public static boolean isPalindrome(String word) {\n        int left = 0, right = word.length() - 1;\n        while (left < right) {\n            if (word.charAt(left) != word.charAt(right)) {\n                return false;\n            }\n            left++;\n            right--;\n        }\n        return true;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(isPalindrome("level"));\n    }\n}`,
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    fileExt: 'js',
    highlightKey: 'javascript',
    sample: `function countVowels(text) {\n  const vowels = new Set(['a', 'e', 'i', 'o', 'u']);\n  let count = 0;\n  for (const ch of text.toLowerCase()) {\n    if (vowels.has(ch)) count++;\n  }\n  return count;\n}\n\nconsole.log('Vowels:', countVowels('Nexora Study Workspace'));`,
  },
  {
    id: 'html_css',
    label: 'HTML & CSS',
    fileExt: 'html',
    highlightKey: 'markup',
    sample: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>Study Card</title>\n  <style>\n    body { font-family: sans-serif; padding: 2rem; }\n    .card {\n      max-width: 320px;\n      border: 1px solid #d4d4d4;\n      border-radius: 10px;\n      padding: 16px;\n    }\n  </style>\n</head>\n<body>\n  <article class="card">\n    <h2>Operating Systems</h2>\n    <p>Unit 1: Process scheduling notes.</p>\n  </article>\n</body>\n</html>`,
  },
  {
    id: 'sql',
    label: 'SQL',
    fileExt: 'sql',
    highlightKey: 'sql',
    sample: `SELECT s.name, d.dept_name, AVG(m.score) AS avg_score\nFROM students s\nJOIN departments d ON s.dept_id = d.id\nJOIN marks m ON m.student_id = s.id\nGROUP BY s.id, s.name, d.dept_name\nHAVING AVG(m.score) >= 75\nORDER BY avg_score DESC;`,
  },
];

const ACTIONS: Array<{
  id: CodingActionId;
  label: string;
  submitLabel: string;
  subtitle: string;
  promptLabel: string;
  promptPlaceholder: string;
  promptRequired?: boolean;
}> = [
  {
    id: 'generate',
    label: 'Generate',
    submitLabel: 'Generate code',
    subtitle: 'Describe the problem and get clean, commented, ready-to-copy code.',
    promptLabel: 'What should the code do?',
    promptPlaceholder: 'e.g. Read N student marks, sort them descending, and print the average and top 3 scores…',
    promptRequired: true,
  },
  {
    id: 'explain',
    label: 'Line-by-Line',
    submitLabel: 'Explain line by line',
    subtitle: 'Paste your code in the editor to walk through every line in plain language.',
    promptLabel: 'Focus note (optional)',
    promptPlaceholder: 'e.g. Explain the loop condition and time complexity slowly…',
  },
  {
    id: 'error',
    label: 'Explain Error',
    submitLabel: 'Diagnose error',
    subtitle: 'Paste a compiler, runtime, or logic error to see the cause and clean fix.',
    promptLabel: 'What happened or what did you expect? (optional)',
    promptPlaceholder: 'e.g. It prints the wrong sum when the array contains negative numbers…',
  },
  {
    id: 'io',
    label: 'Sample I/O',
    submitLabel: 'Generate sample I/O',
    subtitle: 'Generate normal, boundary, and edge-case sample inputs and hand-traced outputs.',
    promptLabel: 'Problem goal / constraints (optional)',
    promptPlaceholder: 'e.g. Handle empty arrays and negative numbers…',
  },
  {
    id: 'algorithm',
    label: 'Algorithm',
    submitLabel: 'Explain algorithm',
    subtitle: 'Get intuition, step-by-step logic, dry run, complexity, and code.',
    promptLabel: 'Algorithm or problem name',
    promptPlaceholder: 'e.g. Merge Sort, Dijkstra shortest path, Bubble Sort vs Insertion Sort…',
  },
  {
    id: 'viva',
    label: 'Viva Q&A',
    submitLabel: 'Generate viva questions',
    subtitle: 'Prepare for practical lab exams with 10 crisp viva questions and spoken answers.',
    promptLabel: 'Experiment / topic name (optional if code is pasted)',
    promptPlaceholder: 'e.g. Linked List insertion & deletion, SQL Joins, OOP polymorphism…',
  },
];

function extractPrimaryCodeBlock(markdown: string): string | null {
  const matches = [...markdown.matchAll(/```[\w+-]*\n([\s\S]*?)```/g)];
  if (matches.length === 0) return null;
  // Pick the longest fenced block (usually the complete program)
  let best = '';
  for (const m of matches) {
    const candidate = (m[1] ?? '').trimEnd();
    if (candidate.length > best.length) best = candidate;
  }
  return best.trim() ? best : null;
}

function loadSavedDrafts(): {
  language: CodingLanguageId;
  drafts: Record<string, string>;
} {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      return {
        language: 'python',
        drafts: { python: LANGUAGES[0]!.sample },
      };
    }
    const parsed = JSON.parse(raw) as {
      language?: CodingLanguageId;
      drafts?: Record<string, string>;
    };
    const validLang = LANGUAGES.some((l) => l.id === parsed.language)
      ? (parsed.language as CodingLanguageId)
      : 'python';
    return {
      language: validLang,
      drafts: parsed.drafts && typeof parsed.drafts === 'object' ? parsed.drafts : {},
    };
  } catch {
    return {
      language: 'python',
      drafts: { python: LANGUAGES[0]!.sample },
    };
  }
}

export function CodeLab({ responseLanguage, onQuotaUpdate }: CodeLabProps) {
  const initial = loadSavedDrafts();
  const [action, setAction] = useState<CodingActionId>('explain');
  const [language, setLanguage] = useState<CodingLanguageId>(initial.language);
  const [level, setLevel] = useState<SkillLevel>('beginner');
  const [drafts, setDrafts] = useState<Record<string, string>>(initial.drafts);
  const [prompt, setPrompt] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [outputs, setOutputs] = useState<
    Record<string, { content: string; modelLabel?: string; error?: string }>
  >({});
  const [running, setRunning] = useState(false);
  const [mobilePane, setMobilePane] = useState<'editor' | 'output'>('editor');
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [loadedIntoEditor, setLoadedIntoEditor] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const currentLang = LANGUAGES.find((l) => l.id === language) ?? LANGUAGES[0]!;
  const currentAction = ACTIONS.find((a) => a.id === action) ?? ACTIONS[0]!;
  const code = drafts[language] ?? '';
  const outputKey = `${action}:${language}`;
  const currentOutput = outputs[outputKey] ?? { content: '' };
  const extractedCode = currentOutput.content
    ? extractPrimaryCodeBlock(currentOutput.content)
    : null;

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ language, drafts }));
    } catch {
      // Storage quota full or unavailable
    }
  }, [language, drafts]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const updateCode = (next: string) => {
    setDrafts((prev) => ({ ...prev, [language]: next }));
  };

  const handleLanguageChange = (nextLang: CodingLanguageId) => {
    setLanguage(nextLang);
    if (drafts[nextLang] === undefined) {
      const spec = LANGUAGES.find((l) => l.id === nextLang);
      if (spec) {
        setDrafts((prev) => ({ ...prev, [nextLang]: spec.sample }));
      }
    }
  };

  const handleRun = async () => {
    if (action === 'generate' && !prompt.trim()) {
      setOutputs((prev) => ({
        ...prev,
        [outputKey]: { content: '', error: 'Describe what code you want to generate first.' },
      }));
      return;
    }
    if (action === 'explain' && !code.trim()) {
      setOutputs((prev) => ({
        ...prev,
        [outputKey]: { content: '', error: 'Paste or write some code in the editor to explain.' },
      }));
      return;
    }
    if (action === 'error' && !code.trim() && !errorMessage.trim()) {
      setOutputs((prev) => ({
        ...prev,
        [outputKey]: { content: '', error: 'Paste the error message or your code to diagnose.' },
      }));
      return;
    }
    if ((action === 'io' || action === 'algorithm' || action === 'viva') && !code.trim() && !prompt.trim()) {
      setOutputs((prev) => ({
        ...prev,
        [outputKey]: { content: '', error: 'Enter a topic or paste your code in the editor first.' },
      }));
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setMobilePane('output');
    setOutputs((prev) => ({
      ...prev,
      [outputKey]: { content: '', modelLabel: 'Routing…' },
    }));

    try {
      const res = await authFetch('/api/coding/run', {
        method: 'POST',
        body: JSON.stringify({
          action,
          language,
          code,
          prompt,
          errorMessage,
          level,
          responseLanguage: responseLanguage || 'en',
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setOutputs((prev) => ({
          ...prev,
          [outputKey]: { content: '', error: err.error || 'Could not process your request.' },
        }));
        return;
      }

      if (!res.body) {
        setOutputs((prev) => ({
          ...prev,
          [outputKey]: { content: '', error: 'Streaming response unavailable.' },
        }));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';
      let modelLabel = 'Gemini';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          const lines = block.split('\n');
          let eventName = 'message';
          let dataRaw = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          let data: Record<string, unknown>;
          try {
            data = JSON.parse(dataRaw) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'route') {
            modelLabel = String(data['label'] ?? 'Gemini');
            setOutputs((prev) => ({
              ...prev,
              [outputKey]: { content: accumulated, modelLabel },
            }));
          } else if (eventName === 'delta') {
            const chunk = typeof data['text'] === 'string' ? data['text'] : '';
            if (chunk) {
              accumulated += chunk;
              setOutputs((prev) => ({
                ...prev,
                [outputKey]: { content: accumulated, modelLabel },
              }));
            }
          } else if (eventName === 'reset') {
            accumulated = '';
            setOutputs((prev) => ({
              ...prev,
              [outputKey]: { content: '', modelLabel },
            }));
          } else if (eventName === 'done') {
            const finalContent =
              typeof data['content'] === 'string' ? data['content'] : accumulated;
            const finalLabel =
              typeof data['modelLabel'] === 'string' ? data['modelLabel'] : modelLabel;
            setOutputs((prev) => ({
              ...prev,
              [outputKey]: { content: finalContent, modelLabel: finalLabel },
            }));
            const quota = data['quota'] as
              | { remainingHour: number; limitHour: number }
              | undefined;
            if (quota && onQuotaUpdate) {
              onQuotaUpdate(`${quota.remainingHour}/${quota.limitHour} hourly requests left`);
            }
          } else if (eventName === 'error') {
            setOutputs((prev) => ({
              ...prev,
              [outputKey]: {
                content: accumulated,
                error:
                  typeof data['error'] === 'string'
                    ? data['error']
                    : 'Unable to complete request.',
              },
            }));
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setOutputs((prev) => ({
        ...prev,
        [outputKey]: {
          content: '',
          error: err instanceof Error ? err.message : 'Network error. Please try again.',
        },
      }));
    } finally {
      if (abortRef.current === controller) {
        setRunning(false);
      }
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setRunning(false);
  };

  const handleCopyOutput = async () => {
    if (!currentOutput.content) return;
    try {
      await navigator.clipboard.writeText(currentOutput.content);
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleLoadIntoEditor = () => {
    if (!extractedCode) return;
    updateCode(extractedCode);
    setLoadedIntoEditor(true);
    setMobilePane('editor');
    setTimeout(() => setLoadedIntoEditor(false), 1800);
  };

  const handleSpeak = () => {
    if (!speechSupported || !currentOutput.content) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const clean = currentOutput.content
      .replace(/```[\s\S]*?```/g, ' Code block shown on screen. ')
      .replace(/[#*_`]/g, '');
    const utt = new SpeechSynthesisUtterance(clean);
    utt.onend = () => setSpeaking(false);
    utt.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utt);
  };

  const exportTitle = `${currentLang.label} - ${currentAction.label}`;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      {/* Compact Workspace Header */}
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Code Lab</h1>
          <p className="mt-1 text-xs text-ink-subtle">
            Write, understand, debug, and trace code across seven languages—focused on learning rather than server execution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-ink-subtle">
            <span>Language</span>
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as CodingLanguageId)}
              aria-label="Programming language"
              className="min-h-[36px] rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink focus:border-ink focus:outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-xs text-ink-subtle">
            <span>Depth</span>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as SkillLevel)}
              aria-label="Explanation depth"
              className="min-h-[36px] rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink focus:border-ink focus:outline-none"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="exam">Lab / Viva</option>
            </select>
          </label>
        </div>
      </div>

      {/* Action Mode Tabs */}
      <div
        role="tablist"
        aria-label="Coding assistant actions"
        className="flex flex-wrap items-center gap-1.5"
      >
        {ACTIONS.map((item) => {
          const active = action === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setAction(item.id)}
              className={`min-h-[36px] rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-ink bg-accent text-accent-ink'
                  : 'border-line bg-elevated text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Mobile Pane Toggle */}
      <div className="flex items-center gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('editor')}
          aria-pressed={mobilePane === 'editor'}
          className={`flex-1 min-h-[38px] rounded-lg border text-xs font-medium transition-colors ${
            mobilePane === 'editor'
              ? 'border-ink bg-subtle text-ink'
              : 'border-line bg-elevated text-ink-muted'
          }`}
        >
          Editor
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('output')}
          aria-pressed={mobilePane === 'output'}
          className={`flex-1 min-h-[38px] rounded-lg border text-xs font-medium transition-colors ${
            mobilePane === 'output'
              ? 'border-ink bg-subtle text-ink'
              : 'border-line bg-elevated text-ink-muted'
          }`}
        >
          Output{currentOutput.content ? ' · Ready' : ''}
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {/* Left: Prompt + Syntax-Highlighted Code Editor */}
        <section
          className={`flex flex-col gap-3.5 ${
            mobilePane === 'output' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <p className="text-xs text-ink-muted">{currentAction.subtitle}</p>

          <div>
            <label
              htmlFor="codelab-prompt"
              className="mb-1.5 block text-xs font-medium text-ink"
            >
              {currentAction.promptLabel}
            </label>
            <textarea
              id="codelab-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={action === 'generate' || action === 'algorithm' ? 3 : 2}
              placeholder={currentAction.promptPlaceholder}
              className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
          </div>

          {action === 'error' && (
            <div>
              <label
                htmlFor="codelab-error"
                className="mb-1.5 block text-xs font-medium text-ink"
              >
                Error message / traceback
              </label>
              <textarea
                id="codelab-error"
                value={errorMessage}
                onChange={(e) => setErrorMessage(e.target.value)}
                rows={3}
                placeholder="Paste the exact compiler or runtime error (e.g. IndexError, segmentation fault, NullPointerException, SQL syntax error)…"
                className="w-full rounded-xl border border-line bg-subtle px-3.5 py-2.5 font-mono text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </div>
          )}

          <CodeEditor
            value={code}
            onChange={updateCode}
            language={currentLang.highlightKey}
            languageLabel={currentLang.label}
            fileExt={currentLang.fileExt}
            onLoadSample={() => updateCode(currentLang.sample)}
            placeholder={`Paste or write your ${currentLang.label} code here…`}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-ink-subtle">
              Drafts auto-save in your browser per language.
            </span>

            {running ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-line-strong bg-elevated px-5 text-sm font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleRun()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{currentAction.submitLabel}</span>
              </button>
            )}
          </div>
        </section>

        {/* Right: Highlighted AI Explanation / Generated Code Output */}
        <section
          className={`flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-elevated ${
            mobilePane === 'editor' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-4 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-ink truncate">
                {currentAction.label} · {currentLang.label}
              </span>
              {currentOutput.modelLabel && (
                <span className="font-mono text-[10px] text-ink-subtle truncate">
                  {currentOutput.modelLabel}
                </span>
              )}
            </div>

            {currentOutput.content && (
              <div className="flex flex-wrap items-center gap-1">
                {extractedCode && (
                  <button
                    type="button"
                    onClick={handleLoadIntoEditor}
                    title="Load main code block into the editor"
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-line bg-elevated px-2 text-xs font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap"
                  >
                    {loadedIntoEditor ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <ArrowLeftToLine className="h-3 w-3" />
                    )}
                    <span>{loadedIntoEditor ? 'Loaded' : 'Use in editor'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopyOutput()}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap"
                >
                  {copiedOutput ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedOutput ? 'Copied' : 'Copy'}</span>
                </button>

                {speechSupported && (
                  <button
                    type="button"
                    onClick={handleSpeak}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap"
                  >
                    {speaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{speaking ? 'Stop' : 'Listen'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => downloadMarkdown(exportTitle, currentOutput.content)}
                  aria-label="Download Markdown"
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">MD</span>
                </button>

                <button
                  type="button"
                  onClick={() => void exportAnswerToPdf(exportTitle, currentOutput.content)}
                  aria-label="Export PDF"
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => void exportAnswerToDocx(exportTitle, currentOutput.content)}
                  aria-label="Export DOCX"
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">DOCX</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            {currentOutput.error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-line-strong bg-subtle px-3.5 py-2.5 text-xs text-ink"
              >
                {currentOutput.error}
              </div>
            )}

            {currentOutput.content ? (
              <MarkdownContent content={currentOutput.content} />
            ) : running ? (
              <p className="text-sm text-ink-subtle">Analyzing your {currentLang.label} request…</p>
            ) : (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center px-4">
                <p className="text-sm font-medium text-ink">
                  Ready when you are
                </p>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ink-subtle">
                  Pick a task above—Generate code, walk through it Line-by-Line, diagnose an error, trace Sample I/O, study an Algorithm, or practice Viva Q&A.
                </p>
                <p className="mt-4 font-mono text-[11px] text-ink-subtle">
                  Python · C · C++ · Java · JavaScript · HTML & CSS · SQL
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
