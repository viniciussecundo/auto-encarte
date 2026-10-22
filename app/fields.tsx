'use client';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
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
  return (
    <label className="field">
      <span>{label}</span>
      <Input
        type={type}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <small className="field-error">{error}</small>}
    </label>
  );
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
        if (draft !== null) onChange(draft.trim() ? parse(draft) : null);
        setDraft(null);
      }}
    />
  );
}
