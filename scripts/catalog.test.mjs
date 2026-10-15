import assert from 'node:assert/strict';
import {
  parseList,
  associate,
  catalogStatus,
  applyCatalogProduct,
  refreshCatalog,
  catalogDifferences,
  pages,
  pending,
} from '../lib/encarte.ts';
import { sample } from '../lib/sample.ts';
const asset = { id: 'image', name: 'arroz.png', width: 600, height: 600 };
const p = {
  id: 'rice',
  name: 'Arroz Tio José 5kg',
  brand: 'Tio José',
  pack: '5kg',
  unit: 'CADA',
  aliases: [],
  assets: [asset],
  version: 1,
};
const offers = parseList(sample);
assert.equal(catalogStatus(associate(offers, [p])[0], [p]), 'found');
assert.equal(catalogStatus(offers[0], [p, { ...p, id: 'duplicate' }]), 'review');
assert.equal(catalogStatus(offers[0], []), 'missing');
assert.equal(catalogStatus(offers[0], [{ ...p, assets: [] }]), 'review');
const repeated = parseList(
  'Arroz Tio José 5kg - 15.95\nArroz Tio Jose 5kg - 19,99\nArroz Tio José 1kg - 4,99',
);
const assigned = applyCatalogProduct(repeated, repeated[0].id, p);
assert.deepEqual(
  assigned.map((o) => o.cents),
  [1595, 1999, 499],
);
assert.deepEqual(
  assigned.map((o) => o.productId),
  ['rice', 'rice', undefined],
);
assert.deepEqual(
  assigned.map((o) => o.original),
  repeated.map((o) => o.original),
);
assert.equal(assigned[0].assets === p.assets, false);
const custom = { ...repeated[1], productId: 'manual', confirmed: true, assets: [asset] };
assert.equal(applyCatalogProduct([repeated[0], custom], repeated[0].id, p)[1].productId, 'manual');
assert.equal(refreshCatalog([custom], [p])[0].productId, 'manual');
assert.equal(refreshCatalog(repeated, [p])[0].productId, 'rice');
assert.ok(catalogDifferences(repeated[2], p).some((s) => s.includes('Quantidade')));
assert.ok(catalogDifferences(repeated[0], { ...p, brand: 'Outra marca', unit: 'KG' }).length >= 2);
const edition = { stage: 'catalog', offers: assigned };
const reloaded = JSON.parse(JSON.stringify(edition));
assert.equal(reloaded.stage, 'catalog');
assert.equal(reloaded.offers[1].productId, 'rice');
assert.equal(pending(reloaded.offers[2]), true);
assert.deepEqual(
  pages(refreshCatalog(offers, [p]), 24).map((p) => p.length),
  [24, 24],
);
assert.deepEqual(
  refreshCatalog(offers, [p]).map((o) => o.cents),
  offers.map((o) => o.cents),
);
console.log(
  'PASS: catalog groups, duplicate prices, explicit choices, missing images, differences, draft and 48-offer pagination.',
);
