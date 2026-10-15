export type Box = { x: number; y: number; w: number; h: number };
export type Asset = { id: string; name: string; width: number; height: number };
export type Product = {
  id: string;
  name: string;
  brand: string;
  pack: string;
  unit: string;
  aliases: string[];
  assets: Asset[];
  notes?: string;
  archived?: boolean;
  deletedAt?: string;
  version: number;
};
export type SlotColors = { text?: string; priceBg?: string; priceText?: string };
export type Slot = Box & {
  id: string;
  image: Box;
  description: Box;
  price: Box;
  colors?: SlotColors;
};
export type Mold = {
  id: string;
  name: string;
  day: string;
  background: Asset;
  slots: Slot[];
  validity: Box;
  style: {
    font: string;
    size: number;
    text: string;
    priceBg: string;
    priceText: string;
    validityColor: string;
  };
  archived?: boolean;
  version: number;
};
export type Offer = {
  id: string;
  original: string;
  description: string;
  cents: number | null;
  unit: string;
  assets: Asset[];
  productId?: string;
  confirmed: boolean;
  note?: string;
};
export type Edition = {
  id: string;
  name: string;
  validity: string;
  original: string;
  mold: Mold;
  offers: Offer[];
  stage?: 'catalog' | 'layout';
  deletedAt?: string;
  version: number;
  updatedAt?: string;
};
export const days = [
  'Sem dia fixo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
];
export function uid() {
  return crypto.randomUUID();
}
export function normalize(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(
      /(\d)\s*(gr|g|kg|ml|lts?|l)\b/g,
      (_, n, u) => n + ' ' + (u === 'gr' ? 'g' : /^lt/.test(u) ? 'l' : u),
    )
    .replace(/\bgr\b/g, 'g')
    .replace(/\b(?:lt|lts|litros)\b/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
function canonical(s: string) {
  return normalize(s)
    .split(' ')
    .filter((x) => !['de', 'do', 'da', 'dos', 'das', 'em'].includes(x))
    .sort()
    .join(' ');
}
export function saleUnit(s: string) {
  const n = normalize(s);
  return /\bkg$/.test(n) &&
    !/(feijao|farinha|acucar|creme|arroz|espaguete|macarrao|lava roupa|sabao)/.test(n)
    ? 'KG'
    : 'CADA';
}
export function price(cents: number | null) {
  return cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
}
export function slotColors(m: Mold, s: Slot) {
  return {
    text: s.colors?.text || m.style.text,
    priceBg: s.colors?.priceBg || m.style.priceBg,
    priceText: s.colors?.priceText || m.style.priceText,
  };
}
export function parsePrice(s: string): number | null {
  const v = s.trim().replace(/^R\$\s*/i, '');
  if (!/^\d{1,6}(?:[.,]\d{2})$/.test(v)) return null;
  const n = Math.round(Number(v.replace(',', '.')) * 100);
  return n > 0 && n <= 99999999 ? n : null;
}
export function parseList(text: string): Offer[] {
  return text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith('```') && !/^🛒|^#{1,6}\s|^PROMO[ÇC][ÃA]O\b/i.test(x))
    .map((original) => {
      const clean = original
        .replace(/^\d+[.)]\s*/, '')
        .replace(/[*`]/g, '')
        .trim();
      const m = clean.match(/(?:\s*[—–-]\s*|\s+)(?:R\$\s*)?(\d{1,6}[.,]\d{2})\s*$/i);
      const description = (m ? clean.slice(0, m.index) : clean).trim();
      return {
        id: uid(),
        original,
        description,
        cents: m ? parsePrice(m[1]) : null,
        unit: saleUnit(description),
        assets: [],
        confirmed: false,
      };
    });
}
export function suggest(offer: Offer, products: Product[]) {
  const n = normalize(offer.description);
  const words = new Set(n.split(' '));
  return products
    .filter((p) => !p.archived && !p.deletedAt)
    .map((p) => {
      const names = [p.name, ...p.aliases].map(normalize);
      const exact = names.some((v) => canonical(v) === canonical(n));
      const score = Math.max(
        ...names.map((name) => {
          const a = name.split(' ');
          const overlap = a.filter((x) => words.has(x)).length;
          return overlap / Math.max(a.length, words.size);
        }),
      );
      return { product: p, exact, score: exact ? 2 : score };
    })
    .filter((x) => x.score > 0.18)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}
export function associate(offers: Offer[], products: Product[]) {
  return offers.map((o) => {
    const s = suggest(o, products);
    const exact = s.filter((x) => x.exact);
    if (exact.length === 1 && exact[0].product.assets.length) {
      const p = exact[0].product;
      return {
        ...o,
        assets: structuredClone(p.assets),
        productId: p.id,
        unit: p.unit,
        confirmed: true,
      };
    }
    return o;
  });
}
export function catalogStatus(o: Offer, products: Product[]): 'found' | 'review' | 'missing' {
  if (o.confirmed && o.assets.length) return 'found';
  return o.productId || o.assets.length || suggest(o, products).length ? 'review' : 'missing';
}
export function applyCatalogProduct(offers: Offer[], offerId: string, p: Product) {
  const origin = offers.find((o) => o.id === offerId);
  if (!origin) return offers;
  return offers.map((o) =>
    o.id === offerId ||
    (!o.confirmed &&
      !o.productId &&
      !o.assets.length &&
      normalize(o.description) === normalize(origin.description))
      ? {
          ...o,
          productId: p.id,
          assets: structuredClone(p.assets),
          unit: p.unit,
          confirmed: p.assets.length > 0,
        }
      : o,
  );
}
export function refreshCatalog(offers: Offer[], products: Product[]) {
  return offers.map((o) =>
    o.productId || o.assets.length || o.confirmed ? o : associate([o], products)[0],
  );
}
export function catalogDifferences(o: Offer, p: Product) {
  const notes: string[] = [];
  const source = normalize(o.description);
  const target = normalize(p.name + ' ' + p.pack);
  const quantities = (s: string) =>
    [...s.matchAll(/\b(\d+) (kg|g|ml|l)\b/g)]
      .map(
        (m) =>
          String(Number(m[1]) * (m[2] === 'kg' || m[2] === 'l' ? 1000 : 1)) +
          (m[2] === 'kg' || m[2] === 'g' ? 'g' : 'ml'),
      )
      .sort()
      .join(',');
  if (p.brand && !(' ' + source + ' ').includes(' ' + normalize(p.brand) + ' '))
    notes.push('Marca do cadastro: ' + p.brand + ' — confirme com a lista.');
  if (quantities(source) && quantities(target) && quantities(source) !== quantities(target))
    notes.push('Quantidade/embalagem diferente: ' + (p.pack || p.name));
  if (normalize(o.unit) !== normalize(p.unit))
    notes.push('Unidade: lista ' + o.unit + ' / cadastro ' + p.unit);
  for (const word of ['sache', 'vidro', 'lata', 'caixa', 'cartela', 'bandeja', 'pet'])
    if (
      source.includes(word) !== target.includes(word) &&
      (source.includes(word) || target.includes(word))
    )
      notes.push('Confira a embalagem: ' + word);
  return notes;
}
export function grid(rows: number, cols: number, area: Box): Slot[] {
  return Array.from({ length: rows * cols }, (_, i) => ({
    id: uid(),
    x: area.x + ((i % cols) * area.w) / cols,
    y: area.y + (Math.floor(i / cols) * area.h) / rows,
    w: area.w / cols,
    h: area.h / rows,
    image: { x: 0.03, y: 0.02, w: 0.94, h: 0.59 },
    description: { x: 0.04, y: 0.63, w: 0.92, h: 0.14 },
    price: { x: 0.35, y: 0.78, w: 0.61, h: 0.2 },
  }));
}
export function newMold(background: Asset, name = 'Novo molde'): Mold {
  return {
    id: uid(),
    name,
    day: 'Sem dia fixo',
    background,
    version: 0,
    slots: grid(6, 4, { x: 0.015, y: 0.09, w: 0.97, h: 0.89 }),
    validity: { x: 0.33, y: 0.032, w: 0.39, h: 0.044 },
    style: {
      font: 'Arial',
      size: 16,
      text: '#111111',
      priceBg: '#493619',
      priceText: '#ffdd55',
      validityColor: '#ffffff',
    },
  };
}
export function pages(offers: Offer[], capacity: number) {
  if (capacity < 1) throw Error('O molde precisa de pelo menos um espaço.');
  return Array.from({ length: Math.max(1, Math.ceil(offers.length / capacity)) }, (_, i) =>
    offers.slice(i * capacity, (i + 1) * capacity),
  );
}
export function pending(o: Offer) {
  return (
    !o.description.trim() || o.cents === null || o.cents <= 0 || !o.assets.length || !o.confirmed
  );
}
export function moldProblems(m: Mold) {
  const errors: string[] = [];
  if (!m.name.trim()) errors.push('Informe o nome do molde.');
  if (!m.slots.length) errors.push('Adicione pelo menos um espaço.');
  const check = (b: Box) =>
    [b.x, b.y, b.w, b.h].every(Number.isFinite) &&
    b.x >= 0 &&
    b.y >= 0 &&
    b.w > 0 &&
    b.h > 0 &&
    b.x + b.w <= 1.001 &&
    b.y + b.h <= 1.001;
  if (!check(m.validity)) errors.push('A validade ultrapassa a arte.');
  m.slots.forEach((s, i) => {
    if (!check(s) || ![s.image, s.description, s.price].every(check))
      errors.push(`Espaço ${i + 1}: mantenha as áreas dentro dos limites.`);
    for (let j = 0; j < i; j++) {
      const b = m.slots[j];
      if (
        Math.min(s.x + s.w, b.x + b.w) - Math.max(s.x, b.x) > 0.002 &&
        Math.min(s.y + s.h, b.y + b.h) - Math.max(s.y, b.y) > 0.002
      )
        errors.push(`Espaços ${j + 1} e ${i + 1} se sobrepõem.`);
    }
  });
  return errors;
}
