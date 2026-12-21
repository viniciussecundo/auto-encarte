'use client';
import type { ReactNode } from 'react';
import { FONTS, priceStyleOf, uid, type Mold, type MoldElement } from '@/lib/encarte';

/**
 * Barra de edição rápida (como a do Canva): muda conforme o que foi clicado na prévia —
 * nome, preço, validade ou espaço — e tem Desfazer/Refazer.
 */
export function QuickBar({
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
  let title = 'Clique no nome, preço ou validade';
  let body: ReactNode = null;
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
        {range(
          'Arredondar',
          st.priceRadius ?? (priceStyleOf(st) === 'compacto' ? 38 : 34),
          0,
          50,
          (v) => set({ priceRadius: v }),
        )}
      </>
    );
  } else if (part === 'validity') {
    title = 'Validade';
    body = (
      <>
        {color('Cor', st.validityColor, (v) => set({ validityColor: v }))}
        {range('Tamanho %', st.validitySize ?? 100, 50, 400, (v) => set({ validitySize: v }))}
        {select('Fonte', st.validityFont ?? '', [['', 'Igual ao nome'], ...fonts], (v) =>
          set({ validityFont: v || undefined }),
        )}
      </>
    );
  } else if (part === 'image') title = 'Foto do produto';
  else if (part === 'element') return null;
  return (
    <div className="quick-bar" role="group" aria-label="Edição rápida">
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
      {body && <div className="qb-body">{body}</div>}
    </div>
  );
}

/**
 * Elementos livres (como no Canva): adicionar texto, imagem e formas; a lista é a ordem das
 * camadas (de baixo para cima). O elemento ativo ganha controles próprios.
 */
export function ElementBar({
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
    <div className="quick-bar element-bar" role="group" aria-label="Elementos da arte">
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
              className="file-hidden"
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
        <details className="layer-details">
          <summary>Camadas ({elements.length})</summary>
          <div className="layer-list" role="group" aria-label="Camadas">
            {[...elements].reverse().map((x) => (
              <button
                key={x.id}
                type="button"
                className={x.id === active ? 'on' : ''}
                aria-pressed={x.id === active}
                onClick={() => onActive(x.id === active ? null : x.id)}
              >
                {x.locked ? '🔒 ' : ''}
                {label(x)}
              </button>
            ))}
          </div>
        </details>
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
