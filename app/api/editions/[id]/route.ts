import { authorize, db, fail, ApiError } from '@/lib/server';
import { parseStored, type StoredRow } from '@/lib/records';
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await authorize();
    const { id } = await params;
    const row = await db()
      .prepare('SELECT id,kind,data,version,updated FROM records WHERE id=? AND kind=?')
      .bind(id, 'editions')
      .first<StoredRow>();
    if (!row) throw new ApiError(404, 'Encarte não encontrado.');
    const parsed = parseStored('editions', row);
    if (!parsed.value)
      throw new ApiError(422, 'Este encarte possui dados inválidos e foi isolado.');
    if ('deletedAt' in parsed.value && parsed.value.deletedAt)
      throw new ApiError(410, 'Restaure este encarte antes de abri-lo.');
    return Response.json(parsed.value, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return fail(e);
  }
}
