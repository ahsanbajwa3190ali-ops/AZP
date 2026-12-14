import React from 'react';
import { Moon, Palette, Sun } from 'lucide-react';
import { AZP_THEME_OPTIONS, type AZPAccentTheme } from '../lib/theme';

interface ThemeControlProps {
  darkMode: boolean;
  accentTheme: AZPAccentTheme;
  onToggleDark: () => void;
  onSelectAccent: (theme: AZPAccentTheme) => void;
}

export const ThemeControl: React.FC<ThemeControlProps> = ({
  darkMode,
  accentTheme,
  onToggleDark,
  onSelectAccent,
}) => {
  return (
    <div className="flex items-center gap-2 shrink-0">
      <div
        role="radiogroup"
        aria-label="Accent color theme"
        className="flex items-center gap-1.5 px-2.5 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
      >
        <Palette className="w-3.5 h-3.5 text-zinc-400 mr-0.5 hidden sm:block shrink-0" />
        {AZP_THEME_OPTIONS.map((opt) => {
          const active = accentTheme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${opt.label} accent color`}
              title={opt.label}
              onClick={() => onSelectAccent(opt.id)}
              className={`w-5 h-5 rounded-full transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                active ? 'scale-110 ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-zinc-900' : 'opacity-80 hover:opacity-100 hover:scale-105'
              }`}
              style={{ backgroundColor: opt.swatchHex }}
            />
          );
        })}
      </div>

      <button
        type="button"
        onClick={onToggleDark}
        aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        title={darkMode ? 'Light mode' : 'Dark mode'}
        className="min-w-[40px] min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
      >
        {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
      </button>
    </div>
  );
};
