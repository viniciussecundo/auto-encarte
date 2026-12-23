'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  catalogStatus,
  catalogDifferences,
  suggest,
  price,
  type Offer,
  type Product,
} from '@/lib/encarte';

export default function CatalogReview({
  offers,
  products,
  busy,
  onCreate,
  onChoose,
  onSearch,
  onRemember,
  onSave,
  onContinue,
}: {
  offers: Offer[];
  products: Product[];
  busy: boolean;
  onCreate: (id: string, p?: Product) => void;
  onChoose: (id: string, p: Product) => void;
  onSearch: (id: string) => void;
  onRemember: (id: string) => void;
  onSave: () => void;
  onContinue: () => void;
}) {
  const [filter, setFilter] = useState('all');
  const groups = [
    { id: 'found', label: 'Encontrados' },
    { id: 'review', label: 'Conferir' },
    { id: 'missing', label: 'Não encontrados' },
  ];
  // Sugestões calculadas uma vez por lista/catálogo, não a cada tecla ou clique.
  const rows = useMemo(
    () =>
      offers.map((o, index) => ({
        o,
        index,
        status: catalogStatus(o, products),
        candidates: suggest(o, products),
      })),
    [offers, products],
  );
  const visible = rows.filter((r) => filter === 'all' || r.status === filter);
  // Em lote, só a correspondência exata única e com imagem: sem ambiguidade de produto.
  const exact = rows.flatMap(({ o, status, candidates }) => {
    const matches = status === 'found' ? [] : candidates.filter((c) => c.exact);
    const c = matches.length === 1 ? matches[0] : undefined;
    return c?.product.assets.length ? [{ id: o.id, product: c.product }] : [];
  });
  const [active, setActive] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const activeId =
    visible.find((r) => r.o.id === active)?.o.id ??
    visible.find((r) => r.status !== 'found')?.o.id ??
    visible[0]?.o.id;
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      busy ||
      t.closest('input, textarea, select, [contenteditable], [role="dialog"]') ||
      document.querySelector('[role="dialog"]')
    )
      return;
    if (e.key === 'Enter' && t.closest('button, a')) return;
    const at = visible.findIndex((r) => r.o.id === activeId);
    const row = visible[at];
    const move = (step: number) => {
      const next = visible[Math.min(visible.length - 1, Math.max(0, at + step))];
      if (next) setActive(next.o.id);
    };
    const nextPending = () => {
      const next = visible.slice(at + 1).find((r) => r.status !== 'found');
      if (next) setActive(next.o.id);
    };
    const key = e.key.toLowerCase();
    if (key === 'j' || e.key === 'ArrowDown') move(1);
    else if (key === 'k' || e.key === 'ArrowUp') move(-1);
    else if (row && e.key === 'Enter' && row.status !== 'found') {
      // Só a melhor sugestão, e só se for exata ou forte: o atalho não deve confirmar um
      // palpite fraco (ex.: "Coca cola 2lts" -> "Feijão 2kg" só pelo "2").
      const c = row.candidates[0];
      if (!c?.product.assets.length || (!c.exact && c.score < 0.5)) return;
      onChoose(row.o.id, c.product);
      nextPending();
    } else if (row && key === 'n') onCreate(row.o.id);
    else if (row && key === 'b') onSearch(row.o.id);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    keys.current = onKey;
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  useEffect(() => {
    list.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeId]);
  return (
    <section className="panel catalog-review">
      <h2>Confira seu catálogo</h2>
      <p>
        Analise as {offers.length} ofertas antes de montar as páginas. Cadastre o que falta ou
        confirme um produto existente.
      </p>
      <div className="button-row" role="group" aria-label="Filtrar conferência">
        <Button
          aria-pressed={filter === 'all'}
          variant={filter === 'all' ? 'default' : 'outline'}
          onClick={() => setFilter('all')}
        >
          Todos ({offers.length})
        </Button>
        {groups.map((g) => (
          <Button
            key={g.id}
            variant={filter === g.id ? 'default' : 'outline'}
            aria-pressed={filter === g.id}
            onClick={() => setFilter(g.id)}
          >
            {g.label} ({rows.filter((r) => r.status === g.id).length})
          </Button>
        ))}
      </div>
      {exact.length > 0 && (
        <div className="bulk-accept">
          <p>
            {exact.length === 1
              ? '1 oferta tem correspondência exata com imagem.'
              : exact.length + ' ofertas têm correspondência exata com imagem.'}
          </p>
          <Button
            disabled={busy}
            onClick={() => exact.forEach(({ id, product }) => onChoose(id, product))}
          >
            Aceitar {exact.length === 1 ? 'correspondência exata' : 'todas as exatas'}
          </Button>
        </div>
      )}
      <p className="shortcut-hint small">
        Teclado: <kbd>J</kbd>/<kbd>K</kbd> navega · <kbd>Enter</kbd> confirma a 1ª sugestão (forte e
        com foto) · <kbd>N</kbd> cadastra · <kbd>B</kbd> busca
      </p>
      <div className="catalog-list" ref={list}>
        {visible.map(({ o, index, status, candidates }) => {
          const selected = products.find((p) => p.id === o.productId);
          return (
            <article
              className={'offer-card ' + (status === 'found' ? '' : 'pending')}
              data-active={o.id === activeId}
              onClick={() => setActive(o.id)}
              key={o.id}
            >
              <div className="offer-head">
                <span className="number">{index + 1}</span>
                <strong>{o.description || 'Descrição pendente'}</strong>
                <span className="tag">{groups.find((g) => g.id === status)?.label}</span>
              </div>
              <p>
                R$ {price(o.cents) || 'Preço pendente'} · {o.unit}
              </p>
              {status === 'found' ? (
                <>
                  <div className="asset-row">
                    {o.assets.map((a) => (
                      <img
                        loading="lazy"
                        decoding="async"
                        key={a.id}
                        src={'/api/assets/' + a.id}
                        alt={a.name}
                      />
                    ))}
                  </div>
                  <p className="small">{selected?.name || 'Imagens confirmadas nesta edição'}</p>
                  {o.productId && (
                    <Button variant="ghost" disabled={busy} onClick={() => onRemember(o.id)}>
                      Lembrar associação
                    </Button>
                  )}
                </>
              ) : (
                <>
                  {selected &&
                    !selected.assets.length &&
                    !candidates.some((c) => c.product.id === selected.id) && (
                      <Button variant="outline" onClick={() => onCreate(o.id, selected)}>
                        Completar cadastro: imagem pendente
                      </Button>
                    )}
                  {candidates.map(({ product: p, exact }) => (
                    <div className="catalog-candidate" key={p.id}>
                      <div className="asset-row">
                        {p.assets.map((a) => (
                          <img
                            loading="lazy"
                            decoding="async"
                            key={a.id}
                            src={'/api/assets/' + a.id}
                            alt={a.name}
                          />
                        ))}
                      </div>
                      <div>
                        <strong>{p.name}</strong>
                        <p className="small">
                          {[p.brand, p.pack, p.unit].filter(Boolean).join(' · ')}
                        </p>
                        {!exact && <p className="small">Sugestão — confirme marca e embalagem.</p>}
                        {catalogDifferences(o, p).map((n) => (
                          <p className="warning-text small" key={n}>
                            {n}
                          </p>
                        ))}
                        {!p.assets.length && (
                          <p className="warning-text">Imagem pendente no cadastro</p>
                        )}
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => (p.assets.length ? onChoose(o.id, p) : onCreate(o.id, p))}
                      >
                        {p.assets.length ? 'Confirmar e usar' : 'Completar cadastro'}
                      </Button>
                    </div>
                  ))}
                  {!candidates.length && (
                    <p className="small">Nenhuma correspondência sugerida na biblioteca.</p>
                  )}
                </>
              )}
              <div className="button-row">
                <Button variant="outline" onClick={() => onSearch(o.id)}>
                  Buscar no catálogo
                </Button>
                <Button
                  variant={status === 'missing' ? 'default' : 'outline'}
                  onClick={() => onCreate(o.id)}
                >
                  Cadastrar e usar
                </Button>
              </div>
            </article>
          );
        })}
        {!visible.length && <p>Nenhuma oferta neste grupo.</p>}
      </div>
      <div className="panel-footer">
        <Button variant="outline" disabled={busy} onClick={onSave}>
          Salvar rascunho
        </Button>
        <Button onClick={onContinue}>Montar encarte</Button>
      </div>
      <p className="small">
        Você pode montar e exportar com pendências: no arquivo, o que faltar sai em branco.
      </p>
    </section>
  );
}
