// Baixa as páginas exportadas do Canva cujas URLs aparecem no registro desta sessão.
// Uso: node scripts/canva/fetch-pages.mjs <transcript.jsonl>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const log = readFileSync(process.argv[2], 'utf8');
const urls = new Map();
for (const m of log.matchAll(
  /https:\/\/export-download\.canva\.com\/[^/]+\/(D[\w-]{10})\/-?\d+\/\d+\/(\d{4})-[^"\\\s]+/g,
)) {
  urls.set(`${m[1]}/${Number(m[2])}`, m[0].replace(/\\u0026/g, '&'));
}
let fetched = 0;
for (const [key, url] of urls) {
  const target = `canva-import/pages/${key}.png`;
  if (existsSync(target)) continue;
  mkdirSync(target.slice(0, target.lastIndexOf('/')), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) {
    console.log('falhou', key, res.status);
    continue;
  }
  writeFileSync(target, Buffer.from(await res.arrayBuffer()));
  fetched++;
}
console.log(`${urls.size} páginas conhecidas; ${fetched} baixadas agora`);
