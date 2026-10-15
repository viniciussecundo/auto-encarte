// Servidor local da revisão e da importação: node scripts/canva/serve.mjs
// → http://localhost:5180/revisao.html
// Libera leitura só para o site de produção, que busca as imagens durante a importação.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve('canva-import');
const SITE = 'https://auto-encarte-padrao.agencia-turbinetech.chatgpt.site';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
};
createServer(async (req, res) => {
  if (req.headers.origin === SITE) {
    res.setHeader('Access-Control-Allow-Origin', SITE);
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('não encontrado');
  }
}).listen(5180, '127.0.0.1', () => console.log('http://localhost:5180/revisao.html'));
