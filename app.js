(function () {
  'use strict';
  var T = window.PdfTool, $ = function (id) { return document.getElementById(id); };
  var mItems = [], oDoc = null, oPlan = [], sDoc = null, iItems = [];
  function msg(t, bad) { $('msg').textContent = t; $('msg').style.color = bad ? '#e74c3c' : ''; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function read(f) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(new Uint8Array(r.result)); }; r.onerror = rej; r.readAsArrayBuffer(f); }); }
  function save(bytes, name, type) { var a = el('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: type || 'application/pdf' })); a.download = name; a.click(); }
  function base(n) { return String(n).replace(/\.[^.]+$/, ''); }
  function btn(text, label, fn) { var b = el('button', null, text); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = fn; return b; }
  function fail(e) { msg('Could not read this PDF. ' + (e && e.message ? e.message : ''), true); }
  Array.prototype.forEach.call(document.querySelectorAll('[role=tab]'), function (t) {
    t.onclick = function () { Array.prototype.forEach.call(document.querySelectorAll('[role=tab]'), function (x) { x.setAttribute('aria-selected', String(x === t)); }); Array.prototype.forEach.call(document.querySelectorAll('[data-panel]'), function (p) { p.hidden = p.dataset.panel !== t.dataset.tab; }); msg(''); };
  });
  function list(box, items, onChange) {
    box.textContent = '';
    items.forEach(function (it, i) {
      var li = el('li'); li.appendChild(el('span', null, (i + 1) + '. ' + it.name + (it.count ? ' · ' + it.count + ' pages' : '')));
      li.appendChild(btn('↑', 'Move up', function () { if (i) { items.splice(i - 1, 0, items.splice(i, 1)[0]); onChange(); } }));
      li.appendChild(btn('↓', 'Move down', function () { if (i < items.length - 1) { items.splice(i + 1, 0, items.splice(i, 1)[0]); onChange(); } }));
      li.appendChild(btn('✕', 'Remove', function () { items.splice(i, 1); onChange(); }));
      box.appendChild(li);
    });
  }
  // merge
  function mRender() { list($('mList'), mItems, mRender); $('mGo').disabled = mItems.length < 2; }
  $('mFiles').addEventListener('change', async function () {
    var fs = Array.prototype.slice.call($('mFiles').files);
    for (var i = 0; i < fs.length; i++) { try { var b = await read(fs[i]); mItems.push({ name: fs[i].name, bytes: b, count: await T.count(b) }); } catch (e) { fail(e); } }
    $('mFiles').value = ''; mRender(); msg(mItems.length + ' PDF(s), ' + mItems.reduce(function (s, x) { return s + x.count; }, 0) + ' pages');
  });
  $('mGo').onclick = async function () { msg('Merging…'); try { var out = await T.merge(mItems); save(out, 'merged.pdf'); msg('Saved merged.pdf (' + mItems.reduce(function (s, x) { return s + x.count; }, 0) + ' pages)'); } catch (e) { fail(e); } };
  // organise
  function oRender() {
    var box = $('oPages'); box.textContent = '';
    oPlan.forEach(function (p, i) {
      var li = el('li'), sh = el('div', 'sheet', String(p.index + 1)); sh.style.transform = 'rotate(' + p.rotate + 'deg)';
      li.appendChild(sh);
      li.appendChild(btn('←', 'Move earlier', function () { if (i) { oPlan.splice(i - 1, 0, oPlan.splice(i, 1)[0]); oRender(); } }));
      li.appendChild(btn('↻', 'Rotate', function () { p.rotate = T.rot(p.rotate + 90); oRender(); }));
      li.appendChild(btn('✕', 'Delete page', function () { oPlan.splice(i, 1); oRender(); }));
      li.appendChild(btn('→', 'Move later', function () { if (i < oPlan.length - 1) { oPlan.splice(i + 1, 0, oPlan.splice(i, 1)[0]); oRender(); } }));
      box.appendChild(li);
    });
    $('oGo').disabled = !oPlan.length; msg(oDoc ? oPlan.length + ' of ' + oDoc.pages + ' pages in the new PDF' : '');
  }
  function oReset() { oPlan = []; for (var i = 0; i < oDoc.pages; i++) oPlan.push({ index: i, rotate: 0 }); }
  $('oFile').addEventListener('change', async function () {
    var f = $('oFile').files[0]; if (!f) return;
    try { var b = await read(f); oDoc = { name: f.name, bytes: b, pages: await T.count(b) }; oReset(); ['oApply', 'oRotAll', 'oReverse'].forEach(function (k) { $(k).disabled = false; }); oRender(); } catch (e) { fail(e); }
  });
  $('oApply').onclick = function () { try { oPlan = T.parseRanges($('oKeep').value, oDoc.pages).map(function (i) { return { index: i, rotate: 0 }; }); oRender(); } catch (e) { msg(e.message, true); } };
  $('oRotAll').onclick = function () { oPlan.forEach(function (p) { p.rotate = T.rot(p.rotate + 90); }); oRender(); };
  $('oReverse').onclick = function () { oPlan.reverse(); oRender(); };
  $('oGo').onclick = async function () { try { var out = await T.rebuild(oDoc.bytes, oPlan); save(out, base(oDoc.name) + '-edited.pdf'); msg('Saved ' + base(oDoc.name) + '-edited.pdf'); } catch (e) { fail(e); } };
  // split
  $('sFile').addEventListener('change', async function () { var f = $('sFile').files[0]; if (!f) return; try { var b = await read(f); sDoc = { name: f.name, bytes: b, pages: await T.count(b) }; $('sGo').disabled = false; msg(f.name + ' · ' + sDoc.pages + ' pages'); } catch (e) { fail(e); } });
  $('sMode').onchange = function () { $('sVal').value = $('sMode').value === 'every' ? '1' : '1-' + Math.max(1, Math.floor((sDoc ? sDoc.pages : 2) / 2)) + '; ' + (Math.floor((sDoc ? sDoc.pages : 2) / 2) + 1) + '-'; };
  $('sGo').onclick = async function () {
    try {
      var g = T.splitGroups(sDoc.pages, $('sMode').value, $('sVal').value); if (!g.length) throw new Error('Nothing to split');
      msg('Splitting…'); var parts = await T.split(sDoc.bytes, g), b = base(sDoc.name);
      var files = parts.map(function (p, i) { var r = g[i], label = r.length === 1 ? 'p' + (r[0] + 1) : 'p' + (r[0] + 1) + '-' + (r[r.length - 1] + 1); return { name: b + '-' + (i + 1) + '-' + label + '.pdf', data: p }; });
      save(window.Zip.zip(files), b + '-split.zip', 'application/zip'); msg(files.length + ' PDFs in ' + b + '-split.zip');
    } catch (e) { msg(e.message, true); }
  };
  // images
  function iRender() { list($('iList'), iItems, iRender); $('iGo').disabled = !iItems.length; }
  $('iFiles').addEventListener('change', async function () {
    var fs = Array.prototype.slice.call($('iFiles').files);
    for (var i = 0; i < fs.length; i++) if (/^image\/(png|jpeg)$/.test(fs[i].type)) iItems.push({ name: fs[i].name, type: fs[i].type, bytes: await read(fs[i]) });
    $('iFiles').value = ''; iRender(); msg(iItems.length + ' photo(s)');
  });
  $('iGo').onclick = async function () { msg('Making PDF…'); try { var out = await T.imagesToPdf(iItems, $('iSize').value, +$('iMargin').value); save(out, 'photos.pdf'); msg('Saved photos.pdf (' + iItems.length + ' pages)'); } catch (e) { msg('Could not add a photo: ' + e.message, true); } };
})();
