import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { imageSize } from '../lib/image-size.ts';

test('lê dimensões de PNG', () => {
  const size = imageSize(new Uint8Array(readFileSync('public/turbine-tech-logo-dark.png')));
  assert.ok(size && size.width > 0 && size.height > 0);
});

test('lê dimensões de JPEG (SOF0)', () => {
  const jpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03,
    0x20, 0x03, 0x01, 0x22, 0x00,
  ]);
  assert.deepEqual(imageSize(jpeg), { width: 800, height: 600 });
});

test('rejeita arquivos desconhecidos', () => {
  assert.equal(imageSize(new Uint8Array([1, 2, 3, 4])), null);
});
