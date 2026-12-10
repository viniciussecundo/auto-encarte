import { authorize, db, fail, schemas } from '@/lib/server';
import { parseStored, type StoredRow } from '@/lib/records';
export async function GET() {
  try {
    const user = await authorize();
    const result = await db()
      .prepare('SELECT id,kind,data,version,updated FROM records ORDER BY updated DESC')
      .all<StoredRow>();
    const data: { [key: string]: unknown } = {
      products: [],
      molds: [],
      clients: [],
      badges: [],
      themes: [],
      approvals: [],
      editions: [],
      warnings: [],
      user: { email: user.email, name: user.displayName },
    };
    for (const row of result.results) {
      if (!(row.kind in schemas)) continue;
      const parsed = parseStored(row.kind as keyof typeof schemas, row);
      if (parsed.value) (data[row.kind] as unknown[]).push(parsed.value);
      else (data.warnings as string[]).push(parsed.warning);
    }
    return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return fail(e);
  }
}
