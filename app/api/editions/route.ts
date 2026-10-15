import { authorize, fail } from '@/lib/server';
import { readKind } from '@/lib/records';
import { normalize, pages, pending, type Edition } from '@/lib/encarte';
export async function GET(request: Request) {
  try {
    await authorize();
    const url = new URL(request.url),
      q = normalize(url.searchParams.get('q') || ''),
      status = url.searchParams.get('status') === 'trash' ? 'trash' : 'active',
      limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 12)),
      cursor = Math.max(0, Number(url.searchParams.get('cursor')) || 0);
    const { items: raw, warnings } = await readKind('editions');
    const all = (raw as Edition[]).filter(
      (e) =>
        (status === 'trash' ? Boolean(e.deletedAt) : !e.deletedAt) &&
        (!q || normalize([e.name, e.validity, e.mold.name].join(' ')).includes(q)),
    );
    const items = all
      .slice(cursor, cursor + limit)
      .map((e) => ({
        id: e.id,
        name: e.name,
        validity: e.validity,
        stage: e.stage || 'layout',
        updatedAt: e.updatedAt,
        deletedAt: e.deletedAt,
        version: e.version,
        moldName: e.mold.name,
        moldBackground: e.mold.background,
        offers: e.offers.length,
        pageCount: pages(e.offers, e.mold.slots.length).length,
        pending: e.offers.filter(pending).length,
      }));
    return Response.json(
      {
        items,
        total: all.length,
        nextCursor: cursor + items.length < all.length ? String(cursor + items.length) : null,
        warnings,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return fail(e);
  }
}
