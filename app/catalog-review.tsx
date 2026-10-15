'use client';
import { useState } from 'react';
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
  const rows = offers.map((o, index) => ({ o, index, status: catalogStatus(o, products) }));
  return (
    <section className="panel catalog-review">
      <h2>Confira seu catálogo</h2>
      <p>
        Analise as {offers.length} ofertas antes de montar as páginas. Cadastre o que falta ou
        confirme um produto existente.
      </p>
      <div className="button-row" role="group" aria-label="Filtrar conferência">
        <Button variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>
          Todos ({offers.length})
        </Button>
        {groups.map((g) => (
          <Button
            key={g.id}
            variant={filter === g.id ? 'default' : 'outline'}
            onClick={() => setFilter(g.id)}
          >
            {g.label} ({rows.filter((r) => r.status === g.id).length})
          </Button>
        ))}
      </div>
      <div className="catalog-list">
        {rows
          .filter((r) => filter === 'all' || r.status === filter)
          .map(({ o, index, status }) => {
            const selected = products.find((p) => p.id === o.productId);
            const candidates = suggest(o, products);
            return (
              <article className={'offer-card ' + (status === 'found' ? '' : 'pending')} key={o.id}>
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
                        <img key={a.id} src={'/api/assets/' + a.id} alt={a.name} />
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
                            <img key={a.id} src={'/api/assets/' + a.id} alt={a.name} />
                          ))}
                        </div>
                        <div>
                          <strong>{p.name}</strong>
                          <p className="small">
                            {[p.brand, p.pack, p.unit].filter(Boolean).join(' · ')}
                          </p>
                          {!exact && (
                            <p className="small">Sugestão — confirme marca e embalagem.</p>
                          )}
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
        {!rows.some((r) => filter === 'all' || r.status === filter) && (
          <p>Nenhuma oferta neste grupo.</p>
        )}
      </div>
      <div className="panel-footer">
        <Button variant="outline" disabled={busy} onClick={onSave}>
          Salvar rascunho
        </Button>
        <Button onClick={onContinue}>Montar encarte</Button>
      </div>
      <p className="small">
        Você pode montar com pendências e resolvê-las na revisão. A exportação exige todas as
        ofertas conferidas.
      </p>
    </section>
  );
}
