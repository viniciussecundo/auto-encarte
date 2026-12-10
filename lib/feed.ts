import type { Mold } from './encarte';

/**
 * Posts de Feed como na Canva (ENCARTES FEED, 1080×1350): fundo da campanha com logo e selo,
 * um recorte de linhas do encarte e a validade. Medidas em px do post.
 */
export type FeedCampaign = {
  image: string;
  /** Faixa vertical onde entram as linhas do encarte. */
  grid: [number, number];
  validity: { x: number; y: number; w: number; h: number };
  /** Palavras (sem acento, minúsculas) no nome ou dia do molde. */
  match: string[];
};
export const FEED_W = 1080,
  FEED_H = 1350;

export const FEED_CAMPAIGNS: Record<string, FeedCampaign> = {
  'outubro-rosa': c('outubro-rosa', [330, 1200], [245, 1208, 590, 69], ['outubro rosa']),
  'super-frango': c('super-frango', [271, 1350], [50, 194, 490, 62], ['frango']),
  'fecha-mes': c('fecha-mes', [300, 1150], [193, 1157, 665, 91], ['fecha mes']),
  'quarta-feirinha': c('quarta-feirinha', [330, 1075], [144, 1081, 791, 111], ['quarta']),
  padaria: c('padaria', [360, 1210], [148, 1216, 793, 78], ['padaria']),
  'fim-de-semana': c(
    'fim-de-semana',
    [360, 1195],
    [220, 1204, 641, 76],
    ['fim de semana', 'sabado', 'domingo'],
  ),
  'quinta-da-carne': c('quinta-da-carne', [310, 1165], [184, 1169, 713, 91], ['quinta', 'carne']),
  'sextou-suino': c('sextou-suino', [340, 1135], [221, 1141, 637, 101], ['sext', 'suino']),
  'dia-p': c('dia-p', [430, 1075], [207, 1201, 677, 82], ['dia p']),
  'operacao-preco-baixo': c(
    'operacao-preco-baixo',
    [276, 1340],
    [43, 198, 538, 65],
    ['preco baixo'],
  ),
  'super-ofertas': c(
    'super-ofertas',
    [380, 1185],
    [238, 1193, 605, 70],
    ['super ofertas', 'semanal', 'cliente'],
  ),
};
function c(
  slug: string,
  grid: [number, number],
  [x, y, w, h]: number[],
  match: string[],
): FeedCampaign {
  return { image: `/promo/feed-${slug}.jpg`, grid, validity: { x, y, w, h }, match };
}

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Fundo do Feed escolhido no molde (Personalizar arte) ou, no automático, pelo nome/dia. */
export function feedCampaign(
  m: Pick<Mold, 'name' | 'day'> & { style?: Partial<Mold['style']> },
): FeedCampaign | undefined {
  const theme = m.style?.feedTheme ?? 'auto';
  if (theme === 'none') return;
  if (theme === 'custom') {
    const img = m.style?.feedImage;
    // "Minha arte" sem imagem enviada: usa o automático (o editor avisa).
    if (!img) return feedCampaign({ ...m, style: { ...m.style, feedTheme: 'auto' } });
    const top = m.style?.feedTop ?? 300;
    return {
      image: '/api/assets/' + encodeURIComponent(img.id),
      grid: [top, FEED_H - 150],
      validity: { x: 90, y: FEED_H - 140, w: 900, h: 110 },
      match: [],
    };
  }
  if (theme !== 'auto') return FEED_CAMPAIGNS[theme];
  for (const text of [m.name, m.day ?? '']) {
    const t = plain(text);
    for (const k of Object.values(FEED_CAMPAIGNS))
      if (k.match.some((w) => new RegExp(`\\b${w}`).test(t))) return k;
  }
}

/** Linhas da grade (frações da altura), juntando espaços com o mesmo topo. */
export function feedRows(m: Pick<Mold, 'slots'>) {
  const rows: { y: number; b: number }[] = [];
  for (const s of [...m.slots].sort((a, b) => a.y - b.y)) {
    const r = rows.find((r) => Math.abs(r.y - s.y) < 0.02);
    if (r) r.b = Math.max(r.b, s.y + s.h);
    else rows.push({ y: s.y, b: s.y + s.h });
  }
  return rows;
}

/**
 * Divide as linhas em posts: em cada um entram quantas linhas couberem na faixa da
 * campanha com a arte a 1080 px de largura (como a Canva, normalmente 3).
 */
export function feedChunks(
  rows: { y: number; b: number }[],
  pageW: number,
  pageH: number,
  area: number,
) {
  const k = FEED_W / pageW;
  const out: { y: number; b: number }[][] = [];
  let cur: { y: number; b: number }[] = [];
  for (const r of rows) {
    if (cur.length && (r.b - cur[0].y) * pageH * k > area * 1.04) {
      out.push(cur);
      cur = [];
    }
    cur.push(r);
  }
  if (cur.length) out.push(cur);
  return out;
}
