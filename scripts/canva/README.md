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

## Moldes a partir das páginas vazias

`molds.mjs` transforma as páginas A4 vazias dos encartes em moldes do Auto Encarte
(lista de páginas no topo do script). O fundo é a própria página exportada; os espaços
vêm das linhas da grade do Canva (ou de cada cartão, quando não há linhas); as cores
saem das páginas preenchidas com o mesmo cabeçalho, com contraste mínimo garantido no
preço; a validade vai para o cabeçalho se cair sobre algum espaço. Gera
`canva-import/molds.json`, os fundos em `molds/<n>.jpg` e prévias com os espaços
desenhados (`molds/preview-<n>.jpg`).

```bash
node scripts/canva/molds.mjs
```

Em 15/10/2026 foram importados 12 moldes (nome com "(Canva)" e ID `canva-mold-<design>-<página>`),
enviando cada fundo para `/api/assets` e o molde para `/api/records/molds` pelo navegador
logado, como na importação de produtos.

## Tratamento das fotos (recorte e limpeza)

As fotos recortadas das páginas do Canva vêm com fundo opaco, restos de texto do encarte,
linhas da grade e pedaços de produtos vizinhos. `polish.mjs` limpa cada foto e as deixa só
com o produto, com fundo transparente:

1. detecta o fundo pela cor da borda e remove o que está ligado a ela;
2. mantém o produto (maior região) e regiões grandes perto dele; descarta texto, linhas
   finas e faixas coladas na borda ("OFERTAS VÁLIDAS..."); fotos que já têm transparência
   só perdem os restos;
3. suaviza as bordas, recorta justo e limita o lado maior a 1600 px;
4. avisa nos casos que pedem olho humano: `baixa resolução` (< 450 px), `cortado nas
   bordas` (a arte do Canva já veio cortada), `fundo não removido` (degradê/textura) e
   `verificar` (produto claro sobre fundo claro).

Os avisos vêm da arte de origem: o recorte nunca fica mais nítido que a imagem enviada ao
Canva, e texto impresso dentro da própria foto não dá para tirar.

```bash
node scripts/canva/polish.mjs canva-import/images polish/out-canva polish/canva-list.json
node scripts/canva/polish.mjs ../banco-de-imagens polish/out-bank
node scripts/canva/polish-review.mjs          # polish/review.html (antes e depois)
node scripts/canva/inbox.mjs polish           # http://localhost:5181/review.html
```

`compare.mjs` gera uma folha antes/depois em PNG (útil para ajustar o algoritmo).
Na página de revisão cada foto pode ser mantida como original; "Baixar aprovadas" gera
`fotos-aprovadas.json`.

### Enviar ao site

```bash
node scripts/canva/build-upload.mjs [fotos-aprovadas.json]   # polish/upload.json
node scripts/canva/inbox.mjs polish                          # serve fotos e guarda o backup
```

Depois cole `polish-upload.js` no console do navegador, na aba do Auto Encarte logada
(o Chrome pede permissão de rede local na primeira vez), e rode `await polishUpload({ limit: 1 })`
para testar e `await polishUpload()` para todas. Antes de trocar, o script grava
`polish/backup-assets.json` com as fotos atuais; elas continuam no armazenamento do site
(nada é apagado) e `await restoreFromBackup()` volta tudo. Encartes já salvos mantêm as
imagens que usavam. É seguro repetir.

Em 16/10/2026 foram tratadas 482 fotos (125 do banco original e 357 do Canva) e trocadas
518 produtos (125 + 393). As fotos enviadas direto pelo site (≈39 produtos, ids `text-…`)
não estão em disco e não foram tratadas.
