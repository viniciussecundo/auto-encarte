import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { parseList, pages } from '../lib/encarte.ts';
import { sample } from '../lib/sample.ts';
const source = fs
  .readFileSync(new URL('../lib/mold-profiles.ts', import.meta.url), 'utf8')
  .replace("'./encarte'", JSON.stringify(new URL('../lib/encarte.ts', import.meta.url).href));
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createVariant, duplicateVariant, profileMolds, profileDay } = await import(
  'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
);
const asset = { id: 'test', name: 'test.png', width: 1000, height: 1600 };
const molds = [16, 20, 24].map((n) => createVariant(asset, 'Teste ' + n, 'Segunda-feira', n));
assert.deepEqual(
  molds.map((m) => m.slots.length),
  [16, 20, 24],
);
assert.deepEqual(
  molds.map((m) => pages(parseList(sample), m.slots.length).map((p) => p.length)),
  [
    [16, 16, 16],
    [20, 20, 8],
    [24, 24],
  ],
);
const copy = duplicateVariant(molds[0], 'Terça-feira');
copy.slots[0].image.w = 0.5;
assert.equal(molds[0].slots[0].image.w, 0.94);
assert.notEqual(copy.id, molds[0].id);
assert.equal(
  profileMolds([...molds, duplicateVariant(molds[0], 'Segunda-feira')], 'Segunda-feira', '16')
    .length,
  2,
);
assert.equal(profileMolds([{ ...copy, archived: true }], 'Terça-feira', '16').length, 0);
assert.equal(profileMolds([{ ...copy, archived: true }], 'Terça-feira', '16', true).length, 1);
assert.equal(profileDay({ ...copy, day: 'Sem dia fixo' }), 'Sem dia fixo');
assert.equal(
  profileMolds([{ ...copy, slots: copy.slots.slice(0, 15) }], 'Terça-feira', 'other').length,
  1,
);
console.log('PASS: perfis, grades, cópias isoladas, arquivamento e paginação 48 ofertas.');
