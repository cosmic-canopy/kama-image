// The source images the JPEG fixtures are made from, drawn here so every fixture carries this package's licence:
// node craft-jpeg.mjs <out dir>. Each is a PPM (P6) or a PGM (P5), libjpeg-turbo's cjpeg's own input formats.
//
// What each image holds is what a decoder's steps are held to: smooth ramps (the DC prediction, the low frequencies),
// edges and a checker (the high frequencies, the IDCT's range limit), and noise from a fixed generator (every
// coefficient, so every Huffman code length is reached). Its width and height are never all multiples of 16, so the
// blocks and MCUs past the image's edge are reached too.
import fs from 'node:fs';
import path from 'node:path';

const [outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

// a fixed generator, so a run writes the same bytes every time (xorshift32)
function noise(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s & 0xff; };
}

// One sample of channel `c` at (x, y) of a `w` by `h` image: a ramp across, another down, a checker in one quarter, a
// hard edge down the middle, and noise in the lower half.
function sample(x, y, w, h, c, rnd) {
    const ramp = c === 0 ? (x * 255) / Math.max(1, w - 1) : c === 1 ? (y * 255) / Math.max(1, h - 1) : ((x + y) * 255) / Math.max(1, w + h - 2);
    let v = ramp;
    if (x < w / 2 && y < h / 2 && ((x >> 1) + (y >> 1)) % 2 === 0) v = 255 - v;
    if (x === Math.floor(w / 2)) v = c === 2 ? 0 : 255;
    if (y >= h / 2) v = (v + rnd()) / 2;
    return Math.max(0, Math.min(255, Math.round(v)));
}

function write(name, w, h, channels, seed) {
    const rnd = noise(seed);
    const px = Buffer.alloc(w * h * channels);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            for (let c = 0; c < channels; c++) px[(y * w + x) * channels + c] = sample(x, y, w, h, c, rnd);
        }
    }
    const head = Buffer.from(`${channels === 1 ? 'P5' : 'P6'}\n${w} ${h}\n255\n`, 'latin1');
    fs.writeFileSync(path.join(outDir, name), Buffer.concat([head, px]));
}

write('grey-8x8.pgm', 8, 8, 1, 1);
write('grey-17x13.pgm', 17, 13, 1, 2);
write('grey-33x29.pgm', 33, 29, 1, 3);
write('colour-17x13.ppm', 17, 13, 3, 4);
write('colour-33x29.ppm', 33, 29, 3, 5);
write('colour-64x48.ppm', 64, 48, 3, 6);
// narrow, so a component sampled at half the width is 2 samples across, which libjpeg-turbo upsamples by repeating
write('colour-4x13.ppm', 4, 13, 3, 7);
// at 4:2:0, luma 3 block rows over 2 MCU rows, so the last MCU row holds one real block row and a padded one
write('colour-33x20.ppm', 33, 20, 3, 8);
// past 32,767 across, and down, the longest side Chromium makes a VideoFrame of: each 8 samples of one value, every block
// another than those beside it, so a piece read back a sample out of place shows, and a block codes in a few bytes
function long(name, w, h) {
    const px = Buffer.alloc(w * h);
    for (let i = 0; i < w * h; i++) px[i] = 16 + ((((w > h ? i % w : Math.floor(i / w)) >> 3) * 37) % 224);
    fs.writeFileSync(path.join(outDir, name), Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`, 'latin1'), px]));
}
long('grey-32769x3.pgm', 32769, 3);
long('grey-3x32769.pgm', 3, 32769);
