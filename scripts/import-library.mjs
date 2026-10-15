import fs from 'node:fs/promises';
import path from 'node:path';
const [origin, root, manifestPath] = process.argv.slice(2);
if (!origin || !root || !manifestPath) throw Error('Informe URL, pasta de origem e manifesto.');
let cookie = '';
const token = process.env.AUTO_ENCARTE_IMPORT_TOKEN;
if (!token && new URL(origin).hostname === 'localhost') {
  const r = await fetch(origin + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
  cookie = r.headers
    .getSetCookie()
    .map((x) => x.split(';')[0])
    .join('; ');
}
function auth() {
  return token ? { 'OAI-Sites-Authorization': 'Bearer ' + token } : cookie ? { cookie } : {};
}
async function call(url, init = {}) {
  const r = await fetch(origin + url, { ...init, headers: { ...auth(), ...init.headers } });
  if (!r.ok) throw Error('Importação: ' + r.status + ' ' + (await r.text()).slice(0, 300));
  return r.json();
}
const data = await call('/api/data');
const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
let products = 0,
  molds = 0;
for (const item of manifest) {
  const kind = item.kind;
  const id = 'seed-' + item.slug;
  if (data[kind].some((x) => x.id === id)) continue;
  const bytes = await fs.readFile(path.join(root, item.folder, item.name));
  const form = new FormData();
  form.append(
    'file',
    new Blob([bytes], { type: item.name.endsWith('.png') ? 'image/png' : 'image/jpeg' }),
    item.name,
  );
  form.append('width', String(item.width));
  form.append('height', String(item.height));
  const asset = await call('/api/assets', { method: 'POST', body: form });
  let value;
  if (kind === 'products') {
    value = {
      id,
      name: item.slug.replaceAll('-', ' '),
      brand: '',
      pack: '',
      unit:
        /-kg$/.test(item.slug) &&
        !/(feijao|farinha|acucar|creme|arroz|espaguete|macarrao|lava-roupa|sabao)/.test(item.slug)
          ? 'KG'
          : 'CADA',
      aliases: [],
      assets: [asset],
      version: 0,
    };
    products++;
  } else {
    const big = item.width === 1250;
    const xs = big ? [14, 312, 625, 944, 1235] : [11, 245, 500, 753, 990];
    const ys = big ? [165, 418, 731, 1010, 1323, 1630, 1970] : [300, 560, 810, 1060, 1307, 1575];
    const slots = [];
    for (let r = 0; r < ys.length - 1; r++)
      for (let c = 0; c < 4; c++)
        slots.push({
          id: crypto.randomUUID(),
          x: xs[c] / item.width,
          y: ys[r] / item.height,
          w: (xs[c + 1] - xs[c]) / item.width,
          h: (ys[r + 1] - ys[r]) / item.height,
          image: { x: 0.03, y: 0.02, w: 0.94, h: 0.59 },
          description: { x: 0.04, y: 0.63, w: 0.92, h: 0.14 },
          price: { x: 0.35, y: 0.78, w: 0.61, h: 0.2 },
        });
    value = {
      id,
      name: item.slug.replaceAll('-', ' '),
      day:
        item.slug === 'quarta-feirinha'
          ? 'Quarta-feira'
          : item.slug === 'quinta-da-carne'
            ? 'Quinta-feira'
            : item.slug === 'fim-de-semana'
              ? 'Sábado'
              : 'Sem dia fixo',
      background: asset,
      slots,
      validity: big
        ? { x: 0.33, y: 0.025, w: 0.4, h: 0.04 }
        : { x: 0.05, y: 0.166, w: 0.9, h: 0.019 },
      style: {
        font: 'Arial',
        size: 15,
        text: '#111111',
        priceBg: item.slug === 'quarta-feirinha' ? '#175328' : '#493619',
        priceText: '#ffdd55',
        validityColor: '#ffffff',
      },
      version: 0,
    };
    molds++;
  }
  await call('/api/records/' + kind, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  if ((products + molds) % 20 === 0)
    console.log('Importados:', products, 'produtos,', molds, 'moldes');
}
console.log('Concluído:', products, 'produtos e', molds, 'moldes novos.');
