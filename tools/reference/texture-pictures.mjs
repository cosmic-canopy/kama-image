// The pictures tools/reference/ktx2-textures.sh encodes: `node texture-pictures.mjs <file> <width> <height> <channels>
// [<seed>]` writes a picture's bytes, row by row from the top. Each holds what a block encoder treats differently: a ramp
// in each axis, a hard edge, flat blocks, noise, and an alpha that is solid, clear and between, so a file of a few dozen
// blocks uses many of UASTC's modes and several of ETC1S's codebook entries.
import { writeFileSync } from 'node:fs';
const [file, w, h, channels, seed = '1'] = process.argv.slice(2);
const width = +w, height = +h, n = +channels;
let state = (+seed * 2654435761) >>> 0;
const random = () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state & 255; };
const out = Buffer.alloc(width * height * n);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const u = width > 1 ? x / (width - 1) : 0, v = height > 1 ? y / (height - 1) : 0;
    let p = [Math.round(255 * u), Math.round(255 * v), Math.round(255 * (1 - u) * v), 255];
    const noise = [random(), random(), random(), random()];
    if (u < 0.25 && v > 0.5) p = [200, 40, 90, 255];                        // flat
    else if (u > 0.75 && v < 0.5) p = noise;                                // noise, its alpha too
    else if ((x + y) % 11 === 0) p = [255 - p[0], p[1], 255 - p[2], 128];   // an edge a block or two holds
    else if (v > 0.75) p[3] = Math.round(255 * u);                          // an alpha ramp
    else if (u > 0.5 && u < 0.625) p[3] = 0;                                // clear
    for (let c = 0; c < n; c++) out[(y * width + x) * n + c] = p[c];
  }
}
writeFileSync(file, out);
