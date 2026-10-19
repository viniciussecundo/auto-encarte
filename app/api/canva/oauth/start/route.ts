import { env } from 'cloudflare:workers';
import { authorize, db, sameOrigin, ApiError } from '@/lib/server';
import { canvaErrorResponse, canvaRuntimeEnabled } from '@/lib/canva-runtime';
import {
  beginCanvaOAuth,
  canvaOAuthBindingCookie,
  saveCanvaOAuthTransaction,
} from '@/lib/canva-oauth';

/** Inicia o login Canva: grava o state de uso único e redireciona para a tela de autorização. */
export async function GET(request: Request) {
  try {
    const user = await authorize();
    sameOrigin(request);
    if (!canvaRuntimeEnabled()) throw new ApiError(503, 'Integração Canva desativada.');
    const start = await beginCanvaOAuth({
      clientId: env.CANVA_CLIENT_ID!,
      registeredRedirectUri: env.CANVA_REDIRECT_URI!,
      userId: user.userId,
    });
    await saveCanvaOAuthTransaction(
      db(),
      {
        userEmail: user.email,
        userId: user.userId,
        browserBinding: start.browserBinding,
        state: start.state,
        codeVerifier: start.codeVerifier,
        registeredRedirectUri: env.CANVA_REDIRECT_URI!,
        expiresAt: start.expiresAt,
      },
      env.CANVA_TOKEN_ENCRYPTION_KEY!,
    );
    return new Response(null, {
      status: 302,
      headers: {
        Location: start.authorizationUrl,
        'Set-Cookie': canvaOAuthBindingCookie(start.browserBinding),
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return canvaErrorResponse(error);
  }
}
