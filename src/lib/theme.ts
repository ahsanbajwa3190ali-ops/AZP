export type AZPAccentTheme = 'amber' | 'cyan' | 'emerald' | 'crimson' | 'cobalt';

export interface ThemeOption {
  id: AZPAccentTheme;
  label: string;
  swatchHex: string;
}

export const AZP_THEME_OPTIONS: ThemeOption[] = [
  { id: 'amber', label: 'Solar Amber', swatchHex: '#f59e0b' },
  { id: 'cyan', label: 'Electric Cyan', swatchHex: '#22d3ee' },
  { id: 'emerald', label: 'Neon Mint', swatchHex: '#34d399' },
  { id: 'crimson', label: 'Cinema Rose', swatchHex: '#fb7185' },
  { id: 'cobalt', label: 'Studio Cobalt', swatchHex: '#60a5fa' },
];

const ACCENT_STORAGE_KEY = 'azp_accent_theme';
const DARK_STORAGE_KEY = 'azp_color_mode';

export function readStoredAccentTheme(): AZPAccentTheme {
  try {
    const raw = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    if (AZP_THEME_OPTIONS.some((t) => t.id === raw)) {
      return raw as AZPAccentTheme;
    }
  } catch {
    // ignore storage restriction
  }
  return 'amber';
}

export function readStoredDarkMode(): boolean {
  try {
    const raw = window.localStorage.getItem(DARK_STORAGE_KEY);
    if (raw === 'light') return false;
    if (raw === 'dark') return true;
  } catch {
    // ignore storage restriction
  }
  return true;
}

export function applyThemeToDocument(darkMode: boolean, accent: AZPAccentTheme): void {
  const root = document.documentElement;
  root.classList.toggle('dark', darkMode);
  if (accent === 'amber') {
    root.removeAttribute('data-azp-theme');
  } else {
    root.setAttribute('data-azp-theme', accent);
  }
  try {
    window.localStorage.setItem(DARK_STORAGE_KEY, darkMode ? 'dark' : 'light');
    window.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
  } catch {
    // ignore storage restriction
  }
}
