import { env } from 'cloudflare:workers';
import { authorize, db, sameOrigin } from '@/lib/server';
import { canvaErrorResponse, canvaRuntimeEnabled } from '@/lib/canva-runtime';

/** Situação da integração para a tela: ligada, conta conectada e modelo configurado. */
export async function GET(request: Request) {
  try {
    const user = await authorize();
    sameOrigin(request);
    const enabled = canvaRuntimeEnabled();
    const connection = enabled
      ? await db()
          .prepare('SELECT expires_at FROM canva_connections WHERE user_email=?')
          .bind(user.email.trim().toLowerCase())
          .first<{ expires_at: string }>()
      : null;
    return Response.json(
      {
        enabled,
        connected: Boolean(connection),
        designId: enabled ? env.CANVA_DESIGN_ID || null : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return canvaErrorResponse(error);
  }
}
