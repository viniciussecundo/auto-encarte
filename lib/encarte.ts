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
/** Elemento livre na arte (como no Canva): texto, imagem ou forma, em frações da arte. */
export type MoldElement = {
  id: string;
  kind: 'text' | 'image' | 'rect' | 'ellipse';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Graus, girando pelo canto superior esquerdo. */
  rotation?: number;
  text?: string;
  font?: string;
  color?: string;
  weight?: 'bold' | 'normal' | 'black';
  align?: 'left' | 'center' | 'right';
  stroke?: string;
  asset?: Asset;
  fill?: string;
  /** Arredondamento do retângulo (% da menor medida). */
  radius?: number;
  opacity?: number;
  locked?: boolean;
  /** Na frente dos produtos (padrão) ou atrás deles, logo acima do fundo. */
  behind?: boolean;
};
export function newElement(kind: MoldElement['kind'], asset?: Asset): MoldElement {
  const base = { id: uid(), kind, x: 0.3, y: 0.4, w: 0.4, h: 0.08 };
  if (kind === 'text')
    return { ...base, text: 'SEU TEXTO', color: '#ffffff', weight: 'bold', align: 'center' };
  if (kind === 'image' && asset) {
    const w = 0.3,
      h = Math.min(0.5, (w * asset.height) / asset.width);
    return { ...base, w, h, asset };
  }
  return { ...base, h: 0.1, fill: '#e30613', radius: kind === 'rect' ? 20 : undefined };
}
export type Mold = {
  id: string;
  name: string;
  day: string;
  /** Cliente dono do molde (id); sem valor, é do cliente padrão. */
  client?: string;
  /** Gôndola vinculada a este encarte (id do molde de gôndola); sem valor, escolhe pelo nome/dia. */
  gondolaId?: string;
  background: Asset;
  slots: Slot[];
  validity: Box;
  /** Textos, imagens e formas livres por cima da arte (camadas na ordem da lista). */
  elements?: MoldElement[];
  /** Outras faixas de validade com o mesmo texto (gôndola: uma em cada cartaz da folha). */
  extraValidity?: Box[];
  style: {
    font: string;
    size: number;
    text: string;
    priceBg: string;
    priceText: string;
    validityColor: string;
    /** Tamanho do selo de preço em % (100 = medida da arte da Canva). */
    priceSize?: number;
    /** 'grande': selo alto com o número quase do tamanho dele (modelo oficial de outras artes). */
    priceStyle?: 'compacto' | 'grande' | 'caixa';
    /** Cor de uma plaquinha atrás do nome (artes de promoção). */
    nameBg?: string;
    /** Tamanho do texto da validade em % (100 = padrão). */
    validitySize?: number;
    /** Texto livre da validade; vazio usa "OFERTAS VÁLIDAS" + a data da edição. */
    validityText?: string;
    /** Fonte só do selo de preço; sem valor usa a fonte do molde. */
    priceFont?: string;
    /** Nome do produto: negrito (padrão) ou normal. */
    nameWeight?: 'bold' | 'normal';
    /** Nome em MAIÚSCULAS (padrão) ou como foi digitado. */
    nameCase?: 'upper' | 'original';
    nameAlign?: 'left' | 'center' | 'right';
    /** Arredondamento do selo em % da altura (0 = reto, 50 = pílula). */
    priceRadius?: number;
    /** Espessura do preço: normal, negrito ou extra (mais grosso, como nas artes da Canva). */
    priceWeight?: 'normal' | 'bold' | 'black';
    /** Tamanho (%) de cada peça do selo: número, centavos, "R$" e unidade. */
    priceNumSize?: number;
    priceCentsSize?: number;
    priceCurSize?: number;
    priceUnitSize?: number;
    /** Contorno do preço e do nome (cor); sem valor, sem contorno. */
    priceStroke?: string;
    nameStroke?: string;
    /** Sombra leve no preço e no nome. */
    textShadow?: boolean;
    /** Nome cresce nos espaços maiores (ex.: oferta do dia ocupando duas linhas). */
    nameAuto?: boolean;
    /** Cor das faixas que sobram no Feed/Story (sem ela, a cor da borda do fundo). */
    bandColor?: string;
    /** Fundo dos posts de Feed: 'auto' (pelo nome/dia), 'none', 'custom' (feedImage) ou uma campanha. */
    feedTheme?: string;
    /** Fundo próprio do Feed (1080×1350), ex.: arte de Natal. */
    feedImage?: Asset;
    /** Onde começam as ofertas no fundo próprio (px de 1350). */
    feedTop?: number;
    /** Tamanho (%) e cor da validade nos posts de Feed. */
    feedValiditySize?: number;
    feedValidityColor?: string;
  };
  /** Área de trabalho (tamanho da arte). Sem ela vale o tamanho original do fundo. */
  artboard?: Artboard;
  /** Margem de segurança em px da área de trabalho (guia no editor). */
  safeMargin?: number;
  archived?: boolean;
  version: number;
};
export type Offer = {
  id: string;
  original: string;
  description: string;
  cents: number | null;
  unit: string;
  /** Símbolo da moeda; vazio usa R$. */
  currency?: string;
  assets: Asset[];
  productId?: string;
  confirmed: boolean;
  note?: string;
  /** Ajuste de tamanho só desta oferta (1 = tamanho do molde). */
  adjust?: OfferAdjust;
  /** Espaço vazio: a oferta foi retirada e o lugar fica livre (as seguintes não andam). */
  empty?: boolean;
  /** Ajuste do selo de preço só na gôndola (o espaço lá é outro; foto e nome são comuns). */
  gondolaPrice?: Pick<OfferAdjust, (typeof PRICE_ADJUST)[number]>;
  /** Modelo de gôndola só desta oferta (ex.: Festival de Salgados); vazio segue o do encarte. */
  gondolaMoldId?: string;
  /** Cores só desta oferta (texto e selo); vazio segue o espaço e o molde. */
  colors?: SlotColors;
  /** Destaque: ocupa também o espaço ao lado (mesma linha), selo maior e faixa com o texto. */
  highlight?: { label: string; color?: string };
  /** Espaço tomado pelo destaque da oferta anterior: não desenha nada. */
  covered?: boolean;
  /** Selo aplicado nesta oferta (escolhido à mão, nunca automático). */
  badge?: OfferBadge;
};
/** Selo da oferta: um dos prontos (desenhado) ou uma imagem enviada. */
export type OfferBadge = {
  name: string;
  text?: string;
  shape?: BadgeShape;
  color?: string;
  textColor?: string;
  asset?: Asset;
  /** Canto da foto e tamanho (1 = padrão). */
  corner?: 'tl' | 'tr';
  s?: number;
};
export type BadgeShape = 'estrela' | 'circulo' | 'faixa';
/** Selo guardado na biblioteca (os enviados pela agência). */
/** Visual salvo para reaplicar (Natal, Black Friday…): estilo e elementos, sem o fundo. */
export type Theme = {
  id: string;
  name: string;
  client?: string;
  style: Partial<Mold['style']>;
  elements?: MoldElement[];
  version: number;
  updatedAt?: string;
};
/** Partes do estilo que um tema leva (fundo do Feed incluso; posições dos espaços não). */
export function themeFrom(m: Mold, name: string): Omit<Theme, 'version'> {
  return {
    id: uid(),
    name,
    client: m.client,
    style: structuredClone(m.style),
    elements: structuredClone(m.elements ?? []),
  };
}
export function applyTheme(m: Mold, t: Theme): Mold {
  return {
    ...m,
    style: { ...m.style, ...structuredClone(t.style) },
    elements: structuredClone(t.elements ?? []).map((e) => ({ ...e, id: uid() })),
  };
}
export type Badge = OfferBadge & {
  id: string;
  client?: string;
  version: number;
  updatedAt?: string;
};
/** Selos prontos, desenhados pelo próprio site (texto editável). */
export const BADGE_PRESETS: OfferBadge[] = [
  {
    name: 'Leve 3 pague 2',
    text: 'LEVE 3\nPAGUE 2',
    shape: 'estrela',
    color: '#E30613',
    textColor: '#FFFFFF',
  },
  { name: '-30%', text: '-30%', shape: 'circulo', color: '#E30613', textColor: '#FFFFFF' },
  {
    name: 'Preço de clube',
    text: 'PREÇO DE\nCLUBE',
    shape: 'faixa',
    color: '#0B4EA2',
    textColor: '#FFDE59',
  },
  {
    name: 'Limite por cliente',
    text: 'LIMITE 3 POR\nCLIENTE',
    shape: 'faixa',
    color: '#111111',
    textColor: '#FFFFFF',
  },
  { name: 'Só hoje', text: 'SÓ\nHOJE', shape: 'circulo', color: '#FFDE59', textColor: '#E30613' },
];
export const HIGHLIGHT_LABELS = ['OFERTA', 'SÓ HOJE', 'IMPERDÍVEL', 'SUPER OFERTA'];
/** O espaço seguinte está na mesma linha (à direita)? Só aí o destaque ocupa 2 espaços. */
export function canSpan(m: Pick<Mold, 'slots'>, local: number) {
  const a = m.slots[local],
    b = m.slots[local + 1];
  return Boolean(a && b && Math.abs(a.y - b.y) < 0.01 && Math.abs(b.x - (a.x + a.w)) < 0.02);
}
/**
 * Liga ou desliga o destaque da oferta `i`. Ligado e com espaço ao lado, entra uma oferta
 * "coberta" logo depois: a numeração e as páginas continuam batendo com os espaços.
 */
export function setHighlight(
  offers: Offer[],
  i: number,
  highlight: Offer['highlight'],
  span: boolean,
): Offer[] {
  const out = [...offers];
  const hadCover = out[i + 1]?.covered;
  out[i] = { ...out[i], highlight };
  if (highlight && span && !hadCover) out.splice(i + 1, 0, { ...emptyOffer(), covered: true });
  if ((!highlight || !span) && hadCover) out.splice(i + 1, 1);
  return out;
}
/** Partes do ajuste que são do selo de preço. */
export const PRICE_ADJUST = ['price', 'priceX', 'priceY', 'parts'] as const;
function pickAdjust(a: OfferAdjust | undefined, price: boolean): OfferAdjust {
  const out: OfferAdjust = {};
  for (const [k, v] of Object.entries(a ?? {}))
    if (v !== undefined && (PRICE_ADJUST as readonly string[]).includes(k) === price)
      (out as Record<string, unknown>)[k] = v;
  return out;
}
const orNone = (a: OfferAdjust) => (Object.keys(a).length ? a : undefined);
/** A oferta como sai na gôndola: foto e nome do encarte, selo com o ajuste próprio. */
export function gondolaView(o: Offer): Offer {
  return { ...o, adjust: orNone({ ...pickAdjust(o.adjust, false), ...o.gondolaPrice }) };
}
/** Guarda um ajuste feito na gôndola: o selo fica só nela, o resto vale também no encarte. */
export function gondolaAdjust(o: Offer, next: OfferAdjust | undefined): Partial<Offer> {
  return {
    adjust: orNone({ ...pickAdjust(o.adjust, true), ...pickAdjust(next, false) }),
    gondolaPrice: orNone(pickAdjust(next, true)),
  };
}
/** Espaço livre, deixado no lugar de uma oferta retirada ou aberto para colar uma foto. */
export function emptyOffer(): Offer {
  return {
    id: uid(),
    original: '',
    description: '',
    cents: null,
    unit: 'CADA',
    assets: [],
    confirmed: false,
    empty: true,
  };
}
export type OfferAdjust = {
  image?: number;
  name?: number;
  price?: number;
  /** Deslocamento da foto dentro do bloco, em fração do bloco (-0,5 a 0,5). */
  imageX?: number;
  imageY?: number;
  /** Quantas vezes a mesma foto aparece lado a lado (1 a 3). */
  copies?: number;
  /** Posição do selo e do nome, em fração do bloco. */
  priceX?: number;
  priceY?: number;
  nameX?: number;
  nameY?: number;
  /** Peças do selo (cifrão, número, centavos, unidade): deslocamento em alturas do selo e escala. */
  parts?: Partial<Record<PartKey, PartAdjust>>;
};
export type PartKey = 'cur' | 'num' | 'dec' | 'unit';
export type PartAdjust = { x?: number; y?: number; s?: number };
export const PART_KEYS: PartKey[] = ['cur', 'num', 'dec', 'unit'];
export const OFFSET_MAX = 0.5;
export const COPIES_MAX = 3;
export const ADJUST_MIN = 0.5;
export const ADJUST_MAX = 1.8;
export type Edition = {
  id: string;
  name: string;
  validity: string;
  original: string;
  mold: Mold;
  offers: Offer[];
  stage?: 'catalog' | 'layout';
  /** Gôndolas geradas do encarte: mesmas ofertas e ajustes, 2 por folha. */
  /** `mold`: cópia do modelo com os ajustes de layout feitos neste encarte. */
  gondola?: {
    on: boolean;
    moldId?: string;
    mold?: Mold;
    /** Layout ajustado neste encarte dos outros modelos usados por oferta (por id). */
    molds?: Record<string, Mold>;
  };
  /** Grade própria de cada página (índice = página); vazio usa `mold`. */
  pageMolds?: (Mold | null)[];
  /** Cliente do encarte (id); sem valor, é do cliente padrão. */
  client?: string;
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
  // Moldes de datas e campanhas (Dia P, Preço Baixo, 8.8, 10.10…): escolhidos pelo nome.
  'Dias especiais',
  // Moldes de gôndola (2 cartazes por folha A4), gerados a partir do encarte.
  'Gôndolas',
];
/** Ofertas que viram cartaz de gôndola: as preenchidas, na ordem do encarte. */
export function gondolaOffers(offers: Offer[]) {
  return offers.filter((o) => !o.empty && !o.covered && (o.description.trim() || o.cents !== null));
}
/** Itens do Festival de Salgados (carnes salgadas e defumadas), que têm gôndola própria. */
const SALGADOS = [
  'salgad',
  'bacon',
  'carne seca',
  'charque',
  'jaba',
  'calabresa',
  'paio',
  'xispe',
  'orelha',
  'garganta',
  'rabo',
  'pe suino',
  'toucinho',
  'defumad',
];
export function isSalgado(description: string) {
  const d = normalize(description);
  return SALGADOS.some((k) => d.includes(k));
}
/**
 * Folhas de gôndola: cada folha só junta cartazes do mesmo modelo (como nas artes da Canva),
 * na ordem das ofertas; troca de modelo começa folha nova.
 */
export function gondolaSheets<M extends { id: string; slots: unknown[] }>(
  cards: { index: number; mold: M }[],
) {
  const sheets: { mold: M; indexes: number[] }[] = [];
  for (const c of cards) {
    const last = sheets[sheets.length - 1];
    if (
      last &&
      last.mold.id === c.mold.id &&
      last.indexes.length < Math.max(1, c.mold.slots.length)
    )
      last.indexes.push(c.index);
    else sheets.push({ mold: c.mold, indexes: [c.index] });
  }
  return sheets;
}
/** Clientes da agência: cada um com os seus moldes, gôndolas e encartes. */
export type Client = { id: string; name: string; version: number; updatedAt?: string };
/** Tudo o que existia antes dos clientes é do Mercado Padrão. */
export const DEFAULT_CLIENT = 'mercado-padrao';
export const clientOf = (x: { client?: string }) => x.client || DEFAULT_CLIENT;
/** Opção "+ Novo cliente…" dos campos Cliente: abre o cadastro rápido. */
export const NEW_CLIENT = '__novo';
export const clientOptions = (clients: Client[]) => [
  ...clients.map((c) => ({ value: c.id, label: c.name })),
  { value: NEW_CLIENT, label: '+ Novo cliente…' },
];
/** Lista de clientes, sempre com o padrão (mesmo antes de ser salvo). */
export function clientList(saved: Client[]): Client[] {
  const list = saved.some((c) => c.id === DEFAULT_CLIENT)
    ? saved
    : [{ id: DEFAULT_CLIENT, name: 'Mercado Padrão', version: 0 }, ...saved];
  return [...list].sort((a, b) =>
    a.id === DEFAULT_CLIENT ? -1 : b.id === DEFAULT_CLIENT ? 1 : a.name.localeCompare(b.name),
  );
}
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
/** Itens vendidos por embalagem mesmo quando a lista escreve "kg" (ex.: "Feijão kg"). */
const PACKAGED =
  /(feijao|farinha|acucar|creme|arroz|espaguete|macarrao|lava roupa|sabao|cafe|sal |sal$|fuba|leite em po|achocolatado|detergente|amaciante|racao|biscoito|bolacha|massa|oleo|margarina|manteiga|requeijao|iogurte|refrigerante|refri|cerveja|suco|agua)/;
/**
 * Itens normalmente vendidos a granel, por quilo: carnes, aves, peixes, hortifrúti e frios
 * fatiados. Só valem quando a lista não diz a embalagem nem "kg"/"un".
 */
const BY_WEIGHT = new RegExp(
  '\\b(' +
    [
      'picanha',
      'alcatra',
      'patinho',
      'acem',
      'peito bovino',
      'lombinho',
      'carne especial',
      'mocoto',
      'bucho',
      'rabada',
      'chispe',
      'xispe',
      'orelha',
      'garganta',
      'barriga',
      'picadinho',
      'copa lombo',
      'carre',
      'drumet',
      'salsicha',
      'pe de galinha',
      'pescoco',
      'passarinho',
      'strogonoff',
      'queijo minas',
      'queijo mussarela',
      'berinjela',
      'alho',
      'caqui',
      'coco seco',
      'peca inteira',
      'pedaco',
      'coxao',
      'musculo',
      'cupim',
      'fraldinha',
      'maminha',
      'contra file',
      'contrafile',
      'file mignon',
      'costela',
      'paleta',
      'lagarto',
      'carne moida',
      'carne de sol',
      'charque',
      'carne seca',
      'bisteca',
      'lombo',
      'pernil',
      'panceta',
      'toucinho',
      'bacon',
      'linguica toscana',
      'linguica',
      'calabresa',
      'frango inteiro',
      'coxa',
      'sobrecoxa',
      'asa',
      'asinha',
      'peito de frango',
      'file de peito',
      'coracao',
      'moela',
      'figado',
      'tilapia',
      'peixe',
      'sardinha fresca',
      'camarao',
      'tomate',
      'batata',
      'cebola',
      'cenoura',
      'beterraba',
      'chuchu',
      'abobora',
      'abobrinha',
      'pepino',
      'pimentao',
      'mandioca',
      'aipim',
      'inhame',
      'banana',
      'maca',
      'laranja',
      'limao',
      'mamao',
      'melancia',
      'melao',
      'manga',
      'abacate',
      'pera',
      'goiaba',
      'maracuja',
      'tangerina',
      'mexerica',
      'ponkan',
      'abacaxi',
      'pessego',
      'ameixa',
      'kiwi',
      'mussarela',
      'mucarela',
      'queijo prato',
      'presunto',
      'mortadela',
      'salame',
      'apresuntado',
      'peito de peru',
      'pao frances',
      'pao de sal',
    ].join('|') +
    ')\\b',
);
/** Itens normalmente vendidos por unidade mesmo sendo hortifrúti (maço, pé, unidade). */
const BY_PIECE =
  /\b(alface|couve|cheiro verde|salsinha|cebolinha|coentro|repolho|brocolis|couve flor|rucula|agriao|espinafre|hortela|abacaxi|melancia inteira|coco verde|uva|morango|mamao papaia|papaia|ovo|ovos)\b/;

/**
 * Unidade dita na própria lista, sem adivinhar: "1kg", "500g", "2 kg" e "un/pct/cx/bdj" são
 * embalagem (CADA); "kg" solto, "o kg", "/kg", "quilo" e "granel" são preço por quilo (KG).
 * Sem nada disso, devolve null.
 */
export function unitHint(s: string): 'KG' | 'CADA' | null {
  const n = normalize(s).replace(/(\d),(\d)/g, '$1.$2');
  if (
    /\b(bdj|bandeja|un|und|unid|unidade|unidades|cada|pct|pacote|cx|caixa|fardo|lata|garrafa|kit|duzia|maco|cartela|pack|sache|tp)\b|\bpe\b(?! de)|\bc\/\s*\d+/.test(
      n,
    )
  )
    return 'CADA';
  // Número colado à medida: embalagem fechada (1kg, 2 kg, 500g, 1.5kg, 2l, 350ml).
  if (/\d\s*(kg|kgs|g|gr|grs|ml|l|lt|lts|litro|litros)\b/.test(n)) return 'CADA';
  if (/\b(kg|kgs|kilo|quilo|granel)\b/.test(n)) return PACKAGED.test(n) ? 'CADA' : 'KG';
  return null;
}
export function saleUnit(s: string) {
  const hint = unitHint(s);
  if (hint) return hint;
  const n = normalize(s);
  if (BY_PIECE.test(n)) return 'CADA';
  return BY_WEIGHT.test(n) && !PACKAGED.test(n) ? 'KG' : 'CADA';
}
const quantityUnits: Record<string, [number, 'g' | 'ml']> = {
  g: [1, 'g'],
  gr: [1, 'g'],
  kg: [1000, 'g'],
  ml: [1, 'ml'],
  l: [1000, 'ml'],
  lt: [1000, 'ml'],
  lts: [1000, 'ml'],
  litro: [1000, 'ml'],
  litros: [1000, 'ml'],
};
/** Quantidades do texto em g/ml, preservando decimais como "1,5l" ou "1.6 kg". */
export function quantities(s: string) {
  const text = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ml|litros|litro|lts|lt|l)\b/g)]
    .map((m) => {
      const [factor, unit] = quantityUnits[m[2]];
      return Math.round(Number(m[1].replace(',', '.')) * factor) + unit;
    })
    .sort()
    .join(',');
}
/** Fatores de tamanho da oferta, limitados ao intervalo permitido. */
export function adjustment(o: Pick<Offer, 'adjust'>) {
  const f = (v?: number) =>
    v === undefined || !Number.isFinite(v) ? 1 : Math.min(ADJUST_MAX, Math.max(ADJUST_MIN, v));
  const off = (v?: number) =>
    v === undefined || !Number.isFinite(v) ? 0 : Math.min(OFFSET_MAX, Math.max(-OFFSET_MAX, v));
  const copies = o.adjust?.copies;
  return {
    image: f(o.adjust?.image),
    name: f(o.adjust?.name),
    price: f(o.adjust?.price),
    imageX: off(o.adjust?.imageX),
    imageY: off(o.adjust?.imageY),
    copies:
      copies === undefined || !Number.isFinite(copies)
        ? 1
        : Math.min(COPIES_MAX, Math.max(1, Math.round(copies))),
  };
}
/** Posições e peças do selo, limitadas ao permitido. */
export function layoutAdjust(o: Pick<Offer, 'adjust'>) {
  const n = (v: number | undefined, lim: number) =>
    v === undefined || !Number.isFinite(v) ? 0 : Math.min(lim, Math.max(-lim, v));
  const parts = {} as Record<PartKey, { x: number; y: number; s: number }>;
  for (const k of PART_KEYS) {
    const a = o.adjust?.parts?.[k];
    parts[k] = {
      x: n(a?.x, 3),
      y: n(a?.y, 3),
      s:
        a?.s === undefined || !Number.isFinite(a.s)
          ? 1
          : Math.min(PART_SCALE_MAX, Math.max(PART_SCALE_MIN, a.s)),
    };
  }
  return {
    priceX: n(o.adjust?.priceX, OFFSET_MAX),
    priceY: n(o.adjust?.priceY, OFFSET_MAX),
    nameX: n(o.adjust?.nameX, OFFSET_MAX),
    nameY: n(o.adjust?.nameY, OFFSET_MAX),
    parts,
  };
}
export const PART_SCALE_MIN = 0.4;
export const PART_SCALE_MAX = 2.5;
/** Tudo o que se ajusta num produto, já normalizado. */
export function fullAdjust(o: Pick<Offer, 'adjust'>) {
  return { ...adjustment(o), ...layoutAdjust(o) };
}
/** Ajuste igual ao padrão do molde não precisa ser guardado. */
export function cleanAdjust(a: ReturnType<typeof fullAdjust>): OfferAdjust | undefined {
  const parts: NonNullable<OfferAdjust['parts']> = {};
  for (const k of PART_KEYS) {
    const v = a.parts[k];
    if (v.x || v.y || v.s !== 1) parts[k] = v;
  }
  const neutral =
    a.image === 1 &&
    a.name === 1 &&
    a.price === 1 &&
    !a.imageX &&
    !a.imageY &&
    a.copies === 1 &&
    !a.priceX &&
    !a.priceY &&
    !a.nameX &&
    !a.nameY &&
    !Object.keys(parts).length;
  if (neutral) return undefined;
  const rest: Record<string, unknown> = { ...a };
  delete rest.parts;
  return (Object.keys(parts).length ? { ...rest, parts } : rest) as OfferAdjust;
}
/**
 * Aumenta ou reduz uma caixa a partir do centro, sem sair dos limites (o espaço do produto).
 * Quando encosta numa borda, desliza para dentro em vez de cortar.
 */
export function scaleBox(b: Box, factor: number, bounds: Box): Box {
  const w = Math.min(b.w * factor, bounds.w);
  const h = Math.min(b.h * factor, bounds.h);
  const x = Math.min(Math.max(b.x + (b.w - w) / 2, bounds.x), bounds.x + bounds.w - w);
  const y = Math.min(Math.max(b.y + (b.h - h) / 2, bounds.y), bounds.y + bounds.h - h);
  return { x, y, w, h };
}
export function price(cents: number | null) {
  return cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
}
export function slotColors(m: Mold, s: Slot, o?: Pick<Offer, 'colors'>) {
  return {
    text: o?.colors?.text || s.colors?.text || m.style.text,
    priceBg: o?.colors?.priceBg || s.colors?.priceBg || m.style.priceBg,
    priceText: o?.colors?.priceText || s.colors?.priceText || m.style.priceText,
  };
}
/**
 * Aceita "15,95", "15.95", "9,9", "1.299,90" e "R$ 10".
 * Inteiros só valem com "R$" para não confundir quantidades com preços.
 */
/** Preço digitado num campo: aceita também número inteiro ("10" = R$ 10,00). */
export function parseTypedPrice(s: string): number | null {
  const v = s.trim().replace(/^R\$\s*/i, '');
  if (/^\d{1,6}$/.test(v)) return Number(v) * 100;
  return parsePrice(s);
}
export function parsePrice(s: string): number | null {
  const raw = s.trim();
  const currency = /^R\$/i.test(raw);
  const v = raw.replace(/^R\$\s*/i, '');
  let value: number;
  if (/^\d{1,3}(?:\.\d{3})+,\d{2}$/.test(v)) value = Number(v.replace(/\./g, '').replace(',', '.'));
  else if (/^\d{1,6}[.,]\d{1,2}$/.test(v)) value = Number(v.replace(',', '.'));
  else if (currency && /^\d{1,6}$/.test(v)) value = Number(v);
  else return null;
  const n = Math.round(value * 100);
  return n > 0 && n <= 99999999 ? n : null;
}
const linePrice =
  /(\s*[—–-]\s*|\s+)(R\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d{1,6}(?:[.,]\d{1,2})?)(?:\s*\/?\s*(kg|cada|und|unid|unidade|un|pct|pacote))?\s*$/i;
// Só ASCII nas expressões: emoji de número (variação + "keycap") somem, travessões viram "-"
// e "º/ª/°" viram "." antes de procurar a numeração.
const LIST_MARK_TO: Record<string, string> = {
  [String.fromCharCode(0x2013)]: '-',
  [String.fromCharCode(0x2014)]: '-',
  [String.fromCharCode(0xba)]: '.',
  [String.fromCharCode(0xaa)]: '.',
  [String.fromCharCode(0xb0)]: '.',
};
const LIST_MARKS = new RegExp(
  '[' +
    [0xfe0f, 0x20e3, 0x2013, 0x2014, 0xba, 0xaa, 0xb0]
      .map((c) => '\\u' + c.toString(16).padStart(4, '0'))
      .join('') +
    ']',
  'g',
);
export function parseList(text: string): Offer[] {
  return text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith('```') && !/^🛒|^#{1,6}\s|^PROMO[ÇC][ÃA]O\b/i.test(x))
    .map((original) => {
      const clean = original
        // Numeração da lista ("1.", "01 -", "2)", "3o", "#4", emoji 5), sem cortar "5 kg arroz".
        // Só no começo da linha, onde fica a numeração.
        .replace(/^.{0,8}/, (head) => head.replace(LIST_MARKS, (c) => LIST_MARK_TO[c] ?? ''))
        .replace(
          /^#?\d{1,3}\s*(?:[.):-]+\s*|\s+(?!(?:kg|g|gr|grs|l|lt|lts|ml|un|und|unid|x|pct|cx|kgs)\b))/i,
          '',
        )
        .replace(/[*`]/g, '')
        .trim();
      const m = clean.match(linePrice);
      // Decimal com uma casa ("1,5") só é preço quando vem depois de traço ou "R$".
      const explicit = Boolean(m && (m[2] || /[—–-]/.test(m[1])));
      const oneDecimal = Boolean(m && /[.,]\d$/.test(m[3]));
      const cents = m && (explicit || !oneDecimal) ? parsePrice((m[2] || '') + m[3]) : null;
      const description = (cents !== null && m ? clean.slice(0, m.index) : clean).trim();
      const suffix = cents !== null ? m?.[4]?.toLowerCase() : undefined;
      return {
        id: uid(),
        original,
        description,
        cents,
        unit: suffix ? (suffix === 'kg' ? 'KG' : 'CADA') : saleUnit(description),
        assets: [],
        confirmed: false,
      };
    });
}
// Nomes normalizados por produto: calculados uma vez por objeto, não a cada sugestão.
const productIndex = new WeakMap<Product, { canon: string[]; tokens: string[][] }>();
function indexed(p: Product) {
  let entry = productIndex.get(p);
  if (!entry) {
    const names = [p.name, ...p.aliases].map(normalize);
    entry = { canon: names.map(canonical), tokens: names.map((name) => name.split(' ')) };
    productIndex.set(p, entry);
  }
  return entry;
}
/** "Produto 1 / Produto 2" (barra com espaços) vira até 3 produtos no mesmo bloco. */
export function splitProducts(description: string) {
  return description
    .split(/\s+\/\s+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 3);
}
export function suggest(offer: Offer, products: Product[]) {
  const parts = splitProducts(offer.description);
  if (parts.length < 2) return suggestOne(offer.description, products);
  const lists = parts.map((x) => suggestOne(x, products));
  const out: ReturnType<typeof suggestOne> = [];
  for (let i = 0; out.length < 8 && i < 8; i++)
    for (const l of lists)
      if (l[i] && !out.some((x) => x.product.id === l[i].product.id)) out.push(l[i]);
  return out.slice(0, 8);
}
/** Palavras que não identificam o produto (unidade, embalagem, ligação): não contam na sugestão. */
const NOISE =
  /^(kg|kgs|g|gr|grs|l|lt|lts|ml|un|und|unid|cada|pct|cx|bdj|tp|de|da|do|das|dos|e|c|com|o|a|\d+[a-z]*)$/;
function suggestOne(description: string, products: Product[]) {
  const n = normalize(description);
  const target = canonical(n);
  const words = new Set(n.split(' ').filter((w) => w && !NOISE.test(w)));
  return products
    .filter((p) => !p.archived && !p.deletedAt)
    .map((p) => {
      const { canon, tokens } = indexed(p);
      const exact = canon.includes(target);
      const score = Math.max(
        ...tokens.map((all) => {
          const a = all.filter((x) => x && !NOISE.test(x));
          if (!a.length || !words.size) return 0;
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
    const parts = splitProducts(o.description);
    if (parts.length > 1) {
      const found = parts.map((x) => {
        const ex = suggestOne(x, products).filter((y) => y.exact);
        return ex.length === 1 && ex[0].product.assets.length ? ex[0].product : null;
      });
      if (found.every(Boolean)) {
        const assets = found
          .flatMap((p) => structuredClone(p!.assets))
          .filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i)
          .slice(0, 8);
        return { ...o, assets, unit: unitHint(o.original) ?? found[0]!.unit, confirmed: true };
      }
      return o;
    }
    const s = suggest(o, products);
    const exact = s.filter((x) => x.exact);
    if (exact.length === 1 && exact[0].product.assets.length) {
      const p = exact[0].product;
      return {
        ...o,
        assets: structuredClone(p.assets),
        productId: p.id,
        // A lista manda quando diz a unidade; senão vale o cadastro do produto.
        unit: unitHint(o.original) ?? p.unit,
        confirmed: true,
      };
    }
    return o;
  });
}
export function catalogStatus(o: Offer, products: Product[]): 'found' | 'review' | 'missing' {
  if (o.empty) return 'found';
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
          unit: unitHint(o.original) ?? p.unit,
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
  // O nome e a embalagem do cadastro costumam repetir a mesma quantidade.
  const unique = (s: string) => [...new Set(s.split(','))].join(',');
  const offerQty = quantities(o.description);
  const productQty = unique(quantities(p.name + ' ' + p.pack));
  if (p.brand && !(' ' + source + ' ').includes(' ' + normalize(p.brand) + ' '))
    notes.push('Marca do cadastro: ' + p.brand + ' — confirme com a lista.');
  if (offerQty && productQty && unique(offerQty) !== productQty)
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
/**
 * Páginas com a grade de cada uma: a página i usa `pageMolds[i]` (ou o molde do encarte)
 * e recebe tantas ofertas quantos espaços tiver. Sempre há pelo menos uma página.
 */
export function layoutPages(offers: Offer[], base: Mold, pageMolds?: (Mold | null | undefined)[]) {
  const out: { mold: Mold; offers: Offer[]; start: number }[] = [];
  let start = 0;
  do {
    const mold = pageMolds?.[out.length] || base;
    const n = mold.slots.length;
    if (n < 1) throw Error('O molde precisa de pelo menos um espaço.');
    out.push({ mold, offers: offers.slice(start, start + n), start });
    start += n;
  } while (start < offers.length);
  return out;
}
export function pending(o: Offer) {
  if (o.empty) return false;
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

/** Estilo do selo: moldes em Poppins seguem a arte compacta; os demais, o selo grande. */
export function priceStyleOf(style: Mold['style']): 'compacto' | 'grande' | 'caixa' {
  return style.priceStyle ?? (style.font === 'Poppins' ? 'compacto' : 'grande');
}

/** Texto da faixa de validade: o digitado livremente ou o padrão com a data da edição. */
/** Visual das artes da Canva: número grosso, centavos e unidade maiores, nome cresce no espaço. */
export const CANVA_PRICE_LOOK: Partial<Mold['style']> = {
  priceWeight: 'black',
  priceNumSize: 108,
  priceCentsSize: 115,
  priceCurSize: 100,
  priceUnitSize: 115,
  nameWeight: 'bold',
  nameAuto: true,
};
export function validityLine(style: Mold['style'], validity: string) {
  if (style.validityText !== undefined)
    return style.validityText.replaceAll('{data}', validity.trim().toUpperCase()).trim();
  return validity.trim() ? 'OFERTAS VÁLIDAS ' + validity.toUpperCase() : '';
}

export type Change = {
  id: string;
  kind: 'preco' | 'remover' | 'incluir' | 'igual' | 'duvida';
  line: string;
  /** Posição da oferta atual afetada (preço, remover). */
  index?: number;
  from?: number | null;
  offer?: Offer;
  note?: string;
};
const removeWords =
  /^(?:(?:favor\s+)?(?:tirar|tire|retirar|retire|remover|remova|excluir|exclua|cortar|corte|sai|saiu|saem|saia|fora)\b[:\s-]*|-\s+|[–—]\s+)/i;
const removeTail = /\s*[-–—(]?\s*\b(?:sai|saiu|fora|retirar|tirar)\b\)?\s*$/i;
const addWords =
  /^(?:(?:incluir|inclui|incluam|inclua|entra|entrou|entram|novo|nova|adicionar|adiciona|add)\b[:\s-]*|\+\s*)/i;
const noiseHeader =
  /:\s*$|^(?:altera[çc][õo]es|mudan[çc]as|segue|ol[áa]|oi|bom dia|boa tarde|boa noite|obrigad)/i;
function overlapScore(a: string, b: string) {
  const x = normalize(a).split(' ').filter(Boolean);
  const y = new Set(normalize(b).split(' ').filter(Boolean));
  if (!x.length || !y.size) return 0;
  return x.filter((w) => y.has(w)).length / Math.max(x.length, y.size);
}
/** Procura a oferta atual que mais se parece com o nome informado (só devolve se for clara). */
function findOffer(name: string, offers: Offer[]) {
  const scored = offers
    .map((o, index) => {
      const qa = quantities(name),
        qb = quantities(o.description);
      const clash = qa && qb && qa !== qb;
      const canon = canonical(name) === canonical(o.description);
      return { index, score: canon ? 2 : clash ? 0 : overlapScore(name, o.description) };
    })
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return null;
  if (scored[1] && scored[1].score >= scored[0].score - 0.1 && scored[0].score < 2) return null;
  return scored[0].index;
}
/**
 * Entende uma lista parcial do cliente sobre um encarte já montado:
 * "Coca 2L 8,99" (preço novo), "Tirar Fanta" / "Fanta sai" (retirada) e
 * "Incluir Guaraná 2L 7,49" ou qualquer produto novo com preço (inclusão).
 */
export function parseChanges(text: string, offers: Offer[], products: Product[]): Change[] {
  const out: Change[] = [];
  const removed = new Set<number>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw
      .trim()
      .replace(/^\d+[.)]\s*/, '')
      .replace(/[*`]/g, '')
      .trim();
    if (!line || line.startsWith('```') || /^🛒/.test(line)) continue;
    const id = uid();
    if (removeWords.test(line) || (removeTail.test(line) && !linePrice.test(line))) {
      const name = line.replace(removeWords, '').replace(removeTail, '').trim();
      const index = findOffer(name.replace(linePrice, '').trim() || name, offers);
      if (index === null || removed.has(index))
        out.push({
          id,
          kind: 'duvida',
          line,
          note: 'Não achei este produto no encarte para tirar.',
        });
      else {
        removed.add(index);
        out.push({ id, kind: 'remover', line, index });
      }
      continue;
    }
    const adding = addWords.test(line);
    const [parsed] = parseList(line.replace(addWords, ''));
    if (!parsed || !parsed.description) continue;
    if (parsed.cents === null) {
      if (noiseHeader.test(line)) continue;
      out.push({ id, kind: 'duvida', line, note: 'Sem preço. Confira esta linha.' });
      continue;
    }
    const index = adding ? null : findOffer(parsed.description, offers);
    if (index !== null) {
      const same = offers[index].cents === parsed.cents;
      out.push({
        id,
        kind: same ? 'igual' : 'preco',
        line,
        index,
        from: offers[index].cents,
        offer: parsed,
      });
    } else out.push({ id, kind: 'incluir', line, offer: associate([parsed], products)[0] });
  }
  return out;
}
/** Aplica as mudanças aceitas: preço novo, retiradas e inclusões no fim da lista. */
export function applyChanges(offers: Offer[], changes: Change[]): Offer[] {
  const next = offers.map((o) => structuredClone(o));
  const drop = new Set<number>();
  const add: Offer[] = [];
  for (const c of changes) {
    if (c.kind === 'preco' && c.index !== undefined && c.offer) {
      next[c.index].cents = c.offer.cents;
      next[c.index].unit = c.offer.unit;
      if (c.offer.original) next[c.index].original = c.offer.original;
    } else if (c.kind === 'remover' && c.index !== undefined) drop.add(c.index);
    else if (c.kind === 'incluir' && c.offer) add.push(c.offer);
  }
  return [...next.filter((_, i) => !drop.has(i)), ...add];
}

/** Tamanho da arte: área de trabalho do molde, independente do tamanho do fundo. */
export type ArtboardPreset = 'original' | 'story' | 'retrato' | 'quadrado' | 'a4' | 'custom';
/**
 * `ajustar`: a arte inteira cabe e sobram faixas; `preencher`: ocupa tudo e o excedente é cortado.
 * `band`: cor das faixas (sem ela, usa a cor detectada na borda do fundo).
 */
export type Artboard = {
  preset: ArtboardPreset;
  width: number;
  height: number;
  mode: 'ajustar' | 'preencher';
  band?: string;
};
export const ARTBOARD_PRESETS: Record<
  Exclude<ArtboardPreset, 'original' | 'custom'>,
  { label: string; width: number; height: number }
> = {
  story: { label: 'Story / Status', width: 1080, height: 1920 },
  retrato: { label: 'Instagram retrato', width: 1080, height: 1350 },
  quadrado: { label: 'Instagram quadrado', width: 1080, height: 1080 },
  a4: { label: 'A4 para impressão (300 DPI)', width: 2480, height: 3508 },
};
export const ARTBOARD_MAX = 12000;
/**
 * Como a arte do molde (fundo e elementos, medidos no tamanho do fundo W0×H0) entra na área de
 * trabalho W×H: escala única `s` nos dois eixos e deslocamento (ox, oy). Nada é esticado.
 * No tamanho original é a identidade (s = 1, sem deslocamento).
 */
export type Frame = {
  W: number;
  H: number;
  W0: number;
  H0: number;
  s: number;
  ox: number;
  oy: number;
};
export function frame(m: Pick<Mold, 'background' | 'artboard'>, override?: Artboard): Frame {
  const W0 = m.background.width,
    H0 = m.background.height;
  const a = override ?? m.artboard;
  if (!a || a.preset === 'original') return { W: W0, H: H0, W0, H0, s: 1, ox: 0, oy: 0 };
  const W = Math.min(ARTBOARD_MAX, Math.max(1, a.width)),
    H = Math.min(ARTBOARD_MAX, Math.max(1, a.height));
  const s = a.mode === 'preencher' ? Math.max(W / W0, H / H0) : Math.min(W / W0, H / H0);
  return { W, H, W0, H0, s, ox: (W - W0 * s) / 2, oy: (H - H0 * s) / 2 };
}
/** Caixa medida no fundo original (px) levada para a área de trabalho (px). */
export function toArtboard(f: Frame, b: Box): Box {
  return { x: f.ox + b.x * f.s, y: f.oy + b.y * f.s, w: b.w * f.s, h: b.h * f.s };
}
/** Fração da caixa que fica fora da área de trabalho (0 = inteira, 1 = toda cortada). */
export function hiddenShare(f: Frame, b: Box) {
  const a = toArtboard(f, b);
  const area = a.w * a.h;
  if (area <= 0) return 0;
  const w = Math.max(0, Math.min(a.x + a.w, f.W) - Math.max(a.x, 0)),
    h = Math.max(0, Math.min(a.y + a.h, f.H) - Math.max(a.y, 0));
  const hidden = 1 - (w * h) / area;
  // Arredonda o ruído de ponto flutuante: "quase nada" cortado conta como inteiro.
  return hidden < 1e-9 ? 0 : Math.min(1, hidden);
}

/** Escolhas do painel "Baixar". Sem elas, a exportação sai exatamente como antes. */
export type ExportOptions = {
  format: 'png' | 'jpg' | 'pdf';
  /** Tamanho da arte só para este download (não muda o molde). */
  artboard?: Artboard;
  /** Multiplicador de tamanho (PNG/JPG), de 1 a 2. */
  scale?: number;
  /** Kit de redes sociais: Feed, Story e Status do WhatsApp num ZIP. */
  kit?: boolean;
  /** JPG: nível de compressão. */
  quality?: 'compressao' | 'alta' | 'maxima';
  /** PDF: leve para enviar ou 300 DPI para imprimir. */
  pdf?: 'digital' | 'impressao';
  /** Páginas (começando em 0); sem elas, todas. */
  pages?: number[];
  /** PDF: um arquivo por página (num ZIP). */
  separate?: boolean;
  /** Posts de Feed 1080×1350 como na Canva: fundo da campanha + linhas do encarte + validade. */
  feed?: boolean;
  /** Só o primeiro post (prévia no editor). */
  previewFirst?: boolean;
};
export const JPG_QUALITY = { compressao: 0.8, alta: 0.95, maxima: 1 } as const;
/** Limite seguro de canvas nos navegadores (iPhone incluso). */
export const CANVAS_MAX_SIDE = 16384;
export const CANVAS_MAX_AREA = 60_000_000;
/** Celular: canvas acima de ~16 milhões de pixels falha (iPhone) e a memória é curta. */
const MOBILE =
  typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
const MOBILE_MAX_AREA = 16_000_000;
const MM_PER_INCH = 25.4;
/**
 * Resolução e página de cada exportação. A arte é desenhada direto nessa resolução
 * (vetores e fotos de origem), nunca ampliando uma imagem pequena.
 */
export function exportPlan(m: Pick<Mold, 'background' | 'artboard'>, opts: ExportOptions) {
  const f = frame(m, opts.artboard);
  const original = f.s === 1 && !f.ox && !f.oy && f.W === f.W0 && f.H === f.H0;
  // Tamanho de sempre no original: cerca de 3390 px de altura.
  const legacy = Math.min(4, Math.max(1, 3390 / f.H0));
  const scale = Math.min(2, Math.max(1, opts.scale ?? 1));
  let ratio: number;
  let mime: 'image/png' | 'image/jpeg' = 'image/png';
  let quality = 0.95;
  // Página do PDF em mm e posição da arte nela.
  let page: { w: number; h: number; x: number; y: number; iw: number; ih: number } | null = null;
  if (opts.format === 'pdf') {
    if (original) {
      // A4 com margem, como sempre; em Impressão a arte chega a 300 DPI na página.
      const iw = Math.min(200, (287 * f.W) / f.H),
        ih = (iw * f.H) / f.W;
      page = { w: 210, h: 297, x: (210 - iw) / 2, y: (297 - ih) / 2, iw, ih };
      ratio =
        opts.pdf === 'impressao' ? Math.max(legacy, ((iw / MM_PER_INCH) * 300) / f.W) : legacy;
    } else {
      // Página no tamanho físico da arte a 300 DPI (A4 2480×3508 = 210×297 mm), sem margem.
      // A4 é papel: página exata de 210 × 297 mm (2480 × 3508 px dá ≈ 300 DPI nela).
      const a4 = (opts.artboard ?? m.artboard)?.preset === 'a4';
      const w = a4 ? 210 : (f.W / 300) * MM_PER_INCH,
        h = a4 ? 297 : (f.H / 300) * MM_PER_INCH;
      page = { w, h, x: 0, y: 0, iw: w, ih: h };
      ratio = 1;
    }
    // No celular o PDF vai em JPG: o PNG de cada folha A4 estoura a memória do aparelho.
    if (MOBILE || (opts.pdf === 'digital' && !original)) {
      mime = 'image/jpeg';
      quality = 0.85;
    }
  } else {
    ratio = (original ? legacy : 1) * scale;
    if (opts.format === 'jpg') {
      mime = 'image/jpeg';
      quality = JPG_QUALITY[opts.quality ?? 'alta'];
    }
  }
  // Limite do navegador: reduz o mínimo necessário e avisa.
  const limit = Math.min(
    CANVAS_MAX_SIDE / f.W,
    CANVAS_MAX_SIDE / f.H,
    Math.sqrt((MOBILE ? MOBILE_MAX_AREA : CANVAS_MAX_AREA) / (f.W * f.H)),
  );
  const capped = ratio > limit;
  if (capped) ratio = limit;
  return {
    frame: f,
    original,
    ratio,
    // O canvas arredonda para baixo: o número mostrado é o tamanho real do arquivo.
    width: Math.floor(f.W * ratio + 1e-6),
    height: Math.floor(f.H * ratio + 1e-6),
    mime,
    quality,
    page,
    capped,
  };
}
/** Estimativa grosseira do peso de cada página, só para orientar a escolha. */
export function estimateBytes(plan: ReturnType<typeof exportPlan>) {
  // Médias medidas em encartes reais (bytes por pixel).
  const px = plan.width * plan.height;
  if (plan.mime === 'image/png') return px * 0.3;
  return (
    px *
    (plan.quality >= 1 ? 0.27 : plan.quality >= 0.95 ? 0.15 : plan.quality >= 0.85 ? 0.08 : 0.07)
  );
}

/** Caixa da área de trabalho (px) levada de volta para o fundo original (px). */
export function fromArtboard(f: Frame, a: Box): Box {
  return { x: (a.x - f.ox) / f.s, y: (a.y - f.oy) / f.s, w: a.w / f.s, h: a.h / f.s };
}
export type MoldPart = 'slot' | 'image' | 'description' | 'price' | 'validity';
/** Caixa do elemento do molde em px da área de trabalho (o que o painel de Posição mostra). */
export function elementPx(
  m: Pick<Mold, 'background' | 'artboard' | 'slots' | 'validity'>,
  index: number,
  part: MoldPart,
): Box | null {
  const f = frame(m);
  const W = f.W0,
    H = f.H0;
  let b: Box;
  if (part === 'validity')
    b = { x: m.validity.x * W, y: m.validity.y * H, w: m.validity.w * W, h: m.validity.h * H };
  else {
    const s = m.slots[index];
    if (!s) return null;
    b =
      part === 'slot'
        ? { x: s.x * W, y: s.y * H, w: s.w * W, h: s.h * H }
        : {
            x: (s.x + s[part].x * s.w) * W,
            y: (s.y + s[part].y * s.h) * H,
            w: s[part].w * s.w * W,
            h: s[part].h * s.h * H,
          };
  }
  return toArtboard(f, b);
}
/** Caixa em px da área de trabalho convertida para como o molde guarda aquele elemento (frações). */
export function elementFromPx(
  m: Pick<Mold, 'background' | 'artboard' | 'slots' | 'validity'>,
  index: number,
  part: MoldPart,
  px: Box,
): Box {
  const f = frame(m);
  const b = fromArtboard(f, px);
  const W = f.W0,
    H = f.H0;
  if (part === 'slot' || part === 'validity')
    return { x: b.x / W, y: b.y / H, w: b.w / W, h: b.h / H };
  const s = m.slots[index];
  return {
    x: (b.x / W - s.x) / s.w,
    y: (b.y / H - s.y) / s.h,
    w: b.w / W / s.w,
    h: b.h / H / s.h,
  };
}
export type Align = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
/** Alinha a caixa (px da área de trabalho) à página, respeitando a margem de segurança. */
export function alignToPage(f: Frame, b: Box, how: Align, margin = 0): Box {
  const L = margin,
    T = margin,
    R = f.W - margin,
    B = f.H - margin;
  switch (how) {
    case 'left':
      return { ...b, x: L };
    case 'center':
      return { ...b, x: (L + R - b.w) / 2 };
    case 'right':
      return { ...b, x: R - b.w };
    case 'top':
      return { ...b, y: T };
    case 'middle':
      return { ...b, y: (T + B - b.h) / 2 };
    case 'bottom':
      return { ...b, y: B - b.h };
  }
}
/** Distribui as caixas com o mesmo espaço entre elas (as das pontas ficam onde estão). */
export function distribute(boxes: Box[], axis: 'x' | 'y'): Box[] {
  if (boxes.length < 3) return boxes;
  const size = axis === 'x' ? 'w' : 'h';
  const order = boxes.map((b, i) => ({ b, i })).sort((p, q) => p.b[axis] - q.b[axis]);
  const first = order[0].b,
    last = order[order.length - 1].b;
  const total = last[axis] + last[size] - first[axis];
  const used = order.reduce((n, o) => n + o.b[size], 0);
  const gap = (total - used) / (order.length - 1);
  const out = [...boxes];
  let at = first[axis];
  for (const o of order) {
    out[o.i] = { ...o.b, [axis]: at };
    at += o.b[size] + gap;
  }
  return out;
}
/** Muda largura ou altura mantendo a proporção da caixa. */
export function lockRatio(b: Box, key: 'w' | 'h', value: number): Box {
  const r = b.w / b.h;
  return key === 'w' ? { ...b, w: value, h: value / r } : { ...b, h: value, w: value * r };
}

/** Fontes disponíveis no molde (arquivos em /public/fonts, licença OFL). */
export const FONTS = [
  'Poppins',
  'Montserrat',
  'Anton',
  'Bebas Neue',
  'Oswald',
  'Roboto Condensed',
  'Barlow Condensed',
  'Archivo Black',
  'League Spartan',
  'Arial',
  'Verdana',
  'Georgia',
] as const;

/** Link de aprovação enviado ao cliente: as páginas em imagem e as respostas dele. */
export type Approval = {
  id: string;
  editionId: string;
  name: string;
  validity: string;
  client?: string;
  pages: Asset[];
  offers: { n: number; description: string; price: string }[];
  status: 'pendente' | 'aprovado' | 'ajustes';
  comments: { at: string; offer?: number; text: string; by?: string }[];
  decidedAt?: string;
  version: number;
  updatedAt?: string;
};
