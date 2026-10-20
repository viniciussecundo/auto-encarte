import { env } from 'cloudflare:workers';
import { authorize, db, sameOrigin, ApiError } from '@/lib/server';
import { canvaErrorResponse, canvaRuntimeEnabled } from '@/lib/canva-runtime';
import { disconnectCanva } from '@/lib/canva-oauth';

/** Revoga a autorização na Canva e apaga tokens, vínculos de imagem e trabalhos do usuário. */
export async function POST(request: Request) {
  try {
    const user = await authorize();
    sameOrigin(request);
    if (!canvaRuntimeEnabled()) throw new ApiError(503, 'Integração Canva desativada.');
    const result = await disconnectCanva({
      database: db(),
      userEmail: user.email,
      encryptionKey: env.CANVA_TOKEN_ENCRYPTION_KEY!,
      clientId: env.CANVA_CLIENT_ID!,
      clientSecret: env.CANVA_CLIENT_SECRET!,
    });
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return canvaErrorResponse(error);
  }
}
