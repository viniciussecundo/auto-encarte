// Junta as ofertas extraídas em produtos únicos e cruza com a Biblioteca do Auto Encarte.
// Uso: node --experimental-strip-types scripts/canva/build-catalog.mjs [library.json]
//  → canva-import/catalog.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { normalize, saleUnit } from '../../lib/encarte.ts';

const offers = JSON.parse(readFileSync('canva-import/products.json', 'utf8'));
const libraryFile = process.argv[2] || 'canva-import/library.json';
const library = existsSync(libraryFile) ? JSON.parse(readFileSync(libraryFile, 'utf8')) : [];

// Mesma ordem de palavras não importa ("arroz tio jose 5kg" = "tio jose arroz 5 kg").
const key = (s) =>
  normalize(s)
    .split(' ')
    // Palavras de ligação e de unidade/embalagem não distinguem produtos
    // ("Melão Amarelo" = "Melão Amarelo Kg"; "Leite Pó 350g Sh" = "Leite Pó 350g").
    .filter(
      (w) =>
        ![
          'de',
          'do',
          'da',
          'dos',
          'das',
          'em',
          'p',
          'c',
          'kg',
          'un',
          'und',
          'unid',
          'unidade',
          'sh',
          'sache',
          'pct',
          'cada',
          'tp',
          'pt',
          'vd',
          'lata',
          'bdj',
        ].includes(w),
    )
    .sort()
    .join(' ');
const titleCase = (s) =>
  s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|[\s/(])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(\d+(?:[.,]\d+)?)\s?(Kg|G|Gr|Ml|L|Lt|Lts)\b/g, (m, n, u) => n + u.toLowerCase());

const libraryByKey = new Map();
for (const p of library) {
  if (p.deletedAt) continue;
  for (const n of [p.name, ...(p.aliases || [])]) libraryByKey.set(key(n), p);
}

const groups = new Map();
for (const o of offers) {
  const k = key(o.name);
  if (!k) continue;
  const g = groups.get(k) || { key: k, offers: [] };
  g.offers.push(o);
  groups.set(k, g);
}

// Uma imagem ligada a vários produtos diferentes é decoração (logo, faixa, selo).
const productsByMedia = new Map();
for (const g of groups.values())
  for (const o of g.offers)
    for (const img of o.images)
      productsByMedia.set(img.mediaId, (productsByMedia.get(img.mediaId) || new Set()).add(g.key));
// A mesma arte pode ter vários IDs no Canva: agrupa por semelhança visual (dHash).
const hashes = existsSync('canva-import/hashes.json')
  ? JSON.parse(readFileSync('canva-import/hashes.json', 'utf8'))
  : {};
const ids = Object.keys(hashes);
const parent = Object.fromEntries(ids.map((i) => [i, i]));
const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
for (let a = 0; a < ids.length; a++)
  for (let b = a + 1; b < ids.length; b++) {
    let d = 0;
    const x = hashes[ids[a]],
      y = hashes[ids[b]];
    for (let k = 0; k < x.length && d <= 24; k++) if (x[k] !== y[k]) d++;
    if (d <= 24) parent[root(ids[a])] = root(ids[b]);
  }
const productsByCluster = new Map();
for (const [m, keys] of productsByMedia) {
  const c = parent[m] ? root(m) : m;
  const set = productsByCluster.get(c) || new Set();
  for (const k of keys) set.add(k);
  productsByCluster.set(c, set);
}
const shared = new Set(
  [...productsByMedia.keys()].filter(
    (m) => productsByCluster.get(parent[m] ? root(m) : m).size > 6,
  ),
);

const catalog = [...groups.values()].map((g) => {
  // A oferta mais recente define nome, preço e unidade de referência.
  const sorted = g.offers.sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0) || b.page - a.page,
  );
  const latest = sorted[0];
  const images = [];
  for (const o of sorted)
    for (const img of o.images)
      if (
        !shared.has(img.mediaId) &&
        !images.includes(img.mediaId) &&
        existsSync(`canva-import/images/${img.mediaId}.png`)
      )
        images.push(img.mediaId);
  const units = new Set(g.offers.map((o) => o.unit));
  const match = libraryByKey.get(g.key);
  return {
    key: g.key,
    name: titleCase(latest.name),
    unit: units.size === 1 ? latest.unit : saleUnit(latest.name),
    lastCents: latest.cents,
    prices: [...new Set(g.offers.map((o) => o.cents))].sort((a, b) => a - b),
    occurrences: g.offers.length,
    designs: [...new Set(g.offers.map((o) => o.designTitle.trim()))],
    images: images.slice(0, 4),
    pendingImages: sorted.flatMap((o) => o.images).length > 0 && images.length === 0,
    library: match ? { id: match.id, name: match.name, hasImage: match.assets?.length > 0 } : null,
  };
});
catalog.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
writeFileSync('canva-import/catalog.json', JSON.stringify(catalog, null, 1));
const fresh = catalog.filter((c) => !c.library);
console.log(
  `${offers.length} ofertas → ${catalog.length} produtos únicos; ` +
    `${catalog.length - fresh.length} já na Biblioteca; ${fresh.length} novos; ` +
    `${catalog.filter((c) => !c.images.length).length} sem imagem recortada`,
);
