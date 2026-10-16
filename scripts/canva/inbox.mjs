// Servidor local que recebe arquivos enviados pela página do site (no Chrome logado).
// Uso: node scripts/canva/inbox.mjs <pasta>  → POST http://localhost:5181/save?name=<arquivo>
// Também serve arquivos da pasta por GET (para reenviar imagens tratadas ao site).
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve(process.argv[2] || 'polish');
const SITE = 'https://auto-encarte-padrao.agencia-turbinetech.chatgpt.site';
const types = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.html': 'text/html; charset=utf-8',
};
createServer(async (req, res) => {
  if (req.headers.origin === SITE) {
    res.setHeader('Access-Control-Allow-Origin', SITE);
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/save') {
    const name = path.normalize(url.searchParams.get('name') || '');
    const target = path.join(root, name);
    if (!name || !target.startsWith(root)) return res.writeHead(400).end();
    const chunks = [];
    for await (const c of req) chunks.push(c);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, Buffer.concat(chunks));
    return res.writeHead(200).end('ok');
  }
  const file = path.join(root, decodeURIComponent(url.pathname));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res
      .writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(5181, '127.0.0.1', () => console.log('inbox em http://localhost:5181 →', root));
