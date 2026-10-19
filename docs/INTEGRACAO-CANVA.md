# Integração Canva Autofill — estado local

Este checkout contém a estrutura local do Canva Autofill, mas não tem app, credenciais, consentimento OAuth ou conexões ativas. `CANVA_ENABLED` não está configurado. A interface de montagem continua usando os botões atuais de exportação; não existe botão Canva visível enquanto a conexão não estiver pronta.

## Fluxo preparado

1. O backend autentica e autoriza o usuário do Auto Encarte.
2. O backend obtém o token Canva cifrado associado ao e-mail desse usuário.
3. Lê a edição salva, seleciona ofertas confirmadas e valida produto, preço, unidade e imagem do catálogo.
4. Consulta o dataset do design e exige os nomes/tipos exatos dos campos `produto_01_*` até `produto_24_*` conforme a quantidade de posições enviada.
5. Exige um vínculo aprovado entre a imagem local vinculada ao produto e um asset de imagem pertencente à conta Canva conectada.
6. Envia um job `create_from_design`, registra o job para o mesmo usuário e permite consultar seu status. Nenhuma rota usa `update_design`.

Cada posição do modelo Canva tem cinco campos de Autofill:

| Campo | Tipo | Exemplo |
| --- | --- | --- |
| `produto_01_nome` | texto | FILE DE PEITO JAGUÁ BDJ |
| `produto_01_preco_inteiro` | texto | 16 |
| `produto_01_preco_centavos` | texto | ,95 |
| `produto_01_unidade` | texto | KG ou CADA |
| `produto_01_imagem` | imagem | foto vinculada ao produto |

O preço vem dividido para reproduzir o selo com o valor inteiro grande e os centavos pequenos. As posições vão de `produto_01` até `produto_24`, sem pular números. O modelo pode comportar mais produtos que a página (por exemplo, a última página de uma lista): as posições que sobram recebem textos em branco e mantêm a imagem padrão do modelo, por isso use uma imagem transparente como padrão em cada posição.

## OAuth e armazenamento

Os helpers locais preparam Authorization Code + PKCE com `S256`, state aleatório de uso único, validade de dez minutos, identidade do usuário (`userId` + e-mail), cookie de vínculo de navegador `HttpOnly; Secure; SameSite=Lax` e URL de retorno exatamente igual à cadastrada no app. O verificador PKCE e o conjunto de tokens são cifrados com AES-GCM, usando chave de runtime de 32 bytes. D1 armazena somente os ciphertexts, identidade do proprietário, escopos e expiração. O refresh token rotativo é renovado no backend e gravado cifrado, com lease D1 para evitar renovações concorrentes. As rotas de conexão são:

| Rota | Função |
| --- | --- |
| `GET /api/canva/oauth/start` | Grava o state e redireciona para a autorização da Canva. |
| `GET /api/canva/oauth/callback` | Consome o state uma única vez, troca o código pelos tokens e volta para `/?canva=conectado`, `cancelado` ou `erro`. |
| `GET /api/canva/status` | Informa se a integração está ligada, se a conta está conectada e qual modelo está configurado. |
| `POST /api/canva/disconnect` | Revoga a autorização na Canva e apaga tokens, vínculos de imagem e trabalhos do usuário. |

O retorno chega por navegação vinda de canva.com, por isso não exige `Referer` do próprio site; a proteção é o state de uso único, o cookie de vínculo do navegador e o mesmo usuário autenticado. Cadastre no app da Canva a URL de retorno exatamente igual a `CANVA_REDIRECT_URI`.

Na tela de montagem, o painel Canva só aparece com a integração ligada. Ele gera um design novo por bloco de até 24 ofertas confirmadas e mostra os links para abrir na Canva.

`sameOrigin` exige uma origem igual em mutações, aceitando `Origin` ou `Referer` same-origin; origens divergentes ou ausentes são rejeitadas. Leituras GET sem ambos continuam permitidas por serem operações de leitura; um `Referer` estrangeiro é rejeitado. Corpos JSON das rotas de autofill e vínculo de imagem têm limite de bytes mesmo sem `Content-Length`.

As respostas Canva para dataset, criação, polling e assets passam por validação de esquema; o polling também confere se o ID retornado é o job solicitado. Um `401` remove a conexão local e seus jobs/vínculos. `disconnectCanva()` prepara revogação da linhagem do refresh token no backend e apaga os dados locais mesmo se a chamada de revogação falhar. A API oficial da Canva documenta o endpoint de revogação: https://www.canva.dev/docs/apps/rest-apis/reference/authentication/revoke-token/.

As cotas internas diárias são guardrails do Auto Encarte, independentes dos limites oficiais por minuto da Canva. Por usuário/global: dataset 100/2.000; criação Autofill 25/500; polling 500/10.000; validação de asset 100/2.000; refresh de token 25/500. A reserva de usuário e global é feita em uma instrução SQLite atômica. Tentativas, inclusive falhas externas, contam; os registros com mais de sete dias são removidos durante as reservas.

Migrações `0003` a `0007` são aditivas: criam tabelas de conexão Canva, transações OAuth, vínculos de imagem aprovados, jobs e tentativas de uso; acrescentam unicidade, colunas de lease, vínculo de navegador e usuário OAuth. Não alteram as linhas existentes em `records`, imagens, moldes ou edições. Não foram aplicadas a nenhum banco real.

## Configuração futura (não ativar agora)

Antes de habilitar a integração ainda será necessário registrar e configurar um app Canva REST API e acrescentar rotas OAuth de início/callback. A URL de callback exata deve ser cadastrada na Canva antes do OAuth. Os escopos usados são:

- `design:content:read` — consultar campos de Autofill.
- `design:content:write` — criar o design preenchido.
- `design:meta:read` — consultar o job.
- `asset:read` — verificar que o asset Canva vinculado é uma imagem acessível pela conta.

Só então, no ambiente do Site, serão necessários os valores de runtime `CANVA_ENABLED=true`, `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET` (secret), `CANVA_REDIRECT_URI`, `CANVA_TOKEN_ENCRYPTION_KEY` (secret de 32 bytes codificado em base64url) e `CANVA_DESIGN_ID`. A chave de cifragem é distinta do client secret e não pode ser exposta ao navegador. Cada pessoa que usar a integração conectará e autorizará sua própria conta Canva. A conta precisa manter plano com Autofill elegível.

O fluxo de conexão e a tela para vincular os assets ainda não estão expostos ao usuário. Até esses passos serem implementados e aprovados, deixar `CANVA_ENABLED` ausente ou `false`. Nenhuma chamada real foi feita nesta etapa.
