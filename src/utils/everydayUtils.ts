export type AngleMode = 'DEG' | 'RAD';

// --- Safe Recursive-Descent Scientific Expression Parser (zero eval / Function) ---

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'bang' }
  | { type: 'percent' };

function tokenizeMath(input: string): Token[] {
  const cleaned = input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .trim();

  const tokens: Token[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let start = i;
      let dots = 0;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i]!)) {
        if (cleaned[i] === '.') dots += 1;
        i += 1;
      }
      if (dots > 1) throw new Error('Invalid number format.');
      // Optional scientific notation like 1e-5
      if (i < cleaned.length && (cleaned[i] === 'e' || cleaned[i] === 'E')) {
        const next = cleaned[i + 1];
        const next2 = cleaned[i + 2];
        if (
          (next && /[0-9]/.test(next)) ||
          ((next === '+' || next === '-') && next2 && /[0-9]/.test(next2))
        ) {
          i += 1;
          if (cleaned[i] === '+' || cleaned[i] === '-') i += 1;
          while (i < cleaned.length && /[0-9]/.test(cleaned[i]!)) i += 1;
        }
      }
      const num = Number(cleaned.slice(start, i));
      if (!Number.isFinite(num)) throw new Error('Invalid number.');
      tokens.push({ type: 'num', value: num });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let start = i;
      while (i < cleaned.length && /[a-zA-Z0-9_]/.test(cleaned[i]!)) i += 1;
      tokens.push({ type: 'ident', value: cleaned.slice(start, i).toLowerCase() });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === '!') {
      tokens.push({ type: 'bang' });
      i += 1;
      continue;
    }
    if (ch === '%') {
      tokens.push({ type: 'percent' });
      i += 1;
      continue;
    }

    throw new Error(`Unsupported character "${ch}".`);
  }

  // Insert implicit multiplication (e.g., 2pi, 2(3+1), (2)(3), 5sqrt(4))
  const out: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const cur = tokens[idx]!;
    const prev = out[out.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        prev.type === 'bang' ||
        prev.type === 'percent' ||
        (prev.type === 'ident' &&
          (prev.value === 'pi' || prev.value === 'e' || prev.value === 'ans'));
      const curStartsValue =
        cur.type === 'num' || cur.type === 'lparen' || cur.type === 'ident';
      if (prevEndsValue && curStartsValue) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(cur);
  }

  return out;
}

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) {
    throw new Error('Factorial requires a non-negative integer.');
  }
  if (n > 170) throw new Error('Number too large for factorial.');
  let res = 1;
  for (let i = 2; i <= n; i += 1) res *= i;
  return res;
}

export function evaluateScientificExpression(
  expression: string,
  angleMode: AngleMode = 'DEG',
  lastAns = 0,
): number {
  const tokens = tokenizeMath(expression);
  if (tokens.length === 0) throw new Error('Enter an expression first.');
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const toRad = (x: number) => (angleMode === 'DEG' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angleMode === 'DEG' ? (x * 180) / Math.PI : x);

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek()?.type === 'op' && ((peek() as { value: string }).value === '+' || (peek() as { value: string }).value === '-')) {
      const op = (consume() as { value: string }).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseUnary();
    while (peek()?.type === 'op' && ((peek() as { value: string }).value === '*' || (peek() as { value: string }).value === '/')) {
      const op = (consume() as { value: string }).value;
      const right = parseUnary();
      if (op === '/') {
        if (right === 0) throw new Error('Cannot divide by zero.');
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '-') {
      consume();
      return -parseUnary();
    }
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '+') {
      consume();
      return parseUnary();
    }
    return parsePower();
  };

  const parsePower = (): number => {
    const base = parsePostfix();
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
      consume();
      const exp = parseUnary();
      const result = Math.pow(base, exp);
      if (!Number.isFinite(result)) throw new Error('Result is out of range.');
      return result;
    }
    return base;
  };

  const parsePostfix = (): number => {
    let value = parsePrimary();
    while (peek()?.type === 'bang' || peek()?.type === 'percent') {
      const tok = consume()!;
      if (tok.type === 'bang') value = factorial(value);
      else value /= 100;
    }
    return value;
  };

  const applyFunc = (name: string, arg: number): number => {
    switch (name) {
      case 'sin': return Math.sin(toRad(arg));
      case 'cos': return Math.cos(toRad(arg));
      case 'tan': return Math.tan(toRad(arg));
      case 'asin':
        if (arg < -1 || arg > 1) throw new Error('asin input must be between -1 and 1.');
        return fromRad(Math.asin(arg));
      case 'acos':
        if (arg < -1 || arg > 1) throw new Error('acos input must be between -1 and 1.');
        return fromRad(Math.acos(arg));
      case 'atan': return fromRad(Math.atan(arg));
      case 'sqrt':
        if (arg < 0) throw new Error('Square root of negative number is undefined.');
        return Math.sqrt(arg);
      case 'cbrt': return Math.cbrt(arg);
      case 'abs': return Math.abs(arg);
      case 'ln':
        if (arg <= 0) throw new Error('ln input must be greater than 0.');
        return Math.log(arg);
      case 'log':
        if (arg <= 0) throw new Error('log input must be greater than 0.');
        return Math.log10(arg);
      case 'exp': return Math.exp(arg);
      case 'floor': return Math.floor(arg);
      case 'ceil': return Math.ceil(arg);
      case 'round': return Math.round(arg);
      default:
        throw new Error(`Unknown function "${name}".`);
    }
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('Incomplete expression.');

    if (tok.type === 'num') {
      consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpression();
      if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis.');
      consume();
      return val;
    }

    if (tok.type === 'ident') {
      consume();
      if (tok.value === 'pi') return Math.PI;
      if (tok.value === 'e') return Math.E;
      if (tok.value === 'ans') return lastAns;

      if (peek()?.type === 'lparen') {
        consume();
        const arg = parseExpression();
        if (peek()?.type !== 'rparen') throw new Error(`Missing ")" for ${tok.value}().`);
        consume();
        return applyFunc(tok.value, arg);
      }
      const arg = parseUnary();
      return applyFunc(tok.value, arg);
    }

    throw new Error('Invalid expression syntax.');
  };

  const result = parseExpression();
  if (pos < tokens.length) throw new Error('Unexpected trailing input.');
  if (!Number.isFinite(result)) throw new Error('Result is undefined.');
  // Clean floating point noise like sin(180°) = 1.22e-16
  return Math.abs(result) < 1e-12 ? 0 : Number(result.toPrecision(12));
}

// --- Date & Age Utilities ---

function parseUtcDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function calendarDiff(start: Date, end: Date): { years: number; months: number; days: number } {
  let years = end.getUTCFullYear() - start.getUTCFullYear();
  let months = end.getUTCMonth() - start.getUTCMonth();
  let days = end.getUTCDate() - start.getUTCDate();

  if (days < 0) {
    months -= 1;
    const prevMonthEnd = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 0));
    days += prevMonthEnd.getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

export interface AgeResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  totalHours: number;
  bornWeekday: string;
  nextBirthdayDays: number;
  nextBirthdayWeekday: string;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function calculateAge(dobIso: string, refIso: string): AgeResult {
  const dob = parseUtcDate(dobIso);
  const ref = parseUtcDate(refIso);
  if (!dob || !ref) throw new Error('Select valid dates.');
  if (dob.getTime() > ref.getTime()) throw new Error('Date of birth must be before the target date.');

  const { years, months, days } = calendarDiff(dob, ref);
  const totalDays = Math.floor((ref.getTime() - dob.getTime()) / 86_400_000);
  const totalWeeks = Math.floor(totalDays / 7);
  const totalHours = totalDays * 24;

  // Next birthday
  let nextBday = new Date(Date.UTC(ref.getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate()));
  if (nextBday.getTime() <= ref.getTime()) {
    nextBday = new Date(Date.UTC(ref.getUTCFullYear() + 1, dob.getUTCMonth(), dob.getUTCDate()));
  }
  const nextBirthdayDays = Math.ceil((nextBday.getTime() - ref.getTime()) / 86_400_000);

  return {
    years,
    months,
    days,
    totalDays,
    totalWeeks,
    totalHours,
    bornWeekday: WEEKDAY_NAMES[dob.getUTCDay()]!,
    nextBirthdayDays,
    nextBirthdayWeekday: WEEKDAY_NAMES[nextBday.getUTCDay()]!,
  };
}

export interface DateDiffResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  weeks: number;
  remainingDays: number;
  businessDays: number;
  hours: number;
  minutes: number;
  swapped: boolean;
}

export function calculateDateDiff(startIso: string, endIso: string): DateDiffResult {
  const a = parseUtcDate(startIso);
  const b = parseUtcDate(endIso);
  if (!a || !b) throw new Error('Select valid start and end dates.');

  const swapped = a.getTime() > b.getTime();
  const start = swapped ? b : a;
  const end = swapped ? a : b;

  const { years, months, days } = calendarDiff(start, end);
  const totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);

  // Fast O(1) weekday count between start (inclusive) and end (exclusive)
  let businessDays = 0;
  if (totalDays <= 40000) {
    const fullWeeks = Math.floor(totalDays / 7);
    businessDays = fullWeeks * 5;
    const rem = totalDays % 7;
    const startDay = start.getUTCDay();
    for (let i = 0; i < rem; i += 1) {
      const wd = (startDay + i) % 7;
      if (wd !== 0 && wd !== 6) businessDays += 1;
    }
  } else {
    businessDays = Math.round((totalDays * 5) / 7);
  }

  return {
    years,
    months,
    days,
    totalDays,
    weeks: Math.floor(totalDays / 7),
    remainingDays: totalDays % 7,
    businessDays,
    hours: totalDays * 24,
    minutes: totalDays * 1440,
    swapped,
  };
}

export function addDaysToDate(dateIso: string, daysDelta: number): string {
  const dt = parseUtcDate(dateIso);
  if (!dt) throw new Error('Select a valid base date.');
  const next = new Date(dt.getTime() + Math.trunc(daysDelta) * 86_400_000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// --- Text Statistics & Case Conversion ---

export interface TextStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  readingTimeLabel: string;
  speakingTimeLabel: string;
  topWords: Array<{ word: string; count: number }>;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'are', 'was', 'were', 'from', 'have', 'has',
  'not', 'but', 'you', 'your', 'our', 'can', 'will', 'all', 'its', 'into', 'than', 'then',
  'about', 'they', 'them', 'their', 'been', 'also', 'which', 'when', 'what', 'there', 'here',
]);

function formatDurationMinutes(minutesFloat: number): string {
  if (minutesFloat <= 0) return '0 sec';
  const totalSec = Math.round(minutesFloat * 60);
  if (totalSec < 60) return `${totalSec} sec`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs === 0 ? `${mins} min` : `${mins}m ${secs}s`;
}

export function countTextStats(text: string): TextStats {
  const trimmed = text.trim();
  const wordMatches = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const words = wordMatches.length;
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s/g, '').length;
  const sentences = trimmed
    ? trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0).length
    : 0;
  const paragraphs = trimmed
    ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
    : 0;
  const lines = text.length === 0 ? 0 : text.split(/\r?\n/).length;

  const freq = new Map<string, number>();
  for (const raw of wordMatches) {
    const clean = raw.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
    if (clean.length >= 3 && !STOP_WORDS.has(clean)) {
      freq.set(clean, (freq.get(clean) ?? 0) + 1);
    }
  }
  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word, count]) => ({ word, count }));

  return {
    words,
    characters,
    charactersNoSpaces,
    sentences,
    paragraphs,
    lines,
    readingTimeLabel: formatDurationMinutes(words / 200),
    speakingTimeLabel: formatDurationMinutes(words / 130),
    topWords,
  };
}

export type TextCaseMode =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'camel'
  | 'pascal'
  | 'snake'
  | 'kebab'
  | 'constant'
  | 'alternating'
  | 'clean_spaces';

function splitWordsForIdentifier(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, '').toLowerCase())
    .filter(Boolean);
}

export function convertTextCase(text: string, mode: TextCaseMode): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text
        .toLowerCase()
        .replace(/\b([a-z])/g, (ch) => ch.toUpperCase());
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, (m) => m.toUpperCase());
    case 'camel': {
      const words = splitWordsForIdentifier(text);
      return words
        .map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
        .join('');
    }
    case 'pascal':
      return splitWordsForIdentifier(text)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join('');
    case 'snake':
      return splitWordsForIdentifier(text).join('_');
    case 'kebab':
      return splitWordsForIdentifier(text).join('-');
    case 'constant':
      return splitWordsForIdentifier(text).join('_').toUpperCase();
    case 'alternating': {
      let toggle = false;
      return [...text]
        .map((ch) => {
          if (/[a-zA-Z]/.test(ch)) {
            const out = toggle ? ch.toUpperCase() : ch.toLowerCase();
            toggle = !toggle;
            return out;
          }
          return ch;
        })
        .join('');
    }
    case 'clean_spaces':
      return text
        .split('\n')
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
  }
}

// --- Unit Converter ---

export interface UnitSpec {
  id: string;
  label: string;
  factorToBase: number;
}

export interface UnitCategory {
  id: string;
  label: string;
  units: UnitSpec[];
}

export const UNIT_CATEGORIES: UnitCategory[] = [
  {
    id: 'length',
    label: 'Length',
    units: [
      { id: 'mm', label: 'Millimeter (mm)', factorToBase: 0.001 },
      { id: 'cm', label: 'Centimeter (cm)', factorToBase: 0.01 },
      { id: 'm', label: 'Meter (m)', factorToBase: 1 },
      { id: 'km', label: 'Kilometer (km)', factorToBase: 1000 },
      { id: 'in', label: 'Inch (in)', factorToBase: 0.0254 },
      { id: 'ft', label: 'Foot (ft)', factorToBase: 0.3048 },
      { id: 'yd', label: 'Yard (yd)', factorToBase: 0.9144 },
      { id: 'mi', label: 'Mile (mi)', factorToBase: 1609.344 },
    ],
  },
  {
    id: 'weight',
    label: 'Weight',
    units: [
      { id: 'mg', label: 'Milligram (mg)', factorToBase: 0.000001 },
      { id: 'g', label: 'Gram (g)', factorToBase: 0.001 },
      { id: 'kg', label: 'Kilogram (kg)', factorToBase: 1 },
      { id: 't', label: 'Metric ton (t)', factorToBase: 1000 },
      { id: 'oz', label: 'Ounce (oz)', factorToBase: 0.028349523125 },
      { id: 'lb', label: 'Pound (lb)', factorToBase: 0.45359237 },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    units: [
      { id: 'c', label: 'Celsius (°C)', factorToBase: 1 },
      { id: 'f', label: 'Fahrenheit (°F)', factorToBase: 1 },
      { id: 'k', label: 'Kelvin (K)', factorToBase: 1 },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    units: [
      { id: 'ml', label: 'Milliliter (mL)', factorToBase: 0.001 },
      { id: 'l', label: 'Liter (L)', factorToBase: 1 },
      { id: 'm3', label: 'Cubic meter (m³)', factorToBase: 1000 },
      { id: 'tsp', label: 'Teaspoon (US)', factorToBase: 0.00492892 },
      { id: 'tbsp', label: 'Tablespoon (US)', factorToBase: 0.0147868 },
      { id: 'cup', label: 'Cup (US)', factorToBase: 0.236588 },
      { id: 'gal', label: 'Gallon (US)', factorToBase: 3.78541 },
    ],
  },
  {
    id: 'area',
    label: 'Area',
    units: [
      { id: 'cm2', label: 'Square cm (cm²)', factorToBase: 0.0001 },
      { id: 'm2', label: 'Square meter (m²)', factorToBase: 1 },
      { id: 'km2', label: 'Square km (km²)', factorToBase: 1_000_000 },
      { id: 'sqft', label: 'Square foot (ft²)', factorToBase: 0.092903 },
      { id: 'acre', label: 'Acre', factorToBase: 4046.8564 },
      { id: 'ha', label: 'Hectare (ha)', factorToBase: 10_000 },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    units: [
      { id: 'mps', label: 'Meter/sec (m/s)', factorToBase: 1 },
      { id: 'kmh', label: 'Kilometer/hr (km/h)', factorToBase: 1000 / 3600 },
      { id: 'mph', label: 'Mile/hr (mph)', factorToBase: 1609.344 / 3600 },
      { id: 'knot', label: 'Knot', factorToBase: 1852 / 3600 },
    ],
  },
  {
    id: 'time',
    label: 'Time',
    units: [
      { id: 'ms', label: 'Millisecond (ms)', factorToBase: 0.001 },
      { id: 's', label: 'Second (s)', factorToBase: 1 },
      { id: 'min', label: 'Minute (min)', factorToBase: 60 },
      { id: 'hr', label: 'Hour (h)', factorToBase: 3600 },
      { id: 'day', label: 'Day (d)', factorToBase: 86_400 },
      { id: 'wk', label: 'Week (wk)', factorToBase: 604_800 },
    ],
  },
  {
    id: 'data',
    label: 'Data',
    units: [
      { id: 'b', label: 'Byte (B)', factorToBase: 1 },
      { id: 'kb', label: 'Kilobyte (KB)', factorToBase: 1024 },
      { id: 'mb', label: 'Megabyte (MB)', factorToBase: 1024 ** 2 },
      { id: 'gb', label: 'Gigabyte (GB)', factorToBase: 1024 ** 3 },
      { id: 'tb', label: 'Terabyte (TB)', factorToBase: 1024 ** 4 },
    ],
  },
];

export function convertUnit(
  categoryId: string,
  fromId: string,
  toId: string,
  value: number,
): number {
  if (!Number.isFinite(value)) return NaN;
  if (fromId === toId) return value;

  if (categoryId === 'temperature') {
    let celsius = value;
    if (fromId === 'f') celsius = ((value - 32) * 5) / 9;
    else if (fromId === 'k') celsius = value - 273.15;

    if (toId === 'c') return celsius;
    if (toId === 'f') return (celsius * 9) / 5 + 32;
    return celsius + 273.15;
  }

  const category = UNIT_CATEGORIES.find((c) => c.id === categoryId);
  const from = category?.units.find((u) => u.id === fromId);
  const to = category?.units.find((u) => u.id === toId);
  if (!from || !to) return NaN;

  const baseValue = value * from.factorToBase;
  return baseValue / to.factorToBase;
}

// --- JSON Formatter ---

function sortJsonKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortJsonKeysDeep);
  if (val && typeof val === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      sorted[key] = sortJsonKeysDeep((val as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return val;
}

export function formatJsonText(
  raw: string,
  mode: 'pretty' | 'minify' | 'sort_keys',
  indent: 2 | 4 = 2,
): { ok: true; output: string; keysCount: number } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'Paste JSON text to format or validate.' };

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    const target = mode === 'sort_keys' ? sortJsonKeysDeep(parsed) : parsed;
    const output =
      mode === 'minify' ? JSON.stringify(target) : JSON.stringify(target, null, indent);
    const keysCount =
      parsed && typeof parsed === 'object'
        ? Array.isArray(parsed)
          ? parsed.length
          : Object.keys(parsed as Record<string, unknown>).length
        : 1;
    return { ok: true, output, keysCount };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
