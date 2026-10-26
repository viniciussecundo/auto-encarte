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

const SKIP = /OFERTAS?\s+V[AÁ]LIDAS|MERCADO|PADR[AÃ]O|^CADA$|^KG$|^R\$|^UN$/;

/** Junta palavras da mesma linha e separa em nomes quando o espaço entre elas é grande. */
export function descriptions(words: Word[]) {
  const ws = words
    .filter((w) => /[A-ZÀ-Ú]{2}/.test(w.text) && w.text === w.text.toUpperCase())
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
      const text = cur.map((w) => w.text).join(' ').trim();
      if (text.length >= 4 && !SKIP.test(text))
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
  const d = raw.replace(/[^\d,]/g, '');
  const m = d.match(/(\d{1,4}),(\d{2})/);
  if (m) return `${m[1]},${m[2]}`;
  const only = d.replace(/,/g, '');
  if (only.length < 3 || only.length > 6) return '';
  return `${Number(only.slice(0, -2))},${only.slice(-2)}`;
}

/** Recorte do selo de preço com só os algarismos claros (amarelo/branco) em preto. */
function sealCrop(src: HTMLCanvasElement, b: Bbox) {
  const c = document.createElement('canvas');
  const w = Math.max(1, Math.round(b.x1 - b.x0)),
    h = Math.max(1, Math.round(b.y1 - b.y0));
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, b.x0, b.y0, w, h, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h);
  const p = img.data;
  for (let i = 0; i < p.length; i += 4) {
    const bright = p[i] > 170 && p[i + 1] > 140 && p[i] + p[i + 1] > 2.6 * p[i + 2];
    const v = bright ? 0 : 255;
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  g.putImageData(img, 0, 0);
  return c;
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
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: '' });
      const { data } = await worker.recognize(c);
      const words = (data.words ?? []) as Word[];
      const items = descriptions(words);
      // Largura de cada coluna: até o próximo nome na mesma linha (ou 1/4 da página).
      const colW = c.width / 4;
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: '0123456789,',
      });
      for (const it of items) {
        const h = it.bbox.y1 - it.bbox.y0;
        const box = {
          x0: Math.max(0, it.bbox.x0 - h),
          y0: it.bbox.y1,
          x1: Math.min(c.width, it.bbox.x0 + colW),
          y1: Math.min(c.height, it.bbox.y1 + h * 5),
        };
        const r = await worker.recognize(sealCrop(c, box));
        lines.push(`${it.text} ${priceText(r.data.text)}`.trim());
      }
    }
  } finally {
    await worker.terminate();
  }
  return lines;
}
