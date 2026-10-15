// Gera uma folha de contato (amostra de produtos com nome) para conferência visual.
// Uso: node scripts/canva/contact-sheet.mjs <saida.png> [inicio] [quantidade]
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
const [out, start = '0', count = '30'] = process.argv.slice(2);
const items = JSON.parse(readFileSync('canva-import/catalog.json', 'utf8'))
  .filter((c) => c.images.length)
  .slice(Number(start), Number(start) + Number(count));
const cell = 220,
  cols = 6,
  rows = Math.ceil(items.length / cols);
const esc = (s) => s.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);
const composites = [];
for (const [i, c] of items.entries()) {
  const x = (i % cols) * cell,
    y = Math.floor(i / cols) * (cell + 40);
  const img = await sharp(`canva-import/images/${c.images[0]}.png`)
    .resize(cell - 10, cell - 10, { fit: 'contain', background: '#fff' })
    .png()
    .toBuffer();
  composites.push({ input: img, left: x + 5, top: y + 5 });
  const label = Buffer.from(
    `<svg width="${cell}" height="40"><text x="4" y="14" font-size="12" font-family="Arial">${esc(c.name.slice(0, 32))}</text><text x="4" y="30" font-size="11" font-family="Arial" fill="#555">${esc(c.name.slice(32, 64))}</text></svg>`,
  );
  composites.push({ input: label, left: x, top: y + cell });
}
await sharp({
  create: { width: cols * cell, height: rows * (cell + 40), channels: 3, background: '#fff' },
})
  .composite(composites)
  .png()
  .toFile(out);
console.log(out);
