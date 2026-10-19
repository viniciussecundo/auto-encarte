import { newMold, uid, type Asset } from './encarte';
export function importedMold(asset: Asset, slug: string) {
  const m = newMold(asset, slug.replaceAll('-', ' '));
  m.id = 'seed-' + slug;
  if (
    !['fim-de-semana', 'super-ofertas', 'padaria', 'quarta-feirinha', 'quinta-da-carne'].includes(
      slug,
    )
  )
    return m;
  const big = asset.width === 1250;
  const xs = big ? [14, 312, 625, 944, 1235] : [11, 245, 500, 753, 990],
    ys = big
      ? slug === 'super-ofertas'
        ? [165, 418, 700, 1011, 1323, 1630, 1942]
        : [165, 418, 731, 1010, 1323, 1630, 1970]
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
  if (slug === 'super-ofertas') {
    // Medido na arte preenchida: o nome e o selo ficam a uma distância fixa do pé de cada bloco.
    for (const s of m.slots) {
      const h = s.h * asset.height;
      s.image = { x: 0.03, y: 0.03, w: 0.94, h: 1 - 0.03 - 116 / h };
      s.description = { x: 0.07, y: 1 - 112 / h, w: 0.72, h: 40 / h };
      s.price = { x: 0.44, y: 1 - 80 / h, w: 0.55, h: 74 / h };
    }
    m.style = {
      ...m.style,
      font: 'Poppins',
      size: 12.9,
      text: '#000000',
      priceBg: '#ED1516',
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
