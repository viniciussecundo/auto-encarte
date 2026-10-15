# Desenvolvimento, segurança e operação

## Instalação

```powershell
git clone https://github.com/viniciussecundo/auto-encarte.git
cd auto-encarte
npm ci
npm run dev
```

Não versione `.env`, `.wrangler`, `.sites-runtime`, `dist`, `node_modules`, tokens ou cookies.

## Build e testes

```powershell
npm run lint
npx tsc --noEmit
npm run build
node --experimental-strip-types scripts/core.test.mjs
node --experimental-strip-types scripts/catalog.test.mjs
node scripts/mold-profiles.test.mjs
```

Para integração, mantenha `npm run dev` em outro terminal e execute `node scripts/integration.test.mjs`. O teste usa apenas D1/R2 locais e cobre autenticação, origem, persistência, conflito, lixeira e preservação de imagens.

## Migrações

O schema está em `db/schema.ts`. Após alterações:

```powershell
npm run db:generate
```

Revise o SQL em `drizzle/`. Migrações devem ser incrementais e preservar registros existentes.

## Importação em lote

```powershell
node scripts/import-library.mjs http://localhost:5173 "C:\caminho\imagens" scripts/library-manifest.json
```

O script recebe URL, pasta raiz e manifesto. Em produção usa `AUTO_ENCARTE_IMPORT_TOKEN`, que nunca deve ser salvo. IDs `seed-<slug>` existentes são ignorados.

## Publicação

`.openai/hosting.json` declara D1 como `DB`, R2 como `BUCKET` e o projeto Sites. O fluxo é:

1. sincronizar o checkout do Site;
2. executar qualidade e build;
3. salvar versão associada ao commit exato;
4. publicar mantendo a audiência privada;
5. aguardar `succeeded` e conferir a URL.

## Segurança

O Sites injeta a identidade ChatGPT. `authorize()` exige login e permite em produção somente `agencia.turbinetech@gmail.com`; `seedy@sites.test` é aceito apenas em desenvolvimento.

Proteções: Zod, limites de corpo/upload, assinatura PNG/JPG, origem nas escritas, `nosniff`, concorrência por versão, isolamento de dados inválidos e exclusão definitiva somente pela lixeira.

## Checklist de manutenção

- Preço continua vindo da oferta após associar produto?
- Itens na lixeira continuam fora das sugestões?
- Alterar molde não afeta edições anteriores?
- Caixas permanecem entre 0 e 1 e sem sobreposição?
- Pendências bloqueiam exportação?
- Escritas incrementam `version` e conflitos retornam `409`?
- Desktop e celular permanecem utilizáveis e o tema continua claro?
- Lint, tipos, domínio, integração e build passaram?

## Backup e recuperação

Antes de migrações destrutivas ou limpeza de arquivos, preserve D1, R2, commit e versão publicada e teste a restauração separadamente. Não remova arquivos supostamente órfãos sem verificar produtos e snapshots de todas as edições.

Rascunhos iniciais ficam no `localStorage`; registros persistidos ficam no D1; imagens ficam no R2; a lixeira permite restauração antes da exclusão final.

## Evoluções recomendadas

- allowlist administrável sem mudança de código;
- trilha de auditoria;
- exportação de backup;
- auditoria somente leitura de arquivos sem referência;
- papéis de administrador, editor e leitor para equipes maiores.
