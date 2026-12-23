'use client';
import { friendlyError } from '@/lib/stale';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { TextField } from './fields';
import BgRemover from './bg-remover';
import { upload, save } from '@/lib/client';
import { uid, type Product } from '@/lib/encarte';
export default function ProductEditor({
  initial,
  onClose,
  onSaved,
  onSavedNext,
  useForOffer = false,
}: {
  initial?: Product;
  useForOffer?: boolean;
  onClose: () => void;
  onSaved: (p: Product) => void;
  onSavedNext?: (p: Product) => void;
}) {
  const [p, setP] = useState<Product>(
      initial
        ? structuredClone(initial)
        : {
            id: uid(),
            name: '',
            brand: '',
            pack: '',
            unit: 'CADA',
            assets: [],
            aliases: [],
            version: 0,
          },
    ),
    [aliases, setAliases] = useState(initial?.aliases.join('\n') || ''),
    [busy, setBusy] = useState(false),
    [cutting, setCutting] = useState<number | null>(null),
    [error, setError] = useState('');
  async function add(files: FileList | null) {
    if (!files) return;
    setBusy(true);
    try {
      const all = [];
      for (const f of Array.from(files).slice(0, 8 - p.assets.length)) all.push(await upload(f));
      setP({ ...p, assets: [...p.assets, ...all] });
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(next = false) {
    setBusy(true);
    setError('');
    try {
      const saved = await save<Product>('products', {
        ...p,
        aliases: aliases
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
      });
      onSaved(saved);
      if (next && onSavedNext) onSavedNext(saved);
      else onClose();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="product-dialog">
        <div className="dialog-scroll">
          <DialogTitle>{initial?.version ? 'Editar produto' : 'Novo produto'}</DialogTitle>
          <DialogDescription>
            Imagens e nomes alternativos ficam disponíveis nas próximas edições.
          </DialogDescription>
          <section className="image-first">
            <div>
              <h2>Imagem do produto</h2>
              <p className="small">
                {p.assets.length
                  ? `${p.assets.length} imagem(ns) cadastrada(s).`
                  : 'Imagem pendente. Você pode salvar e completar depois.'}
              </p>
            </div>
            <label className="upload-label">
              Adicionar PNG/JPG
              <input
                type="file"
                accept="image/png,image/jpeg"
                multiple
                disabled={busy}
                onChange={(e) => void add(e.target.files)}
              />
            </label>
          </section>
          <div className="asset-row">
            {p.assets.map((a, i) => (
              <div key={a.id}>
                <img loading="lazy" decoding="async" src={'/api/assets/' + a.id} alt={a.name} />
                <Button
                  variant="ghost"
                  onClick={() => setP({ ...p, assets: p.assets.filter((_, j) => j !== i) })}
                >
                  Remover
                </Button>
                <Button variant="ghost" onClick={() => setCutting(i)}>
                  Tirar fundo
                </Button>
              </div>
            ))}
          </div>
          {cutting !== null && p.assets[cutting] && (
            <BgRemover
              asset={p.assets[cutting]}
              onClose={() => setCutting(null)}
              onDone={(a) => {
                setP({ ...p, assets: p.assets.map((x, j) => (j === cutting ? a : x)) });
                setCutting(null);
              }}
            />
          )}
          <TextField
            label="Nome completo do produto"
            value={p.name}
            onChange={(name) => setP({ ...p, name })}
          />
          <div className="two-fields">
            <TextField label="Marca" value={p.brand} onChange={(brand) => setP({ ...p, brand })} />
            <TextField label="Embalagem" value={p.pack} onChange={(pack) => setP({ ...p, pack })} />
          </div>
          <TextField
            label="Unidade de venda"
            value={p.unit}
            onChange={(unit) => setP({ ...p, unit })}
          />
          <label className="field">
            <span>Nomes alternativos — um por linha</span>
            <Textarea value={aliases} onChange={(e) => setAliases(e.target.value)} />
          </label>
          <label className="field">
            <span>Observações / informações a conferir</span>
            <Textarea
              value={p.notes || ''}
              onChange={(e) => setP({ ...p, notes: e.target.value })}
            />
          </label>
          {error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
        </div>
        <footer className="dialog-actions">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          {onSavedNext && (
            <Button
              variant="outline"
              disabled={busy || !p.name.trim()}
              onClick={() => void submit(true)}
            >
              Salvar e abrir próximo pendente
            </Button>
          )}
          <Button disabled={busy || !p.name.trim()} onClick={() => void submit()}>
            {busy ? 'Salvando…' : useForOffer ? 'Salvar e usar na lista' : 'Salvar produto'}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
