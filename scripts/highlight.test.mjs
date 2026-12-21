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

test('mover e retirar oferta em destaque leva junto o espaço coberto', async () => {
  const { moveOffer, clearOffer, applyChanges } = await import('../lib/encarte.ts');
  const o = (id, x = {}) => ({ id, description: id, assets: [], cents: 1, unit: 'CADA', ...x });
  const list = [
    o('a'),
    o('B', { highlight: { label: 'OFERTA' } }),
    o('b2', { covered: true, empty: true }),
    o('c'),
  ];
  const ids = (l) => l.map((x) => x.id).join(' ');
  assert.equal(ids(moveOffer(list, 1, 1).offers), 'a c B b2');
  assert.equal(moveOffer(list, 1, 1).index, 2);
  assert.equal(ids(moveOffer(list, 1, -1).offers), 'B b2 a c');
  assert.equal(ids(moveOffer(list, 3, -1).offers), 'a c B b2');
  assert.equal(moveOffer(list, 3, -1).index, 1);
  assert.equal(ids(moveOffer(list, 0, 1).offers), 'B b2 a c');
  assert.equal(moveOffer(list, 0, 1).index, 2);
  assert.equal(moveOffer(list, 0, -1), null);
  assert.equal(moveOffer(list, 3, 1), null);
  const cleared = clearOffer(list, 1);
  assert.equal(cleared[1].empty, true);
  assert.equal(cleared[1].id, 'B');
  assert.equal(cleared[2].covered, undefined);
  assert.equal(ids(applyChanges(list, [{ id: '1', kind: 'remover', line: '', index: 1 }])), 'a c');
});
