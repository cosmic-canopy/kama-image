// js/ktx2seam.js: @kama/image's Web Worker, linked into a program built for the web that decodes a KTX2 through a request
// (`jsLibraries`; AGENTS.image.md § Decided, 12). A worker runs the program's own wasm again, in a memory of its own, for
// Basis Universal's transcoder alone (csrc/basisseam.h): nothing else of the program runs there, and no second file is
// shipped. It is handed a file and the plan src/ktx2/detail/plan.kama made of it, and answers with the texture's bytes.
//
// A page has at most two, made as files are asked for and ended a second after the last, Babylon.js' own figure. Where it
// can make none (its Content-Security-Policy forbids a worker of a `blob:`, node has no Worker, the program's memory is
// shared and so imported), each file is left to the page's thread, which src/web/texturing_web.kama polls it on.
//
// A release build runs Closure over this file (kama 0.9.966, KR-289), which renames every name it cannot prove the
// browser's, so a name the browser reads is quoted, and the gate (tools/closure-names.mjs) holds each to its release
// build. The worker's own program is text, which Closure leaves as it is, and what passes between the two is arrays.
// These are the seam's own, which Closure may rename:
// closure-own: next live crew queue barred turned names url program start run bar over
// closure-own: file plan bytes state code made worker ready job rest

mergeInto(LibraryManager.library, {
  // The files asked for and not yet dropped, by number: each its bytes and its plan until a worker has them. `state` is 0
  // while a worker has it or is to, 1 its texture is here, 2 the transcoder refused it, as `code` says, or 3 it is the
  // page's own to transcode. `crew` is the workers, `queue` the files none has yet.
  $ktx2seam: {
    next: 1,
    live: {},
    crew: [],
    queue: [],
    barred: false,
    turned: false,
    names: null,
    url: null,

    // The worker's program. Its first message is where the wasm is, its names for its table of functions, malloc, free and
    // what grows its memory, and where in the table the transcoder is, and is answered with nothing, or with why it cannot
    // start. Every other is a file, its plan and its
    // texture's size, answered with the transcoder's code and the texture. The program's every import but that one is a
    // refusal, since the transcoder reaches none unless it ends the program, and then the worker ends instead.
    program: function () {
      return 'var names, wasm, memory;' +
        'function made(module) {' +
        '  var imports = {};' +
        '  WebAssembly.Module.imports(module).forEach(function (i) {' +
        '    (imports[i.module] = imports[i.module] || {})[i.name] = i.name === names[4]' +
        '      ? function (size) { try { memory.grow(((size >>> 0) - memory.buffer.byteLength + 65535) >>> 16); return 1; } catch (e) { return 0; } }' +
        '      : function () { throw new Error("the transcoder reached " + i.name); };' +
        '  });' +
        '  return WebAssembly.instantiate(module, imports);' +
        '}' +
        'function ready(instance) {' +
        '  wasm = instance.exports;' +
        '  memory = Object.values(wasm).find(function (v) { return v instanceof WebAssembly.Memory; });' +
        '  if (!memory || !wasm[names[1]] || !wasm[names[2]] || !wasm[names[3]] || !wasm[names[1]].get(names[5])) throw new Error("the wasm exports no transcoder");' +
        '  postMessage([]);' +
        '}' +
        'function get() { return fetch(names[0], { credentials: "same-origin" }); }' +
        'onmessage = function (e) {' +
        '  var d = e.data;' +
        '  if (!names) {' +
        '    names = d;' +
        '    WebAssembly.compileStreaming(get()).catch(function () { return get().then(function (r) { return r.arrayBuffer(); }).then(WebAssembly.compile); })' +
        '      .then(made).then(ready).catch(function (err) { postMessage([String(err)]); });' +
        '    return;' +
        '  }' +
        '  var malloc = wasm[names[2]], free = wasm[names[3]], code = 1, bytes = null;' +
        '  var file = malloc(d[0].length) >>> 0, plan = malloc(d[1].length) >>> 0, into = malloc(d[2]) >>> 0;' +
        '  if (file && plan && into) {' +
        '    var heap = new Uint8Array(memory.buffer);' +
        '    heap.set(d[0], file);' +
        '    heap.set(d[1], plan);' +
        '    code = wasm[names[1]].get(names[5])(file, plan, into);' +
        '    if (code === 0) bytes = memory.buffer.slice(into, into + d[2]);' +
        '  }' +
        '  free(into); free(plan); free(file);' +
        '  postMessage([code, bytes], bytes ? [bytes] : []);' +
        '};';
    },

    // A worker more, its wasm the page's own.
    start: function () {
      var one = { worker: null, ready: false, job: 0, rest: 0 };
      ktx2seam.crew.push(one);
      try {
        if (!ktx2seam.url) ktx2seam.url = URL.createObjectURL(new Blob([ktx2seam.program()], { 'type': 'text/javascript' }));
        one.worker = new Worker(ktx2seam.url);
      } catch (err) { ktx2seam.bar(one); return; }
      one.worker.onmessage = function (e) {
        var said = e.data;
        if (!one.ready) {
          if (said.length) { ktx2seam.bar(one); return; }
          one.ready = true;
        } else {
          ktx2seam.over(one, said[0], said[1]);
        }
        ktx2seam.run();
      };
      // One that cannot start, or one the transcoder ended: its file is refused, and another worker made for the next.
      one.worker.onerror = function (e) {
        e.preventDefault();
        if (!one.ready) { ktx2seam.bar(one); return; }
        one.worker.terminate();
        ktx2seam.crew.splice(ktx2seam.crew.indexOf(one), 1);
        ktx2seam.over(one, 2, null);
        ktx2seam.run();
      };
      one.worker.postMessage(ktx2seam.names);
    },

    // `one` did not start, so no other is made, and with none left every file waiting is the page's.
    bar: function (one) {
      ktx2seam.barred = true;
      if (one.worker) one.worker.terminate();
      ktx2seam.crew.splice(ktx2seam.crew.indexOf(one), 1);
      ktx2seam.run();
    },

    // `one`'s file is answered; nothing is kept of one dropped meanwhile.
    over: function (one, code, bytes) {
      var held = ktx2seam.live[one.job];
      one.job = 0;
      if (!held) return;
      held.code = code;
      held.made = bytes ? new Uint8Array(bytes) : null;
      held.state = code === 0 ? 1 : 2;
    },

    // The files waiting, each handed to a worker with none, or to the page where there are no workers to be had; a worker
    // more while files outnumber the ones starting; and one with nothing to do ended in a second.
    run: function () {
      var starting = 0;
      ktx2seam.queue = ktx2seam.queue.filter(function (id) { return ktx2seam.live[id]; });
      ktx2seam.crew.forEach(function (one) {
        if (!one.ready) { starting++; return; }
        if (one.job) return;
        var id = ktx2seam.queue.shift();
        if (!id) {
          if (!one.rest) {
            one.rest = setTimeout(function () {
              one.worker.terminate();
              ktx2seam.crew.splice(ktx2seam.crew.indexOf(one), 1);
            }, 1000);
          }
          return;
        }
        clearTimeout(one.rest);
        one.rest = 0;
        one.job = id;
        var held = ktx2seam.live[id];
        one.worker.postMessage([held.file, held.plan, held.bytes], [held.file.buffer, held.plan.buffer]);
        held.file = held.plan = null;
      });
      if (ktx2seam.barred) {
        if (ktx2seam.crew.length === 0) {
          ktx2seam.queue.forEach(function (id) { ktx2seam.live[id].state = 3; });
          ktx2seam.queue = [];
        }
      } else if (ktx2seam.queue.length > starting && ktx2seam.crew.length < 2) {
        ktx2seam.start();
      }
    },
  },

  // The `size` bytes at `file` to be transcoded by the `steps` numbers at `plan` to `bytes` bytes, both copied, by the
  // function at `transcode` in the wasm's table, the same place in a worker's: its number.
  ktx2seam_web_new__deps: ['$ktx2seam', '$wasmTable', 'malloc', 'free', 'emscripten_resize_heap'],
  ktx2seam_web_new: function (transcode, file, size, plan, steps, bytes) {
    if (!ktx2seam.names) {
      // what the wasm calls each: a release build's names are its own, and a debug build's functions are wrapped, theirs kept
      var named = function (all, f, plain) {
        for (var k in all) if (all[k] === f) return k;
        return plain;
      };
      var where = findWasmBinary(), base = typeof document === 'object' ? document.baseURI : globalThis.location ? globalThis.location.href : undefined;
      ktx2seam.names = [
        typeof where === 'string' && base ? new URL(where, base).href : '',
        named(wasmExports, wasmTable, '__indirect_function_table'), named(wasmExports, _malloc, 'malloc'), named(wasmExports, _free, 'free'),
        named(wasmImports, _emscripten_resize_heap, 'emscripten_resize_heap'), transcode,
      ];
    }
    var id = ktx2seam.next++;
    ktx2seam.live[id] = { file: HEAPU8.slice(file, file + size), plan: HEAPU8.slice(plan, plan + 8 * steps), bytes: bytes, state: 0, code: 0, made: null };
    ktx2seam.queue.push(id);
    ktx2seam.run();
    return id;
  },

  ktx2seam_web_state__deps: ['$ktx2seam'],
  ktx2seam_web_state: function (id) { return ktx2seam.live[id].state; },

  // Why the transcoder refused it, as basisseam_transcode says it.
  ktx2seam_web_code__deps: ['$ktx2seam'],
  ktx2seam_web_code: function (id) { return ktx2seam.live[id].code; },

  // The texture into `into`, whose size a worker's is held to, since nothing else holds a write here to it.
  ktx2seam_web_take__deps: ['$ktx2seam'],
  ktx2seam_web_take: function (id, into, bytes) {
    var made = ktx2seam.live[id].made;
    if (made.length !== bytes) abort('ktx2seam: ' + made.length + ' bytes for a texture of ' + bytes);
    HEAPU8.set(made, into);
  },

  // Whether the page's thread may transcode a file now: once each turn of its event loop.
  ktx2seam_web_turn__deps: ['$ktx2seam'],
  ktx2seam_web_turn: function () {
    if (ktx2seam.turned) return 0;
    ktx2seam.turned = true;
    setTimeout(function () { ktx2seam.turned = false; }, 0);
    return 1;
  },

  // The file back, for the page's thread to transcode.
  ktx2seam_web_file__deps: ['$ktx2seam'],
  ktx2seam_web_file: function (id, into, size) {
    var file = ktx2seam.live[id].file;
    if (file.length !== size) abort('ktx2seam: a file of ' + file.length + ' bytes for ' + size);
    HEAPU8.set(file, into);
  },

  // The file and everything held for it given up, whether or not a worker has answered.
  ktx2seam_web_drop__deps: ['$ktx2seam'],
  ktx2seam_web_drop: function (id) { delete ktx2seam.live[id]; },
});
