import { readBodyWithLimit } from '@/lib/request-security';
import { authorize, bucket, db, fail, sameOrigin, ApiError } from '@/lib/server';
import { imageSize } from '@/lib/image-size';
export async function POST(request: Request) {
  try {
    await authorize();
    sameOrigin(request);
    const body = await readBodyWithLimit(request, 26000000, 'Use uma imagem de até 25 MB.');
    const form = await new Response(body as Uint8Array<ArrayBuffer>, {
      headers: { 'content-type': request.headers.get('content-type') ?? '' },
    }).formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size > 25000000)
      throw new ApiError(400, 'Selecione PNG ou JPG de até 25 MB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
    const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    if (!png && !jpg) throw new ApiError(400, 'Formato inválido. Use PNG ou JPG.');
    // As dimensões vêm do próprio arquivo; o valor enviado pelo navegador é só um fallback.
    const size = imageSize(bytes);
    const width = size?.width ?? Number(form.get('width')),
      height = size?.height ?? Number(form.get('height'));
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width > 12000 ||
      height > 12000 ||
      width * height > 40000000
    )
      throw new ApiError(
        400,
        'A imagem deve ter até 40 milhões de pixels e 12.000 pixels por lado.',
      );
    const id = crypto.randomUUID();
    const name = file.name.slice(0, 250);
    const mime = png ? 'image/png' : 'image/jpeg';
    await bucket().put(id, bytes, { httpMetadata: { contentType: mime } });
    try {
      await db()
        .prepare('INSERT INTO assets (id,name,mime,width,height) VALUES (?,?,?,?,?)')
        .bind(id, name, mime, width, height)
        .run();
    } catch (e) {
      // Sem o registro no D1 o arquivo ficaria órfão no R2.
      await bucket()
        .delete(id)
        .catch(() => {});
      throw e;
    }
    return Response.json({ id, name, width, height });
  } catch (e) {
    return fail(e);
  }
}
