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

test('gôndola automática: 12.12 só no encarte do dia, nunca por acaso', async () => {
  const { gondolaSlug } = await import('../lib/gondola-molds.ts');
  const slug = (x) =>
    gondolaSlug({ mold: 'Fim de Semana', day: 'Sábado', name: '', validity: '', ...x });
  assert.equal(slug({ mold: 'Padrão 12.12' }), 'padrao-12-12');
  assert.equal(slug({ name: 'Ofertas 12/12' }), 'padrao-12-12');
  assert.equal(slug({ validity: '12/12/2026' }), 'padrao-12-12');
  assert.equal(slug({ validity: 'SÓ DIA 12/12' }), 'padrao-12-12');
  assert.equal(slug({ mold: 'Dia P (16)', validity: '12/12' }), 'padrao-12-12');
  for (const validity of [
    '10 a 12/12',
    '10/12 a 12/12',
    '12/12 a 14/12',
    '11 e 12/12/2026',
    '12 a 12/12',
  ])
    assert.equal(slug({ validity }), 'fim-de-semana', validity);
  assert.equal(slug({ name: 'Encarte 12/12/2026' }), 'fim-de-semana');
  assert.equal(slug({ name: 'Encarte 10/10/2026' }), 'fim-de-semana');
  assert.equal(slug({ validity: '8 a 10/10' }), 'fim-de-semana');
  assert.equal(slug({ mold: 'Padrão 10.10 (10)', day: 'Dias especiais' }), 'padrao-10-10');
  assert.equal(slug({ mold: 'Dia P (16)', day: 'Dias especiais' }), 'dia-p');
  assert.equal(slug({ mold: 'X', day: 'Terça-feira' }), 'terca');
  assert.equal(slug({ mold: 'X', day: 'Sem dia fixo' }), 'semanal');
});

test('espaço que era coberto e foi preenchido também vira cartaz', async () => {
  const { gondolaOffers } = await import('../lib/encarte.ts');
  const filled = { ...offer, covered: true, empty: false };
  assert.equal(gondolaOffers([filled, { ...offer, covered: true, empty: true }]).length, 1);
});

test('nada de lookbehind: iPhone com iOS anterior ao 16.4 derruba a tela', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  for (const dir of ['app', 'lib', 'components'])
    for (const f of readdirSync(dir, { recursive: true }))
      if (/\.tsx?$/.test(f)) {
        // Comentários podem citar o recurso; o código não pode usar.
        const code = readFileSync(dir + '/' + f, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
        assert.ok(!/\(\?<[!=]/.test(code), dir + '/' + f);
      }
});
