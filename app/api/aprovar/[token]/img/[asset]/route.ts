import { bucket, fail, ApiError } from '@/lib/server';
import { load } from '@/lib/approval';

/** Imagem de uma página do link de aprovação (só as páginas desse link). */
export async function GET(
  _: Request,
  { params }: { params: Promise<{ token: string; asset: string }> },
) {
  try {
    const { token, asset } = await params;
    const a = await load(token);
    if (!a.pages.some((p) => p.id === asset)) throw new ApiError(404, 'Imagem não encontrada.');
    const object = await bucket().get(asset);
    if (!object) throw new ApiError(404, 'Imagem não encontrada.');
    return new Response(object.body, {
      headers: {
        'Content-Type': object.httpMetadata?.contentType || 'image/jpeg',
        'Cache-Control': 'private, max-age=600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    return fail(e);
  }
}
