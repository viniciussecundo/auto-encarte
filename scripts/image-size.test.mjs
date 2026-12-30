import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { exifTurned, imageSize } from '../lib/image-size.ts';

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

test('EXIF: reconhece foto gravada de lado', () => {
  const jpeg = (turn) =>
    new Uint8Array([
      ...[0xff, 0xd8, 0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42],
      ...[0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0, 0xff, 0xda],
    ]);
  assert.equal(exifTurned(jpeg(6)), true);
  assert.equal(exifTurned(jpeg(1)), false);
  assert.equal(exifTurned(new Uint8Array([0x89, 0x50])), false);
});
