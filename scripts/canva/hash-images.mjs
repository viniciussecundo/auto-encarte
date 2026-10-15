// Calcula uma "impressão digital" visual (dHash 16x16) de cada imagem recortada,
// para reconhecer a mesma arte (ex.: logo) salva com IDs diferentes no Canva.
import { readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const hashes = {};
for (const f of readdirSync('canva-import/images')) {
  const px = await sharp(`canva-import/images/${f}`)
    .flatten({ background: '#fff' })
    .grayscale()
    .resize(17, 16, { fit: 'fill' })
    .raw()
    .toBuffer();
  let bits = '';
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) bits += px[y * 17 + x] > px[y * 17 + x + 1] ? 1 : 0;
  hashes[f.replace('.png', '')] = bits;
}
writeFileSync('canva-import/hashes.json', JSON.stringify(hashes));
console.log(Object.keys(hashes).length, 'imagens');
