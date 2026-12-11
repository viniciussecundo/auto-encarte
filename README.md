# Auto Encarte por Turbine Tech

Ferramenta web privada para transformar listas de ofertas recebidas pelo WhatsApp em encartes prontos para impressão. O sistema mantém uma biblioteca compartilhada de produtos, permite configurar moldes visuais e exporta páginas em PNG, JPG ou PDF (A4, tamanhos de impressão e tamanho personalizado), gôndolas e posts para redes sociais.

**Produção:** [auto-encarte-padrao.agencia-turbinetech.chatgpt.site](https://auto-encarte-padrao.agencia-turbinetech.chatgpt.site/)

**Acesso autorizado:** `agencia.turbinetech@gmail.com` (ou a lista em `AUTHORIZED_EMAILS`)

## Recursos

- Interpretação de listas com preços escritos com ponto ou vírgula.
- Preservação da ordem, do texto original e do preço recebido.
- Conferência do catálogo em encontrados, conferir e não encontrados.
- Cadastro de produtos e imagens durante a conferência.
- Moldes organizados por dia da semana e capacidade.
- Configuração de imagem, descrição, preço, validade, fonte e cores por célula.
- Paginação automática e revisão manual da montagem.
- Exportação em PNG/JPG (várias páginas em um ZIP) e PDF em um arquivo ou páginas separadas, cada página no seu tamanho.
- Gôndolas, Feed 1080 × 1350 e kit para redes sociais.
- Editor de molde com elementos, camadas, temas por campanha e desfazer/refazer.
- Link público de aprovação por token: o cliente aprova ou comenta cada oferta sem login.
- Histórico, rascunhos, arquivamento, lixeira e controle de conflitos.

```mermaid
flowchart LR
    A[Colar lista] --> B[Conferir catálogo]
    B --> C[Cadastrar ou escolher produtos]
    C --> D[Montar páginas]
    D --> E[Revisar]
    E --> F[Exportar]
```

## Tecnologias

React 19, TypeScript, Next.js 16, Vinext/Vite, Konva, jsPDF, Cloudflare D1, Cloudflare R2, Drizzle e Sites.

## Desenvolvimento rápido

Requisitos: Node.js `>=22.13.0`, npm e Git.

```powershell
npm ci
npm run dev
```

A prévia abre em `http://localhost:5173`. Use `/signin-with-chatgpt?return_to=/` para ativar a identidade local.

```powershell
npm run lint
npx tsc --noEmit
npm run build
npm run format:check
npm test
```

Depois de criar uma migração, aplique-a ao D1 local com `npm run db:migrate:local` (com o `npm run dev` parado).

O teste de integração exige `npm run dev` ativo em outro terminal:

```powershell
npm run test:integration
```

## Documentação

- [Guia de uso](docs/GUIA-DE-USO.md)
- [Arquitetura](docs/ARQUITETURA.md)
- [API e modelo de dados](docs/API-E-DADOS.md)
- [Desenvolvimento, segurança e operação](docs/DESENVOLVIMENTO-E-OPERACAO.md)

## Regras essenciais

1. O preço vem da lista recebida, nunca do cadastro do produto.
2. Correspondências aproximadas dependem de confirmação humana.
3. Cada edição salva conserva o molde e as referências de imagem usados.
4. Imagens não são apagadas automaticamente ao excluir produtos.
5. Registros na lixeira não participam da montagem ou das associações.
6. Toda rota de dados e arquivos exige autenticação e o e-mail autorizado, exceto a página de aprovação, acessível só por quem tem o link com token.

## Limitações atuais

- A associação ao catálogo usa regras determinísticas, sem IA no servidor.
- O PDF é RGB rasterizado, não um arquivo CMYK com sangria.
- As divisórias pertencem ao fundo; outra quantidade visual exige outra arte.
- Produtos podem permanecer pendentes até receberem imagem.

## Licença

Projeto privado de uso interno da Turbine Tech. Não há licença pública de redistribuição definida.
