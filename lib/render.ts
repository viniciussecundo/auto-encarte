import {
  adjustment,
  scaleBox,
  slotColors,
  pages,
  moldProblems,
  type Mold,
  type Offer,
  type Box,
  type Slot,
} from './encarte';
export type ExportDownload = {
  warnings: string[];
  filename: string;
  saved: boolean;
  url?: string;
};
const cache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(id: string) {
  if (!cache.has(id))
    cache.set(
      id,
      new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => {
          cache.delete(id);
          reject(
            Error('Não foi possível carregar a imagem. Reabra a prévia ou confira a biblioteca.'),
          );
        };
        im.src = '/api/assets/' + encodeURIComponent(id);
      }),
    );
  return cache.get(id)!;
}
/** Fontes servidas pelo próprio site (public/fonts), carregadas antes de desenhar no canvas. */
const FONT_FILES: Record<string, string> = {
  Poppins: '/fonts/poppins-latin-700-normal.woff2',
};
/** Entrelinha medida nas artes da Canva para cada fonte. */
const LINE_HEIGHT: Record<string, number> = { Poppins: 0.95 };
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
  HTMLImageElement,
  { x: number; y: number; width: number; height: number }
>();
function trimmed(img: HTMLImageElement) {
  const cached = trims.get(img);
  if (cached) return cached;
  const full = { x: 0, y: 0, width: img.width, height: img.height };
  let box = full;
  try {
    const scale = Math.min(1, 400 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale)),
      h = Math.max(1, Math.round(img.height * scale));
    const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext(
      '2d',
      { willReadFrequently: true },
    )!;
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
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
export async function compose(
  container: HTMLDivElement,
  m: Mold,
  offers: Offer[],
  validity: string,
  /** Arquivo final: o que estiver incompleto fica em branco, sem avisos na arte. */
  print = false,
) {
  const K = (await import('konva')).default;
  await loadFont(m.style.font);
  const W = m.background.width,
    H = m.background.height;
  const stage = new K.Stage({ container, width: W, height: H });
  const layer = new K.Layer();
  stage.add(layer);
  const warnings: string[] = [];
  try {
    layer.add(new K.Rect({ width: W, height: H, fill: 'white' }));
    layer.add(new K.Image({ image: await loadImage(m.background.id), width: W, height: H }));
    /** `line`: texto de uma linha só (partes do preço), reduz até caber na largura. */
    const fitText = (
      text: string,
      b: Box,
      size: number,
      color: string,
      align = 'left',
      line = false,
    ) => {
      const t = new K.Text({
        x: b.x,
        y: b.y,
        width: b.w,
        text,
        fontSize: size,
        fontFamily: m.style.font,
        fontStyle: 'bold',
        fill: color,
        lineHeight: LINE_HEIGHT[m.style.font] || 1.05,
        align,
        ...(line ? { wrap: 'none' } : {}),
      });
      while (
        (t.height() > b.h || (line && t.measureSize(text).width > b.w)) &&
        t.fontSize() > size * (line ? 0.4 : 0.65)
      )
        t.fontSize(t.fontSize() - 1);
      if (t.height() > b.h + 0.5) warnings.push('Texto não cabe: ' + text.slice(0, 50));
      t.height(b.h);
      if (!line) t.ellipsis(true);
      layer.add(t);
      return t;
    };
    if (validity.trim())
      fitText(
        'OFERTAS VÁLIDAS ' + validity.toUpperCase(),
        { x: m.validity.x * W, y: m.validity.y * H, w: m.validity.w * W, h: m.validity.h * H },
        W * 0.017,
        m.style.validityColor,
        'center',
      );
    for (let i = 0; i < Math.min(m.slots.length, offers.length); i++) {
      const s = m.slots[i],
        o = offers[i],
        colors = slotColors(m, s),
        size = adjustment(o);
      // Ajustes por produto crescem a partir do centro, sem sair do espaço.
      const area = { x: s.x * W, y: s.y * H, w: s.w * W, h: s.h * H };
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
      for (let j = 0; j < photos.length; j++) {
        const img = await loadImage(photos[j].id);
        const crop = trimmed(img);
        // Cópias da mesma foto se sobrepõem um pouco, como na arte da Canva, para crescer mais.
        const step = size.copies > 1 ? 0.6 : 1;
        const part = shifted.w / (1 + (photos.length - 1) * step);
        const ratio = Math.min(part / crop.width, shifted.h / crop.height);
        const width = crop.width * ratio,
          height = crop.height * ratio;
        group.add(
          new K.Image({
            image: img,
            crop,
            x: shifted.x + j * part * step + (part - width) / 2,
            y: shifted.y + (shifted.h - height) / 2,
            width,
            height,
          }),
        );
        const printWidthMm = (width / W) * Math.min(200, (287 * W) / H);
        if (printWidthMm > 0 && crop.width / (printWidthMm / 25.4) < 150)
          warnings.push('Baixa resolução: ' + o.description);
      }
      if (!print || o.description.trim())
        fitText(
          o.description.toUpperCase(),
          scaleBox(absolute(s, s.description, W, H), size.name, area),
          ((m.style.size * W) / 1000) * size.name,
          colors.text,
        );
      if (print && o.cents === null) continue;
      const p = scaleBox(absolute(s, s.price, W, H), size.price, area);
      // Moldes da Canva: selo sempre na mesma proporção (150×67 na arte), preso à direita,
      // para que colunas mais largas não gerem selos maiores.
      if (m.style.font === 'Poppins' && p.w > p.h * 2.24) {
        p.x += p.w - p.h * 2.24;
        p.w = p.h * 2.24;
      }
      layer.add(
        new K.Rect({
          x: p.x,
          y: p.y,
          width: p.w,
          height: p.h,
          fill: colors.priceBg,
          cornerRadius: p.h * 0.38,
        }),
      );
      const main = o.cents === null ? '?' : String(Math.floor(o.cents / 100)),
        dec = o.cents === null ? '??' : String(o.cents % 100).padStart(2, '0');
      // Proporções medidas no selo das artes da Canva (altura do selo = 1).
      fitText(
        'R$',
        { x: p.x + p.w * 0.035, y: p.y + p.h * 0.38, w: p.w * 0.16, h: p.h * 0.3 },
        p.h * 0.22,
        colors.priceText,
        'left',
        true,
      );
      // Valor e centavos formam um bloco: o número começa logo após o "R$" e os centavos
      // vêm colados nele, como no selo da Canva.
      const measure = (text: string, size: number) =>
        new K.Text({ text, fontSize: size, fontFamily: m.style.font, fontStyle: 'bold' }).width();
      const start = p.x + p.w * 0.14,
        limit = p.x + p.w * 0.97;
      let mainSize = p.h * 0.95,
        centsSize = p.h * 0.56;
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
      fitText(
        main,
        { x: start, y: p.y + p.h * 0.5 - mainSize * 0.5, w: mainWidth + 2, h: mainSize * 1.1 },
        mainSize,
        colors.priceText,
        'left',
        true,
      );
      fitText(
        ',' + dec,
        {
          x: centsX,
          y: p.y + p.h * 0.03,
          w: Math.min(centsWidth, limit - centsX + 4),
          h: p.h * 0.6,
        },
        centsSize,
        colors.priceText,
        'left',
        true,
      );
      fitText(
        o.unit,
        { x: centsX, y: p.y + p.h * 0.6, w: Math.min(centsWidth, limit - centsX), h: p.h * 0.32 },
        p.h * 0.26,
        colors.priceText,
        'center',
        true,
      );
    }
    layer.draw();
    return { stage, layer, K, warnings: [...new Set(warnings)] };
  } catch (e) {
    stage.destroy();
    throw e;
  }
}
export async function exportEdition(
  m: Mold,
  offers: Offer[],
  validity: string,
  format: 'png' | 'jpg' | 'pdf',
  name: string,
) {
  // Ofertas incompletas não bloqueiam: o espaço sai só com o que estiver preenchido.
  if (!offers.length) throw Error('Adicione pelo menos uma oferta para exportar.');
  const errors = moldProblems(m);
  if (errors.length) throw Error(errors.join(' '));
  const pageCount = Math.ceil(offers.length / m.slots.length);
  const suggestedName =
    format === 'pdf'
      ? name + '.pdf'
      : pageCount > 1
        ? name + '-' + format + '.zip'
        : name + '-1.' + format;
  type SaveHandle = {
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  };
  type WindowWithSavePicker = Window & {
    showSaveFilePicker?: (options: {
      suggestedName: string;
      types: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<SaveHandle>;
  };
  // Solicita o destino durante o clique; a renderização e o carregamento das
  // imagens podem demorar o bastante para o navegador bloquear um clique tardio.
  let saveHandle: Promise<SaveHandle | null> | null = null;
  const picker = (window as WindowWithSavePicker).showSaveFilePicker;
  if (picker) {
    try {
      const extension = suggestedName.slice(suggestedName.lastIndexOf('.'));
      const mime =
        extension === '.pdf'
          ? 'application/pdf'
          : extension === '.zip'
            ? 'application/zip'
            : format === 'jpg'
              ? 'image/jpeg'
              : 'image/png';
      saveHandle = picker
        .call(window, {
          suggestedName,
          types: [
            { description: extension.slice(1).toUpperCase(), accept: { [mime]: [extension] } },
          ],
        })
        .catch(() => null);
    } catch {
      saveHandle = Promise.resolve(null);
    }
  }
  const { jsPDF } = await import('jspdf');
  const doc =
    format === 'pdf' ? new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' }) : null;
  const list = pages(offers, m.slots.length);
  const outputs: { url: string; filename: string }[] = [];
  const warnings: string[] = [];
  try {
    for (let i = 0; i < list.length; i++) {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-20000px;top:0';
      document.body.appendChild(host);
      let scene: Awaited<ReturnType<typeof compose>> | undefined;
      try {
        scene = await compose(host, m, list[i], validity, true);
        warnings.push(...scene.warnings);
        if (scene.warnings.some((x) => x.startsWith('Texto')))
          throw Error('Há textos que não cabem. Ajuste o molde ou as descrições.');
        const ratio = Math.min(4, Math.max(1, 3390 / m.background.height));
        const data = scene.stage.toDataURL({
          pixelRatio: ratio,
          mimeType: format === 'jpg' ? 'image/jpeg' : 'image/png',
          quality: 0.95,
        });
        if (doc) {
          if (i) doc.addPage();
          const w = Math.min(200, (287 * m.background.width) / m.background.height),
            h = (w * m.background.height) / m.background.width;
          doc.addImage(data, 'PNG', (210 - w) / 2, (297 - h) / 2, w, h);
        } else outputs.push({ url: data, filename: name + '-' + (i + 1) + '.' + format });
      } finally {
        scene?.stage.destroy();
        host.remove();
      }
    }
    let filename = suggestedName;
    let blob: Blob;
    if (doc) {
      blob = doc.output('blob');
    } else if (outputs.length > 1) {
      const { zip, dataUrlBytes } = await import('./zip');
      const archive = zip(outputs.map((o) => ({ name: o.filename, data: dataUrlBytes(o.url) })));
      blob = new Blob([archive as BlobPart], { type: 'application/zip' });
    } else {
      const output = outputs[0];
      filename = output.filename;
      const encoded = output.url.slice(output.url.indexOf(',') + 1);
      const binary = atob(encoded);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      blob = new Blob([bytes], { type: format === 'jpg' ? 'image/jpeg' : 'image/png' });
    }
    if (saveHandle) {
      const handle = await saveHandle;
      if (handle) {
        try {
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          return { warnings: [...new Set(warnings)], filename, saved: true as const };
        } catch {
          // Oferece um link se o navegador não conseguir gravar no destino escolhido.
        }
      }
    }
    return {
      warnings: [...new Set(warnings)],
      filename,
      saved: false as const,
      url: URL.createObjectURL(blob),
    };
  } catch (e) {
    throw e;
  }
}
