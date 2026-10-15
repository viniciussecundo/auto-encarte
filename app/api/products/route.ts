import { authorize, fail } from '@/lib/server';
import { queryKind } from '@/lib/records';
import { normalize } from '@/lib/encarte';

const filters: Record<string, string[]> = {
  trash: ['deleted=1'],
  all: ['deleted=0'],
  archived: ['deleted=0', 'archived=1'],
  pending: ['deleted=0', 'archived=0', 'ready=0'],
  ready: ['deleted=0', 'archived=0', 'ready=1'],
};
const orders: Record<string, string> = {
  updated: 'updated DESC',
  name: 'sort_name ASC',
  status: 'archived ASC, ready ASC, sort_name ASC',
};

export async function GET(request: Request) {
  try {
    await authorize();
    const url = new URL(request.url);
    const status = url.searchParams.get('status') || 'all';
    const sort = url.searchParams.get('sort') || 'updated';
    const result = await queryKind('products', {
      where: filters[status] || filters.ready,
      params: [],
      q: normalize(url.searchParams.get('q') || ''),
      order: orders[sort] || orders.updated,
      limit: Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 24)),
      cursor: Math.max(0, Number(url.searchParams.get('cursor')) || 0),
    });
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return fail(e);
  }
}
