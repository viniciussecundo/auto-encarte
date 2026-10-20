import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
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
export const aiUsage = sqliteTable(
  'ai_usage',
  {
    bucket: text('bucket').primaryKey(),
    period: text('period').notNull(),
    requestCount: integer('request_count').notNull(),
    cap: integer('cap').notNull(),
  },
  (t) => [index('ai_usage_period').on(t.period)],
);
/** Tokens OAuth persistidos exclusivamente cifrados com CANVA_TOKEN_ENCRYPTION_KEY. */
export const canvaConnections = sqliteTable('canva_connections', {
  userEmail: text('user_email').primaryKey(),
  tokensCiphertext: text('tokens_ciphertext').notNull(),
  scopes: text('scopes').notNull(),
  expiresAt: text('expires_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  refreshLock: text('refresh_lock'),
  refreshLockUntil: integer('refresh_lock_until'),
});
/** Estado OAuth de uso único; o verificador PKCE é cifrado antes da persistência. */
export const canvaOauthTransactions = sqliteTable(
  'canva_oauth_transactions',
  {
    stateHash: text('state_hash').primaryKey(),
    userEmail: text('user_email').notNull(),
    userId: text('user_id').notNull().default(''),
    browserBindingHash: text('browser_binding_hash').notNull().default(''),
    verifierCiphertext: text('verifier_ciphertext').notNull(),
    redirectUri: text('redirect_uri').notNull(),
    expiresAt: text('expires_at').notNull(),
    consumedAt: text('consumed_at'),
  },
  (t) => [index('canva_oauth_user_expiry').on(t.userEmail, t.expiresAt)],
);
/** Liga uma imagem do catálogo a um asset Canva aprovado pelo usuário, sem editar produtos. */
export const canvaAssetLinks = sqliteTable(
  'canva_asset_links',
  {
    userEmail: text('user_email').notNull(),
    productId: text('product_id').notNull(),
    localAssetId: text('local_asset_id').notNull(),
    canvaAssetId: text('canva_asset_id').notNull(),
    approvedAt: text('approved_at').notNull(),
  },
  (t) => [
    uniqueIndex('canva_asset_links_unique').on(t.userEmail, t.productId, t.localAssetId),
    index('canva_asset_links_user_product').on(t.userEmail, t.productId),
    index('canva_asset_links_canva_asset').on(t.userEmail, t.canvaAssetId),
  ],
);
/** Jobs associam o ID assíncrono da Canva ao usuário que os criou antes de permitir polling. */
export const canvaJobs = sqliteTable(
  'canva_jobs',
  {
    id: text('id').primaryKey(),
    userEmail: text('user_email').notNull(),
    designId: text('design_id').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('canva_jobs_user_created').on(t.userEmail, t.createdAt)],
);
/** Tentativas de API Canva; inclui linhas distintas de usuário e cota global. */
export const canvaUsage = sqliteTable(
  'canva_usage',
  {
    id: text('id').primaryKey(),
    userEmail: text('user_email').notNull(),
    period: text('period').notNull(),
    scope: text('scope').notNull(),
    operation: text('operation').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('canva_usage_period_scope_op_user').on(t.period, t.scope, t.operation, t.userEmail),
  ],
);
