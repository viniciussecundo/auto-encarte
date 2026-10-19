import { authorize, db, fail } from '@/lib/server';
/** Cópia fiel do banco: todas as linhas e colunas de records e assets, sem validar nem filtrar. */
export async function GET() {
  try {
    await authorize();
    const [records, assets] = await Promise.all([
      db().prepare('SELECT * FROM records ORDER BY kind, id').all(),
      db().prepare('SELECT * FROM assets ORDER BY id').all(),
    ]);
    return Response.json(
      { exportedAt: new Date().toISOString(), records: records.results, assets: assets.results },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return fail(e);
  }
}
