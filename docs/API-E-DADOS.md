# API e modelo de dados

## D1

### `records`

| Campo | Tipo | Função |
|---|---|---|
| `id` | text, PK | Identificador |
| `kind` | text | `products`, `molds` ou `editions` |
| `data` | text | JSON validado |
| `version` | integer | Concorrência otimista |
| `updated` | text | Data ISO |

### `assets`

| Campo | Tipo | Função |
|---|---|---|
| `id` | text, PK | UUID e chave no R2 |
| `name` | text | Nome original |
| `mime` | text | PNG ou JPEG |
| `width`, `height` | integer | Dimensões |

## Modelos

- **Product:** nome, marca, embalagem, unidade, aliases, até oito imagens, notas, arquivamento, lixeira e versão.
- **Mold:** dia, fundo, 1–100 espaços, validade, fonte e cores; cada espaço contém caixas de imagem, descrição e preço.
- **Offer:** original, descrição, preço em centavos, unidade, imagens, produto associado e confirmação.
- **Edition:** nome, validade, lista original, estágio, snapshot do molde, até 500 ofertas, lixeira e versão.

## Rotas

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/api/data` | Carga completa e usuário |
| GET | `/api/summary` | Contadores da HUD |
| GET | `/api/products` | Produtos com busca, status, ordenação e paginação |
| GET | `/api/editions` | Resumos de encartes ativos ou da lixeira |
| GET | `/api/editions/:id` | Edição completa |
| POST | `/api/records/:kind` | Criar/atualizar produto, molde ou edição |
| PATCH | `/api/records/:kind/:id` | Lixeira ou restauração de produto/edição |
| DELETE | `/api/records/:kind/:id` | Exclusão definitiva após lixeira |
| POST | `/api/assets` | Upload PNG/JPG |
| GET | `/api/assets/:id` | Imagem privada do R2 |

Parâmetros de produtos: `q`, `status`, `sort`, `cursor`, `limit` (máximo 100). Parâmetros de encartes: `q`, `status`, `cursor`, `limit` (máximo 50).

## HTTP e validação

- Leituras retornam `Cache-Control: no-store`; imagens privadas usam cache de uma hora.
- Escritas verificam origem quando o cabeçalho existe.
- `400`: dados inválidos; `401`: sem login; `403`: não autorizado; `409`: conflito; `410`: item na lixeira.
- Registros são validados na escrita e leitura; linhas inválidas são isoladas e reportadas em `warnings`.

## Upload

PNG/JPG, até 25 MB, 12.000 px por lado e 40 milhões de pixels. A assinatura real do arquivo é conferida.

## Retenção de imagens

Objetos R2 não são apagados automaticamente. Uma futura limpeza precisa provar que nenhuma edição ou produto ainda referencia cada arquivo.
