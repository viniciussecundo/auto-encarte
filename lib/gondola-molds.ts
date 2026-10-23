// Moldes de gôndola: folha A4 com 2 cartazes iguais, um embaixo do outro. Medidas tiradas
// das artes "GÔNDULAS" da Canva (página 794×1123 px) e guardadas como fração da folha.
import type { Box, Mold } from './encarte';

const PW = 794,
  PH = 1123;
type Rect = [x: number, y: number, w: number, h: number];
type Gondola = {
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

// Ordem da lista: dias da semana, depois semanal e fim de semana.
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
