# Notas de implementação

Este arquivo preserva observações da primeira implementação. Consulte o [README](README.md) e a pasta [`docs`](docs/) para a documentação atual.

# Auto Encarte

Aplicação em React/TypeScript para montar ofertas com moldes reutilizáveis. D1 guarda produtos, moldes e edições; R2 guarda os arquivos imutáveis. Cada edição salva uma cópia do molde e das referências das imagens. As atualizações usam comparação de versão e retornam 409 em caso de conflito.

## Acesso

A publicação deve permanecer privada para a proprietária da conta. Todas as rotas de dados e arquivos exigem identidade do ChatGPT e o e-mail autorizado em `lib/server.ts`: agencia.turbinetech@gmail.com. A identidade local de testes só é aceita em desenvolvimento. Não tornar o Site público para contornar restrições de acesso.

## Usar

1. Escolher o molde, informar o nome e a validade e colar a lista.
2. Conferir associações duvidosas e preços. É possível combinar imagens de vários produtos.
3. Usar “Lembrar associação” após a conferência para reutilizar o nome da oferta no catálogo.
4. Salvar o encarte e exportar PNG/JPG ou PDF A4. Imagens de resolução baixa geram aviso; textos que não cabem impedem a exportação.
5. Em Moldes, enviar um fundo, configurar a grade e ajustar as áreas por arraste ou medidas. As medidas dos elementos são relativas ao espaço; a validade é relativa à página. O fundo original não é redesenhado.

## Desenvolvimento

`node scripts/run-framework.mjs dev` inicia a prévia. `node scripts/run-framework.mjs build` compila. O perfil portable simula autenticação somente localmente. As migrações geradas estão em `drizzle` e são aplicadas pelo fluxo Sites em produção.

`node --experimental-strip-types scripts/core.test.mjs` verifica a lista real, preços, paginação, correspondências conservadoras e cópias de moldes. `node scripts/integration.test.mjs` exige a prévia e a biblioteca importada; cria registros de teste exclusivamente no banco local para verificar persistência, conflito e autorização. Os registros locais não são publicados.

`scripts/import-library.mjs` importa os arquivos descritos no manifesto, sem sobrescrever registros existentes. Em produção, a credencial temporária de importação é recebida somente por variável de ambiente. Não salvar tokens no repositório. Os arquivos originais ficam na pasta superior do projeto.

## Limites conhecidos

- A biblioteca inicial usa nomes derivados dos arquivos; embalagem, marca e nomes alternativos podem ser refinados na tela.
- Correspondências incertas exigem confirmação, especialmente alternativas de marcas e diferenças de tamanho.
- O PDF contém a composição rasterizada, em A4 RGB com margens; não é um PDF de pré-impressão CMYK com sangria.
- Alterações são persistidas ao clicar em Salvar, com aviso ao fechar uma edição não salva.
- A validação em duas sessões foi realizada no mesmo computador; não houve um segundo computador físico no teste.
- O acesso está limitado ao e-mail indicado; novas pessoas exigem alteração explícita da autorização e da política do Site.
