import { useEffect, useState } from 'react';
import type { ThemeId } from '../types.ts';

export interface ThemePreset {
  id: ThemeId;
  label: string;
  swatch: string;
  borderSwatch: string;
  metaColor: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'paper',
    label: 'Light',
    swatch: '#F6F7F5',
    borderSwatch: '#28665F',
    metaColor: '#F6F7F5',
  },
  {
    id: 'midnight',
    label: 'Dark',
    swatch: '#111516',
    borderSwatch: '#6CB4AB',
    metaColor: '#111516',
  },
  {
    id: 'system',
    label: 'System',
    swatch: 'linear-gradient(135deg, #F6F7F5 50%, #111516 50%)',
    borderSwatch: '#59676C',
    metaColor: '#F6F7F5',
  },
  {
    id: 'matcha',
    label: 'Matcha',
    swatch: '#e8f0e2',
    borderSwatch: '#223b26',
    metaColor: '#f6f8f4',
  },
  {
    id: 'dusk',
    label: 'Dusk',
    swatch: '#efe7da',
    borderSwatch: '#2d2116',
    metaColor: '#f7f3ec',
  },
];

const STORAGE_KEY = 'nexora-theme';
const VALID_THEMES = new Set<ThemeId>(['paper', 'midnight', 'system', 'matcha', 'dusk']);

function readStoredTheme(): ThemeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    if (raw && VALID_THEMES.has(raw)) return raw;
  } catch {
    // localStorage unavailable
  }
  return 'paper';
}

function getResolvedTheme(theme: ThemeId): Exclude<ThemeId, 'system'> {
  if (theme !== 'system') return theme;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'midnight';
  }
  return 'paper';
}

function applyThemeToDom(theme: ThemeId) {
  const resolved = getResolvedTheme(theme);
  document.documentElement.dataset.theme = resolved;
  const preset = THEME_PRESETS.find((t) => t.id === resolved) ?? THEME_PRESETS[0];
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', preset.metaColor);
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeId>(() => readStoredTheme());

  useEffect(() => {
    applyThemeToDom(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }

    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDom('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  const cycleTheme = () => {
    setTheme((curr) => {
      const resolved = getResolvedTheme(curr);
      if (resolved === 'paper') return 'midnight';
      if (resolved === 'midnight') return 'matcha';
      if (resolved === 'matcha') return 'dusk';
      return 'paper';
    });
  };

  return { theme, setTheme, cycleTheme, presets: THEME_PRESETS };
}
