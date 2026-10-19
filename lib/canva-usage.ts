export type CanvaOperation = 'dataset' | 'create' | 'job_poll' | 'asset' | 'token_refresh';

/** Internal daily guardrails; separate from Canva's documented per-minute API limits. */
export const CANVA_INTERNAL_LIMITS: Record<CanvaOperation, { user: number; global: number }> = {
  dataset: { user: 100, global: 2_000 },
  create: { user: 25, global: 500 },
  job_poll: { user: 500, global: 10_000 },
  asset: { user: 100, global: 2_000 },
  token_refresh: { user: 25, global: 500 },
};

export class CanvaQuotaExceededError extends Error {
  constructor() {
    super('Limite interno diário da integração Canva atingido. Tente novamente amanhã.');
    this.name = 'CanvaQuotaExceededError';
  }
}

/**
 * Atomically reserves both the user's and application's attempt counters with one SQLite
 * INSERT...SELECT statement. Concurrent requests cannot pass the same count check twice.
 */
export async function reserveCanvaCall(
  database: D1Database,
  userEmail: string,
  operation: CanvaOperation,
  now = new Date(),
) {
  const owner = userEmail.trim().toLowerCase();
  if (!owner) throw new CanvaQuotaExceededError();
  const period = now.toISOString().slice(0, 10);
  const createdAt = now.toISOString();
  const limits = CANVA_INTERNAL_LIMITS[operation];
  const userId = crypto.randomUUID();
  const globalId = crypto.randomUUID();
  const retentionCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  await database.prepare('DELETE FROM canva_usage WHERE period < ?').bind(retentionCutoff).run();
  const result = await database
    .prepare(
      `INSERT INTO canva_usage (id,user_email,period,scope,operation,created_at)
       SELECT ?,?,?, 'user',?,? WHERE
         (SELECT COUNT(*) FROM canva_usage WHERE period=? AND scope='user' AND operation=? AND user_email=?) < ?
         AND (SELECT COUNT(*) FROM canva_usage WHERE period=? AND scope='global' AND operation=?) < ?
       UNION ALL
       SELECT ?,?,?, 'global',?,? WHERE
         (SELECT COUNT(*) FROM canva_usage WHERE period=? AND scope='user' AND operation=? AND user_email=?) < ?
         AND (SELECT COUNT(*) FROM canva_usage WHERE period=? AND scope='global' AND operation=?) < ?`,
    )
    .bind(
      userId,
      owner,
      period,
      operation,
      createdAt,
      period,
      operation,
      owner,
      limits.user,
      period,
      operation,
      limits.global,
      globalId,
      '',
      period,
      operation,
      createdAt,
      period,
      operation,
      owner,
      limits.user,
      period,
      operation,
      limits.global,
    )
    .run();
  if (result.meta.changes !== 2) throw new CanvaQuotaExceededError();
}
