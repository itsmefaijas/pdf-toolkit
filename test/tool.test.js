const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../tool.js');
const { PDFDocument } = require('../vendor/pdf-lib.min.js');
async function make(n, w = 300) { const d = await PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([w + i, 400]); return d.save(); }
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEIGBkYAAA1AQOL9jp4AAAAAElFTkSuQmCC', 'base64');

test('ranges', () => {
  assert.deepEqual(T.parseRanges('1-3, 5, 8-', 9), [0, 1, 2, 4, 7, 8]);
  assert.deepEqual(T.parseRanges('3-1', 5), [2, 1, 0]);
  assert.throws(() => T.parseRanges('12', 5), /outside 1–5/);
  assert.throws(() => T.parseRanges('a', 5), /Not a page range/);
  assert.deepEqual(T.splitGroups(5, 'every', 2), [[0, 1], [2, 3], [4]]);
  assert.deepEqual(T.splitGroups(6, 'ranges', '1-2; 5-6'), [[0, 1], [4, 5]]);
  assert.equal(T.rot(-90), 270); assert.equal(T.rot(450), 90);
});
test('image fit', () => {
  const f = T.fitImage(2000, 1000, 'a4', 20);
  assert.equal(f.pw, 841.89); assert.ok(Math.abs(f.w - 801.89) < 1e-6); assert.ok(Math.abs(f.y - (595.28 - f.h) / 2) < 1e-9);
  assert.deepEqual(T.fitImage(100, 50, 'fit', 0), { pw: 100, ph: 50, x: 0, y: 0, w: 100, h: 50 });
});
test('merge, rebuild, split, images', async () => {
  const a = await make(2), b = await make(3, 500);
  const m = await T.merge([{ bytes: a }, { bytes: b, pages: [2] }]); assert.equal(await T.count(m), 3);
  const r = await T.rebuild(m, [{ index: 2, rotate: 90 }, { index: 0, rotate: -90 }]);
  const rd = await PDFDocument.load(r); assert.equal(rd.getPageCount(), 2);
  assert.equal(rd.getPage(0).getRotation().angle, 90); assert.equal(rd.getPage(1).getRotation().angle, 270); assert.equal(Math.round(rd.getPage(0).getWidth()), 502);
  const parts = await T.split(b, T.splitGroups(3, 'every', 1)); assert.equal(parts.length, 3);
  const ip = await T.imagesToPdf([{ bytes: PNG, type: 'image/png' }], 'a4', 36); const id = await PDFDocument.load(ip);
  assert.equal(Math.round(id.getPage(0).getWidth()), 842);
});
