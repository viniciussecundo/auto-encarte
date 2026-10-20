'use client';
import { useEffect, useRef, useState } from 'react';
import { compose, absolute } from '@/lib/render';
import { adjustment, type Mold, type Offer, type Box } from '@/lib/encarte';
export type Selection = {
  index: number;
  part: 'slot' | 'image' | 'description' | 'price' | 'validity';
};
export default function CanvasPreview({
  mold,
  offers = [],
  validity = '',
  selection,
  selectedIds,
  onSelect,
  onChange,
  onWarnings,
  activeOffer,
  onOfferSelect,
  onAdjust,
}: {
  mold: Mold;
  offers?: Offer[];
  validity?: string;
  selection?: Selection;
  selectedIds?: string[];
  onSelect?: (s: Selection) => void;
  onChange?: (m: Mold) => void;
  onWarnings?: (w: string[]) => void;
  /** Posição (nesta página) do produto em destaque na montagem. */
  activeOffer?: number | null;
  /** Torna cada produto clicável na prévia da montagem. */
  onOfferSelect?: (local: number | null) => void;
  /** Edição direta do produto em destaque: mover e redimensionar foto, nome e selo. */
  onAdjust?: (local: number, patch: ReturnType<typeof adjustment>) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    wrapper = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const callbacks = useRef({ onSelect, onChange, onWarnings, onOfferSelect, onAdjust });
  /** Parte em edição (foto, nome ou selo); persiste enquanto a cena é refeita. */
  const part = useRef<'photo' | 'name' | 'price'>('photo');
  /** Cena visível: só sai da tela quando a próxima já está desenhada, para não piscar. */
  const shown = useRef<(() => void) | null>(null);
  useEffect(() => () => shown.current?.(), []);
  useEffect(() => {
    callbacks.current = { onSelect, onChange, onWarnings, onOfferSelect, onAdjust };
  }, [onSelect, onChange, onWarnings, onOfferSelect, onAdjust]);
  const clickable = Boolean(onOfferSelect);
  useEffect(() => {
    let disposed = false;
    const el = document.createElement('div');
    el.style.display = 'none';
    host.current?.appendChild(el);
    // Mudanças em sequência (digitar, arrastar controles) viram uma só cena por quadro.
    let frame = 0;
    const start = new Promise<void>((resolve) => {
      frame = requestAnimationFrame(() => resolve());
    });
    start
      .then(() => (disposed ? null : compose(el, mold, offers, validity)))
      .then((scene) => {
        if (!scene) {
          el.remove();
          return;
        }
        if (disposed) {
          scene.stage.destroy();
          el.remove();
          return;
        }
        const { stage, K } = scene;
        callbacks.current.onWarnings?.(scene.warnings);
        const W = mold.background.width,
          H = mold.background.height;
        let lastWidth = 0;
        const scale = () => {
          const width = wrapper.current?.clientWidth || 500;
          if (Math.abs(width - lastWidth) < 0.5) return;
          lastWidth = width;
          const ratio = width / W;
          stage.width(width);
          stage.height(H * ratio);
          stage.scale({ x: ratio, y: ratio });
          stage.draw();
        };
        const observer = new ResizeObserver(scale);
        if (wrapper.current) observer.observe(wrapper.current);
        scale();
        if (clickable && !selection) {
          const hits = new K.Layer();
          stage.add(hits);
          mold.slots.slice(0, offers.length).forEach((s, i) => {
            const active = i === activeOffer;
            const r = new K.Rect({
              x: s.x * W,
              y: s.y * H,
              width: s.w * W,
              height: s.h * H,
              stroke: active ? '#2f4fd8' : 'transparent',
              strokeWidth: active ? 6 : 0,
              fill: active ? '#2f4fd812' : 'transparent',
            });
            r.on('mouseenter', () => {
              stage.container().style.cursor = 'pointer';
              if (!active) r.stroke('#2f4fd880').strokeWidth(4);
              hits.batchDraw();
            });
            r.on('mouseleave', () => {
              stage.container().style.cursor = '';
              if (!active) r.stroke('transparent').strokeWidth(0);
              hits.batchDraw();
            });
            r.on('click tap', () => callbacks.current.onOfferSelect?.(i));
            hits.add(r);
          });
          hits.draw();
        }
        // Clicar fora de qualquer produto desmarca, como na Canva.
        if (clickable && !selection)
          stage.on('click tap', (e) => {
            if (e.target === stage || e.target.getLayer() === scene.layer)
              callbacks.current.onOfferSelect?.(null);
          });
        const active = activeOffer ?? -1;
        if (clickable && !selection && active >= 0 && scene.boxes[active] && offers[active]) {
          const info = scene.boxes[active],
            current = adjustment(offers[active]);
          const targets = [
            { key: 'photo' as const, box: info.photo, field: 'image' as const },
            { key: 'name' as const, box: info.name, field: 'name' as const },
            { key: 'price' as const, box: info.price, field: 'price' as const },
          ].filter((t): t is typeof t & { box: Box } => Boolean(t.box));
          const layer = new K.Layer();
          stage.add(layer);
          const transformer = new K.Transformer({
            rotateEnabled: false,
            flipEnabled: false,
            keepRatio: true,
            centeredScaling: true,
            enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
            borderStroke: '#2f4fd8',
            anchorStroke: '#2f4fd8',
            anchorSize: 9,
            boundBoxFunc: (old, next) => (next.width < 20 || next.height < 14 ? old : next),
          });
          const rects = targets.map((t) => {
            const r = new K.Rect({
              x: t.box.x,
              y: t.box.y,
              width: t.box.w,
              height: t.box.h,
              stroke: '#2f4fd855',
              strokeWidth: 2,
              dash: [8, 6],
              fill: 'transparent',
              draggable: t.key === 'photo',
            });
            r.on('mousedown touchstart', () => {
              part.current = t.key;
              transformer.nodes([r]);
              layer.batchDraw();
            });
            r.on(
              'mouseenter',
              () => (stage.container().style.cursor = t.key === 'photo' ? 'move' : 'pointer'),
            );
            r.on('mouseleave', () => (stage.container().style.cursor = ''));
            r.on('click tap', (e) => (e.cancelBubble = true));
            r.on('dragend', () => {
              callbacks.current.onAdjust?.(active, {
                ...current,
                imageX: current.imageX + (r.x() - t.box.x) / info.area.w,
                imageY: current.imageY + (r.y() - t.box.y) / info.area.h,
              });
            });
            r.on('transformend', () => {
              const ratio = (r.width() * r.scaleX()) / t.box.w;
              callbacks.current.onAdjust?.(active, {
                ...current,
                [t.field]: current[t.field] * ratio,
              });
            });
            layer.add(r);
            return { key: t.key, r };
          });
          layer.add(transformer);
          const first = rects.find((x) => x.key === part.current) || rects[0];
          if (first) transformer.nodes([first.r]);
          layer.draw();
        }
        if (selection) {
          const outlines = new K.Layer();
          stage.add(outlines);
          mold.slots.forEach((s, i) => {
            const r = new K.Rect({
              x: s.x * W,
              y: s.y * H,
              width: s.w * W,
              height: s.h * H,
              stroke: i === selection.index || selectedIds?.includes(s.id) ? '#176c4e' : '#899c92',
              strokeWidth: 2,
              fill: selectedIds?.includes(s.id) ? '#176c4e30' : '#176c4e08',
            });
            r.on('click tap', () => callbacks.current.onSelect?.({ index: i, part: 'slot' }));
            outlines.add(r);
            outlines.add(
              new K.Text({
                x: s.x * W + 5,
                y: s.y * H + 4,
                text: String(i + 1),
                fontSize: 18,
                fill: '#176c4e',
                listening: false,
              }),
            );
          });
          const s = mold.slots[selection.index];
          const b =
            selection.part === 'validity'
              ? {
                  x: mold.validity.x * W,
                  y: mold.validity.y * H,
                  w: mold.validity.w * W,
                  h: mold.validity.h * H,
                }
              : s
                ? selection.part === 'slot'
                  ? { x: s.x * W, y: s.y * H, w: s.w * W, h: s.h * H }
                  : absolute(s, s[selection.part], W, H)
                : null;
          if (b) {
            const r = new K.Rect({
              x: b.x,
              y: b.y,
              width: b.w,
              height: b.h,
              stroke: '#0089ff',
              strokeWidth: 3,
              fill: '#0089ff15',
              draggable: true,
            });
            outlines.add(r);
            const t = new K.Transformer({
              nodes: [r],
              rotateEnabled: false,
              flipEnabled: false,
              keepRatio: false,
              enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
              boundBoxFunc: (old, next) => (next.width < 10 || next.height < 10 ? old : next),
            });
            outlines.add(t);
            const change = () => {
              const next = structuredClone(mold);
              const raw = {
                x: r.x() / W,
                y: r.y() / H,
                w: (r.width() * r.scaleX()) / W,
                h: (r.height() * r.scaleY()) / H,
              };
              const clamp = (v: Box): Box => {
                const x = Math.max(0, Math.min(0.99, v.x)),
                  y = Math.max(0, Math.min(0.99, v.y));
                return {
                  x,
                  y,
                  w: Math.max(0.005, Math.min(1 - x, v.w)),
                  h: Math.max(0.005, Math.min(1 - y, v.h)),
                };
              };
              if (selection.part === 'validity') next.validity = clamp(raw);
              else if (selection.part === 'slot')
                Object.assign(next.slots[selection.index], clamp(raw));
              else if (s)
                next.slots[selection.index][selection.part] = clamp({
                  x: (raw.x - s.x) / s.w,
                  y: (raw.y - s.y) / s.h,
                  w: raw.w / s.w,
                  h: raw.h / s.h,
                });
              callbacks.current.onChange?.(next);
            };
            r.on('dragend transformend', change);
          }
          outlines.draw();
        }
        // Troca a cena antiga pela nova no mesmo quadro.
        el.style.display = '';
        shown.current?.();
        setError('');
        shown.current = () => {
          observer.disconnect();
          stage.destroy();
          el.remove();
        };
      })
      .catch((e) => {
        if (!disposed) setError(e.message);
        el.remove();
      });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      if (el.style.display === 'none') el.remove();
    };
  }, [mold, offers, validity, selection, selectedIds, clickable, activeOffer]);
  return (
    <div ref={wrapper} className="canvas-wrap">
      {error && (
        <div role="alert" className="notice">
          {error}
        </div>
      )}
      <div ref={host} />
    </div>
  );
}
