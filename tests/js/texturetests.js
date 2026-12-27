// js/texturetests.js: the texture requests' cases' own half (src/texturepage_web.kama). It stands between js/ktx2seam.js and
// the browser: it counts the workers made and ended, and stands in for a browser that can make none, that starts none, or
// whose worker ends in the middle of a file. The seam's own names are written as it writes them, since Closure renames a
// name the same way in both.

mergeInto(LibraryManager.library, {
  $texturetests: {
    // Worker as the browser has it, and the seam's own program
    worker: null,
    program: null,
    // workers made, ended, alive now and the most alive at once
    counts: [0, 0, 0, 0],
  },

  // The browser the seam meets from here on, its workers and all it has learned of the last one forgotten: 0 this one; 1
  // with no Worker; 2 whose worker ends at every file; 3 whose worker finds no wasm where the page's is; 4 whose worker
  // never starts, as where a Content-Security-Policy forbids one; 5 whose server gives the wasm no media type of its own.
  texturetests_browser__deps: ['$texturetests', '$ktx2seam'],
  texturetests_browser: function (mode) {
    var t = texturetests;
    if (!t.program) {
      t.worker = globalThis['Worker'];
      t.program = ktx2seam.program;
    }
    ktx2seam.crew.forEach(function (one) { clearTimeout(one.rest); one.worker.terminate(); });
    ktx2seam.crew = [];
    ktx2seam.barred = false;
    ktx2seam.url = null;
    ktx2seam.program = function () {
      var own = t.program();
      if (mode === 2) return 'var on; onmessage = function () { if (on) throw new Error("the end"); on = true; postMessage([]); };';
      if (mode === 3) return own.replace('names = d;', 'names = d; names[0] += ".none";');
      if (mode === 5) return 'WebAssembly.compileStreaming = function () { return Promise.reject(new TypeError("no media type")); };' + own;
      return own;
    };
    if (mode === 1 || !t.worker) { globalThis['Worker'] = undefined; return; }
    globalThis['Worker'] = function (url) {
      var made = new t.worker(url), end = made.terminate, ended = false;
      t.counts[0]++;
      t.counts[2]++;
      t.counts[3] = Math.max(t.counts[3], t.counts[2]);
      made.terminate = function () {
        if (!ended) { t.counts[1]++; t.counts[2]--; }
        ended = true;
        end.call(made);
      };
      if (mode === 4) {
        made.postMessage = function () {};
        setTimeout(function () { made.onerror(new Event('error', { 'cancelable': true })); }, 0);
      }
      return made;
    };
  },

  // 0 workers made, 1 ended, 2 alive, 3 the most alive at once, 4 the files the seam holds, 5 whether it makes no more
  // workers, 6 whether this browser has Worker.
  texturetests_count__deps: ['$texturetests', '$ktx2seam'],
  texturetests_count: function (what) {
    if (what === 4) return Object.keys(ktx2seam.live).length;
    if (what === 5) return ktx2seam.barred ? 1 : 0;
    if (what === 6) return texturetests.worker ? 1 : 0;
    return texturetests.counts[what];
  },
});
