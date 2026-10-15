import { authorize, fail } from '@/lib/server';
import { readKind } from '@/lib/records';
import { normalize, type Product } from '@/lib/encarte';
export async function GET(request: Request) {
  try {
    await authorize();
    const url = new URL(request.url),
      q = normalize(url.searchParams.get('q') || ''),
      status = url.searchParams.get('status') || 'all',
      sort = url.searchParams.get('sort') || 'updated',
      limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 24)),
      cursor = Math.max(0, Number(url.searchParams.get('cursor')) || 0);
    const { items: raw, warnings } = await readKind('products');
    const items = (raw as Product[]).filter(
      (p) =>
        (status === 'trash'
          ? Boolean(p.deletedAt)
          : !p.deletedAt &&
            (status === 'all' ||
              (status === 'archived'
                ? p.archived
                : !p.archived &&
                  (status === 'pending' ? !p.assets.length : p.assets.length > 0)))) &&
        (!q || normalize([p.name, p.brand, p.pack, ...p.aliases].join(' ')).includes(q)),
    );
    if (sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    else if (sort === 'status')
      items.sort(
        (a, b) =>
          Number(Boolean(a.archived)) - Number(Boolean(b.archived)) ||
          a.assets.length - b.assets.length ||
          a.name.localeCompare(b.name, 'pt-BR'),
      );
    const page = items.slice(cursor, cursor + limit);
    return Response.json(
      {
        items: page,
        total: items.length,
        nextCursor: cursor + page.length < items.length ? String(cursor + page.length) : null,
        warnings,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return fail(e);
  }
}
