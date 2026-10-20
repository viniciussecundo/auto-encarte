import { z } from 'zod';
import { authorize, db, sameOrigin, ApiError } from '@/lib/server';
import { readKind } from '@/lib/records';
import {
  canvaAccessToken,
  canvaErrorResponse,
  canvaRuntimeEnabled,
  authorizedCanvaProvider,
} from '@/lib/canva-runtime';
import { readJsonWithLimit } from '@/lib/request-security';

const schema = z
  .object({
    productId: z.string().min(1).max(150),
    localAssetId: z.string().min(1).max(150),
    canvaAssetId: z.string().min(1).max(200),
  })
  .strict();

/** Cria vínculo somente após ação explícita do usuário e validação do asset na própria conta Canva. */
export async function POST(request: Request) {
  try {
    const user = await authorize();
    sameOrigin(request);
    if (!canvaRuntimeEnabled()) throw new ApiError(503, 'Integração Canva desativada.');
    const input = schema.parse(await readJsonWithLimit(request, 2_000));
    const { items } = await readKind('products');
    const product = (items as import('@/lib/encarte').Product[]).find(
      (item) => item.id === input.productId,
    );
    if (!product || product.archived || product.deletedAt)
      throw new ApiError(404, 'Produto ativo não encontrado no catálogo.');
    if (!product.assets.some((asset) => asset.id === input.localAssetId))
      throw new ApiError(400, 'A imagem local não pertence ao produto selecionado.');
    const token = await canvaAccessToken(user.email);
    await authorizedCanvaProvider(user.email).getImageAsset(token, input.canvaAssetId);
    const approvedAt = new Date().toISOString();
    await db()
      .prepare(
        `INSERT INTO canva_asset_links
        (user_email,product_id,local_asset_id,canva_asset_id,approved_at) VALUES (?,?,?,?,?)
        ON CONFLICT(user_email,product_id,local_asset_id) DO UPDATE SET
        canva_asset_id=excluded.canva_asset_id,approved_at=excluded.approved_at`,
      )
      .bind(
        user.email.trim().toLowerCase(),
        input.productId,
        input.localAssetId,
        input.canvaAssetId,
        approvedAt,
      )
      .run();
    return Response.json(
      { linked: true, productId: input.productId, localAssetId: input.localAssetId },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return canvaErrorResponse(error);
  }
}
