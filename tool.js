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

  /** Text for a page number: fmt 'n' | 'n-of-total' | 'page-n' | 'page-n-of-total'. */
  function pageLabel(n, total, fmt) {
    return fmt === 'n-of-total' ? n + ' / ' + total : fmt === 'page-n' ? 'Page ' + n : fmt === 'page-n-of-total' ? 'Page ' + n + ' of ' + total : String(n);
  }
  /** x,y for text of width tw in a page of pw×ph; pos like 'bc' (bottom centre), 'br', 'bl', 'tc', 'tr', 'tl'. */
  function textSpot(pw, ph, tw, size, pos, margin) {
    var m = margin == null ? 28 : margin, col = pos[1], row = pos[0];
    return { x: col === 'l' ? m : col === 'r' ? pw - m - tw : (pw - tw) / 2, y: row === 't' ? ph - m - size : m };
  }
  /** o: {fmt, pos, size, start, skipFirst} */
  async function addPageNumbers(bytes, o) {
    o = o || {}; var doc = await PDFLib.PDFDocument.load(bytes, opts()), font = await doc.embedFont(PDFLib.StandardFonts.Helvetica), pages = doc.getPages();
    var skip = o.skipFirst ? 1 : 0, total = pages.length - skip + ((o.start || 1) - 1), size = o.size || 10;
    pages.forEach(function (p, i) {
      if (i < skip) return; var n = i - skip + (o.start || 1), t = pageLabel(n, total, o.fmt), tw = font.widthOfTextAtSize(t, size), s = p.getSize(), at = textSpot(s.width, s.height, tw, size, o.pos || 'bc', o.margin);
      p.drawText(t, { x: at.x, y: at.y, size: size, font: font, color: PDFLib.rgb(0.25, 0.25, 0.25) });
    });
    return doc.save();
  }
  /** Big diagonal word across each page, e.g. COPY, PAID, DRAFT. o: {opacity, color:[r,g,b], pages:[idx]} */
  async function stamp(bytes, text, o) {
    o = o || {}; var doc = await PDFLib.PDFDocument.load(bytes, opts()), font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold), c = o.color || [0.85, 0.1, 0.1];
    doc.getPages().forEach(function (p, i) {
      if (o.pages && o.pages.indexOf(i) < 0) return;
      var s = p.getSize(), diag = Math.sqrt(s.width * s.width + s.height * s.height), size = Math.min(200, diag * 0.7 / Math.max(1, font.widthOfTextAtSize(text, 1))), tw = font.widthOfTextAtSize(text, size), a = Math.atan2(s.height, s.width);
      var cx = s.width / 2, cy = s.height / 2, x = cx - Math.cos(a) * tw / 2 + Math.sin(a) * size * 0.35, y = cy - Math.sin(a) * tw / 2 - Math.cos(a) * size * 0.35;
      p.drawText(text, { x: x, y: y, size: size, font: font, color: PDFLib.rgb(c[0], c[1], c[2]), opacity: o.opacity == null ? 0.18 : o.opacity, rotate: PDFLib.degrees(a * 180 / Math.PI) });
    });
    return doc.save();
  }
  async function getInfo(bytes) {
    var d = await PDFLib.PDFDocument.load(bytes, Object.assign(opts(), { updateMetadata: false }));
    var sizes = d.getPages().map(function (p) { var s = p.getSize(); return paperName(s.width, s.height); });
    return { pages: d.getPageCount(), title: d.getTitle() || '', author: d.getAuthor() || '', subject: d.getSubject() || '', keywords: d.getKeywords() || '', creator: d.getCreator() || '', producer: d.getProducer() || '', sizes: sizes };
  }
  /** Set or clear title/author/subject/keywords; clear=true wipes all of them and the creator/producer. */
  async function setInfo(bytes, info, clear) {
    var d = await PDFLib.PDFDocument.load(bytes, Object.assign(opts(), { updateMetadata: false }));
    var f = function (k) { return clear ? '' : String(info[k] || ''); };
    d.setTitle(f('title')); d.setAuthor(f('author')); d.setSubject(f('subject')); d.setKeywords(clear ? [] : String(info.keywords || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean));
    d.setCreator(clear ? '' : (info.creator || 'PDF Toolkit')); d.setProducer(clear ? '' : 'PDF Toolkit');
    return d.save();
  }
  /** Insert blank pages: where 'end' | 'after-each' | number (after that page, 1-based). Uses the size of the neighbouring page. */
  async function insertBlank(bytes, where) {
    var d = await PDFLib.PDFDocument.load(bytes, opts()), n = d.getPageCount(), size = function (i) { var s = d.getPage(Math.min(i, d.getPageCount() - 1)).getSize(); return [s.width, s.height]; };
    if (where === 'end') d.addPage(size(n - 1));
    else if (where === 'after-each') { for (var i = n - 1; i >= 0; i--) d.insertPage(i + 1, size(i)); }
    else { var k = Math.max(0, Math.min(n, Math.floor(+where))); d.insertPage(k, size(Math.max(0, k - 1))); }
    return d.save();
  }
  function paperName(w, h) {
    var a = Math.min(w, h), b = Math.max(w, h), near = function (x, y) { return Math.abs(a - x) < 3 && Math.abs(b - y) < 3; }, o = w > h ? ' landscape' : '';
    if (near(595.28, 841.89)) return 'A4' + o; if (near(612, 792)) return 'Letter' + o; if (near(419.53, 595.28)) return 'A5' + o; if (near(841.89, 1190.55)) return 'A3' + o; if (near(612, 1008)) return 'Legal' + o;
    return Math.round(w / 72 * 25.4) + '×' + Math.round(h / 72 * 25.4) + ' mm';
  }

  return { pageLabel: pageLabel, textSpot: textSpot, addPageNumbers: addPageNumbers, stamp: stamp, getInfo: getInfo, setInfo: setInfo, insertBlank: insertBlank, paperName: paperName, parseRanges: parseRanges, splitGroups: splitGroups, rot: rot, fitImage: fitImage, merge: merge, rebuild: rebuild, split: split, imagesToPdf: imagesToPdf, count: count };
});
