// Gera moldes do Auto Encarte a partir das páginas vazias dos encartes do Canva.
// Uso: node scripts/canva/molds.mjs  → canva-import/molds.json, molds/<n>.jpg e previews
//
// Fundo: a própria página vazia exportada (as divisórias fazem parte da arte).
// Espaços: calculados das linhas da grade (elementos "line") dentro de cada painel branco,
// ou, quando não há linhas, de cada cartão (shape) com tamanho de espaço de produto.
// Estilo e validade: copiados das páginas preenchidas do mesmo design.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const PAGES = [
  { design: 'DAHNshJBp6k', page: 6, name: 'Super Frango', day: 'Segunda-feira' },
  { design: 'DAHNshJBp6k', page: 7, name: 'Super Frango destaque', day: 'Segunda-feira' },
  { design: 'DAHNshJBp6k', page: 18, name: 'Promoção Padaria', day: 'Terça-feira' },
  { design: 'DAHNshJBp6k', page: 19, name: 'Padaria Padrão', day: 'Terça-feira' },
  { design: 'DAHNsj5-5n8', page: 1, name: 'Fim de Semana Padrão', day: 'Sábado' },
  { design: 'DAHNsjKO4Ns', page: 1, name: 'Quarta Feirinha', day: 'Quarta-feira' },
  { design: 'DAHNsjKO4Ns', page: 9, name: 'Quarta Feirinha + Salgados', day: 'Quarta-feira' },
  { design: 'DAHNsjKO4Ns', page: 10, name: 'Quarta Feirinha + Salgados (2)', day: 'Quarta-feira' },
  { design: 'DAHNsjKO4Ns', page: 17, name: 'Quinta da Carne', day: 'Quinta-feira' },
  { design: 'DAHNsjKO4Ns', page: 21, name: 'Sextou Suíno', day: 'Sexta-feira' },
  { design: 'DAHNsjKO4Ns', page: 23, name: 'Sextou Suíno (2)', day: 'Sexta-feira' },
  { design: 'DAHNsQnseDM', page: 1, name: 'Super Ofertas Semanal', day: 'Sem dia fixo' },
];

const LOGO = 'MAHGpg0Et0g'; // carrinho "MP", presente em todas as artes
const flat = (els) => els.flatMap((e) => (e.type === 'group' ? flat(e.children) : [e]));
const text = (e) =>
  e.textRegions
    .map((r) => r.characters)
    .join('')
    .trim();
const color = (e) => e.paths?.[0]?.fill?.color?.color || null;
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const mode = (list) => {
  const n = new Map();
  for (const v of list.filter(Boolean)) n.set(v, (n.get(v) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
};
/** Linha da grade como segmento: vertical (x fixo) ou horizontal (y fixo). */
function segment(e) {
  const cx = e.left + e.width / 2;
  const cy = e.top + e.height / 2;
  const vertical = Math.abs((Math.abs(e.rotation || 0) % 180) - 90) < 5;
  return vertical
    ? { vertical: true, at: cx, from: cy - e.width / 2, to: cy + e.width / 2 }
    : { vertical: false, at: cy, from: cx - e.width / 2, to: cx + e.width / 2 };
}
const inside = (s, p) =>
  s.vertical
    ? s.at > p.left + 5 && s.at < p.left + p.width - 5 && s.to > p.top && s.from < p.top + p.height
    : s.at > p.top + 5 && s.at < p.top + p.height - 5 && s.to > p.left && s.from < p.left + p.width;

function slotsOf(page) {
  const { width: W, height: H } = page.dimensions;
  const els = flat(page.elements);
  const lines = els.filter((e) => e.type === 'line').map(segment);
  const shapes = els.filter((e) => e.type === 'shape' && e.width * e.height > W * H * 0.02);
  const cells = [];
  for (const p of shapes) {
    const own = lines.filter((s) => inside(s, p));
    if (own.length) {
      // Painel com grade: cada célula entre linhas consecutivas vira um espaço.
      // Linhas que cobrem só parte do painel (ex.: 3 colunas embaixo de 2) dividem
      // apenas as faixas que atravessam.
      const ys = [p.top, ...own.filter((s) => !s.vertical).map((s) => s.at), p.top + p.height]
        .sort((a, b) => a - b)
        .filter((v, i, a) => !i || v - a[i - 1] > 10);
      for (let r = 0; r < ys.length - 1; r++) {
        const mid = (ys[r] + ys[r + 1]) / 2;
        const xs = [
          p.left,
          ...own.filter((s) => s.vertical && s.from <= mid && s.to >= mid).map((s) => s.at),
          p.left + p.width,
        ]
          .sort((a, b) => a - b)
          .filter((v, i, a) => !i || v - a[i - 1] > 10);
        for (let c = 0; c < xs.length - 1; c++)
          cells.push({
            left: xs[c],
            top: ys[r],
            width: xs[c + 1] - xs[c],
            height: ys[r + 1] - ys[r],
          });
      }
    } else if (p.width * p.height < W * H * 0.25) {
      cells.push({ left: p.left, top: p.top, width: p.width, height: p.height }); // cartão
    }
  }
  // Recorta à página e ordena por linha e coluna.
  return cells
    .map((c) => {
      const x = Math.max(0, c.left);
      const y = Math.max(0, c.top);
      return { x, y, w: Math.min(W, c.left + c.width) - x, h: Math.min(H, c.top + c.height) - y };
    })
    .filter((c) => c.w > W * 0.08 && c.h > H * 0.05)
    .sort((a, b) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x)
    .map((c, i) => ({
      id: `slot-${i + 1}`,
      x: +(c.x / W).toFixed(4),
      y: +(c.y / H).toFixed(4),
      w: +(c.w / W).toFixed(4),
      h: +(c.h / H).toFixed(4),
      image: { x: 0.03, y: 0.02, w: 0.94, h: 0.59 },
      description: { x: 0.04, y: 0.63, w: 0.92, h: 0.14 },
      price: { x: 0.35, y: 0.78, w: 0.61, h: 0.2 },
    }));
}

/** Estilo e caixa de validade usados nas páginas preenchidas do mesmo design. */
function styleOf(pages) {
  const names = [];
  const prices = [];
  const priceBgs = [];
  const validity = [];
  for (const p of pages) {
    if (!p.dimensions) continue;
    const { width: W, height: H } = p.dimensions;
    for (const e of flat(p.elements)) {
      if (e.type === 'text') {
        const t = text(e);
        const c = e.textRegions[0]?.formatting?.color;
        if (/v[aá]lidas/i.test(t)) validity.push({ e, c, W, H });
        else if (/^\d{1,3}$/.test(t)) prices.push(c);
        else if (/[a-zà-ú]{3}.*\d/i.test(t)) names.push(c);
      } else if (
        e.type === 'shape' &&
        e.width < W * 0.2 &&
        e.height < H * 0.06 &&
        e.width > e.height
      )
        priceBgs.push(color(e));
    }
  }
  const v = validity[0];
  return {
    style: {
      font: 'Arial',
      size: 16,
      text: mode(names) || '#111111',
      priceBg: mode(priceBgs) || '#493619',
      priceText: mode(prices) || '#ffdd55',
      validityColor: mode(validity.map((x) => x.c)) || '#ffffff',
    },
    validity: v
      ? {
          x: +(Math.max(0, v.e.left) / v.W).toFixed(4),
          y: +(Math.max(0, v.e.top) / v.H).toFixed(4),
          w: +(Math.min(v.e.width, v.W) / v.W).toFixed(4),
          h: +(v.e.height / v.H).toFixed(4),
        }
      : null,
  };
}

mkdirSync('canva-import/molds', { recursive: true });
const out = [];
for (const [i, m] of PAGES.entries()) {
  const pages = JSON.parse(readFileSync(`canva-import/raw/${m.design}.json`, 'utf8')).design_content
    .pages;
  const page = pages[m.page - 1];
  const slots = slotsOf(page);
  // Cores das páginas preenchidas com o mesmo cabeçalho (mesma arte): um design do Canva
  // pode reunir temas diferentes (Quarta Feirinha, Quinta da Carne, Sextou Suíno).
  const header = (p) =>
    new Set(
      flat(p.elements || [])
        .filter((e) => e.fill?.media && e.top + e.height / 2 < p.dimensions.height * 0.15)
        .map((e) => e.fill.media.mediaId),
    );
  const mine = header(page);
  const same = pages.filter(
    (p) => p !== page && p.dimensions && [...header(p)].some((x) => mine.has(x) && x !== LOGO),
  );
  const found = styleOf(same.length ? same : pages);
  const { style } = found;
  // Preço precisa contrastar com o fundo da etiqueta (WCAG: razão mínima 3 para texto grande).
  if (contrast(style.priceText, style.priceBg) < 3)
    style.priceText = contrast('#ffffff', style.priceBg) >= 3 ? '#ffffff' : '#111111';
  // A validade não pode cobrir produtos: se cair sobre algum espaço, vai para a faixa
  // logo acima da grade (cabeçalho), centralizada.
  const top = Math.min(...slots.map((s) => s.y));
  const overlaps = (v) =>
    slots.some((s) => v.x < s.x + s.w && v.x + v.w > s.x && v.y < s.y + s.h && v.y + v.h > s.y);
  const validity =
    found.validity && !overlaps(found.validity)
      ? found.validity
      : { x: 0.3, y: +Math.max(0.005, top - 0.032).toFixed(4), w: 0.4, h: 0.026 };
  const file = `canva-import/molds/${i + 1}.jpg`;
  // Fundo em JPEG com 2000 px de altura: nítido para A4 e leve para o navegador.
  const img = sharp(`canva-import/pages/${m.design}/${m.page}.png`).resize({ height: 2000 });
  const info = await img.jpeg({ quality: 90 }).toFile(file);
  // Prévia com os espaços desenhados por cima, para conferência.
  const svg = `<svg width="${info.width}" height="${info.height}">${slots
    .map(
      (s, k) =>
        `<rect x="${s.x * info.width}" y="${s.y * info.height}" width="${s.w * info.width}" height="${s.h * info.height}" fill="rgba(47,79,216,.18)" stroke="#2f4fd8" stroke-width="6"/><text x="${s.x * info.width + 14}" y="${s.y * info.height + 50}" font-size="44" font-family="Arial" font-weight="bold" fill="#2f4fd8">${k + 1}</text>`,
    )
    .join('')}${
    validity
      ? `<rect x="${validity.x * info.width}" y="${validity.y * info.height}" width="${validity.w * info.width}" height="${validity.h * info.height}" fill="none" stroke="#d83a2f" stroke-width="6" stroke-dasharray="20 10"/>`
      : ''
  }</svg>`;
  // O sharp redimensiona antes de compor: compõe primeiro, depois reduz.
  const composed = await sharp(file)
    .composite([{ input: Buffer.from(svg) }])
    .toBuffer();
  await sharp(composed)
    .resize({ height: 700 })
    .jpeg()
    .toFile(`canva-import/molds/preview-${i + 1}.jpg`);
  out.push({
    ...m,
    file,
    width: info.width,
    height: info.height,
    slots,
    validity: validity || { x: 0.33, y: 0.032, w: 0.39, h: 0.044 },
    style,
  });
  console.log(`${i + 1}. ${m.name}: ${slots.length} espaços`);
}
writeFileSync('canva-import/molds.json', JSON.stringify(out, null, 1));
