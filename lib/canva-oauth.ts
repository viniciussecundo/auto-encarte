export const CANVA_OAUTH_SCOPES = [
  'design:content:read',
  'design:content:write',
  'design:meta:read',
  'asset:read',
] as const;
export const CANVA_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const TOKEN_ENDPOINT = 'https://api.canva.com/rest/v1/oauth/token';

export type CanvaTokenBundle = {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  scopes: string[];
};

export class CanvaOAuthError extends Error {
  readonly status?: number;
  readonly code: 'auth' | 'rate_limit' | 'timeout' | 'unavailable' | 'invalid_response';
  constructor(message: string, code: CanvaOAuthError['code'], status?: number) {
    super(message);
    this.name = 'CanvaOAuthError';
    this.status = status;
    this.code = code;
  }
}

export type CanvaOAuthStart = {
  authorizationUrl: string;
  state: string;
  codeVerifier: string;
  browserBinding: string;
  expiresAt: string;
};

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value: string) {
  const base64 =
    value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const result = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(result).set(bytes);
  return result;
}

function randomToken(size = 32) {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(size)));
}

async function sha256(value: string) {
  const encoded = new TextEncoder().encode(value);
  const input = new ArrayBuffer(encoded.byteLength);
  new Uint8Array(input).set(encoded);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', input));
}

async function keyFromSecret(secret: string) {
  let raw: Uint8Array;
  try {
    raw = base64UrlToBytes(secret.trim());
  } catch {
    throw new Error('CANVA_TOKEN_ENCRYPTION_KEY deve ser uma chave base64url de 32 bytes.');
  }
  if (raw.length !== 32)
    throw new Error('CANVA_TOKEN_ENCRYPTION_KEY deve conter exatamente 32 bytes.');
  return crypto.subtle.importKey('raw', toArrayBuffer(raw), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptCanvaSecret(value: string, secret: string, context: string) {
  const iv = toArrayBuffer(crypto.getRandomValues(new Uint8Array(12)));
  const key = await keyFromSecret(secret);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: toArrayBuffer(new TextEncoder().encode(context)) },
      key,
      toArrayBuffer(new TextEncoder().encode(value)),
    ),
  );
  return `v1.${bytesToBase64Url(new Uint8Array(iv))}.${bytesToBase64Url(encrypted)}`;
}

export async function decryptCanvaSecret(ciphertext: string, secret: string, context: string) {
  const [version, ivText, encryptedText, extra] = ciphertext.split('.');
  if (version !== 'v1' || !ivText || !encryptedText || extra)
    throw new Error('Formato de credencial Canva inválido.');
  const key = await keyFromSecret(secret);
  try {
    const clear = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(base64UrlToBytes(ivText)),
        additionalData: toArrayBuffer(new TextEncoder().encode(context)),
      },
      key,
      toArrayBuffer(base64UrlToBytes(encryptedText)),
    );
    return new TextDecoder().decode(clear);
  } catch {
    throw new Error(
      'Não foi possível decifrar a credencial Canva. Verifique a chave de criptografia.',
    );
  }
}

export async function beginCanvaOAuth(input: {
  clientId: string;
  /** Must be supplied from the fixed CANVA_REDIRECT_URI runtime configuration. */
  registeredRedirectUri: string;
  userId: string;
  scopes?: readonly string[];
  now?: number;
}): Promise<CanvaOAuthStart> {
  validateFixedCanvaRedirect(input.registeredRedirectUri, input.registeredRedirectUri);
  if (!input.userId.trim()) throw new Error('A identidade autenticada é obrigatória para OAuth.');
  const state = randomToken(32);
  const codeVerifier = randomToken(48);
  const browserBinding = randomToken(32);
  const codeChallenge = bytesToBase64Url(await sha256(codeVerifier));
  const expiresAt = new Date((input.now ?? Date.now()) + CANVA_OAUTH_STATE_TTL_MS).toISOString();
  const url = new URL('https://www.canva.com/api/oauth/authorize');
  url.search = new URLSearchParams({
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    scope: (input.scopes || CANVA_OAUTH_SCOPES).join(' '),
    response_type: 'code',
    client_id: input.clientId,
    state,
    redirect_uri: input.registeredRedirectUri,
  }).toString();
  return { authorizationUrl: url.toString(), state, codeVerifier, browserBinding, expiresAt };
}

export function validateFixedCanvaRedirect(redirectUri: string, registeredRedirectUri: string) {
  if (!redirectUri || redirectUri !== registeredRedirectUri)
    throw new Error('A URL de retorno OAuth deve coincidir exatamente com a URL registrada.');
  let parsed: URL;
  try {
    parsed = new URL(redirectUri);
  } catch {
    throw new Error('A URL de retorno OAuth não é válida.');
  }
  if (
    (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') ||
    parsed.username ||
    parsed.password ||
    parsed.hash
  )
    throw new Error(
      'A URL de retorno OAuth deve usar HTTPS e não pode conter credenciais ou fragmento.',
    );
}

export function canvaOAuthBindingCookie(value: string) {
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(value)) throw new Error('Vínculo de navegador inválido.');
  return `canva_oauth_binding=${value}; Path=/api/canva/oauth; Max-Age=600; HttpOnly; Secure; SameSite=Lax`;
}

export async function canvaOAuthStateHash(state: string) {
  return bytesToBase64Url(await sha256(state));
}

/** Salva somente hash do state e verificador PKCE cifrado, vinculado ao usuário autenticado. */
export async function saveCanvaOAuthTransaction(
  database: D1Database,
  input: {
    userEmail: string;
    userId: string;
    browserBinding: string;
    state: string;
    codeVerifier: string;
    /** Must be supplied from the fixed CANVA_REDIRECT_URI runtime configuration. */
    registeredRedirectUri: string;
    expiresAt: string;
    now?: number;
  },
  encryptionKey: string,
) {
  validateFixedCanvaRedirect(input.registeredRedirectUri, input.registeredRedirectUri);
  if (!input.userId.trim()) throw new Error('A identidade autenticada é obrigatória para OAuth.');
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(input.browserBinding))
    throw new Error('Vínculo de navegador inválido.');
  if (!input.state) throw new Error('State OAuth inválido.');
  const expiry = Date.parse(input.expiresAt);
  const now = input.now ?? Date.now();
  if (!Number.isFinite(expiry) || expiry <= now || expiry > now + CANVA_OAUTH_STATE_TTL_MS)
    throw new Error('O state OAuth possui validade inválida.');
  const userEmail = input.userEmail.trim().toLowerCase();
  const stateHash = await canvaOAuthStateHash(input.state);
  const browserBindingHash = await canvaOAuthStateHash(input.browserBinding);
  const verifierCiphertext = await encryptCanvaSecret(
    input.codeVerifier,
    encryptionKey,
    `canva-pkce:${userEmail}:${stateHash}`,
  );
  await database
    .prepare(
      `INSERT INTO canva_oauth_transactions
      (state_hash,user_email,user_id,browser_binding_hash,verifier_ciphertext,redirect_uri,expires_at,consumed_at)
      VALUES (?,?,?,?,?,?,?,NULL)`,
    )
    .bind(
      stateHash,
      userEmail,
      input.userId.trim(),
      browserBindingHash,
      verifierCiphertext,
      input.registeredRedirectUri,
      input.expiresAt,
    )
    .run();
}

/** Consome o state uma única vez e só para o mesmo usuário autenticado no Auto Encarte. */
export async function consumeCanvaOAuthTransaction(
  database: D1Database,
  input: {
    userEmail: string;
    userId: string;
    browserBinding: string;
    state: string;
    registeredRedirectUri: string;
    now?: number;
  },
  encryptionKey: string,
) {
  if (!input.userId.trim() || !input.browserBinding) return null;
  const userEmail = input.userEmail.trim().toLowerCase();
  const bindingHash = await canvaOAuthStateHash(input.browserBinding);
  const stateHash = await canvaOAuthStateHash(input.state);
  const registeredRedirectUri = input.registeredRedirectUri;
  const now = new Date(input.now ?? Date.now()).toISOString();
  const changed = await database
    .prepare(
      `UPDATE canva_oauth_transactions SET consumed_at=?
      WHERE state_hash=? AND user_email=? AND user_id=? AND browser_binding_hash=?
      AND redirect_uri=? AND expires_at>? AND consumed_at IS NULL`,
    )
    .bind(now, stateHash, userEmail, input.userId.trim(), bindingHash, registeredRedirectUri, now)
    .run();
  if (changed.meta.changes !== 1) return null;
  const row = await database
    .prepare(
      `SELECT verifier_ciphertext,redirect_uri,expires_at
      FROM canva_oauth_transactions WHERE state_hash=? AND user_email=? AND user_id=? AND browser_binding_hash=?`,
    )
    .bind(stateHash, userEmail, input.userId.trim(), bindingHash)
    .first<{ verifier_ciphertext: string; redirect_uri: string; expires_at: string }>();
  if (!row) return null;
  const codeVerifier = await decryptCanvaSecret(
    row.verifier_ciphertext,
    encryptionKey,
    `canva-pkce:${userEmail}:${stateHash}`,
  );
  return { codeVerifier, redirectUri: row.redirect_uri, expiresAt: row.expires_at };
}

export async function saveCanvaTokens(
  database: D1Database,
  userEmail: string,
  tokens: CanvaTokenBundle,
  encryptionKey: string,
) {
  const owner = userEmail.trim().toLowerCase();
  const tokensCiphertext = await encryptCanvaSecret(
    JSON.stringify(tokens),
    encryptionKey,
    `canva-tokens:${owner}`,
  );
  // Asset approvals and jobs belong to one Canva account. Never carry them to
  // a replacement connection, even when the Auto Encarte user stays the same.
  await database.batch([
    database.prepare('DELETE FROM canva_asset_links WHERE user_email=?').bind(owner),
    database.prepare('DELETE FROM canva_jobs WHERE user_email=?').bind(owner),
    database
      .prepare(
        `INSERT INTO canva_connections (user_email,tokens_ciphertext,scopes,expires_at,updated_at,refresh_lock,refresh_lock_until)
      VALUES (?,?,?,?,?,NULL,NULL) ON CONFLICT(user_email) DO UPDATE SET
      tokens_ciphertext=excluded.tokens_ciphertext,scopes=excluded.scopes,
      expires_at=excluded.expires_at,updated_at=excluded.updated_at,
      refresh_lock=NULL,refresh_lock_until=NULL`,
      )
      .bind(
        owner,
        tokensCiphertext,
        tokens.scopes.join(' '),
        tokens.expiresAt,
        new Date().toISOString(),
      ),
  ]);
}

export async function deleteCanvaConnection(database: D1Database, userEmail: string) {
  const owner = userEmail.trim().toLowerCase();
  await database.batch([
    database.prepare('DELETE FROM canva_asset_links WHERE user_email=?').bind(owner),
    database.prepare('DELETE FROM canva_jobs WHERE user_email=?').bind(owner),
    database.prepare('DELETE FROM canva_connections WHERE user_email=?').bind(owner),
  ]);
}

/** Backend-only disconnect helper. Local credentials are removed even if revocation is offline. */
export async function disconnectCanva(input: {
  database: D1Database;
  userEmail: string;
  encryptionKey: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}) {
  const tokens = await loadCanvaTokens(input.database, input.userEmail, input.encryptionKey);
  let revoked = false;
  try {
    if (tokens?.refreshToken) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), input.timeoutMs ?? 8_000);
      try {
        const response = await (input.fetchImpl || fetch)(
          'https://api.canva.com/rest/v1/oauth/revoke',
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${btoa(`${input.clientId}:${input.clientSecret}`)}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({ token: tokens.refreshToken }).toString(),
            signal: controller.signal,
          },
        );
        revoked = response.ok;
      } catch {
        revoked = false;
      } finally {
        clearTimeout(timeout);
      }
    }
  } finally {
    await deleteCanvaConnection(input.database, input.userEmail);
  }
  return { revoked, disconnected: true };
}

async function saveRefreshedCanvaTokens(
  database: D1Database,
  userEmail: string,
  tokens: CanvaTokenBundle,
  encryptionKey: string,
  lock: string,
) {
  const owner = userEmail.trim().toLowerCase();
  const tokensCiphertext = await encryptCanvaSecret(
    JSON.stringify(tokens),
    encryptionKey,
    `canva-tokens:${owner}`,
  );
  const result = await database
    .prepare(
      `UPDATE canva_connections SET tokens_ciphertext=?,scopes=?,expires_at=?,updated_at=?,refresh_lock=NULL,refresh_lock_until=NULL
      WHERE user_email=? AND refresh_lock=?`,
    )
    .bind(
      tokensCiphertext,
      tokens.scopes.join(' '),
      tokens.expiresAt,
      new Date().toISOString(),
      owner,
      lock,
    )
    .run();
  if (result.meta.changes !== 1) throw new Error('A autorização Canva mudou durante a renovação.');
}

export async function loadCanvaTokens(
  database: D1Database,
  userEmail: string,
  encryptionKey: string,
): Promise<CanvaTokenBundle | null> {
  const owner = userEmail.trim().toLowerCase();
  const row = await database
    .prepare('SELECT tokens_ciphertext FROM canva_connections WHERE user_email=?')
    .bind(owner)
    .first<{ tokens_ciphertext: string }>();
  if (!row) return null;
  const value: unknown = JSON.parse(
    await decryptCanvaSecret(row.tokens_ciphertext, encryptionKey, `canva-tokens:${owner}`),
  );
  if (
    !value ||
    typeof value !== 'object' ||
    typeof (value as CanvaTokenBundle).accessToken !== 'string' ||
    !(value as CanvaTokenBundle).accessToken ||
    typeof (value as CanvaTokenBundle).refreshToken !== 'string' ||
    !(value as CanvaTokenBundle).refreshToken ||
    typeof (value as CanvaTokenBundle).expiresAt !== 'string' ||
    !Number.isFinite(Date.parse((value as CanvaTokenBundle).expiresAt)) ||
    !Array.isArray((value as CanvaTokenBundle).scopes) ||
    !(value as CanvaTokenBundle).scopes.every((scope) => typeof scope === 'string')
  )
    throw new Error('A conexão Canva armazenada está incompleta ou inválida.');
  return value as CanvaTokenBundle;
}

async function requestOAuthToken(
  form: URLSearchParams,
  clientId: string,
  clientSecret: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  fallbackScopes: string[],
): Promise<CanvaTokenBundle> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: controller.signal,
    });
    if (!response.ok) {
      const code = [400, 401, 403].includes(response.status)
        ? 'auth'
        : response.status === 429
          ? 'rate_limit'
          : response.status >= 500
            ? 'unavailable'
            : 'invalid_response';
      throw new CanvaOAuthError(
        `Canva OAuth token endpoint recusou a solicitação (HTTP ${response.status}).`,
        code,
        response.status,
      );
    }
    let result: {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
    try {
      result = (await response.json()) as typeof result;
    } catch {
      throw new CanvaOAuthError('A Canva retornou JSON OAuth inválido.', 'invalid_response');
    }
    if (
      typeof result.access_token !== 'string' ||
      !result.access_token ||
      typeof result.refresh_token !== 'string' ||
      !result.refresh_token ||
      typeof result.expires_in !== 'number' ||
      !Number.isFinite(result.expires_in) ||
      result.expires_in <= 0 ||
      (result.scope !== undefined && typeof result.scope !== 'string')
    )
      throw new CanvaOAuthError(
        'A resposta OAuth da Canva não contém os tokens esperados.',
        'invalid_response',
      );
    return {
      accessToken: result.access_token,
      refreshToken: result.refresh_token,
      expiresAt: new Date(Date.now() + Number(result.expires_in) * 1000).toISOString(),
      scopes: result.scope ? result.scope.split(/\s+/).filter(Boolean) : fallbackScopes,
    };
  } catch (error) {
    if (error instanceof CanvaOAuthError) throw error;
    if (controller.signal.aborted)
      throw new CanvaOAuthError('A solicitação OAuth à Canva excedeu o tempo limite.', 'timeout');
    throw new CanvaOAuthError('A Canva está indisponível para concluir OAuth.', 'unavailable');
  } finally {
    clearTimeout(timeout);
  }
}

export async function exchangeCanvaAuthorizationCode(input: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  requestedScopes?: string[];
}) {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: input.code,
    code_verifier: input.codeVerifier,
    redirect_uri: input.redirectUri,
  });
  return requestOAuthToken(
    form,
    input.clientId,
    input.clientSecret,
    input.fetchImpl || fetch,
    input.timeoutMs || 8_000,
    input.requestedScopes || [...CANVA_OAUTH_SCOPES],
  );
}

export async function refreshCanvaTokens(input: {
  refreshToken: string;
  previousScopes: string[];
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}) {
  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: input.refreshToken,
    scope: input.previousScopes.join(' '),
  });
  return requestOAuthToken(
    form,
    input.clientId,
    input.clientSecret,
    input.fetchImpl || fetch,
    input.timeoutMs || 8_000,
    input.previousScopes,
  );
}

export async function getCanvaAccessToken(input: {
  database: D1Database;
  userEmail: string;
  encryptionKey: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  beforeRefresh?: () => Promise<void>;
  now?: number;
}) {
  const owner = input.userEmail.trim().toLowerCase();
  const tokens = await loadCanvaTokens(input.database, owner, input.encryptionKey);
  if (!tokens) throw new Error('Conecte uma conta Canva para continuar.');
  const missingScopes = CANVA_OAUTH_SCOPES.filter((scope) => !tokens.scopes.includes(scope));
  if (missingScopes.length)
    throw new Error(
      `A conta Canva não autorizou os escopos necessários: ${missingScopes.join(', ')}.`,
    );
  if (Date.parse(tokens.expiresAt) > (input.now ?? Date.now()) + 60_000) return tokens.accessToken;
  if (!tokens.refreshToken)
    throw new Error('A autorização Canva expirou. Conecte a conta novamente.');
  const lock = crypto.randomUUID();
  const now = input.now ?? Date.now();
  const acquired = await input.database
    .prepare(
      `UPDATE canva_connections SET refresh_lock=?,refresh_lock_until=?
      WHERE user_email=? AND (refresh_lock IS NULL OR refresh_lock_until<?)`,
    )
    .bind(lock, Date.now() + 15_000, owner, Date.now())
    .run();
  if (acquired.meta.changes !== 1) {
    // Outra requisição no Worker está renovando o refresh token rotativo. Aguarda a gravação cifrada.
    const deadline = Date.now() + 3_000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const current = await loadCanvaTokens(input.database, owner, input.encryptionKey);
      if (current && Date.parse(current.expiresAt) > now + 60_000) return current.accessToken;
    }
    throw new Error('A renovação Canva está em andamento. Tente novamente em instantes.');
  }
  try {
    const latest = await loadCanvaTokens(input.database, owner, input.encryptionKey);
    if (!latest) throw new Error('A conexão Canva foi removida.');
    if (Date.parse(latest.expiresAt) > now + 60_000) return latest.accessToken;
    if (!latest.refreshToken)
      throw new Error('A autorização Canva expirou. Conecte a conta novamente.');
    await input.beforeRefresh?.();
    let refreshed: CanvaTokenBundle;
    try {
      refreshed = await refreshCanvaTokens({
        refreshToken: latest.refreshToken,
        previousScopes: latest.scopes,
        clientId: input.clientId,
        clientSecret: input.clientSecret,
        fetchImpl: input.fetchImpl,
      });
    } catch (error) {
      if (error instanceof CanvaOAuthError && [400, 401, 403].includes(error.status || 0))
        await deleteCanvaConnection(input.database, owner);
      throw error;
    }
    await saveRefreshedCanvaTokens(input.database, owner, refreshed, input.encryptionKey, lock);
    return refreshed.accessToken;
  } finally {
    await input.database
      .prepare(
        `UPDATE canva_connections SET refresh_lock=NULL,refresh_lock_until=NULL
        WHERE user_email=? AND refresh_lock=?`,
      )
      .bind(owner, lock)
      .run();
  }
}
