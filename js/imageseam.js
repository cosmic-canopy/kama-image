// js/imageseam.js: @kama/image's page half, linked into a program built for the web (`jsLibraries`): a picture decoded by
// the browser and read back as bytes, for a format whose decoder the browser ships (AGENTS.image.md § Decided, 5 and 9).
// It knows no format: it is handed a file's bytes, in pieces, and its media type.
//
// `createImageBitmap` decodes, converting no colour and premultiplying nothing. The pixels come back through a
// `VideoFrame`, which holds the picture as it was decoded, and never through a 2D canvas, whose pixels Brave alters
// against fingerprinting, and Firefox and Safari in a private window. They are read in the frame's own byte order and
// put in RGBA here: asked to do it, Firefox takes twice as long (RESEARCH.md § 7).
//
// A release build runs Closure over this file (kama 0.9.966, KR-289), which renames every name it cannot prove the
// browser's, so a name the browser reads is quoted, and the gate (tools/closure-names.mjs) holds each to its release
// build. These are the seam's own, which Closure may rename:
// closure-own: next live file at state pixels gone pack copy

mergeInto(LibraryManager.library, {
  // The pictures asked for and not yet dropped, by number: each its file until it is decoded, then its pixels.
  // `state` is 0 while the browser works, then 1 its pixels are here, 2 the browser refused the file, or 3 this browser
  // decodes no picture for a page, or gives none of its pixels back as they are.
  $imageseam: {
    next: 1,
    live: {},

    // `bitmap`, or the `w` by `h` of it at (x, 0) given as a bitmap of its own, into `pixels`, a picture `across` wide,
    // each pixel its red, green, blue and alpha, an alpha the frame does not keep made opaque.
    copy: async function (bitmap, pixels, x, across) {
      var frame = new globalThis['VideoFrame'](bitmap, { 'timestamp': 0 });
      try {
        var order = frame['format'];
        if (order !== 'RGBA' && order !== 'RGBX' && order !== 'BGRA' && order !== 'BGRX') throw new Error('a frame of ' + order);
        await frame['copyTo'](pixels, { 'layout': [{ 'offset': x * 4, 'stride': across * 4 }] });
        return order;
      } finally { frame['close'](); }
    },

    // `pixels` in `order`, put in RGBA.
    pack: function (pixels, order) {
      if (order === 'RGBA') return;
      var words = new Uint32Array(pixels.buffer), swap = order.charAt(0) === 'B', solid = order.charAt(3) === 'X' ? 0xff000000 : 0;
      for (var i = 0; i < words.length; i++) {
        var v = words[i];
        if (swap) v = (v & 0xff00ff00) | ((v >>> 16) & 0xff) | ((v & 0xff) << 16);
        words[i] = v | solid;
      }
    },
  },

  // A picture to be asked for, its file `size` bytes: its number.
  imageseam_web_new__deps: ['$imageseam'],
  imageseam_web_new: function (size) {
    var id = imageseam.next++;
    imageseam.live[id] = { file: new Uint8Array(size), at: 0, state: 0, pixels: null, gone: false };
    return id;
  },

  // The file's next `size` bytes, copied from `from`. One buffer, whatever its pieces: Firefox tells a picture's type
  // from its first three bytes, and refuses a Blob whose first part holds fewer.
  imageseam_web_piece__deps: ['$imageseam'],
  imageseam_web_piece: function (id, from, size) {
    var held = imageseam.live[id];
    held.file.set(HEAPU8.subarray(from, from + size), held.at);
    held.at += size;
  },

  // Ask the browser for the picture, a `width` by `height` one of the media type `type`.
  imageseam_web_decode__deps: ['$imageseam', '$UTF8ToString'],
  imageseam_web_decode: function (id, type, width, height) {
    var held = imageseam.live[id], file = held.file, media = UTF8ToString(type);
    held.file = null;
    if (typeof createImageBitmap !== 'function' || typeof globalThis['VideoFrame'] !== 'function') { held.state = 3; return; }
    (async function () {
      var bitmap;
      try {
        bitmap = await createImageBitmap(new Blob([file], { 'type': media }), { 'colorSpaceConversion': 'none', 'premultiplyAlpha': 'none' });
      } catch (err) { held.state = 2; return; }
      try {
        // another size is another picture than the file's header gives
        if (bitmap.width !== width || bitmap.height !== height) { held.state = 2; return; }
        if (held.gone) return;
        var pixels = new Uint8Array(width * height * 4), order = null;
        try { order = await imageseam.copy(bitmap, pixels, 0, width); }
        catch (err) {
          // Chromium makes no frame with a side past 32,767 (media's kMaxDimension), so a picture no frame is made of is
          // read in pieces, each a bitmap of its own, a short one's its only piece, and refused as it was. The buffer has a
          // row more than the picture: a copy's offset and its every whole stride must fit, though its last ends short
          var side = 16384;
          pixels = new Uint8Array(width * (height + 1) * 4);
          for (var y = 0; y < height; y += side) {
            for (var x = 0; x < width; x += side) {
              var part = await createImageBitmap(bitmap, x, y, Math.min(side, width - x), Math.min(side, height - y),
                                                 { 'colorSpaceConversion': 'none', 'premultiplyAlpha': 'none' });
              try { order = await imageseam.copy(part, pixels, y * width + x, width); }
              finally { part.close(); }
            }
          }
        }
        imageseam.pack(pixels, order);
        held.pixels = pixels.subarray(0, width * height * 4);
        held.state = 1;
      } catch (err) { held.state = 3; }
      finally { bitmap.close(); }
    })();
  },

  imageseam_web_state__deps: ['$imageseam'],
  imageseam_web_state: function (id) { return imageseam.live[id].state; },

  // The picture's samples into `into`: `channels` 4, or 1, its red alone, which a grey picture's every channel is.
  // Nothing else holds a write here to the caller's buffer, `size` bytes, so a picture of another size stops the program.
  imageseam_web_take__deps: ['$imageseam'],
  imageseam_web_take: function (id, into, size, channels) {
    var pixels = imageseam.live[id].pixels;
    if (pixels.length / 4 * channels !== size) abort('imageseam: ' + pixels.length / 4 * channels + ' samples for a buffer of ' + size);
    if (channels === 4) { HEAPU8.set(pixels, into); return; }
    for (var i = 0, n = pixels.length / 4; i < n; i++) HEAPU8[into + i] = pixels[4 * i];
  },

  // The picture and everything held for it given up, whether or not the browser has answered.
  imageseam_web_drop__deps: ['$imageseam'],
  imageseam_web_drop: function (id) {
    imageseam.live[id].gone = true;
    delete imageseam.live[id];
  },
});
