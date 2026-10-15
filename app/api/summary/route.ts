import { authorize, fail } from '@/lib/server';
import { readKind } from '@/lib/records';
import type { Product } from '@/lib/encarte';
export async function GET() {
  try {
    const user = await authorize();
    const [
      { items: raw, warnings: productWarnings },
      { items: molds, warnings: moldWarnings },
      { items: editionRows, warnings: editionWarnings },
    ] = await Promise.all([readKind('products'), readKind('molds'), readKind('editions')]);
    const products = raw as Product[],
      active = products.filter((p) => !p.deletedAt),
      editions = editionRows as { deletedAt?: string }[];
    return Response.json(
      {
        user: { email: user.email, name: user.displayName },
        counts: {
          products: active.length,
          ready: active.filter((p) => !p.archived && p.assets.length > 0).length,
          pending: active.filter((p) => !p.archived && !p.assets.length).length,
          archived: active.filter((p) => p.archived).length,
          productTrash: products.filter((p) => p.deletedAt).length,
          molds: molds.length,
          editions: editions.filter((e) => !e.deletedAt).length,
          editionTrash: editions.filter((e) => e.deletedAt).length,
        },
        warnings: [...productWarnings, ...moldWarnings, ...editionWarnings],
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return fail(e);
  }
}
