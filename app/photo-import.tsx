'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { save, upload } from '@/lib/client';
import { readZip } from '@/lib/zip';
import { saleUnit, uid, type Asset, type Product } from '@/lib/encarte';

type Photo = { id: number; file: string; title: string; w: number; h: number };
type Mapa = {
  version: number;
  photos: Photo[];
  entries: {
    productId: string;
    product: string;
    photoIds: number[];
    how: 'arte' | 'nome';
    score: number;
    check: boolean;
  }[];
  novos: { photoId: number; name: string; similar: number; check: boolean }[];
};
type State = 'novo' | 'feito' | 'ok' | 'erro' | 'sem-foto';
type Row = {
  key: string;
  kind: 'troca' | 'novo';
  productId?: string;
  name: string;
  photoIds: number[];
  how: string;
  score: number;
  preset: boolean;
  state: State;
  oldAsset?: Asset;
};
type Tab = 'trocar' | 'conferir' | 'novos' | 'feitos';
type Reader = Map<string, () => Promise<Uint8Array>>;

const PREFIX = 'v2-';
const photoName = (id: number) => PREFIX + String(id).padStart(4, '0') + '.png';
const PAGE = 60;

function Thumb({ read, className }: { read?: () => Promise<Uint8Array>; className?: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    let made = '';
    read?.().then((bytes) => {
      if (!alive) return;
      made = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
      setUrl(made);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [read]);
  return url ? <img src={url} alt="" className={className} /> : <span className={className} />;
}

/** Troca em lote das fotos do catálogo pelas fotos novas (pacote .zip com mapa.json). */
export default function PhotoImport({
  products,
  onSaved,
  onClose,
}: {
  products: Product[];
  onSaved: (p: Product) => void;
  onClose: () => void;
}) {
  const [files, setFiles] = useState<Reader>(new Map());
  const [mapa, setMapa] = useState<Mapa | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<Tab>('trocar');
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, { ok: boolean; message?: string }>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const latest = useRef(products);
  useEffect(() => {
    latest.current = products;
  }, [products]);
  const input = useRef<HTMLInputElement>(null);
  const [cleaning, setCleaning] = useState<{ done: number; total: number } | null>(null);
  const [cleanMsg, setCleanMsg] = useState('');
  // Produtos que já têm foto 2.0 e ainda guardam fotos antigas junto.
  const dirty = useMemo(
    () =>
      products.filter(
        (p) =>
          !p.archived &&
          p.assets.some((a) => a.name.startsWith(PREFIX)) &&
          p.assets.some((a) => !a.name.startsWith(PREFIX)),
      ),
    [products],
  );
  const oldOnly = useMemo(
    () =>
      products.filter(
        (p) =>
          !p.archived && p.assets.length > 0 && p.assets.every((a) => !a.name.startsWith(PREFIX)),
      ).length,
    [products],
  );
  async function cleanOld() {
    if (
      !window.confirm(
        `Remover as fotos antigas de ${dirty.length} produtos que já têm foto 2.0? Baixe o backup antes.`,
      )
    )
      return;
    setCleanMsg('');
    let failed = 0;
    for (let i = 0; i < dirty.length; i++) {
      setCleaning({ done: i, total: dirty.length });
      const current = latest.current.find((x) => x.id === dirty[i].id) || dirty[i];
      try {
        onSaved(
          await save<Product>('products', {
            ...current,
            assets: current.assets.filter((a) => a.name.startsWith(PREFIX)),
          }),
        );
      } catch {
        failed++;
      }
    }
    setCleaning(null);
    setCleanMsg(
      failed
        ? `${failed} produtos não foram limpos. Tente de novo.`
        : 'Fotos antigas removidas. Só ficaram as fotos 2.0.',
    );
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !progress && !(e.target instanceof HTMLInputElement)) onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', key);
    };
  }, [onClose, progress]);

  async function load(list: FileList | null) {
    if (!list?.length) return;
    setLoading(true);
    setError('');
    try {
      const merged: Reader = new Map(files);
      for (const file of Array.from(list)) {
        for (const [name, read] of readZip(await file.arrayBuffer())) merged.set(name, read);
      }
      const map = merged.get('mapa.json');
      if (!map) throw Error('Este ZIP não tem o arquivo mapa.json. Use o pacote de fotos 2.0.');
      const parsed = JSON.parse(new TextDecoder().decode(await map())) as Mapa;
      if (parsed.version !== 2 || !Array.isArray(parsed.entries))
        throw Error('Pacote de fotos de outra versão.');
      setFiles(merged);
      setMapa(parsed);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir o pacote.');
    } finally {
      setLoading(false);
    }
  }

  const photos = useMemo(() => new Map((mapa?.photos || []).map((p) => [p.id, p])), [mapa]);
  const has = (id: number) => {
    const p = photos.get(id);
    return Boolean(p && files.has(p.file));
  };
  const rows = useMemo<Row[]>(() => {
    if (!mapa) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    const out: Row[] = [];
    for (const e of mapa.entries) {
      const p = byId.get(e.productId);
      if (!p) continue;
      const feito = p.assets.length > 0 && p.assets.every((a) => a.name.startsWith(PREFIX));
      const ok = e.photoIds.every(has);
      out.push({
        key: 'p:' + e.productId,
        kind: 'troca',
        productId: p.id,
        name: p.name,
        photoIds: e.photoIds,
        how: e.how,
        score: e.score,
        preset: e.check,
        state: feito ? 'feito' : ok ? 'novo' : 'sem-foto',
        oldAsset: p.assets[0],
      });
    }
    for (const n of mapa.novos) {
      const created = products.some((p) => p.assets.some((a) => a.name === photoName(n.photoId)));
      out.push({
        key: 'n:' + n.photoId,
        kind: 'novo',
        name: n.name,
        photoIds: [n.photoId],
        how: 'novo',
        score: n.similar,
        preset: n.check,
        state: created ? 'feito' : has(n.photoId) ? 'novo' : 'sem-foto',
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapa, products, files]);

  const isOn = (r: Row) => results[r.key]?.ok !== true && (checked[r.key] ?? r.preset);
  const inTab = (r: Row) => {
    if (r.state === 'feito' || results[r.key]?.ok) return tab === 'feitos';
    if (r.kind === 'novo') return tab === 'novos';
    if (tab === 'conferir') return r.state !== 'sem-foto' && !r.preset;
    if (tab === 'trocar') return r.state !== 'sem-foto' && r.preset;
    return false;
  };
  const visible = rows.filter(inTab);
  const count = (t: Tab) =>
    rows.filter((r) => {
      const done = r.state === 'feito' || results[r.key]?.ok;
      if (t === 'feitos') return done;
      if (done) return false;
      if (t === 'novos') return r.kind === 'novo';
      if (r.kind === 'novo' || r.state === 'sem-foto') return false;
      return t === 'trocar' ? r.preset : !r.preset;
    }).length;
  const selected = rows.filter((r) => r.state === 'novo' && isOn(r));
  const waiting = rows.filter((r) => r.state === 'sem-foto' && !results[r.key]?.ok).length;

  async function apply() {
    const queue = selected;
    if (!queue.length) return;
    setProgress({ done: 0, total: queue.length });
    const cache = new Map<number, Asset>();
    for (const p of latest.current)
      for (const a of p.assets)
        if (a.name.startsWith(PREFIX)) cache.set(Number(a.name.slice(PREFIX.length, -4)), a);
    const assetOf = async (id: number) => {
      const known = cache.get(id);
      if (known) return known;
      const photo = photos.get(id)!;
      const bytes = await files.get(photo.file)!();
      const file = new File([bytes as BlobPart], photoName(id), { type: 'image/png' });
      const made = await upload(file);
      cache.set(id, made);
      return made;
    };
    let done = 0;
    for (const r of queue) {
      try {
        const assets: Asset[] = [];
        for (const id of r.photoIds) assets.push(await assetOf(id));
        if (r.kind === 'troca') {
          const current = latest.current.find((p) => p.id === r.productId);
          if (!current) throw Error('Produto não encontrado.');
          onSaved(await save<Product>('products', { ...current, assets }));
        } else {
          const name = (names[r.key] ?? r.name).trim();
          if (!name) throw Error('Dê um nome ao produto.');
          onSaved(
            await save<Product>('products', {
              id: uid(),
              name,
              brand: '',
              pack: '',
              unit: saleUnit(name),
              aliases: [],
              assets,
              version: 0,
            }),
          );
        }
        setResults((all) => ({ ...all, [r.key]: { ok: true } }));
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Falhou.';
        setResults((all) => ({ ...all, [r.key]: { ok: false, message } }));
      }
      setProgress({ done: ++done, total: queue.length });
    }
    setProgress(null);
  }

  const failed = rows.filter((r) => results[r.key]?.ok === false);
  const body = (
    <div className="fs-editor imp" role="dialog" aria-label="Trocar fotos do catálogo">
      <div className="fs-bar">
        <Button size="sm" disabled={Boolean(progress)} onClick={onClose}>
          <X /> Fechar
        </Button>
        <span className="fs-title">Trocar fotos do catálogo (fotos 2.0)</span>
        <input
          ref={input}
          type="file"
          accept=".zip,application/zip"
          multiple
          hidden
          onChange={(e) => {
            void load(e.target.files);
            e.target.value = '';
          }}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={loading || Boolean(progress)}
          onClick={() => input.current?.click()}
        >
          <Upload /> {mapa ? 'Adicionar outra parte' : 'Escolher pacote (.zip)'}
        </Button>
        {mapa && (
          <Button
            size="sm"
            disabled={!selected.length || Boolean(progress)}
            onClick={() => void apply()}
          >
            {progress
              ? `Trocando ${progress.done}/${progress.total}…`
              : `Trocar ${selected.length} ${selected.length === 1 ? 'foto' : 'fotos'}`}
          </Button>
        )}
      </div>
      <div className="fs-body imp-body">
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {!mapa ? (
          <div className="imp-intro">
            <h2>Como funciona</h2>
            <ol>
              <li>Baixe o backup do site (menu lateral) antes de começar.</li>
              <li>
                Escolha os arquivos <strong>fotos-v2-parte-1.zip</strong>, parte 2, parte 3… (pode
                selecionar vários de uma vez, ou um por vez).
              </li>
              <li>Confira a lista: cada linha mostra a foto nova e o produto que vai recebê-la.</li>
              <li>Desmarque o que estiver errado e clique em &quot;Trocar&quot;.</li>
            </ol>
            <p className="small">
              As fotos antigas continuam guardadas no armazenamento, mas deixam de aparecer no
              produto. Dá para refazer a qualquer momento.
            </p>
            {loading && <p>Lendo o pacote…</p>}
            <h2>Limpar fotos antigas</h2>
            <p className="small">
              As fotos novas têm o nome <strong>v2-0000.png</strong>, então dá para separar das
              antigas. {dirty.length} produtos já têm foto 2.0 e ainda guardam a antiga; {oldOnly}{' '}
              produtos só têm foto antiga (ficam como estão).
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={!dirty.length || Boolean(cleaning)}
              onClick={() => void cleanOld()}
            >
              {cleaning
                ? `Limpando ${cleaning.done}/${cleaning.total}…`
                : `Remover fotos antigas de ${dirty.length} produtos`}
            </Button>
            {cleanMsg && (
              <p role="status" className="small">
                {cleanMsg}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="imp-tabs" role="tablist">
              {(
                [
                  ['trocar', 'Trocar'],
                  ['conferir', 'Conferir'],
                  ['novos', 'Fotos sem produto'],
                  ['feitos', 'Já trocados'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={'imp-tab' + (tab === id ? ' on' : '')}
                  onClick={() => {
                    setTab(id);
                    setLimit(PAGE);
                  }}
                >
                  {label} <span>{count(id)}</span>
                </button>
              ))}
              <span className="imp-sp" />
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setChecked((c) => ({
                    ...c,
                    ...Object.fromEntries(
                      visible.filter((r) => r.state === 'novo').map((r) => [r.key, true]),
                    ),
                  }))
                }
              >
                Marcar todos
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setChecked((c) => ({
                    ...c,
                    ...Object.fromEntries(visible.map((r) => [r.key, false])),
                  }))
                }
              >
                Desmarcar todos
              </Button>
            </div>
            {tab === 'trocar' && (
              <p className="small">
                Fotos que vieram da própria arte do produto ou com nome muito parecido. Já vêm
                marcadas.
              </p>
            )}
            {tab === 'conferir' && (
              <p className="small">
                Parecido, mas não igual: confira antes de marcar. Já vêm desmarcadas.
              </p>
            )}
            {tab === 'novos' && (
              <p className="small">
                Fotos que não combinaram com nenhum produto. Marque para criar um produto novo; dá
                para ajustar o nome.
              </p>
            )}
            {waiting > 0 && (
              <p className="small">
                {waiting} linhas esperam fotos de outra parte do pacote. Adicione as outras partes.
              </p>
            )}
            {failed.length > 0 && (
              <p role="alert" className="notice">
                {failed.length} não foram trocadas: {failed[0].name} —{' '}
                {results[failed[0].key]?.message}. Marque de novo e tente outra vez.
              </p>
            )}
            <ul className="imp-list">
              {visible.slice(0, limit).map((r) => {
                const on = isOn(r);
                const res = results[r.key];
                return (
                  <li key={r.key} className={'imp-row' + (on ? ' on' : '')}>
                    <input
                      type="checkbox"
                      aria-label={'Trocar ' + r.name}
                      checked={on}
                      disabled={r.state !== 'novo' || Boolean(progress)}
                      onChange={(e) => setChecked((c) => ({ ...c, [r.key]: e.target.checked }))}
                    />
                    <span className="imp-thumbs">
                      {r.photoIds.map((id) => (
                        <Thumb
                          key={id}
                          className="imp-thumb"
                          read={photos.get(id) ? files.get(photos.get(id)!.file) : undefined}
                        />
                      ))}
                    </span>
                    <span className="imp-text">
                      {r.kind === 'novo' ? (
                        <Input
                          aria-label="Nome do produto novo"
                          value={names[r.key] ?? r.name}
                          onChange={(e) => setNames((n) => ({ ...n, [r.key]: e.target.value }))}
                        />
                      ) : (
                        <strong>{r.name}</strong>
                      )}
                      <small>
                        Foto: {photos.get(r.photoIds[0])?.title || '—'}
                        {r.kind === 'troca' &&
                          (r.how === 'arte'
                            ? ' · mesma foto da arte'
                            : ` · nome ${Math.round(r.score * 100)}%`)}
                      </small>
                    </span>
                    <span className="imp-state">
                      {res?.ok
                        ? 'Trocado ✓'
                        : res
                          ? res.message
                          : r.state === 'sem-foto'
                            ? 'Falta a foto'
                            : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
            {visible.length > limit && (
              <Button variant="outline" onClick={() => setLimit((l) => l + PAGE)}>
                Mostrar mais ({visible.length - limit})
              </Button>
            )}
            {!visible.length && <p className="small">Nada nesta aba.</p>}
          </>
        )}
      </div>
    </div>
  );
  return createPortal(body, document.body);
}
