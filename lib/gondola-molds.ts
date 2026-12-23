// Moldes de gôndola: folha A4 com 2 cartazes iguais, um embaixo do outro. Medidas tiradas
// das artes "GÔNDULAS" da Canva (página 794×1123 px) e guardadas como fração da folha.
import type { Box, Mold } from './encarte';
import { normalize } from './text.ts';

const PW = 794,
  PH = 1123;
type Rect = [x: number, y: number, w: number, h: number];
export type Gondola = {
  name: string;
  /** Cartaz de cima, em px da página: começo e fim do espaço do produto. */
  top: number;
  bottom: number;
  /** Distância até o cartaz de baixo (e até a faixa de validade dele). */
  step: number;
  validityStep?: number;
  image: Rect;
  description: Rect;
  price: Rect;
  validity: Rect;
  priceBg: string;
};

const wood = { top: 125, bottom: 498, image: [10, 135, 425, 360] as Rect };
const wide = {
  description: [442, 200, 300, 92] as Rect,
  price: [428, 291, 353, 194] as Rect,
};
const narrow = { price: [453, 316, 323, 171] as Rect };

// Ordem da lista: dias da semana, semanal e fim de semana, depois as especiais.
export const GONDOLA_MOLDS: Record<string, Gondola> = {
  'gondola-segunda': {
    name: 'Gôndola Segunda',
    top: 130,
    bottom: 498,
    step: 550,
    image: [11, 150, 425, 340],
    description: [464, 175, 300, 100],
    price: [450, 282, 323, 171],
    validity: [189, 503, 428, 32],
    priceBg: '#C41D06',
  },
  'gondola-terca': {
    name: 'Gôndola Terça',
    top: 130,
    bottom: 498,
    step: 560,
    image: [20, 150, 415, 340],
    description: [454, 175, 320, 100],
    price: [450, 282, 323, 171],
    validity: [182, 503, 428, 32],
    priceBg: '#652D0F',
  },
  'gondola-quarta-feirinha': {
    name: 'Gôndola Quarta Feirinha',
    ...wood,
    ...wide,
    image: [10, 170, 410, 325],
    step: 556,
    validity: [183, 505, 428, 32],
    priceBg: '#033202',
  },
  'gondola-festival-de-salgados': {
    name: 'Gôndola Festival de Salgados',
    ...wood,
    ...wide,
    image: [10, 170, 410, 325],
    step: 556,
    validity: [183, 505, 428, 32],
    priceBg: '#033202',
  },
  'gondola-quinta-da-carne': {
    name: 'Gôndola Quinta da Carne',
    top: 140,
    bottom: 502,
    step: 561,
    image: [12, 150, 424, 348],
    description: [454, 215, 340, 95],
    ...narrow,
    validity: [183, 506, 428, 30],
    priceBg: '#000000',
  },
  'gondola-sexta': {
    name: 'Gôndola Sexta',
    top: 140,
    bottom: 498,
    step: 564,
    // O selo "Oferta Padrão do Dia" fica no alto, à esquerda: a foto vem abaixo dele.
    image: [20, 268, 420, 228],
    description: [460, 215, 320, 95],
    ...narrow,
    validity: [189, 504, 428, 30],
    priceBg: '#43004E',
  },
  'gondola-semanal': {
    name: 'Gôndola Semanal',
    ...wood,
    ...wide,
    image: [10, 160, 420, 335],
    step: 548,
    validityStep: 564,
    validity: [208, 504, 428, 30],
    priceBg: '#ED1516',
  },
  'gondola-fim-de-semana': {
    name: 'Gôndola Fim de Semana',
    ...wood,
    ...wide,
    image: [10, 175, 425, 320],
    step: 557,
    validity: [208, 503, 450, 32],
    priceBg: '#453117',
  },
  // Datas e campanhas especiais.
  'gondola-outubro-rosa': {
    name: 'Gôndola Outubro Rosa',
    ...wood,
    ...wide,
    top: 128,
    image: [10, 160, 420, 335],
    step: 548,
    validityStep: 556,
    validity: [208, 508, 428, 30],
    priceBg: '#E12B62',
  },
  'gondola-natal': {
    name: 'Gôndola Natal',
    top: 130,
    bottom: 498,
    step: 566,
    image: [10, 145, 425, 350],
    ...wide,
    validity: [189, 503, 428, 30],
    priceBg: '#C00B1D',
  },
  'gondola-black-friday': {
    name: 'Gôndola Black Friday',
    top: 126,
    bottom: 498,
    step: 562,
    image: [10, 140, 425, 355],
    ...wide,
    validity: [189, 502, 428, 30],
    priceBg: '#000000',
  },
  'gondola-esquenta-black': {
    name: 'Gôndola Esquenta Black',
    top: 126,
    bottom: 498,
    step: 563,
    validityStep: 564,
    image: [10, 140, 425, 355],
    ...wide,
    validity: [189, 502, 428, 30],
    priceBg: '#000000',
  },
  'gondola-novembro-azul': {
    name: 'Gôndola Novembro Azul',
    top: 129,
    bottom: 498,
    step: 561,
    image: [10, 140, 425, 355],
    ...wide,
    validity: [189, 501, 428, 32],
    priceBg: '#1A45A4',
  },
  'gondola-operacao-preco-baixo': {
    name: 'Gôndola Operação Preço Baixo',
    top: 140,
    bottom: 498,
    step: 560,
    validityStep: 568,
    image: [12, 150, 424, 345],
    description: [460, 225, 320, 85],
    ...narrow,
    validity: [189, 504, 428, 30],
    priceBg: '#000000',
  },
  'gondola-dia-p': {
    name: 'Gôndola Dia P',
    ...wood,
    ...wide,
    top: 124,
    image: [10, 135, 420, 360],
    step: 567,
    validity: [208, 505, 428, 32],
    priceBg: '#000000',
  },
  'gondola-padrao-10-10': {
    name: 'Gôndola Padrão 10.10',
    ...wood,
    ...wide,
    // O selo "Padrão 10.10" desce até o alto do nome, à direita.
    description: [442, 205, 300, 85],
    image: [10, 160, 420, 335],
    step: 548,
    validityStep: 564,
    validity: [208, 504, 428, 30],
    priceBg: '#C41D06',
  },
  // Arte "GONDOLAS 12.12" da Canva: mesmo layout do 10.10, só troca o selo.
  'gondola-padrao-12-12': {
    name: 'Gôndola Padrão 12.12',
    ...wood,
    ...wide,
    description: [442, 205, 300, 85],
    image: [10, 160, 420, 335],
    step: 548,
    validityStep: 564,
    validity: [208, 504, 428, 30],
    priceBg: '#C41D06',
  },
  // Mesmos fundos de Segunda (Super Frango) e Terça (Padaria), com outra cor de selo.
  'gondola-super-frango': {
    name: 'Gôndola Super Frango',
    top: 130,
    bottom: 498,
    step: 550,
    image: [11, 150, 425, 340],
    description: [464, 175, 300, 100],
    price: [450, 282, 323, 171],
    validity: [183, 504, 428, 30],
    priceBg: '#A10A09',
  },
  'gondola-padaria': {
    name: 'Gôndola Padaria',
    top: 130,
    bottom: 498,
    step: 560,
    image: [20, 150, 415, 340],
    description: [454, 175, 320, 100],
    price: [450, 282, 323, 171],
    validity: [182, 503, 428, 32],
    priceBg: '#652D0F',
  },
};

export function gondolaLayout(g: Gondola): Pick<Mold, 'slots' | 'validity' | 'extraValidity'> {
  const h = g.bottom - g.top;
  const part = ([x, y, w, ph]: Rect): Box => ({
    x: x / PW,
    y: (y - g.top) / h,
    w: w / PW,
    h: ph / h,
  });
  const val = (dy: number): Box => ({
    x: g.validity[0] / PW,
    y: (g.validity[1] + dy) / PH,
    w: g.validity[2] / PW,
    h: g.validity[3] / PH,
  });
  return {
    slots: [0, 1].map((n) => ({
      id: 'card-' + (n + 1),
      x: 0,
      y: (g.top + n * g.step) / PH,
      w: 1,
      h: h / PH,
      image: part(g.image),
      description: part(g.description),
      price: part(g.price),
    })),
    validity: val(0),
    extraValidity: [val(g.validityStep ?? g.step)],
  };
}

/**
 * Gôndola cadastrada pelo usuário: medidas lidas da arte em branco (lib/register.ts). Foto,
 * nome e selo seguem as proporções dos modelos da Canva (cartaz de 125 a 498 px).
 */
export function fitGondola(
  name: string,
  f: { top: number; bottom: number; step: number; band: number; priceBg: string },
): Gondola {
  const h = f.bottom - f.top,
    s = h / 373;
  const y = (v: number) => f.top + (v - 125) * s;
  return {
    name,
    top: f.top,
    bottom: f.bottom,
    step: f.step,
    image: [10, f.top + 10, 425, h - 20],
    description: [442, y(200), 300, 92 * s],
    price: [428, y(291), 353, 194 * s],
    // A faixa do 2º cartaz também precisa caber na folha.
    validity: [
      189,
      Math.min(f.bottom + Math.max(0, (f.band - 30) / 2), 1123 - f.step - 30),
      428,
      Math.min(30, f.band),
    ],
    priceBg: f.priceBg,
  };
}

/** A data aparece sozinha no texto ("12.12", "só dia 12/12/2026"), e não num período. */
function onlyDay(text: string, day: number, month: number) {
  // Sem "lookbehind" (?<!…): iPhone com iOS anterior ao 16.4 não aceita e a tela inteira caía.
  const m = text.match(
    new RegExp(`(^|[^\\d./-])0?${day}\\s?[./-]\\s?0?${month}(?:[./-]\\d{2,4})?(?![\\d])`),
  );
  if (!m) return false;
  const before = text.slice(0, m.index! + m[1].length),
    after = text.slice(m.index! + m[0].length);
  return (
    !/\d\s*(?:a|à|ao|até|ate|e|-|–)\s*(?:dia\s*)?$/i.test(before) &&
    !/^\s*(?:a|à|ao|até|ate|e|-|–)\s*(?:dia\s*)?\d/i.test(after)
  );
}
/**
 * Modelo de gôndola do encarte, quando ninguém escolheu: a campanha no nome do molde ou do
 * encarte, as datas fechadas (10.10, 12.12) e, por fim, o dia da semana do molde.
 */
export function gondolaSlug(e: { mold: string; day: string; name: string; validity: string }) {
  // "Encarte 12/12/2026" é só o nome automático com a data em que foi criado.
  const name = /^encarte \d{1,2}\/\d{1,2}\/\d{4}$/i.test(e.name.trim()) ? '' : e.name;
  const special = (d: number, m: number) =>
    onlyDay(e.mold, d, m) || onlyDay(name, d, m) || onlyDay(e.validity, d, m);
  if (special(12, 12)) return 'padrao-12-12';
  const text = ' ' + normalize(e.mold + ' ' + name) + ' ';
  const has = (k: string) => text.includes(' ' + k + ' ');
  const first = [
    ['outubro rosa', 'outubro-rosa'],
    ['novembro azul', 'novembro-azul'],
    ['natal', 'natal'],
    ['esquenta', 'esquenta-black'],
    ['black', 'black-friday'],
    ['preco baixo', 'operacao-preco-baixo'],
    ['dia p', 'dia-p'],
  ].find(([k]) => has(k));
  if (first) return first[1];
  if (special(10, 10)) return 'padrao-10-10';
  const later = [
    ['frango', 'super-frango'],
    ['padaria', 'padaria'],
    ['quarta', 'quarta-feirinha'],
    ['carne', 'quinta-da-carne'],
    ['fim de semana', 'fim-de-semana'],
  ].find(([k]) => has(k));
  const byDay: Record<string, string> = {
    'Segunda-feira': 'segunda',
    'Terça-feira': 'terca',
    'Quarta-feira': 'quarta-feirinha',
    'Quinta-feira': 'quinta-da-carne',
    'Sexta-feira': 'sexta',
    Sábado: 'fim-de-semana',
    Domingo: 'fim-de-semana',
  };
  return later?.[1] ?? byDay[e.day] ?? 'semanal';
}
