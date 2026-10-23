/**
 * Ferramentas de recorte das fotos de produto: fundo automático, varinha (apaga a região da
 * cor clicada), borracha/restaurar com pincel e corte retangular. Tudo trabalha em ImageData.
 */
type RGB = [number, number, number];

/** Cor predominante da borda (e não a média): faixas e selos encostados não mudam o tom. */
export function borderColor(src: ImageData): RGB {
  const { width: w, height: h, data: d } = src;
  const groups = new Map<number, { n: number; r: number; g: number; b: number }>();
  const add = (i: number) => {
    if (d[i * 4 + 3] < 8) return;
    const key = ((d[i * 4] >> 4) << 8) | ((d[i * 4 + 1] >> 4) << 4) | (d[i * 4 + 2] >> 4);
    const g = groups.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    g.n++;
    g.r += d[i * 4];
    g.g += d[i * 4 + 1];
    g.b += d[i * 4 + 2];
    groups.set(key, g);
  };
  for (let x = 0; x < w; x++) {
    add(x);
    add((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    add(y * w);
    add(y * w + w - 1);
  }
  const top = [...groups.values()].sort((a, b) => b.n - a.n)[0];
  return top ? [top.r / top.n, top.g / top.n, top.b / top.n] : [255, 255, 255];
}

/**
 * Apaga a região da cor `color` alcançável a partir das sementes, com borda suave.
 * Só o que está conectado some: o branco de dentro da embalagem fica.
 */
function flood(
  d: Uint8ClampedArray,
  w: number,
  h: number,
  seeds: number[],
  color: RGB,
  tol: number,
) {
  const dist = (i: number) =>
    Math.hypot(d[i * 4] - color[0], d[i * 4 + 1] - color[1], d[i * 4 + 2] - color[2]);
  const soft = tol * 1.6;
  const seen = new Uint8Array(w * h);
  const stack = [...seeds];
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    seen[i] = 1;
    if (d[i * 4 + 3] !== 0) {
      const k = dist(i);
      if (k > soft) continue;
      if (k > tol) {
        // Borda do produto: semitransparente para não serrilhar; não espalha.
        d[i * 4 + 3] = Math.round((d[i * 4 + 3] * (k - tol)) / (soft - tol));
        continue;
      }
      d[i * 4 + 3] = 0;
    }
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
}

/** Fundo automático: apaga, a partir das bordas, a cor que mais aparece nelas. */
export function removeBackground(src: ImageData, tolerance = 40): ImageData {
  const { width: w, height: h } = src;
  const d = new Uint8ClampedArray(src.data);
  const seeds: number[] = [];
  for (let x = 0; x < w; x++) seeds.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) seeds.push(y * w, y * w + w - 1);
  flood(d, w, h, seeds, borderColor(src), tolerance);
  return new ImageData(d, w, h);
}

/** Varinha: apaga a região da cor do ponto clicado (ex.: uma faixa ou um fundo de outra cor). */
export function wandErase(src: ImageData, x: number, y: number, tolerance = 40): ImageData {
  const { width: w, height: h } = src;
  const d = new Uint8ClampedArray(src.data);
  const px = Math.round(x),
    py = Math.round(y);
  if (px < 0 || py < 0 || px >= w || py >= h) return src;
  const i = py * w + px;
  flood(d, w, h, [i], [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]], tolerance);
  return new ImageData(d, w, h);
}

/**
 * Pincel: apaga (alfa 0) ou restaura (volta o pixel da foto original) num círculo.
 * Altera `img` no lugar, para o traço ser rápido.
 */
export function brush(
  img: ImageData,
  original: ImageData,
  x: number,
  y: number,
  radius: number,
  erase: boolean,
) {
  const { width: w, height: h, data: d } = img;
  const r2 = radius * radius;
  for (let py = Math.max(0, Math.floor(y - radius)); py <= Math.min(h - 1, y + radius); py++)
    for (let px = Math.max(0, Math.floor(x - radius)); px <= Math.min(w - 1, x + radius); px++) {
      if ((px - x) ** 2 + (py - y) ** 2 > r2) continue;
      const k = (py * w + px) * 4;
      if (erase) d[k + 3] = 0;
      else for (let c = 0; c < 4; c++) d[k + c] = original.data[k + c];
    }
}

/** Corte retangular (em px da imagem). */
export function crop(src: ImageData, box: { x: number; y: number; w: number; h: number }) {
  const x0 = Math.max(0, Math.round(box.x)),
    y0 = Math.max(0, Math.round(box.y));
  const w = Math.max(1, Math.min(src.width - x0, Math.round(box.w))),
    h = Math.max(1, Math.min(src.height - y0, Math.round(box.h)));
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((y0 + y) * src.width + x0) * 4;
    d.set(src.data.subarray(from, from + w * 4), y * w * 4);
  }
  return new ImageData(d, w, h);
}
