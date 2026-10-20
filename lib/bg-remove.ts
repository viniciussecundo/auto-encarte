/**
 * Remove o fundo liso (branco ou de outra cor) a partir das bordas da foto.
 * Só apaga o que encosta na borda, então o branco de dentro da embalagem fica.
 */
export function removeBackground(src: ImageData, tolerance = 40): ImageData {
  const { width: w, height: h } = src;
  const d = new Uint8ClampedArray(src.data);
  // Cor de fundo: média dos quatro cantos.
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  const bg = [0, 1, 2].map((c) => corners.reduce((s, i) => s + d[i * 4 + c], 0) / 4);
  const dist = (i: number) =>
    Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]);
  const soft = tolerance * 1.6;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    seen[i] = 1;
    if (d[i * 4 + 3] === 0) {
      // Já transparente: continua espalhando.
    } else {
      const k = dist(i);
      if (k > soft) continue;
      if (k > tolerance) {
        // Borda do produto: semitransparente para não ficar serrilhado; não espalha.
        d[i * 4 + 3] = Math.round((d[i * 4 + 3] * (k - tolerance)) / (soft - tolerance));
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
  return new ImageData(d, w, h);
}
