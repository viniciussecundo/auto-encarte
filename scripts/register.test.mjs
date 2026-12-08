import test from 'node:test';
import assert from 'node:assert/strict';
import { detectGrid, detectGondola } from '../lib/register.ts';

/** Imagem sintética: fundo branco, retângulos coloridos. */
function image(w, h, paint) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const rect = (x0, y0, x1, y1, [r, g, b]) => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
  };
  paint(rect);
  return { width: w, height: h, data };
}

test('encarte: acha 3 linhas × 2 colunas de espaços pelas linhas cinza', () => {
  const px = image(400, 600, (rect) => {
    rect(0, 0, 400, 80, [200, 20, 20]); // cabeçalho vermelho
    rect(0, 240, 400, 243, [180, 180, 180]); // linhas horizontais
    rect(0, 410, 400, 413, [180, 180, 180]);
    rect(199, 80, 202, 600, [180, 180, 180]); // linha vertical
  });
  const r = detectGrid(px);
  assert.ok(r);
  assert.equal(r.rows, 3);
  assert.equal(r.columns, 2);
  assert.equal(r.slots.length, 6);
  assert.ok(Math.abs(r.slots[0].y - 80 / 600) < 0.01);
  assert.ok(r.validity.y < 80 / 600);
});

test('gôndola: acha os 2 cartazes e a faixa de validade', () => {
  // Folha 794×1123 como nos modelos: cabeçalho 0–125, produto até 498, faixa até 536.
  const px = image(794, 1123, (rect) => {
    for (const dy of [0, 560]) {
      rect(0, dy, 794, dy + 125, [10, 70, 10]);
      rect(0, dy + 498, 794, dy + 536, [10, 70, 10]);
    }
  });
  const r = detectGondola(px);
  assert.ok(r);
  assert.ok(Math.abs(r.top - 125) <= 2);
  assert.ok(Math.abs(r.bottom - 498) <= 2);
  assert.ok(Math.abs(r.step - 560) <= 2);
  assert.ok(Math.abs(r.band - 38) <= 3);
});

test('encarte: cada linha tem a sua divisão de colunas', () => {
  const px = image(400, 600, (rect) => {
    rect(0, 0, 400, 80, [20, 90, 30]);
    rect(0, 300, 400, 303, [180, 180, 180]);
    rect(0, 450, 400, 453, [180, 180, 180]);
    rect(132, 80, 135, 300, [180, 180, 180]); // 3 colunas em cima
    rect(265, 80, 268, 300, [180, 180, 180]);
    rect(199, 303, 202, 450, [180, 180, 180]); // 2 no meio
    rect(99, 453, 102, 600, [180, 180, 180]); // 4 embaixo
    rect(199, 453, 202, 600, [180, 180, 180]);
    rect(299, 453, 302, 600, [180, 180, 180]);
  });
  const r = detectGrid(px);
  assert.ok(r);
  assert.equal(r.rows, 3);
  assert.equal(r.slots.length, 9);
});
