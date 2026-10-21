import assert from 'node:assert/strict';
import {
  parseList,
  parsePrice,
  pages,
  associate,
  newMold,
  moldProblems,
  slotColors,
} from '../lib/encarte.ts';
import { sample } from '../lib/sample.ts';
const offers = parseList(sample);
assert.equal(offers.length, 48);
assert.equal(offers[0].cents, 1595);
assert.equal(offers[47].cents, 1397);
assert.ok(offers.every((x) => x.cents !== null));
assert.deepEqual(
  pages(offers, 24).map((x) => x.length),
  [24, 24],
);
assert.equal(offers[7].description, 'Achocolatado Nescau 990gr');
assert.equal(parsePrice('R$ 26.90'), 2690);
assert.equal(parsePrice('4,9'), 490);
assert.equal(parsePrice('-1,00'), null);
assert.equal(parseList('Produto sem preço')[0].cents, null);
assert.equal(parseList('1. Produto 2kg - 17.90')[0].cents, 1790);
const asset = { id: 'a', name: 'nescau.png', width: 600, height: 600 };
const product = {
  id: 'p',
  name: 'Achocolatado Nescau 350g',
  brand: 'Nescau',
  pack: '350g',
  unit: 'CADA',
  aliases: [],
  assets: [asset],
  version: 1,
};
assert.equal(associate([offers[7]], [product])[0].confirmed, false);
const same = { ...product, name: offers[7].description };
assert.equal(associate([offers[7]], [same])[0].confirmed, true);
assert.equal(associate([offers[7]], [same, { ...same, id: 'p2' }])[0].confirmed, false);
const mold = newMold(asset);
assert.equal(moldProblems(mold).length, 0);
const edition = { mold: structuredClone(mold) };
mold.slots[0].image.w = 0.2;
assert.equal(edition.mold.slots[0].image.w, 0.94);
mold.slots.push({ ...mold.slots[0], id: 'overlap' });
assert.ok(moldProblems(mold).length > 0);
const colored = newMold(asset);
assert.equal(slotColors(colored, colored.slots[0]).text, colored.style.text);
colored.slots[0].colors = { text: '#123456', priceText: '#abcdef' };
assert.deepEqual(slotColors(colored, colored.slots[0]), {
  text: '#123456',
  priceBg: colored.style.priceBg,
  priceText: '#abcdef',
});
console.log(
  'PASS: 48 ofertas, preços, paginação, correspondência conservadora, snapshots e limites dos moldes.',
);

// Ajuste por produto: caixas crescem a partir do centro sem sair do espaço.
{
  const { scaleBox, adjustment, cleanAdjust, fullAdjust } = await import('../lib/encarte.ts');
  const slot = { x: 0, y: 0, w: 100, h: 100 };
  assert.deepEqual(scaleBox({ x: 25, y: 25, w: 50, h: 50 }, 1.5, slot), {
    x: 12.5,
    y: 12.5,
    w: 75,
    h: 75,
  });
  assert.deepEqual(scaleBox({ x: 10, y: 60, w: 40, h: 40 }, 1.5, slot), {
    x: 0,
    y: 40,
    w: 60,
    h: 60,
  });
  assert.deepEqual(scaleBox({ x: 0, y: 0, w: 80, h: 80 }, 2, slot), { x: 0, y: 0, w: 100, h: 100 });
  const neutral = { image: 1, name: 1, price: 1, imageX: 0, imageY: 0, copies: 1 };
  assert.deepEqual(adjustment({}), neutral);
  assert.deepEqual(adjustment({ adjust: { image: 5, name: 0.1, imageX: 2, copies: 9 } }), {
    ...neutral,
    image: 1.8,
    name: 0.5,
    imageX: 0.5,
    copies: 3,
  });
  assert.equal(cleanAdjust(fullAdjust({})), undefined);
  assert.equal(cleanAdjust(fullAdjust({ adjust: { copies: 2 } })).copies, 2);
  // Peças do selo: só as alteradas são guardadas, e os limites valem.
  const moved = cleanAdjust(
    fullAdjust({ adjust: { parts: { num: { x: 0.2, s: 9 }, cur: { s: 1 } } } }),
  );
  assert.deepEqual(moved.parts, { num: { x: 0.2, y: 0, s: 2.5 } });
  assert.equal(fullAdjust({ adjust: { priceX: 4 } }).priceX, 0.5);
  console.log('PASS: ajuste por produto (escala, limites e valores padrão).');
}

// Moldes de promoção: medidas válidas, sem sobreposição e validade com data.
{
  const { PROMO_MOLDS } = await import('../lib/promo-molds.ts');
  const { validityLine, moldProblems, newMold } = await import('../lib/encarte.ts');
  const counts = Object.fromEntries(
    Object.entries(PROMO_MOLDS).map(([k, m]) => [k, m.slots.length]),
  );
  assert.deepEqual(counts, {
    'operacao-preco-baixo-24': 24,
    'operacao-preco-baixo-12': 12,
    'dia-p-16': 16,
    'padrao-8-8': 6,
    'padrao-10-10': 10,
  });
  for (const [slug, p] of Object.entries(PROMO_MOLDS)) {
    const m = newMold({ id: 'a', name: 'a.jpg', width: 1250, height: 2000 }, slug);
    m.slots = p.slots.map((s, i) => ({ id: 's' + i, ...s }));
    m.validity = p.validity;
    assert.deepEqual(moldProblems(m), [], slug);
  }
  const style = { ...PROMO_MOLDS['dia-p-16'].style };
  assert.equal(validityLine(style, '21/10'), 'AS OFERTAS SÃO VÁLIDAS SOMENTE DIA 21/10');
  console.log('PASS: moldes de promoção.');
}
{
  const { splitProducts } = await import('../lib/encarte.ts');
  const prod = (id, name) => ({
    id,
    name,
    aliases: [],
    pack: '',
    brand: '',
    unit: 'CADA',
    assets: [{ id: 'a' + id, name: 'v2-000' + id + '.png', width: 1, height: 1 }],
  });
  const products = [prod(1, 'Coca Cola 2L'), prod(2, 'Fanta 2L')];
  const [o] = parseList('Coca Cola 2L / Fanta 2L 9,98');
  assert.equal(o.cents, 998);
  assert.deepEqual(splitProducts(o.description), ['Coca Cola 2L', 'Fanta 2L']);
  const [a] = associate([o], products);
  assert.equal(a.assets.length, 2);
  assert.ok(a.confirmed);
  assert.deepEqual(splitProducts('Carne C/ osso kg'), ['Carne C/ osso kg']);
  const [b] = associate(parseList('Coca Cola 2L / Sprite 2L 9,98'), products);
  assert.equal(b.assets.length, 0);
  console.log('PASS: vários produtos por bloco.');
}
{
  const { parseChanges, applyChanges } = await import('../lib/encarte.ts');
  const base = parseList(
    'COCA COLA 2L 9,98\nFanta Laranja 2L 7,49\nDetergente Ypê 500ml 2,49\nPernil suíno kg 12,97',
  );
  const ch = parseChanges(
    'Alterações:\nCoca Cola 2L 8,99\nTirar Fanta Laranja 2L\nPernil suino kg sai\nIncluir Guaraná 2L 6,99\nArroz Tio João 5kg 24,90\nDetergente Ypê 500ml 2,49\nbatata sem preço',
    base,
    [],
  );
  assert.deepEqual(
    ch.map((c) => c.kind),
    ['preco', 'remover', 'remover', 'incluir', 'incluir', 'igual', 'duvida'],
  );
  const out = applyChanges(base, ch);
  assert.equal(out.length, 4);
  assert.equal(out[0].cents, 899);
  assert.deepEqual(out.map((o) => o.description).slice(-2), ['Guaraná 2L', 'Arroz Tio João 5kg']);
  console.log('PASS: mudanças parciais.');
}
