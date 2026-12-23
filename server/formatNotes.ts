/**
 * Converts common raw LaTeX notation into clean, plain-text symbols that read
 * like handwritten notebook notes, while leaving fenced code blocks and inline
 * code spans completely untouched.
 */

const SYMBOL_MAP: Array<[RegExp, string]> = [
  [/\\(?:times|ast)\b/g, '×'],
  [/\\(?:cdot|bullet)\b/g, '·'],
  [/\\div\b/g, '÷'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\(?:leq|le)\b/g, '≤'],
  [/\\(?:geq|ge)\b/g, '≥'],
  [/\\(?:neq|ne)\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\equiv\b/g, '≡'],
  [/\\propto\b/g, '∝'],
  [/\\infty\b/g, '∞'],
  [/\\(?:to|rightarrow)\b/g, '→'],
  [/\\leftarrow\b/g, '←'],
  [/\\leftrightarrow\b/g, '↔'],
  [/\\Rightarrow\b/g, '⇒'],
  [/\\Leftarrow\b/g, '⇐'],
  [/\\Leftrightarrow\b/g, '⇔'],
  [/\\therefore\b/g, '∴'],
  [/\\because\b/g, '∵'],
  [/\\sum\b/g, 'Σ'],
  [/\\prod\b/g, 'Π'],
  [/\\int\b/g, '∫'],
  [/\\partial\b/g, '∂'],
  [/\\nabla\b/g, '∇'],
  [/\\in\b/g, '∈'],
  [/\\notin\b/g, '∉'],
  [/\\subset\b/g, '⊂'],
  [/\\subseteq\b/g, '⊆'],
  [/\\cup\b/g, '∪'],
  [/\\cap\b/g, '∩'],
  [/\\emptyset\b/g, '∅'],
  [/\\forall\b/g, '∀'],
  [/\\exists\b/g, '∃'],
  [/\\degree\b|\^\{\\circ\}|\^\\circ/g, '°'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\Gamma\b/g, 'Γ'],
  [/\\delta\b/g, 'δ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\epsilon\b|\\varepsilon\b/g, 'ε'],
  [/\\theta\b/g, 'θ'],
  [/\\Theta\b/g, 'Θ'],
  [/\\lambda\b/g, 'λ'],
  [/\\Lambda\b/g, 'Λ'],
  [/\\mu\b/g, 'μ'],
  [/\\pi\b/g, 'π'],
  [/\\rho\b/g, 'ρ'],
  [/\\sigma\b/g, 'σ'],
  [/\\Sigma\b/g, 'Σ'],
  [/\\tau\b/g, 'τ'],
  [/\\phi\b|\\varphi\b/g, 'φ'],
  [/\\omega\b/g, 'ω'],
  [/\\Omega\b/g, 'Ω'],
  [/\\ldots|\\cdots|\\dots/g, '...'],
  [/\\quad|\\qquad|\\,|\\;|\\:|\\!/g, ' '],
  [/\\left|\\right/g, ''],
  [/\\aligned|\\begin\{aligned\}|\\end\{aligned\}|\\begin\{align\*?\}|\\end\{align\*?\}/g, ''],
  [/\\begin\{equation\*?\}|\\end\{equation\*?\}/g, ''],
  [/\\&/g, '&'],
];

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  n: 'ⁿ',
};

const SUBSCRIPTS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
};

function hasBalancedOuterParens(expr: string): boolean {
  if (!expr.startsWith('(') || !expr.endsWith(')')) return false;
  let depth = 0;
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === '(') depth++;
    else if (expr[i] === ')') depth--;
    if (depth === 0 && i < expr.length - 1) return false;
  }
  return depth === 0;
}

function needsParens(expr: string): boolean {
  const t = expr.trim();
  if (!t) return false;
  if (/^[a-zA-Z0-9.]+$/.test(t)) return false;
  if (hasBalancedOuterParens(t)) return false;
  return /[\s+\-*/×÷]/.test(t);
}

function replaceFractions(text: string): string {
  // Handle nested simple \frac{a}{b} up to 3 passes
  let out = text;
  const fracRe = /\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g;
  for (let i = 0; i < 3; i++) {
    const next = out.replace(fracRe, (_m, num: string, den: string) => {
      const n = needsParens(num) ? `(${num.trim()})` : num.trim();
      const d = needsParens(den) ? `(${den.trim()})` : den.trim();
      return `${n} / ${d}`;
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

function replaceRoots(text: string): string {
  return text
    .replace(/\\sqrt\[([^\]]+)\]\s*\{([^{}]*)\}/g, (_m, idx: string, val: string) => {
      return `(${val.trim()})^(1/${idx.trim()})`;
    })
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, (_m, val: string) => {
      const trimmed = val.trim();
      return needsParens(trimmed) ? `√(${trimmed})` : `√${trimmed}`;
    });
}

function replaceTextWrappers(text: string): string {
  let out = text;
  const wrapperRe = /\\(?:text|textrm|textbf|mathbf|mathrm|mathit|operatorname)\s*\{([^{}]*)\}/g;
  for (let i = 0; i < 2; i++) {
    const next = out.replace(wrapperRe, '$1');
    if (next === out) break;
    out = next;
  }
  return out;
}

function convertPowersAndSubscripts(text: string): string {
  return text
    .replace(/\^\{([0-9+\-n]+)\}/g, (_m, exp: string) =>
      exp
        .split('')
        .map((c) => SUPERSCRIPTS[c] ?? c)
        .join(''),
    )
    .replace(/\^([0-9n])\b/g, (_m, exp: string) => SUPERSCRIPTS[exp] ?? `^${exp}`)
    .replace(/_\{([0-9]+)\}/g, (_m, sub: string) =>
      sub
        .split('')
        .map((c) => SUBSCRIPTS[c] ?? c)
        .join(''),
    );
}

function cleanMathSegment(segment: string): string {
  let out = segment;
  // Unwrap display/inline LaTeX delimiters while keeping line structure
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner: string) => `\n${inner.trim()}\n`);
  out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `\n${inner.trim()}\n`);
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => inner.trim());
  // Only strip single $...$ math delimiters when they look like math (no currency like "$5 to $10")
  out = out.replace(/\$([^$\n]{1,180})\$/g, (match, inner: string) => {
    const trimmed = inner.trim();
    if (!trimmed) return match;
    if (/^\s|\s$/.test(inner) && !/[=^_\\]/.test(trimmed)) {
      return match;
    }
    if (/^\d[\d,.]*(\s|$)/.test(trimmed) && !/[=+\-*/^_\\]/.test(trimmed)) {
      return match;
    }
    return trimmed;
  });

  // Strip alignment '&' markers only inside align/aligned LaTeX blocks so prose like "R&D" stays intact
  out = out.replace(
    /\\begin\{(?:aligned|align\*?)\}([\s\S]*?)\\end\{(?:aligned|align\*?)\}/g,
    (_m, body: string) =>
      body
        .replace(/[ \t]*&[ \t]*([=<>≤≥≠≈])/g, ' $1')
        .replace(/[ \t]*&[ \t]*/g, ' '),
  );

  out = replaceTextWrappers(out);
  for (let i = 0; i < 3; i++) {
    const prev = out;
    out = replaceRoots(out);
    out = replaceFractions(out);
    if (out === prev) break;
  }
  for (const [pattern, replacement] of SYMBOL_MAP) {
    out = out.replace(pattern, replacement);
  }
  // Replace stray HTML line breaks outside code blocks with real newlines
  out = out.replace(/<br\s*\/?>/gi, '\n');
  // Remove LaTeX line break markers inside math and trim leftover spaces around newlines
  out = out.replace(/\\\\/g, '\n');
  out = convertPowersAndSubscripts(out);
  out = out.replace(/[ \t]*\n[ \t]*/g, '\n');
  // Collapse redundant spaces created by delimiter cleanup without flattening newlines
  out = out.replace(/[ \t]{2,}/g, ' ');
  out = out.replace(/\n{3,}/g, '\n\n');
  return out;
}

export function formatForHandwrittenNotes(markdown: string): string {
  if (!markdown) return markdown;

  // Split around fenced code blocks (```...```) and inline code (`...`)
  // so code examples are never modified.
  const tokenRe = /(```[\s\S]*?```|`[^`\n]+`)/g;
  return markdown
    .split(tokenRe)
    .map((part) => {
      if (part.startsWith('```') || part.startsWith('`')) {
        return part;
      }
      return cleanMathSegment(part);
    })
    .join('')
    .trim();
}
