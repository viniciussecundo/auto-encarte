import { readJsonWithLimit } from '@/lib/request-security';
import { z } from 'zod';
import { authorize, db, fail, sameOrigin, ApiError, schemas } from '@/lib/server';
import { indexColumns, parseStored, type StoredRow } from '@/lib/records';

const command = z.object({ version: z.number().int().min(1) });
const patchCommand = command.extend({ action: z.enum(['trash', 'restore']) });

/** Produtos e encartes passam pela lixeira; temas e selos enviados podem ser excluídos direto. */
const DIRECT = ['themes', 'badges'] as const;
type Kind = 'products' | 'editions' | (typeof DIRECT)[number];
function recordKind(kind: string): Kind {
  if (kind === 'products' || kind === 'editions' || (DIRECT as readonly string[]).includes(kind))
    return kind as Kind;
  throw new ApiError(404, 'Registro desconhecido.');
}

async function find(kind: Kind, id: string) {
  const row = await db()
    .prepare('SELECT id,kind,data,version,updated FROM records WHERE id=? AND kind=?')
    .bind(id, kind)
    .first<StoredRow>();
  if (!row)
    throw new ApiError(
      404,
      kind === 'products'
        ? 'Produto não encontrado.'
        : kind === 'editions'
          ? 'Encarte não encontrado.'
          : 'Item não encontrado.',
    );
  const parsed = parseStored(kind, row);
  if (!parsed.value) throw new ApiError(422, 'Este registro possui dados inválidos e foi isolado.');
  return { row, value: parsed.value as Record<string, unknown> };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  try {
    await authorize();
    sameOrigin(request);
    const { kind: raw, id } = await params,
      kind = recordKind(raw),
      input = patchCommand.parse(await readJsonWithLimit(request, 20000));
    if (kind !== 'products' && kind !== 'editions')
      throw new ApiError(400, 'Este item não tem lixeira; exclua direto.');
    const { row, value } = await find(kind, id);
    if (row.version !== input.version)
      throw new ApiError(
        409,
        'Este registro mudou em outro computador. Atualize a lista e tente novamente.',
      );
    const deletedAt = input.action === 'trash' ? new Date().toISOString() : undefined;
    if (input.action === 'restore' && !value.deletedAt)
      throw new ApiError(400, 'Este registro não está na lixeira.');
    const next = { ...value, deletedAt, version: input.version + 1 };
    const parsed = schemas[kind].parse(next),
      now = new Date().toISOString();
    const result = await db()
      .prepare(
        'UPDATE records SET data=?,version=version+1,updated=?,deleted=? WHERE id=? AND kind=? AND version=?',
      )
      .bind(JSON.stringify(parsed), now, indexColumns(parsed).deleted, id, kind, input.version)
      .run();
    if (result.meta.changes !== 1)
      throw new ApiError(
        409,
        'Este registro mudou em outro computador. Atualize a lista e tente novamente.',
      );
    return Response.json({ ...parsed, updatedAt: now });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  try {
    await authorize();
    sameOrigin(request);
    const { kind: raw, id } = await params,
      kind = recordKind(raw),
      input = command.parse(await readJsonWithLimit(request, 20000));
    const { row, value } = await find(kind, id);
    if (row.version !== input.version)
      throw new ApiError(
        409,
        'Este registro mudou em outro computador. Atualize a lista e tente novamente.',
      );
    if (!value.deletedAt && (kind === 'products' || kind === 'editions'))
      throw new ApiError(400, 'Mova o registro para a lixeira antes de excluir definitivamente.');
    const result = await db()
      .prepare('DELETE FROM records WHERE id=? AND kind=? AND version=?')
      .bind(id, kind, input.version)
      .run();
    if (result.meta.changes !== 1)
      throw new ApiError(
        409,
        'Este registro mudou em outro computador. Atualize a lista e tente novamente.',
      );
    return Response.json({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
