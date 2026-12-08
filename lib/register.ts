/**
 * Cadastro de encarte e de gôndola a partir da arte em branco (PDF ou imagem): lê a grade
 * de espaços do encarte e os 2 cartazes da folha de gôndola. Funções puras sobre os pixels,
 * para rodar no navegador e nos testes.
 */
import type { Box, Slot } from './encarte';

export type Pixels = { width: number; height: number; data: Uint8ClampedArray };

const luma = (d: Uint8ClampedArray, i: number) =>
  0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
const sat = (d: Uint8ClampedArray, i: number) =>
  Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
const isWhite = (d: Uint8ClampedArray, i: number) => luma(d, i) > 228 && sat(d, i) < 30;
/** Linha da grade: cinza (sem cor), mais escura que o fundo branco. */
const isGray = (d: Uint8ClampedArray, i: number) => {
  const l = luma(d, i);
  return l > 80 && l <= 228 && sat(d, i) < 40;
};

/** Trechos contínuos de índices em que `ok` vale, com tolerância a buracos de `gap`. */
function runs(n: number, ok: (i: number) => boolean, gap = 2) {
  const out: [number, number][] = [];
  let start = -1,
    last = -1;
  for (let i = 0; i < n; i++) {
    if (!ok(i)) continue;
    if (start < 0 || i - last > gap + 1) {
      if (start >= 0) out.push([start, last]);
      start = i;
    }
    last = i;
  }
  if (start >= 0) out.push([start, last]);
  return out;
}

/**
 * Cor mais frequente (com saturação) e escura num trecho de linhas: o tom da campanha para o
 * selo. Escura porque o preço sai em amarelo por cima.
 */
function mainColor(px: Pixels, y0: number, y1: number, fallback: string) {
  const count = new Map<number, number>();
  const { width, data } = px;
  for (let y = Math.max(0, y0); y < Math.min(px.height, y1); y += 2)
    for (let x = 0; x < width; x += 3) {
      const i = (y * width + x) * 4;
      if (sat(data, i) < 70 || luma(data, i) > 130) continue;
      const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  let best = -1,
    n = 0;
  for (const [k, c] of count) if (c > n) [best, n] = [k, c];
  if (best < 0) return fallback;
  const ch = (v: number) => ((v << 4) | 8).toString(16).padStart(2, '0');
  return ('#' + ch(best >> 8) + ch((best >> 4) & 15) + ch(best & 15)).toUpperCase();
}

/**
 * Encarte: a área branca da grade e as linhas cinza que a dividem. Devolve os espaços
 * (frações da arte), a faixa da validade e a cor do selo; null se não achar grade.
 */
export function detectGrid(px: Pixels) {
  const { width: W, height: H, data } = px;
  const rowWhite = (y: number, x0 = 0, x1 = W) => {
    let n = 0;
    for (let x = x0; x < x1; x += 2) if (isWhite(data, (y * W + x) * 4)) n++;
    return n / Math.ceil((x1 - x0) / 2);
  };
  // Área da grade: o maior trecho de linhas com bastante branco.
  const area = runs(H, (y) => rowWhite(y) > 0.3, Math.round(H * 0.01)).sort(
    (a, b) => b[1] - b[0] - (a[1] - a[0]),
  )[0];
  if (!area || area[1] - area[0] < H * 0.3) return null;
  const [top, bottom] = area;
  const colWhite = (x: number) => {
    let n = 0;
    for (let y = top; y <= bottom; y += 2) if (isWhite(data, (y * W + x) * 4)) n++;
    return n / Math.ceil((bottom - top + 1) / 2);
  };
  const cols = runs(W, (x) => colWhite(x) > 0.3, Math.round(W * 0.01)).sort(
    (a, b) => b[1] - b[0] - (a[1] - a[0]),
  )[0];
  if (!cols) return null;
  const [left, right] = cols;
  const grayRow = (y: number) => {
    let n = 0;
    for (let x = left; x <= right; x += 2) if (isGray(data, (y * W + x) * 4)) n++;
    return n / Math.ceil((right - left + 1) / 2);
  };
  const grayCol = (x: number, y0 = top, y1 = bottom) => {
    let n = 0;
    for (let y = y0; y <= y1; y += 2) if (isGray(data, (y * W + x) * 4)) n++;
    return n / Math.ceil((y1 - y0 + 1) / 2);
  };
  const mid = (r: [number, number]) => (r[0] + r[1]) / 2;
  const cut = (lines: number[], a: number, b: number, min: number) => {
    const out = [a];
    for (const v of [...lines, b]) if (v - out[out.length - 1] >= min) out.push(v);
    // A última divisória perto da borda vira a própria borda.
    if (b - out[out.length - 1] < min) out[out.length - 1] = b;
    else if (out[out.length - 1] !== b) out.push(b);
    return out;
  };
  const ys = cut(
    runs(bottom - top + 1, (i) => grayRow(top + i) > 0.5).map((r) => top + mid(r)),
    top,
    bottom,
    H * 0.04,
  );
  // Colunas lidas em cada linha: cada faixa pode ter a sua divisão (ex.: faixa de 2 no meio).
  const rowCols = (y0: number, y1: number) => {
    const pad = Math.round((y1 - y0) * 0.08);
    const a = Math.round(y0 + pad),
      b = Math.round(y1 - pad);
    return cut(
      runs(right - left + 1, (i) => grayCol(left + i, a, b) > 0.35).map((r) => left + mid(r)),
      left,
      right,
      W * 0.06,
    );
  };
  const rows = ys.length - 1;
  const xsOf = Array.from({ length: rows }, (_, r) => rowCols(ys[r], ys[r + 1]));
  const columns = Math.max(...xsOf.map((x) => x.length - 1));
  const total = xsOf.reduce((n, x) => n + x.length - 1, 0);
  if (rows < 1 || columns < 1 || total > 60) return null;
  const slots: Omit<Slot, 'id'>[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0, xs = xsOf[r]; c < xs.length - 1; c++)
      slots.push({
        x: xs[c] / W,
        y: ys[r] / H,
        w: (xs[c + 1] - xs[c]) / W,
        h: (ys[r + 1] - ys[r]) / H,
        image: { x: 0.03, y: 0.03, w: 0.94, h: 0.59 },
        description: { x: 0.04, y: 0.63, w: 0.92, h: 0.14 },
        price: { x: 0.35, y: 0.78, w: 0.61, h: 0.2 },
      });
  // Validade: no cabeçalho (ou no rodapé, se o cabeçalho for curto).
  const head = top / H,
    foot = (H - bottom) / H;
  const validity: Box =
    head >= foot
      ? { x: 0.33, y: head * 0.3, w: 0.4, h: Math.min(0.04, head * 0.5) }
      : { x: 0.2, y: bottom / H + foot * 0.25, w: 0.6, h: Math.min(0.04, foot * 0.5) };
  return {
    rows,
    columns,
    slots,
    validity,
    priceBg: mainColor(px, 0, top, '#ED1516'),
  };
}

/** Medidas de um cartaz de gôndola na folha A4 (px de 794×1123), como em gondola-molds. */
export type GondolaFit = {
  top: number;
  bottom: number;
  step: number;
  band: number;
  priceBg: string;
};

/**
 * Gôndola: folha A4 com 2 cartazes. Acha o espaço branco do produto de cada um (abaixo do
 * cabeçalho) e a faixa da validade logo abaixo dele.
 */
export function detectGondola(px: Pixels): GondolaFit | null {
  const { width: W, height: H, data } = px;
  const rowWhite = (y: number) => {
    let n = 0;
    for (let x = Math.round(W * 0.05); x < W * 0.95; x += 3)
      if (isWhite(data, (y * W + x) * 4)) n++;
    return n / Math.ceil((W * 0.9) / 3);
  };
  const white = runs(H, (y) => rowWhite(y) > 0.6, Math.round(H * 0.004)).filter(
    (r) => r[1] - r[0] > H * 0.15,
  );
  if (white.length < 2) return null;
  const [a, b] = white;
  // Faixa da validade: o trecho sem branco logo abaixo do espaço do primeiro cartaz.
  let bandEnd = a[1] + 1;
  // Até 60 px (na folha de 794×1123): sombras decorativas podem emendar com o próximo cartaz.
  const maxBand = a[1] + Math.round((60 * H) / 1123);
  while (bandEnd < Math.min(b[0], maxBand) && rowWhite(bandEnd) <= 0.6) bandEnd++;
  const k = 1123 / H;
  return {
    top: Math.round(a[0] * k),
    bottom: Math.round(a[1] * k),
    step: Math.round((b[0] - a[0]) * k),
    band: Math.max(20, Math.round((bandEnd - a[1]) * k)),
    priceBg: mainColor(px, 0, a[0], '#000000'),
  };
}

/**
 * Abre a arte enviada (PDF: 1ª página; ou imagem) num canvas com a largura pedida, para ler
 * os pixels e enviar ao servidor como imagem.
 */
export async function artToCanvas(file: File, width: number) {
  const c = document.createElement('canvas');
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/ocr/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
    return { canvas: c, fromPdf: true };
  }
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(Error('Não foi possível abrir a imagem.'));
      i.src = url;
    });
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    c.getContext('2d')!.drawImage(im, 0, 0);
    return { canvas: c, fromPdf: false };
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Pixels do canvas reduzidos (a leitura não precisa de resolução cheia). */
export function canvasPixels(canvas: HTMLCanvasElement, maxWidth = 1250): Pixels {
  const k = Math.min(1, maxWidth / canvas.width);
  const c = document.createElement('canvas');
  c.width = Math.round(canvas.width * k);
  c.height = Math.round(canvas.height * k);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(canvas, 0, 0, c.width, c.height);
  return { width: c.width, height: c.height, data: g.getImageData(0, 0, c.width, c.height).data };
}
