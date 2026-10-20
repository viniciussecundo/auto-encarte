import type { Asset, Edition, Offer, Product } from './encarte';
import { z } from 'zod';
import type { CanvaOperation } from './canva-usage';

export const CANVA_PRODUCT_LIMIT = 24;
export const CANVA_API_LIMITS = {
  datasetPerMinute: 100,
  createAutofillPerMinute: 60,
  getAutofillPerMinute: 120,
} as const;

export type CanvaFieldType = 'text' | 'image';
export type CanvaDataset = Record<string, { type: CanvaFieldType }>;
export type CanvaAssetLink = {
  userEmail: string;
  productId: string;
  localAssetId: string;
  canvaAssetId: string;
  approvedAt: string;
};
export type CanvaAutofillValue =
  | { type: 'text'; text: string }
  | { type: 'image'; asset_id: string };
export type CanvaCreateFromDesignPayload = {
  type: 'create_from_design';
  design_id: string;
  title: string;
  data: Record<string, CanvaAutofillValue>;
};

export class CanvaIntegrationError extends Error {
  readonly code:
    | 'disabled'
    | 'auth'
    | 'forbidden'
    | 'rate_limit'
    | 'timeout'
    | 'unavailable'
    | 'invalid_response'
    | 'invalid_data';
  readonly retryAfterSeconds?: number;
  constructor(message: string, code: CanvaIntegrationError['code'], retryAfterSeconds?: number) {
    super(message);
    this.name = 'CanvaIntegrationError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

type FieldSuffix = 'nome' | 'preco_inteiro' | 'preco_centavos' | 'unidade' | 'imagem';
const fieldKey = (position: number, suffix: FieldSuffix) =>
  `produto_${String(position).padStart(2, '0')}_${suffix}`;

export function expectedCanvaDataset(productCount: number): CanvaDataset {
  if (!Number.isInteger(productCount) || productCount < 1 || productCount > CANVA_PRODUCT_LIMIT)
    throw new CanvaIntegrationError('A página deve ter de 1 a 24 produtos.', 'invalid_data');
  const dataset: CanvaDataset = {};
  for (let position = 1; position <= productCount; position++) {
    dataset[fieldKey(position, 'nome')] = { type: 'text' };
    dataset[fieldKey(position, 'preco_inteiro')] = { type: 'text' };
    dataset[fieldKey(position, 'preco_centavos')] = { type: 'text' };
    dataset[fieldKey(position, 'unidade')] = { type: 'text' };
    dataset[fieldKey(position, 'imagem')] = { type: 'image' };
  }
  return dataset;
}

export function parseCanvaDataset(value: unknown): CanvaDataset {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new CanvaIntegrationError('A Canva retornou um dataset inválido.', 'invalid_response');
  const raw = (value as { dataset?: unknown }).dataset;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new CanvaIntegrationError('O design não retornou campos de Autofill.', 'invalid_data');
  const dataset: CanvaDataset = {};
  for (const [key, field] of Object.entries(raw)) {
    if (!field || typeof field !== 'object' || Array.isArray(field))
      throw new CanvaIntegrationError(
        'A Canva retornou um campo de Autofill inválido.',
        'invalid_response',
      );
    const type = (field as { type?: unknown }).type;
    if (type === 'text' || type === 'image') dataset[key] = { type };
    else throw new CanvaIntegrationError(`Tipo não suportado no campo ${key}.`, 'invalid_data');
  }
  return dataset;
}

/** Valida o modelo e devolve quantos produtos ele comporta (pode ser mais que a página). */
export function validateCanvaDataset(dataset: CanvaDataset, productCount: number) {
  const capacity = Math.max(
    0,
    ...Object.keys(dataset).map((key) => Number(/^produto_(\d{2})_/.exec(key)?.[1] || 0)),
  );
  if (capacity < productCount)
    throw new CanvaIntegrationError(
      `O modelo Canva comporta ${capacity} produtos, mas a página tem ${productCount}.`,
      'invalid_data',
    );
  const expected = expectedCanvaDataset(capacity);
  const keys = Object.keys(dataset).sort();
  const expectedKeys = Object.keys(expected).sort();
  const missing = expectedKeys.filter((key) => !dataset[key]);
  const unexpected = keys.filter((key) => !expected[key]);
  const wrongType = expectedKeys.filter(
    (key) => dataset[key] && dataset[key].type !== expected[key].type,
  );
  if (missing.length || unexpected.length || wrongType.length) {
    const detail = [
      missing.length ? `campos ausentes: ${missing.join(', ')}` : '',
      unexpected.length ? `campos inesperados ou renomeados: ${unexpected.join(', ')}` : '',
      wrongType.length ? `tipos incompatíveis: ${wrongType.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('; ');
    throw new CanvaIntegrationError(
      `Os campos do design não correspondem ao mapeamento esperado (${detail}).`,
      'invalid_data',
    );
  }
  return capacity;
}

/** Preço no formato do selo: "16" grande e ",95" pequeno. */
function priceParts(cents: number) {
  return {
    whole: new Intl.NumberFormat('pt-BR').format(Math.floor(cents / 100)),
    decimal: ',' + String(cents % 100).padStart(2, '0'),
  };
}

function selectedCatalogAsset(offer: Offer, product: Product): Asset {
  if (!offer.assets.length)
    throw new CanvaIntegrationError(
      `A oferta “${offer.description}” não tem imagem selecionada.`,
      'invalid_data',
    );
  const ids = new Set(product.assets.map((asset) => asset.id));
  const selected = offer.assets.find((asset) => ids.has(asset.id));
  if (!selected)
    throw new CanvaIntegrationError(
      `A imagem da oferta “${offer.description}” não pertence ao produto cadastrado.`,
      'invalid_data',
    );
  return selected;
}

export function buildCanvaAutofillPayload(input: {
  designId: string;
  title: string;
  offers: Offer[];
  products: Product[];
  dataset: CanvaDataset;
  approvedAssets: CanvaAssetLink[];
  userEmail: string;
}): CanvaCreateFromDesignPayload {
  const { designId, title, offers, products, dataset, approvedAssets, userEmail } = input;
  if (!designId.trim() || designId.length > 200)
    throw new CanvaIntegrationError('Informe um ID de design Canva válido.', 'invalid_data');
  if (!title.trim() || title.length > 255)
    throw new CanvaIntegrationError(
      'O título do novo design deve ter de 1 a 255 caracteres.',
      'invalid_data',
    );
  if (!offers.length || offers.length > CANVA_PRODUCT_LIMIT)
    throw new CanvaIntegrationError('A página deve conter de 1 a 24 ofertas.', 'invalid_data');
  const capacity = validateCanvaDataset(dataset, offers.length);
  const productMap = new Map(products.map((product) => [product.id, product]));
  const approved = new Map(
    approvedAssets
      .filter(
        (link) =>
          link.userEmail.toLowerCase() === userEmail.toLowerCase() &&
          link.approvedAt &&
          link.canvaAssetId,
      )
      .map((link) => [`${link.productId}\u0000${link.localAssetId}`, link.canvaAssetId]),
  );
  const data: Record<string, CanvaAutofillValue> = {};
  const offerIds = new Set<string>();
  for (const [index, offer] of offers.entries()) {
    const position = index + 1;
    if (offerIds.has(offer.id))
      throw new CanvaIntegrationError('A página contém uma oferta repetida.', 'invalid_data');
    offerIds.add(offer.id);
    if (!offer.confirmed || !offer.productId)
      throw new CanvaIntegrationError(
        `A oferta “${offer.description}” ainda não foi confirmada no catálogo.`,
        'invalid_data',
      );
    if (!offer.description.trim() || offer.description.length > 500)
      throw new CanvaIntegrationError(
        'O nome do produto precisa ter de 1 a 500 caracteres.',
        'invalid_data',
      );
    if (!Number.isInteger(offer.cents) || (offer.cents ?? 0) < 1)
      throw new CanvaIntegrationError(
        `A oferta “${offer.description}” não tem preço válido.`,
        'invalid_data',
      );
    if (offer.unit !== 'KG' && offer.unit !== 'CADA')
      throw new CanvaIntegrationError(
        `A oferta “${offer.description}” precisa ter unidade KG ou CADA.`,
        'invalid_data',
      );
    const product = productMap.get(offer.productId);
    if (!product || product.archived || product.deletedAt)
      throw new CanvaIntegrationError(
        `O produto confirmado da oferta “${offer.description}” não está ativo no catálogo.`,
        'invalid_data',
      );
    const localAsset = selectedCatalogAsset(offer, product);
    const canvaAssetId = approved.get(`${product.id}\u0000${localAsset.id}`);
    if (!canvaAssetId)
      throw new CanvaIntegrationError(
        `A imagem “${localAsset.name}” ainda não foi vinculada a um asset Canva aprovado para ${product.name}.`,
        'invalid_data',
      );
    data[fieldKey(position, 'nome')] = { type: 'text', text: offer.description };
    const { whole, decimal } = priceParts(offer.cents!);
    data[fieldKey(position, 'preco_inteiro')] = { type: 'text', text: whole };
    data[fieldKey(position, 'preco_centavos')] = { type: 'text', text: decimal };
    data[fieldKey(position, 'unidade')] = { type: 'text', text: offer.unit };
    data[fieldKey(position, 'imagem')] = { type: 'image', asset_id: canvaAssetId };
  }
  // Espaços que sobram numa página incompleta: textos em branco; a imagem fica a padrão do modelo
  // (use uma imagem transparente no modelo para o espaço sair vazio).
  for (let position = offers.length + 1; position <= capacity; position++)
    for (const suffix of ['nome', 'preco_inteiro', 'preco_centavos', 'unidade'] as const)
      data[fieldKey(position, suffix)] = { type: 'text', text: ' ' };
  return { type: 'create_from_design', design_id: designId, title, data };
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const API_BASE = 'https://api.canva.com/rest/v1';
const datasetResponseSchema = z
  .object({
    dataset: z.record(z.string(), z.object({ type: z.enum(['text', 'image']) }).passthrough()),
  })
  .passthrough();
const jobResponseSchema = z
  .object({
    job: z
      .object({
        id: z.string().min(1).max(200),
        status: z.enum(['in_progress', 'success', 'failed']),
        result: z.unknown().optional(),
      })
      .passthrough(),
  })
  .passthrough();
const assetResponseSchema = z
  .object({
    asset: z
      .object({
        id: z.string().min(1).max(200),
        type: z.string().min(1).max(50),
        name: z.string().optional(),
      })
      .passthrough(),
  })
  .passthrough();

async function requestCanva<T>(
  fetchImpl: FetchLike,
  accessToken: string,
  path: string,
  init: RequestInit,
  timeoutMs: number,
  operation: CanvaOperation,
  validate: (value: unknown) => T,
  beforeRequest?: (operation: CanvaOperation) => Promise<void>,
  onUnauthorized?: () => Promise<void>,
): Promise<T> {
  if (!accessToken) throw new CanvaIntegrationError('A conta Canva não está conectada.', 'auth');
  await beforeRequest?.(operation);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { Authorization: `Bearer ${accessToken}`, ...(init.headers || {}) },
    });
    if (!response.ok) {
      const retry = Number(response.headers.get('retry-after'));
      if (response.status === 401) {
        try {
          await onUnauthorized?.();
        } catch {
          // Never expose credential cleanup errors or retain an invalid auth response.
        }
        throw new CanvaIntegrationError('A autorização Canva expirou ou foi revogada.', 'auth');
      }
      if (response.status === 403)
        throw new CanvaIntegrationError(
          'A conta Canva não autorizou os escopos necessários ou não tem acesso ao Autofill.',
          'forbidden',
        );
      if (response.status === 429)
        throw new CanvaIntegrationError(
          'Limite de uso da Canva atingido; tente novamente mais tarde.',
          'rate_limit',
          Number.isFinite(retry) ? retry : undefined,
        );
      throw new CanvaIntegrationError(
        `A Canva recusou a solicitação (HTTP ${response.status}).`,
        'unavailable',
      );
    }
    try {
      return validate(await response.json());
    } catch {
      throw new CanvaIntegrationError(
        'A Canva retornou uma resposta inválida.',
        'invalid_response',
      );
    }
  } catch (error) {
    if (error instanceof CanvaIntegrationError) throw error;
    if (controller.signal.aborted)
      throw new CanvaIntegrationError('A solicitação à Canva excedeu o tempo limite.', 'timeout');
    throw new CanvaIntegrationError('A Canva está indisponível no momento.', 'unavailable');
  } finally {
    clearTimeout(timeout);
  }
}

export function createCanvaProvider(
  options: {
    fetchImpl?: FetchLike;
    timeoutMs?: number;
    beforeRequest?: (operation: CanvaOperation) => Promise<void>;
    onUnauthorized?: () => Promise<void>;
  } = {},
) {
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs || 8_000;
  return {
    async getDesignDataset(accessToken: string, designId: string) {
      if (!designId || designId.length > 200)
        throw new CanvaIntegrationError('ID de design inválido.', 'invalid_data');
      const result = await requestCanva<CanvaDataset>(
        fetchImpl,
        accessToken,
        `/designs/${encodeURIComponent(designId)}/dataset`,
        { method: 'GET' },
        timeoutMs,
        'dataset',
        (value) => {
          const parsed = datasetResponseSchema.safeParse(value);
          if (!parsed.success)
            throw new CanvaIntegrationError(
              'A Canva retornou um dataset malformado.',
              'invalid_response',
            );
          return parseCanvaDataset(parsed.data);
        },
        options.beforeRequest,
        options.onUnauthorized,
      );
      return result;
    },
    async createFromDesign(accessToken: string, payload: CanvaCreateFromDesignPayload) {
      if (payload.type !== 'create_from_design')
        throw new CanvaIntegrationError(
          'Somente create_from_design é permitido; o design original não será atualizado.',
          'invalid_data',
        );
      return requestCanva<{
        job: { id: string; status: 'in_progress' | 'success' | 'failed'; result?: unknown };
      }>(
        fetchImpl,
        accessToken,
        '/autofills',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        timeoutMs,
        'create',
        (value) => {
          const parsed = jobResponseSchema.safeParse(value);
          if (!parsed.success)
            throw new CanvaIntegrationError(
              'A Canva retornou um job Autofill malformado.',
              'invalid_response',
            );
          return parsed.data;
        },
        options.beforeRequest,
        options.onUnauthorized,
      );
    },
    async getAutofillJob(accessToken: string, jobId: string) {
      if (!jobId || jobId.length > 200)
        throw new CanvaIntegrationError('ID do trabalho inválido.', 'invalid_data');
      return requestCanva<{
        job: { id: string; status: 'in_progress' | 'success' | 'failed'; result?: unknown };
      }>(
        fetchImpl,
        accessToken,
        `/autofills/${encodeURIComponent(jobId)}`,
        { method: 'GET' },
        timeoutMs,
        'job_poll',
        (value) => {
          const parsed = jobResponseSchema.safeParse(value);
          if (!parsed.success || parsed.data.job.id !== jobId)
            throw new CanvaIntegrationError(
              'A Canva retornou um status de job inválido.',
              'invalid_response',
            );
          return parsed.data;
        },
        options.beforeRequest,
        options.onUnauthorized,
      );
    },
    async getImageAsset(accessToken: string, assetId: string) {
      if (!assetId || assetId.length > 200)
        throw new CanvaIntegrationError('ID de asset inválido.', 'invalid_data');
      const result = await requestCanva<{ asset: { id: string; type: string; name?: string } }>(
        fetchImpl,
        accessToken,
        `/assets/${encodeURIComponent(assetId)}`,
        { method: 'GET' },
        timeoutMs,
        'asset',
        (value) => {
          const parsed = assetResponseSchema.safeParse(value);
          if (!parsed.success)
            throw new CanvaIntegrationError(
              'A Canva retornou um asset malformado.',
              'invalid_response',
            );
          return parsed.data;
        },
        options.beforeRequest,
        options.onUnauthorized,
      );
      if (!result.asset || result.asset.id !== assetId || result.asset.type !== 'image')
        throw new CanvaIntegrationError(
          'O asset não existe na conta conectada ou não é uma imagem.',
          'invalid_data',
        );
      return result.asset;
    },
  };
}

export function canvaIsConfigured(env: {
  CANVA_ENABLED?: string;
  CANVA_CLIENT_ID?: string;
  CANVA_CLIENT_SECRET?: string;
  CANVA_REDIRECT_URI?: string;
  CANVA_TOKEN_ENCRYPTION_KEY?: string;
}) {
  return (
    env.CANVA_ENABLED === 'true' &&
    Boolean(
      env.CANVA_CLIENT_ID &&
        env.CANVA_CLIENT_SECRET &&
        env.CANVA_REDIRECT_URI &&
        env.CANVA_TOKEN_ENCRYPTION_KEY,
    )
  );
}

export type CanvaStoredEdition = Pick<Edition, 'id' | 'name' | 'stage' | 'offers'>;
