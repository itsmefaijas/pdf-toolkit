/* PDF page maths and operations (needs pdf-lib). Browser: window.PdfTool. Node: require('./tool.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vendor/pdf-lib.min.js'));
  else root.PdfTool = factory(root.PDFLib);
})(typeof self !== 'undefined' ? self : this, function (PDFLib) {
  'use strict';
  /** "1-3, 5, 8-" → zero-based indexes (in order given, duplicates kept); total = page count */
  function parseRanges(text, total) {
    var out = [], parts = String(text || '').split(/[,;\s]+/).filter(Boolean);
    if (!parts.length) throw new Error('Enter pages, like 1-3, 5');
    parts.forEach(function (p) {
      var m = /^(\d*)\s*-\s*(\d*)$/.exec(p), a, b;
      if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : total; } else if (/^\d+$/.test(p)) { a = b = +p; } else throw new Error('Not a page range: ' + p);
      if (a < 1 || b < 1 || a > total || b > total) throw new Error('Page ' + (a > total || a < 1 ? a : b) + ' is outside 1–' + total);
      var step = a <= b ? 1 : -1; for (var i = a; step > 0 ? i <= b : i >= b; i += step) out.push(i - 1);
    });
    return out;
  }
  /** groups for splitting: every n pages, or "1-3; 4-6" ranges */
  function splitGroups(total, mode, value) {
    if (mode === 'every') { var n = Math.max(1, Math.floor(+value || 1)), g = []; for (var i = 0; i < total; i += n) { var grp = []; for (var j = i; j < Math.min(total, i + n); j++) grp.push(j); g.push(grp); } return g; }
    return String(value || '').split(';').map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) { return parseRanges(s, total); });
  }
  function rot(deg) { return ((Math.round(deg / 90) * 90) % 360 + 360) % 360; }
  var SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
  /** image placement: page size (pt) and draw box for an image w×h; size 'a4'|'letter'|'fit'; margin pt */
  function fitImage(w, h, size, margin, landscapeAuto) {
    margin = margin || 0;
    if (size === 'fit' || !SIZES[size]) return { pw: w + 2 * margin, ph: h + 2 * margin, x: margin, y: margin, w: w, h: h };
    var s = SIZES[size].slice(); if (landscapeAuto !== false && w > h) s.reverse();
    var bw = s[0] - 2 * margin, bh = s[1] - 2 * margin, k = Math.min(bw / w, bh / h, 1e9), dw = w * k, dh = h * k;
    return { pw: s[0], ph: s[1], x: (s[0] - dw) / 2, y: (s[1] - dh) / 2, w: dw, h: dh };
  }
  function opts() { return { ignoreEncryption: true }; }
  /** merge: items = [{bytes, pages?: [idx]}] → Uint8Array */
  async function merge(items) {
    var out = await PDFLib.PDFDocument.create();
    for (var i = 0; i < items.length; i++) {
      var src = await PDFLib.PDFDocument.load(items[i].bytes, opts()), idx = items[i].pages || src.getPageIndices();
      var copied = await out.copyPages(src, idx); copied.forEach(function (p) { out.addPage(p); });
    }
    return out.save();
  }
  /** pick/reorder pages with rotations: plan = [{index, rotate}] */
  async function rebuild(bytes, plan) {
    var src = await PDFLib.PDFDocument.load(bytes, opts()), out = await PDFLib.PDFDocument.create();
    var pages = await out.copyPages(src, plan.map(function (p) { return p.index; }));
    pages.forEach(function (p, i) { var r = rot((p.getRotation().angle || 0) + (plan[i].rotate || 0)); p.setRotation(PDFLib.degrees(r)); out.addPage(p); });
    return out.save();
  }
  async function split(bytes, groups) { var res = []; for (var i = 0; i < groups.length; i++) res.push(await merge([{ bytes: bytes, pages: groups[i] }])); return res; }
  /** images: [{bytes, type:'image/png'|'image/jpeg', w, h}] */
  async function imagesToPdf(images, size, margin) {
    var out = await PDFLib.PDFDocument.create();
    for (var i = 0; i < images.length; i++) {
      var im = images[i], emb = /png/.test(im.type) ? await out.embedPng(im.bytes) : await out.embedJpg(im.bytes);
      var f = fitImage(im.w || emb.width, im.h || emb.height, size, margin), page = out.addPage([f.pw, f.ph]);
      page.drawImage(emb, { x: f.x, y: f.y, width: f.w, height: f.h });
    }
    return out.save();
  }
  async function count(bytes) { return (await PDFLib.PDFDocument.load(bytes, opts())).getPageCount(); }
  return { parseRanges: parseRanges, splitGroups: splitGroups, rot: rot, fitImage: fitImage, merge: merge, rebuild: rebuild, split: split, imagesToPdf: imagesToPdf, count: count };
});
