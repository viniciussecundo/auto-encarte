import { newMold, uid, type Asset, type Box } from './encarte';
import { PROMO_MOLDS } from './promo-molds';
import { GONDOLA_MOLDS, gondolaLayout } from './gondola-molds';
import { GONDOLA_DAY } from './mold-profiles';

/**
 * Artes da Canva (SEMANAL ENCARTES a4) lidas elemento a elemento: grade em pixels da
 * exportação 1250×2000, cor do selo e lugar da validade. Fonte Poppins Bold em todas.
 */
const CANVA_STYLES: Record<string, { ys: number[]; priceBg: string; validity: Box }> = {
  'super-ofertas': {
    ys: [165, 418, 700, 1011, 1323, 1630, 1942],
    priceBg: '#ED1516',
    validity: { x: 0.33, y: 0.025, w: 0.4, h: 0.04 },
  },
  'outubro-rosa': {
    ys: [165, 418, 700, 1011, 1323, 1630, 1942],
    priceBg: '#E12B62',
    validity: { x: 0.33, y: 0.025, w: 0.4, h: 0.04 },
  },
  'semana-do-cliente': {
    ys: [165, 418, 700, 1011, 1323, 1630, 1942],
    priceBg: '#0C2EB6',
    validity: { x: 0.33, y: 0.025, w: 0.4, h: 0.04 },
  },
  'super-ofertas-largo-do-aarao': {
    ys: [371, 700, 1011, 1323, 1630, 1942],
    priceBg: '#E12B62',
    validity: { x: 0.03, y: 0.135, w: 0.55, h: 0.045 },
  },
};

export function importedMold(asset: Asset, slug: string) {
  const promo = PROMO_MOLDS[slug];
  const gondola = GONDOLA_MOLDS[slug];
  const m = newMold(asset, gondola?.name ?? promo?.name ?? slug.replaceAll('-', ' '));
  m.id = 'seed-' + slug;
  if (gondola) {
    Object.assign(m, gondolaLayout());
    m.day = GONDOLA_DAY;
    m.style = {
      ...m.style,
      font: 'Poppins',
      size: 44,
      text: '#000000',
      priceBg: '#000000',
      priceText: '#FFFFFF',
      validityColor: '#FFFFFF',
      priceStyle: 'caixa',
      validitySize: 160,
      ...gondola.style,
    };
    m.artboard = { preset: 'a4', width: 2480, height: 3508, mode: 'preencher' };
    return m;
  }
  if (promo) {
    m.slots = promo.slots.map((s) => ({ id: uid(), ...s }));
    m.validity = promo.validity;
    m.style = { ...m.style, ...promo.style };
    m.day = promo.day;
    return m;
  }
  const canva = asset.width === 1250 ? CANVA_STYLES[slug] : undefined;
  if (!canva && !['fim-de-semana', 'padaria', 'quarta-feirinha', 'quinta-da-carne'].includes(slug))
    return m;
  const big = asset.width === 1250;
  const xs = big ? [14, 312, 625, 944, 1235] : [11, 245, 500, 753, 990],
    ys = canva
      ? canva.ys
      : big
        ? [165, 418, 731, 1010, 1323, 1630, 1970]
        : [300, 560, 810, 1060, 1307, 1575];
  m.slots = [];
  for (let r = 0; r < ys.length - 1; r++)
    for (let c = 0; c < 4; c++)
      m.slots.push({
        id: uid(),
        x: xs[c] / asset.width,
        y: ys[r] / asset.height,
        w: (xs[c + 1] - xs[c]) / asset.width,
        h: (ys[r + 1] - ys[r]) / asset.height,
        image: { x: 0.03, y: 0.02, w: 0.94, h: 0.59 },
        description: { x: 0.04, y: 0.63, w: 0.92, h: 0.14 },
        price: { x: 0.35, y: 0.78, w: 0.61, h: 0.2 },
      });
  m.validity = big
    ? { x: 0.33, y: 0.025, w: 0.4, h: 0.04 }
    : { x: 0.05, y: 0.166, w: 0.9, h: 0.019 };
  m.style.size = 15;
  if (canva) {
    // Medido nas artes preenchidas: o nome e o selo ficam a uma distância fixa do pé de cada bloco.
    for (const s of m.slots) {
      const h = s.h * asset.height;
      s.image = { x: 0.03, y: 0.03, w: 0.94, h: 1 - 0.03 - 116 / h };
      s.description = { x: 0.07, y: 1 - 112 / h, w: 0.72, h: 40 / h };
      s.price = { x: 0.44, y: 1 - 80 / h, w: 0.55, h: 74 / h };
    }
    m.validity = canva.validity;
    m.style = {
      ...m.style,
      font: 'Poppins',
      size: 12.9,
      text: '#000000',
      priceBg: canva.priceBg,
      priceText: '#FFDE59',
      validityColor: '#FFFFFF',
    };
  }
  m.day =
    slug === 'quarta-feirinha'
      ? 'Quarta-feira'
      : slug === 'quinta-da-carne'
        ? 'Quinta-feira'
        : slug === 'fim-de-semana'
          ? 'Sábado'
          : 'Sem dia fixo';
  return m;
}
