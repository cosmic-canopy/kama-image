// js/imagetests.js: the page's cases' own half (src/page_web.kama). It stands between js/imageseam.js and the browser: it
// counts each ImageBitmap and VideoFrame made and closed, and stands in for a browser that has neither, that refuses a
// file, or that gives a frame's pixels in an order this machine's browsers never give. Quoted wherever the browser or the
// seam's release build reads a name (tools/closure-names.mjs).

mergeInto(LibraryManager.library, {
  $imagetests: {
    // createImageBitmap and VideoFrame as the browser has them
    bitmap: null,
    frame: null,
    // ImageBitmaps made, and closed; VideoFrames made, and closed
    counts: [0, 0, 0, 0],
    // the bytes of the last file the browser was handed
    handed: 0,

    counted: function (thing, at) {
      var close = thing['close'];
      imagetests.counts[at]++;
      thing['close'] = function () { imagetests.counts[at + 1]++; close.call(thing); };
      return thing;
    },

    // A frame of `bitmap` in `order`, its samples 0, 1, 2 … in the frame's own order, each a byte: what is read back says
    // which byte went where. `order` may be one that no picture is read from; `broken`, one whose copy fails.
    faked: function (bitmap, order, broken) {
      var w = bitmap.width, h = bitmap.height;
      return {
        'format': order,
        'close': function () {},
        'copyTo': async function (into, options) {
          if (broken) throw new Error('no copy');
          var place = options['layout'][0], view = new Uint8Array(into.buffer, into.byteOffset, into.byteLength);
          for (var y = 0; y < h; y++) {
            for (var x = 0; x < w * 4; x++) view[place['offset'] + y * place['stride'] + x] = (y * w * 4 + x) & 255;
          }
        },
      };
    },
  },

  // The browser the seam meets from here on: 0 this one; 1 with no VideoFrame; 2 with no createImageBitmap; 3 one that
  // refuses every file; 4 one that decodes a file to a picture of another size; 5 one that makes no frame; 6 one whose
  // copy fails; 7 one whose frame is NV12; 8 to 11 one whose frame is RGBA, RGBX, BGRA or BGRX.
  imagetests_browser__deps: ['$imagetests'],
  imagetests_browser: function (mode) {
    if (!imagetests.bitmap) {
      imagetests.bitmap = globalThis['createImageBitmap'];
      imagetests.frame = globalThis['VideoFrame'];
    }
    globalThis['createImageBitmap'] = mode === 2 ? undefined : async function (source) {
      if (source instanceof Blob) imagetests.handed = source['size'];
      if (mode === 3) throw new Error('refused');
      var made = await imagetests.bitmap.apply(globalThis, arguments);
      if (mode === 4) made = await imagetests.bitmap.call(globalThis, made, 0, 0, made.height, made.width);
      return imagetests.counted(made, 0);
    };
    globalThis['VideoFrame'] = mode === 1 ? undefined : function (source, init) {
      if (mode === 5) throw new Error('no frame');
      var order = { 6: 'BGRX', 7: 'NV12', 8: 'RGBA', 9: 'RGBX', 10: 'BGRA', 11: 'BGRX' }[mode];
      return imagetests.counted(order ? imagetests.faked(source, order, mode === 6) : new imagetests.frame(source, init), 2);
    };
  },

  // 0 ImageBitmaps made, 1 closed, 2 VideoFrames made, 3 closed, 4 the pictures the seam holds, 5 the last file's bytes.
  imagetests_count__deps: ['$imagetests', '$imageseam'],
  imagetests_count: function (what) {
    if (what === 5) return imagetests.handed;
    return what === 4 ? Object.keys(imageseam.live).length : imagetests.counts[what];
  },
});
