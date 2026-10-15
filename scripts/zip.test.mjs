import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32, zip } from '../lib/zip.ts';

/** Leitor independente pelo diretório central, como fazem os descompactadores. */
function read(bytes) {
  const v = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  assert.equal(v.getUint32(end, true), 0x06054b50);
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const files = [];
  for (let i = 0; i < count; i++) {
    assert.equal(v.getUint32(p, true), 0x02014b50);
    const crc = v.getUint32(p + 16, true);
    const size = v.getUint32(p + 24, true);
    const nameLength = v.getUint16(p + 28, true);
    const offset = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength));
    assert.equal(v.getUint32(offset, true), 0x04034b50);
    const start = offset + 30 + v.getUint16(offset + 26, true);
    const data = bytes.subarray(start, start + size);
    assert.equal(crc32(data), crc);
    files.push({ name, data: [...data] });
    p += 46 + nameLength;
  }
  return files;
}

test('crc32 conhecido', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('gera um zip com nomes UTF-8 e conteúdo íntegro', () => {
  const data = zip([
    { name: 'encarte-1.png', data: new Uint8Array([1, 2, 3]) },
    { name: 'promoção-2.png', data: new TextEncoder().encode('olá') },
  ]);
  assert.deepEqual(read(data), [
    { name: 'encarte-1.png', data: [1, 2, 3] },
    { name: 'promoção-2.png', data: [...new TextEncoder().encode('olá')] },
  ]);
});
