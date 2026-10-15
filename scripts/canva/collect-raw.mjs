// Copia para raw/<id>.json as leituras de design salvas pela sessão (identifica pelo título).
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const dir = process.argv[2];
const designs = JSON.parse(readFileSync('canva-import/designs.json', 'utf8'));
const byTitle = new Map(Object.entries(designs).map(([id, d]) => [d.title.trim(), id]));
for (const f of readdirSync(dir).filter((f) => f.includes('read-design'))) {
  const raw = readFileSync(`${dir}/${f}`, 'utf8');
  let json;
  try {
    json = JSON.parse(raw);
  } catch {
    continue;
  }
  const id = byTitle.get(json.design_content?.title?.trim());
  if (id && !existsSync(`canva-import/raw/${id}.json`)) {
    writeFileSync(`canva-import/raw/${id}.json`, raw);
    console.log('raw', id, json.design_content.pages.length, 'páginas');
  }
}
