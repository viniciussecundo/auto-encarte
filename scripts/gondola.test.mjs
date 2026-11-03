import test from 'node:test';
import assert from 'node:assert/strict';
import { gondolaView, gondolaAdjust } from '../lib/encarte.ts';

const offer = {
  id: '1',
  original: '',
  description: 'X',
  cents: 100,
  unit: 'CADA',
  assets: [],
  confirmed: true,
  adjust: { image: 1.2, price: 1.5, parts: { num: { s: 1.3 } } },
};

test('gôndola usa foto do encarte e selo próprio', () => {
  assert.deepEqual(gondolaView(offer).adjust, { image: 1.2 });
  assert.deepEqual(gondolaView({ ...offer, gondolaPrice: { price: 0.8 } }).adjust, {
    image: 1.2,
    price: 0.8,
  });
});

test('ajuste na gôndola: selo fica só nela, foto vale nos dois', () => {
  const r = gondolaAdjust(offer, { image: 1.4, price: 0.9 });
  assert.deepEqual(r.adjust, { price: 1.5, parts: { num: { s: 1.3 } }, image: 1.4 });
  assert.deepEqual(r.gondolaPrice, { price: 0.9 });
});

test('salgados vão para a gôndola Festival de Salgados, folhas sem misturar modelos', async () => {
  const { isSalgado, gondolaSheets } = await import('../lib/encarte.ts');
  assert.equal(isSalgado('COSTELA SUÍNA SALGADA KG'), true);
  assert.equal(isSalgado('Bacon kg'), true);
  assert.equal(isSalgado('XISPE / ORELHA / GARGANTA KG'), true);
  assert.equal(isSalgado('Tomate kg'), false);
  const q = { id: 'q', slots: [1, 2] },
    f = { id: 'f', slots: [1, 2] };
  const sheets = gondolaSheets([
    { index: 0, mold: q },
    { index: 1, mold: q },
    { index: 2, mold: q },
    { index: 3, mold: f },
    { index: 4, mold: f },
    { index: 5, mold: f },
  ]);
  assert.deepEqual(
    sheets.map((s) => [s.mold.id, s.indexes]),
    [
      ['q', [0, 1]],
      ['q', [2]],
      ['f', [3, 4]],
      ['f', [5]],
    ],
  );
});
