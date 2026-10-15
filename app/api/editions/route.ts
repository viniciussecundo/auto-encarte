import { authorize, fail } from '@/lib/server';
import { queryKind } from '@/lib/records';
import { normalize, pages, pending, type Edition } from '@/lib/encarte';
export async function GET(request: Request) {
  try {
    await authorize();
    const url = new URL(request.url);
    const trash = url.searchParams.get('status') === 'trash';
    const result = await queryKind('editions', {
      where: [trash ? 'deleted=1' : 'deleted=0'],
      params: [],
      q: normalize(url.searchParams.get('q') || ''),
      order: 'updated DESC',
      limit: Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 12)),
      cursor: Math.max(0, Number(url.searchParams.get('cursor')) || 0),
    });
    const items = (result.items as Edition[]).map((e) => ({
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
    return Response.json({ ...result, items }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return fail(e);
  }
}
