import { authorize, db, fail } from '@/lib/server';
import { ensureIndexed } from '@/lib/records';

const COUNTS = `SELECT
  SUM(kind='products' AND deleted=0) AS products,
  SUM(kind='products' AND deleted=0 AND archived=0 AND ready=1) AS ready,
  SUM(kind='products' AND deleted=0 AND archived=0 AND ready=0) AS pending,
  SUM(kind='products' AND deleted=0 AND archived=1) AS archived,
  SUM(kind='products' AND deleted=1) AS productTrash,
  SUM(kind='molds') AS molds,
  SUM(kind='editions' AND deleted=0) AS editions,
  SUM(kind='editions' AND deleted=1) AS editionTrash
FROM records`;

export async function GET() {
  try {
    const user = await authorize();
    await Promise.all([ensureIndexed('products'), ensureIndexed('editions')]);
    const [counts, invalid] = await db().batch<
      Record<string, number | null> | { id: string; kind: string }
    >([
      db().prepare(COUNTS),
      db().prepare('SELECT id,kind FROM records WHERE NOT json_valid(data)'),
    ]);
    const row = (counts.results[0] || {}) as Record<string, number | null>;
    return Response.json(
      {
        user: { email: user.email, name: user.displayName },
        counts: Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v || 0])),
        warnings: (invalid.results as { id: string; kind: string }[]).map(
          (r) => `${r.kind}:${r.id}`,
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return fail(e);
  }
}
