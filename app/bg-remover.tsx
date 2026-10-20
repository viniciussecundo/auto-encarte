'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { removeBackground } from '@/lib/bg-remove';
import { upload } from '@/lib/client';
import type { Asset } from '@/lib/encarte';

/** Tira o fundo liso de uma foto do produto e salva como imagem nova (PNG transparente). */
export default function BgRemover({
  asset,
  onDone,
  onClose,
}: {
  asset: Asset;
  onDone: (a: Asset) => void;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const original = useRef<ImageData | null>(null);
  const [tol, setTol] = useState(40);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      original.current = ctx.getImageData(0, 0, c.width, c.height);
      setReady(true);
    };
    img.onerror = () => setError('Não foi possível abrir a imagem.');
    img.src = '/api/assets/' + asset.id;
  }, [asset.id]);
  useEffect(() => {
    if (!ready || !original.current || !canvas.current) return;
    const t = setTimeout(() => {
      const o = original.current!;
      const c = canvas.current!;
      c.width = o.width;
      c.height = o.height;
      c.getContext('2d')!.putImageData(removeBackground(o, tol), 0, 0);
    }, 60);
    return () => clearTimeout(t);
  }, [ready, tol]);
  async function save() {
    if (!canvas.current) return;
    setBusy(true);
    setError('');
    try {
      const blob = await new Promise<Blob | null>((r) => canvas.current!.toBlob(r, 'image/png'));
      if (!blob) throw Error('Falha ao gerar a imagem.');
      const base = asset.name.replace(/\.[^.]+$/, '').replace(/-sf$/, '');
      onDone(await upload(new File([blob], base + '-sf.png', { type: 'image/png' })));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogTitle>Tirar fundo da foto</DialogTitle>
        <DialogDescription>
          Apaga o fundo liso que encosta nas bordas. Se comer parte do produto, diminua a
          força; se sobrar fundo, aumente.
        </DialogDescription>
        <div className="bg-check">
          <canvas ref={canvas} />
        </div>
        <label className="field">
          <span>Força: {tol}</span>
          <input
            type="range"
            min={5}
            max={120}
            value={tol}
            onChange={(e) => setTol(Number(e.target.value))}
          />
        </label>
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        <div className="button-row">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!ready || busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : 'Usar foto sem fundo'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
