import { authorize, fail } from '@/lib/server';
import { queryKind } from '@/lib/records';
import {
  DEFAULT_CLIENT,
  gondolaOffers,
  gondolaView,
  normalize,
  layoutPages,
  pending,
  type Edition,
} from '@/lib/encarte';
export async function GET(request: Request) {
  try {
    await authorize();
    const url = new URL(request.url);
    const trash = url.searchParams.get('status') === 'trash';
    // "Minhas gôndolas": só os encartes com as gôndolas ligadas.
    const gondolas = url.searchParams.get('only') === 'gondolas';
    const client = (url.searchParams.get('client') || '').slice(0, 80);
    // Encartes do mesmo dia da semana (pelo dia do molde usado).
    const day = (url.searchParams.get('day') || '').slice(0, 40);
    const result = await queryKind('editions', {
      where: [
        trash ? 'deleted=1' : 'deleted=0',
        ...(gondolas ? ["json_extract(data, '$.gondola.on') = 1"] : []),
        // Só os encartes do cliente escolhido (os antigos, sem cliente, são do padrão).
        ...(client ? [`COALESCE(json_extract(data, '$.client'), '${DEFAULT_CLIENT}') = ?`] : []),
        ...(day ? ["json_extract(data, '$.mold.day') = ?"] : []),
      ],
      params: [...(client ? [client] : []), ...(day ? [day] : [])],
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
      moldDay: e.mold.day,
      moldBackground: e.mold.background,
      offers: e.offers.length,
      pageCount: layoutPages(e.offers, e.mold, e.pageMolds).length,
      pending: e.offers.filter(pending).length,
      gondola: e.gondola?.on
        ? {
            moldName: e.gondola.mold?.name ?? null,
            moldId: e.gondola.moldId ?? null,
            background: e.gondola.mold?.background ?? null,
            cards: gondolaOffers(e.offers).length,
            // Primeira folha, para a miniatura mostrar os cartazes de verdade.
            mold: e.gondola.mold ?? null,
            sample: gondolaOffers(e.offers).slice(0, 2).map(gondolaView),
            linked: e.mold.gondolaId ?? null,
            validityText: e.mold.style.validityText ?? null,
          }
        : null,
    }));
    return Response.json({ ...result, items }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return fail(e);
  }
}
