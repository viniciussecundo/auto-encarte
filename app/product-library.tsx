'use client';
import { friendlyError } from '@/lib/stale';
import { useEffect, useState } from 'react';
import {
  Archive,
  Images,
  Plus,
  Search,
  Trash2,
  RotateCcw,
  MoreHorizontal,
  ImagePlus,
} from 'lucide-react';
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
import { Choice } from './fields';
import { changeRecord, deleteRecord, request } from '@/lib/client';
import type { Product } from '@/lib/encarte';

type Result = { items: Product[]; total: number; nextCursor: string | null; warnings: string[] };
type Counts = { all: number; ready: number; pending: number; archived: number; trash: number };
type Confirmation = { product: Product; action: 'trash' | 'delete' };

export default function ProductLibrary({
  counts,
  initialStatus = 'pending',
  busy,
  revision,
  onStatusChange,
  onEdit,
  onNew,
  onArchive,
  onChanged,
  onImport,
  onPhotoImport,
}: {
  counts: Counts;
  initialStatus?: string;
  busy: boolean;
  revision: number;
  onStatusChange?: (s: string) => void;
  onEdit: (p: Product) => void;
  onNew: () => void;
  onArchive: (p: Product) => void;
  onChanged: (p: Product | null, message: string, id: string) => void;
  onImport: (files: FileList | null) => void;
  /** Abre a troca em lote das fotos (pacote fotos 2.0). */
  onPhotoImport?: () => void;
}) {
  const [status, setStatus] = useState(initialStatus),
    [q, setQ] = useState(''),
    [sort, setSort] = useState('updated'),
    [cursor, setCursor] = useState(0),
    [result, setResult] = useState<Result>({ items: [], total: 0, nextCursor: null, warnings: [] }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [acting, setActing] = useState(''),
    [confirm, setConfirm] = useState<Confirmation | null>(null);
  function chooseStatus(next: string) {
    setStatus(next);
    setCursor(0);
    onStatusChange?.(next);
  }
  useEffect(() => {
    const controller = new AbortController(),
      timer = setTimeout(() => {
        setLoading(true);
        setError('');
        const params = new URLSearchParams({
          q,
          status,
          sort,
          cursor: String(cursor),
          limit: '24',
        });
        request<Result>('/api/products?' + params, { signal: controller.signal })
          .then(setResult)
          .catch((e) => {
            if (e.name !== 'AbortError') setError(e.message);
          })
          .finally(() => setLoading(false));
      }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, status, sort, cursor, revision]);
  async function restore(product: Product) {
    setActing(product.id);
    setError('');
    try {
      const saved = await changeRecord<Product>('products', product.id, 'restore', product.version);
      onChanged(saved, 'Produto restaurado.', product.id);
      setCursor(0);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setActing('');
    }
  }
  async function confirmed() {
    if (!confirm) return;
    const { product, action } = confirm;
    setConfirm(null);
    setActing(product.id);
    setError('');
    try {
      if (action === 'trash') {
        const saved = await changeRecord<Product>('products', product.id, 'trash', product.version);
        onChanged(saved, 'Produto movido para a lixeira.', product.id);
      } else {
        await deleteRecord('products', product.id, product.version);
        onChanged(null, 'Produto excluído definitivamente.', product.id);
      }
      setCursor(0);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setActing('');
    }
  }
  const filters: [string, string, number][] = [
    ['all', 'Produtos', counts.all],
    ['ready', 'Com imagem', counts.ready],
    ['pending', 'Imagem pendente', counts.pending],
    ['archived', 'Arquivados', counts.archived],
    ['trash', 'Lixeira', counts.trash],
  ];
  return (
    <>
      <div
        className="catalog-status-filters scroll-filters"
        role="group"
        aria-label="Filtrar produtos por status"
      >
        {filters.map(([key, label, count]) => (
          <Button
            key={key}
            variant={status === key ? 'default' : 'outline'}
            aria-pressed={status === key}
            onClick={() => chooseStatus(key)}
          >
            <span>{label}</span>
            <strong>{count}</strong>
          </Button>
        ))}
      </div>
      <div className="toolbar library-toolbar">
        <div className="search">
          <Search />
          <Input
            aria-label="Buscar produtos"
            placeholder="Buscar produto, marca ou embalagem"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
          />
        </div>
        <Choice
          label="Ordenar"
          value={sort}
          onChange={(v) => {
            setSort(v);
            setCursor(0);
          }}
          options={[
            { value: 'updated', label: 'Atualizados recentemente' },
            { value: 'name', label: 'Nome' },
            { value: 'status', label: 'Status' },
          ]}
        />
        {status !== 'trash' && (
          <div className="toolbar-actions">
            <label className="upload-label secondary">
              Importar pasta
              <input
                type="file"
                multiple
                {...{ webkitdirectory: '' }}
                disabled={busy}
                onChange={(e) => {
                  onImport(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
            {onPhotoImport && (
              <Button variant="outline" disabled={busy} onClick={onPhotoImport}>
                <ImagePlus /> Trocar fotos (2.0)
              </Button>
            )}
            <Button onClick={onNew}>
              <Plus /> Novo produto
            </Button>
          </div>
        )}
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {result.warnings.length > 0 && (
        <p className="notice">{result.warnings.length} registro(s) inválido(s) foram isolados.</p>
      )}
      <p className="result-count" role="status">
        {loading
          ? 'Carregando produtos…'
          : `Exibindo ${result.items.length} de ${result.total} produtos neste filtro.`}
      </p>
      {!loading && !result.items.length && (
        <div className="panel empty-state">
          <Images />
          <h2>{status === 'trash' ? 'A lixeira está vazia' : 'Nenhum produto encontrado'}</h2>
          <p>
            {status === 'trash'
              ? 'Produtos removidos aparecerão aqui.'
              : 'Ajuste o filtro ou cadastre um produto.'}
          </p>
        </div>
      )}
      <div className="card-grid products">
        {result.items.map((p) => (
          <article className="panel product-card" key={p.id}>
            <div className="product-thumb">
              {!p.assets.length && (
                <div className="missing-image">
                  <ImagePlus />
                  <span>Imagem pendente</span>
                </div>
              )}
              {p.assets.map((a) => (
                <img key={a.id} loading="lazy" src={'/api/assets/' + a.id} alt={a.name} />
              ))}
            </div>
            <div className="card-heading">
              <div>
                <h2>{p.name}</h2>
                <p>{p.pack || p.unit}</p>
              </div>
              {!p.deletedAt && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={'Mais ações para ' + p.name}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem disabled={busy} onClick={() => onArchive(p)}>
                      <Archive /> {p.archived ? 'Restaurar do arquivo' : 'Arquivar'}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={acting === p.id}
                      onClick={() => setConfirm({ product: p, action: 'trash' })}
                    >
                      <Trash2 /> Mover para lixeira
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            <span
              className={
                'status-badge ' +
                (p.deletedAt
                  ? 'neutral'
                  : p.archived
                    ? 'neutral'
                    : p.assets.length
                      ? 'success'
                      : 'warning')
              }
            >
              {p.deletedAt
                ? 'Na lixeira'
                : p.archived
                  ? 'Arquivado'
                  : p.assets.length
                    ? 'Com imagem'
                    : 'Imagem pendente'}
            </span>
            <div className="card-actions">
              {p.deletedAt ? (
                <>
                  <Button
                    variant="outline"
                    disabled={acting === p.id}
                    onClick={() => void restore(p)}
                  >
                    <RotateCcw /> Restaurar
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={acting === p.id}
                    onClick={() => setConfirm({ product: p, action: 'delete' })}
                  >
                    <Trash2 /> Excluir definitivamente
                  </Button>
                </>
              ) : (
                <Button variant={p.assets.length ? 'outline' : 'default'} onClick={() => onEdit(p)}>
                  {p.assets.length ? (
                    'Editar produto'
                  ) : (
                    <>
                      <ImagePlus /> Adicionar imagem
                    </>
                  )}
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
      {result.total > 24 && (
        <div className="pagination">
          <Button
            variant="outline"
            disabled={cursor === 0 || loading}
            onClick={() => setCursor(Math.max(0, cursor - 24))}
          >
            Anterior
          </Button>
          <span>
            Página {Math.floor(cursor / 24) + 1} de {Math.ceil(result.total / 24)}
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
              ? 'Excluir produto definitivamente?'
              : 'Mover produto para a lixeira?'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {confirm?.action === 'delete'
              ? `O cadastro “${confirm.product.name}” não poderá ser recuperado. As imagens permanecerão disponíveis para encartes antigos.`
              : `“${confirm?.product.name}” deixará de aparecer na montagem e nas associações do catálogo. Você poderá restaurá-lo depois.`}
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
