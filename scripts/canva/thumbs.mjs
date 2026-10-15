// Miniaturas leves para a página de revisão (as originais ficam em images/).
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
mkdirSync('canva-import/thumbs', { recursive: true });
let n = 0;
for (const f of readdirSync('canva-import/images')) {
  const out = `canva-import/thumbs/${f.replace('.png', '.jpg')}`;
  if (existsSync(out)) continue;
  await sharp(`canva-import/images/${f}`)
    .flatten({ background: '#fff' })
    .resize(320, 320, { fit: 'inside' })
    .jpeg({ quality: 80 })
    .toFile(out);
  n++;
}
console.log(n, 'miniaturas');
