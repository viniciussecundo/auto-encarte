// Folha de comparação antes/depois sobre fundo quadriculado.
// Uso: node scripts/canva/compare.mjs <entrada> <saida> <lista.json> <arquivo.png> [inicio] [qtd] [nomes.json]
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const [inDir, outDir, listFile, target, start = '0', count = '12', namesFile] =
  process.argv.slice(2);
const names = JSON.parse(readFileSync(listFile, 'utf8')).slice(
  Number(start),
  Number(start) + Number(count),
);
const labels = namesFile ? JSON.parse(readFileSync(namesFile, 'utf8')) : {};
const report = existsSync(path.join(outDir, 'report.json'))
  ? JSON.parse(readFileSync(path.join(outDir, 'report.json'), 'utf8'))
  : {};
const cell = 200,
  cols = 3,
  rows = Math.ceil(names.length / cols),
  pair = cell * 2 + 24,
  rowH = cell + 44;
const checker = `<svg width="${cell}" height="${cell}"><defs><pattern id="p" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#e9e9e9"/><rect width="10" height="10" fill="#cfcfcf"/><rect x="10" y="10" width="10" height="10" fill="#cfcfcf"/></pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`;
const esc = (s) => s.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);
const comps = [];
for (const [i, n] of names.entries()) {
  const x = (i % cols) * pair,
    y = Math.floor(i / cols) * rowH;
  for (const [k, dir] of [
    [0, inDir],
    [1, outDir],
  ]) {
    const f = path.join(dir, n.replace(/\.jpe?g$/i, '.png'));
    comps.push({ input: Buffer.from(checker), left: x + k * (cell + 4), top: y });
    if (existsSync(f))
      comps.push({
        input: await sharp(f)
          .resize(cell - 8, cell - 8, { fit: 'inside' })
          .png()
          .toBuffer(),
        left: x + k * (cell + 4) + 4,
        top: y + 4,
      });
  }
  const flags = report[n]?.flags?.join('; ') || '';
  comps.push({
    input: Buffer.from(
      `<svg width="${pair}" height="40"><text x="4" y="15" font-size="13" font-family="Arial" font-weight="bold">${esc((labels[n] || n).slice(0, 48))}</text><text x="4" y="32" font-size="11" font-family="Arial" fill="#b00020">${esc(flags.slice(0, 60))}</text></svg>`,
    ),
    left: x,
    top: y + cell + 2,
  });
}
await sharp({
  create: { width: cols * pair, height: rows * rowH, channels: 3, background: '#fff' },
})
  .composite(comps)
  .png()
  .toFile(target);
console.log(target);
