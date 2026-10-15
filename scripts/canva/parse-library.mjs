// Reconstrói a lista da Biblioteca (lida pelo Chrome) a partir do registro da sessão.
import { readFileSync, writeFileSync } from 'node:fs';
const log = readFileSync(process.argv[2], 'utf8');
const lib = new Map();
for (const line of log.split('\n')) {
  if (!line.includes('#text-') && !line.includes('#seed-')) continue;
  // No registro (JSON), quebras de linha e aspas aparecem escapadas: \n e \".
  for (const chunk of line.split(/\\n|\[javascript_tool:javascript_exec\] |\\?"/)) {
    const m = chunk.match(/^(.{3,300}?)#([01])#((?:text|seed)-[\w-]{3}|[0-9a-f]{8})$/);
    if (!m) continue;
    const names = m[1].split('|');
    lib.set(names[0] + '#' + m[3], {
      name: names[0],
      aliases: names.slice(1),
      assets: m[2] === '1' ? ['x'] : [],
      id: m[3],
    });
  }
}
writeFileSync('canva-import/library.json', JSON.stringify([...lib.values()], null, 1));
console.log(lib.size, 'produtos da Biblioteca');
