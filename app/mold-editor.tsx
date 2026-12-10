'use client';
import { friendlyError } from '@/lib/stale';
import { upload } from '@/lib/client';
import { FEED_CAMPAIGNS } from '@/lib/feed';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Choice, TextField } from './fields';
import CanvasPreview, { type Selection } from './canvas-preview';
import {
  days,
  clientOf,
  clientOptions,
  NEW_CLIENT,
  type Client,
  grid,
  moldProblems,
  priceStyleOf,
  slotColors,
  uid,
  type Box,
  type Mold,
  type Offer,
  type Product,
  type SlotColors,
  ARTBOARD_MAX,
  FONTS,
  CANVA_PRICE_LOOK,
  newElement,
  applyTheme,
  themeFrom,
  type Theme,
  type MoldElement,
  ARTBOARD_PRESETS,
  type Artboard,
  type ArtboardPreset,
  type Align,
  alignToPage,
  distribute,
  elementFromPx,
  elementPx,
  frame,
  lockRatio,
} from '@/lib/encarte';
const boxKeys = ['x', 'y', 'w', 'h'] as const;
const labels = { x: 'Esquerda %', y: 'Topo %', w: 'Largura %', h: 'Altura %' };
/** Linhas e colunas atuais: linhas pela altura; colunas = a linha com mais espaços. */
function gridSize(slots: Box[]) {
  const byRow = new Map<number, number>();
  for (const s of slots) {
    const k = Math.round(s.y * 1000);
    byRow.set(k, (byRow.get(k) ?? 0) + 1);
  }
  return { rows: Math.max(1, byRow.size), cols: Math.max(1, ...byRow.values()) };
}
/** Passos do histórico: mudanças a menos de 0,6 s da anterior entram no mesmo passo. */
let lastPush = 0;
function historyTick() {
  const now = Date.now(),
    fresh = now - lastPush > 600;
  lastPush = now;
  return fresh;
}
function historyReset() {
  lastPush = 0;
}
export default function MoldEditor({
  initial,
  products,
  onSave,
  onClose,
  edition = false,
  offers,
  clients,
  onNewClient,
  themes = [],
  onSaveTheme,
}: {
  initial: Mold;
  /** Clientes para escolher o dono do molde (só no cadastro, não no encarte). */
  clients?: Client[];
  onNewClient?: (done: (id: string) => void) => void;
  products: Product[];
  /** Produtos reais da página do encarte, para a prévia mostrar o resultado de verdade. */
  offers?: Offer[];
  onSave: (m: Mold) => Promise<void>;
  onClose: () => void;
  edition?: boolean;
  /** Temas salvos (Natal, Black Friday…) para aplicar com um clique. */
  themes?: Theme[];
  onSaveTheme?: (t: Omit<Theme, 'version'>) => Promise<Theme>;
}) {
  const [m, setRaw] = useState<Mold>(structuredClone(initial)),
    [tab, setTab] = useState<'slots' | 'colors' | 'style' | 'art' | 'size'>('slots'),
    /** Tamanho da arte em teste: só vira definitivo numa cópia do molde. */
    [size, setSize] = useState<Artboard | undefined>(initial.artboard),
    [cutNotes, setCutNotes] = useState<string[]>([]),
    [lock, setLock] = useState(false),
    [selection, setSelection] = useState<Selection>({ index: 0, part: 'slot' }),
    [rows, setRows] = useState(gridSize(initial.slots).rows),
    [cols, setCols] = useState(gridSize(initial.slots).cols),
    [area, setArea] = useState<Box>({ x: 0.015, y: 0.09, w: 0.97, h: 0.89 }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [zoom, setZoom] = useState(100),
    [reading, setReading] = useState(false),
    [themeName, setThemeName] = useState(''),
    [feedPreview, setFeedPreview] = useState<string | null>(null);
  // Histórico para Desfazer/Refazer (Ctrl+Z / Ctrl+Y). Mudanças seguidas (arrastar um
  // controle) em menos de 0,6 s viram um passo só.
  const [hist, setHist] = useState<{ past: Mold[]; future: Mold[] }>({ past: [], future: [] });
  function setM(next: Mold | ((cur: Mold) => Mold)) {
    if (historyTick()) setHist((h) => ({ past: [...h.past.slice(-49), m], future: [] }));
    setRaw(next);
  }
  function undo() {
    const prev = hist.past.at(-1);
    if (!prev) return;
    setHist({ past: hist.past.slice(0, -1), future: [m, ...hist.future] });
    historyReset();
    setRaw(prev);
  }
  function redo() {
    const next = hist.future[0];
    if (!next) return;
    setHist({ past: [...hist.past, m], future: hist.future.slice(1) });
    historyReset();
    setRaw(next);
  }
  const keys = useRef({ undo, redo });
  useEffect(() => {
    keys.current = { undo, redo };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'TEXTAREA' ||
          (t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text'))
      )
        return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        keys.current.undo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        keys.current.redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  function applyGrid(box: Box) {
    if (
      !Number.isInteger(rows) ||
      !Number.isInteger(cols) ||
      rows < 1 ||
      cols < 1 ||
      rows * cols > 100
    ) {
      setError('Use de 1 a 100 espaços.');
      return;
    }
    setError('');
    const slots = grid(rows, cols, box);
    const inner = m.slots[0];
    setM({
      ...m,
      slots: inner
        ? slots.map((s) => ({
            ...s,
            image: inner.image,
            description: inner.description,
            price: inner.price,
          }))
        : slots,
    });
    setSelected([slots[0].id]);
    setSelection({ index: 0, part: 'slot' });
  }
  /** Área ocupada hoje pelos espaços: a nova grade fica no mesmo lugar. */
  const slotsArea = (): Box => {
    if (!m.slots.length) return area;
    const x = Math.min(...m.slots.map((s) => s.x)),
      y = Math.min(...m.slots.map((s) => s.y));
    return {
      x,
      y,
      w: Math.max(...m.slots.map((s) => s.x + s.w)) - x,
      h: Math.max(...m.slots.map((s) => s.y + s.h)) - y,
    };
  };
  /** Relê a grade na arte de fundo (linhas cinza no branco), mantendo o desenho interno dos espaços. */
  async function readGrid() {
    setError('');
    setReading(true);
    try {
      const { artToCanvas, canvasPixels, detectGrid } = await import('@/lib/register');
      const res = await fetch('/api/assets/' + encodeURIComponent(m.background.id));
      if (!res.ok) throw Error('Não foi possível abrir a arte de fundo.');
      const blob = await res.blob();
      const { canvas } = await artToCanvas(new File([blob], 'fundo', { type: blob.type }), 1250);
      const found = detectGrid(canvasPixels(canvas));
      if (!found)
        throw Error(
          'Não achei a grade: a arte precisa de um fundo branco dividido por linhas cinza. Use "Gerar ou substituir grade".',
        );
      const inner = m.slots[0];
      const slots = found.slots.map((s) => ({
        ...s,
        ...(inner && { image: inner.image, description: inner.description, price: inner.price }),
        id: uid(),
      }));
      setM({ ...m, slots });
      setRows(found.rows);
      setCols(found.columns);
      setSelected([slots[0].id]);
      setSelection({ index: 0, part: 'slot' });
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setReading(false);
    }
  }
  const [selected, setSelected] = useState<string[]>([initial.slots[0]?.id].filter(Boolean));
  // Lista estável entre renderizações: a prévia só é refeita quando a seleção muda de fato.
  const activeIds = useMemo(() => {
    const kept = selected.filter((id) => m.slots.some((s) => s.id === id));
    return kept.length ? kept : [m.slots[selection.index]?.id].filter(Boolean);
  }, [selected, m.slots, selection.index]);
  /** Envia uma arte nova: fundo do encarte (mantém espaços) ou fundo dos posts de Feed. */
  async function swapBackground(file: File | undefined, target: 'mold' | 'feed') {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const a = await upload(file);
      if (target === 'feed') {
        setM((cur) => ({ ...cur, style: { ...cur.style, feedImage: a, feedTheme: 'custom' } }));
        return;
      }
      const r0 = m.background.width / m.background.height,
        r1 = a.width / a.height;
      setM((cur) => ({ ...cur, background: a }));
      if (Math.abs(r0 - r1) / r0 > 0.02)
        setError(
          'Fundo trocado, mas a proporção é diferente da arte anterior: confira se os espaços ficaram no lugar.',
        );
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  const [activeEl, setActiveEl] = useState<string | null>(null);
  const elements = m.elements ?? [];
  function setElements(list: MoldElement[]) {
    setM({ ...m, elements: list });
  }
  function patchElement(next: MoldElement) {
    setElements(elements.map((e) => (e.id === next.id ? next : e)));
  }
  async function addElement(kind: MoldElement['kind'], file?: File) {
    setError('');
    try {
      const asset = file ? await upload(file) : undefined;
      const e = newElement(kind, asset);
      setM((cur) => ({ ...cur, elements: [...(cur.elements ?? []), e] }));
      setActiveEl(e.id);
    } catch (err) {
      setError(friendlyError(err));
    }
  }
  function select(s: Selection) {
    setActiveEl(null);
    setSelection(s);
    if (!activeIds.includes(m.slots[s.index]?.id))
      setSelected([m.slots[s.index]?.id].filter(Boolean));
  }
  function toggle(id: string, index: number) {
    if (activeIds.includes(id)) {
      const remaining = activeIds.filter((x) => x !== id);
      if (!remaining.length) return;
      setSelected(remaining);
      if (selection.index === index)
        setSelection({ ...selection, index: m.slots.findIndex((s) => s.id === remaining[0]) });
    } else {
      setSelected([...activeIds, id]);
      setSelection({ ...selection, index });
    }
  }
  const sample = useMemo<Offer[]>(
    () =>
      offers?.length
        ? offers
        : m.slots.map((_, i) => ({
            id: String(i),
            original: '',
            description: products[i % Math.max(products.length, 1)]?.name || 'PRODUTO DE EXEMPLO',
            cents: 1598,
            unit: 'CADA',
            assets: products[i % Math.max(products.length, 1)]?.assets || [],
            confirmed: true,
          })),
    [products, m.slots, offers],
  );
  const box =
    selection.part === 'validity'
      ? m.validity
      : selection.part === 'slot'
        ? m.slots[selection.index]
        : m.slots[selection.index]?.[selection.part];
  function updateBox(next: Box) {
    setError('');
    const n = structuredClone(m);
    if (selection.part === 'validity') {
      n.validity = next;
      setM(n);
      return;
    }
    const origin = m.slots[selection.index];
    if (!origin) return;
    const ids = activeIds.includes(origin.id) ? activeIds : [origin.id];
    for (const slot of n.slots) {
      if (!ids.includes(slot.id)) continue;
      if (selection.part === 'slot') {
        for (const k of boxKeys) slot[k] += next[k] - origin[k];
      } else slot[selection.part] = { ...next };
      const v = selection.part === 'slot' ? slot : slot[selection.part];
      if (v.x < 0 || v.y < 0 || v.w <= 0 || v.h <= 0 || v.x + v.w > 1.001 || v.y + v.h > 1.001) {
        setError(
          'O ajuste ultrapassa os limites de um dos espaços selecionados. Reduza o deslocamento ou tamanho.',
        );
        return;
      }
    }
    setM(n);
  }
  function canvasChange(next: Mold) {
    const slot = next.slots[selection.index];
    updateBox(
      selection.part === 'validity'
        ? next.validity
        : selection.part === 'slot'
          ? slot
          : slot[selection.part],
    );
  }
  const boxInputs = (b: Box, change: (v: Box) => void) => (
    <div className="four-fields">
      {boxKeys.map((k) => (
        <label key={k} className="field">
          <span>{labels[k]}</span>
          <Input
            type="number"
            min={0}
            max={100}
            step="any"
            // Mostra até 6 casas: o valor guardado não é arredondado ao editar.
            value={Number((b[k] * 100).toFixed(6))}
            onChange={(e) => change({ ...b, [k]: Number(e.target.value) / 100 })}
          />
        </label>
      ))}
    </div>
  );
  /** Molde como aparece na prévia (com o tamanho em teste). */
  const shown = size === m.artboard ? m : { ...m, artboard: size };
  /** Painel de Posição, como no Canva: px da área de trabalho, sem arredondar o que é salvo. */
  function positionPanel() {
    const px = elementPx(shown, selection.index, selection.part);
    if (!px) return null;
    const f = frame(shown);
    const margin = m.safeMargin ?? 0;
    const setPx = (next: Box) =>
      updateBox(elementFromPx(shown, selection.index, selection.part, next));
    const outside =
      px.x < margin - 0.01 ||
      px.y < margin - 0.01 ||
      px.x + px.w > f.W - margin + 0.01 ||
      px.y + px.h > f.H - margin + 0.01;
    const many = selection.part === 'slot' && activeIds.length >= 3;
    const distributeSlots = (axis: 'x' | 'y') => {
      const ids = activeIds;
      const idx = ids.map((id) => m.slots.findIndex((s) => s.id === id)).filter((i) => i >= 0);
      const boxes = idx.map((i) => elementPx(shown, i, 'slot')!);
      const done = distribute(boxes, axis);
      const n = structuredClone(m);
      idx.forEach((i, k) => {
        const fr = elementFromPx(shown, i, 'slot', done[k]);
        const dx = fr.x - n.slots[i].x,
          dy = fr.y - n.slots[i].y;
        n.slots[i].x += dx;
        n.slots[i].y += dy;
      });
      setM(n);
    };
    return (
      <div className="position-panel">
        <div className="four-fields">
          {(
            [
              ['x', 'X (px)'],
              ['y', 'Y (px)'],
              ['w', 'Largura (px)'],
              ['h', 'Altura (px)'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="field">
              <span>{label}</span>
              <Input
                type="number"
                step="any"
                value={Number(px[k].toFixed(2))}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isFinite(v)) return;
                  setPx(
                    lock && (k === 'w' || k === 'h') && v > 0
                      ? lockRatio(px, k, v)
                      : { ...px, [k]: v },
                  );
                }}
              />
            </label>
          ))}
        </div>
        <label className="dl-switch">
          <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
          Travar proporção
        </label>
        <div className="align-row" role="group" aria-label="Alinhar à página">
          {(
            [
              ['left', 'Esquerda'],
              ['center', 'Centro'],
              ['right', 'Direita'],
              ['top', 'Topo'],
              ['middle', 'Meio'],
              ['bottom', 'Base'],
            ] as [Align, string][]
          ).map(([how, label]) => (
            <Button
              key={how}
              size="sm"
              variant="outline"
              title={'Alinhar à ' + label.toLowerCase() + ' da página'}
              onClick={() => setPx(alignToPage(f, px, how, margin))}
            >
              {label}
            </Button>
          ))}
        </div>
        {many && (
          <div className="align-row" role="group" aria-label="Distribuir">
            <Button size="sm" variant="outline" onClick={() => distributeSlots('x')}>
              Distribuir na horizontal
            </Button>
            <Button size="sm" variant="outline" onClick={() => distributeSlots('y')}>
              Distribuir na vertical
            </Button>
          </div>
        )}
        <label className="field">
          <span>Margem de segurança (px) · guia tracejada na prévia</span>
          <Input
            type="number"
            min={0}
            step="any"
            value={margin}
            onChange={(e) =>
              setM({ ...m, safeMargin: Math.max(0, Number(e.target.value) || 0) || undefined })
            }
          />
        </label>
        {outside && margin > 0 && (
          <p className="notice small">Este elemento passa da margem de segurança.</p>
        )}
        <p className="small">
          Área da arte: {Math.round(f.W)} × {Math.round(f.H)} px. Arraste na prévia: o elemento
          encaixa nas bordas, no centro, na margem e nos outros espaços.
        </p>
      </div>
    );
  }
  const colorKeys = [
    ['text', 'Descrição'],
    ['priceBg', 'Fundo do preço'],
    ['priceText', 'Texto do preço'],
  ] as const;
  const referenceSlot = m.slots.find((s) => activeIds.includes(s.id)) || m.slots[selection.index];
  const selectedColors = referenceSlot
    ? slotColors(m, referenceSlot)
    : { text: m.style.text, priceBg: m.style.priceBg, priceText: m.style.priceText };
  const hasColorOverrides = m.slots.some(
    (s) => activeIds.includes(s.id) && s.colors && Object.keys(s.colors).length,
  );
  function applySlotColor(key: keyof SlotColors, value: string) {
    setM({
      ...m,
      slots: m.slots.map((s) =>
        activeIds.includes(s.id) ? { ...s, colors: { ...s.colors, [key]: value } } : s,
      ),
    });
  }
  function resetSlotColors() {
    setM({
      ...m,
      slots: m.slots.map((s) => (activeIds.includes(s.id) ? { ...s, colors: undefined } : s)),
    });
  }
  /** Tamanho novo vira uma cópia do molde (o original fica intacto); no encarte, vale só nele. */
  async function submitSized() {
    const label = size
      ? size.preset === 'custom'
        ? `${size.width}×${size.height}`
        : size.preset === 'original'
          ? 'Original'
          : ARTBOARD_PRESETS[size.preset].label
      : 'Original';
    const sized = { ...m, artboard: size };
    setBusy(true);
    setError('');
    try {
      await onSave(
        edition ? sized : { ...sized, id: uid(), version: 0, name: m.name + ' — ' + label },
      );
      onClose();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(copy = false) {
    setError('');
    const errors = moldProblems(m);
    if (errors.length) {
      setError(errors.join(' '));
      return;
    }
    setBusy(true);
    try {
      await onSave(copy ? { ...m, id: uid(), version: 0, name: m.name + ' — cópia' } : m);
      onClose();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="page-title">
        <div>
          <h1>{m.name}</h1>
          {edition && <p>Esses ajustes ficam somente neste encarte.</p>}
        </div>
        <Button variant="outline" onClick={onClose}>
          Voltar
        </Button>
      </div>
      <div className="editor-grid">
        <section className="panel editor-controls">
          <TextField label="Nome" value={m.name} onChange={(name) => setM({ ...m, name })} />
          <Choice
            label="Dia da semana"
            value={m.day}
            onChange={(day) => setM({ ...m, day })}
            options={days.map((x) => ({
              value: x,
              label: x === 'Sem dia fixo' ? 'Sem dia definido' : x,
            }))}
          />
          {!edition && clients && clients.length > 0 && (
            <Choice
              label="Cliente"
              value={clientOf(m)}
              onChange={(client) =>
                client === NEW_CLIENT
                  ? onNewClient?.((id) => setM((x) => ({ ...x, client: id })))
                  : setM({ ...m, client })
              }
              options={
                onNewClient
                  ? clientOptions(clients)
                  : clients.map((c) => ({ value: c.id, label: c.name }))
              }
            />
          )}
          <details>
            <summary>Gerar ou substituir grade</summary>
            <p className="small">
              Substitui os espaços atuais. As divisórias desenhadas no fundo não mudam.
            </p>
            <div className="two-fields">
              <label className="field">
                Linhas
                <Input
                  type="number"
                  value={rows}
                  min={1}
                  max={20}
                  onChange={(e) => setRows(Number(e.target.value))}
                />
              </label>
              <label className="field">
                Colunas
                <Input
                  type="number"
                  value={cols}
                  min={1}
                  max={10}
                  onChange={(e) => setCols(Number(e.target.value))}
                />
              </label>
            </div>
            {boxInputs(area, setArea)}
            <Button variant="outline" onClick={() => applyGrid(area)}>
              Aplicar grade
            </Button>
          </details>
          <div className="editor-tabs" role="tablist" aria-label="Etapas do molde">
            {(
              [
                ['slots', '1. Espaços'],
                ['colors', '2. Cores'],
                ['style', '3. Estilo'],
                ['art', '4. Fundo e redes'],
                ['size', '5. Tamanho da arte'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === 'slots' && (
            <>
              <h2>Espaços de preenchimento</h2>
              <Button variant="outline" disabled={reading} onClick={() => void readGrid()}>
                {reading ? 'Lendo a arte…' : 'Ler grade da arte'}
              </Button>
              <p className="small">
                Acha os espaços pelas linhas cinza do fundo branco e substitui os atuais.
              </p>
              <div className="slot-count">
                <label className="field">
                  Linhas
                  <Input
                    type="number"
                    value={rows}
                    min={1}
                    max={20}
                    onChange={(e) => setRows(Number(e.target.value))}
                  />
                </label>
                <label className="field">
                  Colunas
                  <Input
                    type="number"
                    value={cols}
                    min={1}
                    max={10}
                    onChange={(e) => setCols(Number(e.target.value))}
                  />
                </label>
                <Button variant="outline" onClick={() => applyGrid(slotsArea())}>
                  Aplicar {Number.isInteger(rows * cols) ? rows * cols : ''} espaços
                </Button>
              </div>
              <p className="small">Monta a grade igual na mesma área dos espaços atuais.</p>
              <p className="small">
                Marque os espaços que deseja configurar juntos. O espaço ativo serve de referência.
              </p>
              <div className="button-row">
                <Button variant="outline" onClick={() => setSelected(m.slots.map((s) => s.id))}>
                  Selecionar todos
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setSelected([m.slots[selection.index].id])}
                >
                  Somente o ativo
                </Button>
              </div>
              <div className="slot-checks">
                {m.slots.map((s, i) => (
                  <label key={s.id} className={s.colors ? 'customized' : ''}>
                    <input
                      type="checkbox"
                      checked={activeIds.includes(s.id)}
                      onChange={() => toggle(s.id, i)}
                    />{' '}
                    {i + 1}
                    {s.colors && <span title="Cores personalizadas">●</span>}
                  </label>
                ))}
              </div>
              <p className="small">
                {activeIds.length === 1
                  ? '1 espaço selecionado'
                  : activeIds.length + ' espaços selecionados'}
              </p>
              <Choice
                label="Espaço"
                value={String(selection.index)}
                onChange={(v) => select({ ...selection, index: Number(v) })}
                options={m.slots.map((s, i) => ({ value: String(i), label: 'Espaço ' + (i + 1) }))}
              />
              <Choice
                label="Área para ajustar"
                value={selection.part}
                onChange={(v) => setSelection({ ...selection, part: v as Selection['part'] })}
                options={[
                  ['slot', 'Espaço inteiro'],
                  ['image', 'Imagem'],
                  ['description', 'Descrição'],
                  ['price', 'Preço'],
                  ['validity', 'Validade no cabeçalho'],
                ].map(([value, label]) => ({ value, label }))}
              />
              {box && positionPanel()}
              <p className="small">
                Arraste a área azul ou seus cantos na prévia. Imagem, descrição e preço usam medidas
                relativas ao espaço.
              </p>
              <div className="button-row">
                <Button
                  variant="outline"
                  onClick={() => {
                    const s = grid(1, 1, { x: 0.05, y: 0.2, w: 0.2, h: 0.15 })[0];
                    setM({ ...m, slots: [...m.slots, s] });
                    setSelected([s.id]);
                    setSelection({ index: m.slots.length, part: 'slot' });
                  }}
                >
                  Adicionar espaço
                </Button>
                <Button
                  variant="outline"
                  disabled={m.slots.length <= 1}
                  onClick={() => {
                    setM({ ...m, slots: m.slots.filter((_, i) => i !== selection.index) });
                    setSelection({ index: 0, part: 'slot' });
                  }}
                >
                  Remover
                </Button>
                <Button
                  variant="outline"
                  disabled={selection.index === 0}
                  onClick={() => {
                    const n = [...m.slots];
                    [n[selection.index - 1], n[selection.index]] = [
                      n[selection.index],
                      n[selection.index - 1],
                    ];
                    setM({ ...m, slots: n });
                    setSelection({ ...selection, index: selection.index - 1 });
                  }}
                >
                  Antecipar na ordem
                </Button>
              </div>
              {selection.part !== 'slot' && selection.part !== 'validity' && box && (
                <Button
                  variant="outline"
                  onClick={() =>
                    setM({
                      ...m,
                      slots: m.slots.map((s) =>
                        activeIds.includes(s.id) ? { ...s, [selection.part]: { ...box } } : s,
                      ),
                    })
                  }
                >
                  Aplicar esta área nos selecionados
                </Button>
              )}
              <p className="small">
                Ao ajustar o espaço inteiro, os selecionados se deslocam juntos. Imagem, descrição e
                preço recebem as mesmas medidas relativas. Salve para manter os ajustes.
              </p>
            </>
          )}
          {tab === 'colors' && (
            <>
              <h2>Cores dos espaços selecionados</h2>
              <p className="small">
                As cores abaixo serão aplicadas somente aos espaços selecionados ({activeIds.length}
                ). As demais células continuam usando as cores gerais do molde.
              </p>
              <div className="three-fields">
                {colorKeys.map(([key, label]) => (
                  <TextField
                    key={key}
                    label={label}
                    type="color"
                    value={selectedColors[key]}
                    onChange={(value) => applySlotColor(key, value)}
                  />
                ))}
              </div>
              <Button variant="outline" disabled={!hasColorOverrides} onClick={resetSlotColors}>
                Restaurar cores gerais nos selecionados
              </Button>
            </>
          )}
          {tab === 'size' && (
            <>
              <h2>Tamanho da arte</h2>
              <p className="small">
                Teste outro tamanho na prévia. Para usar de vez, crie uma cópia do molde nesse
                tamanho: o molde original continua igual.
              </p>
              <Choice
                label="Tamanho"
                value={size?.preset ?? 'original'}
                onChange={(v) => {
                  const preset = v as ArtboardPreset;
                  if (preset === 'original') return setSize(undefined);
                  const p =
                    preset === 'custom'
                      ? {
                          width: size?.width ?? m.background.width,
                          height: size?.height ?? m.background.height,
                        }
                      : ARTBOARD_PRESETS[preset];
                  setSize({
                    preset,
                    width: p.width,
                    height: p.height,
                    mode: size?.mode ?? 'ajustar',
                    band: size?.band,
                  });
                }}
                options={[
                  {
                    value: 'original',
                    label: `Original do molde · ${m.background.width} × ${m.background.height}`,
                  },
                  ...Object.entries(ARTBOARD_PRESETS).map(([value, p]) => ({
                    value,
                    label: `${p.label} · ${p.width} × ${p.height}`,
                  })),
                  { value: 'custom', label: 'Personalizado' },
                ]}
              />
              {size?.preset === 'custom' && (
                <div className="two-fields">
                  {(['width', 'height'] as const).map((k) => (
                    <label key={k} className="field">
                      <span>{k === 'width' ? 'Largura (px)' : 'Altura (px)'}</span>
                      <Input
                        type="number"
                        min={1}
                        max={ARTBOARD_MAX}
                        value={size[k]}
                        onChange={(e) =>
                          setSize({
                            ...size,
                            [k]: Math.min(ARTBOARD_MAX, Math.max(1, Number(e.target.value) || 1)),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              )}
              {size && (
                <>
                  <div className="dl-group" role="radiogroup" aria-label="Como encaixar a arte">
                    {(
                      [
                        ['ajustar', 'Ajustar', 'Arte inteira, com faixas'],
                        ['preencher', 'Preencher', 'Ocupa tudo, corta as bordas'],
                      ] as const
                    ).map(([v, label, hint]) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={size.mode === v}
                        onClick={() => setSize({ ...size, mode: v })}
                      >
                        <strong>{label}</strong>
                        <small>{hint}</small>
                      </button>
                    ))}
                  </div>
                  {size.mode === 'ajustar' && (
                    <div className="two-fields">
                      <label className="dl-switch">
                        <input
                          type="checkbox"
                          checked={size.band === undefined}
                          onChange={(e) =>
                            setSize({ ...size, band: e.target.checked ? undefined : '#ffffff' })
                          }
                        />
                        Cor das faixas automática (borda do fundo)
                      </label>
                      {size.band !== undefined && (
                        <TextField
                          label="Cor das faixas"
                          type="color"
                          value={size.band}
                          onChange={(band) => setSize({ ...size, band })}
                        />
                      )}
                    </div>
                  )}
                </>
              )}
              {cutNotes.length > 0 && (
                <div className="notice small" role="status">
                  <strong>{cutNotes.length} elementos cortados</strong> (marcados em vermelho na
                  prévia):
                  {cutNotes.map((n) => (
                    <div key={n}>{n.replace(' Ajuste no editor ou use o modo Ajustar.', '')}</div>
                  ))}
                </div>
              )}
              <Button
                disabled={busy || size === initial.artboard}
                onClick={() => void submitSized()}
              >
                {edition ? 'Usar este tamanho neste encarte' : 'Criar cópia do molde neste tamanho'}
              </Button>
            </>
          )}
          {tab === 'art' && (
            <>
              <h2>Personalizar a arte</h2>
              <h3>Temas</h3>
              <p className="muted-note">
                Um tema guarda o visual (cores, fontes, preço, validade, Feed e elementos) para
                aplicar em qualquer encarte ou gôndola com um clique. O fundo e os espaços não
                mudam.
              </p>
              {themes.filter((t) => !t.client || t.client === m.client).length > 0 && (
                <div className="theme-list">
                  {themes
                    .filter((t) => !t.client || t.client === m.client)
                    .map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setM(applyTheme(m, t));
                          setError('');
                        }}
                      >
                        Aplicar “{t.name}”
                      </button>
                    ))}
                </div>
              )}
              {onSaveTheme && (
                <div className="two-fields">
                  <TextField label="Nome do tema" value={themeName} onChange={setThemeName} />
                  <Button
                    variant="outline"
                    disabled={!themeName.trim() || busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onSaveTheme(themeFrom(m, themeName.trim()));
                        setThemeName('');
                      } catch (e) {
                        setError(friendlyError(e));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Salvar visual como tema
                  </Button>
                </div>
              )}
              <h3>Fundo do encarte</h3>
              <p className="muted-note">
                Troque a arte de fundo (ex.: versão de Natal) mantendo os espaços, preços e validade
                no lugar. Use uma arte do mesmo tamanho para nada sair do lugar.
              </p>
              <label className="upload-label secondary">
                <span>{busy ? 'Enviando…' : 'Trocar arte de fundo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={busy}
                  onChange={(e) => void swapBackground(e.target.files?.[0], 'mold')}
                />
              </label>
              <h3>Faixas que sobram (Feed e Story)</h3>
              <div className="two-fields">
                <TextField
                  label="Cor das faixas"
                  type="color"
                  value={m.style.bandColor ?? '#ffffff'}
                  onChange={(v) => setM({ ...m, style: { ...m.style, bandColor: v } })}
                />
                <Button
                  variant="outline"
                  disabled={m.style.bandColor === undefined}
                  onClick={() => setM({ ...m, style: { ...m.style, bandColor: undefined } })}
                >
                  Cor automática
                </Button>
              </div>
              <h3>Fundo dos posts de Feed</h3>
              <Choice
                label="Fundo do Feed"
                value={m.style.feedTheme ?? 'auto'}
                onChange={(v) => setM({ ...m, style: { ...m.style, feedTheme: v } })}
                options={[
                  { value: 'auto', label: 'Automático (pelo nome/dia do molde)' },
                  { value: 'none', label: 'Sem campanha (topo do encarte + cor das faixas)' },
                  { value: 'custom', label: 'Minha arte (enviar imagem 1080×1350)' },
                  ...Object.keys(FEED_CAMPAIGNS).map((k) => ({
                    value: k,
                    label: 'Campanha: ' + k.replaceAll('-', ' '),
                  })),
                ]}
              />
              {m.style.feedTheme === 'custom' && (
                <>
                  <label className="upload-label secondary">
                    <span>
                      {m.style.feedImage
                        ? 'Trocar fundo do Feed (' + m.style.feedImage.name + ')'
                        : 'Enviar fundo do Feed'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={busy}
                      onChange={(e) => void swapBackground(e.target.files?.[0], 'feed')}
                    />
                  </label>
                  <label className="field">
                    <span>Onde começam as ofertas: {m.style.feedTop ?? 300} px do topo</span>
                    <Input
                      type="range"
                      min={0}
                      max={700}
                      step={10}
                      value={m.style.feedTop ?? 300}
                      onChange={(e) =>
                        setM({ ...m, style: { ...m.style, feedTop: Number(e.target.value) } })
                      }
                    />
                  </label>
                </>
              )}
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    const { exportEdition } = await import('@/lib/render');
                    const r = await exportEdition(
                      m,
                      sample,
                      '10 A 12/09/2026',
                      { format: 'png', feed: true, pages: [0], previewFirst: true },
                      'previa',
                    );
                    setFeedPreview((old) => {
                      if (old) URL.revokeObjectURL(old);
                      return r.url ?? null;
                    });
                  } catch (e) {
                    setError(friendlyError(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Gerando…' : 'Ver prévia do Feed'}
              </Button>
              {feedPreview && (
                <img className="feed-preview" src={feedPreview} alt="Prévia do post de Feed" />
              )}
              <h3>Validade no Feed</h3>
              <label className="field">
                <span>Tamanho: {m.style.feedValiditySize ?? 100}%</span>
                <Input
                  type="range"
                  min={50}
                  max={300}
                  step={10}
                  value={m.style.feedValiditySize ?? 100}
                  onChange={(e) =>
                    setM({
                      ...m,
                      style: { ...m.style, feedValiditySize: Number(e.target.value) },
                    })
                  }
                />
              </label>
              <TextField
                label="Cor da validade no Feed"
                type="color"
                value={m.style.feedValidityColor ?? '#f6f6f6'}
                onChange={(v) => setM({ ...m, style: { ...m.style, feedValidityColor: v } })}
              />
              <p className="muted-note">
                A validade do encarte (tamanho, cor e texto) fica na aba 3. Estilo.
              </p>
            </>
          )}
          {tab === 'style' && (
            <>
              <h2>Estilo de todo o molde</h2>
              <h3>Nome do produto</h3>
              <Choice
                label="Fonte do nome e da validade"
                value={m.style.font}
                onChange={(font) => setM({ ...m, style: { ...m.style, font } })}
                options={FONTS.map((x) => ({ value: x, label: x }))}
              />
              <div className="two-fields">
                <Choice
                  label="Peso"
                  value={m.style.nameWeight ?? 'bold'}
                  onChange={(v) =>
                    setM({
                      ...m,
                      style: { ...m.style, nameWeight: v === 'normal' ? 'normal' : 'bold' },
                    })
                  }
                  options={[
                    { value: 'bold', label: 'Negrito' },
                    { value: 'normal', label: 'Normal' },
                  ]}
                />
                <Choice
                  label="Letras"
                  value={m.style.nameCase ?? 'upper'}
                  onChange={(v) =>
                    setM({
                      ...m,
                      style: { ...m.style, nameCase: v === 'original' ? 'original' : 'upper' },
                    })
                  }
                  options={[
                    { value: 'upper', label: 'MAIÚSCULAS' },
                    { value: 'original', label: 'Como digitado' },
                  ]}
                />
              </div>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={m.style.nameAuto ?? false}
                  onChange={(e) =>
                    setM({ ...m, style: { ...m.style, nameAuto: e.target.checked || undefined } })
                  }
                />
                <span>Nome maior nos espaços grandes</span>
              </label>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={m.style.textShadow ?? false}
                  onChange={(e) =>
                    setM({
                      ...m,
                      style: { ...m.style, textShadow: e.target.checked || undefined },
                    })
                  }
                />
                <span>Sombra no nome, preço e validade</span>
              </label>
              <div className="two-fields">
                <TextField
                  label="Contorno do nome"
                  type="color"
                  value={m.style.nameStroke ?? '#000000'}
                  onChange={(v) => setM({ ...m, style: { ...m.style, nameStroke: v } })}
                />
                <Button
                  variant="outline"
                  disabled={m.style.nameStroke === undefined}
                  onClick={() => setM({ ...m, style: { ...m.style, nameStroke: undefined } })}
                >
                  Sem contorno
                </Button>
              </div>
              <Choice
                label="Alinhamento do nome"
                value={m.style.nameAlign ?? 'left'}
                onChange={(v) =>
                  setM({
                    ...m,
                    style: { ...m.style, nameAlign: v as 'left' | 'center' | 'right' },
                  })
                }
                options={[
                  { value: 'left', label: 'Esquerda' },
                  { value: 'center', label: 'Centro' },
                  { value: 'right', label: 'Direita' },
                ]}
              />
              <h3>Selo de preço</h3>
              <Button
                variant="outline"
                onClick={() => setM({ ...m, style: { ...m.style, ...CANVA_PRICE_LOOK } })}
              >
                Aplicar estilo Canva
              </Button>
              <Choice
                label="Espessura do preço"
                value={m.style.priceWeight ?? 'bold'}
                onChange={(v) =>
                  setM({
                    ...m,
                    style: { ...m.style, priceWeight: v as 'normal' | 'bold' | 'black' },
                  })
                }
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'bold', label: 'Negrito' },
                  { value: 'black', label: 'Extra grosso (Canva)' },
                ]}
              />
              <div className="two-fields">
                {(
                  [
                    ['priceNumSize', 'Número'],
                    ['priceCentsSize', 'Centavos'],
                    ['priceCurSize', 'R$'],
                    ['priceUnitSize', 'KG / CADA'],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="field">
                    <span>
                      {label}: {m.style[k] ?? 100}%
                    </span>
                    <Input
                      type="range"
                      min={50}
                      max={200}
                      step={5}
                      value={m.style[k] ?? 100}
                      onChange={(e) =>
                        setM({ ...m, style: { ...m.style, [k]: Number(e.target.value) } })
                      }
                    />
                  </label>
                ))}
              </div>
              <div className="two-fields">
                <TextField
                  label="Contorno do preço"
                  type="color"
                  value={m.style.priceStroke ?? '#000000'}
                  onChange={(v) => setM({ ...m, style: { ...m.style, priceStroke: v } })}
                />
                <Button
                  variant="outline"
                  disabled={m.style.priceStroke === undefined}
                  onClick={() => setM({ ...m, style: { ...m.style, priceStroke: undefined } })}
                >
                  Sem contorno
                </Button>
              </div>
              <Choice
                label="Fonte do preço"
                value={m.style.priceFont ?? ''}
                onChange={(v) => setM({ ...m, style: { ...m.style, priceFont: v || undefined } })}
                options={[
                  { value: '', label: 'Igual ao nome' },
                  ...FONTS.map((x) => ({ value: x, label: x })),
                ]}
              />
              <label className="field">
                <span>
                  Arredondamento do selo: {m.style.priceRadius ?? 'padrão'}
                  {m.style.priceRadius !== undefined ? '%' : ''}
                </span>
                <Input
                  type="range"
                  min={0}
                  max={50}
                  value={m.style.priceRadius ?? 36}
                  onChange={(e) =>
                    setM({ ...m, style: { ...m.style, priceRadius: Number(e.target.value) } })
                  }
                />
              </label>
              <TextField
                label="Tamanho da descrição (base de 1.000 px)"
                value={String(m.style.size)}
                type="number"
                onChange={(v) => setM({ ...m, style: { ...m.style, size: Number(v) } })}
              />
              <Choice
                label="Estilo do selo de preço"
                value={priceStyleOf(m.style)}
                onChange={(v) =>
                  setM({
                    ...m,
                    style: {
                      ...m.style,
                      priceStyle: v === 'grande' || v === 'caixa' ? v : 'compacto',
                    },
                  })
                }
                options={[
                  { value: 'compacto', label: 'Compacto (Fim de Semana)' },
                  { value: 'caixa', label: 'Caixa do molde (promoções)' },
                  { value: 'grande', label: 'Grande (número em destaque)' },
                ]}
              />
              <TextField
                label="Tamanho do selo de preço (%)"
                value={String(m.style.priceSize ?? 100)}
                type="number"
                onChange={(v) =>
                  setM({
                    ...m,
                    style: { ...m.style, priceSize: Math.max(40, Math.min(200, Number(v) || 100)) },
                  })
                }
              />
              <TextField
                label="Tamanho da validade (%)"
                value={String(m.style.validitySize ?? 100)}
                type="number"
                onChange={(v) =>
                  setM({
                    ...m,
                    style: {
                      ...m.style,
                      validitySize: Math.max(50, Math.min(400, Number(v) || 100)),
                    },
                  })
                }
              />
              <TextField
                label="Texto da validade (use {data} para a data da edição)"
                value={m.style.validityText ?? ''}
                onChange={(v) =>
                  setM({ ...m, style: { ...m.style, validityText: v === '' ? undefined : v } })
                }
              />
              <div className="two-fields">
                <TextField
                  label="Fundo atrás do nome"
                  type="color"
                  value={m.style.nameBg ?? '#ffffff'}
                  onChange={(v) => setM({ ...m, style: { ...m.style, nameBg: v } })}
                />
                <Button
                  variant="outline"
                  disabled={m.style.nameBg === undefined}
                  onClick={() => setM({ ...m, style: { ...m.style, nameBg: undefined } })}
                >
                  Sem fundo no nome
                </Button>
              </div>
              <div className="two-fields">
                {(
                  [
                    ['text', 'Texto'],
                    ['priceBg', 'Fundo do preço'],
                    ['priceText', 'Texto do preço'],
                    ['validityColor', 'Validade'],
                  ] as const
                ).map(([k, label]) => (
                  <TextField
                    key={k}
                    label={label}
                    type="color"
                    value={m.style[k]}
                    onChange={(v) => setM({ ...m, style: { ...m.style, [k]: v } })}
                  />
                ))}
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
          <div className="button-row editor-actions">
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              Cancelar
            </Button>
            <Button disabled={busy} onClick={() => submit()}>
              {busy ? 'Salvando…' : edition ? 'Aplicar à edição' : 'Salvar molde'}
            </Button>
            {error.includes('outro computador') && (
              <Button variant="outline" onClick={() => submit(true)}>
                Salvar cópia
              </Button>
            )}
          </div>
        </section>
        <section className="panel sticky-preview">
          <div className="preview-title">
            <strong>Prévia de configuração</strong>
            <span className="tag">{m.slots.length} espaços</span>
          </div>
          <ElementBar
            elements={elements}
            active={activeEl}
            onActive={setActiveEl}
            onAdd={(k, f) => void addElement(k, f)}
            onChange={setElements}
          />
          <QuickBar
            m={m}
            setM={setM}
            part={activeEl ? 'element' : selection.part}
            canUndo={hist.past.length > 0}
            canRedo={hist.future.length > 0}
            onUndo={undo}
            onRedo={redo}
          />
          <div className="editor-zoom">
            <label className="field">
              <span>Zoom {zoom}%</span>
              <Input
                type="range"
                min={60}
                max={300}
                step={10}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
            </label>
            <Button variant="outline" onClick={() => setZoom(100)}>
              100%
            </Button>
          </div>
          <div className="zoom-viewport">
            <div>
              <CanvasPreview
                zoom={zoom / 100}
                minZoom={0.6}
                onZoom={(z) => setZoom(Math.round(z * 100))}
                mold={shown}
                offers={sample}
                validity="10 A 12/09/2026"
                onWarnings={(w) => {
                  const cuts = w.filter((x) => x.includes('cortado'));
                  // Só atualiza quando os avisos mudam (senão a prévia se redesenha em laço).
                  setCutNotes((old) => (old.join('|') === cuts.join('|') ? old : cuts));
                }}
                selection={selection}
                selectedIds={activeIds}
                onSelect={select}
                onChange={canvasChange}
                activeElement={activeEl}
                onElementSelect={setActiveEl}
                onElementChange={patchElement}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * Barra de edição rápida (como a do Canva): muda conforme o que foi clicado na prévia —
 * nome, preço, validade ou espaço — e tem Desfazer/Refazer.
 */
function QuickBar({
  m,
  setM,
  part,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  m: Mold;
  setM: (m: Mold) => void;
  part: string;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const st = m.style;
  const set = (patch: Partial<Mold['style']>) => setM({ ...m, style: { ...st, ...patch } });
  const color = (label: string, value: string, on: (v: string) => void) => (
    <label className="qb-color" title={label}>
      <span>{label}</span>
      <input type="color" value={value} onChange={(e) => on(e.target.value)} />
    </label>
  );
  const range = (
    label: string,
    value: number,
    min: number,
    max: number,
    on: (v: number) => void,
  ) => (
    <label className="qb-range">
      <span>
        {label} {value}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => on(Number(e.target.value))}
      />
    </label>
  );
  const select = (
    label: string,
    value: string,
    options: [string, string][],
    on: (v: string) => void,
  ) => (
    <label className="qb-select">
      <span>{label}</span>
      <select value={value} onChange={(e) => on(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
  const fonts = FONTS.map((f) => [f, f] as [string, string]);
  let title = 'Espaço';
  let body: React.ReactNode = (
    <p className="qb-hint">Clique no nome, no preço ou na validade da prévia para editar.</p>
  );
  if (part === 'description') {
    title = 'Nome do produto';
    body = (
      <>
        {select('Fonte', st.font, fonts, (v) => set({ font: v as Mold['style']['font'] }))}
        {select(
          'Peso',
          st.nameWeight ?? 'bold',
          [
            ['bold', 'Negrito'],
            ['normal', 'Normal'],
          ],
          (v) => set({ nameWeight: v as 'bold' | 'normal' }),
        )}
        {color('Cor', st.text, (v) => set({ text: v }))}
        {range('Tamanho', st.size, 8, 80, (v) => set({ size: v }))}
        {color('Contorno', st.nameStroke ?? '#000000', (v) => set({ nameStroke: v }))}
        {st.nameStroke && (
          <button type="button" onClick={() => set({ nameStroke: undefined })}>
            Sem contorno
          </button>
        )}
      </>
    );
  } else if (part === 'price') {
    title = 'Selo de preço';
    body = (
      <>
        {select('Fonte', st.priceFont ?? '', [['', 'Igual ao nome'], ...fonts], (v) =>
          set({ priceFont: (v || undefined) as Mold['style']['priceFont'] }),
        )}
        {select(
          'Espessura',
          st.priceWeight ?? 'bold',
          [
            ['normal', 'Normal'],
            ['bold', 'Negrito'],
            ['black', 'Extra grosso'],
          ],
          (v) => set({ priceWeight: v as 'normal' | 'bold' | 'black' }),
        )}
        {color('Fundo', st.priceBg, (v) => set({ priceBg: v }))}
        {color('Número', st.priceText, (v) => set({ priceText: v }))}
        {range('Selo %', st.priceSize ?? 100, 40, 200, (v) => set({ priceSize: v }))}
        {range('Número %', st.priceNumSize ?? 100, 50, 200, (v) => set({ priceNumSize: v }))}
        {range('Arredondar', st.priceRadius ?? 36, 0, 50, (v) => set({ priceRadius: v }))}
      </>
    );
  } else if (part === 'validity') {
    title = 'Validade';
    body = (
      <>
        {color('Cor', st.validityColor, (v) => set({ validityColor: v }))}
        {range('Tamanho %', st.validitySize ?? 100, 50, 400, (v) => set({ validitySize: v }))}
        {select('Fonte', st.font, fonts, (v) => set({ font: v as Mold['style']['font'] }))}
      </>
    );
  } else if (part === 'image') title = 'Foto do produto';
  else if (part === 'element') return null;
  return (
    <div className="quick-bar" role="toolbar" aria-label="Edição rápida">
      <div className="qb-head">
        <strong>{title}</strong>
        <span>
          <button type="button" disabled={!canUndo} onClick={onUndo} title="Desfazer (Ctrl+Z)">
            ↶ Desfazer
          </button>
          <button type="button" disabled={!canRedo} onClick={onRedo} title="Refazer (Ctrl+Y)">
            ↷ Refazer
          </button>
        </span>
      </div>
      <div className="qb-body">{body}</div>
    </div>
  );
}

/**
 * Elementos livres (como no Canva): adicionar texto, imagem e formas; a lista é a ordem das
 * camadas (de baixo para cima). O elemento ativo ganha controles próprios.
 */
function ElementBar({
  elements,
  active,
  onActive,
  onAdd,
  onChange,
}: {
  elements: MoldElement[];
  active: string | null;
  onActive: (id: string | null) => void;
  onAdd: (kind: MoldElement['kind'], file?: File) => void;
  onChange: (list: MoldElement[]) => void;
}) {
  const i = elements.findIndex((e) => e.id === active);
  const e = elements[i];
  const patch = (p: Partial<MoldElement>) =>
    onChange(elements.map((x) => (x.id === active ? { ...x, ...p } : x)));
  const move = (to: number) => {
    if (to < 0 || to >= elements.length) return;
    const list = [...elements];
    const [item] = list.splice(i, 1);
    list.splice(to, 0, item);
    onChange(list);
  };
  const label = (x: MoldElement) =>
    x.kind === 'text'
      ? 'Texto: ' + (x.text ?? '').slice(0, 14)
      : x.kind === 'image'
        ? 'Imagem'
        : x.kind === 'rect'
          ? 'Retângulo'
          : 'Círculo';
  return (
    <div className="quick-bar element-bar">
      <div className="qb-head">
        <strong>Adicionar</strong>
        <span>
          <button type="button" onClick={() => onAdd('text')}>
            + Texto
          </button>
          <label className="qb-file">
            + Imagem
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                if (f) onAdd('image', f);
                ev.target.value = '';
              }}
            />
          </label>
          <button type="button" onClick={() => onAdd('rect')}>
            + Retângulo
          </button>
          <button type="button" onClick={() => onAdd('ellipse')}>
            + Círculo
          </button>
        </span>
      </div>
      {elements.length > 0 && (
        <div className="layer-list" aria-label="Camadas">
          {[...elements].reverse().map((x) => (
            <button
              key={x.id}
              type="button"
              className={x.id === active ? 'on' : ''}
              onClick={() => onActive(x.id === active ? null : x.id)}
            >
              {x.locked ? '🔒 ' : ''}
              {label(x)}
            </button>
          ))}
        </div>
      )}
      {e && (
        <div className="qb-body">
          {e.kind === 'text' && (
            <>
              <label className="qb-text">
                <span>Texto (Enter = nova linha)</span>
                <textarea
                  rows={2}
                  value={e.text ?? ''}
                  onChange={(ev) => patch({ text: ev.target.value })}
                />
              </label>
              <label className="qb-select">
                <span>Fonte</span>
                <select
                  value={e.font ?? ''}
                  onChange={(ev) => patch({ font: ev.target.value || undefined })}
                >
                  <option value="">Igual ao molde</option>
                  {FONTS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label className="qb-select">
                <span>Peso</span>
                <select
                  value={e.weight ?? 'bold'}
                  onChange={(ev) => patch({ weight: ev.target.value as MoldElement['weight'] })}
                >
                  <option value="normal">Normal</option>
                  <option value="bold">Negrito</option>
                  <option value="black">Extra grosso</option>
                </select>
              </label>
              <label className="qb-select">
                <span>Alinhar</span>
                <select
                  value={e.align ?? 'center'}
                  onChange={(ev) => patch({ align: ev.target.value as MoldElement['align'] })}
                >
                  <option value="left">Esquerda</option>
                  <option value="center">Centro</option>
                  <option value="right">Direita</option>
                </select>
              </label>
              <label className="qb-color">
                <span>Cor</span>
                <input
                  type="color"
                  value={e.color ?? '#ffffff'}
                  onChange={(ev) => patch({ color: ev.target.value })}
                />
              </label>
            </>
          )}
          {(e.kind === 'rect' || e.kind === 'ellipse') && (
            <label className="qb-color">
              <span>Cor</span>
              <input
                type="color"
                value={e.fill ?? '#e30613'}
                onChange={(ev) => patch({ fill: ev.target.value })}
              />
            </label>
          )}
          {e.kind === 'rect' && (
            <label className="qb-range">
              <span>Arredondar {e.radius ?? 0}</span>
              <input
                type="range"
                min={0}
                max={50}
                value={e.radius ?? 0}
                onChange={(ev) => patch({ radius: Number(ev.target.value) })}
              />
            </label>
          )}
          {e.kind !== 'image' && (
            <label className="qb-color">
              <span>Contorno</span>
              <input
                type="color"
                value={e.stroke ?? '#000000'}
                onChange={(ev) => patch({ stroke: ev.target.value })}
              />
            </label>
          )}
          {e.stroke && (
            <button type="button" onClick={() => patch({ stroke: undefined })}>
              Sem contorno
            </button>
          )}
          <label className="qb-range">
            <span>Transparência {Math.round((1 - (e.opacity ?? 1)) * 100)}%</span>
            <input
              type="range"
              min={0}
              max={90}
              value={Math.round((1 - (e.opacity ?? 1)) * 100)}
              onChange={(ev) => patch({ opacity: 1 - Number(ev.target.value) / 100 })}
            />
          </label>
          <div className="qb-actions">
            <button type="button" onClick={() => move(i + 1)} disabled={i >= elements.length - 1}>
              ↑ Frente
            </button>
            <button type="button" onClick={() => move(i - 1)} disabled={i <= 0}>
              ↓ Trás
            </button>
            <button type="button" onClick={() => patch({ behind: !e.behind })}>
              {e.behind ? 'Na frente dos produtos' : 'Atrás dos produtos'}
            </button>
            <button type="button" onClick={() => patch({ locked: !e.locked })}>
              {e.locked ? '🔓 Destravar' : '🔒 Travar'}
            </button>
            <button
              type="button"
              onClick={() => {
                const copy = { ...e, id: uid(), x: e.x + 0.02, y: e.y + 0.02 };
                onChange([...elements, copy]);
                onActive(copy.id);
              }}
            >
              Duplicar
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                onChange(elements.filter((x) => x.id !== e.id));
                onActive(null);
              }}
            >
              Excluir
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
