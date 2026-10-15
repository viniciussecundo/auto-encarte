import { authorize, bucket, fail, ApiError } from '@/lib/server';
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await authorize();
    const { id } = await params;
    const object = await bucket().get(id);
    if (!object) throw new ApiError(404, 'Imagem não encontrada.');
    return new Response(object.body, {
      headers: {
        'Content-Type': object.httpMetadata?.contentType || 'application/octet-stream',
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    return fail(e);
  }
}
