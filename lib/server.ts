import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { z } from 'zod';
import { isSameOriginRequest, RequestBodyError } from './request-security';
import { FONTS } from './encarte';
const DEFAULT_AUTHORIZED = 'agencia.turbinetech@gmail.com';
export function authorizedEmails(raw = env.AUTHORIZED_EMAILS || process.env.AUTHORIZED_EMAILS) {
  return new Set(
    (raw || DEFAULT_AUTHORIZED)
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}
export async function authorize() {
  const user = await getChatGPTUser();
  if (!user) throw new ApiError(401, 'Entre com sua conta do ChatGPT.');
  const local = process.env.NODE_ENV === 'development' && user.email === 'seedy@sites.test';
  if (!local && !authorizedEmails().has(user.email.toLowerCase()))
    throw new ApiError(403, 'Sua conta não está autorizada neste Auto Encarte.');
  return user;
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function db() {
  if (!env.DB) throw new ApiError(503, 'Armazenamento indisponível. Tente novamente.');
  return env.DB;
}
export function bucket() {
  if (!env.BUCKET) throw new ApiError(503, 'Biblioteca indisponível. Tente novamente.');
  return env.BUCKET;
}
export function sameOrigin(request: Request) {
  if (!isSameOriginRequest(request))
    throw new ApiError(403, 'Origem ausente ou não autorizada para esta solicitação.');
}
export function fail(error: unknown) {
  if (error instanceof ApiError || error instanceof RequestBodyError)
    return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof z.ZodError)
    return Response.json(
      {
        error: 'Confira os dados informados.',
        details: error.issues.map((i) => i.path.join('.') + ': ' + i.message),
      },
      { status: 400 },
    );
  console.error('Auto Encarte:', error);
  return Response.json(
    { error: 'Não foi possível concluir. Seu conteúdo continua na tela; tente novamente.' },
    { status: 500 },
  );
}
const box = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().positive().max(1),
  h: z.number().positive().max(1),
});
const asset = z.object({
  id: z.string().min(1).max(150),
  name: z.string().max(250),
  width: z.number().int().positive().max(12000),
  height: z.number().int().positive().max(12000),
});
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const slot = box.extend({
  id: z.string(),
  image: box,
  description: box,
  price: box,
  colors: z
    .object({ text: color.optional(), priceBg: color.optional(), priceText: color.optional() })
    .optional(),
});
const offerBadge = z.object({
  name: z.string().max(80),
  text: z.string().max(60).optional(),
  shape: z.enum(['estrela', 'circulo', 'faixa']).optional(),
  color: color.optional(),
  textColor: color.optional(),
  asset: asset.optional(),
  corner: z.enum(['tl', 'tr']).optional(),
  s: z.number().min(0.3).max(3).optional(),
});
const moldStyle = z.object({
  font: z.enum(FONTS),
  size: z.number().min(8).max(80),
  text: color,
  priceBg: color,
  priceText: color,
  validityColor: color,
  priceSize: z.number().min(40).max(200).optional(),
  priceStyle: z.enum(['compacto', 'grande', 'caixa']).optional(),
  nameBg: color.optional(),
  validitySize: z.number().min(50).max(400).optional(),
  validityText: z.string().max(200).optional(),
  priceFont: z.enum(FONTS).optional(),
  nameWeight: z.enum(['bold', 'normal']).optional(),
  nameCase: z.enum(['upper', 'original']).optional(),
  nameAlign: z.enum(['left', 'center', 'right']).optional(),
  priceRadius: z.number().min(0).max(50).optional(),
  validityFont: z.enum(FONTS).optional(),
  priceWeight: z.enum(['normal', 'bold', 'black']).optional(),
  priceNumSize: z.number().min(50).max(200).optional(),
  priceCentsSize: z.number().min(50).max(200).optional(),
  priceCurSize: z.number().min(50).max(200).optional(),
  priceUnitSize: z.number().min(50).max(200).optional(),
  priceStroke: color.optional(),
  nameStroke: color.optional(),
  textShadow: z.boolean().optional(),
  nameAuto: z.boolean().optional(),
  bandColor: color.optional(),
  feedTheme: z.string().max(40).optional(),
  feedImage: asset.optional(),
  feedTop: z.number().min(0).max(1200).optional(),
  feedValiditySize: z.number().min(50).max(300).optional(),
  feedValidityColor: color.optional(),
});
const moldElements = z
  .array(
    z.object({
      id: z.string().max(40),
      kind: z.enum(['text', 'image', 'rect', 'ellipse']),
      x: z.number().min(-1).max(2),
      y: z.number().min(-1).max(2),
      w: z.number().min(0.001).max(3),
      h: z.number().min(0.001).max(3),
      rotation: z.number().min(-360).max(360).optional(),
      text: z.string().max(300).optional(),
      font: z.enum(FONTS).optional(),
      color: color.optional(),
      weight: z.enum(['bold', 'normal', 'black']).optional(),
      align: z.enum(['left', 'center', 'right']).optional(),
      stroke: color.optional(),
      asset: asset.optional(),
      fill: color.optional(),
      radius: z.number().min(0).max(50).optional(),
      opacity: z.number().min(0.05).max(1).optional(),
      locked: z.boolean().optional(),
      behind: z.boolean().optional(),
    }),
  )
  .max(60);
const mold = z.object({
  id: z.string().min(1).max(150),
  name: z.string().min(1).max(150),
  day: z.string().max(40),
  client: z.string().max(80).optional(),
  gondolaId: z.string().max(150).optional(),
  background: asset,
  slots: z.array(slot).min(1).max(100),
  validity: box,
  extraValidity: z.array(box).max(20).optional(),
  elements: moldElements.optional(),
  style: moldStyle,
  safeMargin: z.number().min(0).max(2000).optional(),
  artboard: z
    .object({
      preset: z.enum(['original', 'story', 'retrato', 'quadrado', 'a4', 'custom']),
      width: z.number().min(1).max(12000),
      height: z.number().min(1).max(12000),
      mode: z.enum(['ajustar', 'preencher']),
      band: color.optional(),
    })
    .optional(),
  archived: z.boolean().optional(),
  version: z.number().int().min(0),
});
const part = z
  .object({
    x: z.number().min(-3).max(3).optional(),
    y: z.number().min(-3).max(3).optional(),
    s: z.number().min(0.4).max(2.5).optional(),
  })
  .optional();
const offerAdjust = z
  .object({
    image: z.number().min(0.5).max(1.8).optional(),
    name: z.number().min(0.5).max(1.8).optional(),
    price: z.number().min(0.5).max(1.8).optional(),
    imageX: z.number().min(-0.5).max(0.5).optional(),
    imageY: z.number().min(-0.5).max(0.5).optional(),
    copies: z.number().int().min(1).max(3).optional(),
    priceX: z.number().min(-0.5).max(0.5).optional(),
    priceY: z.number().min(-0.5).max(0.5).optional(),
    nameX: z.number().min(-0.5).max(0.5).optional(),
    nameY: z.number().min(-0.5).max(0.5).optional(),
    parts: z
      .object({
        cur: part,
        num: part,
        dec: part,
        unit: part,
      })
      .partial()
      .optional(),
  })
  .optional();
const offer = z.object({
  id: z.string(),
  original: z.string().max(2000),
  description: z.string().max(500),
  cents: z.number().int().min(1).max(99999999).nullable(),
  unit: z.string().max(25),
  currency: z.string().max(6).optional(),
  assets: z.array(asset).max(8),
  productId: z.string().optional(),
  confirmed: z.boolean(),
  note: z.string().max(500).optional(),
  empty: z.boolean().optional(),
  adjust: offerAdjust,
  gondolaPrice: offerAdjust,
  gondolaMoldId: z.string().max(150).optional(),
  colors: z
    .object({ text: color.optional(), priceBg: color.optional(), priceText: color.optional() })
    .optional(),
  highlight: z.object({ label: z.string().max(30), color: color.optional() }).optional(),
  covered: z.boolean().optional(),
  badge: offerBadge.optional(),
});
export const schemas = {
  products: z.object({
    id: z.string().min(1).max(150),
    name: z.string().min(1).max(250),
    brand: z.string().max(100),
    pack: z.string().max(100),
    unit: z.string().max(25),
    aliases: z.array(z.string().max(500)).max(100),
    assets: z.array(asset).max(8),
    notes: z.string().max(2000).optional(),
    archived: z.boolean().optional(),
    deletedAt: z.string().datetime().optional(),
    version: z.number().int().min(0),
  }),
  molds: mold,
  badges: offerBadge.extend({
    id: z.string().min(1).max(150),
    client: z.string().max(80).optional(),
    version: z.number().int().min(0),
    updatedAt: z.string().optional(),
  }),
  themes: z.object({
    id: z.string().min(1).max(150),
    name: z.string().min(1).max(100),
    client: z.string().max(80).optional(),
    style: moldStyle.partial(),
    elements: moldElements.optional(),
    version: z.number().int().min(0),
    updatedAt: z.string().optional(),
  }),
  approvals: z.object({
    // O id é o próprio código secreto do link.
    id: z.string().regex(/^[a-f0-9]{32}$/),
    editionId: z.string().max(150),
    name: z.string().max(150),
    validity: z.string().max(200),
    client: z.string().max(80).optional(),
    pages: z.array(asset).min(1).max(30),
    offers: z
      .array(
        z.object({
          n: z.number().int().min(1),
          description: z.string().max(500),
          price: z.string().max(40),
        }),
      )
      .max(500),
    status: z.enum(['pendente', 'aprovado', 'ajustes']),
    comments: z
      .array(
        z.object({
          at: z.string().max(40),
          offer: z.number().int().min(1).max(500).optional(),
          text: z.string().max(1000),
          by: z.string().max(80).optional(),
        }),
      )
      .max(300),
    decidedAt: z.string().optional(),
    version: z.number().int().min(0),
    updatedAt: z.string().optional(),
  }),
  clients: z.object({
    id: z.string().min(1).max(80),
    name: z.string().trim().min(1).max(80),
    version: z.number().int().min(0),
    updatedAt: z.string().optional(),
  }),
  editions: z.object({
    id: z.string().min(1).max(150),
    name: z.string().min(1).max(150),
    validity: z.string().max(200),
    original: z.string().max(100000),
    stage: z.enum(['catalog', 'layout']).optional(),
    gondola: z
      .object({
        on: z.boolean(),
        moldId: z.string().max(150).optional(),
        mold: mold.optional(),
        molds: z.record(z.string().max(150), mold).optional(),
      })
      .optional(),
    mold,
    pageMolds: z.array(mold.nullable()).max(50).optional(),
    client: z.string().max(80).optional(),
    offers: z.array(offer).max(500),
    deletedAt: z.string().datetime().optional(),
    version: z.number().int().min(0),
    updatedAt: z.string().optional(),
  }),
};
