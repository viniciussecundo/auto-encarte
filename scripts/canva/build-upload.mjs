// Monta polish/upload.json: qual foto tratada substitui a foto de qual produto no site.
//  - banco original: produto seed-<nome-do-arquivo>
//  - Canva: produtos importados (id canva-<hash>) pela mesma imagem; e os produtos que já
//    existiam sem foto, achados pelo nome.
// Uso: node scripts/canva/build-upload.mjs [aprovadas.json]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const approvedFile = process.argv[2];
const approved = approvedFile
  ? new Set(JSON.parse(readFileSync(approvedFile, 'utf8')).map((a) => `${a.source}/${a.file}`))
  : null; // sem arquivo: todas as tratadas
const ok = (source, base) =>
  existsSync(`polish/out-${source}/${base}.png`) &&
  (!approved || approved.has(`${source}/${base}`));

const items = [];
for (const p of JSON.parse(readFileSync('canva-import/import.json', 'utf8'))) {
  if (!p.image || !ok('canva', p.image)) continue;
  items.push(
    p.mode === 'new'
      ? { id: p.id, name: p.name, file: `out-canva/${p.image}.png` }
      : { libraryName: p.libraryName, name: p.libraryName, file: `out-canva/${p.image}.png` },
  );
}
for (const f of JSON.parse(readFileSync('polish/out-bank/report.json', 'utf8')) &&
  Object.keys(JSON.parse(readFileSync('polish/out-bank/report.json', 'utf8')))) {
  const base = f.replace(/\.[a-z]+$/i, '');
  if (ok('bank', base))
    items.push({ id: 'seed-' + base, name: base.replace(/-/g, ' '), file: `out-bank/${base}.png` });
}
writeFileSync('polish/upload.json', JSON.stringify(items, null, 1));
console.log(
  `${items.length} produtos: ${items.filter((i) => i.file.startsWith('out-bank')).length} do banco, ${items.filter((i) => i.file.startsWith('out-canva')).length} do Canva`,
);
