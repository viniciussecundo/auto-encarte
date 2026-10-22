import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frame, toArtboard, hiddenShare, ARTBOARD_PRESETS } from '../lib/encarte.ts';

const mold = (artboard) => ({
  background: { id: 'b', name: 'b', width: 1250, height: 2000 },
  artboard,
});
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('sem tamanho da arte e "original" são a identidade (moldes antigos)', () => {
  for (const f of [
    frame(mold()),
    frame(mold({ preset: 'original', width: 1, height: 1, mode: 'preencher' })),
  ]) {
    assert.deepEqual(f, { W: 1250, H: 2000, W0: 1250, H0: 2000, s: 1, ox: 0, oy: 0 });
    assert.deepEqual(toArtboard(f, { x: 12.5, y: 7.25, w: 300, h: 40 }), {
      x: 12.5,
      y: 7.25,
      w: 300,
      h: 40,
    });
    assert.equal(hiddenShare(f, { x: 0, y: 0, w: 1250, h: 2000 }), 0);
  }
});

test('Story em Ajustar: escala única, arte inteira, faixas iguais dos dois lados', () => {
  const p = ARTBOARD_PRESETS.story;
  const f = frame(mold({ preset: 'story', width: p.width, height: p.height, mode: 'ajustar' }));
  close(f.s, Math.min(1080 / 1250, 1920 / 2000));
  assert.equal(f.W, 1080);
  assert.equal(f.H, 1920);
  // Largura limita: sem faixa lateral, faixas em cima e embaixo do mesmo tamanho.
  close(f.ox, 0);
  close(f.oy, (1920 - 2000 * f.s) / 2);
  assert.ok(f.oy > 0);
  // Nada sai da área: a arte inteira cabe.
  close(hiddenShare(f, { x: 0, y: 0, w: 1250, h: 2000 }), 0);
});

test('Story em Preencher: ocupa tudo e corta só o excedente, sem deformar', () => {
  const f = frame(mold({ preset: 'story', width: 1080, height: 1920, mode: 'preencher' }));
  close(f.s, Math.max(1080 / 1250, 1920 / 2000));
  assert.ok(f.ox < 0 && f.oy <= 0);
  // A arte cobre a área toda.
  const all = toArtboard(f, { x: 0, y: 0, w: 1250, h: 2000 });
  assert.ok(all.x <= 0 && all.y <= 0 && all.x + all.w >= 1080 && all.y + all.h >= 1920);
  // Elemento na borda esquerda é sinalizado como cortado; o do centro não.
  assert.ok(hiddenShare(f, { x: 0, y: 900, w: 60, h: 60 }) > 0.5);
  assert.equal(hiddenShare(f, { x: 600, y: 900, w: 60, h: 60 }), 0);
});

test('proporção de cada elemento é preservada em qualquer tamanho', () => {
  const b = { x: 100, y: 200, w: 300, h: 150 };
  for (const [preset, p] of Object.entries(ARTBOARD_PRESETS))
    for (const mode of ['ajustar', 'preencher']) {
      const a = toArtboard(frame(mold({ preset, width: p.width, height: p.height, mode })), b);
      close(a.w / a.h, b.w / b.h, 1e-12);
    }
});

test('Instagram quadrado e A4: área exata e centralização', () => {
  const q = frame(mold({ preset: 'quadrado', width: 1080, height: 1080, mode: 'ajustar' }));
  close(q.s, 1080 / 2000);
  close(q.ox, (1080 - 1250 * q.s) / 2);
  close(q.oy, 0);
  const a4 = frame(mold({ preset: 'a4', width: 2480, height: 3508, mode: 'ajustar' }));
  assert.equal(a4.W, 2480);
  assert.equal(a4.H, 3508);
  close(a4.s, Math.min(2480 / 1250, 3508 / 2000));
});

test('personalizado é limitado a 12000 px e valores não são arredondados', () => {
  const f = frame(mold({ preset: 'custom', width: 999999, height: 1234.5678, mode: 'ajustar' }));
  assert.equal(f.W, 12000);
  assert.equal(f.H, 1234.5678);
  // Ida e volta em JSON (como no banco) não altera nada.
  const art = {
    preset: 'custom',
    width: 1333.3333333333333,
    height: 777.7777777777778,
    mode: 'preencher',
    band: '#112233',
  };
  const back = JSON.parse(JSON.stringify(mold(art))).artboard;
  assert.deepEqual(back, art);
  assert.deepEqual(frame(mold(back)), frame(mold(art)));
});

import { exportPlan, JPG_QUALITY } from '../lib/encarte.ts';

test('exportação do original sem escolhas = a de sempre (≈3390 px, A4 com margem)', () => {
  const m = mold();
  for (const format of ['png', 'jpg']) {
    const p = exportPlan(m, { format });
    close(p.ratio, 3390 / 2000);
    assert.equal(p.height, 3390);
    assert.equal(p.quality, 0.95);
  }
  const pdf = exportPlan(m, { format: 'pdf' });
  close(pdf.ratio, 3390 / 2000);
  assert.equal(pdf.mime, 'image/png');
  assert.deepEqual(
    [pdf.page.w, pdf.page.h].map((v) => Math.round(v)),
    [210, 297],
  );
  close(pdf.page.iw, Math.min(200, (287 * 1250) / 2000));
  close(pdf.page.x, (210 - pdf.page.iw) / 2);
});

test('Story: arquivo no tamanho exato da arte, multiplicador renderiza direto maior', () => {
  const story = { preset: 'story', width: 1080, height: 1920, mode: 'ajustar' };
  const p1 = exportPlan(mold(), { format: 'png', artboard: story });
  assert.deepEqual([p1.width, p1.height], [1080, 1920]);
  const p2 = exportPlan(mold(), { format: 'png', artboard: story, scale: 2 });
  assert.deepEqual([p2.width, p2.height], [2160, 3840]);
  close(p2.ratio, 2);
  // Escala fora do intervalo é limitada a 1–2.
  assert.equal(exportPlan(mold(), { format: 'png', artboard: story, scale: 9 }).ratio, 2);
});

test('qualidade do JPG: Compressão < Alta < Máxima', () => {
  const q = (quality) => exportPlan(mold(), { format: 'jpg', quality }).quality;
  assert.equal(q('compressao'), JPG_QUALITY.compressao);
  assert.equal(q('alta'), JPG_QUALITY.alta);
  assert.equal(q('maxima'), 1);
  assert.ok(q('compressao') < q('alta') && q('alta') < q('maxima'));
});

test('PDF A4 300 DPI: página física de 210 × 297 mm, arte sem margem, 2480 × 3508 px', () => {
  const a4 = { preset: 'a4', width: 2480, height: 3508, mode: 'ajustar' };
  const p = exportPlan(mold(), { format: 'pdf', pdf: 'impressao', artboard: a4 });
  close(p.page.w, 210, 0.01);
  close(p.page.h, 297, 0.01);
  assert.deepEqual([p.page.x, p.page.y], [0, 0]);
  close(p.page.iw, p.page.w);
  assert.deepEqual([p.width, p.height], [2480, 3508]);
  assert.equal(p.mime, 'image/png');
  // Digital: mesmo tamanho de página, imagem JPG mais leve.
  const d = exportPlan(mold(), { format: 'pdf', pdf: 'digital', artboard: a4 });
  assert.equal(d.mime, 'image/jpeg');
  close(d.page.w, 210, 0.01);
});

test('PDF de Story impresso: 1080 × 1920 px a 300 DPI = 91,44 × 162,56 mm', () => {
  const story = { preset: 'story', width: 1080, height: 1920, mode: 'preencher' };
  const p = exportPlan(mold(), { format: 'pdf', pdf: 'impressao', artboard: story });
  close(p.page.w, 91.44, 1e-9);
  close(p.page.h, 162.56, 1e-9);
});

test('limite do navegador: reduz e avisa em vez de falhar', () => {
  const big = { preset: 'custom', width: 12000, height: 12000, mode: 'ajustar' };
  const p = exportPlan(mold(), { format: 'png', artboard: big, scale: 2 });
  assert.ok(p.capped);
  assert.ok(p.width <= 16384 && p.height <= 16384 && p.width * p.height <= 60_000_000 + 1e5);
  const a4max = exportPlan(mold(), {
    format: 'png',
    scale: 2,
    artboard: { preset: 'a4', width: 2480, height: 3508, mode: 'ajustar' },
  });
  assert.equal(a4max.capped, false);
  assert.deepEqual([a4max.width, a4max.height], [4960, 7016]);
});

import { elementPx, elementFromPx, alignToPage, distribute, lockRatio } from '../lib/encarte.ts';

const slotMold = (artboard) => ({
  ...mold(artboard),
  validity: { x: 0.3, y: 0.02, w: 0.4, h: 0.05 },
  slots: [
    {
      id: 's',
      x: 0.1,
      y: 0.2,
      w: 0.25,
      h: 0.15,
      image: { x: 0.05, y: 0.05, w: 0.9, h: 0.6 },
      description: { x: 0.05, y: 0.66, w: 0.9, h: 0.12 },
      price: { x: 0.4, y: 0.8, w: 0.55, h: 0.18 },
    },
  ],
});

test('posição em px: ida e volta exata para cada elemento, em qualquer tamanho', () => {
  for (const art of [
    undefined,
    { preset: 'story', width: 1080, height: 1920, mode: 'preencher' },
  ]) {
    const m = slotMold(art);
    for (const part of ['slot', 'image', 'description', 'price', 'validity']) {
      const px = elementPx(m, 0, part);
      const stored =
        part === 'slot' ? m.slots[0] : part === 'validity' ? m.validity : m.slots[0][part];
      const back = elementFromPx(m, 0, part, px);
      for (const k of ['x', 'y', 'w', 'h']) close(back[k], stored[k], 1e-12);
    }
  }
  // Original: px = fração × tamanho do fundo.
  assert.deepEqual(elementPx(slotMold(), 0, 'slot'), { x: 125, y: 400, w: 312.5, h: 300 });
});

test('alinhar à página respeita a margem; distribuir deixa espaços iguais', () => {
  const f = { W: 1000, H: 2000, W0: 1000, H0: 2000, s: 1, ox: 0, oy: 0 };
  const b = { x: 300, y: 300, w: 200, h: 100 };
  assert.equal(alignToPage(f, b, 'left', 20).x, 20);
  assert.equal(alignToPage(f, b, 'right', 20).x, 780);
  assert.equal(alignToPage(f, b, 'center').x, 400);
  assert.equal(alignToPage(f, b, 'bottom', 10).y, 1890);
  const d = distribute(
    [
      { x: 0, y: 0, w: 100, h: 10 },
      { x: 500, y: 0, w: 100, h: 10 },
      { x: 130, y: 0, w: 100, h: 10 },
    ],
    'x',
  );
  assert.deepEqual(
    d.map((b) => b.x),
    [0, 500, 250],
  );
  const l = lockRatio({ x: 0, y: 0, w: 200, h: 100 }, 'w', 300);
  assert.deepEqual([l.w, l.h], [300, 150]);
});
