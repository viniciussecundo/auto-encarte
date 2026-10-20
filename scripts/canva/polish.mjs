// Limpa fotos de produto: tira o fundo, descarta restos que não são o produto (texto do
// encarte, linhas da grade, pedaços de vizinhos) e recorta justo, com fundo transparente.
//
// Uso: node scripts/canva/polish.mjs <pasta-entrada> <pasta-saida> [lista.json]
//   lista.json (opcional): ["nome.png", ...] limita os arquivos processados.
// Grava <saida>/<nome>.png e <saida>/report.json com avisos por imagem.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const TOL = 26; // distância máxima de cor (por canal) para contar como fundo
const MAX_SIDE = 1600;

/** Cor de fundo estimada pela borda da imagem (a mais frequente). */
function borderColor(d, W, H) {
  const bins = new Map();
  const add = (x, y) => {
    const i = (y * W + x) * 4;
    const key = (d[i] >> 3) * 1024 + (d[i + 1] >> 3) * 32 + (d[i + 2] >> 3);
    const b = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    b.n++;
    b.r += d[i];
    b.g += d[i + 1];
    b.b += d[i + 2];
    bins.set(key, b);
  };
  const ring = Math.min(3, Math.floor(Math.min(W, H) / 4));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (x < ring || y < ring || x >= W - ring || y >= H - ring) add(x, y);
  const best = [...bins.values()].sort((a, b) => b.n - a.n)[0];
  return [best.r / best.n, best.g / best.n, best.b / best.n];
}

/** Regiões do fundo ligadas à borda (cor parecida com a do fundo). */
function floodBackground(d, W, H, [br, bg, bb]) {
  const bgMask = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  let top = 0;
  const near = (p) => {
    const i = p * 4;
    return (
      Math.abs(d[i] - br) <= TOL && Math.abs(d[i + 1] - bg) <= TOL && Math.abs(d[i + 2] - bb) <= TOL
    );
  };
  const seed = (p) => {
    if (!bgMask[p] && near(p)) {
      bgMask[p] = 1;
      stack[top++] = p;
    }
  };
  for (let x = 0; x < W; x++) {
    seed(x);
    seed((H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    seed(y * W);
    seed(y * W + W - 1);
  }
  while (top) {
    const p = stack[--top];
    const x = p % W;
    const y = (p - x) / W;
    if (x > 0) seed(p - 1);
    if (x < W - 1) seed(p + 1);
    if (y > 0) seed(p - W);
    if (y < H - 1) seed(p + W);
  }
  return bgMask;
}

/** Componentes conexos (8 vizinhos) do primeiro plano. */
function components(fg, W, H) {
  const label = new Int32Array(W * H);
  const comps = [];
  const stack = new Int32Array(W * H);
  for (let start = 0; start < W * H; start++) {
    if (!fg[start] || label[start]) continue;
    const id = comps.length + 1;
    const c = { id, area: 0, x0: W, y0: H, x1: 0, y1: 0 };
    let top = 0;
    stack[top++] = start;
    label[start] = id;
    while (top) {
      const p = stack[--top];
      const x = p % W;
      const y = (p - x) / W;
      c.area++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const q = ny * W + nx;
          if (fg[q] && !label[q]) {
            label[q] = id;
            stack[top++] = q;
          }
        }
    }
    comps.push(c);
  }
  return { label, comps };
}

/** Mantém o produto (maior região) e as regiões grandes perto dele; descarta o resto. */
function keepProduct(comps, W, H) {
  if (!comps.length) return new Set();
  const main = comps.reduce((a, b) => (b.area > a.area ? b : a));
  const mw = main.x1 - main.x0 + 1;
  const mh = main.y1 - main.y0 + 1;
  const reach = 0.6 * Math.max(mw, mh);
  const keep = new Set([main.id]);
  for (const c of comps) {
    if (c === main) continue;
    const w = c.x1 - c.x0 + 1;
    const h = c.y1 - c.y0 + 1;
    const gapX = Math.max(0, Math.max(main.x0 - c.x1, c.x0 - main.x1));
    const gapY = Math.max(0, Math.max(main.y0 - c.y1, c.y0 - main.y1));
    // Linhas da grade e sublinhados: finos em relação ao produto (ou esparsos na caixa).
    const thin = Math.min(w, h) < Math.max(5, 0.045 * Math.max(mw, mh)) || c.area < 0.12 * w * h;
    // Faixas do encarte (rodapé "OFERTAS VÁLIDAS...", cabeçalhos): compridas e coladas na borda.
    const onEdge = c.x0 <= 1 || c.y0 <= 1 || c.x1 >= W - 2 || c.y1 >= H - 2;
    const banner = onEdge && Math.max(w, h) >= 4 * Math.min(w, h) && (w >= 0.5 * W || h >= 0.5 * H);
    if (c.area >= 0.18 * main.area && !thin && !banner && gapX <= reach && gapY <= reach)
      keep.add(c.id);
  }
  return keep;
}

function erode(mask, W, H) {
  const out = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const p = y * W + x;
      out[p] = mask[p] && mask[p - 1] && mask[p + 1] && mask[p - W] && mask[p + W] ? 1 : 0;
    }
  return out;
}

export async function polish(input) {
  const src = sharp(input).ensureAlpha();
  const meta = await src.metadata();
  const { data, info } = await src.raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const flags = [];

  // Foto com transparência própria (banco de imagens) ou fundo opaco (recortes do Canva).
  let transparent = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) transparent++;
  const mode = transparent > W * H * 0.02 ? 'alpha' : 'color';

  let fg;
  let bgRatio = 0;
  if (mode === 'alpha') {
    fg = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) fg[p] = data[p * 4 + 3] > 24 ? 1 : 0;
  } else {
    const bgMask = floodBackground(data, W, H, borderColor(data, W, H));
    fg = new Uint8Array(W * H);
    let bgCount = 0;
    for (let p = 0; p < W * H; p++) {
      fg[p] = bgMask[p] ? 0 : 1;
      bgCount += bgMask[p];
    }
    bgRatio = bgCount / (W * H);
  }

  const { label, comps } = components(fg, W, H);
  const keep = keepProduct(comps, W, H);
  if (!keep.size) return { png: null, info: { flags: ['vazia'], mode } };
  let kept = new Uint8Array(W * H);
  let keptArea = 0;
  for (let p = 0; p < W * H; p++)
    if (label[p] && keep.has(label[p])) {
      kept[p] = 1;
      keptArea++;
    }

  // Produto branco sobre fundo branco: o fundo "vaza" para dentro e sobra pouca coisa.
  if (mode === 'color' && (keptArea / (W * H) < 0.08 || bgRatio > 0.93)) {
    flags.push('verificar: produto claro sobre fundo claro');
    kept = new Uint8Array(W * H).fill(1);
    keptArea = W * H;
  }

  // Bordas suaves: encolhe 1 px (tira o halo do fundo) e suaviza.
  let alpha;
  if (mode === 'alpha') {
    alpha = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) alpha[p] = kept[p] ? data[p * 4 + 3] : 0;
  } else {
    const { data: soft, info: softInfo } = await sharp(
      Buffer.from(erode(kept, W, H).map((v) => v * 255)),
      { raw: { width: W, height: H, channels: 1 } },
    )
      .blur(0.9)
      .raw()
      .toBuffer({ resolveWithObject: true });
    alpha = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) {
      // O sharp pode devolver mais de um canal por pixel; só o primeiro importa.
      const v = (soft[p * softInfo.channels] - 80) / 110;
      alpha[p] = Math.round(Math.max(0, Math.min(1, v)) * 255);
    }
  }

  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (alpha[y * W + x] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return { png: null, info: { flags: ['vazia'], mode } };

  // Produto cortado nas bordas do recorte original (a arte já veio assim).
  const touches = [x0 <= 1, y0 <= 1, x1 >= W - 2, y1 >= H - 2].filter(Boolean).length;
  if (mode === 'color' && touches >= 3) flags.push('cortado nas bordas');

  const out = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    out[p * 4] = data[p * 4];
    out[p * 4 + 1] = data[p * 4 + 1];
    out[p * 4 + 2] = data[p * 4 + 2];
    out[p * 4 + 3] = alpha[p];
  }
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const pad = Math.max(4, Math.round(0.02 * Math.max(bw, bh)));
  let img = sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: x0, top: y0, width: bw, height: bh })
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });
  const fw = bw + 2 * pad;
  const fh = bh + 2 * pad;
  if (Math.max(fw, fh) > MAX_SIDE)
    img = img.resize({
      width: fw >= fh ? MAX_SIDE : undefined,
      height: fh > fw ? MAX_SIDE : undefined,
    });
  const png = await img.png({ compressionLevel: 9 }).toBuffer();
  if (Math.max(bw, bh) < 450) flags.push('baixa resolução');
  // Quase nada foi removido: o fundo não era uma cor lisa (degradê, textura ou moldura).
  if (mode === 'color' && bgRatio < 0.04 && !flags.some((f) => f.startsWith('verificar')))
    flags.push('fundo não removido');
  return {
    png,
    info: {
      mode,
      from: [meta.width, meta.height],
      to: [fw, fh],
      removedPct: Math.round((1 - keptArea / (W * H)) * 100),
      pieces: comps.length,
      kept: keep.size,
      flags,
    },
  };
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [inDir, outDir, listFile] = process.argv.slice(2);
  mkdirSync(outDir, { recursive: true });
  const names = listFile
    ? JSON.parse(readFileSync(listFile, 'utf8'))
    : readdirSync(inDir).filter((f) => /\.(png|jpe?g)$/i.test(f));
  const report = {};
  for (const name of names) {
    try {
      const { png, info } = await polish(path.join(inDir, name));
      if (png) writeFileSync(path.join(outDir, name.replace(/\.(jpe?g)$/i, '.png')), png);
      report[name] = info;
    } catch (e) {
      report[name] = { flags: ['erro: ' + e.message] };
    }
  }
  writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
  const flagged = Object.values(report).filter((r) => r.flags?.length).length;
  console.log(`${names.length} imagens tratadas; ${flagged} com aviso`);
}
