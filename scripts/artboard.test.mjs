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
