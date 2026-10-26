/**
 * Importa uma arte pronta (PDF ou imagem de encarte) e devolve a lista de ofertas em texto,
 * no mesmo formato colado do WhatsApp ("DESCRIÇÃO preço"), para conferir antes de analisar.
 * A Canva grava os produtos como imagem no PDF, então tudo passa por OCR (feito no
 * navegador, com os arquivos servidos pelo próprio site em /ocr).
 */
type Bbox = { x0: number; y0: number; x1: number; y1: number };
type Word = { text: string; bbox: Bbox };

export type ImportProgress = (msg: string) => void;

/** Páginas do arquivo como canvas (PDF: cada página a ~2000 px de altura). */
async function pagesOf(file: File): Promise<HTMLCanvasElement[]> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/ocr/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const out: HTMLCanvasElement[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 2000 / base.height });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
      out.push(c);
    }
    return out;
  }
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(Error('Não foi possível abrir a imagem.'));
      i.src = url;
    });
    const s = Math.min(2, 2000 / im.naturalHeight);
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * s);
    c.height = Math.round(im.naturalHeight * s);
    c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
    return [c];
  } finally {
    URL.revokeObjectURL(url);
  }
}

const SKIP = /^[A-Z]{1,3}$|OFERTAS?\s+V[AÁ]LIDAS|MERCADO|PADR[AÃ]O|^CADA$|^KG$|^R\$|^UN$/;

/** Junta palavras da mesma linha e separa em nomes quando o espaço entre elas é grande. */
export function descriptions(words: Word[]) {
  const ws = words
    .filter(
      (w) => /[A-ZÀ-Ú0-9]/.test(w.text) && !/[a-zà-ú]/.test(w.text) && w.bbox.y1 - w.bbox.y0 > 6,
    )
    .sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
  const lines: Word[][] = [];
  for (const w of ws) {
    const h = w.bbox.y1 - w.bbox.y0;
    const line = lines.find((l) => Math.abs(l[0].bbox.y0 - w.bbox.y0) < h * 0.5);
    if (line) line.push(w);
    else lines.push([w]);
  }
  const out: { text: string; bbox: Bbox }[] = [];
  for (const l of lines) {
    l.sort((a, b) => a.bbox.x0 - b.bbox.x0);
    let cur: Word[] = [];
    const flush = () => {
      if (!cur.length) return;
      const text = cur
        .map((w) => w.text)
        .join(' ')
        .trim();
      if (/[A-ZÀ-Ú]{3}/.test(text) && !SKIP.test(text))
        out.push({
          text,
          bbox: {
            x0: cur[0].bbox.x0,
            y0: Math.min(...cur.map((w) => w.bbox.y0)),
            x1: cur[cur.length - 1].bbox.x1,
            y1: Math.max(...cur.map((w) => w.bbox.y1)),
          },
        });
      cur = [];
    };
    for (const w of l) {
      const prev = cur[cur.length - 1];
      const h = w.bbox.y1 - w.bbox.y0;
      if (prev && w.bbox.x0 - prev.bbox.x1 > h * 0.9) flush();
      cur.push(w);
    }
    flush();
  }
  return out;
}

/** "998" → "9,98"; "24,90" fica igual. */
export function priceText(raw: string) {
  // "R$" costuma sair como "RS"/"R5": tira antes de juntar os algarismos.
  const d = raw
    .toUpperCase()
    .replace(/R\s*[$S5]/g, ' ')
    .replace(/O/g, '0')
    .replace(/[^\d,]/g, '');
  const m = d.match(/(\d{1,4}),(\d{2})/);
  if (m) return `${m[1]},${m[2]}`;
  const only = d.replace(/,/g, '');
  if (only.length < 3 || only.length > 6) return '';
  return `${Number(only.slice(0, -2))},${only.slice(-2)}`;
}

type Blob_ = { x0: number; y0: number; x1: number; y1: number; px: number[] };

/** Manchas claras (amarelo/branco do selo) conectadas, achadas na área abaixo do nome. */
function brightBlobs(src: HTMLCanvasElement, b: Bbox) {
  const w = Math.max(1, Math.round(b.x1 - b.x0)),
    h = Math.max(1, Math.round(b.y1 - b.y0));
  const p = src
    .getContext('2d', { willReadFrequently: true })!
    .getImageData(Math.round(b.x0), Math.round(b.y0), w, h).data;
  const on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = p[i * 4],
      g = p[i * 4 + 1],
      bl = p[i * 4 + 2];
    on[i] = r > 170 && g > 140 && r + g > 2.6 * bl ? 1 : 0;
  }
  const blobs: Blob_[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (on[i] !== 1) continue;
    const bl: Blob_ = { x0: w, y0: h, x1: 0, y1: 0, px: [] };
    on[i] = 2;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % w,
        y = (j / w) | 0;
      bl.px.push(j);
      if (x < bl.x0) bl.x0 = x;
      if (x > bl.x1) bl.x1 = x;
      if (y < bl.y0) bl.y0 = y;
      if (y > bl.y1) bl.y1 = y;
      for (const n of [j - 1, j + 1, j - w, j + w])
        if (n >= 0 && n < w * h && on[n] === 1 && Math.abs((n % w) - x) <= 1) {
          on[n] = 2;
          stack.push(n);
        }
    }
    if (bl.px.length > 8) blobs.push(bl);
  }
  return { blobs, w };
}

/** Desenha as manchas em preto no branco, ampliadas para a altura de ~90 px. */
function paint(blobs: Blob_[], w: number) {
  const x0 = Math.min(...blobs.map((b) => b.x0)),
    y0 = Math.min(...blobs.map((b) => b.y0)),
    x1 = Math.max(...blobs.map((b) => b.x1)),
    y1 = Math.max(...blobs.map((b) => b.y1));
  const k = Math.max(1, Math.min(8, Math.round(90 / (y1 - y0 + 1)))),
    pad = 20;
  const c = document.createElement('canvas');
  c.width = (x1 - x0 + 1) * k + pad * 2;
  c.height = (y1 - y0 + 1) * k + pad * 2;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000';
  for (const b of blobs)
    for (const j of b.px)
      g.fillRect(pad + ((j % w) - x0) * k, pad + (((j / w) | 0) - y0) * k, k, k);
  return c;
}

/**
 * Selo "R$ 9 ,98 CADA": os algarismos grandes são os reais; os pequenos no alto, à direita
 * deles, são os centavos. Cada parte é lida sozinha (misturadas, a leitura erra).
 */
function sealParts(src: HTMLCanvasElement, b: Bbox) {
  const { blobs, w } = brightBlobs(src, b);
  if (!blobs.length) return null;
  const H = Math.max(...blobs.map((x) => x.y1 - x.y0));
  const big = blobs.filter((x) => x.y1 - x.y0 >= H * 0.7);
  if (!big.length) return null;
  const bx1 = Math.max(...big.map((x) => x.x1)),
    by0 = Math.min(...big.map((x) => x.y0));
  const cents = blobs.filter(
    (x) =>
      x.x0 > bx1 - 2 && x.y1 - x.y0 >= H * 0.25 && x.y1 - x.y0 < H * 0.7 && x.y0 < by0 + H * 0.35,
  );
  return {
    reais: paint(big, w),
    cents: cents.length ? paint(cents, w) : null,
  };
}

export async function importArt(file: File, progress: ImportProgress = () => {}) {
  progress('Abrindo o arquivo…');
  const canvases = await pagesOf(file);
  progress('Carregando a leitura de texto…');
  const { createWorker, PSM } = await import('tesseract.js');
  const worker = await createWorker('por', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr',
    langPath: '/ocr',
    gzip: true,
  });
  const lines: string[] = [];
  try {
    for (const [n, c] of canvases.entries()) {
      progress(`Lendo a página ${n + 1} de ${canvases.length}…`);
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        tessedit_char_whitelist: '',
      });
      const { data } = await worker.recognize(c);
      const words = (data.words ?? []) as Word[];
      const items = descriptions(words);
      // Largura de cada coluna: até o próximo nome na mesma linha (ou 1/4 da página).
      const colW = c.width / 4;
      await worker.setParameters({
        // Palavra única: lê bem tanto "9" quanto "24" (linha/caractere erram dígitos soltos).
        tessedit_pageseg_mode: PSM.SINGLE_WORD,
        tessedit_char_whitelist: '0123456789',
      });
      for (const it of items) {
        const h = it.bbox.y1 - it.bbox.y0;
        const box = {
          x0: Math.max(0, it.bbox.x0 - h),
          y0: it.bbox.y1,
          x1: Math.min(c.width, it.bbox.x0 + colW),
          y1: Math.min(c.height, it.bbox.y1 + h * 5),
        };
        const seal = sealParts(c, box);
        const read = async (x: HTMLCanvasElement | null) =>
          x ? (await worker.recognize(x)).data.text.replace(/\D/g, '') : '';
        const reais = seal ? await read(seal.reais) : '',
          cents = seal ? (await read(seal.cents)).slice(0, 2).padEnd(2, '0') : '';
        lines.push(`${it.text} ${reais ? `${Number(reais)},${cents}` : ''}`.trim());
      }
    }
  } finally {
    await worker.terminate();
  }
  return lines;
}
