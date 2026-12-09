import { z } from 'zod';
import { db, fail, sameOrigin, ApiError, schemas } from '@/lib/server';
import { load } from '@/lib/approval';
import type { Approval } from '@/lib/encarte';

/**
 * Página pública de aprovação: quem tem o link (código secreto) vê as páginas do encarte e
 * pode aprovar ou comentar. Não precisa de login e não enxerga mais nada do sistema.
 */
const publicView = (a: Approval) => ({
  name: a.name,
  validity: a.validity,
  pages: a.pages.map((p) => ({ id: p.id, width: p.width, height: p.height })),
  offers: a.offers,
  status: a.status,
  comments: a.comments,
  decidedAt: a.decidedAt,
});
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    return Response.json(publicView(await load(token)), {
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
    });
  } catch (e) {
    return fail(e);
  }
}
const input = z.object({
  action: z.enum(['aprovar', 'comentar']),
  offer: z.number().int().min(1).max(500).optional(),
  text: z.string().trim().max(1000).optional(),
  by: z.string().trim().max(80).optional(),
});
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    sameOrigin(request);
    if (Number(request.headers.get('content-length') || 0) > 10000)
      throw new ApiError(413, 'Mensagem muito grande.');
    const { token } = await params;
    const body = input.parse(await request.json());
    if (body.action === 'comentar' && !body.text) throw new ApiError(400, 'Escreva o comentário.');
    // Duas tentativas: se outra pessoa respondeu ao mesmo tempo, relê e grava de novo.
    for (let attempt = 0; attempt < 2; attempt++) {
      const a = await load(token);
      if (a.comments.length >= 300) throw new ApiError(429, 'Limite de comentários atingido.');
      const now = new Date().toISOString();
      const next: Approval = {
        ...a,
        status: body.action === 'aprovar' ? 'aprovado' : 'ajustes',
        decidedAt: now,
        comments: body.text
          ? [
              ...a.comments,
              { at: now, offer: body.offer, text: body.text, by: body.by || undefined },
            ]
          : a.comments,
        version: a.version + 1,
      };
      const stored = schemas.approvals.parse(next);
      const result = await db()
        .prepare(
          'UPDATE records SET data=?,version=version+1,updated=? WHERE id=? AND kind=? AND version=?',
        )
        .bind(JSON.stringify(stored), now, token, 'approvals', a.version)
        .run();
      if (result.meta.changes === 1)
        return Response.json(publicView({ ...stored, updatedAt: now }));
    }
    throw new ApiError(409, 'Não foi possível salvar agora. Tente de novo.');
  } catch (e) {
    return fail(e);
  }
}
