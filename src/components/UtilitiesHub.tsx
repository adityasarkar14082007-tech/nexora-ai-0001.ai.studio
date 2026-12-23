import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Delete,
  Download,
  RotateCcw,
} from 'lucide-react';
import {
  UNIT_CATEGORIES,
  addDaysToDate,
  calculateAge,
  calculateDateDiff,
  convertTextCase,
  convertUnit,
  countTextStats,
  evaluateScientificExpression,
  formatJsonText,
  type AngleMode,
  type TextCaseMode,
} from '../utils/everydayUtils.ts';
import { ImageCompressTool, ImageConvertTool } from './UtilitiesImageTools.tsx';

type UtilityId =
  | 'calc'
  | 'percent'
  | 'age'
  | 'word_count'
  | 'units'
  | 'json'
  | 'qr'
  | 'case'
  | 'date_diff'
  | 'img_compress'
  | 'img_convert';

type CategoryFilter = 'All' | 'Math & Date' | 'Text & Data' | 'Image & QR';

const UTILITIES: Array<{
  id: UtilityId;
  index: string;
  label: string;
  desc: string;
  category: Exclude<CategoryFilter, 'All'>;
}> = [
  { id: 'calc', index: '01', label: 'Scientific Calculator', desc: 'Trig, logs, powers, factorial & history.', category: 'Math & Date' },
  { id: 'percent', index: '02', label: 'Percentage Calculator', desc: 'Percent of, ratio, and % change.', category: 'Math & Date' },
  { id: 'age', index: '03', label: 'Age Calculator', desc: 'Exact age, total days & next birthday.', category: 'Math & Date' },
  { id: 'word_count', index: '04', label: 'Word & Char Counter', desc: 'Counts, reading time & top words.', category: 'Text & Data' },
  { id: 'units', index: '05', label: 'Unit Converter', desc: 'Length, weight, temp, data & more.', category: 'Math & Date' },
  { id: 'json', index: '06', label: 'JSON Formatter', desc: 'Validate, pretty-print, sort & minify.', category: 'Text & Data' },
  { id: 'qr', index: '07', label: 'QR Code Generator', desc: 'Download crisp PNG or SVG offline.', category: 'Image & QR' },
  { id: 'case', index: '08', label: 'Text Case Converter', desc: 'Title, snake, camel, kebab & more.', category: 'Text & Data' },
  { id: 'date_diff', index: '09', label: 'Date Difference', desc: 'Days, weeks, business days & shift.', category: 'Math & Date' },
  { id: 'img_compress', index: '10', label: 'Image Compression', desc: 'Shrink JPG/WebP locally in browser.', category: 'Image & QR' },
  { id: 'img_convert', index: '11', label: 'Image Converter', desc: 'Switch between PNG, JPG & WebP.', category: 'Image & QR' },
];

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={() => {
        navigator.clipboard
          ?.writeText(text)
          .then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
          .catch(() => {});
      }}
      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover disabled:opacity-40 transition-colors whitespace-nowrap"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

// 01. Scientific Calculator
function ScientificCalculatorTool() {
  const [expr, setExpr] = useState('sin(30) + sqrt(16) * 2');
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG');
  const [result, setResult] = useState<string>('8.5');
  const [lastAns, setLastAns] = useState<number>(8.5);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>([]);

  const evaluate = (inputExpr = expr) => {
    try {
      const val = evaluateScientificExpression(inputExpr, angleMode, lastAns);
      const formatted = String(val);
      setResult(formatted);
      setLastAns(val);
      setError(null);
      setHistory((prev) => [{ expr: inputExpr, res: formatted }, ...prev.slice(0, 9)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid expression.');
    }
  };

  const append = (token: string) => {
    setExpr((prev) => prev + token);
    setError(null);
  };

  const keys: Array<{ label: string; value: string; kind?: 'fn' | 'op' | 'num' }> = [
    { label: 'sin', value: 'sin(', kind: 'fn' },
    { label: 'cos', value: 'cos(', kind: 'fn' },
    { label: 'tan', value: 'tan(', kind: 'fn' },
    { label: '(', value: '(', kind: 'op' },
    { label: ')', value: ')', kind: 'op' },
    { label: 'asin', value: 'asin(', kind: 'fn' },
    { label: 'acos', value: 'acos(', kind: 'fn' },
    { label: 'atan', value: 'atan(', kind: 'fn' },
    { label: 'ln', value: 'ln(', kind: 'fn' },
    { label: 'log', value: 'log(', kind: 'fn' },
    { label: '√', value: 'sqrt(', kind: 'fn' },
    { label: 'x^y', value: '^', kind: 'op' },
    { label: 'x!', value: '!', kind: 'op' },
    { label: 'π', value: 'pi', kind: 'fn' },
    { label: 'e', value: 'e', kind: 'fn' },
    { label: '7', value: '7', kind: 'num' },
    { label: '8', value: '8', kind: 'num' },
    { label: '9', value: '9', kind: 'num' },
    { label: '÷', value: ' / ', kind: 'op' },
    { label: '%', value: '%', kind: 'op' },
    { label: '4', value: '4', kind: 'num' },
    { label: '5', value: '5', kind: 'num' },
    { label: '6', value: '6', kind: 'num' },
    { label: '×', value: ' * ', kind: 'op' },
    { label: 'Ans', value: 'ans', kind: 'fn' },
    { label: '1', value: '1', kind: 'num' },
    { label: '2', value: '2', kind: 'num' },
    { label: '3', value: '3', kind: 'num' },
    { label: '−', value: ' - ', kind: 'op' },
    { label: 'abs', value: 'abs(', kind: 'fn' },
    { label: '0', value: '0', kind: 'num' },
    { label: '.', value: '.', kind: 'num' },
    { label: '00', value: '00', kind: 'num' },
    { label: '+', value: ' + ', kind: 'op' },
  ];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <div className="rounded-xl border border-line bg-subtle p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-line bg-elevated p-0.5">
              {(['DEG', 'RAD'] as AngleMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAngleMode(m)}
                  className={`min-h-[28px] rounded-md px-2.5 font-mono text-[11px] font-medium transition-colors ${
                    angleMode === m ? 'bg-accent text-accent-ink' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <CopyButton text={result} label="Copy result" />
          </div>

          <input
            type="text"
            value={expr}
            onChange={(e) => {
              setExpr(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') evaluate();
            }}
            aria-label="Scientific expression"
            placeholder="Type e.g. sin(45)^2 + cos(45)^2"
            className="w-full rounded-lg border border-line bg-elevated px-3.5 py-2.5 font-mono text-sm text-ink focus:border-ink focus:outline-none"
          />

          <div className="mt-3 flex items-baseline justify-between gap-3">
            <span className="text-xs text-ink-subtle">
              {error ? error : 'Result'}
            </span>
            <div className="font-mono text-2xl font-semibold text-ink tabular-nums break-all text-right">
              {error ? '—' : result}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {keys.map((k) => (
            <button
              key={k.label}
              type="button"
              onClick={() => append(k.value)}
              className={`min-h-[42px] rounded-lg border text-sm transition-colors ${
                k.kind === 'num'
                  ? 'border-line bg-elevated font-medium text-ink hover:bg-hover tabular-nums'
                  : k.kind === 'op'
                    ? 'border-line bg-subtle font-medium text-ink hover:bg-hover'
                    : 'border-line bg-subtle/60 font-mono text-xs text-ink-muted hover:bg-hover hover:text-ink'
              }`}
            >
              {k.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => evaluate()}
            className="min-h-[42px] rounded-lg bg-accent text-sm font-semibold text-accent-ink hover:bg-accent-hover transition-colors"
          >
            =
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpr((prev) => prev.slice(0, -1))}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover"
          >
            <Delete className="h-3.5 w-3.5" />
            <span>Backspace</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExpr('');
              setResult('0');
              setError(null);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-elevated p-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-ink">History</h3>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="text-[11px] text-ink-subtle hover:text-ink"
            >
              Clear
            </button>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-ink-subtle">Press = or Enter to save calculations here.</p>
        ) : (
          <ul className="space-y-2">
            {history.map((item, i) => (
              <li key={`${item.expr}-${i}`}>
                <button
                  type="button"
                  onClick={() => {
                    setExpr(item.expr);
                    setResult(item.res);
                    setError(null);
                  }}
                  className="w-full rounded-lg border border-line bg-subtle/60 px-3 py-2 text-left hover:border-line-strong transition-colors"
                >
                  <div className="truncate font-mono text-[11px] text-ink-subtle">{item.expr}</div>
                  <div className="font-mono text-sm font-medium text-ink tabular-nums">= {item.res}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// 02. Percentage Calculator
function PercentageCalculatorTool() {
  const [a1, setA1] = useState('15');
  const [b1, setB1] = useState('240');
  const [a2, setA2] = useState('45');
  const [b2, setB2] = useState('60');
  const [a3, setA3] = useState('500');
  const [b3, setB3] = useState('625');

  const r1 = Number.isFinite(Number(a1)) && Number.isFinite(Number(b1))
    ? (Number(a1) / 100) * Number(b1)
    : null;
  const r2 = Number.isFinite(Number(a2)) && Number(b2) !== 0 && Number.isFinite(Number(b2))
    ? (Number(a2) / Number(b2)) * 100
    : null;
  const r3 = Number.isFinite(Number(a3)) && Number(a3) !== 0 && Number.isFinite(Number(b3))
    ? ((Number(b3) - Number(a3)) / Math.abs(Number(a3))) * 100
    : null;

  const fmt = (n: number | null, suffix = '') =>
    n === null ? '—' : `${Number(n.toFixed(4))}${suffix}`;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-elevated p-4">
        <div className="text-xs font-semibold text-ink">What is X% of Y?</div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <input
            type="number"
            value={a1}
            onChange={(e) => setA1(e.target.value)}
            aria-label="Percentage value"
            className="w-24 min-h-[40px] rounded-lg border border-line bg-subtle px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
          />
          <span className="text-ink-muted">% of</span>
          <input
            type="number"
            value={b1}
            onChange={(e) => setB1(e.target.value)}
            aria-label="Base number"
            className="w-28 min-h-[40px] rounded-lg border border-line bg-subtle px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
          />
          <span className="text-ink-muted">=</span>
          <span className="font-mono text-lg font-semibold text-ink tabular-nums">{fmt(r1)}</span>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-elevated p-4">
        <div className="text-xs font-semibold text-ink">X is what percentage of Y?</div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <input
            type="number"
            value={a2}
            onChange={(e) => setA2(e.target.value)}
            aria-label="Part value"
            className="w-24 min-h-[40px] rounded-lg border border-line bg-subtle px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
          />
          <span className="text-ink-muted">is what % of</span>
          <input
            type="number"
            value={b2}
            onChange={(e) => setB2(e.target.value)}
            aria-label="Whole value"
            className="w-28 min-h-[40px] rounded-lg border border-line bg-subtle px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
          />
          <span className="text-ink-muted">=</span>
          <span className="font-mono text-lg font-semibold text-ink tabular-nums">{fmt(r2, '%')}</span>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-elevated p-4">
        <div className="text-xs font-semibold text-ink">Percentage increase / decrease</div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink-muted">From</span>
          <input
            type="number"
            value={a3}
            onChange={(e) => setA3(e.target.value)}
            aria-label="Original value"
            className="w-24 min-h-[40px] rounded-lg border border-line bg-subtle px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
          />
          <span className="text-ink-muted">to</span>
          <input
            type="number"
            value={b3}
            onChange={(e) => setB3(e.target.value)}
            aria-label="New value"
            className="w-24 min-h-[40px] rounded-lg border border-line bg-subtle px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
          />
          <span className="text-ink-muted">=</span>
          <span className="font-mono text-lg font-semibold text-ink tabular-nums">
            {r3 === null ? '—' : `${r3 >= 0 ? '+' : ''}${fmt(r3, '%')}`}
          </span>
        </div>
      </div>
    </div>
  );
}

// 03. Age Calculator
function AgeCalculatorTool() {
  const [dob, setDob] = useState('2004-08-14');
  const [refDate, setRefDate] = useState(todayIso());

  const computed = useMemo(() => {
    try {
      return { ok: true as const, data: calculateAge(dob, refDate) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'Invalid dates.' };
    }
  }, [dob, refDate]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 text-xs">
          <span className="block font-medium text-ink">Date of birth</span>
          <input
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-line bg-elevated px-3 text-sm text-ink focus:border-ink focus:outline-none"
          />
        </label>
        <label className="space-y-1.5 text-xs">
          <span className="block font-medium text-ink">Age as of</span>
          <input
            type="date"
            value={refDate}
            onChange={(e) => setRefDate(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-line bg-elevated px-3 text-sm text-ink focus:border-ink focus:outline-none"
          />
        </label>
      </div>

      {!computed.ok ? (
        <div className="rounded-lg border border-line-strong bg-subtle px-4 py-3 text-xs text-ink">
          {computed.error}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-subtle p-5">
            <div className="text-xs text-ink-subtle">Exact age</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">
              {computed.data.years} years, {computed.data.months} months, {computed.data.days} days
            </div>
            <p className="mt-1.5 text-xs text-ink-muted">
              Born on a {computed.data.bornWeekday}. Next birthday in{' '}
              <span className="font-mono font-medium text-ink tabular-nums">
                {computed.data.nextBirthdayDays}
              </span>{' '}
              {computed.data.nextBirthdayDays === 1 ? 'day' : 'days'} ({computed.data.nextBirthdayWeekday}).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: 'Total weeks', value: computed.data.totalWeeks.toLocaleString() },
              { label: 'Total days', value: computed.data.totalDays.toLocaleString() },
              { label: 'Total hours', value: computed.data.totalHours.toLocaleString() },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-line bg-elevated p-4">
                <div className="text-xs text-ink-subtle">{stat.label}</div>
                <div className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// 04. Word & Character Counter
function WordCounterTool() {
  const [text, setText] = useState('');
  const stats = useMemo(() => countTextStats(text), [text]);

  return (
    <div className="space-y-4">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder="Type or paste your essay, answer, caption, or notes here…"
        className="w-full rounded-xl border border-line bg-elevated p-4 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
      />

      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={text} label="Copy text" />
        <button
          type="button"
          onClick={() => setText('')}
          disabled={!text}
          className="min-h-[34px] rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink disabled:opacity-40"
        >
          Clear
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Words', value: stats.words },
          { label: 'Characters', value: stats.characters },
          { label: 'No spaces', value: stats.charactersNoSpaces },
          { label: 'Sentences', value: stats.sentences },
          { label: 'Paragraphs', value: stats.paragraphs },
          { label: 'Lines', value: stats.lines },
          { label: 'Reading time', value: stats.readingTimeLabel },
          { label: 'Speaking time', value: stats.speakingTimeLabel },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-line bg-subtle p-3.5">
            <div className="text-[11px] text-ink-subtle">{item.label}</div>
            <div className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {stats.topWords.length > 0 && (
        <div className="rounded-xl border border-line bg-elevated p-4">
          <div className="mb-2 text-xs font-semibold text-ink">Most repeated words</div>
          <div className="flex flex-wrap gap-3 text-xs">
            {stats.topWords.map((w) => (
              <span key={w.word} className="text-ink-muted">
                <span className="font-medium text-ink">{w.word}</span>{' '}
                <span className="font-mono text-ink-subtle tabular-nums">×{w.count}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// 05. Unit Converter
function UnitConverterTool() {
  const [catId, setCatId] = useState(UNIT_CATEGORIES[0]!.id);
  const category = UNIT_CATEGORIES.find((c) => c.id === catId) ?? UNIT_CATEGORIES[0]!;
  const [fromId, setFromId] = useState(category.units[2]!.id); // meter
  const [toId, setToId] = useState(category.units[3]!.id); // km
  const [rawVal, setRawVal] = useState('1500');

  const changeCategory = (nextId: string) => {
    const nextCat = UNIT_CATEGORIES.find((c) => c.id === nextId) ?? UNIT_CATEGORIES[0]!;
    setCatId(nextCat.id);
    setFromId(nextCat.units[0]!.id);
    setToId(nextCat.units[1]?.id ?? nextCat.units[0]!.id);
  };

  const numVal = Number(rawVal);
  const converted = rawVal.trim() === '' || !Number.isFinite(numVal)
    ? NaN
    : convertUnit(catId, fromId, toId, numVal);
  const formattedOut = Number.isFinite(converted)
    ? String(Number(converted.toPrecision(10)))
    : '—';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {UNIT_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => changeCategory(c.id)}
            className={`min-h-[34px] rounded-lg border px-3 text-xs font-medium transition-colors ${
              catId === c.id
                ? 'border-ink bg-accent text-accent-ink'
                : 'border-line bg-elevated text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div className="space-y-2 rounded-xl border border-line bg-elevated p-4">
          <label className="block text-xs font-medium text-ink-subtle">From</label>
          <select
            value={fromId}
            onChange={(e) => setFromId(e.target.value)}
            className="w-full min-h-[38px] rounded-lg border border-line bg-subtle px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
          >
            {category.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={rawVal}
            onChange={(e) => setRawVal(e.target.value)}
            aria-label="Value to convert"
            className="w-full min-h-[42px] rounded-lg border border-line bg-subtle px-3 font-mono text-base text-ink focus:border-ink focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setFromId(toId);
            setToId(fromId);
          }}
          aria-label="Swap units"
          className="flex h-10 w-10 items-center justify-center self-center rounded-lg border border-line bg-elevated text-ink-muted hover:bg-hover hover:text-ink"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </button>

        <div className="space-y-2 rounded-xl border border-line bg-subtle p-4">
          <label className="block text-xs font-medium text-ink-subtle">To</label>
          <select
            value={toId}
            onChange={(e) => setToId(e.target.value)}
            className="w-full min-h-[38px] rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
          >
            {category.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
          <div className="flex min-h-[42px] items-center justify-between gap-2 rounded-lg border border-line bg-elevated px-3">
            <span className="font-mono text-base font-semibold text-ink tabular-nums truncate">
              {formattedOut}
            </span>
            <CopyButton text={formattedOut === '—' ? '' : formattedOut} label="Copy" />
          </div>
        </div>
      </div>
    </div>
  );
}

// 06. JSON Formatter
function JsonFormatterTool() {
  const [raw, setRaw] = useState('{"name":"Nexora","tools":["calc","json","qr"],"offline":true}');
  const [indent, setIndent] = useState<2 | 4>(2);
  const [output, setOutput] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const run = (mode: 'pretty' | 'minify' | 'sort_keys') => {
    const res = formatJsonText(raw, mode, indent);
    if (!res.ok) {
      setStatus({ ok: false, msg: res.error });
      return;
    }
    setOutput(res.output);
    setStatus({
      ok: true,
      msg: `Valid JSON · ${res.keysCount} top-level ${res.keysCount === 1 ? 'item' : 'items'}`,
    });
  };

  const downloadJson = () => {
    const target = output || raw;
    if (!target.trim()) return;
    const blob = new Blob([target], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'formatted.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => run('pretty')}
          className="min-h-[36px] rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover"
        >
          Format
        </button>
        <button
          type="button"
          onClick={() => run('sort_keys')}
          className="min-h-[36px] rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover"
        >
          Sort keys
        </button>
        <button
          type="button"
          onClick={() => run('minify')}
          className="min-h-[36px] rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover"
        >
          Minify
        </button>
        <select
          value={indent}
          onChange={(e) => setIndent(Number(e.target.value) as 2 | 4)}
          aria-label="Indentation spaces"
          className="min-h-[36px] rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
        >
          <option value={2}>2 spaces</option>
          <option value={4}>4 spaces</option>
        </select>
        <CopyButton text={output || raw} label="Copy" />
        <button
          type="button"
          onClick={downloadJson}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover"
        >
          <Download className="h-3.5 w-3.5" />
          <span>.json</span>
        </button>
      </div>

      {status && (
        <div className="rounded-lg border border-line-strong bg-subtle px-3.5 py-2 font-mono text-xs text-ink">
          {status.ok ? status.msg : `Error: ${status.msg}`}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-ink-subtle">Input JSON</div>
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            rows={12}
            spellCheck={false}
            placeholder='{"key": "value"}'
            className="w-full rounded-xl border border-line bg-elevated p-3.5 font-mono text-xs leading-relaxed text-ink focus:border-ink focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-ink-subtle">Output</div>
          <textarea
            value={output}
            readOnly
            rows={12}
            spellCheck={false}
            placeholder="Formatted JSON will appear here…"
            className="w-full rounded-xl border border-line bg-subtle p-3.5 font-mono text-xs leading-relaxed text-ink focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

// 07. QR Code Generator
function QrCodeGeneratorTool() {
  const [content, setContent] = useState('https://example.com');
  const [size, setSize] = useState(256);
  const [ecLevel, setEcLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [dataUrl, setDataUrl] = useState<string>('');
  const [svgString, setSvgString] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const text = content.trim();
    if (!text) {
      setDataUrl('');
      setSvgString('');
      setError(null);
      return;
    }
    Promise.all([
      QRCode.toDataURL(text, {
        width: size,
        margin: 2,
        errorCorrectionLevel: ecLevel,
        color: { dark: '#111111', light: '#ffffff' },
      }),
      QRCode.toString(text, {
        type: 'svg',
        margin: 2,
        errorCorrectionLevel: ecLevel,
        color: { dark: '#111111', light: '#ffffff' },
      }),
    ])
      .then(([png, svg]) => {
        if (!active) return;
        setDataUrl(png);
        setSvgString(svg);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to generate QR code.');
      });
    return () => {
      active = false;
    };
  }, [content, size, ecLevel]);

  const downloadPng = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'qr-code.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const downloadSvg = () => {
    if (!svgString) return;
    const blob = new Blob([svgString], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qr-code.svg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <label className="block space-y-1.5 text-xs">
          <span className="font-medium text-ink">Text, URL, email, or phone</span>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            placeholder="https://your-link.com or any text…"
            className="w-full rounded-xl border border-line bg-elevated p-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5 text-xs">
            <span className="block font-medium text-ink">Size</span>
            <select
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full min-h-[38px] rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
            >
              <option value={192}>192 × 192 px</option>
              <option value={256}>256 × 256 px</option>
              <option value={512}>512 × 512 px</option>
              <option value={1024}>1024 × 1024 px</option>
            </select>
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="block font-medium text-ink">Error correction</span>
            <select
              value={ecLevel}
              onChange={(e) => setEcLevel(e.target.value as 'L' | 'M' | 'Q' | 'H')}
              className="w-full min-h-[38px] rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
            >
              <option value="L">Low (7%)</option>
              <option value="M">Medium (15%)</option>
              <option value="Q">Quartile (25%)</option>
              <option value="H">High (30%)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadPng}
            disabled={!dataUrl}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download PNG</span>
          </button>
          <button
            type="button"
            onClick={downloadSvg}
            disabled={!svgString}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-line bg-elevated px-4 text-xs font-medium text-ink hover:bg-hover disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download SVG</span>
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-line-strong bg-subtle px-3 py-2 text-xs text-ink">
            {error}
          </div>
        )}
      </div>

      <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-subtle p-5">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt="Generated QR code"
            className="h-52 w-52 rounded-lg border border-line bg-white object-contain p-2"
          />
        ) : (
          <div className="flex h-52 w-52 items-center justify-center rounded-lg border border-dashed border-line-strong text-xs text-ink-subtle">
            Enter text to generate
          </div>
        )}
        <p className="mt-2.5 text-[11px] text-ink-subtle">Scan-ready crisp contrast</p>
      </div>
    </div>
  );
}

// 08. Text Case Converter
function TextCaseConverterTool() {
  const [text, setText] = useState('hello world from nexora utilities');
  const modes: Array<{ id: TextCaseMode; label: string }> = [
    { id: 'upper', label: 'UPPERCASE' },
    { id: 'lower', label: 'lowercase' },
    { id: 'title', label: 'Title Case' },
    { id: 'sentence', label: 'Sentence case' },
    { id: 'camel', label: 'camelCase' },
    { id: 'pascal', label: 'PascalCase' },
    { id: 'snake', label: 'snake_case' },
    { id: 'kebab', label: 'kebab-case' },
    { id: 'constant', label: 'CONSTANT_CASE' },
    { id: 'alternating', label: 'aLtErNaTiNg' },
    { id: 'clean_spaces', label: 'Clean spaces' },
  ];

  return (
    <div className="space-y-4">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder="Paste or type text to convert its case…"
        className="w-full rounded-xl border border-line bg-elevated p-4 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
      />

      <div className="flex flex-wrap gap-1.5">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setText((prev) => convertTextCase(prev, m.id))}
            className="min-h-[36px] rounded-lg border border-line bg-subtle px-3 text-xs font-medium text-ink hover:border-line-strong hover:bg-hover transition-colors"
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <CopyButton text={text} label="Copy result" />
        <button
          type="button"
          onClick={() => setText('')}
          disabled={!text}
          className="min-h-[34px] rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink disabled:opacity-40"
        >
          Clear
        </button>
      </div>
    </div>
  );
}

// 09. Date Difference Calculator
function DateDiffTool() {
  const today = todayIso();
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(() => addDaysToDate(today, 30));
  const [shiftDays, setShiftDays] = useState('45');

  const diff = useMemo(() => {
    try {
      return { ok: true as const, data: calculateDateDiff(start, end) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'Invalid dates.' };
    }
  }, [start, end]);

  const shifted = useMemo(() => {
    const n = Number(shiftDays);
    if (!Number.isFinite(n)) return null;
    try {
      return addDaysToDate(start, n);
    } catch {
      return null;
    }
  }, [start, shiftDays]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 text-xs">
          <span className="block font-medium text-ink">Start date</span>
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-line bg-elevated px-3 text-sm text-ink focus:border-ink focus:outline-none"
          />
        </label>
        <label className="space-y-1.5 text-xs">
          <span className="block font-medium text-ink">End date</span>
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-line bg-elevated px-3 text-sm text-ink focus:border-ink focus:outline-none"
          />
        </label>
      </div>

      {!diff.ok ? (
        <div className="rounded-lg border border-line-strong bg-subtle px-4 py-3 text-xs text-ink">
          {diff.error}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-subtle p-5">
            <div className="text-xs text-ink-subtle">
              Duration{diff.data.swapped ? ' (end date is earlier than start date)' : ''}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">
              {diff.data.years > 0 ? `${diff.data.years}y ` : ''}
              {diff.data.months > 0 ? `${diff.data.months}m ` : ''}
              {diff.data.days}d
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total days', value: diff.data.totalDays.toLocaleString() },
              { label: 'Weeks', value: `${diff.data.weeks}w ${diff.data.remainingDays}d` },
              { label: 'Weekdays (Mon–Fri)', value: diff.data.businessDays.toLocaleString() },
              { label: 'Total hours', value: diff.data.hours.toLocaleString() },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-line bg-elevated p-3.5">
                <div className="text-[11px] text-ink-subtle">{stat.label}</div>
                <div className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-line bg-elevated p-4">
        <div className="text-xs font-semibold text-ink">Add or subtract days from start date</div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <input
            type="number"
            value={shiftDays}
            onChange={(e) => setShiftDays(e.target.value)}
            aria-label="Days to add or subtract"
            className="w-24 min-h-[38px] rounded-lg border border-line bg-subtle px-3 font-mono text-sm text-ink focus:border-ink focus:outline-none"
          />
          <span className="text-xs text-ink-muted">days (use − for past)</span>
          <span className="text-ink-muted">→</span>
          <span className="font-mono text-base font-semibold text-ink tabular-nums">
            {shifted ?? '—'}
          </span>
        </div>
      </div>
    </div>
  );
}

export function UtilitiesHub() {
  const [activeTool, setActiveTool] = useState<UtilityId>('calc');
  const [filter, setFilter] = useState<CategoryFilter>('All');

  const visibleTools =
    filter === 'All' ? UTILITIES : UTILITIES.filter((t) => t.category === filter);
  const current = UTILITIES.find((t) => t.id === activeTool) ?? UTILITIES[0]!;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            Everyday Utilities
          </h1>
          <p className="mt-1 text-xs text-ink-subtle">
            11 fast tools that run completely in your browser—private, offline-ready, and zero AI API calls.
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {(['All', 'Math & Date', 'Text & Data', 'Image & QR'] as CategoryFilter[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === cat
                  ? 'border-ink bg-subtle text-ink'
                  : 'border-line bg-elevated text-ink-muted hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Tool Selector Grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {visibleTools.map((tool) => {
          const active = tool.id === activeTool;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveTool(tool.id)}
              aria-pressed={active}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-ink bg-subtle text-ink'
                  : 'border-line bg-elevated text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              <span className="font-mono text-[10px] tracking-[0.08em] text-ink-subtle tabular-nums">
                {tool.index}
              </span>
              <span className="mt-1 text-xs font-semibold text-ink">{tool.label}</span>
              <span className="mt-0.5 line-clamp-1 text-[11px] text-ink-subtle">{tool.desc}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tool Workspace */}
      <section className="rounded-xl border border-line bg-elevated p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
          <div>
            <h2 className="text-base font-semibold text-ink">{current.label}</h2>
            <p className="mt-0.5 text-xs text-ink-subtle">{current.desc}</p>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-subtle">
            Local · No AI
          </span>
        </div>

        {activeTool === 'calc' && <ScientificCalculatorTool />}
        {activeTool === 'percent' && <PercentageCalculatorTool />}
        {activeTool === 'age' && <AgeCalculatorTool />}
        {activeTool === 'word_count' && <WordCounterTool />}
        {activeTool === 'units' && <UnitConverterTool />}
        {activeTool === 'json' && <JsonFormatterTool />}
        {activeTool === 'qr' && <QrCodeGeneratorTool />}
        {activeTool === 'case' && <TextCaseConverterTool />}
        {activeTool === 'date_diff' && <DateDiffTool />}
        {activeTool === 'img_compress' && <ImageCompressTool />}
        {activeTool === 'img_convert' && <ImageConvertTool />}
      </section>
    </div>
  );
}
