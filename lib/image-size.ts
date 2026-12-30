/** Lê largura e altura do cabeçalho de PNG ou JPEG sem decodificar a imagem. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[12] === 0x49) {
    // Chunk IHDR: largura e altura em big-endian logo após a assinatura.
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1];
      if (marker === 0xff) {
        i++;
        continue;
      }
      const length = view.getUint16(i + 2);
      // Marcadores SOF0–SOF15, exceto DHT (C4), JPG (C8) e DAC (CC).
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return { height: view.getUint16(i + 5), width: view.getUint16(i + 7) };
      i += 2 + length;
    }
  }
  return null;
}

/** JPG gravado de lado ou de cabeça para baixo, com a rotação só anotada no EXIF. */
export function exifTurned(b: Uint8Array): boolean {
  if (b[0] !== 0xff || b[1] !== 0xd8) return false;
  for (let p = 2; p + 4 < b.length && b[p] === 0xff && b[p + 1] !== 0xda; ) {
    const size = (b[p + 2] << 8) | b[p + 3];
    const t = p + 10; // depois de FFE1, tamanho e "Exif\0\0"
    if (b[p + 1] === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78 && t + 8 < b.length) {
      const view = new DataView(b.buffer, b.byteOffset + t, b.length - t);
      const little = view.getUint16(0) === 0x4949;
      const at = view.getUint32(4, little);
      if (at + 2 > view.byteLength) return false;
      for (let i = 0; i < view.getUint16(at, little); i++) {
        const e = at + 2 + i * 12;
        if (e + 12 > view.byteLength) return false;
        if (view.getUint16(e, little) === 0x0112) return view.getUint16(e + 8, little) > 1;
      }
    }
    p += 2 + size;
  }
  return false;
}
