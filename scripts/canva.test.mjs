import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import {
  buildCanvaAutofillPayload,
  CanvaIntegrationError,
  canvaIsConfigured,
  createCanvaProvider,
  expectedCanvaDataset,
  validateCanvaDataset,
} from '../lib/canva.ts';
import {
  beginCanvaOAuth,
  canvaOAuthBindingCookie,
  consumeCanvaOAuthTransaction,
  deleteCanvaConnection,
  decryptCanvaSecret,
  disconnectCanva,
  getCanvaAccessToken,
  loadCanvaTokens,
  saveCanvaOAuthTransaction,
  saveCanvaTokens,
  validateFixedCanvaRedirect,
} from '../lib/canva-oauth.ts';
import { CanvaQuotaExceededError, reserveCanvaCall } from '../lib/canva-usage.ts';
import {
  isSameOriginRequest,
  readJsonWithLimit,
  RequestBodyError,
} from '../lib/request-security.ts';

const fakeProducts = Array.from({ length: 4 }, (_, index) => {
  const n = String(index + 1).padStart(2, '0');
  const image = { id: `local-image-${n}`, name: `produto-${n}.png`, width: 600, height: 600 };
  return {
    id: `fake-product-${n}`,
    name: `Produto Fictício ${n}`,
    brand: 'Marca de Teste',
    pack: index === 0 ? '500 g' : '1 unidade',
    unit: index === 1 ? 'KG' : 'CADA',
    aliases: [],
    assets: [image],
    version: 1,
    image,
  };
});
const offers = fakeProducts.map((product, index) => ({
  id: `offer-${index + 1}`,
  original: `${product.name} - 10,0${index + 1}`,
  description: product.name,
  cents: [1290, 659, 7890, 2500][index],
  unit: index === 1 ? 'KG' : 'CADA',
  assets: [product.image],
  productId: product.id,
  confirmed: true,
}));
const links = fakeProducts.map((product, index) => ({
  userEmail: 'owner@example.test',
  productId: product.id,
  localAssetId: product.image.id,
  canvaAssetId: `canva-image-${index + 1}`,
  approvedAt: '2026-10-17T00:00:00.000Z',
}));
const products = fakeProducts.map((p) =>
  Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'image')),
);
const dataset = expectedCanvaDataset(4);

test('mapeia quatro ofertas confirmadas para nomes, centavos, KG/CADA e assets Canva aprovados', () => {
  const payload = buildCanvaAutofillPayload({
    designId: 'design-test-4',
    title: 'POC fictícia',
    offers,
    products,
    dataset,
    approvedAssets: links,
    userEmail: 'OWNER@example.test',
  });
  assert.equal(payload.type, 'create_from_design');
  assert.equal(Object.keys(payload.data).length, 20);
  assert.equal(payload.data.produto_01_preco_inteiro.text, '12');
  assert.equal(payload.data.produto_01_preco_centavos.text, ',90');
  assert.equal(payload.data.produto_02_preco_inteiro.text, '6');
  assert.equal(payload.data.produto_02_preco_centavos.text, ',59');
  assert.equal(payload.data.produto_02_unidade.text, 'KG');
  assert.equal(payload.data.produto_01_unidade.text, 'CADA');
  assert.equal(payload.data.produto_04_imagem.asset_id, 'canva-image-4');
  assert.equal(payload.data.produto_01_nome.text, 'Produto Fictício 01');
});

test('rejeita oferta não confirmada, sem produto cadastrado, preço ou unidade inválida', () => {
  const build = (overrides = {}, offerIndex = 0) =>
    buildCanvaAutofillPayload({
      designId: 'design-test-4',
      title: 'POC',
      offers: offers.map((offer, index) =>
        index === offerIndex ? { ...offer, ...overrides } : offer,
      ),
      products,
      dataset,
      approvedAssets: links,
      userEmail: 'owner@example.test',
    });
  assert.throws(() => build({ confirmed: false }), /ainda não foi confirmada/);
  assert.throws(() => build({ productId: undefined }), /ainda não foi confirmada/);
  assert.throws(() => build({ cents: null }), /preço válido/);
  assert.throws(() => build({ unit: 'MEIA-UNIDADE' }), /unidade KG ou CADA/);
});

test('bloqueia imagem ausente, asset Canva não aprovado e imagem local de outro produto', () => {
  const build = (overrides = {}, approvedAssets = links) =>
    buildCanvaAutofillPayload({
      designId: 'design-test-4',
      title: 'POC',
      offers: offers.map((offer, i) => (i ? offer : { ...offer, ...overrides })),
      products,
      dataset,
      approvedAssets,
      userEmail: 'owner@example.test',
    });
  assert.throws(() => build({ assets: [] }), /não tem imagem selecionada/);
  assert.throws(
    () => build({ assets: [{ id: 'other-image', name: 'other.png', width: 20, height: 20 }] }),
    /não pertence ao produto/,
  );
  assert.throws(() => build({}, []), /asset Canva aprovado/);
  assert.throws(
    () =>
      buildCanvaAutofillPayload({
        designId: 'design-test-4',
        title: 'POC',
        offers,
        products,
        dataset,
        approvedAssets: links,
        userEmail: 'other@example.test',
      }),
    /asset Canva aprovado/,
  );
});

test('confere campos faltantes, renomeados e com tipo errado; escala até 24 produtos', () => {
  assert.throws(
    () => validateCanvaDataset({ ...dataset, produto_02_preco_inteiro: undefined }, 4),
    /campos ausentes/,
  );
  const renamed = { ...dataset, produto_01_nome_novo: dataset.produto_01_nome };
  delete renamed.produto_01_nome;
  assert.throws(() => validateCanvaDataset(renamed, 4), /renomeados/);
  assert.throws(
    () => validateCanvaDataset({ ...dataset, produto_01_imagem: { type: 'text' } }, 4),
    /tipos incompatíveis/,
  );
  assert.equal(Object.keys(expectedCanvaDataset(24)).length, 120);
  assert.throws(() => expectedCanvaDataset(25), /1 a 24/);
  assert.throws(() => validateCanvaDataset(dataset, 5), /comporta 4 produtos/);
});

test('página incompleta usa modelo maior e deixa os espaços restantes em branco', () => {
  const payload = buildCanvaAutofillPayload({
    designId: 'design-test-24',
    title: 'Última página',
    offers: offers.slice(0, 2),
    products,
    dataset: expectedCanvaDataset(24),
    approvedAssets: links,
    userEmail: 'owner@example.test',
  });
  assert.equal(payload.data.produto_02_preco_inteiro.text, '6');
  assert.equal(payload.data.produto_03_nome.text, ' ');
  assert.equal(payload.data.produto_24_preco_centavos.text, ' ');
  assert.equal(payload.data.produto_03_imagem, undefined);
  assert.equal(Object.keys(payload.data).length, 2 * 5 + 22 * 4);
});

test('preço acima de mil mantém o separador de milhar', () => {
  const payload = buildCanvaAutofillPayload({
    designId: 'design-test-4',
    title: 'Milhar',
    offers: offers.map((offer, index) => (index ? offer : { ...offer, cents: 123456 })),
    products,
    dataset,
    approvedAssets: links,
    userEmail: 'owner@example.test',
  });
  assert.equal(payload.data.produto_01_preco_inteiro.text, '1.234');
  assert.equal(payload.data.produto_01_preco_centavos.text, ',56');
});

test('descrições longas são mantidas sem truncamento, acima do limite são recusadas', () => {
  const longName = 'A'.repeat(480);
  const longOffers = offers.map((offer, index) =>
    index ? offer : { ...offer, description: longName },
  );
  const payload = buildCanvaAutofillPayload({
    designId: 'design-test-4',
    title: 'POC',
    offers: longOffers,
    products,
    dataset,
    approvedAssets: links,
    userEmail: 'owner@example.test',
  });
  assert.equal(payload.data.produto_01_nome.text, longName);
  assert.throws(
    () =>
      buildCanvaAutofillPayload({
        designId: 'design-test-4',
        title: 'POC',
        offers: longOffers.map((offer, i) =>
          i ? offer : { ...offer, description: 'A'.repeat(501) },
        ),
        products,
        dataset,
        approvedAssets: links,
        userEmail: 'owner@example.test',
      }),
    /500 caracteres/,
  );
});

test('consultas de dataset, criação e polling usam rotas oficiais e somente create_from_design', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith('/dataset')) return Response.json({ dataset });
    if (String(url).endsWith('/autofills') && init.method === 'POST')
      return Response.json({ job: { id: 'fake-job-1', status: 'in_progress' } });
    if (String(url).endsWith('/autofills/fake-job-1'))
      return Response.json({
        job: { id: 'fake-job-1', status: 'success', result: { design: { id: 'new-design' } } },
      });
    throw new Error('Unexpected Canva route');
  };
  const provider = createCanvaProvider({ fetchImpl });
  const found = await provider.getDesignDataset('simulated-access-token', 'source-design');
  assert.deepEqual(found, dataset);
  const payload = buildCanvaAutofillPayload({
    designId: 'source-design',
    title: 'POC',
    offers,
    products,
    dataset: found,
    approvedAssets: links,
    userEmail: 'owner@example.test',
  });
  const started = await provider.createFromDesign('simulated-access-token', payload);
  const completed = await provider.getAutofillJob('simulated-access-token', started.job.id);
  assert.equal(completed.job.status, 'success');
  assert.equal(JSON.parse(calls[1].init.body).type, 'create_from_design');
  assert.ok(calls.every(({ url }) => !url.includes('update_design')));
  assert.ok(
    calls.every(({ init }) => init.headers.Authorization === 'Bearer simulated-access-token'),
  );
  await assert.rejects(
    provider.createFromDesign('fake-token', { ...payload, type: 'update_design' }),
    CanvaIntegrationError,
  );
});

test('valida estritamente respostas de criação, polling, dataset e assets', async () => {
  const responses = [
    { target: 'create', body: {} },
    { target: 'create', body: { job: { id: 'j1', status: 'working' } } },
    { target: 'poll', body: { job: { id: 'job-alheio', status: 'success' } } },
    { target: 'dataset', body: { dataset: { x: { type: 'chart' } } } },
    { target: 'asset', body: { asset: { id: 'a', type: 12 } } },
  ];
  for (const response of responses) {
    const provider = createCanvaProvider({ fetchImpl: async () => Response.json(response.body) });
    if (response.target === 'create')
      await assert.rejects(
        provider.createFromDesign('token', {
          type: 'create_from_design',
          design_id: 'd',
          title: 't',
          data: {},
        }),
        (error) => error.code === 'invalid_response',
      );
    if (response.target === 'poll')
      await assert.rejects(
        provider.getAutofillJob('token', 'expected-job'),
        (e) => e.code === 'invalid_response',
      );
    if (response.target === 'dataset')
      await assert.rejects(
        provider.getDesignDataset('token', 'd'),
        (e) => e.code === 'invalid_response',
      );
    if (response.target === 'asset')
      await assert.rejects(
        provider.getImageAsset('token', 'a'),
        (e) => e.code === 'invalid_response',
      );
  }
});

test('proteção CSRF aceita origem igual, rejeita origem diferente e exige origem em mutações', () => {
  const request = (method, headers = {}) =>
    new Request('https://auto.test/api/canva/autofill', { method, headers });
  assert.equal(isSameOriginRequest(request('POST', { origin: 'https://auto.test' })), true);
  assert.equal(isSameOriginRequest(request('POST', { origin: 'https://attacker.test' })), false);
  assert.equal(isSameOriginRequest(request('POST')), false);
  assert.equal(isSameOriginRequest(request('POST', { referer: 'https://auto.test/studio' })), true);
  assert.equal(
    isSameOriginRequest(request('POST', { referer: 'https://attacker.test/form' })),
    false,
  );
  assert.equal(isSameOriginRequest(request('GET')), true);
  assert.equal(
    isSameOriginRequest(request('GET', { referer: 'https://attacker.test/page' })),
    false,
  );
  assert.equal(isSameOriginRequest(request('GET', { referer: 'https://auto.test/studio' })), true);
});

test('limite de corpo JSON também vale sem Content-Length e JSON inválido falha como 400', async () => {
  const request = (body) =>
    new Request('https://auto.test/api/canva/autofill', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
  assert.deepEqual(await readJsonWithLimit(request('{"ok":true}'), 20), { ok: true });
  await assert.rejects(
    readJsonWithLimit(request('{"long":"' + 'x'.repeat(100) + '"}'), 20),
    (e) => e instanceof RequestBodyError && e.status === 413,
  );
  await assert.rejects(
    readJsonWithLimit(request('{'), 20),
    (e) => e instanceof RequestBodyError && e.status === 400,
  );
});

test('cotas internas por usuário e globais não excedem limites sob concorrência', async () => {
  const { database, d1 } = makeDb();
  const now = new Date('2026-10-17T12:00:00.000Z');
  try {
    const perUser = await Promise.allSettled(
      Array.from({ length: 40 }, () => reserveCanvaCall(d1, 'limit@example.test', 'create', now)),
    );
    assert.equal(perUser.filter((result) => result.status === 'fulfilled').length, 25);
    assert.ok(
      perUser
        .filter((result) => result.status === 'rejected')
        .every((result) => result.reason instanceof CanvaQuotaExceededError),
    );
    const nextDay = new Date('2026-10-18T12:00:00.000Z');
    const global = await Promise.allSettled(
      Array.from({ length: 520 }, (_, i) =>
        reserveCanvaCall(d1, `global-${i}@example.test`, 'create', nextDay),
      ),
    );
    assert.equal(global.filter((result) => result.status === 'fulfilled').length, 500);
    assert.equal(
      database
        .prepare(
          "SELECT COUNT(*) count FROM canva_usage WHERE period='2026-10-18' AND scope='global' AND operation='create'",
        )
        .get().count,
      500,
    );
  } finally {
    database.close();
  }
});

test('falhas simuladas de autenticação, permissão, limite e resposta inválida são classificadas', async () => {
  for (const [status, code] of [
    [401, 'auth'],
    [403, 'forbidden'],
    [429, 'rate_limit'],
    [500, 'unavailable'],
  ]) {
    const provider = createCanvaProvider({
      fetchImpl: async () =>
        new Response('', { status, headers: status === 429 ? { 'retry-after': '17' } : {} }),
    });
    await assert.rejects(
      provider.getDesignDataset('token', 'design'),
      (error) =>
        error instanceof CanvaIntegrationError &&
        error.code === code &&
        (status !== 429 || error.retryAfterSeconds === 17),
    );
  }
  const malformed = createCanvaProvider({
    fetchImpl: async () => Response.json({ dataset: { bad_field: { type: 'chart' } } }),
  });
  await assert.rejects(malformed.getDesignDataset('token', 'design'), /resposta inválida/);
  const badJson = createCanvaProvider({
    fetchImpl: async () => new Response('{', { status: 200 }),
  });
  await assert.rejects(badJson.getDesignDataset('token', 'design'), /resposta inválida/);
});

test('a integração fica desligada por padrão e só habilita com a configuração completa', () => {
  assert.equal(canvaIsConfigured({}), false);
  assert.equal(canvaIsConfigured({ CANVA_ENABLED: 'true', CANVA_CLIENT_ID: 'id' }), false);
  assert.equal(
    canvaIsConfigured({
      CANVA_ENABLED: 'true',
      CANVA_CLIENT_ID: 'fake-client',
      CANVA_CLIENT_SECRET: 'fake-secret',
      CANVA_REDIRECT_URI: 'https://example.test/callback',
      CANVA_TOKEN_ENCRYPTION_KEY: encryptionKey(),
    }),
    true,
  );
});

test('401 invalida e remove a conexão local sem expor credenciais', async () => {
  const { database, d1 } = makeDb();
  const key = encryptionKey();
  try {
    await saveCanvaTokens(
      d1,
      'expired@example.test',
      {
        accessToken: 'expired-token',
        refreshToken: 'expired-refresh',
        expiresAt: '2026-10-17T00:00:00.000Z',
        scopes: [],
      },
      key,
    );
    const provider = createCanvaProvider({
      fetchImpl: async () => new Response('', { status: 401 }),
      onUnauthorized: async () => deleteCanvaConnection(d1, 'expired@example.test'),
    });
    await assert.rejects(
      provider.getDesignDataset('expired-token', 'design'),
      (error) => error.code === 'auth',
    );
    assert.equal(database.prepare('SELECT COUNT(*) count FROM canva_connections').get().count, 0);
  } finally {
    database.close();
  }
});

test('timeout e indisponibilidade de rede não disparam chamadas adicionais', async () => {
  let calls = 0;
  const timeoutProvider = createCanvaProvider({
    timeoutMs: 5,
    fetchImpl: (_url, init) => {
      calls++;
      return new Promise((_resolve, reject) =>
        init.signal.addEventListener('abort', () => reject(new Error('aborted'))),
      );
    },
  });
  await assert.rejects(
    timeoutProvider.getDesignDataset('token', 'design'),
    (error) => error.code === 'timeout',
  );
  const networkProvider = createCanvaProvider({
    fetchImpl: async () => {
      calls++;
      throw new Error('network unavailable');
    },
  });
  await assert.rejects(
    networkProvider.getDesignDataset('token', 'design'),
    (error) => error.code === 'unavailable',
  );
  assert.equal(calls, 2);
});

function makeDb() {
  const database = new DatabaseSync(':memory:');
  const migrations = [
    '0000_glamorous_wild_pack.sql',
    '0001_indexed_columns.sql',
    '0002_mighty_supernaut.sql',
    '0003_canva_autofill.sql',
    '0004_canva_asset_link_unique.sql',
    '0005_canva_refresh_lock.sql',
    '0006_canva_usage_limits.sql',
    '0007_canva_oauth_browser_binding.sql',
  ];
  for (const migration of migrations) {
    const sql = readFileSync(new URL(`../drizzle/${migration}`, import.meta.url), 'utf8');
    for (const statement of sql
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean))
      database.exec(statement);
  }
  const d1 = {
    prepare(sql) {
      let values = [];
      const stmt = {
        bind(...args) {
          values = args;
          return stmt;
        },
        async run() {
          const result = database.prepare(sql).run(...values);
          return { success: true, meta: { changes: Number(result.changes) } };
        },
        async first() {
          return database.prepare(sql).get(...values) ?? null;
        },
      };
      return stmt;
    },
    async batch(statements) {
      database.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { database, d1 };
}

function encryptionKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

test('OAuth usa PKCE, state único com validade e exige o mesmo usuário autenticado', async () => {
  const { database, d1 } = makeDb();
  const key = encryptionKey();
  const now = Date.UTC(2026, 9, 17, 12);
  const redirectUri = 'https://auto.test/api/canva/oauth/callback';
  try {
    const start = await beginCanvaOAuth({
      clientId: 'fake-client-id',
      registeredRedirectUri: redirectUri,
      userId: 'chatgpt-user-id-1',
      now,
    });
    const url = new URL(start.authorizationUrl);
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(url.searchParams.get('response_type'), 'code');
    assert.ok(url.searchParams.get('code_challenge'));
    assert.match(canvaOAuthBindingCookie(start.browserBinding), /HttpOnly; Secure; SameSite=Lax/);
    assert.throws(() => canvaOAuthBindingCookie('x'), /inválido/);
    assert.throws(
      () => validateFixedCanvaRedirect(redirectUri, 'https://evil.test/callback'),
      /coincidir exatamente/,
    );
    await saveCanvaOAuthTransaction(
      d1,
      {
        userEmail: 'Owner@example.test',
        userId: 'chatgpt-user-id-1',
        browserBinding: start.browserBinding,
        state: start.state,
        codeVerifier: start.codeVerifier,
        registeredRedirectUri: redirectUri,
        expiresAt: start.expiresAt,
        now,
      },
      key,
    );
    const row = database
      .prepare('SELECT state_hash,verifier_ciphertext,user_email FROM canva_oauth_transactions')
      .get();
    assert.equal(row.user_email, 'owner@example.test');
    assert.ok(!row.verifier_ciphertext.includes(start.codeVerifier));
    assert.equal(
      await consumeCanvaOAuthTransaction(
        d1,
        {
          userEmail: 'attacker@example.test',
          userId: 'attacker-id',
          browserBinding: start.browserBinding,
          state: start.state,
          registeredRedirectUri: redirectUri,
          now,
        },
        key,
      ),
      null,
    );
    assert.equal(
      await consumeCanvaOAuthTransaction(
        d1,
        {
          userEmail: 'owner@example.test',
          userId: 'different-user-id',
          browserBinding: start.browserBinding,
          state: start.state,
          registeredRedirectUri: redirectUri,
          now,
        },
        key,
      ),
      null,
    );
    assert.equal(
      await consumeCanvaOAuthTransaction(
        d1,
        {
          userEmail: 'owner@example.test',
          userId: 'chatgpt-user-id-1',
          browserBinding: 'wrong-browser-binding',
          state: start.state,
          registeredRedirectUri: redirectUri,
          now,
        },
        key,
      ),
      null,
    );
    assert.equal(
      await consumeCanvaOAuthTransaction(
        d1,
        {
          userEmail: 'owner@example.test',
          userId: 'chatgpt-user-id-1',
          browserBinding: start.browserBinding,
          state: 'invalid-state',
          registeredRedirectUri: redirectUri,
          now,
        },
        key,
      ),
      null,
    );
    assert.equal(
      await consumeCanvaOAuthTransaction(
        d1,
        {
          userEmail: 'owner@example.test',
          userId: 'chatgpt-user-id-1',
          browserBinding: start.browserBinding,
          state: start.state,
          registeredRedirectUri: redirectUri,
          now: now + 11 * 60_000,
        },
        key,
      ),
      null,
    );
    const consumed = await consumeCanvaOAuthTransaction(
      d1,
      {
        userEmail: 'owner@example.test',
        userId: 'chatgpt-user-id-1',
        browserBinding: start.browserBinding,
        state: start.state,
        registeredRedirectUri: redirectUri,
        now,
      },
      key,
    );
    assert.equal(consumed.codeVerifier, start.codeVerifier);
    assert.equal(
      await consumeCanvaOAuthTransaction(
        d1,
        {
          userEmail: 'owner@example.test',
          userId: 'chatgpt-user-id-1',
          browserBinding: start.browserBinding,
          state: start.state,
          registeredRedirectUri: redirectUri,
          now,
        },
        key,
      ),
      null,
    );
  } finally {
    database.close();
  }
});

test('desconexão revoga a linhagem e apaga tokens, jobs e vínculos; falha remota ainda limpa local', async () => {
  const { database, d1 } = makeDb();
  const key = encryptionKey();
  try {
    await saveCanvaTokens(
      d1,
      'disconnect@example.test',
      {
        accessToken: 'fake-access',
        refreshToken: 'fake-refresh',
        expiresAt: '2027-01-01T00:00:00.000Z',
        scopes: [],
      },
      key,
    );
    database
      .prepare('INSERT INTO canva_asset_links VALUES(?,?,?,?,?)')
      .run('disconnect@example.test', 'p', 'img', 'asset', 'now');
    database
      .prepare('INSERT INTO canva_jobs VALUES(?,?,?,?)')
      .run('j', 'disconnect@example.test', 'design', 'now');
    await saveCanvaTokens(
      d1,
      'disconnect@example.test',
      {
        accessToken: 'replacement-access',
        refreshToken: 'replacement-refresh',
        expiresAt: '2027-01-01T00:00:00.000Z',
        scopes: [],
      },
      key,
    );
    assert.equal(database.prepare('SELECT COUNT(*) count FROM canva_asset_links').get().count, 0);
    assert.equal(database.prepare('SELECT COUNT(*) count FROM canva_jobs').get().count, 0);
    database
      .prepare('INSERT INTO canva_asset_links VALUES(?,?,?,?,?)')
      .run('disconnect@example.test', 'p', 'img', 'asset', 'now');
    database
      .prepare('INSERT INTO canva_jobs VALUES(?,?,?,?)')
      .run('j', 'disconnect@example.test', 'design', 'now');
    let called = 0;
    const result = await disconnectCanva({
      database: d1,
      userEmail: 'disconnect@example.test',
      encryptionKey: key,
      clientId: 'client-id',
      clientSecret: 'client-secret',
      fetchImpl: async (url, init) => {
        called++;
        assert.equal(String(url), 'https://api.canva.com/rest/v1/oauth/revoke');
        assert.equal(new URLSearchParams(init.body).get('token'), 'replacement-refresh');
        return Response.json({});
      },
    });
    assert.deepEqual(result, { revoked: true, disconnected: true });
    assert.equal(called, 1);
    assert.equal(database.prepare('SELECT COUNT(*) count FROM canva_connections').get().count, 0);
    assert.equal(database.prepare('SELECT COUNT(*) count FROM canva_asset_links').get().count, 0);
    assert.equal(database.prepare('SELECT COUNT(*) count FROM canva_jobs').get().count, 0);
    await saveCanvaTokens(
      d1,
      'disconnect@example.test',
      {
        accessToken: 'offline-access',
        refreshToken: 'offline-refresh',
        expiresAt: '2027-01-01T00:00:00.000Z',
        scopes: [],
      },
      key,
    );
    const offline = await disconnectCanva({
      database: d1,
      userEmail: 'disconnect@example.test',
      encryptionKey: key,
      clientId: 'client-id',
      clientSecret: 'client-secret',
      fetchImpl: async () => {
        throw new Error('mock network unavailable');
      },
    });
    assert.deepEqual(offline, { revoked: false, disconnected: true });
    assert.equal(database.prepare('SELECT COUNT(*) count FROM canva_connections').get().count, 0);
  } finally {
    database.close();
  }
});

test('refresh token revogado apaga a conexão local e retorna erro controlado', async () => {
  const { database, d1 } = makeDb();
  const key = encryptionKey();
  try {
    await saveCanvaTokens(
      d1,
      'revoked@example.test',
      {
        accessToken: 'expired',
        refreshToken: 'revoked-refresh',
        expiresAt: '2020-01-01T00:00:00.000Z',
        scopes: ['design:content:read', 'design:content:write', 'design:meta:read', 'asset:read'],
      },
      key,
    );
    await assert.rejects(
      getCanvaAccessToken({
        database: d1,
        userEmail: 'revoked@example.test',
        encryptionKey: key,
        clientId: 'test-client',
        clientSecret: 'test-secret',
        fetchImpl: async () =>
          new Response(JSON.stringify({ code: 'invalid_grant' }), { status: 400 }),
      }),
    );
    assert.equal(database.prepare('SELECT COUNT(*) count FROM canva_connections').get().count, 0);
  } finally {
    database.close();
  }
});

test('tokens são cifrados em repouso, vinculados por e-mail e renovam por refresh token simulado', async () => {
  const { database, d1 } = makeDb();
  const key = encryptionKey();
  try {
    await saveCanvaTokens(
      d1,
      'Owner@example.test',
      {
        accessToken: 'access-secret-fake',
        refreshToken: 'refresh-secret-fake',
        expiresAt: '2026-10-17T00:01:00.000Z',
        scopes: ['design:content:read', 'design:content:write', 'design:meta:read', 'asset:read'],
      },
      key,
    );
    const row = database
      .prepare('SELECT user_email,tokens_ciphertext FROM canva_connections')
      .get();
    assert.equal(row.user_email, 'owner@example.test');
    assert.ok(!row.tokens_ciphertext.includes('access-secret-fake'));
    assert.ok(!row.tokens_ciphertext.includes('refresh-secret-fake'));
    assert.equal(
      (await loadCanvaTokens(d1, 'owner@example.test', key)).refreshToken,
      'refresh-secret-fake',
    );
    await assert.rejects(
      decryptCanvaSecret(row.tokens_ciphertext, encryptionKey(), 'canva-tokens:owner@example.test'),
      /Verifique a chave/,
    );

    let captured;
    const token = await getCanvaAccessToken({
      database: d1,
      userEmail: 'owner@example.test',
      encryptionKey: key,
      clientId: 'fake-id',
      clientSecret: 'fake-secret',
      now: Date.UTC(2026, 9, 17, 0, 2),
      fetchImpl: async (url, init) => {
        captured = { url: String(url), init };
        return Response.json({
          access_token: 'new-access-fake',
          refresh_token: 'new-refresh-fake',
          expires_in: 14400,
          scope: 'design:content:read design:content:write design:meta:read asset:read',
        });
      },
    });
    assert.equal(token, 'new-access-fake');
    assert.ok(captured.url.endsWith('/oauth/token'));
    assert.equal(new URLSearchParams(captured.init.body).get('grant_type'), 'refresh_token');
    assert.ok(captured.init.headers.Authorization.startsWith('Basic '));
    assert.equal(
      (await loadCanvaTokens(d1, 'owner@example.test', key)).refreshToken,
      'new-refresh-fake',
    );

    await saveCanvaTokens(
      d1,
      'owner@example.test',
      {
        accessToken: 'expired-fake',
        refreshToken: 'rotation-fake',
        expiresAt: '2020-01-01T00:00:00.000Z',
        scopes: ['design:content:read', 'design:content:write', 'design:meta:read', 'asset:read'],
      },
      key,
    );
    let refreshCalls = 0;
    const simultaneous = await Promise.all(
      Array.from({ length: 8 }, () =>
        getCanvaAccessToken({
          database: d1,
          userEmail: 'owner@example.test',
          encryptionKey: key,
          clientId: 'fake-id',
          clientSecret: 'fake-secret',
          fetchImpl: async () => {
            refreshCalls++;
            await new Promise((resolve) => setTimeout(resolve, 60));
            return Response.json({
              access_token: 'single-flight-access',
              refresh_token: 'single-flight-refresh',
              expires_in: 14400,
              scope: 'design:content:read design:content:write design:meta:read asset:read',
            });
          },
        }),
      ),
    );
    assert.equal(refreshCalls, 1);
    assert.deepEqual([...new Set(simultaneous)], ['single-flight-access']);
  } finally {
    database.close();
  }
});
