import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.ImageData ??= class {
  constructor(data, width, height) {
    this.data = data;
    this.width = width;
    this.height = height;
  }
};
const { removeBackground, wandErase, brush, crop, borderColor } = await import(
  '../lib/bg-remove.ts'
);

// 40×40: fundo branco, produto vermelho com miolo branco, faixa verde e selo laranja embaixo.
function photo() {
  const w = 40,
    h = 40,
    d = new Uint8ClampedArray(w * h * 4).fill(255);
  const paint = (x0, y0, x1, y1, [r, g, b]) => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) d.set([r, g, b, 255], (y * w + x) * 4);
  };
  paint(12, 5, 28, 28, [200, 0, 0]);
  paint(16, 10, 24, 20, [255, 255, 255]);
  paint(0, 32, 26, 40, [0, 90, 80]);
  paint(30, 34, 40, 40, [255, 140, 40]);
  return new ImageData(d, w, h);
}
const alpha = (img, x, y) => img.data[(y * img.width + x) * 4 + 3];

test('cor da borda é a predominante (branco), mesmo com faixa e selo encostados', () => {
  assert.deepEqual(borderColor(photo()).map(Math.round), [255, 255, 255]);
});

test('fundo automático tira o branco de fora e preserva produto, miolo e faixa', () => {
  const out = removeBackground(photo(), 40);
  assert.equal(alpha(out, 2, 2), 0); // fundo
  assert.equal(alpha(out, 20, 25), 255); // produto
  assert.equal(alpha(out, 20, 15), 255); // branco de dentro da embalagem
  assert.equal(alpha(out, 5, 36), 255); // faixa verde continua (não é fundo)
});

test('varinha apaga a faixa clicada e só ela', () => {
  const out = wandErase(removeBackground(photo(), 40), 5, 36, 40);
  assert.equal(alpha(out, 5, 36), 0);
  assert.equal(alpha(out, 35, 37), 255); // selo laranja fica
  assert.equal(alpha(out, 20, 25), 255);
});

test('corte retangular e pincel apagar/restaurar', () => {
  const src = photo();
  const c = crop(src, { x: 10, y: 3, w: 20, h: 27 });
  assert.equal(c.width, 20);
  assert.equal(c.height, 27);
  assert.deepEqual([...c.data.subarray(0, 4)], [255, 255, 255, 255]);
  const work = removeBackground(src, 40);
  brush(work, src, 20, 25, 2, true);
  assert.equal(alpha(work, 20, 25), 0);
  brush(work, src, 20, 25, 2, false);
  assert.equal(alpha(work, 20, 25), 255);
  assert.equal(alpha(work, 2, 2), 0); // fora do pincel não muda
});
