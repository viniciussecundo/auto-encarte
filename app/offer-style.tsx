'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  BADGE_PRESETS,
  HIGHLIGHT_LABELS,
  parseTypedPrice,
  type Badge,
  type Offer,
  type OfferBadge,
} from '@/lib/encarte';

const money = (c: number | null) =>
  c === null ? '' : (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

/**
 * Edição direta da oferta clicada na prévia: texto, preço, cores, destaque e selo.
 * Vale só para esta oferta neste encarte.
 */
export default function OfferStyle({
  offer,
  canSpan,
  defaults,
  badges,
  onPatch,
  onHighlight,
  onUploadBadge,
}: {
  offer: Offer;
  /** O espaço ao lado está livre na mesma linha: o destaque ocupa os dois. */
  canSpan: boolean;
  /** Cores que valem hoje (espaço e molde), para o seletor começar nelas. */
  defaults: { text: string; priceBg: string; priceText: string };
  badges: Badge[];
  onPatch: (patch: Partial<Offer>) => void;
  onHighlight: (h: Offer['highlight']) => void;
  onUploadBadge: (file: File) => Promise<Badge | null>;
}) {
  // O painel é recriado a cada oferta (key), então o preço digitado começa no dela.
  const [price, setPrice] = useState(money(offer.cents));
  // Compacto: cada parte só abre quando pedida, para não tapar o encarte.
  const [open, setOpen] = useState<'' | 'texto' | 'cores' | 'destaque' | 'selo'>('');
  const color = (k: 'text' | 'priceBg' | 'priceText', v: string | undefined) => {
    const next = { ...offer.colors, [k]: v };
    if (!v) delete next[k];
    onPatch({ colors: Object.keys(next).length ? next : undefined });
  };
  const badge = (b: OfferBadge | undefined) => onPatch({ badge: b });
  const all: OfferBadge[] = [...BADGE_PRESETS, ...badges];
  return (
    <div className="offer-style">
      <div className="offer-style-tabs" role="group" aria-label="Editar oferta">
        {(
          [
            ['texto', 'Texto e preço'],
            ['cores', 'Cores'],
            ['destaque', offer.highlight ? 'Destaque ✓' : 'Destaque'],
            ['selo', offer.badge ? 'Selo ✓' : 'Selo'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-expanded={open === k}
            className={open === k ? 'on' : ''}
            onClick={() => setOpen(open === k ? '' : k)}
          >
            {label}
          </button>
        ))}
      </div>
      {open === 'texto' && (
        <>
          <label className="field">
            <span>Nome</span>
            <Input
              value={offer.description}
              onChange={(e) => onPatch({ description: e.target.value })}
            />
          </label>
          <div className="offer-style-row">
            <label className="field">
              <span>Preço</span>
              <Input
                inputMode="decimal"
                value={price}
                onChange={(e) => {
                  setPrice(e.target.value);
                  const c = parseTypedPrice(e.target.value);
                  if (c !== null && c > 0) onPatch({ cents: c });
                }}
              />
            </label>
            <label className="field">
              <span>Unidade</span>
              <Input
                value={offer.unit}
                maxLength={25}
                onChange={(e) => onPatch({ unit: e.target.value.toUpperCase() })}
              />
            </label>
          </div>
        </>
      )}
      {open === 'cores' && (
        <>
          <div className="offer-style-row colors">
            {(
              [
                ['text', 'Texto'],
                ['priceBg', 'Fundo do preço'],
                ['priceText', 'Número do preço'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="field">
                <span>{label}</span>
                <span className="color-pick">
                  <input
                    type="color"
                    aria-label={label}
                    value={offer.colors?.[k] ?? defaults[k]}
                    onChange={(e) => color(k, e.target.value)}
                  />
                  {offer.colors?.[k] && (
                    <button
                      type="button"
                      className="link"
                      aria-label={'Voltar ' + label.toLowerCase() + ' para a cor padrão'}
                      onClick={() => color(k, undefined)}
                    >
                      padrão
                    </button>
                  )}
                </span>
              </label>
            ))}
          </div>
        </>
      )}
      {open === 'destaque' && (
        <>
          <div className="offer-style-block">
            <strong>Destaque</strong>
            <div className="chip-row">
              <Button
                size="sm"
                variant={!offer.highlight ? 'secondary' : 'outline'}
                aria-pressed={!offer.highlight}
                onClick={() => onHighlight(undefined)}
              >
                Sem destaque
              </Button>
              {HIGHLIGHT_LABELS.map((label) => (
                <Button
                  key={label}
                  size="sm"
                  variant={offer.highlight?.label === label ? 'secondary' : 'outline'}
                  aria-pressed={offer.highlight?.label === label}
                  onClick={() => onHighlight({ ...offer.highlight, label })}
                >
                  {label}
                </Button>
              ))}
            </div>
            {offer.highlight && (
              <div className="offer-style-row">
                <label className="field">
                  <span>Texto da faixa</span>
                  <Input
                    value={offer.highlight.label}
                    maxLength={30}
                    onChange={(e) => onHighlight({ ...offer.highlight!, label: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Cor da faixa</span>
                  <input
                    type="color"
                    value={offer.highlight.color ?? '#e30613'}
                    onChange={(e) => onHighlight({ ...offer.highlight!, color: e.target.value })}
                  />
                </label>
              </div>
            )}
            <p className="small">
              {canSpan || offer.highlight
                ? 'Ocupa também o espaço ao lado, com o preço maior. As ofertas seguintes andam uma casa.'
                : 'No fim da linha: o destaque fica no próprio espaço, com o preço maior.'}
            </p>
          </div>
        </>
      )}
      {open === 'selo' && (
        <>
          <div className="offer-style-block">
            <strong>Selo</strong>
            <div className="badge-grid">
              <button
                type="button"
                className={'badge-pick' + (!offer.badge ? ' on' : '')}
                aria-pressed={!offer.badge}
                onClick={() => badge(undefined)}
              >
                Sem selo
              </button>
              {all.map((b, i) => (
                <button
                  key={i}
                  type="button"
                  className={'badge-pick' + (offer.badge?.name === b.name ? ' on' : '')}
                  aria-pressed={offer.badge?.name === b.name}
                  style={
                    b.asset
                      ? undefined
                      : {
                          background: b.color,
                          color: b.textColor,
                          borderRadius: b.shape === 'faixa' ? 6 : 999,
                        }
                  }
                  onClick={() =>
                    badge({
                      name: b.name,
                      text: b.text,
                      shape: b.shape,
                      color: b.color,
                      textColor: b.textColor,
                      asset: b.asset,
                      corner: offer.badge?.corner,
                      s: offer.badge?.s,
                    })
                  }
                  title={b.name}
                >
                  {b.asset ? (
                    <img
                      loading="lazy"
                      decoding="async"
                      src={'/api/assets/' + b.asset.id}
                      alt={b.name}
                    />
                  ) : (
                    (b.text || b.name).replace('\n', ' ')
                  )}
                </button>
              ))}
              <label className="badge-pick upload">
                + Enviar selo
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/svg+xml"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    const b = await onUploadBadge(f);
                    if (b) badge({ name: b.name, asset: b.asset });
                  }}
                />
              </label>
            </div>
            {offer.badge && (
              <>
                {!offer.badge.asset && (
                  <label className="field">
                    <span>Texto do selo</span>
                    <Input
                      value={offer.badge.text ?? ''}
                      maxLength={60}
                      onChange={(e) => badge({ ...offer.badge!, text: e.target.value })}
                    />
                  </label>
                )}
                <div className="offer-style-row">
                  <label className="field">
                    <span>Tamanho do selo: {Math.round((offer.badge.s ?? 1) * 100)}%</span>
                    <Input
                      type="range"
                      min={40}
                      max={200}
                      step={5}
                      value={Math.round((offer.badge.s ?? 1) * 100)}
                      onChange={(e) => badge({ ...offer.badge!, s: Number(e.target.value) / 100 })}
                    />
                  </label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      badge({ ...offer.badge!, corner: offer.badge!.corner === 'tl' ? 'tr' : 'tl' })
                    }
                  >
                    Mudar de lado
                  </Button>
                </div>
              </>
            )}
            <p className="small">
              Selos só entram quando você escolhe. Envie PNG com fundo transparente para o seu
              próprio estilo.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
