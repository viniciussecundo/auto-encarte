'use client';
import { useId, useState, type KeyboardEvent } from 'react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
/** O Select não aceita opção de valor vazio: ele aparecia em branco e quebrava ao abrir. */
const EMPTY = '__vazio';
export function Choice({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <Select
        value={value || (options.some((o) => !o.value) ? EMPTY : '')}
        onValueChange={(v) => onChange(v === EMPTY ? '' : v)}
      >
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value || EMPTY}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
export function TextField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  error?: string;
}) {
  const hint = useId();
  // Campo ainda não visitado mostra a orientação, sem o vermelho de erro.
  const [touched, setTouched] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <Input
        type={type}
        value={value}
        placeholder={placeholder}
        aria-invalid={error && touched ? true : undefined}
        onBlur={() => setTouched(true)}
        aria-describedby={error ? hint : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && (
        <small id={hint} className={touched ? 'field-error' : 'field-hint'}>
          {error}
        </small>
      )}
    </label>
  );
}
/**
 * Número com limites: a pessoa digita à vontade ("1", "12", "120") e o valor só é aplicado
 * quando está dentro do permitido; fora do foco, volta para o mais próximo aceito.
 */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const parse = (s: string) => (s.trim() && Number.isFinite(Number(s)) ? Number(s) : null);
  return (
    <label className="field">
      <span>{label}</span>
      <Input
        type="number"
        min={min}
        max={max}
        step="any"
        value={draft ?? String(value)}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parse(e.target.value);
          if (n !== null && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => {
          const n = draft === null ? null : parse(draft);
          if (n !== null && (n < min || n > max)) onChange(Math.min(max, Math.max(min, n)));
          setDraft(null);
        }}
      />
    </label>
  );
}
/** Setas, Home e End entre as opções de um grupo (abas ou escolha única), como no teclado padrão. */
export function arrowNav(e: KeyboardEvent<HTMLElement>) {
  const items = [
    ...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"], [role="tab"]'),
  ].filter((x) => !(x as HTMLButtonElement).disabled);
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  const to =
    e.key === 'ArrowRight' || e.key === 'ArrowDown'
      ? (at + 1) % items.length
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? (at - 1 + items.length) % items.length
        : e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? items.length - 1
            : -1;
  if (to < 0) return;
  e.preventDefault();
  items[to].focus();
  items[to].click();
}
/**
 * Preço digitado: mostra o que a pessoa digita, grava assim que é um preço válido
 * (aceita "10", "10,5", "10,50", "R$ 10") e volta a seguir o valor salvo fora do foco.
 */
export function PriceInput({
  label,
  cents,
  onChange,
  parse,
  format,
}: {
  label: string;
  cents: number | null;
  onChange: (cents: number | null) => void;
  parse: (s: string) => number | null;
  format: (cents: number | null) => string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      value={draft ?? format(cents)}
      aria-invalid={draft !== null && draft.trim() !== '' && parse(draft) === null}
      onChange={(e) => {
        setDraft(e.target.value);
        const c = parse(e.target.value);
        if (c !== null) onChange(c);
      }}
      onBlur={() => {
        // Texto que não é preço não apaga o valor que já estava salvo.
        if (draft !== null && !draft.trim()) onChange(null);
        setDraft(null);
      }}
    />
  );
}
