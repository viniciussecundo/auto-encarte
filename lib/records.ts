import { db, schemas } from './server';

export type RecordKind = keyof typeof schemas;
export type StoredRow = {
  id: string;
  kind: string;
  data: string;
  version: number;
  updated: string;
};

export function parseStored(kind: RecordKind, row: StoredRow) {
  try {
    const value = JSON.parse(row.data);
    return {
      value: schemas[kind].parse({ ...value, version: row.version, updatedAt: row.updated }),
      warning: null,
    };
  } catch {
    return { value: null, warning: `${kind}:${row.id}` };
  }
}

export async function readKind(kind: RecordKind) {
  const result = await db()
    .prepare('SELECT id,kind,data,version,updated FROM records WHERE kind=? ORDER BY updated DESC')
    .bind(kind)
    .all<StoredRow>();
  const items: unknown[] = [];
  const warnings: string[] = [];
  for (const row of result.results) {
    const parsed = parseStored(kind, row);
    if (parsed.value) items.push(parsed.value);
    else if (parsed.warning) warnings.push(parsed.warning);
  }
  return { items, warnings };
}
