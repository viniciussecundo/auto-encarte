# Importação de produtos a partir do Canva

Scripts usados para extrair produtos (nome, preço, unidade e foto) dos encartes e gôndulas
feitos no Canva e importá-los para a Biblioteca do Auto Encarte.

Os dados ficam em `canva-import/`, que **não** vai para o Git: são as leituras dos designs,
as páginas exportadas, os recortes e o catálogo gerado (≈1,5 GB na primeira importação).

## Como funciona

```mermaid
flowchart LR
    A[Canva: ler design] --> B[raw/ID.json]
    C[Canva: exportar páginas PNG] --> D[pages/ID/N.png]
    B --> E[extract.mjs]
    E --> F[products.json]
    D --> G[crop.mjs]
    F --> G
    G --> H[images/]
    H --> I[hash-images.mjs]
    F --> J[build-catalog.mjs]
    I --> J
    J --> K[revisao.html]
    J --> L[build-import.mjs]
    L --> M[import-in-browser.js]
    M --> N[Biblioteca do site]
```

1. **Leitura e exportação no Canva.** Feitas pelo Claude Code com o conector do Canva
   (`read-design` com a estrutura dos elementos e `export-design` em PNG com 3370 px de
   altura). O conector só entrega miniaturas de 200 px de cada imagem, por isso as fotos
   são recortadas das páginas exportadas, na posição exata informada pelo Canva.
   `collect-raw.mjs` e `fetch-pages.mjs` recuperam essas saídas do registro da sessão.
   Sem o Claude Code, salve a leitura em `canva-import/raw/<id>.json` e as páginas em
   `canva-import/pages/<id>/<n>.png`.
2. **`extract.mjs`.** Associa cada nome ao preço (partes "16" + ",95"), à unidade e às
   imagens. Nas gôndulas (2 produtos por página) usa o elemento mais próximo; no encarte A4
   em grade, a foto logo acima do nome. Logos e faixas são descartados por votação de
   posição somada em todos os designs.
3. **`crop.mjs`, `hash-images.mjs`, `thumbs.mjs`.** Recortam as fotos, calculam uma
   impressão digital visual (para reconhecer o mesmo logo salvo com IDs diferentes) e geram
   miniaturas para a revisão.
4. **`build-catalog.mjs`.** Junta as ofertas repetidas em produtos únicos (ignora ordem
   das palavras, unidade e embalagem no nome) e cruza com a Biblioteca
   (`canva-import/library.json`).
5. **`build-review.mjs` e `serve.mjs`.** Geram e servem `revisao.html` em
   `http://localhost:5180/revisao.html` para conferir nomes, unidades e fotos.
6. **`build-import.mjs` e `import-in-browser.js`.** Montam `import.json` e importam pelo
   navegador logado no site, sem token. A importação pode ser repetida sem duplicar.

## Comandos

```bash
node scripts/canva/extract.mjs
node scripts/canva/crop.mjs
node scripts/canva/hash-images.mjs
node scripts/canva/thumbs.mjs
node --experimental-strip-types scripts/canva/build-catalog.mjs
node scripts/canva/build-review.mjs
node scripts/canva/build-import.mjs
node scripts/canva/serve.mjs
```

`canva-import/designs.json` lista os designs processados (exemplo em
`designs.example.json`).

## Primeira importação (15/10/2026)

15 designs de gôndulas e encartes editados nos 7 dias anteriores → 1.638 ofertas →
515 produtos únicos. Foram criados 405 produtos novos e adicionadas 7 fotos a produtos que
estavam sem imagem; a Biblioteca passou de 165 para 571 produtos. O design "ENCARTES FEED"
ficou de fora por limite de exportação do Canva.
