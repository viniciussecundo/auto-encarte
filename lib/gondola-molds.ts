// Moldes de gôndola: folha A4 com 2 cartazes iguais, um embaixo do outro. Medidas tiradas
// das artes "GÔNDULAS" da Canva (página 794×1123) e guardadas como fração da folha.
import type { Box, Mold } from './encarte';

type Gondola = {
  name: string;
  style: Partial<Mold['style']>;
};
/** Cartaz de cima; o de baixo é o mesmo deslocado `CARD_STEP`. */
const CARD = { x: 0, y: 125 / 1123, w: 1, h: 370 / 1123 };
const CARD_STEP = 557 / 1123;
const PARTS = {
  image: { x: 0.0126, y: 0.06, w: 0.535, h: 0.925 },
  description: { x: 0.5567, y: 0.2027, w: 0.378, h: 0.2486 },
  price: { x: 0.539, y: 0.4486, w: 0.4446, h: 0.5243 },
};
const VALIDITY: Box = { x: 208 / 794, y: 503 / 1123, w: 450 / 794, h: 32 / 1123 };

export const GONDOLA_MOLDS: Record<string, Gondola> = {
  'gondola-fim-de-semana': {
    name: 'Gôndola Fim de Semana',
    style: { priceBg: '#453117', priceText: '#FFDE59', validityColor: '#F6F6F6' },
  },
};

export function gondolaLayout(): Pick<Mold, 'slots' | 'validity' | 'extraValidity'> {
  return {
    slots: [0, 1].map((n) => ({
      id: 'card-' + (n + 1),
      ...CARD,
      y: CARD.y + n * CARD_STEP,
      ...structuredClone(PARTS),
    })),
    validity: VALIDITY,
    extraValidity: [{ ...VALIDITY, y: VALIDITY.y + CARD_STEP }],
  };
}
