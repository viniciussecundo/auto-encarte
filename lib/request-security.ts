/** Pure request-origin check, shared by server guard and local security tests. */
export function isSameOriginRequest(request: Request) {
  let targetOrigin: string;
  try {
    targetOrigin = new URL(request.url).origin;
  } catch {
    return false;
  }
  const origin = request.headers.get('origin');
  if (origin) return origin !== 'null' && origin === targetOrigin;
  const referer = request.headers.get('referer');
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    if (!referer) return true;
    try {
      return new URL(referer).origin === targetOrigin;
    } catch {
      return false;
    }
  }
  if (!referer) return false;
  try {
    return new URL(referer).origin === targetOrigin;
  } catch {
    return false;
  }
}

export class RequestBodyError extends Error {
  readonly status: 400 | 413;
  constructor(message: string, status: 400 | 413) {
    super(message);
    this.name = 'RequestBodyError';
    this.status = status;
  }
}

/** Reads the body with a streaming byte cap, including requests without Content-Length. */
export async function readBodyWithLimit(
  request: Request,
  maxBytes: number,
  tooLarge = 'Solicitação muito grande.',
): Promise<Uint8Array> {
  const declaredLength = request.headers.get('content-length');
  if (declaredLength && Number(declaredLength) > maxBytes)
    throw new RequestBodyError(tooLarge, 413);
  if (!request.body) throw new RequestBodyError('Corpo da solicitação ausente ou inválido.', 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new RequestBodyError(tooLarge, 413);
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof RequestBodyError) throw error;
    throw new RequestBodyError('Corpo da solicitação ausente ou inválido.', 400);
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Reads JSON with a streaming byte cap, including requests without Content-Length. */
export async function readJsonWithLimit(
  request: Request,
  maxBytes: number,
  tooLarge?: string,
): Promise<unknown> {
  let bytes: Uint8Array;
  try {
    bytes = await readBodyWithLimit(request, maxBytes, tooLarge);
  } catch (error) {
    if (error instanceof RequestBodyError && error.status === 400)
      throw new RequestBodyError('Corpo JSON ausente ou inválido.', 400);
    throw error;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new RequestBodyError('Corpo JSON ausente ou inválido.', 400);
  }
}
