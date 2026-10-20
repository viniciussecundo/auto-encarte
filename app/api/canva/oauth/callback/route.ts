import { env } from 'cloudflare:workers';
import { authorize, db } from '@/lib/server';
import { canvaRuntimeEnabled } from '@/lib/canva-runtime';
import {
  consumeCanvaOAuthTransaction,
  exchangeCanvaAuthorizationCode,
  saveCanvaTokens,
} from '@/lib/canva-oauth';
import { reserveCanvaCall } from '@/lib/canva-usage';

const CLEAR_BINDING =
  'canva_oauth_binding=; Path=/api/canva/oauth; Max-Age=0; HttpOnly; Secure; SameSite=Lax';

function back(request: Request, result: 'conectado' | 'cancelado' | 'erro') {
  return new Response(null, {
    status: 302,
    headers: {
      Location: new URL('/?canva=' + result, request.url).toString(),
      'Set-Cookie': CLEAR_BINDING,
      'Cache-Control': 'no-store',
    },
  });
}

function bindingFrom(request: Request) {
  const cookie = request.headers.get('cookie') || '';
  return /(?:^|;\s*)canva_oauth_binding=([A-Za-z0-9_-]+)/.exec(cookie)?.[1] || '';
}

/**
 * Retorno do login Canva. Chega por navegação vinda de canva.com, por isso não exige Referer
 * do próprio site: a proteção é o state de uso único, o cookie de vínculo do navegador e o
 * usuário autenticado que iniciou o login.
 */
export async function GET(request: Request) {
  try {
    const user = await authorize();
    if (!canvaRuntimeEnabled()) return back(request, 'erro');
    const params = new URL(request.url).searchParams;
    const state = params.get('state') || '';
    const code = params.get('code') || '';
    const transaction = state
      ? await consumeCanvaOAuthTransaction(
          db(),
          {
            userEmail: user.email,
            userId: user.userId,
            browserBinding: bindingFrom(request),
            state,
            registeredRedirectUri: env.CANVA_REDIRECT_URI!,
          },
          env.CANVA_TOKEN_ENCRYPTION_KEY!,
        )
      : null;
    if (!transaction) return back(request, 'erro');
    if (params.get('error') || !code) return back(request, 'cancelado');
    await reserveCanvaCall(db(), user.email, 'token_refresh');
    const tokens = await exchangeCanvaAuthorizationCode({
      code,
      codeVerifier: transaction.codeVerifier,
      redirectUri: transaction.redirectUri,
      clientId: env.CANVA_CLIENT_ID!,
      clientSecret: env.CANVA_CLIENT_SECRET!,
    });
    await saveCanvaTokens(db(), user.email, tokens, env.CANVA_TOKEN_ENCRYPTION_KEY!);
    return back(request, 'conectado');
  } catch (error) {
    console.error('Auto Encarte: retorno OAuth Canva', error instanceof Error ? error.name : '');
    return back(request, 'erro');
  }
}
