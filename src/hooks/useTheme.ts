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
    label: 'Paper',
    swatch: '#ffffff',
    borderSwatch: '#111111',
    metaColor: '#ffffff',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    swatch: '#0c0d10',
    borderSwatch: '#e5e7eb',
    metaColor: '#0c0d10',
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
const VALID_THEMES = new Set<ThemeId>(['paper', 'midnight', 'matcha', 'dusk']);

function readStoredTheme(): ThemeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    if (raw && VALID_THEMES.has(raw)) return raw;
  } catch {
    // localStorage unavailable
  }
  return 'paper';
}

function applyThemeToDom(theme: ThemeId) {
  document.documentElement.dataset.theme = theme;
  const preset = THEME_PRESETS.find((t) => t.id === theme) ?? THEME_PRESETS[0];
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
  }, [theme]);

  const cycleTheme = () => {
    setTheme((curr) => {
      const idx = THEME_PRESETS.findIndex((t) => t.id === curr);
      return THEME_PRESETS[(idx + 1) % THEME_PRESETS.length].id;
    });
  };

  return { theme, setTheme, cycleTheme, presets: THEME_PRESETS };
}
