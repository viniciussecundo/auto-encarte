import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const records = sqliteTable(
  'records',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    data: text('data').notNull(),
    version: integer('version').notNull().default(1),
    updated: text('updated').notNull(),
    // Colunas derivadas de `data` para filtrar e paginar no SQL (ver lib/records.ts).
    // `search` nulo indica linha ainda não indexada pela aplicação.
    search: text('search'),
    sortName: text('sort_name'),
    archived: integer('archived').notNull().default(0),
    deleted: integer('deleted').notNull().default(0),
    ready: integer('ready').notNull().default(0),
  },
  (t) => [
    index('records_kind').on(t.kind),
    index('records_kind_deleted_updated').on(t.kind, t.deleted, t.updated),
  ],
);
export const assets = sqliteTable('assets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  mime: text('mime').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
});
