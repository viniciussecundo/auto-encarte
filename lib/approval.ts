import { db, ApiError } from './server';
import { parseStored, type StoredRow } from './records';
import type { Approval } from './encarte';

const TOKEN = /^[a-f0-9]{32}$/;
/** Lê o link de aprovação pelo código secreto. */
export async function load(token: string) {
  if (!TOKEN.test(token)) throw new ApiError(404, 'Link de aprovação inválido.');
  const row = await db()
    .prepare('SELECT id,kind,data,version,updated FROM records WHERE id=? AND kind=?')
    .bind(token, 'approvals')
    .first<StoredRow>();
  if (!row) throw new ApiError(404, 'Link de aprovação não encontrado ou cancelado.');
  const parsed = parseStored('approvals', row);
  if (!parsed.value) throw new ApiError(422, 'Este link possui dados inválidos.');
  return parsed.value as Approval;
}
