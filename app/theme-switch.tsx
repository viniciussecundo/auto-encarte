'use client';
import { Moon, Sun, Waves } from 'lucide-react';

export type Theme = 'light' | 'dark' | 'blue';
const themes: [Theme, string, typeof Sun][] = [
  ['light', 'Tema claro', Sun],
  ['dark', 'Tema escuro', Moon],
  ['blue', 'Tema azul escuro', Waves],
];
const KEY = 'auto-encarte-tema';

/** Lê o tema salvo neste navegador; o padrão é o claro. */
export function savedTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'dark' || t === 'blue' ? t : 'light';
  } catch {
    return 'light';
  }
}

/** Troca entre os temas claro, escuro e azul escuro. A escolha fica salva no navegador. */
export default function ThemeSwitch({
  theme,
  onChange,
}: {
  theme: Theme;
  onChange: (t: Theme) => void;
}) {
  const choose = (t: Theme) => {
    window.document.documentElement.setAttribute('data-theme', t);
    try {
      localStorage.setItem(KEY, t);
    } catch {}
    onChange(t);
  };
  return (
    <div className="theme-switch" role="radiogroup" aria-label="Tema">
      {themes.map(([t, label, Icon]) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={theme === t}
          title={label}
          aria-label={label}
          className={theme === t ? 'active' : ''}
          onClick={() => choose(t)}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}
