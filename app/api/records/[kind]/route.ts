import { authorize, db, fail, schemas, sameOrigin, ApiError } from '@/lib/server';
import { moldProblems } from '@/lib/encarte';
import { indexColumns } from '@/lib/records';
export async function POST(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  try {
    await authorize();
    sameOrigin(request);
    const { kind } = await params;
    if (!(kind in schemas)) throw new ApiError(404, 'Registro desconhecido.');
    if (Number(request.headers.get('content-length') || 0) > 2000000)
      throw new ApiError(413, 'Edição muito grande.');
    const data = schemas[kind as keyof typeof schemas].parse(await request.json());
    if (kind === 'molds') {
      const errors = moldProblems(data as import('@/lib/encarte').Mold);
      if (errors.length) throw new ApiError(400, errors.join(' '));
    }
    const version = data.version;
    const now = new Date().toISOString();
    const stored = { ...data, version: version + 1 };
    const c = indexColumns(stored);
    const columns = [c.search, c.sortName, c.archived, c.deleted, c.ready];
    const result =
      version === 0
        ? await db()
            .prepare(
              'INSERT OR IGNORE INTO records (id,kind,data,version,updated,search,sort_name,archived,deleted,ready) VALUES (?,?,?,1,?,?,?,?,?,?)',
            )
            .bind(data.id, kind, JSON.stringify(stored), now, ...columns)
            .run()
        : await db()
            .prepare(
              'UPDATE records SET data=?,version=version+1,updated=?,search=?,sort_name=?,archived=?,deleted=?,ready=? WHERE id=? AND kind=? AND version=?',
            )
            .bind(JSON.stringify(stored), now, ...columns, data.id, kind, version)
            .run();
    if (result.meta.changes !== 1)
      throw new ApiError(
        409,
        'Este registro mudou em outro computador. Recarregue ou salve uma cópia.',
      );
    return Response.json({ ...stored, updatedAt: now });
  } catch (e) {
    return fail(e);
  }
}
