'use strict';
// Score Reader: imports PDFs once, renders every page to a JPEG stored in IndexedDB,
// so reading is just swapping pre-decoded images (fast on old iPads).

var PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/';
var PAGE_W = 1536;   // rendered page width in px (iPad 5th gen portrait at 2x)
var THUMB_W = 120;
var $ = function (id) { return document.getElementById(id); };

// ---------- IndexedDB ----------
var dbP = new Promise(function (res, rej) {
  var r = indexedDB.open('score-reader', 1);
  r.onupgradeneeded = function () {
    r.result.createObjectStore('scores', { keyPath: 'id' });
    r.result.createObjectStore('pages');
  };
  r.onsuccess = function () { res(r.result); };
  r.onerror = function () { rej(r.error); };
});
function tx(stores, mode, fn) {
  return dbP.then(function (db) {
    return new Promise(function (res, rej) {
      var t = db.transaction(stores, mode), out;
      out = fn(t);
      t.oncomplete = function () { res(out && 'result' in out ? out.result : out); };
      t.onerror = function () { rej(t.error); };
      t.onabort = function () { rej(t.error); };
    });
  });
}
function getAllScores() { return tx('scores', 'readonly', function (t) { return t.objectStore('scores').getAll(); }); }
function putScore(s) { return tx('scores', 'readwrite', function (t) { t.objectStore('scores').put(s); }); }
function getPage(id, n) { return tx('pages', 'readonly', function (t) { return t.objectStore('pages').get(id + ':' + n); }); }
function putPage(id, n, blob) { return tx('pages', 'readwrite', function (t) { t.objectStore('pages').put(blob, id + ':' + n); }); }
function deleteScore(s) {
  return tx(['scores', 'pages'], 'readwrite', function (t) {
    t.objectStore('scores').delete(s.id);
    t.objectStore('pages').delete(IDBKeyRange.bound(s.id + ':', s.id + ':￿'));
  });
}

if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

// ---------- Library ----------
var scores = [];
var thumbUrls = {};

function refresh() {
  return getAllScores().then(function (all) {
    scores = all.sort(function (a, b) { return a.title.localeCompare(b.title, undefined, { numeric: true }); });
    renderList();
  });
}

function renderList() {
  var q = $('search').value.trim().toLowerCase();
  var list = $('list');
  list.textContent = '';
  var shown = scores.filter(function (s) { return !q || s.title.toLowerCase().indexOf(q) >= 0; });
  $('empty').hidden = scores.length > 0;
  var frag = document.createDocumentFragment();
  shown.forEach(function (s) {
    var li = document.createElement('li');
    var img = document.createElement('img');
    if (s.thumb) img.src = thumbUrls[s.id] || (thumbUrls[s.id] = URL.createObjectURL(s.thumb));
    var info = document.createElement('div');
    info.className = 'info';
    info.innerHTML = '<div class="name"></div><div class="meta"></div>';
    info.firstChild.textContent = s.title;
    info.lastChild.textContent = s.pages + (s.pages === 1 ? ' page' : ' pages') +
      (s.lastPage ? ' · at page ' + (s.lastPage + 1) : '');
    var del = document.createElement('button');
    del.className = 'del';
    del.textContent = 'Delete';
    del.onclick = function (e) {
      e.stopPropagation();
      if (!confirm('Delete "' + s.title + '" from this iPad?')) return;
      deleteScore(s).then(refresh);
    };
    li.appendChild(img); li.appendChild(info); li.appendChild(del);
    li.onclick = function () { if (!document.body.classList.contains('editing')) openScore(s); };
    frag.appendChild(li);
  });
  list.appendChild(frag);
}

$('search').oninput = renderList;
$('editBtn').onclick = function () {
  var on = document.body.classList.toggle('editing');
  this.textContent = on ? 'Done' : 'Edit';
};

// ---------- Import ----------
var pdfjsP = null;
function loadPdfJs() {
  if (pdfjsP) return pdfjsP;
  pdfjsP = new Promise(function (res, rej) {
    var s = document.createElement('script');
    s.src = PDFJS + 'pdf.min.js';
    s.onload = function () {
      // Worker scripts must be same-origin, so wrap the CDN worker in a blob URL.
      fetch(PDFJS + 'pdf.worker.min.js').then(function (r) { return r.blob(); }).then(function (b) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(b);
        res(pdfjsLib);
      }, rej);
    };
    s.onerror = function () { pdfjsP = null; rej(new Error('Could not load the PDF engine. Connect to the internet once and try again.')); };
    document.head.appendChild(s);
  });
  return pdfjsP;
}

function canvasToBlob(c, q) {
  return new Promise(function (res) { c.toBlob(res, 'image/jpeg', q); });
}

function progress(text, frac) {
  $('progress').hidden = text == null;
  $('progressText').textContent = text || '';
  $('progressFill').style.width = Math.round((frac || 0) * 100) + '%';
}

var PDF_RE = /\.pdf$/i, XML_RE = /\.(mxl|musicxml|xml)$/i;
var SIZES = [32, 40, 50, 62, 78];            // Verovio scale % for each note size
var SIZE_NAMES = ['XS', 'S', 'M', 'L', 'XL'];
var defaultSize = +(localStorage.getItem('noteSize') || 2);

function thumbFrom(canvas) {
  var t = document.createElement('canvas');
  t.width = THUMB_W; t.height = Math.round(THUMB_W * canvas.height / canvas.width);
  t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
  return canvasToBlob(t, 0.7).then(function (b) { t.width = 0; return b; });
}

function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function scoreKind(name) { return XML_RE.test(name) ? 'xml' : 'pdf'; }
function titleOf(name) {
  return name.replace(/^.*\//, '').replace(/\.(pdf|mxl|musicxml|xml)$/i, '').replace(/[_]+/g, ' ').trim();
}
function findScore(title, kind) {
  return scores.filter(function (s) { return s.title === title && (s.kind || 'pdf') === kind; })[0];
}

// Shared importer. Each item: { name, title, same, size, sha, getFile() -> Promise<File> }
function runImport(todo, st) {
  function summary() {
    var parts = [];
    if (st.added) parts.push(st.added + ' new');
    if (st.updated) parts.push(st.updated + ' updated');
    if (st.unchanged) parts.push(st.unchanged + ' already in library');
    if (st.notScore) parts.push(st.notScore + ' skipped (not a score)');
    if (st.failed.length) parts.push('could not read: ' + st.failed.join(', '));
    if (!st.added && !st.updated && !st.failed.length) parts.unshift('Nothing new');
    notice(parts.join(' · '));
  }
  if (!todo.length) { summary(); return Promise.resolve(); }
  var needPdf = todo.some(function (t) { return scoreKind(t.name) === 'pdf'; });
  progress('Getting ready…', 0);
  return (needPdf ? loadPdfJs() : Promise.resolve(null)).then(function (pdfjs) {
    return todo.reduce(function (p, t, i) {
      return p.then(function () {
        var head = (i + 1) + ' of ' + todo.length + ': ' + t.title;
        progress('Downloading ' + head, i / todo.length);
        return t.getFile().then(function (f) {
          var onPage = function (pg, total) {
            progress('Adding ' + head + ' (page ' + pg + '/' + total + ')', (i + pg / total) / todo.length);
          };
          return scoreKind(t.name) === 'xml' ? importXml(f, t.title, t.same, onPage)
            : importPdf(pdfjs, f, t.title, t.same, onPage);
        }).then(function (s) {
          if (t.same) st.updated++; else st.added++;
          if (t.sha) { s.sha = t.sha; return putScore(s); }
        }, function (e) { console.error(e); st.failed.push(t.title); });
      });
    }, Promise.resolve());
  }).then(function () {
    progress(null);
    return refresh().then(summary);
  }, function (e) { progress(null); alert(e.message); });
}

// Import files picked from the Files app.
function importFiles(files) {
  var all = Array.prototype.slice.call(files);
  if (!all.length) return Promise.resolve();
  var st = { added: 0, updated: 0, unchanged: 0, notScore: 0, failed: [] }, todo = [];
  all.forEach(function (f) {
    if (!PDF_RE.test(f.name) && !XML_RE.test(f.name)) { st.notScore++; return; }
    var title = titleOf(f.name), same = findScore(title, scoreKind(f.name));
    if (same && same.size === f.size) { st.unchanged++; return; }
    todo.push({ name: f.name, title: title, same: same, getFile: function () { return Promise.resolve(f); } });
  });
  return runImport(todo, st);
}

// ---------- Sync from a private GitHub repository ----------
function syncCfg() {
  return { repo: (localStorage.getItem('syncRepo') || 'IronWarrior/score-library').trim(), token: (localStorage.getItem('syncToken') || '').trim() };
}
function gh(cfg, path, raw) {
  // No fetch "cache" option here: Safari turns it into Cache-Control/Pragma headers, which GitHub's
  // CORS rules reject. The file list URL carries a timestamp instead; blobs never change.
  return fetch('https://api.github.com/repos/' + cfg.repo + path, {
    headers: { Authorization: 'Bearer ' + cfg.token, Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json' }
  }).then(function (r) {
    if (r.status === 401) throw new Error('GitHub did not accept the access key. Check it in ⚙ Settings.');
    if (r.status === 404) throw new Error('Repository "' + cfg.repo + '" not found, or the access key cannot read it.');
    if (r.status === 409) return null; // empty repository
    if (!r.ok) throw new Error('GitHub error ' + r.status);
    return raw ? r.blob() : r.json();
  }, function (e) { throw new Error('Could not reach GitHub (' + ((e && e.message) || 'network error') + ').'); });
}

function syncNow() {
  var cfg = syncCfg();
  if (!cfg.repo || !cfg.token) { openSettings(); return Promise.resolve(); }
  progress('Checking GitHub for new scores…', 0);
  return gh(cfg, '/git/trees/HEAD?recursive=1&t=' + Date.now()).then(function (tree) {
    var st = { added: 0, updated: 0, unchanged: 0, notScore: 0, failed: [] }, todo = [], fixShas = [];
    (tree && tree.tree || []).forEach(function (e) {
      if (e.type !== 'blob' || /(^|\/)README\.md$/i.test(e.path) || /(^|\/)\./.test(e.path)) return;
      if (!PDF_RE.test(e.path) && !XML_RE.test(e.path)) { st.notScore++; return; }
      var title = titleOf(e.path), same = findScore(title, scoreKind(e.path));
      if (same && (same.sha === e.sha || (!same.sha && same.size === e.size))) {
        st.unchanged++;
        if (!same.sha) { same.sha = e.sha; fixShas.push(same); }
        return;
      }
      var name = e.path.replace(/^.*\//, '');
      todo.push({ name: name, title: title, same: same, sha: e.sha, getFile: function () {
        return gh(cfg, '/git/blobs/' + e.sha, true).then(function (b) { return new File([b], name); });
      } });
    });
    return Promise.all(fixShas.map(putScore)).then(function () { return runImport(todo, st); });
  }).then(function () { localStorage.setItem('lastSync', Date.now()); },
    function (e) { progress(null); alert(e.message); });
}

// ---------- Settings ----------
function openSettings() {
  var cfg = syncCfg();
  $('setRepo').value = cfg.repo;
  $('setToken').value = '';
  $('setToken').placeholder = cfg.token ? 'Saved — leave empty to keep it' : 'Paste access key';
  $('settings').hidden = false;
}
$('settingsBtn').onclick = openSettings;
$('setCancel').onclick = function () { $('settings').hidden = true; };
$('setSave').onclick = function () {
  localStorage.setItem('syncRepo', $('setRepo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''));
  var key = $('setToken').value.replace(/[\s\u00a0\u200b-\u200d\u2060\ufeff"'`]/g, '');
  if (key) localStorage.setItem('syncToken', key);
  $('settings').hidden = true;
  syncNow();
};
$('setForget').onclick = function () {
  if (!confirm('Remove the saved access key from this iPad?')) return;
  localStorage.removeItem('syncToken');
  openSettings();
};
$('setFiles').onclick = function () { $('settings').hidden = true; $('fileInput').click(); };
$('refreshBtn').onclick = function () { syncNow(); };

// ---------- Scan setup code (QR shown by setup.html on the PC) ----------
var JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
var jsqrP = null, scanStream = null, scanning = false;
function loadJsQR() {
  if (jsqrP) return jsqrP;
  jsqrP = new Promise(function (res, rej) {
    var s = document.createElement('script');
    s.src = JSQR;
    s.onload = function () { res(window.jsQR); };
    s.onerror = function () { jsqrP = null; rej(new Error('Could not load the QR scanner. Connect to the internet and try again.')); };
    document.head.appendChild(s);
  });
  return jsqrP;
}
function handleSetupCode(text) {
  var m = /^SR1\|([^|]+)\|(\S+)$/.exec(text || '');
  if (!m) return false;
  localStorage.setItem('syncRepo', m[1]);
  localStorage.setItem('syncToken', m[2]);
  notice('Connected. Getting your scores\u2026');
  syncNow();
  return true;
}
function startScan() {
  $('settings').hidden = true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { alert('The camera is not available here.'); return; }
  Promise.all([loadJsQR(), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })])
    .then(function (r) {
      var jsQR = r[0], v = $('scanVideo');
      scanStream = r[1];
      v.srcObject = scanStream;
      $('scanner').hidden = false;
      v.play();
      var c = document.createElement('canvas'), x = c.getContext('2d');
      scanning = true;
      (function tick() {
        if (!scanning) return;
        if (v.readyState >= 2 && v.videoWidth) {
          var w = 640, h = Math.round(640 * v.videoHeight / v.videoWidth);
          c.width = w; c.height = h;
          x.drawImage(v, 0, 0, w, h);
          var code = jsQR(x.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
          if (code && handleSetupCode(code.data)) { stopScan(); return; }
          if (code) $('scanHint').textContent = 'That QR code isn\u2019t a Score Reader setup code.';
        }
        setTimeout(tick, 150);
      })();
    }).catch(function (e) {
      stopScan();
      alert(e && e.name === 'NotAllowedError'
        ? 'Camera access was blocked. Allow the camera for Score Reader, then try again.'
        : (e && e.message) || 'Could not start the camera.');
    });
}
function stopScan() {
  scanning = false;
  if (scanStream) { scanStream.getTracks().forEach(function (t) { t.stop(); }); scanStream = null; }
  $('scanVideo').srcObject = null;
  $('scanner').hidden = true;
  $('scanHint').textContent = 'Point the camera at the QR code on your PC';
}
$('setScan').onclick = startScan;
$('scanCancel').onclick = stopScan;


var noticeTimer = 0;
function notice(msg) {
  $('notice').textContent = msg;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(function () { $('notice').hidden = true; }, 6000);
}

function importPdf(pdfjs, file, title, replacing, onPage) {
  var id = replacing ? replacing.id : newId();
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext('2d', { alpha: false });
  var thumb = null, doc, oldPages = replacing ? replacing.pages : 0;
  return file.arrayBuffer().then(function (buf) {
    return pdfjs.getDocument({ data: buf, isEvalSupported: false }).promise;
  }).then(function (d) {
    doc = d;
    var chain = Promise.resolve();
    for (var n = 1; n <= doc.numPages; n++) (function (n) {
      chain = chain.then(function () { return doc.getPage(n); }).then(function (page) {
        var vp1 = page.getViewport({ scale: 1 });
        var vp = page.getViewport({ scale: PAGE_W / vp1.width });
        canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
          page.cleanup();
          return n === 1 ? thumbFrom(canvas).then(function (b) { thumb = b; }) : null;
        }).then(function () { return canvasToBlob(canvas, 0.82); }).then(function (blob) {
          onPage(n, doc.numPages);
          return putPage(id, n - 1, blob);
        });
      });
    })(n);
    return chain;
  }).then(function () {
    canvas.width = canvas.height = 0; // free iOS canvas memory
    var pages = doc.numPages;
    doc.destroy();
    clearThumb(id);
    return deletePages(id, pages, oldPages).then(function () {
      var s = { id: id, title: title, size: file.size, kind: 'pdf', pages: pages, thumb: thumb,
        added: Date.now(), lastPage: 0 };
      return putScore(s).then(function () { return s; });
    });
  });
}

function clearThumb(id) { if (thumbUrls[id]) { URL.revokeObjectURL(thumbUrls[id]); delete thumbUrls[id]; } }

function deletePages(id, from, to) {
  if (from >= to) return Promise.resolve();
  return tx('pages', 'readwrite', function (t) {
    for (var k = from; k < to; k++) t.objectStore('pages').delete(id + ':' + k);
  });
}

// ---------- MusicXML: re-flowed for the iPad screen at a chosen note size ----------
function importXml(file, title, replacing, onPage) {
  var s = { id: replacing ? replacing.id : newId(), title: title, size: file.size, kind: 'xml',
    src: file.slice(0, file.size, file.type),
    sizeIdx: replacing && replacing.sizeIdx != null ? replacing.sizeIdx : defaultSize,
    pages: replacing ? replacing.pages : 0, thumb: null, added: Date.now(), lastPage: 0 };
  return layoutScore(s, onPage);
}

var worker = null, jobSeq = 0;
function engrave(msg, onPage) {
  if (!worker) worker = new Worker('engrave-worker.js');
  var id = ++jobSeq;
  msg.id = id;
  return new Promise(function (res, rej) {
    var chain = Promise.resolve(), total = 0;
    function h(e) {
      var m = e.data;
      if (m.id !== id) return;
      if (m.type === 'count') total = m.pages;
      else if (m.type === 'page') chain = chain.then(function () { return onPage(m.page, total, m.svg); });
      else {
        worker.removeEventListener('message', h);
        if (m.type === 'done') chain.then(function () { res(total); }, rej);
        else rej(new Error(m.message));
      }
    }
    worker.addEventListener('message', h);
    worker.postMessage(msg, [msg.data]);
  });
}

function svgToCanvas(svg, w, h) {
  var url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  var img = new Image();
  return new Promise(function (res, rej) {
    img.onload = res;
    img.onerror = function () { rej(new Error('Could not draw a page')); };
    img.src = url;
  }).then(function () {
    URL.revokeObjectURL(url);
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d', { alpha: false });
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.drawImage(img, 0, 0, w, h);
    return c;
  });
}

function layoutScore(s, onPage) {
  // Lay pages out in the shape of the iPad screen (portrait), in CSS pixels.
  var W = Math.min(screen.width, screen.height), H = Math.max(screen.width, screen.height);
  var pxW = PAGE_W, pxH = Math.round(PAGE_W * H / W);
  var oldPages = s.pages;
  return s.src.arrayBuffer().then(function (buf) {
    var b = new Uint8Array(buf, 0, 2);
    var zip = b[0] === 0x50 && b[1] === 0x4b; // .mxl is a zip file
    return engrave({ data: buf, zip: zip, width: W, height: H, scale: SIZES[s.sizeIdx] }, function (p, total, svg) {
      return svgToCanvas(svg, pxW, pxH).then(function (c) {
        var t = p === 1 ? thumbFrom(c).then(function (b) { s.thumb = b; }) : null;
        return Promise.resolve(t).then(function () { return canvasToBlob(c, 0.85); }).then(function (blob) {
          c.width = c.height = 0;
          onPage(p, total);
          return putPage(s.id, p - 1, blob);
        });
      });
    });
  }).then(function (n) {
    if (!n) throw new Error('No pages found');
    s.pages = n;
    clearThumb(s.id);
    return deletePages(s.id, n, oldPages).then(function () { return putScore(s); }).then(function () { return s; });
  });
}

$('fileInput').onchange = function () {
  importFiles(this.files).then(function () { $('fileInput').value = ''; });
};

// ---------- Reader ----------
var cur = null, pageIdx = 0, cache = {}, wake = null, hideTimer = 0;

function pageUrl(n) {
  if (n < 0 || n >= cur.pages) return Promise.resolve(null);
  if (!cache[n]) {
    cache[n] = getPage(cur.id, n).then(function (blob) {
      var url = URL.createObjectURL(blob);
      var im = new Image();
      im.src = url;
      return (im.decode ? im.decode() : Promise.resolve()).then(function () { return url; }, function () { return url; });
    });
  }
  return cache[n];
}

function trimCache() {
  Object.keys(cache).forEach(function (k) {
    if (Math.abs(k - pageIdx) > 2) {
      cache[k].then(function (u) { URL.revokeObjectURL(u); });
      delete cache[k];
    }
  });
}

function show(n) {
  if (!cur || n < 0 || n >= cur.pages) return;
  pageIdx = n;
  var want = n;
  pageUrl(n).then(function (url) {
    if (!cur || pageIdx !== want || !url) return;
    $('pageImg').src = url;
    $('pageNum').textContent = (n + 1) + ' / ' + cur.pages;
    pageUrl(n + 1); pageUrl(n - 1); // preload neighbours
    trimCache();
  });
  cur.lastPage = n;
  clearTimeout(saveTimer);
  var s = cur;
  saveTimer = setTimeout(function () { putScore(s); }, 800);
}
var saveTimer = 0;

function openScore(s) {
  cur = s; cache = {};
  $('title').textContent = s.title;
  $('sizeCtl').hidden = s.kind !== 'xml';
  $('sizeName').textContent = SIZE_NAMES[s.sizeIdx] || '';
  $('library').hidden = true;
  $('reader').hidden = false;
  show(Math.min(s.lastPage || 0, s.pages - 1));
  flashToolbar();
  requestWake();
}

function closeScore() {
  Object.keys(cache).forEach(function (k) { cache[k].then(function (u) { URL.revokeObjectURL(u); }); });
  cache = {};
  clearTimeout(saveTimer);
  if (cur) putScore(cur);
  cur = null;
  $('pageImg').removeAttribute('src');
  $('reader').hidden = true;
  $('library').hidden = false;
  if (wake) { wake.release(); wake = null; }
  renderList();
}

var busy = false;
function resize(delta) {
  if (!cur || busy) return;
  var s = cur, idx = Math.max(0, Math.min(SIZES.length - 1, s.sizeIdx + delta));
  if (idx === s.sizeIdx) return;
  busy = true;
  var frac = s.pages > 1 ? pageIdx / (s.pages - 1) : 0;
  s.sizeIdx = idx;
  localStorage.setItem('noteSize', defaultSize = idx);
  $('sizeName').textContent = SIZE_NAMES[idx];
  $('busyText').textContent = 'Laying out at size ' + SIZE_NAMES[idx] + '\u2026';
  $('busy').hidden = false;
  clearTimeout(hideTimer);
  layoutScore(s, function (p, total) {
    $('busyText').textContent = 'Laying out at size ' + SIZE_NAMES[idx] + '\u2026 page ' + p + ' of ' + total;
  }).then(function () {
    if (cur !== s) return;
    Object.keys(cache).forEach(function (k) { cache[k].then(function (u) { URL.revokeObjectURL(u); }); });
    cache = {};
    show(Math.round(frac * (s.pages - 1)));
  }, function (e) { alert(e.message); }).then(function () {
    busy = false;
    $('busy').hidden = true;
    flashToolbar();
  });
}
$('smaller').onclick = function () { resize(-1); };
$('bigger').onclick = function () { resize(1); };

function flashToolbar() {
  $('toolbar').classList.remove('hidden');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(function () { $('toolbar').classList.add("hidden"); }, 4000);
}

function requestWake() {
  if (navigator.wakeLock && cur) {
    navigator.wakeLock.request('screen').then(function (w) { wake = w; }, function () {});
  }
}
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible') requestWake();
});

// Tap zones: top strip = toolbar, left third = back, rest = forward. Swipes also work.
var touchX = 0, touchY = 0, touchT = 0;
$('reader').addEventListener('touchstart', function (e) {
  var t = e.touches[0]; touchX = t.clientX; touchY = t.clientY; touchT = Date.now();
}, { passive: true });
$('reader').addEventListener('touchend', function (e) {
  if (e.target.closest('#toolbar')) return;
  e.preventDefault(); // suppress the delayed click and double-tap zoom
  var t = e.changedTouches[0], dx = t.clientX - touchX, dy = t.clientY - touchY;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { show(pageIdx + (dx < 0 ? 1 : -1)); return; }
  if (Date.now() - touchT < 500) tap(t.clientX, t.clientY);
});
$('reader').addEventListener('click', function (e) {
  if (e.target.closest('#toolbar')) return;
  tap(e.clientX, e.clientY);
});
function tap(x, y) {
  if (busy) return;
  if (y < innerHeight * 0.12) { flashToolbar(); return; }
  show(pageIdx + (x < innerWidth / 3 ? -1 : 1));
}
// Arrow / Page keys: works with Bluetooth page-turner pedals.
document.addEventListener('keydown', function (e) {
  if (!cur || busy) return;
  if (/^(ArrowRight|ArrowDown|PageDown| )$/.test(e.key)) { e.preventDefault(); show(pageIdx + 1); }
  else if (/^(ArrowLeft|ArrowUp|PageUp)$/.test(e.key)) { e.preventDefault(); show(pageIdx - 1); }
  else if (e.key === 'Escape') closeScore();
});
$('backBtn').onclick = closeScore;

refresh();
