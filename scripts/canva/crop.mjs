// Recorta a imagem de cada produto das páginas exportadas (pages/<design>/<n>.png).
// Uso: node scripts/canva/crop.mjs  → canva-import/images/<mediaId>.png
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';

const products = JSON.parse(readFileSync('canva-import/products.json', 'utf8'));
mkdirSync('canva-import/images', { recursive: true });
let done = 0;
let missing = 0;
for (const p of products) {
  const file = `canva-import/pages/${p.design}/${p.page}.png`;
  if (!existsSync(file)) {
    missing++;
    continue;
  }
  for (const img of p.images) {
    const target = `canva-import/images/${img.mediaId}.png`;
    if (existsSync(target)) continue;
    const page = sharp(file);
    const { width, height } = await page.metadata();
    const scale = width / p.pageSize.width;
    const left = Math.max(0, Math.round(img.box.left * scale));
    const top = Math.max(0, Math.round(img.box.top * scale));
    const right = Math.min(width, Math.round((img.box.left + img.box.width) * scale));
    const bottom = Math.min(height, Math.round((img.box.top + img.box.height) * scale));
    if (right - left < 50 || bottom - top < 50) continue;
    await sharp(file)
      .extract({ left, top, width: right - left, height: bottom - top })
      .trim({ threshold: 12 })
      .png()
      .toFile(target);
    done++;
  }
}
console.log(`${done} imagens recortadas; ${missing} ofertas sem página exportada`);
