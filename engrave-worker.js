'use strict';
// Lays out MusicXML with Verovio in a background thread and sends back one SVG per page.
var VEROVIO = 'https://cdn.jsdelivr.net/npm/verovio@6.4.1/dist/verovio-toolkit-wasm.js';
var ready = null;

function load() {
  if (ready) return ready;
  // fetch() (not a direct importScripts) so the offline cache can store the engraver.
  ready = fetch(VEROVIO).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.blob();
  }).then(function (b) {
    return new Promise(function (res) {
      importScripts(URL.createObjectURL(b));
      verovio.module.onRuntimeInitialized = function () { res(new verovio.toolkit()); };
    });
  });
  ready.catch(function () { ready = null; });
  return ready;
}

onmessage = function (e) {
  var m = e.data;
  load().then(function (tk) {
    try {
      tk.setOptions({
        pageWidth: Math.round(m.width * 100 / m.scale),
        pageHeight: Math.round(m.height * 100 / m.scale),
        scale: m.scale,
        pageMarginTop: 40, pageMarginBottom: 40, pageMarginLeft: 40, pageMarginRight: 40,
        adjustPageHeight: false,
        justifyVertically: true,
        breaks: 'auto',
        footer: 'none',
        svgViewBox: true,
        svgRemoveXlink: true
      });
      var ok = m.zip ? tk.loadZipDataBuffer(m.data) : tk.loadData(new TextDecoder().decode(m.data));
      if (!ok) throw new Error('Could not read this MusicXML file.');
      var n = tk.getPageCount();
      postMessage({ id: m.id, type: 'count', pages: n });
      for (var p = 1; p <= n; p++) postMessage({ id: m.id, type: 'page', page: p, svg: tk.renderToSVG(p) });
      postMessage({ id: m.id, type: 'done' });
    } catch (err) {
      postMessage({ id: m.id, type: 'error', message: String(err && err.message || err) });
    }
  }, function (err) {
    postMessage({ id: m.id, type: 'error', message: 'Could not load the music engraver. Connect to the internet once and try again.' });
  });
};
