import { z } from 'zod';
import { env } from 'cloudflare:workers';
import { authorize, db, sameOrigin, ApiError } from '@/lib/server';
import { parseStored, type StoredRow, readKind } from '@/lib/records';
import {
  buildCanvaAutofillPayload,
  parseCanvaDataset,
  type CanvaAssetLink,
  type CanvaDataset,
} from '@/lib/canva';
import {
  canvaAccessToken,
  canvaErrorResponse,
  canvaRuntimeEnabled,
  authorizedCanvaProvider,
} from '@/lib/canva-runtime';
import { readJsonWithLimit } from '@/lib/request-security';

const requestSchema = z
  .object({
    editionId: z.string().min(1).max(150),
    designId: z.string().min(1).max(200),
    offerIds: z.array(z.string().min(1).max(150)).min(1).max(24),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const user = await authorize();
    sameOrigin(request);
    if (!canvaRuntimeEnabled()) throw new ApiError(503, 'Integração Canva desativada.');
    const input = requestSchema.parse(await readJsonWithLimit(request, 20_000));
    if (!env.CANVA_DESIGN_ID || input.designId !== env.CANVA_DESIGN_ID)
      throw new ApiError(403, 'Este design não é o modelo Canva configurado para o Auto Encarte.');
    if (new Set(input.offerIds).size !== input.offerIds.length)
      throw new ApiError(400, 'A lista contém ofertas repetidas.');
    const row = await db()
      .prepare('SELECT id,kind,data,version,updated FROM records WHERE id=? AND kind=?')
      .bind(input.editionId, 'editions')
      .first<StoredRow>();
    if (!row) throw new ApiError(404, 'Edição não encontrada.');
    const parsed = parseStored('editions', row);
    if (!parsed.value) throw new ApiError(422, 'A edição possui dados inválidos.');
    const edition = parsed.value as import('@/lib/encarte').Edition;
    if (edition.deletedAt) throw new ApiError(410, 'Restaure a edição antes de gerar no Canva.');
    if (edition.stage !== 'layout')
      throw new ApiError(
        409,
        'Conclua a conferência do catálogo antes de enviar ofertas ao Canva.',
      );
    const byId = new Map(edition.offers.map((offer) => [offer.id, offer]));
    const offers = input.offerIds.map((id) => {
      const offer = byId.get(id);
      if (!offer) throw new ApiError(400, 'Uma oferta não pertence a esta edição.');
      if (!offer.confirmed || !offer.productId)
        throw new ApiError(409, `Confirme “${offer.description}” no catálogo antes de gerar.`);
      return offer;
    });
    const { items: productItems } = await readKind('products');
    const products = productItems as import('@/lib/encarte').Product[];
    const productIds = [...new Set(offers.map((offer) => offer.productId!))];
    const placeholders = productIds.map(() => '?').join(',');
    const linksResult = await db()
      .prepare(
        `SELECT user_email,product_id,local_asset_id,canva_asset_id,approved_at
      FROM canva_asset_links WHERE user_email=? AND product_id IN (${placeholders})`,
      )
      .bind(user.email.trim().toLowerCase(), ...productIds)
      .all<{
        user_email: string;
        product_id: string;
        local_asset_id: string;
        canva_asset_id: string;
        approved_at: string;
      }>();
    const approvedAssets: CanvaAssetLink[] = linksResult.results.map((link) => ({
      userEmail: link.user_email,
      productId: link.product_id,
      localAssetId: link.local_asset_id,
      canvaAssetId: link.canva_asset_id,
      approvedAt: link.approved_at,
    }));
    const accessToken = await canvaAccessToken(user.email);
    const provider = authorizedCanvaProvider(user.email);
    const rawDataset = await provider.getDesignDataset(accessToken, input.designId);
    const dataset: CanvaDataset = parseCanvaDataset({ dataset: rawDataset });
    const payload = buildCanvaAutofillPayload({
      designId: input.designId,
      title: edition.name,
      offers,
      products,
      dataset,
      approvedAssets,
      userEmail: user.email,
    });
    // Este é o único tipo de trabalho permitido: sempre gera um novo design.
    const result = await provider.createFromDesign(accessToken, payload);
    if (!result.job?.id)
      throw new ApiError(502, 'A Canva não retornou o identificador do trabalho.');
    await db()
      .prepare('INSERT INTO canva_jobs (id,user_email,design_id,created_at) VALUES (?,?,?,?)')
      .bind(
        result.job.id,
        user.email.trim().toLowerCase(),
        input.designId,
        new Date().toISOString(),
      )
      .run();
    return Response.json({ job: result.job }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return canvaErrorResponse(error);
  }
}
