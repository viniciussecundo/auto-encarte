import assert from 'node:assert/strict';
import test from 'node:test';
import { jpegPdf } from '../lib/pdf.ts';

test('PDF das gôndolas: índice aponta para cada objeto e as folhas ficam em A4', async () => {
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 200, 0, 13, 10, 0xff, 0xd9])]);
  const page = { w: 210, h: 297, x: 5, y: 5, iw: 200, ih: 287 };
  const sheet = { jpeg, width: 1681, height: 2378, page };
  const pdf = jpegPdf([sheet, sheet, sheet]);
  assert.equal(pdf.type, 'application/pdf');
  const s = Buffer.from(await pdf.arrayBuffer()).toString('latin1');
  assert.match(s, /\/Count 3\//);
  assert.equal(s.match(/MediaBox\[0 0 595\.276 841\.89\]/g).length, 3);
  const start = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.equal(s.slice(start, start + 4), 'xref');
  const rows = s.slice(start).match(/\d{10} 00000 n /g);
  assert.equal(rows.length, 11);
  rows.forEach((r, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, Number(r.slice(0, 10)))));
});
