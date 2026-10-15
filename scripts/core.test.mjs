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
assert.equal(parsePrice('4,9'), null);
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
