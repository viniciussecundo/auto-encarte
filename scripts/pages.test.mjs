import test from 'node:test';
import assert from 'node:assert/strict';
import { parseList, layoutPages } from '../lib/encarte.ts';

test('numeração no começo dos produtos é ignorada', () => {
  const list = [
    '1. Arroz Tio João 5kg 24,90',
    '02 - Feijão Camil 1kg 7,49',
    '3) Açúcar União 1kg 4,99',
    '4º Óleo Soya 900ml 6,99',
    '#5 Café Pilão 500g 17,90',
    '6️⃣ Leite Italac 1L 4,79',
    '7 Macarrão Renata 500g 3,49',
    '5 kg Batata 12,90',
    '12-Sabão Omo 22,90',
  ];
  assert.deepEqual(
    parseList(list.join('\n')).map((o) => o.description),
    [
      'Arroz Tio João 5kg',
      'Feijão Camil 1kg',
      'Açúcar União 1kg',
      'Óleo Soya 900ml',
      'Café Pilão 500g',
      'Leite Italac 1L',
      'Macarrão Renata 500g',
      '5 kg Batata',
      'Sabão Omo',
    ],
  );
});

test('grade diferente por página: 22 na primeira, 20 nas outras', () => {
  const mold = (n) => ({ slots: Array.from({ length: n }, () => ({})) });
  const offers = Array.from({ length: 50 }, (_, i) => ({ id: String(i) }));
  const base = mold(20);
  const p = layoutPages(offers, base, [mold(22)]);
  assert.deepEqual(
    p.map((x) => [x.start, x.offers.length, x.mold.slots.length]),
    [
      [0, 22, 22],
      [22, 20, 20],
      [42, 8, 20],
    ],
  );
  assert.equal(layoutPages([], base).length, 1);
  assert.equal(layoutPages(offers.slice(0, 20), base, [null, mold(16)]).length, 1);
});

test('número que faz parte do nome ou da medida não é cortado', () => {
  const names = (t) => parseList(t).map((o) => o.description);
  assert.deepEqual(names('Arroz 5kg 24,90\n3 Corações Café 500g 15,99\n51 Cachaça 965ml 12,90'), [
    'Arroz 5kg',
    '3 Corações Café 500g',
    '51 Cachaça 965ml',
  ]);
  assert.deepEqual(names('1.5L Coca Cola 8,99'), ['1.5L Coca Cola']);
  assert.deepEqual(names('1 Arroz 5kg 24,90\n2 3 Corações Café 15,99\n3 Óleo 6,99'), [
    'Arroz 5kg',
    '3 Corações Café',
    'Óleo',
  ]);
});
