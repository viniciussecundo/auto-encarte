/** Folha do PDF: a imagem JPG pronta e o lugar dela na página, em milímetros. */
export type PdfPage = {
  jpeg: Blob;
  width: number;
  height: number;
  page: { w: number; h: number; x: number; y: number; iw: number; ih: number };
};
const PT = 72 / 25.4;
const n = (v: number) => Number((v * PT).toFixed(3)).toString();

/**
 * PDF só com imagens JPG, montado em pedaços. As folhas entram como arquivos (Blob), sem virar
 * texto na memória: com muitas gôndolas, era um dos pesos que derrubavam a página no celular.
 */
export function jpegPdf(pages: PdfPage[]): Blob {
  const parts: BlobPart[] = [];
  const offsets: number[] = [];
  let size = 0;
  const put = (part: string | Blob) => {
    parts.push(part);
    // Só caracteres ASCII: um caractere é um byte.
    size += typeof part === 'string' ? part.length : part.size;
  };
  const object = (id: number, ...body: (string | Blob)[]) => {
    offsets[id] = size;
    put(`${id} 0 obj\n`);
    body.forEach(put);
    put('\nendobj\n');
  };
  put('%PDF-1.4\n');
  object(1, '<</Type/Catalog/Pages 2 0 R>>');
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  object(2, `<</Type/Pages/Count ${pages.length}/Kids[${kids}]>>`);
  pages.forEach(({ jpeg, width, height, page: p }, i) => {
    const id = 3 + i * 3;
    // No PDF a origem fica embaixo, à esquerda.
    const draw = `q ${n(p.iw)} 0 0 ${n(p.ih)} ${n(p.x)} ${n(p.h - p.y - p.ih)} cm /I Do Q`;
    object(
      id,
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n(p.w)} ${n(p.h)}]` +
        `/Resources<</XObject<</I ${id + 2} 0 R>>>>/Contents ${id + 1} 0 R>>`,
    );
    object(id + 1, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
    object(
      id + 2,
      `<</Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/DeviceRGB` +
        `/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.size}>>\nstream\n`,
      jpeg,
      '\nendstream',
    );
  });
  const start = size;
  const total = 3 + pages.length * 3;
  put(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let id = 1; id < total; id++) put(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<</Size ${total}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
