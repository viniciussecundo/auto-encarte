// Monta canva-import/import.json com o que vai para o site.
// Novos: todos os produtos que não existem na Biblioteca (sem foto entram como pendentes).
// Existentes sem foto: recebem a imagem extraída. Existentes com foto: não mudam.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const catalog = JSON.parse(readFileSync('canva-import/catalog.json', 'utf8'));
const items = [];
for (const c of catalog) {
  if (!c.library)
    items.push({
      mode: 'new',
      // ID estável: reexecutar a importação não duplica produtos (o site responde 409).
      id: 'canva-' + createHash('sha256').update(c.key).digest('hex').slice(0, 16),
      name: c.name.slice(0, 250),
      unit: c.unit,
      image: c.images[0] || null,
    });
  else if (!c.library.hasImage && c.images.length)
    items.push({ mode: 'image', libraryName: c.library.name, image: c.images[0] });
}
writeFileSync('canva-import/import.json', JSON.stringify(items));
console.log(
  items.filter((i) => i.mode === 'new').length,
  'novos,',
  items.filter((i) => i.mode === 'new' && !i.image).length,
  'deles sem foto;',
  items.filter((i) => i.mode === 'image').length,
  'imagens para existentes',
);
