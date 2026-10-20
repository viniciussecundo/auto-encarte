import { env } from 'cloudflare:workers';
import { ApiError, db, fail } from './server';
import { canvaIsConfigured, CanvaIntegrationError, createCanvaProvider } from './canva';
import { CanvaOAuthError, deleteCanvaConnection, getCanvaAccessToken } from './canva-oauth';
import { CanvaQuotaExceededError, reserveCanvaCall } from './canva-usage';
import { RequestBodyError } from './request-security';

export function canvaRuntimeEnabled() {
  return canvaIsConfigured(env);
}

export function authorizedCanvaProvider(userEmail: string) {
  return createCanvaProvider({
    beforeRequest: (operation) => reserveCanvaCall(db(), userEmail, operation),
    onUnauthorized: () => deleteCanvaConnection(db(), userEmail),
  });
}

export async function canvaAccessToken(userEmail: string) {
  if (!canvaRuntimeEnabled()) throw new ApiError(503, 'Integração Canva desativada.');
  try {
    return await getCanvaAccessToken({
      database: db(),
      userEmail,
      encryptionKey: env.CANVA_TOKEN_ENCRYPTION_KEY!,
      clientId: env.CANVA_CLIENT_ID!,
      clientSecret: env.CANVA_CLIENT_SECRET!,
      beforeRefresh: () => reserveCanvaCall(db(), userEmail, 'token_refresh'),
    });
  } catch (error) {
    if (error instanceof CanvaIntegrationError) throw error;
    if (error instanceof CanvaQuotaExceededError)
      throw new CanvaIntegrationError(error.message, 'rate_limit');
    if (error instanceof CanvaOAuthError)
      throw new CanvaIntegrationError(
        error.message,
        error.code === 'auth'
          ? 'auth'
          : error.code === 'rate_limit'
            ? 'rate_limit'
            : error.code === 'timeout'
              ? 'timeout'
              : error.code === 'invalid_response'
                ? 'invalid_response'
                : 'unavailable',
      );
    throw new ApiError(401, 'Conecte novamente uma conta Canva autorizada.');
  }
}

export function canvaErrorResponse(error: unknown) {
  if (error instanceof RequestBodyError)
    return Response.json(
      { error: error.message },
      { status: error.status, headers: { 'Cache-Control': 'no-store' } },
    );
  if (error instanceof Error && error.name === 'CanvaQuotaExceededError')
    return Response.json(
      { error: error.message },
      { status: 429, headers: { 'Cache-Control': 'no-store' } },
    );
  if (error instanceof CanvaIntegrationError) {
    const status =
      error.code === 'auth'
        ? 401
        : error.code === 'forbidden'
          ? 403
          : error.code === 'rate_limit'
            ? 429
            : error.code === 'invalid_data'
              ? 400
              : error.code === 'disabled'
                ? 503
                : 502;
    return Response.json(
      {
        error: error.message,
        ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
      },
      { status, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  if (error instanceof ApiError)
    return Response.json(
      { error: error.message },
      { status: error.status, headers: { 'Cache-Control': 'no-store' } },
    );
  return fail(error);
}
