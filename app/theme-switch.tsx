'use client';
import { Moon, Sun, Waves } from 'lucide-react';

export type Theme = 'light' | 'dark' | 'blue';
const themes: [Theme, string, string, typeof Sun][] = [
  ['light', 'Claro', 'Fundo claro e cores padrão', Sun],
  ['dark', 'Escuro', 'Fundo escuro neutro', Moon],
  ['blue', 'Azul escuro', 'Fundo azul escuro', Waves],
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
  showLabels = false,
}: {
  theme: Theme;
  onChange: (t: Theme) => void;
  showLabels?: boolean;
}) {
  const choose = (t: Theme) => {
    window.document.documentElement.setAttribute('data-theme', t);
    try {
      localStorage.setItem(KEY, t);
    } catch {}
    onChange(t);
  };
  return (
    <div
      className={'theme-switch' + (showLabels ? ' labeled' : '')}
      role="radiogroup"
      aria-label="Tema da interface"
    >
      {themes.map(([t, label, description, Icon]) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={theme === t}
          title={`Tema ${label.toLowerCase()}`}
          aria-label={`Tema ${label.toLowerCase()}`}
          className={theme === t ? 'active' : ''}
          onClick={() => choose(t)}
        >
          <Icon size={16} />
          {showLabels && (
            <span>
              <strong>{label}</strong>
              <small>{description}</small>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
