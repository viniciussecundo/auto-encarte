import { db, schemas } from './server';
import { normalize } from './encarte';

export type RecordKind = keyof typeof schemas;
export type StoredRow = {
  id: string;
  kind: string;
  data: string;
  version: number;
  updated: string;
};

const ROW = 'id,kind,data,version,updated';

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

function parseRows(kind: RecordKind, rows: StoredRow[]) {
  const items: unknown[] = [];
  const warnings: string[] = [];
  for (const row of rows) {
    const parsed = parseStored(kind, row);
    if (parsed.value) items.push(parsed.value);
    else if (parsed.warning) warnings.push(parsed.warning);
  }
  return { items, warnings };
}

export async function readKind(kind: RecordKind) {
  const result = await db()
    .prepare(`SELECT ${ROW} FROM records WHERE kind=? ORDER BY updated DESC`)
    .bind(kind)
    .all<StoredRow>();
  return parseRows(kind, result.results);
}

type Indexable = {
  name?: string;
  brand?: string;
  pack?: string;
  aliases?: string[];
  validity?: unknown;
  mold?: { name?: string };
  assets?: unknown[];
  archived?: boolean;
  deletedAt?: string;
};

/** Colunas derivadas gravadas junto com `data` em toda escrita. */
export function indexColumns(value: Indexable) {
  const words = [
    value.name,
    value.brand,
    value.pack,
    ...(value.aliases || []),
    typeof value.validity === 'string' ? value.validity : undefined,
    value.mold?.name,
  ];
  return {
    search: normalize(words.filter(Boolean).join(' ')),
    sortName: normalize(value.name || ''),
    archived: value.archived ? 1 : 0,
    deleted: value.deletedAt ? 1 : 0,
    ready: value.assets?.length ? 1 : 0,
  };
}

/** Indexa linhas antigas (anteriores à migração 0001) que ainda não têm `search`. */
export async function ensureIndexed(kind: RecordKind) {
  const pending = await db()
    .prepare(`SELECT ${ROW} FROM records WHERE kind=? AND search IS NULL LIMIT 500`)
    .bind(kind)
    .all<StoredRow>();
  if (!pending.results.length) return;
  const statements = [];
  for (const row of pending.results) {
    let value: Indexable;
    try {
      value = JSON.parse(row.data);
    } catch {
      value = {};
    }
    const c = indexColumns(value);
    statements.push(
      db()
        .prepare(
          'UPDATE records SET search=?,sort_name=?,archived=?,deleted=?,ready=? WHERE id=? AND kind=?',
        )
        .bind(c.search, c.sortName, c.archived, c.deleted, c.ready, row.id, kind),
    );
  }
  await db().batch(statements);
}

/** Lista paginada com filtros e ordenação executados no D1. */
export async function queryKind(
  kind: RecordKind,
  options: {
    where: string[];
    params: unknown[];
    q: string;
    order: string;
    limit: number;
    cursor: number;
  },
) {
  await ensureIndexed(kind);
  const where = ['kind=?', ...options.where];
  const params: unknown[] = [kind, ...options.params];
  if (options.q) {
    where.push('search LIKE ?');
    params.push('%' + options.q + '%');
  }
  const clause = where.join(' AND ');
  const [count, rows] = await db().batch<StoredRow | { total: number }>([
    db()
      .prepare(`SELECT COUNT(*) AS total FROM records WHERE ${clause}`)
      .bind(...params),
    db()
      .prepare(
        `SELECT ${ROW} FROM records WHERE ${clause} ORDER BY ${options.order} LIMIT ? OFFSET ?`,
      )
      .bind(...params, options.limit, options.cursor),
  ]);
  const total = (count.results[0] as { total: number }).total;
  const { items, warnings } = parseRows(kind, rows.results as StoredRow[]);
  const next = options.cursor + rows.results.length;
  return { items, warnings, total, nextCursor: next < total ? String(next) : null };
}
