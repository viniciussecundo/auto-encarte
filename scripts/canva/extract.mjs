// Extrai produtos (nome, preço, unidade, imagens) de designs do Canva salvos em raw/<id>.json.
// Uso: node scripts/canva/extract.mjs  → grava canva-import/products.json
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';

const dir = 'canva-import/raw';
const meta = existsSync('canva-import/designs.json')
  ? JSON.parse(readFileSync('canva-import/designs.json', 'utf8'))
  : {};
const flat = (els) => els.flatMap((e) => (e.type === 'group' ? flat(e.children) : [e]));
const text = (e) =>
  e.textRegions
    .map((r) => r.characters)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
const center = (e) => ({ x: e.left + e.width / 2, y: e.top + e.height / 2 });
const IGNORE =
  /^(mp|mercado|padr[aã]o|padaria|r\$|super|ofertas?|semana|cliente|oferta|imperd[ií]vel|confira|aproveite|a partir de|leve|pague|quarta feirinha|quinta da carne|fim de semana|tarde|dia)$/i;
const STATIC =
  /^\d+\s*(un|und|unid|kg|pct|x)\.?(\s*por)?\b|^(leve|por|cada|apenas|somente)\b|ofertas v[aá]lidas|enquanto durarem|imagens meramente|estoque|v[aá]lid[oa]s? (somente|de|at[eé])|^\d{1,2}\/\d{1,2}/i;
const UNIT = /^(cada|kg|un|und|unid|unidade|pct|pacote|bdj|bandeja|cx|caixa|dz|d[uú]zia|100g)$/i;

// Páginas "unsupported" (ex.: vídeo) não têm elementos legíveis; mantêm a numeração.
const load = (file) =>
  JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')).design_content.pages.map((p) =>
    p.dimensions ? p : { ...p, dimensions: { width: 1, height: 1 }, elements: [] },
  );
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

// Decoração (logo, faixas, fundos): imagens que costumam ficar no cabeçalho de cada
// painel, no topo da página ou ocupando quase toda a largura. A votação soma todos os
// designs, porque o mesmo logo às vezes escapa da regra em um deles. Produtos podem se
// repetir entre páginas (arroz toda semana), então a frequência não serve como critério.
const votes = new Map();
for (const file of files)
  for (const p of load(file)) {
    const { width: W, height: H } = p.dimensions;
    const els = flat(p.elements);
    // Faixas de cabeçalho: retângulos largos e baixos marcam o topo de cada painel.
    const bands = els.filter((e) => e.width > W * 0.8 && e.height < 200 && e.height > 20);
    for (const e of els) {
      const m = e.fill?.media?.mediaId;
      if (!m) continue;
      const cy = e.top + e.height / 2;
      const inBand = bands.some((b) => cy >= b.top && cy <= b.top + b.height);
      const v = votes.get(m) || { deco: 0, total: 0 };
      v.total++;
      if (inBand || e.width > W * 0.6 || cy < H * 0.1) v.deco++;
      votes.set(m, v);
    }
  }
const decoration = new Set([...votes].filter(([, v]) => v.deco / v.total >= 0.4).map(([m]) => m));

const out = [];
for (const file of files) {
  const id = file.replace('.json', '');
  const pages = load(file);
  pages.forEach((page, pageIndex) => {
    const els = flat(page.elements);
    const texts = els.filter((e) => e.type === 'text' && text(e));
    const names = texts.filter((e) => {
      const t = text(e);
      return (
        /[a-zà-ú]{3}/i.test(t) &&
        !IGNORE.test(t) &&
        !STATIC.test(t) &&
        !UNIT.test(t) &&
        t.length >= 4
      );
    });
    if (!names.length) return;
    const items = names.map((e) => ({
      anchor: center(e),
      top: e.top,
      name: text(e),
      int: [],
      dec: [],
      unit: [],
      images: [],
    }));
    const nearest = (e) => {
      const c = center(e);
      let best = null;
      let bestD = Infinity;
      for (const it of items) {
        const d = Math.hypot((c.x - it.anchor.x) * 0.6, c.y - it.anchor.y);
        if (d < bestD) [best, bestD] = [it, d];
      }
      return best;
    };
    for (const e of texts) {
      const t = text(e);
      const size = e.textRegions[0]?.formatting?.fontSize || 0;
      if (/^\d{1,4}$/.test(t)) nearest(e).int.push({ v: t, size });
      else if (/^,\s?\d{2}$/.test(t)) nearest(e).dec.push(t.replace(/\D/g, ''));
      else if (/^\d{1,4},\d{2}$/.test(t)) {
        const [i, d] = t.split(',');
        const it = nearest(e);
        it.int.push({ v: i, size });
        it.dec.push(d);
      } else if (UNIT.test(t)) nearest(e).unit.push(t.toUpperCase());
    }
    // Em grade (encarte A4, muitos produtos por página) a foto fica logo acima do nome;
    // nas gôndulas (2 por página) a foto fica ao lado, e vale o mais próximo.
    const grid = page.dimensions.height / page.dimensions.width > 1.5 && names.length > 8;
    const owner = (e) => {
      if (!grid) return nearest(e);
      const c = center(e);
      if (c.y < page.dimensions.height * 0.1) return null; // cabeçalho do encarte
      const bottom = e.top + e.height;
      let best = null;
      let bestD = Infinity;
      for (const it of items) {
        const gap = it.top - bottom;
        const dx = Math.abs(it.anchor.x - c.x);
        if (it.top < c.y || gap > 120 || dx > Math.max(e.width, 160)) continue;
        const d = Math.abs(gap) + dx * 0.5;
        if (d < bestD) [best, bestD] = [it, d];
      }
      return best;
    };
    for (const e of els) {
      const media = e.fill?.media;
      if (!media || media.type !== 'image' || decoration.has(media.mediaId)) continue;
      if (e.width * e.height < 60 * 60) continue;
      const it = owner(e);
      if (!it) continue;
      if (!it.images.some((x) => x.mediaId === media.mediaId))
        it.images.push({
          mediaId: media.mediaId,
          alt: media.altText?.text || '',
          box: { left: e.left, top: e.top, width: e.width, height: e.height },
        });
    }
    // Textos sem preço ("peça inteira!", "FESTIVAL DE") são complementos da arte:
    // as imagens que ficaram com eles pertencem ao produto com preço mais próximo.
    const priced = items.filter((it) => it.int.length);
    for (const it of items.filter((x) => !x.int.length)) {
      const target = priced
        .map((p) => [p, Math.hypot(p.anchor.x - it.anchor.x, p.anchor.y - it.anchor.y)])
        .sort((a, b) => a[1] - b[1])[0]?.[0];
      if (!target) continue;
      for (const img of it.images)
        if (!target.images.some((x) => x.mediaId === img.mediaId)) target.images.push(img);
    }
    for (const it of priced) {
      const main = it.int.sort((a, b) => b.size - a.size)[0]?.v;
      const cents = main ? Number(main) * 100 + Number(it.dec[0] || 0) : null;
      out.push({
        design: id,
        designTitle: meta[id]?.title || id,
        updatedAt: meta[id]?.updated_at || null,
        page: pageIndex + 1,
        pageSize: page.dimensions,
        name: it.name,
        cents,
        // Sem texto de unidade: "kg" no fim do nome (sem número antes) indica preço por quilo.
        unit: it.unit[0] || (/kg$/i.test(it.name) && !/ds*kg$/i.test(it.name) ? 'KG' : 'CADA'),
        images: it.images,
      });
    }
  });
}
writeFileSync('canva-import/products.json', JSON.stringify(out, null, 1));
console.log(`${out.length} ofertas extraídas`);
