# Arquitetura

```mermaid
flowchart TB
    UI[React / Studio] --> API[Rotas API]
    API --> AUTH[ChatGPT + allowlist]
    API --> D1[(Cloudflare D1)]
    API --> R2[(Cloudflare R2)]
    UI --> KONVA[Konva]
    KONVA --> IMG[PNG / JPG]
    KONVA --> PDF[jsPDF / A4]
```

## Camadas

### Interface

`app/studio.tsx` coordena navegação, rascunho, edição e salvamento. Os principais módulos são:

- `product-library.tsx` e `product-editor.tsx`: catálogo;
- `catalog-review.tsx`: conferência das correspondências;
- `mold-profiles.tsx` e `mold-editor.tsx`: moldes;
- `canvas-preview.tsx`: composição interativa;
- `history-view.tsx`: histórico e lixeira.

### Domínio

`lib/encarte.ts` concentra tipos e regras puras: normalização, leitura de lista/preço, associação, divergências, grade, paginação e pendências. `lib/mold-profiles.ts` organiza variações. `lib/render.ts` gera imagens e PDF.

### Servidor

`lib/server.ts` fornece autorização, bindings, proteção de origem, schemas Zod e erros. `lib/records.ts` valida registros na leitura e isola linhas corrompidas.

### Persistência

- D1 guarda registros JSON e metadados de imagens.
- R2 guarda bytes PNG/JPG por UUID.
- Cada edição guarda snapshot completo do molde e referências das imagens.

## Fluxo de dados

```mermaid
sequenceDiagram
    actor U as Usuário
    participant S as Studio
    participant A as API
    participant DB as D1/R2
    U->>S: Cola lista
    S->>S: parseList + associate
    S->>A: Salva rascunho
    A->>DB: Cria edição versionada
    U->>S: Confirma/cadastra produtos
    S->>A: Salva produtos e imagens
    U->>S: Revisa e exporta
```

## Correspondência

O mecanismo remove acentos/pontuação, padroniza unidades e compara nome e aliases. Sugestões usam sobreposição de palavras. A associação automática só ocorre com um único resultado exato que já possua imagem. Marca, quantidade, unidade e embalagem diferentes são destacadas.

## Concorrência

Cada registro possui `version`. Atualizações, lixeira, restauração e exclusão incluem a versão esperada. Se outra sessão já tiver modificado o registro, nenhuma linha é alterada e a API retorna `409`.

## Preservação histórica

Alterar um molde ou produto não muda edições antigas. O snapshot conserva layout e estilo; referências de imagem continuam válidas mesmo após excluir o cadastro original.
