import { Fragment, type ReactNode } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-markup';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-sql';

const LANG_ALIASES: Record<string, string> = {
  py: 'python',
  python: 'python',
  python3: 'python',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  java: 'java',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  javascript: 'javascript',
  ts: 'javascript',
  typescript: 'javascript',
  html: 'markup',
  htm: 'markup',
  xml: 'markup',
  svg: 'markup',
  markup: 'markup',
  html_css: 'markup',
  'html & css': 'markup',
  css: 'css',
  sql: 'sql',
  mysql: 'sql',
  postgres: 'sql',
  postgresql: 'sql',
  sqlite: 'sql',
};

export function resolvePrismLanguage(raw?: string): string | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase().replace(/^language-/, '');
  const mapped = LANG_ALIASES[key];
  if (mapped && Prism.languages[mapped]) return mapped;
  if (Prism.languages[key]) return key;
  return null;
}

function renderTokenStream(
  tokens: Array<string | Prism.Token>,
  keyPrefix: string,
): ReactNode[] {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (typeof token === 'string') {
      return <Fragment key={key}>{token}</Fragment>;
    }

    const aliasClass = Array.isArray(token.alias)
      ? token.alias.map((a) => `tok-${a}`).join(' ')
      : token.alias
        ? `tok-${token.alias}`
        : '';
    const className = `tok tok-${token.type}${aliasClass ? ` ${aliasClass}` : ''}`;

    if (typeof token.content === 'string') {
      return (
        <span key={key} className={className}>
          {token.content}
        </span>
      );
    }

    if (Array.isArray(token.content)) {
      return (
        <span key={key} className={className}>
          {renderTokenStream(token.content, key)}
        </span>
      );
    }

    return (
      <span key={key} className={className}>
        {renderTokenStream([token.content], key)}
      </span>
    );
  });
}

export function HighlightedCode({
  code,
  language,
  trailingNewline = false,
}: {
  code: string;
  language?: string;
  trailingNewline?: boolean;
}) {
  const normalizedLang = resolvePrismLanguage(language);
  const displayCode = trailingNewline ? `${code}\n` : code;

  if (!normalizedLang || !Prism.languages[normalizedLang]) {
    return <>{displayCode}</>;
  }

  const tokens = Prism.tokenize(displayCode, Prism.languages[normalizedLang]);
  return <>{renderTokenStream(tokens, 't')}</>;
}
