/** Texto sem acentos, minúsculo e com medidas padronizadas ("1Kg" → "1 kg"), para comparar. */
export function normalize(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(
      /(\d)\s*(gr|g|kg|ml|lts?|l)\b/g,
      (_, n, u) => n + ' ' + (u === 'gr' ? 'g' : /^lt/.test(u) ? 'l' : u),
    )
    .replace(/\bgr\b/g, 'g')
    .replace(/\b(?:lt|lts|litros)\b/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
