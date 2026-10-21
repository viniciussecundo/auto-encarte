# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

O gestor da Turbine Tech, agência de marketing digital para o varejo, é hoje o único usuário. Ele recebe as listas de ofertas dos clientes pelo WhatsApp e precisa transformá-las em encartes prontos para publicar e imprimir, sem depender da equipe de design.

## Product Purpose

Transformar uma lista de ofertas colada do WhatsApp em encarte pronto (PNG, JPG ou PDF A4), usando uma biblioteca de produtos e moldes visuais reutilizáveis. Sucesso significa **velocidade**: da lista recebida ao encarte exportado em poucos minutos, sem retrabalho.

## Positioning

Ferramenta interna feita para o fluxo real da agência: parte do texto como o cliente manda no WhatsApp, guarda o preço exatamente como veio e reaproveita cadastros e associações a cada nova edição. Ela não é um editor de design genérico.

## Operating Context

- Entrada: listas de ofertas em texto livre recebidas pelo WhatsApp, com preços escritos com ponto ou vírgula.
- Fluxo: colar a lista → conferir o catálogo → cadastrar ou escolher produtos → montar as páginas → revisar → exportar.
- Atende **vários clientes do varejo**. Os moldes são organizados por dia da semana e capacidade.
- Saída: imagens para redes sociais e WhatsApp, e PDF A4 vertical para impressão.

## Capabilities and Constraints

- Interpretação de listas, mantendo a ordem, o texto original e o preço recebido.
- Conferência em três grupos: encontrados, conferir e não encontrados. Correspondências aproximadas exigem confirmação humana.
- Biblioteca compartilhada de produtos e imagens, com cadastro durante a conferência.
- Moldes com fundo próprio e configuração por célula (imagem, descrição, preço, validade, fonte e cores).
- Paginação automática, revisão manual, histórico, rascunhos, arquivamento, lixeira e controle de conflitos (409).
- O preço vem sempre da lista, nunca do cadastro.
- O PDF é A4 RGB rasterizado, sem CMYK e sem sangria.
- A associação usa regras determinísticas, sem IA no servidor.
- Acesso privado: só os e-mails autorizados entram.
- Decidido (out/2026): não haverá separação de catálogo e moldes por cliente por enquanto. A biblioteca continua única para todos os clientes.

## Brand Commitments

Nome: "Auto Encarte por Turbine Tech". O idioma da interface é português do Brasil.

## Evidence on Hand

- Documentação em `README.md` e `docs/`, e exemplos em `examples/`.
- Não há depoimentos, métricas de uso nem casos publicados. Não invente nenhum desses.

## Product Principles

1. Velocidade primeiro: cada tela deve encurtar o caminho da lista até a exportação.
2. Preço certo sempre: o que veio do cliente nunca é alterado sem ação explícita.
3. Reaproveitar sempre: cadastros, associações e moldes devem evitar trabalho repetido.
4. Feito para um operador experiente, não para o primeiro acesso.
