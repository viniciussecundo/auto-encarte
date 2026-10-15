'use client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ADJUST_MAX, ADJUST_MIN, adjustment, type Offer, type OfferAdjust } from '@/lib/encarte';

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
}: {
  offer: Offer;
  number: number;
  onChange: (adjust: OfferAdjust | undefined) => void;
  onClose: () => void;
}) {
  const size = adjustment(offer);
  const set = (key: keyof OfferAdjust, value: number) => {
    const next = { ...size, [key]: value };
    // Tudo em 100% equivale a não ter ajuste: não guarda dado à toa.
    onChange(Object.values(next).every((v) => v === 1) ? undefined : next);
  };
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
      <div className="offer-adjust-foot">
        <span className="small">Vale só para este produto neste encarte.</span>
        <Button
          variant="outline"
          size="sm"
          disabled={!offer.adjust}
          onClick={() => onChange(undefined)}
        >
          Restaurar tamanho
        </Button>
      </div>
    </div>
  );
}
