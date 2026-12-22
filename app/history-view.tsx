'use client';
import { friendlyError } from '@/lib/stale';
import { useEffect, useState } from 'react';
import { Copy, FolderOpen, Search, Trash2, RotateCcw, MoreHorizontal, Repeat2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { changeRecord, deleteRecord, request } from '@/lib/client';
import type { Asset, Edition, Mold, Offer } from '@/lib/encarte';
import GondolaThumb from './gondola-thumb';

type Summary = {
  id: string;
  name: string;
  validity: string;
  stage: string;
  updatedAt?: string;
  deletedAt?: string;
  version: number;
  moldName: string;
  moldDay: string;
  moldBackground: Asset;
  offers: number;
  pageCount: number;
  pending: number;
  gondola: {
    moldName: string | null;
    moldId: string | null;
    background: Asset | null;
    cards: number;
    mold: Mold | null;
    sample: Offer[];
    linked: string | null;
    validityText: string | null;
  } | null;
};
type Result = { items: Summary[]; total: number; nextCursor: string | null; warnings: string[] };
type Confirmation = { edition: Summary; action: 'trash' | 'delete' };

export default function HistoryView({
  gondolas = false,
  client,
  gondolaMolds = [],
  gondolaFor,
  revision,
  onOpen,
  onRepeat,
  onDuplicate,
  onUpdate,
  onNew,
  onChanged,
}: {
  /** "Minhas gôndolas": a mesma lista, só com os encartes que geram gôndolas. */
  gondolas?: boolean;
  /** Só os encartes deste cliente. */
  client?: string;
  gondolaMolds?: Mold[];
  /** Id do modelo automático (sem escolha no encarte), pela mesma regra da montagem. */
  gondolaFor?: (e: {
    mold: string;
    day: string;
    name: string;
    validity: string;
    linked?: string | null;
  }) => string;
  revision: number;
  onOpen: (e: Edition) => void;
  onDuplicate: (e: Edition) => void;
  onUpdate: (e: Edition) => void;
  onRepeat: (e: Edition) => void;
  onNew: () => void;
  onChanged: (message: string) => void;
}) {
  const [q, setQ] = useState(''),
    [filter, setFilter] = useState<'active' | 'trash'>('active'),
    [cursor, setCursor] = useState(0),
    [result, setResult] = useState<Result>({ items: [], total: 0, nextCursor: null, warnings: [] }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [opening, setOpening] = useState(''),
    [acting, setActing] = useState(''),
    [confirm, setConfirm] = useState<Confirmation | null>(null);
  useEffect(() => {
    const controller = new AbortController(),
      timer = setTimeout(() => {
        setLoading(true);
        setError('');
        const params = new URLSearchParams({
          q,
          status: filter,
          cursor: String(cursor),
          limit: '12',
          ...(gondolas ? { only: 'gondolas' } : {}),
          ...(client ? { client } : {}),
        });
        request<Result>('/api/editions?' + params, { signal: controller.signal })
          .then(setResult)
          .catch((e) => {
            if (e.name !== 'AbortError') setError(e.message);
          })
          .finally(() => {
            // Busca trocada no meio: quem manda no "carregando" é a mais nova.
            if (!controller.signal.aborted) setLoading(false);
          });
      }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, filter, cursor, revision, gondolas, client]);
  /** Modelo da gôndola do encarte: o ajustado nele ou o da biblioteca. */
  function gondolaOf(e: Summary) {
    const auto = gondolaFor?.({
      mold: e.moldName,
      day: e.moldDay,
      name: e.name,
      validity: e.validity,
      linked: e.gondola?.linked,
    });
    const lib =
      e.gondola?.mold ||
      gondolaMolds.find((m) => m.id === e.gondola?.moldId) ||
      gondolaMolds.find((m) => m.id === auto) ||
      gondolaMolds[0];
    return {
      name: e.gondola?.moldName ?? lib?.name ?? 'Gôndola',
      mold: lib && {
        ...lib,
        style: { ...lib.style, validityText: e.gondola?.validityText ?? undefined },
      },
      background: e.gondola?.background ?? lib?.background ?? e.moldBackground,
    };
  }
  async function open(id: string, mode: 'open' | 'duplicate' | 'repeat' | 'update' = 'open') {
    setOpening(id);
    setError('');
    try {
      const edition = await request<Edition>('/api/editions/' + encodeURIComponent(id));
      (mode === 'duplicate'
        ? onDuplicate
        : mode === 'repeat'
          ? onRepeat
          : mode === 'update'
            ? onUpdate
            : onOpen)(edition);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setOpening('');
    }
  }
  async function restore(edition: Summary) {
    setActing(edition.id);
    setError('');
    try {
      await changeRecord<Edition>('editions', edition.id, 'restore', edition.version);
      onChanged('Encarte restaurado.');
      setCursor(0);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setActing('');
    }
  }
  async function confirmed() {
    if (!confirm) return;
    const { edition, action } = confirm;
    setConfirm(null);
    setActing(edition.id);
    setError('');
    try {
      if (action === 'trash') {
        await changeRecord<Edition>('editions', edition.id, 'trash', edition.version);
        onChanged('Encarte movido para a lixeira.');
      } else {
        await deleteRecord('editions', edition.id, edition.version);
        onChanged('Encarte excluído definitivamente.');
      }
      setCursor(0);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setActing('');
    }
  }
  return (
    <>
      <div className="view-toolbar">
        <div
          className="catalog-status-filters scroll-filters"
          role="group"
          aria-label="Filtrar encartes"
        >
          <Button
            variant={filter === 'active' ? 'default' : 'outline'}
            aria-pressed={filter === 'active'}
            onClick={() => {
              setFilter('active');
              setCursor(0);
            }}
          >
            {gondolas ? 'Gôndolas salvas' : 'Encartes salvos'}
          </Button>
          <Button
            variant={filter === 'trash' ? 'default' : 'outline'}
            aria-pressed={filter === 'trash'}
            onClick={() => {
              setFilter('trash');
              setCursor(0);
            }}
          >
            <Trash2 /> Lixeira
          </Button>
        </div>
        <span className="tag">Mais recentes primeiro</span>
      </div>
      <div className="toolbar">
        <div className="search">
          <Search />
          <Input
            aria-label={gondolas ? 'Buscar gôndolas' : 'Buscar encartes'}
            placeholder="Buscar por nome do encarte, validade ou molde"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
          />
        </div>
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {result.warnings.length > 0 && (
        <p className="notice">{result.warnings.length} encarte(s) inválido(s) foram isolados.</p>
      )}
      {!loading && !result.items.length ? (
        <div className="panel empty-state">
          <FolderOpen />
          <h2>
            {filter === 'trash'
              ? 'A lixeira está vazia'
              : gondolas
                ? 'Nenhuma gôndola ainda'
                : 'Nenhum encarte encontrado'}
          </h2>
          <p>
            {filter === 'trash'
              ? 'Encartes removidos aparecerão aqui.'
              : gondolas
                ? 'Abra um encarte e ligue "Gerar gôndolas": elas aparecem aqui, sempre iguais ao encarte.'
                : 'Monte sua primeira edição ou ajuste a busca.'}
          </p>
          {filter === 'active' && !gondolas && <Button onClick={onNew}>Montar encarte</Button>}
        </div>
      ) : (
        <div className="card-grid history-grid">
          {result.items.map((e) => (
            <article className="panel history-card" key={e.id}>
              {gondolas ? (
                <GondolaThumb
                  mold={gondolaOf(e).mold}
                  offers={e.gondola?.sample ?? []}
                  validity={e.validity}
                  fallback={'/api/assets/' + gondolaOf(e).background.id}
                />
              ) : (
                <img loading="lazy" src={'/api/assets/' + e.moldBackground.id} alt="" />
              )}
              <div className="card-content">
                <div className="card-heading">
                  <div>
                    <p className="eyebrow">{gondolas ? gondolaOf(e).name : e.moldName}</p>
                    <h2>{e.name}</h2>
                  </div>
                  {!e.deletedAt && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={'Mais ações para ' + e.name}
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          disabled={opening === e.id}
                          onClick={() => void open(e.id, 'duplicate')}
                        >
                          <Copy /> Duplicar
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={acting === e.id}
                          onClick={() => setConfirm({ edition: e, action: 'trash' })}
                        >
                          <Trash2 /> Mover para lixeira
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                <p>
                  {gondolas && e.gondola
                    ? `${e.gondola.cards} cartaz(es) · ${Math.ceil(e.gondola.cards / 2)} folha(s) A4`
                    : `${e.offers} ofertas · ${e.pageCount} página(s)`}
                </p>
                <p>{e.validity || 'Validade não informada'}</p>
                <div className="status-row">
                  <span className={'status-badge ' + (e.pending ? 'warning' : 'success')}>
                    {e.pending ? e.pending + ' pendência(s)' : 'Pronto'}
                  </span>
                  <span className="status-badge info">
                    {e.deletedAt
                      ? 'Na lixeira'
                      : e.stage === 'catalog'
                        ? 'Conferindo catálogo'
                        : 'Montagem'}
                  </span>
                </div>
                <p className="small">
                  Atualizado {e.updatedAt ? new Date(e.updatedAt).toLocaleString('pt-BR') : '—'}
                </p>
                <div className="card-actions">
                  {e.deletedAt ? (
                    <>
                      <Button
                        variant="outline"
                        disabled={acting === e.id}
                        onClick={() => void restore(e)}
                      >
                        <RotateCcw /> Restaurar
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={acting === e.id}
                        onClick={() => setConfirm({ edition: e, action: 'delete' })}
                      >
                        <Trash2 /> Excluir definitivamente
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button disabled={opening === e.id} onClick={() => void open(e.id)}>
                        {gondolas ? 'Abrir gôndolas' : 'Abrir encarte'}
                      </Button>
                      {!gondolas && (
                        <>
                          <Button
                            variant="outline"
                            disabled={opening === e.id}
                            title="Mesmo nome e molde, com uma lista e validade novas"
                            onClick={() => void open(e.id, 'repeat')}
                          >
                            <Repeat2 /> Repetir com lista nova
                          </Button>
                          <Button
                            variant="outline"
                            disabled={opening === e.id}
                            onClick={() => void open(e.id, 'update')}
                          >
                            Atualizar com mudanças
                          </Button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {result.total > 12 && (
        <div className="pagination">
          <Button
            variant="outline"
            disabled={cursor === 0 || loading}
            onClick={() => setCursor(Math.max(0, cursor - 12))}
          >
            Anterior
          </Button>
          <span>
            Página {Math.floor(cursor / 12) + 1} de {Math.ceil(result.total / 12)}
          </span>
          <Button
            variant="outline"
            disabled={!result.nextCursor || loading}
            onClick={() => setCursor(Number(result.nextCursor))}
          >
            Próxima
          </Button>
        </div>
      )}
      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>
            {confirm?.action === 'delete'
              ? 'Excluir encarte definitivamente?'
              : 'Mover encarte para a lixeira?'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {confirm?.action === 'delete'
              ? `“${confirm.edition.name}” será apagado e não poderá ser recuperado.`
              : `“${confirm?.edition.name}” ficará na lixeira e poderá ser restaurado depois.`}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void confirmed()}>
              {confirm?.action === 'delete' ? 'Excluir definitivamente' : 'Mover para lixeira'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
