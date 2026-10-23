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
