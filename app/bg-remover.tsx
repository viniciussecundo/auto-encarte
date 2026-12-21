'use client';
import { arrowNav } from './fields';
import { useEffect, useRef, useState } from 'react';
import { Crop, Eraser, Paintbrush, Undo2, Wand2, Sparkles, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { brush, crop, removeBackground, wandErase } from '@/lib/bg-remove';
import { upload } from '@/lib/client';
import type { Asset } from '@/lib/encarte';

type Tool = 'auto' | 'wand' | 'erase' | 'restore' | 'crop';
const tools: [Tool, string, string, typeof Crop][] = [
  ['auto', 'Fundo automático', 'Apaga o fundo liso que encosta nas bordas', Sparkles],
  ['wand', 'Varinha', 'Clique numa área: some ela e tudo da mesma cor encostado', Wand2],
  ['erase', 'Borracha', 'Passe o pincel no que quer apagar', Eraser],
  ['restore', 'Restaurar', 'Passe o pincel para devolver o que sumiu', Paintbrush],
  ['crop', 'Cortar', 'Arraste um retângulo e aplique o corte', Crop],
];

/** Recorte da foto do produto: fundo automático, varinha, borracha/restaurar e corte. */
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
  /** Foto sem fundo apagado (já cortada): referência para restaurar. */
  const base = useRef<ImageData | null>(null);
  /** Imagem em edição. */
  const work = useRef<ImageData | null>(null);
  const history = useRef<{ base: ImageData; work: ImageData }[]>([]);
  const [tool, setTool] = useState<Tool>('auto');
  const [tol, setTol] = useState(40);
  const [size, setSize] = useState(4);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [steps, setSteps] = useState(0);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  /** Tamanho da imagem em edição (para o retângulo de corte e o pincel). */
  const [dims, setDims] = useState({ w: 1, h: 1 });

  const draw = () => {
    const c = canvas.current,
      w = work.current;
    if (!c || !w) return;
    if (c.width !== w.width || c.height !== w.height) {
      c.width = w.width;
      c.height = w.height;
    }
    c.getContext('2d')!.putImageData(w, 0, 0);
  };
  /** Guarda o estado atual para poder desfazer. */
  const remember = () => {
    if (!base.current || !work.current) return;
    history.current.push({
      base: base.current,
      work: new ImageData(
        new Uint8ClampedArray(work.current.data),
        work.current.width,
        work.current.height,
      ),
    });
    if (history.current.length > 30) history.current.shift();
    setSteps(history.current.length);
  };

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      base.current = ctx.getImageData(0, 0, c.width, c.height);
      work.current = removeBackground(base.current, 40);
      setDims({ w: c.width, h: c.height });
      setSize(Math.max(2, Math.round(Math.min(c.width, c.height) * 0.03)));
      setReady(true);
    };
    img.onerror = () => setError('Não foi possível abrir a imagem.');
    img.src = '/api/assets/' + asset.id;
  }, [asset.id]);
  useEffect(() => {
    if (ready) draw();
  }, [ready]);

  /** Ponto do mouse em px da imagem. */
  const at = (e: React.PointerEvent) => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    };
  };
  const down = (e: React.PointerEvent) => {
    if (!ready || !work.current || !base.current) return;
    const p = at(e);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (tool === 'wand') {
      remember();
      work.current = wandErase(work.current, p.x, p.y, tol);
      draw();
    } else if (tool === 'erase' || tool === 'restore') {
      remember();
      drag.current = p;
      brush(work.current, base.current, p.x, p.y, size, tool === 'erase');
      draw();
    } else if (tool === 'crop') {
      drag.current = p;
      setBox({ x: p.x, y: p.y, w: 0, h: 0 });
    }
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current || !work.current || !base.current) return;
    const p = at(e);
    if (tool === 'erase' || tool === 'restore') {
      // Pinta também entre os pontos, para o traço não ficar pontilhado.
      const from = drag.current;
      const n = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / (size / 2)));
      for (let k = 1; k <= n; k++)
        brush(
          work.current,
          base.current,
          from.x + ((p.x - from.x) * k) / n,
          from.y + ((p.y - from.y) * k) / n,
          size,
          tool === 'erase',
        );
      drag.current = p;
      draw();
    } else if (tool === 'crop') {
      const s = drag.current;
      setBox({
        x: Math.min(s.x, p.x),
        y: Math.min(s.y, p.y),
        w: Math.abs(p.x - s.x),
        h: Math.abs(p.y - s.y),
      });
    }
  };
  const up = () => {
    drag.current = null;
  };
  function applyCrop() {
    if (!box || box.w < 4 || box.h < 4 || !work.current || !base.current) return;
    remember();
    base.current = crop(base.current, box);
    work.current = crop(work.current, box);
    setDims({ w: work.current.width, h: work.current.height });
    setBox(null);
    draw();
  }
  function applyAuto(value: number) {
    if (!base.current) return;
    remember();
    work.current = removeBackground(base.current, value);
    draw();
  }
  function undo() {
    const last = history.current.pop();
    if (!last) return;
    base.current = last.base;
    work.current = last.work;
    setDims({ w: last.work.width, h: last.work.height });
    setSteps(history.current.length);
    setBox(null);
    draw();
  }
  function restart() {
    if (!base.current) return;
    remember();
    work.current = new ImageData(
      new Uint8ClampedArray(base.current.data),
      base.current.width,
      base.current.height,
    );
    draw();
  }
  async function save() {
    if (!canvas.current) return;
    setBusy(true);
    setError('');
    try {
      const blob = await new Promise<Blob | null>((r) => canvas.current!.toBlob(r, 'image/png'));
      if (!blob) throw Error('Falha ao gerar a imagem.');
      const name = asset.name.replace(/\.[^.]+$/, '').replace(/-sf$/, '');
      onDone(await upload(new File([blob], name + '-sf.png', { type: 'image/png' })));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }
  const cssBox = box
    ? {
        left: (box.x / dims.w) * 100 + '%',
        top: (box.y / dims.h) * 100 + '%',
        width: (box.w / dims.w) * 100 + '%',
        height: (box.h / dims.h) * 100 + '%',
      }
    : null;
  const current = tools.find((t) => t[0] === tool)!;
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-2xl photo-editor">
        <DialogTitle>Recortar a foto</DialogTitle>
        <DialogDescription>{current[2]}.</DialogDescription>
        <div className="bg-tools" role="radiogroup" aria-label="Ferramenta" onKeyDown={arrowNav}>
          {tools.map(([t, label, hint, Icon]) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tool === t}
              tabIndex={tool === t ? 0 : -1}
              title={hint}
              onClick={() => {
                setTool(t);
                setBox(null);
              }}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
        <div className="bg-check">
          <div className="bg-stage">
            <canvas
              ref={canvas}
              className={'bg-canvas tool-' + tool}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerLeave={up}
            />
            {cssBox && <div className="bg-crop" style={cssBox} />}
          </div>
        </div>
        {(tool === 'auto' || tool === 'wand') && (
          <label className="field">
            <span>
              Força: {tol}{' '}
              {tool === 'auto' ? '(mais força apaga mais)' : '(vale para o próximo clique)'}
            </span>
            <input
              type="range"
              min={5}
              max={120}
              value={tol}
              onChange={(e) => setTol(Number(e.target.value))}
              onPointerUp={() => tool === 'auto' && applyAuto(tol)}
              onKeyUp={() => tool === 'auto' && applyAuto(tol)}
            />
          </label>
        )}
        {(tool === 'erase' || tool === 'restore') && (
          <label className="field">
            <span>Tamanho do pincel: {size}px</span>
            <input
              type="range"
              min={1}
              max={Math.max(20, Math.round(dims.w / 6))}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
            />
          </label>
        )}
        {tool === 'crop' && (
          <Button variant="outline" disabled={!box || box.w < 4 || box.h < 4} onClick={applyCrop}>
            <Crop /> Aplicar corte
          </Button>
        )}
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        <div className="button-row">
          <Button variant="ghost" disabled={!steps} onClick={undo}>
            <Undo2 /> Desfazer
          </Button>
          <Button
            variant="ghost"
            disabled={!ready}
            onClick={restart}
            title="Volta a foto inteira, sem apagar nada"
          >
            <RotateCcw /> Sem recorte
          </Button>
          <span className="imp-sp" />
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!ready || busy} onClick={() => void save()}>
            {busy ? 'Salvando…' : 'Usar esta foto'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
