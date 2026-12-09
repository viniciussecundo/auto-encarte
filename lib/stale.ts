/**
 * Depois de publicar uma versão nova, a aba aberta ainda aponta para os arquivos antigos do
 * site, que deixam de existir. O erro do navegador é trocado por uma instrução clara.
 */
export function isStaleChunk(e: unknown) {
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch dynamically/i.test(
    String((e as Error)?.message ?? e),
  );
}
export const STALE_MESSAGE =
  'O site foi atualizado enquanto esta aba estava aberta. Salve o que estiver fazendo e recarregue a página (F5) para usar a versão nova.';
export const friendlyError = (e: unknown) =>
  isStaleChunk(e) ? STALE_MESSAGE : String((e as Error)?.message ?? e);
