import {
  adjustment,
  layoutAdjust,
  priceStyleOf,
  validityLine,
  type PartKey,
  scaleBox,
  slotColors,
  layoutPages,
  moldProblems,
  type Mold,
  type Offer,
  type OfferBadge,
  canSpan,
  type Box,
  type Slot,
  type Artboard,
  type ExportOptions,
  exportPlan,
  frame as artFrame,
  hiddenShare,
  MOBILE,
} from './encarte';
import { exifTurned } from './image-size';
import { jpegPdf, type PdfPage } from './pdf';
import { FEED_H, FEED_W, feedCampaign, feedChunks, feedRows } from './feed';
export type ExportDownload = {
  warnings: string[];
  filename: string;
  saved: boolean;
  url?: string;
};
const cache = new Map<string, Promise<HTMLImageElement>>();
/** Maior canvas que o celular aceita com folga (o iPhone recusa acima de ~16,7 Mpx). */
export const MAX_CANVAS_PX = 16_000_000;
/**
 * Cor predominante da borda do fundo, para as faixas do modo Ajustar. Usa a cor mais frequente
 * (e não a média), para logotipos e selos encostados na borda não mudarem o tom.
 */
export function edgeColor(img: HTMLImageElement) {
  const N = 96;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const ctx = c.getContext('2d');
  if (!ctx) return '#ffffff';
  ctx.drawImage(img, 0, 0, N, N);
  const d = ctx.getImageData(0, 0, N, N).data;
  const groups = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < N; i++)
    for (const [x, y] of [
      [i, 0],
      [i, N - 1],
      [0, i],
      [N - 1, i],
    ]) {
      const k = (y * N + x) * 4;
      // Agrupa tons parecidos (passos de 16) e guarda a média real de cada grupo.
      const key = ((d[k] >> 4) << 8) | ((d[k + 1] >> 4) << 4) | (d[k + 2] >> 4);
      const g = groups.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      g.n++;
      g.r += d[k];
      g.g += d[k + 1];
      g.b += d[k + 2];
      groups.set(key, g);
    }
  const top = [...groups.values()].sort((a, b) => b.n - a.n)[0];
  if (!top) return '#ffffff';
  const hex = (v: number) =>
    Math.round(v / top.n)
      .toString(16)
      .padStart(2, '0');
  return '#' + hex(top.r) + hex(top.g) + hex(top.b);
}
/** Limite de imagens guardadas; as menos usadas saem primeiro (o navegador recarrega do cache HTTP). */
const CACHE_LIMIT = MOBILE ? 60 : 150;
function fetchImage(id: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    let retried = false;
    im.onload = () => resolve(im);
    im.onerror = () => {
      // Rede do celular oscilou: tenta mais uma vez antes de desistir.
      if (!retried) {
        retried = true;
        setTimeout(() => (im.src = '/api/assets/' + encodeURIComponent(id) + '?r=1'), 700);
        return;
      }
      reject(Error('Não foi possível carregar a imagem. Reabra a prévia ou confira a biblioteca.'));
    };
    im.src = '/api/assets/' + encodeURIComponent(id);
  });
}
function cached(key: string, load: () => Promise<HTMLImageElement>) {
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  while (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  const img = load();
  cache.set(key, img);
  img.catch(() => cache.delete(key));
  return img;
}
/** Entre uma folha e outra, no celular: as fotos já desenhadas não ficam acumulando. */
function dropPhotos() {
  for (const key of cache.keys()) if (key.startsWith('foto:')) cache.delete(key);
}
export function loadImage(id: string) {
  return cached(id, () => fetchImage(id));
}
/** Lado maior das fotos no celular: cobre a área da foto num cartaz de gôndola. */
const PHONE_PHOTO = 1200;
/**
 * Foto de produto. No celular ela é recortada e reduzida ao carregar: uma foto de câmera ocupa
 * uns 48 MB aberta, e uma dúzia delas fazia o navegador do aparelho fechar a página.
 */
function loadPhoto(id: string) {
  if (!MOBILE) return loadImage(id);
  return cached('foto:' + id, async () => {
    const light = await lightPhoto(id).catch(() => null);
    if (light) return light;
    const im = await fetchImage(id);
    const small = await shrink(im).catch(() => im);
    // Solta a original já, sem esperar a limpeza do navegador.
    if (small !== im) {
      im.onload = im.onerror = null;
      im.removeAttribute('src');
    }
    return small;
  });
}
/**
 * Abre a foto grande num bitmap que se fecha na hora. Com <img>, o Safari segura os 48 MB de
 * cada foto por mais um tempo, e numa geração de várias folhas isso somava centenas de MB.
 */
async function lightPhoto(id: string) {
  if (typeof createImageBitmap !== 'function') return null;
  const res = await fetch('/api/assets/' + encodeURIComponent(id));
  if (!res.ok) return null;
  const file = await res.blob();
  // Foto girada pela câmera: nem todo Safari endireita o bitmap; segue pelo caminho do <img>.
  if (exifTurned(new Uint8Array(await file.slice(0, 131072).arrayBuffer()))) return null;
  const bitmap = await createImageBitmap(file);
  let blob: Blob | null = file;
  try {
    if (Math.max(bitmap.width, bitmap.height) > PHONE_PHOTO) blob = await cropped(bitmap);
  } finally {
    bitmap.close();
  }
  return blob && (await blobImage(blob));
}
/** Só a área útil da foto (sem a borda vazia), no tamanho que o celular precisa. */
async function cropped(im: HTMLImageElement | ImageBitmap) {
  const b = trimmed(im);
  const k = Math.min(1, PHONE_PHOTO / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  try {
    c.width = Math.max(1, Math.round(b.width * k));
    c.height = Math.max(1, Math.round(b.height * k));
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, b.x, b.y, b.width, b.height, 0, 0, c.width, c.height);
    return await smallFile(c);
  } finally {
    release(c);
  }
}
/** Foto já reduzida: PNG se tem transparência, senão JPG, bem mais leve. */
async function smallFile(c: HTMLCanvasElement) {
  const probe = document.createElement('canvas');
  try {
    probe.width = probe.height = 64;
    const pg = probe.getContext('2d')!;
    pg.drawImage(c, 0, 0, 64, 64);
    const d = pg.getImageData(0, 0, 64, 64).data;
    let clear = false;
    for (let i = 3; i < d.length && !clear; i += 4) clear = d[i] < 250;
    return await new Promise<Blob | null>((ok) =>
      c.toBlob(ok, clear ? 'image/png' : 'image/jpeg', 0.92),
    );
  } finally {
    release(probe);
  }
}
async function blobImage(blob: Blob) {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((ok, no) => {
      const out = new Image();
      out.onload = () => ok(out);
      out.onerror = no;
      out.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function shrink(im: HTMLImageElement) {
  if (Math.max(im.naturalWidth, im.naturalHeight) <= PHONE_PHOTO) return im;
  const blob = await cropped(im);
  return blob ? await blobImage(blob) : im;
}

/** Fontes servidas pelo próprio site (public/fonts), carregadas antes de desenhar no canvas. */
const FONT_FILES: Record<string, string> = {
  Poppins: '/fonts/poppins-latin-700-normal.woff2',
  Montserrat: '/fonts/montserrat-latin-700-normal.woff2',
  Anton: '/fonts/anton-latin-400-normal.woff2',
  'Bebas Neue': '/fonts/bebas-neue-latin-400-normal.woff2',
  Oswald: '/fonts/oswald-latin-700-normal.woff2',
  'Roboto Condensed': '/fonts/roboto-condensed-latin-700-normal.woff2',
  'Barlow Condensed': '/fonts/barlow-condensed-latin-700-normal.woff2',
  'Archivo Black': '/fonts/archivo-black-latin-400-normal.woff2',
  'League Spartan': '/fonts/league-spartan-latin-700-normal.woff2',
};
/** Entrelinha medida nas artes da Canva para cada fonte. */
const LINE_HEIGHT: Record<string, number> = {
  Poppins: 0.95,
  Anton: 1.1,
  'Bebas Neue': 0.95,
  Oswald: 1.1,
};
const fonts = new Map<string, Promise<void>>();
function loadFont(name: string) {
  const file = FONT_FILES[name];
  if (!file || typeof FontFace === 'undefined') return Promise.resolve();
  if (!fonts.has(name))
    fonts.set(
      name,
      new FontFace(name, `url(${file})`, { weight: '700' })
        .load()
        .then((face) => {
          document.fonts.add(face);
        })
        .catch(() => {
          fonts.delete(name);
          throw Error('Não foi possível carregar a fonte ' + name + '. Tente novamente.');
        }),
    );
  return fonts.get(name)!;
}
/** Área útil da foto: ignora bordas brancas ou transparentes para o produto ocupar o espaço. */
const trims = new WeakMap<
  HTMLImageElement | ImageBitmap,
  { x: number; y: number; width: number; height: number }
>();
function trimmed(img: HTMLImageElement | ImageBitmap) {
  const cached = trims.get(img);
  if (cached) return cached;
  const full = { x: 0, y: 0, width: img.width, height: img.height };
  let box = full;
  try {
    const scale = Math.min(1, 400 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale)),
      h = Math.max(1, Math.round(img.height * scale));
    const small = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = small.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    release(small);
    let x0 = w,
      y0 = h,
      x1 = -1,
      y1 = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const empty = d[i + 3] < 16 || (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245);
        if (empty) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    if (x1 >= x0 && y1 >= y0)
      box = {
        x: Math.max(0, Math.floor(x0 / scale)),
        y: Math.max(0, Math.floor(y0 / scale)),
        width: Math.min(img.width, Math.ceil((x1 - x0 + 1) / scale)),
        height: Math.min(img.height, Math.ceil((y1 - y0 + 1) / scale)),
      };
  } catch {
    box = full;
  }
  trims.set(img, box);
  return box;
}
export function absolute(slot: Slot, box: Box, W: number, H: number) {
  return {
    x: (slot.x + box.x * slot.w) * W,
    y: (slot.y + box.y * slot.h) * H,
    w: box.w * slot.w * W,
    h: box.h * slot.h * H,
  };
}
/** Faixa do destaque ("OFERTA", "SÓ HOJE") no canto superior esquerdo do bloco. */
type KonvaNS = typeof import('konva').default;
type Layer = InstanceType<KonvaNS['Layer']>;
function drawRibbon(
  K: KonvaNS,
  layer: Layer,
  area: Box,
  h: NonNullable<Offer['highlight']>,
  font: string,
) {
  const size = Math.max(10, Math.min(area.h * 0.1, area.w * 0.06));
  const text = new K.Text({
    text: h.label,
    fontSize: size,
    fontFamily: font,
    fontStyle: 'bold',
    fill: '#FFFFFF',
  });
  const pad = size * 0.45;
  const w = Math.min(area.w * 0.9, text.width() + pad * 2),
    hh = size + pad * 1.2;
  const x = area.x + area.w * 0.02,
    y = area.y + area.h * 0.02;
  layer.add(
    new K.Rect({ x, y, width: w, height: hh, fill: h.color || '#E30613', cornerRadius: hh * 0.25 }),
  );
  text.setAttrs({ x, y: y + (hh - size) / 2, width: w, align: 'center' });
  layer.add(text);
}
/** Selo da oferta sobre a foto: imagem enviada ou um dos prontos (estrela, círculo, faixa). */
async function drawBadge(K: KonvaNS, layer: Layer, b: OfferBadge, photo: Box, area: Box) {
  const k = Math.min(3, Math.max(0.3, b.s ?? 1));
  const d = Math.min(area.w, area.h) * 0.36 * k;
  const left = b.corner === 'tl';
  const x = left ? photo.x : photo.x + photo.w - d,
    y = photo.y;
  if (b.asset) {
    const img = await loadImage(b.asset.id);
    const r = Math.min(d / img.width, d / img.height);
    layer.add(
      new K.Image({
        image: img,
        x: x + (d - img.width * r) / 2,
        y: y + (d - img.height * r) / 2,
        width: img.width * r,
        height: img.height * r,
      }),
    );
    return;
  }
  const fill = b.color || '#E30613';
  const shape = b.shape || 'circulo';
  let box = { x, y, w: d, h: d };
  if (shape === 'estrela')
    layer.add(
      new K.Star({
        x: x + d / 2,
        y: y + d / 2,
        numPoints: 14,
        innerRadius: d * 0.4,
        outerRadius: d / 2,
        fill,
      }),
    );
  else if (shape === 'circulo')
    layer.add(new K.Circle({ x: x + d / 2, y: y + d / 2, radius: d / 2, fill }));
  else {
    box = { x: left ? x : x - d * 0.4, y, w: d * 1.4, h: d * 0.55 };
    layer.add(
      new K.Rect({
        ...{ x: box.x, y: box.y, width: box.w, height: box.h },
        fill,
        cornerRadius: box.h * 0.2,
      }),
    );
  }
  const inner = shape === 'faixa' ? 0.9 : 0.62;
  const tw = box.w * inner,
    th = box.h * inner;
  const t = new K.Text({
    text: b.text || b.name,
    width: tw,
    align: 'center',
    fontFamily: 'Poppins',
    fontStyle: 'bold',
    fill: b.textColor || '#FFFFFF',
    lineHeight: 1,
    fontSize: th / 2,
  });
  while ((t.height() > th || t.getTextWidth() > tw) && t.fontSize() > 6)
    t.fontSize(t.fontSize() - 1);
  t.setAttrs({ x: box.x + (box.w - tw) / 2, y: box.y + (box.h - t.height()) / 2 });
  layer.add(t);
}
export async function compose(
  container: HTMLDivElement,
  m: Mold,
  offers: Offer[],
  validity: string,
  /** Arquivo final: o que estiver incompleto fica em branco, sem avisos na arte. */
  print = false,
  /** Tamanho da arte só para esta vez (exportação); sem ele vale o do molde. */
  artboard?: Artboard,
) {
  const K = (await import('konva')).default;
  await loadFont(m.style.font);
  if (m.style.priceFont) await loadFont(m.style.priceFont);
  if (m.style.validityFont) await loadFont(m.style.validityFont);
  // Selos prontos são escritos em Poppins.
  if (offers.some((o) => o.badge && !o.badge.asset)) await loadFont('Poppins');
  // Tudo abaixo é medido no tamanho do fundo (W×H); a camada leva a arte para a área de
  // trabalho com uma escala única, então nada é esticado. No tamanho original é a identidade.
  const f = artFrame(m, artboard);
  const W = f.W0,
    H = f.H0;
  const original = f.s === 1 && !f.ox && !f.oy && f.W === W && f.H === H;
  const band = original
    ? null
    : ((artboard ?? m.artboard)?.band ??
      m.style.bandColor ??
      edgeColor(await loadImage(m.background.id)));
  // Arquivo final: a imagem de saída é desenhada à parte (toCanvas), na resolução pedida; as
  // camadas daqui nem são usadas. Em tamanho cheio, só gastavam uns 100 MB por folha A4, e o
  // navegador do celular fechava a página.
  const screenRatio = K.pixelRatio;
  // Prévia: a camada nasce no tamanho da folha e só depois encolhe para a tela, quando recebe a
  // densidade do aparelho. Nascer já com ela gastava até 16 Mpx por camada, e o iPhone deixa a
  // prévia em branco quando falta memória para canvas.
  K.pixelRatio = print ? 0.05 : Math.min(MOBILE ? 0.25 : 1, Math.sqrt(MAX_CANVAS_PX / (f.W * f.H)));
  let stage: InstanceType<typeof K.Stage>, layer: InstanceType<typeof K.Layer>;
  try {
    stage = new K.Stage({ container, width: f.W, height: f.H });
    if (band) {
      const base = new K.Layer({ listening: false });
      base.add(new K.Rect({ width: f.W, height: f.H, fill: band }));
      stage.add(base);
    }
    layer = new K.Layer({ x: f.ox, y: f.oy, scaleX: f.s, scaleY: f.s });
    stage.add(layer);
    // Prévia no celular: a área de toque volta ao tamanho certo quando a folha encolhe para a tela.
    if (print || MOBILE) for (const l of stage.getLayers()) l.getHitCanvas().setSize(1, 1);
  } finally {
    K.pixelRatio = screenRatio;
  }
  const warnings: string[] = [];
  /** Caixas finais de cada produto (foto, nome, selo), para editar direto na prévia. */
  const boxes: {
    area: Box;
    photo: Box | null;
    name: Box;
    price: Box | null;
    parts: Record<PartKey, Box> | null;
  }[] = [];
  try {
    layer.add(new K.Rect({ width: W, height: H, fill: 'white' }));
    layer.add(new K.Image({ image: await loadImage(m.background.id), width: W, height: H }));
    // Elementos livres (texto, imagem, forma): os de trás logo acima do fundo.
    for (const e of m.elements ?? []) if (e.font) await loadFont(e.font);
    const drawElements = async (behind: boolean) => {
      for (const e of m.elements ?? []) {
        if (Boolean(e.behind) !== behind) continue;
        const w = e.w * W,
          h = e.h * H;
        // Gira pelo centro, como no Canva (x/y continuam sendo o canto do elemento sem giro).
        const g = new K.Group({
          x: e.x * W + w / 2,
          y: e.y * H + h / 2,
          offsetX: w / 2,
          offsetY: h / 2,
          rotation: e.rotation ?? 0,
          opacity: e.opacity ?? 1,
        });
        if (e.kind === 'rect')
          g.add(
            new K.Rect({
              width: w,
              height: h,
              fill: e.fill ?? '#e30613',
              cornerRadius: (Math.min(w, h) * (e.radius ?? 0)) / 100,
              stroke: e.stroke,
              strokeWidth: e.stroke ? Math.min(w, h) * 0.04 : 0,
            }),
          );
        else if (e.kind === 'ellipse')
          g.add(
            new K.Ellipse({
              x: w / 2,
              y: h / 2,
              radiusX: w / 2,
              radiusY: h / 2,
              fill: e.fill ?? '#e30613',
              stroke: e.stroke,
              strokeWidth: e.stroke ? Math.min(w, h) * 0.04 : 0,
            }),
          );
        else if (e.kind === 'image' && e.asset) {
          try {
            g.add(new K.Image({ image: await loadImage(e.asset.id), width: w, height: h }));
          } catch {
            warnings.push('Imagem do elemento não carregou.');
          }
        } else if (e.kind === 'text' && e.text) {
          const lines = e.text.split('\n').length;
          const font = e.font ?? m.style.font;
          const t = new K.Text({
            width: w,
            text: e.text,
            fontFamily: font,
            fontStyle: e.weight === 'normal' ? 'normal' : 'bold',
            fontSize: (h / lines) * 0.82,
            lineHeight: 1.05,
            fill: e.color ?? '#ffffff',
            align: e.align ?? 'center',
            wrap: 'none',
          });
          const widest = () => Math.max(...e.text!.split('\n').map((l) => t.measureSize(l).width));
          while (t.fontSize() > 4 && widest() > w) t.fontSize(t.fontSize() - 1);
          t.y((h - t.height()) / 2);
          if (e.stroke) {
            t.stroke(e.stroke);
            t.strokeWidth(t.fontSize() * 0.09);
            t.fillAfterStrokeEnabled(true);
          } else if (e.weight === 'black') {
            t.stroke(e.color ?? '#ffffff');
            t.strokeWidth(t.fontSize() * 0.055);
            t.lineJoin('round');
          }
          g.add(t);
        }
        layer.add(g);
      }
    };
    await drawElements(true);
    /** `line`: texto de uma linha só (partes do preço), reduz até caber na largura. */
    const fitText = (
      text: string,
      b: Box,
      size: number,
      color: string,
      align = 'left',
      line = false,
      font = m.style.font,
      weight = 'bold',
      fx: { stroke?: string; heavy?: boolean; shadow?: boolean } = {},
    ) => {
      // 'black': mesma fonte com contorno da própria cor (engrossa o traço, como na Canva).
      const heavy = weight === 'black' || fx.heavy;
      if (weight === 'black') weight = 'bold';
      const t = new K.Text({
        x: b.x,
        y: b.y,
        width: b.w,
        text,
        fontSize: size,
        fontFamily: font,
        fontStyle: weight,
        fill: color,
        lineHeight: LINE_HEIGHT[font] || 1.05,
        align,
        ...(line ? { wrap: 'none' } : {}),
      });
      // Contorno (ou traço extra grosso) ocupa espaço além da letra: entra na medida.
      const extra = () => t.fontSize() * (fx.stroke ? 0.09 : heavy ? 0.055 : 0);
      while (
        (t.height() > b.h || (line && t.measureSize(text).width + extra() > b.w)) &&
        t.fontSize() > size * (line ? 0.4 : 0.65)
      )
        t.fontSize(t.fontSize() - 1);
      // Descrição muito comprida: segue diminuindo e avisa, em vez de impedir o arquivo inteiro.
      if (!line && t.height() > b.h + 0.5) {
        while (t.height() > b.h && t.fontSize() > size * 0.35) t.fontSize(t.fontSize() - 0.5);
        if (t.height() <= b.h) warnings.push('Letra diminuída para caber: ' + text.slice(0, 50));
      }
      if (t.height() > b.h + 0.5) warnings.push('Texto não cabe: ' + text.slice(0, 50));
      t.height(b.h);
      if (!line) t.ellipsis(true);
      const fs = t.fontSize();
      if (fx.stroke) {
        // Contorno por trás do texto (não come a letra).
        t.stroke(fx.stroke);
        t.strokeWidth(fs * 0.09);
        t.fillAfterStrokeEnabled(true);
      } else if (heavy) {
        t.stroke(color);
        t.strokeWidth(fs * 0.055);
        t.lineJoin('round');
      }
      if (m.style.textShadow && fx.shadow) {
        t.shadowColor('#000000');
        t.shadowOpacity(0.35);
        t.shadowBlur(fs * 0.08);
        t.shadowOffset({ x: fs * 0.03, y: fs * 0.04 });
      }
      layer.add(t);
      return t;
    };
    // Faixa de validade; `validityBox` é a área realmente ocupada pelo texto (para editar na prévia).
    let validityBox: Box | null = null;
    /** Área do texto de cada faixa (gôndola: uma por cartaz), para editar qualquer uma. */
    const validityBoxes: Box[] = [];
    const line = validityLine(m.style, validity);
    if (line.trim())
      for (const [n, v] of [m.validity, ...(m.extraValidity ?? [])].entries()) {
        const vb = { x: v.x * W, y: v.y * H, w: v.w * W, h: v.h * H };
        const vt = fitText(
          line,
          vb,
          W * 0.017 * ((m.style.validitySize ?? 100) / 100),
          m.style.validityColor,
          'center',
          false,
          m.style.validityFont ?? m.style.font,
          'bold',
          { shadow: true },
        );
        const width = Math.max(40, ...vt.textArr.map((l) => l.width)),
          height = Math.max(1, vt.textArr.length) * vt.fontSize() * (vt.lineHeight() || 1);
        const pad = vt.fontSize() * 0.3;
        const area = {
          x: vb.x + (vb.w - width) / 2 - pad,
          y: vb.y - pad / 2,
          w: width + pad * 2,
          h: height + pad,
        };
        validityBoxes.push(area);
        if (!n) validityBox = area;
      }
    // Nome maior nos espaços grandes (ex.: oferta do dia ocupando duas linhas), se ligado.
    const areas = m.slots.map((x) => x.w * x.h).sort((a, b) => a - b);
    const typical = areas[Math.floor(areas.length / 2)] || 1;
    const nameGrow = (x: Box) =>
      m.style.nameAuto ? Math.min(1.8, Math.max(1, Math.sqrt((x.w * x.h) / typical))) : 1;
    for (let i = 0; i < Math.min(m.slots.length, offers.length); i++) {
      const o = offers[i];
      if (o.covered && offers[i - 1]?.highlight) {
        // Espaço tomado pelo destaque anterior: nada desenhado, nada para clicar.
        const none = { x: 0, y: 0, w: 0, h: 0 };
        boxes.push({ area: none, photo: null, name: none, price: null, parts: null });
        continue;
      }
      let s = m.slots[i];
      // Destaque com o espaço ao lado coberto: o bloco vira os dois espaços juntos.
      if (o.highlight && offers[i + 1]?.covered && canSpan(m, i)) {
        const next = m.slots[i + 1];
        s = { ...s, w: next.x + next.w - s.x, h: Math.max(s.h, next.h) };
      }
      const colors = slotColors(m, s, o),
        base = adjustment(o),
        size = o.highlight ? { ...base, price: base.price * 1.3 } : base;
      // Ajustes por produto crescem a partir do centro, sem sair do espaço.
      const area = { x: s.x * W, y: s.y * H, w: s.w * W, h: s.h * H };
      if (o.empty) {
        // Espaço livre: em branco no arquivo; na prévia, só um contorno para achar e colar.
        boxes.push({ area, photo: null, name: area, price: null, parts: null });
        if (!print)
          layer.add(
            new K.Rect({
              ...{ x: area.x + 6, y: area.y + 6, width: area.w - 12, height: area.h - 12 },
              stroke: '#94a3b8',
              strokeWidth: 2,
              dash: [10, 8],
            }),
            new K.Text({
              x: area.x,
              y: area.y + area.h / 2 - 12,
              width: area.w,
              text: 'ESPAÇO VAZIO',
              align: 'center',
              fontSize: Math.max(12, area.w * 0.06),
              fontStyle: 'bold',
              fill: '#94a3b8',
            }),
          );
        continue;
      }
      const imbox = scaleBox(absolute(s, s.image, W, H), size.image, area);
      if (!o.assets.length && !print) {
        layer.add(
          new K.Rect({
            x: imbox.x,
            y: imbox.y,
            width: imbox.w,
            height: imbox.h,
            fill: '#fff4de',
            stroke: '#ddaa40',
            dash: [8, 6],
          }),
        );
        fitText('IMAGEM PENDENTE', imbox, W * 0.013, '#946019', 'center');
      }
      // Foto pode ser deslocada dentro do bloco e repetida lado a lado; o que passar do bloco é cortado.
      const photos = Array.from({ length: size.copies }, () => o.assets).flat();
      const shifted = {
        ...imbox,
        x: imbox.x + size.imageX * area.w,
        y: imbox.y + size.imageY * area.h,
      };
      const group = new K.Group({
        clipX: area.x,
        clipY: area.y,
        clipWidth: area.w,
        clipHeight: area.h,
      });
      layer.add(group);
      let bounds: Box | null = null;
      for (let j = 0; j < photos.length; j++) {
        // Na prévia, uma foto que não carrega não pode sumir com a folha inteira.
        const img = await loadPhoto(photos[j].id).catch((e) => {
          if (print)
            throw Error(
              `A foto de "${o.description.slice(0, 50) || 'oferta ' + (i + 1)}" não carregou. ` +
                'Tente de novo; se continuar, troque a foto dessa oferta.',
              { cause: e },
            );
          return null;
        });
        if (!img) {
          warnings.push(`Oferta ${i + 1}: a foto não carregou.`);
          continue;
        }
        const crop = trimmed(img);
        // Cópias da mesma foto se sobrepõem um pouco, como na arte da Canva, para crescer mais.
        const step = size.copies > 1 ? 0.6 : 1;
        const part = shifted.w / (1 + (photos.length - 1) * step);
        const ratio = Math.min(part / crop.width, shifted.h / crop.height);
        const width = crop.width * ratio,
          height = crop.height * ratio;
        const at = {
          x: shifted.x + j * part * step + (part - width) / 2,
          y: shifted.y + (shifted.h - height) / 2,
        };
        group.add(new K.Image({ image: img, crop, ...at, width, height }));
        bounds = bounds
          ? {
              x: Math.min(bounds.x, at.x),
              y: Math.min(bounds.y, at.y),
              w: Math.max(bounds.x + bounds.w, at.x + width) - Math.min(bounds.x, at.x),
              h: Math.max(bounds.y + bounds.h, at.y + height) - Math.min(bounds.y, at.y),
            }
          : { x: at.x, y: at.y, w: width, h: height };
        const printWidthMm = (width / W) * Math.min(200, (287 * W) / H);
        if (printWidthMm > 0 && crop.width / (printWidthMm / 25.4) < 150)
          warnings.push('Baixa resolução: ' + o.description);
      }
      if (o.highlight) drawRibbon(K, layer, area, o.highlight, m.style.font);
      if (o.badge) await drawBadge(K, layer, o.badge, imbox, area);
      const lay = layoutAdjust(o);
      const nameBase = scaleBox(absolute(s, s.description, W, H), size.name, area);
      const nameBox = {
        ...nameBase,
        x: nameBase.x + lay.nameX * area.w,
        y: nameBase.y + lay.nameY * area.h,
      };
      const box: (typeof boxes)[number] = {
        area,
        photo: bounds,
        name: nameBox,
        price: null,
        parts: null,
      };
      boxes.push(box);
      if (m.style.nameBg && (!print || o.description.trim()))
        layer.add(
          new K.Rect({
            x: nameBox.x,
            y: nameBox.y,
            width: nameBox.w,
            height: nameBox.h,
            fill: m.style.nameBg,
            cornerRadius: nameBox.h * 0.45,
          }),
        );
      if (!print || o.description.trim())
        fitText(
          m.style.nameCase === 'original' ? o.description : o.description.toUpperCase(),
          nameBox,
          ((m.style.size * W) / 1000) * size.name * nameGrow(s),
          colors.text,
          m.style.nameAlign ?? 'left',
          false,
          m.style.font,
          m.style.nameWeight ?? 'bold',
          { stroke: m.style.nameStroke, shadow: true },
        );
      if (print && o.cents === null) continue;
      const p = scaleBox(absolute(s, s.price, W, H), size.price, area);
      // Moldes da Canva: selo preso no canto inferior direito do bloco, no tamanho da arte.
      // 'compacto' é baixo e comprido (Fim de Semana); 'grande' é mais alto, com o número
      // quase do tamanho do selo. O tamanho pode ser ajustado no molde.
      const styleName = priceStyleOf(m.style);
      const pf = m.style.priceFont ?? m.style.font;
      const big = styleName !== 'compacto';
      const anchor = absolute(s, s.price, W, H);
      if (styleName === 'caixa') {
        // Artes de promoção: o selo ocupa exatamente a caixa marcada no molde.
        const k = ((m.style.priceSize ?? 100) / 100) * size.price;
        const w = anchor.w * k,
          h = anchor.h * k;
        p.x = anchor.x + anchor.w - w;
        p.y = anchor.y + anchor.h - h;
        p.w = w;
        p.h = h;
      } else if (big) {
        // Selo grande: preso ao canto inferior direito do espaço de preço. A altura não
        // invade a primeira linha do nome; o ajuste do produto e do molde só mudam a escala.
        const k = ((m.style.priceSize ?? 100) / 100) * size.price;
        const room = anchor.y + anchor.h - (nameBase.y + nameBase.h * 0.45);
        const base = Math.max(area.w * 0.5 * 0.5, Math.min(area.w * 0.5, room * 2.2));
        const w = Math.min(base * k, area.w * 0.96),
          h = w / 2.2;
        p.x = anchor.x + anchor.w - w;
        p.y = anchor.y + anchor.h - h;
        p.w = w;
        p.h = h;
      } else {
        const k = (m.style.priceSize ?? 100) / 100;
        const h = p.h * 0.68 * k,
          width = Math.min(h * 3.6, area.w * 0.96);
        p.x += p.w - width;
        p.y += p.h - h;
        p.w = width;
        p.h = h;
      }
      p.x += lay.priceX * area.w;
      p.y += lay.priceY * area.h;
      box.price = { x: p.x, y: p.y, w: p.w, h: p.h };
      layer.add(
        new K.Rect({
          x: p.x,
          y: p.y,
          width: p.w,
          height: p.h,
          fill: colors.priceBg,
          cornerRadius:
            p.h *
            (m.style.priceRadius !== undefined ? m.style.priceRadius / 100 : big ? 0.34 : 0.38),
        }),
      );
      const pw = m.style.priceWeight ?? 'bold',
        pk = (v?: number) => (v ?? 100) / 100,
        pfx = { stroke: m.style.priceStroke, shadow: true };
      const main = o.cents === null ? '?' : String(Math.floor(o.cents / 100)),
        dec = o.cents === null ? '??' : String(o.cents % 100).padStart(2, '0');
      // Cada peça do selo (cifrão, número, centavos, unidade) pode ser movida e escalada.
      const parts = {} as Record<PartKey, Box>;
      const place = (key: PartKey, base: Box, fontSize: number) => {
        const a = lay.parts[key];
        const cx = base.x + base.w / 2 + a.x * p.h,
          cy = base.y + base.h / 2 + a.y * p.h,
          w = base.w * a.s,
          h = base.h * a.s;
        const at = { x: cx - w / 2, y: cy - h / 2, w, h };
        parts[key] = at;
        return { at, size: fontSize * a.s };
      };
      // Proporções medidas no selo das artes da Canva (altura do selo = 1).
      const cur = place(
        'cur',
        big
          ? { x: p.x + p.w * 0.045, y: p.y + p.h * 0.5, w: p.w * 0.2, h: p.h * 0.34 }
          : { x: p.x + p.w * 0.035, y: p.y + p.h * 0.38, w: p.w * 0.16, h: p.h * 0.3 },
        p.h * (big ? 0.3 : 0.22) * pk(m.style.priceCurSize),
      );
      fitText(o.currency ?? 'R$', cur.at, cur.size, colors.priceText, 'left', true, pf, pw, pfx);
      // Valor e centavos formam um bloco: o número começa logo após o "R$" e os centavos
      // vêm colados nele, como no selo da Canva.
      const measure = (text: string, size: number) =>
        new K.Text({ text, fontSize: size, fontFamily: pf, fontStyle: 'bold' }).width();
      const start = p.x + p.w * (big ? 0.2 : 0.14),
        limit = p.x + p.w * 0.97;
      let mainSize = p.h * (big ? 1.12 : 0.95) * pk(m.style.priceNumSize),
        centsSize = p.h * (big ? 0.5 : 0.56) * pk(m.style.priceCentsSize);
      while (
        start + measure(main, mainSize) + measure(',' + dec, centsSize) > limit &&
        mainSize > p.h * 0.5
      ) {
        mainSize *= 0.96;
        centsSize *= 0.96;
      }
      const mainWidth = measure(main, mainSize),
        centsX = start + mainWidth,
        centsWidth = Math.max(measure(',' + dec, centsSize), p.w * 0.3);
      const num = place(
        'num',
        { x: start, y: p.y + p.h * 0.5 - mainSize * 0.5, w: mainWidth + 2, h: mainSize * 1.1 },
        mainSize,
      );
      fitText(main, num.at, num.size, colors.priceText, 'left', true, pf, pw, pfx);
      const cents = place(
        'dec',
        {
          x: centsX,
          y: p.y + p.h * 0.03,
          w: Math.min(centsWidth, limit - centsX + 4),
          h: p.h * 0.6,
        },
        centsSize,
      );
      fitText(',' + dec, cents.at, cents.size, colors.priceText, 'left', true, pf, pw, pfx);
      const unit = place(
        'unit',
        { x: centsX, y: p.y + p.h * 0.6, w: Math.min(centsWidth, limit - centsX), h: p.h * 0.32 },
        p.h * 0.26 * pk(m.style.priceUnitSize),
      );
      fitText(o.unit, unit.at, unit.size, colors.priceText, 'center', true, pf, pw, pfx);
      box.parts = parts;
    }
    await drawElements(false);
    // Elementos que a área de trabalho corta (modo Preencher) são sinalizados, nunca escondidos.
    const cuts: {
      index: number;
      part: 'produto' | 'preço' | 'nome' | 'validade';
      hidden: number;
    }[] = [];
    if (!original) {
      const check = (index: number, part: (typeof cuts)[number]['part'], b: Box | null) => {
        const hidden = b ? hiddenShare(f, b) : 0;
        if (hidden > 0.001) cuts.push({ index, part, hidden });
      };
      boxes.forEach((b, i) => {
        check(i, 'produto', b.photo);
        check(i, 'nome', b.name);
        check(i, 'preço', b.price);
      });
      if (validityBox) check(-1, 'validade', validityBox);
      for (const c of cuts)
        warnings.push(
          (c.index < 0 ? 'Validade' : 'Espaço ' + (c.index + 1) + ': ' + c.part) +
            ' cortado ' +
            Math.ceil(c.hidden * 100) +
            '% pelo tamanho da arte. Ajuste no editor ou use o modo Ajustar.',
        );
    }
    if (!print) layer.draw();
    return {
      stage,
      layer,
      K,
      boxes,
      validityBox,
      validityBoxes,
      frame: f,
      cuts,
      warnings: [...new Set(warnings)],
    };
  } catch (e) {
    stage.destroy();
    throw e;
  }
}
const CRASH = 'auto-encarte:gerando';
/** Anota a folha em andamento. Se a página for fechada no meio, a anotação sobra e conta isso. */
function crashMark(page?: number, total?: number) {
  if (!MOBILE) return;
  try {
    if (page) localStorage.setItem(CRASH, JSON.stringify({ page, total, at: Date.now() }));
    else localStorage.removeItem(CRASH);
  } catch {}
}
/**
 * Devolve na hora a memória de uma imagem já usada. O iPhone tem um teto para a soma de todas
 * (uma A4 em 300 DPI usa uns 35 MB) e, sem isto, um arquivo com muitas folhas falhava no meio.
 */
export function release(c: HTMLCanvasElement) {
  c.width = 0;
  c.height = 0;
}
export async function exportEdition(
  m: Mold,
  offers: Offer[],
  validity: string,
  /** Formato simples (como antes) ou as escolhas do painel "Baixar". */
  choice: 'png' | 'jpg' | 'pdf' | ExportOptions,
  name: string,
  /** Grade própria de cada página (índice = página); vazio usa `m`. */
  pageMolds?: (Mold | null)[],
) {
  const opts: ExportOptions = typeof choice === 'string' ? { format: choice } : choice;
  if (opts.feed) return exportFeed(m, offers, validity, opts, name, pageMolds);
  const format = opts.format;
  // Ofertas incompletas não bloqueiam: o espaço sai só com o que estiver preenchido.
  if (!offers.length) throw Error('Adicione pelo menos uma oferta para exportar.');
  const all = layoutPages(offers, m, pageMolds);
  for (const pm of new Set(all.map((p) => p.mold))) {
    const errors = moldProblems(pm);
    if (errors.length) throw Error(errors.join(' '));
  }
  const chosen = (opts.pages?.length ? opts.pages : all.map((_, i) => i)).filter(
    (i) => i >= 0 && i < all.length,
  );
  if (!chosen.length) throw Error('Escolha pelo menos uma página.');
  // Cada página no tamanho da sua grade; o PDF começa no da primeira escolhida.
  const planOf = (i: number) => exportPlan(all[i].mold, opts);
  const plan = planOf(chosen[0]);
  const separate = format === 'pdf' && opts.separate && chosen.length > 1;
  const many = format !== 'pdf' ? chosen.length > 1 : separate;
  const suggestedName = many
    ? name + '-' + format + '.zip'
    : format === 'pdf'
      ? name + '.pdf'
      : name + '-' + (chosen[0] + 1) + '.' + format;
  // Entrega o arquivo por um link real acionado pelo usuário após a renderização.
  // showSaveFilePicker pode ser bloqueado dentro do iframe do Site, mesmo quando
  // o botão original foi clicado; nesse caso o aplicativo acabava mostrando só
  // uma mensagem sem uma ação de download que funcionasse nesse contexto.
  // Folhas em JPG: PDF próprio, montado sem carregar tudo na memória.
  const sheets: PdfPage[] = [];
  const slim = format === 'pdf' && plan.mime === 'image/jpeg';
  const jsPDF = format === 'pdf' && !slim ? (await import('jspdf')).jsPDF : null;
  const newDoc = (page = plan.page) =>
    page && jsPDF
      ? new jsPDF({
          unit: 'mm',
          format: [page.w, page.h],
          orientation: page.w > page.h ? 'landscape' : 'portrait',
        })
      : null;
  let doc = format === 'pdf' && !separate ? newDoc() : null;
  const outputs: { url?: string; bytes?: Uint8Array; filename: string }[] = [];
  const warnings: string[] = [];
  if (plan.capped)
    warnings.push(
      `Tamanho reduzido para ${plan.width} × ${plan.height} px: ` +
        (opts.light ? 'modo leve.' : 'é o máximo que o navegador consegue gerar.'),
    );
  try {
    for (const [n, i] of chosen.entries()) {
      crashMark(n + 1, chosen.length);
      // Pausa entre as folhas: o celular aproveita para devolver a memória da anterior.
      if (MOBILE && n) await new Promise((r) => setTimeout(r, 40));
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-20000px;top:0';
      document.body.appendChild(host);
      let scene: Awaited<ReturnType<typeof compose>> | undefined;
      try {
        const plan = planOf(i);
        scene = await compose(host, all[i].mold, all[i].offers, validity, true, opts.artboard);
        warnings.push(...scene.warnings);
        const tight = scene.warnings
          .filter((x) => x.startsWith('Texto'))
          .map((x) => '"' + x.replace(/^Texto não cabe:\s*/, '') + '"');
        if (tight.length)
          throw Error(
            `Página ${i + 1}: o texto não cabe em ${tight.join(', ')}. ` +
              'Encurte a descrição, diminua o texto dessa oferta ou ajuste o molde.',
          );
        // Desenha direto na resolução final (texto e fotos de origem), sem ampliar imagem.
        const sheet = scene.stage.toCanvas({ pixelRatio: plan.ratio });
        const noMemory = () =>
          Error(
            `O aparelho ficou sem memória na página ${i + 1}. Baixe menos páginas por vez ou escolha um tamanho menor.`,
          );
        if (slim && plan.page) {
          const jpeg = await new Promise<Blob | null>((ok) =>
            sheet.toBlob(ok, 'image/jpeg', plan.quality),
          );
          const made = { width: sheet.width, height: sheet.height, page: plan.page };
          release(sheet);
          if (!jpeg || jpeg.size < 100) throw noMemory();
          if (separate)
            outputs.push({
              bytes: new Uint8Array(await jpegPdf([{ jpeg, ...made }]).arrayBuffer()),
              filename: name + '-' + (i + 1) + '.pdf',
            });
          else sheets.push({ jpeg, ...made });
          continue;
        }
        const data = sheet.toDataURL(plan.mime, plan.quality);
        release(sheet);
        if (data.length < 100) throw noMemory();
        if (format === 'pdf' && plan.page) {
          const page = plan.page;
          if (separate) doc = newDoc(page);
          else if (n) doc!.addPage([page.w, page.h], page.w > page.h ? 'landscape' : 'portrait');
          doc!.addImage(
            data,
            plan.mime === 'image/jpeg' ? 'JPEG' : 'PNG',
            page.x,
            page.y,
            page.iw,
            page.ih,
            undefined,
            // Compressão sem perda: arquivo menor, imagem idêntica.
            'FAST',
          );
          if (separate)
            outputs.push({
              bytes: new Uint8Array(doc!.output('arraybuffer')),
              filename: name + '-' + (i + 1) + '.pdf',
            });
        } else outputs.push({ url: data, filename: name + '-' + (i + 1) + '.' + format });
      } finally {
        scene?.stage.destroy();
        host.remove();
        if (MOBILE) dropPhotos();
      }
    }
    let filename = suggestedName;
    let blob: Blob;
    if (format === 'pdf' && !separate) {
      blob = slim ? jpegPdf(sheets) : doc!.output('blob');
    } else if (outputs.length > 1) {
      const { zip, dataUrlBytes } = await import('./zip');
      const archive = zip(
        outputs.map((o) => ({ name: o.filename, data: o.bytes ?? dataUrlBytes(o.url!) })),
      );
      blob = new Blob([archive as BlobPart], { type: 'application/zip' });
    } else {
      const output = outputs[0];
      filename = output.filename;
      if (output.bytes) blob = new Blob([output.bytes as BlobPart], { type: 'application/pdf' });
      else {
        const encoded = output.url!.slice(output.url!.indexOf(',') + 1);
        const binary = atob(encoded);
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
        blob = new Blob([bytes], { type: format === 'jpg' ? 'image/jpeg' : 'image/png' });
      }
    }
    return {
      warnings: [...new Set(warnings)],
      filename,
      saved: false as const,
      url: URL.createObjectURL(blob),
      width: plan.width,
      height: plan.height,
    };
  } finally {
    crashMark();
  }
}

/**
 * Posts de Feed como na Canva: cada página do encarte vira posts 1080×1350 com o fundo da
 * campanha (logo e selo), um bloco de linhas da grade e a validade embaixo (ou no topo).
 */
async function exportFeed(
  m: Mold,
  offers: Offer[],
  validity: string,
  opts: ExportOptions,
  name: string,
  pageMolds?: (Mold | null)[],
) {
  if (!offers.length) throw Error('Adicione pelo menos uma oferta para exportar.');
  const errors = moldProblems(m);
  if (errors.length) throw Error(errors.join(' '));
  const all = layoutPages(offers, m, pageMolds);
  const chosen = (opts.pages?.length ? opts.pages : all.map((_, i) => i)).filter(
    (i) => i >= 0 && i < all.length,
  );
  if (!chosen.length) throw Error('Escolha pelo menos uma página.');
  const jpg = opts.format === 'jpg';
  const mime = jpg ? 'image/jpeg' : 'image/png';
  // Campanha, faixa e validade seguem o molde de cada página (pode diferir do base).
  const bgCache = new Map<string, Promise<HTMLImageElement | null>>();
  const loadBg = (src: string) => {
    if (!bgCache.has(src))
      bgCache.set(
        src,
        new Promise((ok) => {
          const im = new Image();
          im.onload = () => ok(im);
          im.onerror = () => ok(null);
          im.src = src;
        }),
      );
    return bgCache.get(src)!;
  };
  await loadFont('Poppins');
  const outputs: { url: string; filename: string }[] = [];
  const warnings: string[] = [];
  for (const i of chosen) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0';
    document.body.appendChild(host);
    let scene: Awaited<ReturnType<typeof compose>> | undefined;
    // Cada página com a sua grade (linhas e tamanho).
    const pm = all[i].mold;
    const W0 = pm.background.width,
      H0 = pm.background.height;
    const k = FEED_W / W0;
    const rows = feedRows(pm);
    const camp = feedCampaign(pm);
    const bg = camp ? await loadBg(camp.image) : null;
    // Sem campanha: cabeçalho do próprio encarte (até a 1ª linha) no topo e a grade abaixo.
    const headH = Math.min(380, Math.round((rows[0]?.y ?? 0.2) * H0 * k));
    const grid: [number, number] = camp && bg ? camp.grid : [headH + 12, FEED_H - 100];
    const vbox = camp && bg ? camp.validity : { x: 140, y: FEED_H - 92, w: 800, h: 72 };
    const line = validityLine(pm.style, validity);
    try {
      scene = await compose(host, pm, all[i].offers, validity, true, {
        preset: 'original',
        width: W0,
        height: H0,
        mode: 'ajustar',
      });
      warnings.push(...scene.warnings);
      const src = scene.stage.toCanvas({ pixelRatio: (k * W0) / scene.stage.width() });
      // Só as linhas com ofertas (a última página pode vir incompleta).
      const used = rows.filter((r) =>
        pm.slots.some((s, j) => j < all[i].offers.length && Math.abs(s.y - r.y) < 0.02),
      );
      const chunks = feedChunks(used.length ? used : rows, W0, H0, grid[1] - grid[0]);
      for (const [n, chunk] of chunks.entries()) {
        const c = document.createElement('canvas');
        c.width = FEED_W;
        c.height = FEED_H;
        const g = c.getContext('2d')!;
        if (bg) g.drawImage(bg, 0, 0, FEED_W, FEED_H);
        else {
          g.fillStyle = pm.style.bandColor ?? edgeColor(await loadImage(pm.background.id));
          g.fillRect(0, 0, FEED_W, FEED_H);
          g.drawImage(src, 0, 0, src.width, headH, 0, 0, FEED_W, headH);
        }
        const y0 = chunk[0].y * H0 * k,
          y1 = chunk[chunk.length - 1].b * H0 * k;
        const area = grid[1] - grid[0];
        const s = Math.min(1, area / (y1 - y0));
        const w = FEED_W * s,
          h = (y1 - y0) * s;
        g.drawImage(
          src,
          0,
          y0,
          src.width,
          y1 - y0,
          (FEED_W - w) / 2,
          grid[0] + (area - h) / 2,
          w,
          h,
        );
        if (line) {
          // Tamanho e cor da validade escolhidos no molde; cresce até a largura do post.
          const scale = (pm.style.feedValiditySize ?? 100) / 100;
          let size = vbox.h * 0.5 * scale;
          const maxW = scale > 1 ? Math.max(vbox.w, FEED_W - 60) : vbox.w;
          const font = (px: number) => `700 ${px}px Poppins, sans-serif`;
          g.font = font(size);
          while (size > 10 && g.measureText(line).width > maxW) g.font = font((size -= 1));
          g.fillStyle = pm.style.feedValidityColor ?? '#F6F6F6';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(line, scale > 1 ? FEED_W / 2 : vbox.x + vbox.w / 2, vbox.y + vbox.h / 2);
        }
        outputs.push({
          url: c.toDataURL(mime, jpg ? 0.95 : undefined),
          filename: `${name}-feed-${i + 1}-${n + 1}.${jpg ? 'jpg' : 'png'}`,
        });
        release(c);
        if (opts.previewFirst) break;
      }
      release(src);
    } finally {
      scene?.stage.destroy();
      host.remove();
    }
    if (opts.previewFirst && outputs.length) break;
  }
  const { zip, dataUrlBytes } = await import('./zip');
  const one = outputs.length === 1;
  const blob = one
    ? new Blob([dataUrlBytes(outputs[0].url) as BlobPart], { type: mime })
    : new Blob(
        [zip(outputs.map((o) => ({ name: o.filename, data: dataUrlBytes(o.url) }))) as BlobPart],
        { type: 'application/zip' },
      );
  return {
    warnings: [...new Set(warnings)],
    filename: one ? outputs[0].filename : name + '-feed.zip',
    saved: false as const,
    url: URL.createObjectURL(blob),
    width: FEED_W,
    height: FEED_H,
  };
}

/**
 * Kit de redes sociais num arquivo só: posts de Feed (1080×1350), Story (1080×1920, PNG) e
 * Status do WhatsApp (1080×1920, JPG mais leve), cada um numa pasta do ZIP.
 */
export async function exportKit(
  m: Mold,
  offers: Offer[],
  validity: string,
  name: string,
  pageMolds?: (Mold | null)[],
): Promise<ExportDownload> {
  const tall = { preset: 'story' as const, width: 1080, height: 1920, mode: 'ajustar' as const };
  const parts: { folder: string; opts: ExportOptions }[] = [
    { folder: 'feed', opts: { format: 'png', feed: true } },
    { folder: 'story', opts: { format: 'png', artboard: tall } },
    { folder: 'status-whatsapp', opts: { format: 'jpg', quality: 'alta', artboard: tall } },
  ];
  const { zip, readZip } = await import('./zip');
  const files: { name: string; data: Uint8Array }[] = [];
  const warnings: string[] = [];
  for (const p of parts) {
    const r = await exportEdition(m, offers, validity, p.opts, name, pageMolds);
    warnings.push(...r.warnings);
    if (!r.url) continue;
    const buf = await (await fetch(r.url)).arrayBuffer();
    URL.revokeObjectURL(r.url);
    if (r.filename.endsWith('.zip'))
      for (const [n, get] of readZip(buf))
        files.push({ name: p.folder + '/' + n, data: await get() });
    else files.push({ name: p.folder + '/' + r.filename, data: new Uint8Array(buf) });
  }
  const blob = new Blob([zip(files) as BlobPart], { type: 'application/zip' });
  return {
    warnings: [...new Set(warnings)],
    filename: name + '-redes-sociais.zip',
    saved: false,
    url: URL.createObjectURL(blob),
  };
}
