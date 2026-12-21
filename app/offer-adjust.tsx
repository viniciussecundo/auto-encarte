'use client';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { arrowNav } from './fields';
import { Input } from '@/components/ui/input';
import {
  ADJUST_MAX,
  ADJUST_MIN,
  COPIES_MAX,
  OFFSET_MAX,
  cleanAdjust,
  fullAdjust,
  type Offer,
  type OfferAdjust,
} from '@/lib/encarte';

const parts = [
  ['image', 'Foto'],
  ['name', 'Nome'],
  ['price', 'Preço'],
] as const;

/** Ajuste de tamanho de um único produto na montagem (não altera o molde). */
export default function OfferAdjustPanel({
  offer,
  number,
  onChange,
  onClose,
  photos,
  style,
}: {
  offer: Offer;
  number: number;
  onChange: (adjust: OfferAdjust | undefined) => void;
  onClose: () => void;
  /** Ações de foto (enviar, colar, copiar) do produto em destaque. */
  photos?: ReactNode;
  /** Edição do texto, preço, cores, destaque e selo (fica no topo). */
  style?: ReactNode;
}) {
  const size = fullAdjust(offer);
  // Tudo no padrão equivale a não ter ajuste: não guarda dado à toa.
  const set = (key: keyof OfferAdjust, value: number) =>
    onChange(cleanAdjust({ ...size, [key]: value }));
  return (
    <div className="offer-adjust" role="group" aria-label={'Ajustes do produto ' + number}>
      <div className="offer-adjust-head">
        <strong>
          {number}. {offer.description || 'Produto sem nome'}
        </strong>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Fechar
        </Button>
      </div>
      {style}
      <details className="offer-adjust-sizes">
        <summary>Tamanhos e posição</summary>
        {parts.map(([key, label]) => (
          <label key={key} className="offer-adjust-row">
            <span>{label}</span>
            <Input
              type="range"
              min={ADJUST_MIN * 100}
              max={ADJUST_MAX * 100}
              step={5}
              value={Math.round(size[key] * 100)}
              onChange={(e) => set(key, Number(e.target.value) / 100)}
            />
            <output>{Math.round(size[key] * 100)}%</output>
          </label>
        ))}
        {(
          [
            ['imageX', 'Foto ↔'],
            ['imageY', 'Foto ↕'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="offer-adjust-row">
            <span>{label}</span>
            <Input
              type="range"
              min={-OFFSET_MAX * 100}
              max={OFFSET_MAX * 100}
              step={1}
              value={Math.round(size[key] * 100)}
              onChange={(e) => set(key, Number(e.target.value) / 100)}
            />
            <output>{Math.round(size[key] * 100)}</output>
          </label>
        ))}
        <div className="offer-adjust-row">
          <span>Cópias</span>
          <div
            className="offer-adjust-copies"
            role="radiogroup"
            onKeyDown={arrowNav}
            aria-label="Cópias da foto"
          >
            {Array.from({ length: COPIES_MAX }, (_, i) => i + 1).map((n) => (
              <Button
                key={n}
                size="sm"
                role="radio"
                aria-checked={size.copies === n}
                tabIndex={size.copies === n ? 0 : -1}
                variant={size.copies === n ? 'secondary' : 'outline'}
                onClick={() => set('copies', n)}
              >
                {n}×
              </Button>
            ))}
          </div>
        </div>
      </details>
      <div className="offer-adjust-foot">
        <span className="small">Vale só para este produto neste encarte.</span>
        <Button
          variant="outline"
          size="sm"
          disabled={!offer.adjust}
          onClick={() => onChange(undefined)}
        >
          Restaurar padrão
        </Button>
      </div>
      {photos}
    </div>
  );
}
