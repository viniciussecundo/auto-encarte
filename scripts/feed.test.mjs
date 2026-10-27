import test from 'node:test';
import assert from 'node:assert/strict';
import { feedCampaign, feedChunks, feedRows, FEED_CAMPAIGNS } from '../lib/feed.ts';
import { descriptions, findSeals, nameFor, cleanName, validityOf } from '../lib/art-import.ts';

test('campanha do Feed pelo nome ou pelo dia do molde', () => {
  assert.equal(
    feedCampaign({ name: 'Quinta da Carne', day: '' }),
    FEED_CAMPAIGNS['quinta-da-carne'],
  );
  assert.equal(
    feedCampaign({ name: 'Molde X', day: 'Quarta-feira' }),
    FEED_CAMPAIGNS['quarta-feirinha'],
  );
  assert.equal(
    feedCampaign({ name: 'Operação Preço Baixo', day: '' }),
    FEED_CAMPAIGNS['operacao-preco-baixo'],
  );
  assert.equal(feedCampaign({ name: 'Livre', day: 'Sem dia fixo' }), undefined);
});

test('linhas da grade e divisão em posts de 3 linhas', () => {
  const slots = [];
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 4; c++) slots.push({ y: 0.1 + r * 0.15, h: 0.15, x: c / 4, w: 0.25 });
  const rows = feedRows({ slots });
  assert.equal(rows.length, 6);
  // Página 1250×2000 a 1080 px: linha de 300 px vira ~259; faixa de 800 cabe 3.
  const chunks = feedChunks(rows, 1250, 2000, 800);
  assert.deepEqual(
    chunks.map((c) => c.length),
    [3, 3],
  );
});

test('selo de preço: reais grandes e centavos pequenos no alto', () => {
  const b = (x0, y0, x1, y1) => ({ x0, y0, x1, y1, px: [] });
  const blobs = [
    b(100, 100, 160, 200), // 3
    b(170, 100, 230, 200), // 9
    b(240, 80, 265, 130), // 9 (centavos)
    b(270, 80, 295, 130), // 0
    b(500, 100, 560, 200), // mancha sem centavos (foto)
  ];
  const seals = findSeals(blobs, 20);
  assert.equal(seals.length, 1);
  assert.equal(seals[0].reais.length, 2);
  const segs = [
    { text: 'QUEIJO MUSSARELA', bbox: { x0: 100, y0: 20, x1: 300, y1: 40 } },
    { text: 'PEÇA KG', bbox: { x0: 100, y0: 45, x1: 200, y1: 65 } },
    { text: 'PADARIA', bbox: { x0: 600, y0: 0, x1: 700, y1: 20 } },
  ];
  assert.equal(nameFor(seals[0], segs, new Set()), 'QUEIJO MUSSARELA PEÇA KG');
});

test('nomes separados por coluna na mesma linha', () => {
  const w = (text, x0, x1) => ({ text, bbox: { x0, x1, y0: 100, y1: 120 } });
  const out = descriptions([
    w('COCA', 10, 60),
    w('COLA', 66, 116),
    w('2L', 122, 140),
    w('ARROZ', 300, 370),
    w('5KG', 376, 410),
  ]);
  assert.deepEqual(
    out.map((d) => d.text),
    ['COCA COLA 2L', 'ARROZ 5KG'],
  );
});

test('nome sem cabeçalho da loja nem data, e validade lida da arte', () => {
  assert.equal(cleanName('E PADRAL ADARIA MARGARINA QUALY 500G'), 'MARGARINA QUALY 500G');
  assert.equal(cleanName("PADRAL 'ADARIA BISCOITO RECHEADO BONO"), 'BISCOITO RECHEADO BONO');
  assert.equal(cleanName('DIA 27/10/2026'), '');
  assert.equal(cleanName('QUEIJO PRATO PEÇA OU PEDAÇO KG'), 'QUEIJO PRATO PEÇA OU PEDAÇO KG');
  assert.equal(
    validityOf(['VÁLIDAS SOMENTE DIA 27/10/2026', "'ÁLIDAS SOMENTE DIA 27/10/2026", 'X']),
    '27/10',
  );
  assert.equal(validityOf(['OFERTAS VÁLIDAS 24 E 25/10']), '24 e 25/10');
});
