import test from 'node:test';
import assert from 'node:assert/strict';
import { canSpan, setHighlight, emptyOffer, gondolaOffers } from '../lib/encarte.ts';

const slots = [
  { x: 0, y: 0, w: 0.5, h: 0.5 },
  { x: 0.5, y: 0, w: 0.5, h: 0.5 },
  { x: 0, y: 0.5, w: 0.5, h: 0.5 },
];
const offer = (d) => ({ ...emptyOffer(), empty: false, description: d, cents: 100 });

test('destaque ocupa o espaço ao lado só na mesma linha', () => {
  assert.equal(canSpan({ slots }, 0), true);
  assert.equal(canSpan({ slots }, 1), false);
});

test('destaque insere e retira o espaço coberto sem perder ofertas', () => {
  const offers = [offer('A'), offer('B'), offer('C')];
  const on = setHighlight(offers, 0, { label: 'OFERTA' }, true);
  assert.equal(on.length, 4);
  assert.equal(on[1].covered, true);
  assert.equal(on[2].description, 'B');
  assert.deepEqual(
    gondolaOffers(on).map((o) => o.description),
    ['A', 'B', 'C'],
  );
  const again = setHighlight(on, 0, { label: 'SÓ HOJE' }, true);
  assert.equal(again.length, 4);
  const off = setHighlight(again, 0, undefined, true);
  assert.deepEqual(
    off.map((o) => o.description),
    ['A', 'B', 'C'],
  );
});
