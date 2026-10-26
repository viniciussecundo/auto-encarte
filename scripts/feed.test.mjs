import test from 'node:test';
import assert from 'node:assert/strict';
import { feedCampaign, feedChunks, feedRows, FEED_CAMPAIGNS } from '../lib/feed.ts';
import { priceText, descriptions } from '../lib/art-import.ts';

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

test('preço lido do selo', () => {
  assert.equal(priceText('R$ 9,98'), '9,98');
  assert.equal(priceText('2490'), '24,90');
  assert.equal(priceText('7'), '');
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
