'use client';
import { useEffect, useRef, useState } from 'react';
import { compose, absolute, MAX_CANVAS_PX } from '@/lib/render';
import { MOBILE } from '@/lib/encarte';

/** Cada camada da prévia: no iPhone todas somadas têm um teto, e com zoom ele estourava. */
const LAYER_PX = MOBILE ? 5_000_000 : MAX_CANVAS_PX;
import {
  fullAdjust,
  PART_KEYS,
  type Mold,
  type Offer,
  type Box,
  type PartKey,
  type MoldElement,
} from '@/lib/encarte';

type EditPart = 'photo' | 'name' | 'price' | PartKey;
export type ValidityEdit = { x: number; y: number; w: number; h: number; size: number };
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
  onHoverSlot,
  onAdjust,
  zoom = 1,
  minZoom = 1,
  onZoom,
  validityActive = false,
  onValiditySelect,
  onValidityChange,
  activeElement,
  onElementSelect,
  onElementChange,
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
  /** Bloco sob o mouse (para colar foto nele); null ao sair. */
  onHoverSlot?: (local: number | null) => void;
  /** Edição direta do produto em destaque: mover e redimensionar foto, nome e selo. */
  onAdjust?: (local: number, patch: ReturnType<typeof fullAdjust>) => void;
  /** Ampliação só da prévia (1 = ajustada à largura). Ctrl + roda do mouse também amplia. */
  zoom?: number;
  /** Menor zoom permitido (tela cheia aceita menos que 1). */
  minZoom?: number;
  onZoom?: (zoom: number) => void;
  /** A validade pode ser selecionada, movida e redimensionada na prévia. */
  validityActive?: boolean;
  onValiditySelect?: (on: boolean) => void;
  onValidityChange?: (v: ValidityEdit) => void;
  /** Elementos livres: o ativo pode ser arrastado, girado e redimensionado. */
  activeElement?: string | null;
  onElementSelect?: (id: string | null) => void;
  onElementChange?: (e: MoldElement) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    wrapper = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  /** Já apareceu alguma cena: antes disso, avisa que está carregando em vez de ficar em branco. */
  const [ready, setReady] = useState(false);
  const callbacks = useRef({
    onSelect,
    onChange,
    onWarnings,
    onOfferSelect,
    onHoverSlot,
    onAdjust,
    onZoom,
    onValiditySelect,
    onValidityChange,
    onElementSelect,
    onElementChange,
  });
  /** Parte em edição (foto, nome, selo ou peça do selo); persiste enquanto a cena é refeita. */
  const part = useRef<EditPart>('photo');
  const zoomRef = useRef(zoom);
  /** Telas de toque: alças maiores para o dedo. */
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const rescale = useRef<(() => void) | null>(null);
  useEffect(() => {
    zoomRef.current = zoom;
    rescale.current?.();
  }, [zoom]);
  // Arrastar numa área vazia rola a arte (mouse e dedo); Espaço + arrastar também; pinça dá zoom.
  const pan = useRef<{ x: number; y: number; left: number; top: number; el: HTMLElement } | null>(
    null,
  );
  const panMoved = useRef(false);
  const minZoomRef = useRef(minZoom);
  useEffect(() => {
    minZoomRef.current = minZoom;
  }, [minZoom]);
  const panApi = useRef<{ start: (x: number, y: number) => void }>({ start: () => {} });
  useEffect(() => {
    const scroller = (): HTMLElement | null => {
      const w = wrapper.current;
      if (!w) return null;
      const fs = w.closest('.fs-body') as HTMLElement | null;
      const el = fs ?? (w.classList.contains('zoomed') ? w : null);
      return el && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
        ? el
        : null;
    };
    const start = (x: number, y: number) => {
      const el = scroller();
      panMoved.current = false;
      pan.current = el ? { x, y, left: el.scrollLeft, top: el.scrollTop, el } : null;
    };
    panApi.current = { start };
    const move = (x: number, y: number, ev: Event) => {
      const p = pan.current;
      if (!p) return;
      const dx = x - p.x,
        dy = y - p.y;
      if (!panMoved.current && Math.hypot(dx, dy) < 6) return;
      panMoved.current = true;
      p.el.scrollLeft = p.left - dx;
      p.el.scrollTop = p.top - dy;
      if (ev.cancelable) ev.preventDefault();
    };
    const mouseMove = (e: MouseEvent) => move(e.clientX, e.clientY, e);
    const touchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY, e);
    };
    const end = () => {
      pan.current = null;
      document.querySelector('.space-pan .konvajs-content')?.classList.remove('grabbing');
    };
    // Espaço (fora de campos de texto) liga a mãozinha: o mouse arrasta a arte inteira.
    let space = false;
    const area = () =>
      (wrapper.current?.closest('.fs-body') as HTMLElement | null) ?? wrapper.current;
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLInputElement ||
      t instanceof HTMLTextAreaElement ||
      t instanceof HTMLSelectElement;
    const keyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || typing(e.target) || !wrapper.current?.closest('.fs-body')) return;
      e.preventDefault();
      if (!space) {
        space = true;
        area()?.classList.add('space-pan');
      }
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      space = false;
      area()?.classList.remove('space-pan');
    };
    const spaceDown = (e: MouseEvent) => {
      if (space && e.button === 0) {
        e.preventDefault();
        start(e.clientX, e.clientY);
      }
    };
    const host = area();
    host?.addEventListener('mousedown', spaceDown);
    window.addEventListener('mousemove', mouseMove);
    window.addEventListener('touchmove', touchMove, { passive: false });
    window.addEventListener('mouseup', end);
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    return () => {
      host?.removeEventListener('mousedown', spaceDown);
      host?.classList.remove('space-pan');
      window.removeEventListener('mousemove', mouseMove);
      window.removeEventListener('touchmove', touchMove);
      window.removeEventListener('mouseup', end);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
    };
  }, []);
  // Ctrl (ou ⌘) + roda do mouse amplia só o encarte, sem ampliar a página.
  useEffect(() => {
    const el = wrapper.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const next = Math.min(
        3,
        Math.max(minZoomRef.current, zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1)),
      );
      callbacks.current.onZoom?.(Math.round(next * 100) / 100);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  /** Cena visível: só sai da tela quando a próxima já está desenhada, para não piscar. */
  const shown = useRef<(() => void) | null>(null);
  useEffect(() => () => shown.current?.(), []);
  useEffect(() => {
    callbacks.current = {
      onSelect,
      onChange,
      onWarnings,
      onOfferSelect,
      onHoverSlot,
      onAdjust,
      onZoom,
      onValiditySelect,
      onValidityChange,
      onElementSelect,
      onElementChange,
    };
  }, [
    onSelect,
    onChange,
    onWarnings,
    onOfferSelect,
    onHoverSlot,
    onAdjust,
    onZoom,
    onValiditySelect,
    onValidityChange,
    onElementSelect,
    onElementChange,
  ]);
  const clickable = Boolean(onOfferSelect),
    editsValidity = Boolean(onValidityChange),
    editsElements = Boolean(onElementChange);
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
        // W×H: medidas do fundo, em que os elementos são editados; a área de trabalho (frame)
        // pode ter outro tamanho, e as camadas de edição recebem a mesma escala da arte.
        const f = scene.frame;
        const W = f.W0,
          H = f.H0;
        const fit = { x: f.ox, y: f.oy, scaleX: f.s, scaleY: f.s };
        let lastWidth = 0;
        const scale = () => {
          const width = (wrapper.current?.clientWidth || 500) * zoomRef.current;
          if (Math.abs(width - lastWidth) < 0.5) return;
          lastWidth = width;
          const ratio = width / f.W;
          stage.width(width);
          stage.height(f.H * ratio);
          stage.scale({ x: ratio, y: ratio });
          // Nitidez da tela (densidade do aparelho) sem passar do limite de canvas do celular.
          const px = Math.min(
            window.devicePixelRatio || 1,
            Math.sqrt(LAYER_PX / (width * f.H * ratio)),
          );
          for (const l of stage.getLayers()) l.getCanvas().setPixelRatio(px);
          stage.draw();
        };
        // Redimensiona no próximo quadro: mudar a altura do canvas pode alterar a largura do
        // contêiner (barra de rolagem) e disparar o observador em laço.
        let frame = 0;
        const observer = new ResizeObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(scale);
        });
        if (wrapper.current) observer.observe(wrapper.current);
        rescale.current = scale;
        let buildEdit: () => void = () => {};
        // Área vazia: arrastar rola a arte. Peças editáveis e alças continuam sendo arrastadas.
        stage.on('mousedown touchstart', (e) => {
          panMoved.current = false;
          const t = e.target;
          // No toque, o Konva segura a rolagem da página em qualquer área da arte. Só o que
          // se arrasta (peça selecionada, alças) segura; no resto o dedo rola a página.
          if (t !== stage && !t.draggable() && !t.findAncestor('Transformer') && !t.attrs.dragsSlot)
            t.preventDefault(false);
          if (t !== stage && (t.draggable() || t.findAncestor('Transformer') || t.attrs.editorPart))
            return;
          const ev = e.evt as MouseEvent | TouchEvent;
          if ('touches' in ev && ev.touches.length > 1) return;
          const pt = 'touches' in ev ? ev.touches[0] : ev;
          panApi.current.start(pt.clientX, pt.clientY);
        });
        // Pinça com dois dedos amplia a arte (só na tela cheia; na página o navegador cuida).
        const box = stage.container();
        // Dedo que andou está rolando, não escolhendo: não abre nada ao soltar.
        let from = { x: 0, y: 0 };
        box.addEventListener(
          'touchstart',
          (e) => (from = { x: e.touches[0].clientX, y: e.touches[0].clientY }),
          { passive: true },
        );
        box.addEventListener(
          'touchmove',
          (e) => {
            const t = e.touches[0];
            if (Math.hypot(t.clientX - from.x, t.clientY - from.y) > 10) panMoved.current = true;
          },
          { passive: true },
        );
        // Toque curto: sem isto o navegador repete o toque como clique do mouse.
        box.addEventListener('touchend', (e) => {
          if (e.cancelable) e.preventDefault();
        });
        if (wrapper.current?.closest('.fs-editor')) {
          const gap = (t: TouchList) =>
            Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
          let pinch: { d: number; z: number } | null = null;
          const touchStart = (e: TouchEvent) => {
            if (e.touches.length === 2) {
              pan.current = null;
              pinch = { d: gap(e.touches), z: zoomRef.current };
            }
          };
          const touchMove = (e: TouchEvent) => {
            if (!pinch || e.touches.length !== 2) return;
            e.preventDefault();
            const z = Math.min(
              3,
              Math.max(minZoomRef.current, (pinch.z * gap(e.touches)) / pinch.d),
            );
            callbacks.current.onZoom?.(Math.round(z * 100) / 100);
          };
          const touchEnd = () => {
            pinch = null;
          };
          box.addEventListener('touchstart', touchStart, { passive: true });
          box.addEventListener('touchmove', touchMove, { passive: false });
          box.addEventListener('touchend', touchEnd);
        }
        scale();
        if (clickable && !selection) {
          const hits = new K.Layer(fit);
          stage.add(hits);
          mold.slots.forEach((s, i) => {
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
              callbacks.current.onHoverSlot?.(i);
              stage.container().style.cursor = 'pointer';
              if (!active) r.stroke('#2f4fd880').strokeWidth(4);
              hits.batchDraw();
            });
            r.on('mouseleave', () => {
              callbacks.current.onHoverSlot?.(null);
              stage.container().style.cursor = '';
              if (!active) r.stroke('transparent').strokeWidth(0);
              hits.batchDraw();
            });
            r.on('mousedown touchstart', () => {
              // Como no Canva: clicar na arte tira o cursor dos campos de texto.
              const el = document.activeElement;
              if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.blur();
            });
            r.on('click tap', () => {
              if (panMoved.current) return;
              // Dentro do selo, clicar no resto do bloco volta ao selo inteiro.
              if (active && PART_KEYS.includes(part.current as PartKey)) {
                part.current = 'price';
                buildEdit();
              } else callbacks.current.onOfferSelect?.(i);
            });
            hits.add(r);
          });
          hits.draw();
        }
        // Clicar fora de qualquer produto desmarca, como na Canva.
        if (clickable && !selection)
          stage.on('click tap', (e) => {
            if (panMoved.current) return;
            if (e.target === stage || e.target.getLayer() === scene.layer) {
              callbacks.current.onOfferSelect?.(null);
              callbacks.current.onValiditySelect?.(false);
            }
          });
        // Validade: clicar seleciona; arrastar move; as alças mudam o tamanho do texto.
        if (clickable && !selection && editsValidity) {
          const vl = new K.Layer(fit);
          stage.add(vl);
          // A seleção cobre só o texto; arrastar e redimensionar atualizam a caixa do molde.
          const mb = {
            x: mold.validity.x * W,
            y: mold.validity.y * H,
            w: mold.validity.w * W,
            h: mold.validity.h * H,
          };
          // Gôndola: uma faixa por cartaz. Qualquer uma pode ser escolhida; mexer numa
          // move a do molde (a primeira) e as outras acompanham.
          const moldBoxes = [mold.validity, ...(mold.extraValidity ?? [])].map((v) => ({
            x: v.x * W,
            y: v.y * H,
            w: v.w * W,
            h: v.h * H,
          }));
          const textBoxes = scene.validityBoxes.length ? scene.validityBoxes : [mb];
          textBoxes.forEach((box, i) => {
            const own = moldBoxes[i] ?? mb;
            // O que a faixa i ganhou de posição vale para a faixa do molde.
            const toFirst = (x: number, y: number) => ({
              x: mb.x + x - own.x,
              y: mb.y + y - own.y,
            });
            const r = new K.Rect({
              x: box.x,
              y: box.y,
              width: box.w,
              height: box.h,
              stroke: validityActive ? '#2f4fd8' : 'transparent',
              strokeWidth: 2,
              dash: [8, 6],
              fill: 'transparent',
              draggable: validityActive,
            });
            r.on('mouseenter', () => {
              stage.container().style.cursor = validityActive ? 'move' : 'pointer';
              if (!validityActive) r.stroke('#2f4fd880');
              vl.batchDraw();
            });
            r.on('mouseleave', () => {
              stage.container().style.cursor = '';
              if (!validityActive) r.stroke('transparent');
              vl.batchDraw();
            });
            r.on('click tap', (e) => {
              e.cancelBubble = true;
              if (panMoved.current) return;
              if (!validityActive) callbacks.current.onValiditySelect?.(true);
            });
            const size = (mold.style.validitySize ?? 100) / 100;
            r.on('dragend', () =>
              callbacks.current.onValidityChange?.({
                x: toFirst(own.x + r.x() - box.x, 0).x / W,
                y: toFirst(0, own.y + r.y() - box.y).y / H,
                w: mb.w / W,
                h: mb.h / H,
                size: size * 100,
              }),
            );
            r.on('transformend', () => {
              const ratio = (r.width() * r.scaleX()) / box.w;
              const w = own.w * ratio,
                h = own.h * ratio;
              const top = box.y + box.h / 2 - (box.h * ratio) / 2;
              const at = toFirst(box.x + box.w / 2 - w / 2, top + (own.y - box.y) * ratio);
              callbacks.current.onValidityChange?.({
                x: at.x / W,
                y: at.y / H,
                w: w / W,
                h: h / H,
                size: Math.min(400, Math.max(50, size * ratio * 100)),
              });
            });
            vl.add(r);
            if (validityActive) {
              vl.add(
                new K.Transformer({
                  nodes: [r],
                  rotateEnabled: false,
                  flipEnabled: false,
                  keepRatio: true,
                  centeredScaling: true,
                  enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
                  borderStroke: '#2f4fd8',
                  anchorStroke: '#2f4fd8',
                  anchorSize: coarse ? 22 : 9,
                  boundBoxFunc: (old, next) => (next.width < 40 || next.height < 10 ? old : next),
                }),
              );
            }
          });
          vl.draw();
        }
        // Produto em destaque: foto, nome e selo se movem e mudam de tamanho; clique duplo no
        // selo abre o selo por dentro (cifrão, número, centavos e unidade).
        const active = activeOffer ?? -1;
        let editLayer: InstanceType<typeof K.Layer> | null = null;
        buildEdit = () => {
          editLayer?.destroy();
          editLayer = null;
          if (!clickable || selection || active < 0 || !scene.boxes[active] || !offers[active])
            return;
          const info = scene.boxes[active],
            current = fullAdjust(offers[active]);
          const inside = PART_KEYS.includes(part.current as PartKey);
          type Target = { key: EditPart; box: Box; drag: boolean };
          const targets: Target[] = [];
          if (inside && info.parts)
            for (const k of PART_KEYS) targets.push({ key: k, box: info.parts[k], drag: true });
          else {
            if (info.photo) targets.push({ key: 'photo', box: info.photo, drag: true });
            targets.push({ key: 'name', box: info.name, drag: true });
            if (info.price) targets.push({ key: 'price', box: info.price, drag: true });
          }
          const layer = new K.Layer(fit);
          editLayer = layer;
          stage.add(layer);
          if (inside && info.price)
            layer.add(
              new K.Rect({
                ...{ x: info.price.x, y: info.price.y },
                width: info.price.w,
                height: info.price.h,
                stroke: '#2f4fd8',
                strokeWidth: 2,
                cornerRadius: info.price.h * 0.34,
                listening: false,
              }),
            );
          const transformer = new K.Transformer({
            rotateEnabled: false,
            flipEnabled: false,
            keepRatio: true,
            centeredScaling: true,
            enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
            borderStroke: '#2f4fd8',
            anchorStroke: '#2f4fd8',
            anchorSize: coarse ? 22 : 9,
            boundBoxFunc: (old, next) => (next.width < 14 || next.height < 10 ? old : next),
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
              draggable: t.drag,
            });
            r.on('mousedown touchstart', () => {
              part.current = t.key;
              transformer.nodes([r]);
              layer.batchDraw();
            });
            r.on('mouseenter', () => (stage.container().style.cursor = 'move'));
            r.on('mouseleave', () => (stage.container().style.cursor = ''));
            r.on('click tap', (e) => (e.cancelBubble = true));
            if (t.key === 'price')
              r.on('dblclick dbltap', () => {
                part.current = 'num';
                buildEdit();
              });
            const dx = () => r.x() - t.box.x,
              dy = () => r.y() - t.box.y;
            r.on('dragend', () => {
              const next = structuredClone(current);
              if (t.key === 'photo') {
                next.imageX += dx() / info.area.w;
                next.imageY += dy() / info.area.h;
              } else if (t.key === 'name') {
                next.nameX += dx() / info.area.w;
                next.nameY += dy() / info.area.h;
              } else if (t.key === 'price') {
                next.priceX += dx() / info.area.w;
                next.priceY += dy() / info.area.h;
              } else if (info.price) {
                next.parts[t.key].x += dx() / info.price.h;
                next.parts[t.key].y += dy() / info.price.h;
              }
              callbacks.current.onAdjust?.(active, next);
            });
            r.on('transformend', () => {
              const ratio = (r.width() * r.scaleX()) / t.box.w;
              const next = structuredClone(current);
              if (t.key === 'photo') next.image *= ratio;
              else if (t.key === 'name') next.name *= ratio;
              else if (t.key === 'price') next.price *= ratio;
              else next.parts[t.key].s *= ratio;
              callbacks.current.onAdjust?.(active, next);
            });
            layer.add(r);
            return { key: t.key, r };
          });
          layer.add(transformer);
          const first = rects.find((x) => x.key === part.current) || rects[0];
          if (first) {
            part.current = first.key;
            transformer.nodes([first.r]);
          }
          layer.draw();
        };
        buildEdit();
        // Elementos cortados pelo tamanho da arte (modo Preencher): contorno vermelho na prévia.
        if (scene.cuts.length) {
          const marks = new K.Layer({ ...fit, listening: false });
          for (const c of scene.cuts) {
            const b =
              c.index < 0
                ? scene.validityBox
                : c.part === 'produto'
                  ? scene.boxes[c.index]?.photo
                  : c.part === 'preço'
                    ? scene.boxes[c.index]?.price
                    : scene.boxes[c.index]?.name;
            if (b)
              marks.add(
                new K.Rect({
                  x: b.x,
                  y: b.y,
                  width: b.w,
                  height: b.h,
                  stroke: '#e11d48',
                  strokeWidth: 3 / f.s,
                  dash: [10 / f.s, 6 / f.s],
                }),
              );
          }
          stage.add(marks);
          marks.draw();
        }
        if (selection) {
          const outlines = new K.Layer(fit);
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
            r.on('click tap', () => {
              if (!panMoved.current) callbacks.current.onSelect?.({ index: i, part: 'slot' });
            });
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
          /** Área azul em edição; as áreas das partes por cima repassam o arrasto para ela. */
          let selectedRect: InstanceType<typeof K.Rect> | null = null;
          let dragged = false;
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
            selectedRect = r;
            r.on('dragstart', () => (dragged = true));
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
            // Encaixe magnético ao arrastar: bordas e centro da arte, margem e outros espaços.
            const L0 = -f.ox / f.s,
              T0 = -f.oy / f.s,
              R0 = (f.W - f.ox) / f.s,
              B0 = (f.H - f.oy) / f.s,
              mg = (mold.safeMargin ?? 0) / f.s;
            const others = mold.slots.filter((_, k) => k !== selection.index);
            const xs = [L0, L0 + mg, (L0 + R0) / 2, R0 - mg, R0].concat(
              others.flatMap((o) => [o.x * W, (o.x + o.w / 2) * W, (o.x + o.w) * W]),
            );
            const ys = [T0, T0 + mg, (T0 + B0) / 2, B0 - mg, B0].concat(
              others.flatMap((o) => [o.y * H, (o.y + o.h / 2) * H, (o.y + o.h) * H]),
            );
            const guides: InstanceType<typeof K.Line>[] = [];
            const clearGuides = () => {
              guides.splice(0).forEach((g) => g.destroy());
            };
            r.on('dragmove', () => {
              clearGuides();
              const th = 8 / (stage.scaleX() * f.s);
              const w = r.width() * r.scaleX(),
                h = r.height() * r.scaleY();
              const snap = (pos: number, size: number, targets: number[]) => {
                let best: { d: number; to: number; line: number } | null = null;
                for (const edge of [0, size / 2, size])
                  for (const t of targets) {
                    const d = Math.abs(pos + edge - t);
                    if (d < th && (!best || d < best.d)) best = { d, to: t - edge, line: t };
                  }
                return best;
              };
              const sx = snap(r.x(), w, xs),
                sy = snap(r.y(), h, ys);
              if (sx) {
                r.x(sx.to);
                guides.push(
                  new K.Line({
                    points: [sx.line, T0, sx.line, B0],
                    stroke: '#e11d48',
                    strokeWidth: 1 / (stage.scaleX() * f.s),
                    listening: false,
                  }),
                );
              }
              if (sy) {
                r.y(sy.to);
                guides.push(
                  new K.Line({
                    points: [L0, sy.line, R0, sy.line],
                    stroke: '#e11d48',
                    strokeWidth: 1 / (stage.scaleX() * f.s),
                    listening: false,
                  }),
                );
              }
              guides.forEach((g) => outlines.add(g));
            });
            r.on('dragend', clearGuides);
            r.on('dragend transformend', change);
          }
          // Margem de segurança: guia tracejada dentro da área da arte.
          if (mold.safeMargin) {
            const mg = mold.safeMargin / f.s;
            outlines.add(
              new K.Rect({
                x: -f.ox / f.s + mg,
                y: -f.oy / f.s + mg,
                width: f.W / f.s - mg * 2,
                height: f.H / f.s - mg * 2,
                stroke: '#e11d48',
                strokeWidth: 1.5 / f.s,
                dash: [12 / f.s, 8 / f.s],
                listening: false,
              }),
            );
          }
          // Cada parte do espaço (foto, nome, preço) e a validade também se escolhem direto na arte.
          const pick = (
            box: { x: number; y: number; w: number; h: number },
            text: string,
            next: Selection,
          ) => {
            const p = new K.Rect({
              x: box.x,
              y: box.y,
              width: box.w,
              height: box.h,
              stroke: '#0089ff',
              strokeWidth: 1.5,
              dash: [6, 4],
              fill: 'transparent',
              // Parte do editor: apertar aqui não rola a tela (o arrasto vai para o espaço).
              editorPart: true,
              dragsSlot: selection.part === 'slot' && next.part !== 'validity',
            });
            p.on('mouseenter', () => (stage.container().style.cursor = 'pointer'));
            p.on('mouseleave', () => (stage.container().style.cursor = 'default'));
            // Arrastar sobre uma parte move o espaço selecionado; clique simples escolhe a parte.
            p.on('mousedown touchstart', () => {
              dragged = false;
              if (selection.part === 'slot' && next.part !== 'validity') selectedRect?.startDrag();
            });
            p.on('click tap', () => {
              if (dragged || panMoved.current) {
                dragged = false;
                return;
              }
              callbacks.current.onSelect?.(next);
            });
            outlines.add(p);
            outlines.add(
              new K.Text({
                x: box.x + 3,
                y: box.y + 2,
                text,
                fontSize: Math.max(10, Math.min(16, box.h * 0.35)),
                fill: '#0089ff',
                listening: false,
              }),
            );
          };
          if (s) {
            (
              [
                ['image', 'Foto'],
                ['description', 'Nome'],
                ['price', 'Preço'],
              ] as const
            ).forEach(([k, t]) => {
              if (selection.part !== k)
                pick(absolute(s, s[k], W, H), t, { index: selection.index, part: k });
            });
          }
          if (selection.part !== 'validity')
            pick(
              {
                x: mold.validity.x * W,
                y: mold.validity.y * H,
                w: mold.validity.w * W,
                h: mold.validity.h * H,
              },
              'Validade',
              { index: selection.index, part: 'validity' },
            );
          outlines.draw();
        }
        // Elementos livres (texto, imagem, forma): clicar escolhe; o ativo arrasta, gira e
        // muda de tamanho. Travados não respondem ao clique (destrave na lista de camadas).
        if (editsElements && mold.elements?.length) {
          const el2 = new K.Layer(fit);
          stage.add(el2);
          for (const e of mold.elements) {
            if (e.locked) continue;
            const on = e.id === activeElement;
            const r = new K.Rect({
              x: e.x * W + (e.w * W) / 2,
              y: e.y * H + (e.h * H) / 2,
              offsetX: (e.w * W) / 2,
              offsetY: (e.h * H) / 2,
              width: e.w * W,
              height: e.h * H,
              rotation: e.rotation ?? 0,
              stroke: on ? '#a855f7' : 'transparent',
              strokeWidth: 2,
              dash: [8, 5],
              fill: 'transparent',
              draggable: on,
              editorPart: true,
            });
            r.on('mouseenter', () => {
              stage.container().style.cursor = on ? 'move' : 'pointer';
              if (!on) r.stroke('#a855f780');
              el2.batchDraw();
            });
            r.on('mouseleave', () => {
              stage.container().style.cursor = '';
              if (!on) r.stroke('transparent');
              el2.batchDraw();
            });
            r.on('click tap', (ev) => {
              ev.cancelBubble = true;
              if (!on && !panMoved.current) callbacks.current.onElementSelect?.(e.id);
            });
            // Centro e tamanho finais; limitados para o elemento não sumir da arte.
            const commit = () => {
              const w = Math.min(2.5, (r.width() * Math.abs(r.scaleX())) / W),
                h = Math.min(2.5, (r.height() * Math.abs(r.scaleY())) / H);
              const cx = Math.max(0, Math.min(1, r.x() / W)),
                cy = Math.max(0, Math.min(1, r.y() / H));
              callbacks.current.onElementChange?.({
                ...e,
                x: cx - w / 2,
                y: cy - h / 2,
                w,
                h,
                rotation: Math.round(r.rotation()) % 360,
              });
            };
            r.on('dragend', commit);
            r.on('transformend', commit);
            el2.add(r);
            if (on)
              el2.add(
                new K.Transformer({
                  nodes: [r],
                  rotateEnabled: true,
                  flipEnabled: false,
                  keepRatio: e.kind === 'image',
                  borderStroke: '#a855f7',
                  anchorStroke: '#a855f7',
                  anchorSize: coarse ? 22 : 9,
                  rotationSnaps: [0, 90, 180, 270],
                  boundBoxFunc: (old, next) =>
                    Math.abs(next.width) < 8 || Math.abs(next.height) < 8 ? old : next,
                }),
              );
          }
          el2.draw();
        }
        // Troca a cena antiga pela nova no mesmo quadro.
        el.style.display = '';
        shown.current?.();
        setError('');
        setReady(true);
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
  }, [
    mold,
    offers,
    validity,
    selection,
    selectedIds,
    clickable,
    activeOffer,
    validityActive,
    editsValidity,
    editsElements,
    activeElement,
    coarse,
  ]);
  return (
    <div ref={wrapper} className={'canvas-wrap' + (zoom > 1 ? ' zoomed' : '')}>
      {error && (
        <div role="alert" className="notice">
          {error}
        </div>
      )}
      {!ready && !error && (
        <p className="canvas-loading" role="status">
          Carregando a prévia…
        </p>
      )}
      <div ref={host} />
    </div>
  );
}
