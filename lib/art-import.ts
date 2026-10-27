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

const SKIP =
  /^[A-Z]{1,3}$|V[AÁ]LIDAS|SOMENTE|OFERTAS?$|MERCADO|PADARIA|PADR[AÃ]O|^CADA$|^KG$|^R\$|^UN$/;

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

/** Distância de edição (para reconhecer o nome da loja lido com erros: "PADRAL", "ADARIA"). */
function edits(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return d[a.length][b.length];
}
const HEADER = ['PADARIA', 'PADRAO', 'MERCADO'];
const plain = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9/]/g, '');

/** Tira do nome o cabeçalho da loja, a data e as palavras da validade lidos por engano. */
export function cleanName(text: string) {
  const out = text
    .toUpperCase()
    .split(/\s+/)
    .filter((t) => {
      const p = plain(t);
      if (!p) return false;
      if (/\d{1,2}\/\d{1,2}/.test(p) || /^(DIA|VALIDAS|SOMENTE|OFERTAS?)$/.test(p)) return false;
      return !HEADER.some((h) => p.length >= 4 && (h.includes(p) || edits(p, h) <= 2));
    });
  // Letras soltas que sobram do cabeçalho no começo ("E", "X<").
  while (out.length && plain(out[0]).length < 2) out.shift();
  return out.join(' ');
}

/** Validade escrita na arte ("SOMENTE DIA 27/10/2026", "VÁLIDAS 24 E 25/10") → "27/10". */
export function validityOf(texts: string[]) {
  const count = new Map<string, number>();
  for (const t of texts) {
    const m = t
      .toUpperCase()
      .match(/(\d{1,2}(?:\s*(?:E|A|,)\s*\d{1,2})*\s*\/\s*\d{1,2})(?:\/\d{2,4})?/);
    if (!m) continue;
    const v = m[1]
      .replace(/\s*\/\s*/, '/')
      .replace(/\s+/g, ' ')
      .toLowerCase();
    count.set(v, (count.get(v) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

export type Blob_ = { x0: number; y0: number; x1: number; y1: number; px: number[] };
export type Seal = {
  reais: Blob_[];
  cents: Blob_[];
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

/** Manchas claras (amarelo/branco dos algarismos do selo) conectadas na página inteira. */
function brightBlobs(src: HTMLCanvasElement) {
  const w = src.width,
    h = src.height;
  const p = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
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
    // Manchas enormes (fotos amarelas) e pontinhos ficam de fora.
    if (bl.px.length > 8 && bl.y1 - bl.y0 < h * 0.2) blobs.push(bl);
  }
  return blobs;
}

/**
 * Selos de preço: algarismo grande (reais) com dois algarismos pequenos no alto à direita
 * (centavos). Esse desenho só aparece no preço, então logos, fotos e textos ficam de fora.
 */
export function findSeals(blobs: Blob_[], minH: number): Seal[] {
  const H = (b: Blob_) => b.y1 - b.y0 + 1;
  const seals: Seal[] = [];
  const used = new Set<Blob_>();
  for (const b of blobs) {
    const h = H(b);
    if (h < minH || used.has(b)) continue;
    const w = b.x1 - b.x0 + 1;
    // Até 3 algarismos grudados numa mancha só (ex.: "39").
    if (w > h * 2.2) continue;
    const cents = blobs
      .filter(
        (c) =>
          c.x0 > b.x1 &&
          c.x0 < b.x1 + h * 1.4 &&
          // Centavos alinhados ao topo dos reais ou um pouco acima (sobrescritos).
          c.y0 > b.y0 - h * 0.35 &&
          c.y0 < b.y0 + h * 0.2 &&
          H(c) > h * 0.25 &&
          H(c) < h * 0.7,
      )
      .sort((x, y) => x.x0 - y.x0);
    // Dois algarismos dos centavos (a vírgula é pequena e baixa demais para entrar).
    const digits = cents.filter((c) => H(c) > h * 0.3 && c.x1 - c.x0 + 1 > H(c) * 0.4);
    if (digits.length < 2) continue;
    const cc = digits.slice(0, 2);
    // Reais: este algarismo e os de mesma altura logo à esquerda.
    // Algarismo do mesmo tamanho colado (à esquerda ou à direita) faz parte dos reais.
    const beside = (o: Blob_, ref: Blob_, side: -1 | 1) =>
      (side < 0
        ? o.x1 < ref.x0 && ref.x0 - o.x1 < h * 0.35
        : o.x0 > ref.x1 && o.x0 - ref.x1 < h * 0.35) &&
      Math.abs(H(o) - h) < h * 0.15 &&
      Math.abs(o.y0 - b.y0) < h * 0.15;
    // Começa sempre pelo último algarismo dos reais (o "9" de "39", não o "3").
    if (blobs.some((o) => o !== b && beside(o, b, 1))) continue;
    const reais = [b];
    for (;;) {
      const left = reais[0];
      const prev = blobs.find((o) => !reais.includes(o) && beside(o, left, -1));
      if (!prev) break;
      reais.unshift(prev);
    }
    // Já há um selo com estes reais (o algarismo da esquerda também casou): fica o mais longo.
    if (reais.some((r) => used.has(r))) continue;
    [...reais, ...cc].forEach((x) => used.add(x));
    seals.push({
      reais,
      cents: cc,
      x0: reais[0].x0,
      y0: Math.min(b.y0, ...cc.map((c) => c.y0)),
      x1: cc[1].x1,
      y1: b.y1,
    });
  }
  // Um selo "contido" em outro (ex.: 9 sozinho dentro de 39) sai.
  return seals.filter(
    (s) =>
      !seals.some(
        (o) =>
          o !== s &&
          o.reais.length > s.reais.length &&
          o.reais.includes(s.reais[s.reais.length - 1]),
      ),
  );
}

/**
 * Nome do produto de um selo: a linha de texto logo acima dele (ou à esquerda, na grade
 * do encarte) e as que continuam o nome para cima, até 4 linhas.
 */
export function nameFor(seal: Seal, segs: { text: string; bbox: Bbox }[], taken: Set<number>) {
  const sh = seal.y1 - seal.y0;
  const sw = seal.x1 - seal.x0;
  const near = (b: Bbox, top: number) =>
    b.x1 > seal.x0 - sw * 1.3 && b.x0 < seal.x1 + sw * 0.3 && b.y1 <= top + sh * 0.3;
  const pick: number[] = [];
  let top = seal.y0;
  for (let k = 0; k < 4; k++) {
    let best = -1;
    for (const [i, s] of segs.entries()) {
      if (taken.has(i) || pick.includes(i) || !near(s.bbox, top)) continue;
      const lh = s.bbox.y1 - s.bbox.y0;
      const gap = top - s.bbox.y1;
      // Primeira linha pode estar um pouco longe do selo; as seguintes vêm coladas.
      if (gap > (k ? lh * 1.2 : Math.max(sh * 1.5, lh * 4))) continue;
      if (best < 0 || s.bbox.y1 > segs[best].bbox.y1) best = i;
    }
    if (best < 0) break;
    pick.push(best);
    top = segs[best].bbox.y0;
  }
  pick.forEach((i) => taken.add(i));
  return pick
    .reverse()
    .map((i) => segs[i].text)
    .join(' ');
}

/** Desenha as manchas em preto no branco, na escala para ~90 px de altura (sem falhas). */
function paint(blobs: Blob_[], w: number) {
  const x0 = Math.min(...blobs.map((b) => b.x0)),
    y0 = Math.min(...blobs.map((b) => b.y0)),
    x1 = Math.max(...blobs.map((b) => b.x1)),
    y1 = Math.max(...blobs.map((b) => b.y1));
  const bw = x1 - x0 + 1,
    bh = y1 - y0 + 1;
  // Primeiro no tamanho original, pixel a pixel; depois redimensiona com suavização.
  const raw = document.createElement('canvas');
  raw.width = bw;
  raw.height = bh;
  const r = raw.getContext('2d')!;
  const img = r.createImageData(bw, bh);
  img.data.fill(255);
  for (const b of blobs)
    for (const j of b.px) {
      const o = ((((j / w) | 0) - y0) * bw + ((j % w) - x0)) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = 0;
    }
  r.putImageData(img, 0, 0);
  const k = 90 / bh,
    pad = 20;
  const c = document.createElement('canvas');
  c.width = Math.round(bw * k + pad * 2);
  c.height = Math.round(bh * k + pad * 2);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(raw, pad, pad, bw * k, bh * k);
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
  const texts: string[] = [];
  try {
    for (const [n, c] of canvases.entries()) {
      progress(`Lendo a página ${n + 1} de ${canvases.length}…`);
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        tessedit_char_whitelist: '',
      });
      const { data } = await worker.recognize(c);
      // Só palavras lidas com segurança (textos de embalagem e fundos costumam vir tortos).
      const words = ((data.words ?? []) as (Word & { confidence: number })[]).filter(
        (w) => w.confidence > 55,
      );
      texts.push(...(data.lines ?? []).map((l: { text: string }) => l.text));
      const segs = descriptions(words);
      const blobs = brightBlobs(c);
      // Ordem de leitura: linha a linha (selos com topo parecido), da esquerda para a direita.
      const seals = findSeals(blobs, c.height * 0.015).sort((a, b) =>
        Math.abs(a.y0 - b.y0) < (a.y1 - a.y0) * 0.6 ? a.x0 - b.x0 : a.y0 - b.y0,
      );
      await worker.setParameters({
        // Palavra única: lê bem tanto "9" quanto "24" (linha/caractere erram dígitos soltos).
        tessedit_pageseg_mode: PSM.SINGLE_WORD,
        tessedit_char_whitelist: '0123456789',
      });
      const taken = new Set<number>();
      const read = async (b: Blob_[]) =>
        (await worker.recognize(paint(b, c.width))).data.text.replace(/\D/g, '');
      for (const seal of seals) {
        const name = cleanName(nameFor(seal, segs, taken));
        if (!/[A-ZÀ-Ú]{3}/.test(name)) continue;
        const reais = await read(seal.reais),
          cents = (await read(seal.cents)).slice(0, 2).padEnd(2, '0');
        lines.push(`${name} ${reais ? `${Number(reais)},${cents}` : ''}`.trim());
      }
    }
  } finally {
    await worker.terminate();
  }
  return { lines, validity: validityOf(texts) };
}
