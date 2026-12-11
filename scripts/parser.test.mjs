import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseList,
  parsePrice,
  saleUnit,
  listUnit,
  quantities,
  catalogDifferences,
} from '../lib/encarte.ts';

const one = (line) => {
  const o = parseList(line)[0];
  return [o.description, o.cents, o.unit];
};

test('preços em formatos comuns do WhatsApp', () => {
  assert.deepEqual(one('Arroz 5kg 22,90 cada'), ['Arroz 5kg', 2290, 'CADA']);
  assert.deepEqual(one('Coca 2L R$ 9,9'), ['Coca 2L', 990, 'CADA']);
  assert.deepEqual(one('TV 1.299,90'), ['TV', 129990, 'CADA']);
  assert.deepEqual(one('Óleo 900ml - 7,49 un'), ['Óleo 900ml', 749, 'CADA']);
  assert.deepEqual(one('Picanha 59,90/kg'), ['Picanha', 5990, 'KG']);
  assert.deepEqual(one('Sabão em pó - R$ 12'), ['Sabão em pó', 1200, 'CADA']);
  assert.deepEqual(one('Leite 1,5l - 6,99'), ['Leite 1,5l', 699, 'CADA']);
});

test('quantidades não viram preço', () => {
  assert.deepEqual(one('Refri 1,5'), ['Refri 1,5', null, 'CADA']);
  assert.deepEqual(one('Ovos 30'), ['Ovos 30', null, 'CADA']);
  assert.deepEqual(one('Produto sem preço'), ['Produto sem preço', null, 'CADA']);
});

test('parsePrice', () => {
  assert.equal(parsePrice('4,9'), 490);
  assert.equal(parsePrice('R$ 26.90'), 2690);
  assert.equal(parsePrice('1.299,90'), 129990);
  assert.equal(parsePrice('10'), null);
  assert.equal(parsePrice('R$ 10'), 1000);
  assert.equal(parsePrice('-1,00'), null);
  assert.equal(parsePrice('0,00'), null);
});

test('unidade de venda', () => {
  assert.equal(saleUnit('Coxa de frango kg'), 'KG');
  assert.equal(saleUnit('Linguiça 1kg'), 'CADA');
  assert.equal(saleUnit('Feijão preto kg'), 'CADA');
  assert.equal(saleUnit('File de peito Jaguá BDJ kg'), 'CADA');
  assert.equal(saleUnit('Batata 2kg'), 'CADA');
  assert.equal(saleUnit('Calabresa Sadia 2,5kg'), 'CADA');
  assert.equal(saleUnit('Picanha bovina'), 'KG');
  assert.equal(saleUnit('Contra filé o kg'), 'KG');
  assert.equal(saleUnit('Batata'), 'KG');
  assert.equal(saleUnit('Alface crespa unid'), 'CADA');
  assert.equal(saleUnit('Arroz 5kg'), 'CADA');
  assert.equal(saleUnit('Açúcar kg'), 'CADA');
  // A unidade da lista não pode ler o preço como embalagem ("59,90 kg" não é 59 kg).
  assert.equal(
    listUnit({ description: 'Picanha bovina', original: 'Picanha bovina - 59,90 kg' }),
    'KG',
  );
  assert.equal(listUnit({ description: 'Arroz 5kg', original: 'Arroz 5kg - 21,90' }), 'CADA');
  assert.equal(
    listUnit({ description: 'Picanha bovina', original: 'Picanha bovina - 59,90' }),
    null,
  );
  // Casos tirados das artes reais do Canva.
  for (const [t, u] of [
    ['PÉ DE GALINHA KG', 'KG'],
    ['QUEIJO MUSSARELA FATIADO 100G', 'CADA'],
    ['PRESUNTO PERDIGÃO FATIADO 100G', 'CADA'],
    ['OVOS BRANCOS CARTELA C/20', 'CADA'],
    ['PÃO SUÍÇO DA CASA C/6 UN', 'CADA'],
    ['MUSSARELA PEÇA OU PEDAÇO', 'KG'],
    ['LOMBINHO BOVINO', 'KG'],
    ['DRUMET CONGELADO', 'KG'],
    ['SALSICHA PERDIGÃO', 'KG'],
    ['CARNE MOÍDA CHULETÃO 500G', 'CADA'],
    ['FILÉ PEITO FRANGO jagua/ copacol BDJ KG', 'CADA'],
    ['FILÉ PEITO FRANGO ENVELOPADO KG', 'KG'],
    ['ESPAGUETE ALDENTE/CADORE KG', 'CADA'],
    ['FEIJÃO MÁXIMO KG', 'CADA'],
    ['mamão papaia/ coco verde un', 'CADA'],
    ['mamão formosa kg', 'KG'],
    ['UVA THOMPSON', 'CADA'],
    ['coco seco kg', 'KG'],
    ['KIT CHURRASCO', 'CADA'],
    ['BATATA PRÉ-FRITA EASY CHEF 2KG', 'CADA'],
    ['LEITE CONDENSADO GLÓRIA 395G TP', 'CADA'],
    ['BRAHMA 473ML PACK COM 12', 'CADA'],
    ['Pão de queijo C/12', 'CADA'],
    ['Bolo de cenoura pedaço', 'CADA'],
    ['Alho frito pote', 'CADA'],
  ])
    assert.equal(saleUnit(t), u, t);
  assert.equal(saleUnit('Coxa bandeja kg'), 'CADA');
});

test('quantidades com decimais', () => {
  assert.equal(quantities('Refri 1,5l'), '1500ml');
  assert.equal(quantities('Lava roupa 1.6 kg'), '1600g');
  assert.equal(quantities('Nescau 990gr'), '990g');
  const p = {
    id: 'x',
    name: 'Refri 5l',
    brand: '',
    pack: '5l',
    unit: 'CADA',
    aliases: [],
    assets: [],
    version: 1,
  };
  const [offer] = parseList('Refri 1,5l - 9,99');
  assert.ok(catalogDifferences(offer, p).some((s) => s.includes('Quantidade')));
  const [same] = parseList('Refri 5l - 9,99');
  assert.equal(
    catalogDifferences(same, p).some((s) => s.includes('Quantidade')),
    false,
  );
});
