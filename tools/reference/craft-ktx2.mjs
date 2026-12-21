#!/usr/bin/env node
// tools/reference/craft-ktx2.mjs <dir>: writes the crafted KTX2 files KTX2's header read is held to, each built field by
// field to keep or break one of libktx's rules (KTX-Software at 7078dfd: ktxCheckHeader2_ in lib/src/checkheader.c,
// ktxTexture2_constructFromStreamAndHeader and ktxFormatSize_initFromDfd in lib/src/texture2.c, interpretDFD in
// external/dfdutils/interpretdfd.c, ktxHashList_Deserialize in lib/src/hashlist.c). Run by tools/reference/ktx2.sh,
// which then records libktx's answer for each; tests/src/ktx2.kama holds the read's own answer, kind and byte.
//
// A base file is a 4 by 4 R8G8B8A8_SRGB texture of one level: its header, a level index of one entry at 80, a DFD of
// 92 bytes at 104, and its level's 64 bytes at 208, 272 bytes in all.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: craft-ktx2.mjs <dir>'); process.exit(2); }
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; };
const align = (v, n) => Math.ceil(v / n) * n;
const ID = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);

// A DFD sample: its offset and length in bits, channel, qualifiers (0x10 linear, 0x20 exponent, 0x40 signed,
// 0x80 float), sample position word, lower and upper.
const sample = ({ offset = 0, bits = 8, channel = 0, q = 0, position = 0, lower = 0, upper = 255 }) => Buffer.concat([
    u32((offset & 0xffff) | (((bits - 1) & 0xff) << 16) | (((channel & 0x0f) | (q & 0xf0)) << 24)),
    u32(position), u32(lower), u32(upper),
]);
// A descriptor block; `size` overrides its own size field.
const block = ({ vendor = 0, type = 0, version = 2, size, model = 1, primaries = 1, transfer = 2, flags = 0,
    dims = [0, 0, 0, 0], planes = [4, 0, 0, 0, 0, 0, 0, 0], samples = [], tail = Buffer.alloc(0) }) => {
    const body = Buffer.concat([...samples.map(sample), tail]);
    return Buffer.concat([u32(vendor | (type << 17)), u32(version | ((size ?? 24 + body.length) << 16)),
        Buffer.from([model, primaries, transfer, flags]), Buffer.from(dims), Buffer.from(planes), body]);
};
// A whole DFD: its total size, then its blocks; `total` overrides the size.
const dfd = (blocks, total) => { const b = Buffer.concat(blocks); return Buffer.concat([u32(total ?? b.length + 4), b]); };
const rgba8 = (transfer = 2) => [
    { offset: 0, channel: 0 }, { offset: 8, channel: 1 }, { offset: 16, channel: 2 },
    { offset: 24, channel: 15, q: transfer === 2 ? 0x10 : 0 },
];
const rgba8Dfd = (over = {}) => dfd([block({ transfer: 2, samples: rgba8(over.transfer ?? 2), ...over })]);
// Key/value data: each entry a key (a string, given its NUL, or the key's bytes as they are), a value, and the size
// its length field says, padded to 4 unless `pad` is false.
const kv = (entries, pad = true) => Buffer.concat(entries.map(({ key, value = Buffer.alloc(0), size, padded = pad }) => {
    const k = Buffer.isBuffer(key) ? key : Buffer.from(key + '\0', 'latin1');
    const body = Buffer.concat([k, value]);
    return Buffer.concat([u32(size ?? body.length), body, Buffer.alloc(padded ? (4 - body.length % 4) % 4 : 0)]);
}));
const anim = (duration, timescale, loops) => Buffer.concat([u32(duration), u32(timescale), u32(loops)]);
// ETC1S's DFD as `ktx create` writes it, its alpha slice's sample with it.
const etc1sDfd = (over = {}) => dfd([block({ model: 163, dims: [3, 3, 0, 0], planes: [8, 8, 0, 0, 0, 0, 0, 0],
    samples: [{ bits: 64, channel: 0, upper: 0xffffffff }, { offset: 64, bits: 64, channel: 15, upper: 0xffffffff }],
    ...over })]);
const uastcDfd = (over = {}) => dfd([block({ model: 166, dims: [3, 3, 0, 0], planes: [16, 0, 0, 0, 0, 0, 0, 0],
    samples: [{ bits: 128, channel: 3, upper: 0xffffffff }], ...over })]);

// A KTX2 file. `h` sets header fields (vkFormat, typeSize, width, height, depth, layers, faces, levels, ss), and its
// layout follows the specification: the level index, the DFD straight after it, the key/value data after that, the
// supercompression global data 8-aligned, and the levels smallest first, each 16-aligned. `index` overrides the
// index's fields (dfdOff, dfdLen, kvdOff, kvdLen, sgdOff, sgdLen) once laid out, `entries` the level index's entries,
// `uncompressed` the levels' uncompressed lengths, `levelSizes` the levels' sizes, `gap` bytes between the DFD and
// what follows it, and `post` changes the finished bytes.
function ktx2(o = {}) {
    const h = { vkFormat: 43, typeSize: 1, width: 4, height: 4, depth: 0, layers: 0, faces: 1, levels: 1, ss: 0, ...o.h };
    const L = Math.max(1, h.levels);
    const d = o.dfd ?? rgba8Dfd();
    const k = o.kvd ?? Buffer.alloc(0);
    const g = o.sgd ?? Buffer.alloc(0);
    const dfdOff = 80 + 24 * L + (o.dfdShift ?? 0);
    let pos = dfdOff + d.length + (o.gap ?? 0);
    const kvdOff = k.length ? pos : 0;
    pos += k.length;
    let sgdOff = 0;
    if (g.length) { pos = align(pos, 8); sgdOff = pos; pos += g.length; }
    const sizes = o.levelSizes ?? Array.from({ length: L }, (_, i) =>
        Math.max(1, h.width >> i) * Math.max(1, (h.height || 1) >> i) * Math.max(1, (h.depth || 1) >> i) * 4 *
        Math.max(1, h.layers) * h.faces);
    const entries = new Array(L);
    const parts = [];
    for (let i = L - 1; i >= 0; i--) {
        pos = align(pos, 16);
        entries[i] = [pos, sizes[i], o.uncompressed?.[i] ?? sizes[i]];
        parts.push([pos, Buffer.alloc(sizes[i], 0x5a)]);
        pos += sizes[i];
    }
    const f = Buffer.alloc(pos);
    ID.copy(f, 0);
    const ix = { dfdOff, dfdLen: d.length, kvdOff, kvdLen: k.length, sgdOff, sgdLen: g.length, ...o.index };
    [h.vkFormat, h.typeSize, h.width, h.height, h.depth, h.layers, h.faces, h.levels, h.ss,
        ix.dfdOff, ix.dfdLen, ix.kvdOff, ix.kvdLen].forEach((v, i) => f.writeUInt32LE(v >>> 0, 12 + 4 * i));
    f.writeBigUInt64LE(BigInt(ix.sgdOff), 64);
    f.writeBigUInt64LE(BigInt(ix.sgdLen), 72);
    for (let i = 0; i < L; i++) {
        (o.entries?.[i] ?? entries[i]).forEach((v, j) => f.writeBigUInt64LE(BigInt(v), 80 + 24 * i + 8 * j));
    }
    d.copy(f, 80 + 24 * L + (o.dfdAt ?? (o.dfdShift ?? 0)));
    if (k.length) k.copy(f, kvdOff);
    if (g.length) g.copy(f, sgdOff);
    for (const [p, b] of parts) b.copy(f, p);
    return o.post ? o.post(f) : f;
}
const base = ktx2();
// A KTX 1 file, 4 by 4 GL_RGBA8, which libktx reads as one: its identifier, endianness, glType, glTypeSize, glFormat,
// glInternalFormat, glBaseInternalFormat, size, array elements, faces, levels and key/value bytes, then its one image's
// size and bytes.
const ktx1 = Buffer.concat([Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x31, 0x31, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]),
    ...[0x04030201, 0x1401, 1, 0x1908, 0x8058, 0x1908, 4, 4, 0, 0, 1, 1, 0, 64].map(u32), Buffer.alloc(64, 0x5a)]);
const changed = (b, at, v) => { const c = Buffer.from(b); c[at] = v; return c; };
// BC7's DFD with bytesPlane0 and bytesPlane1 as given, and its samples.
const bc7Dfd = (planes, samples) => dfd([block({ model: 134, transfer: 1, dims: [3, 3, 0, 0],
    planes: [...planes, 0, 0, 0, 0, 0, 0], samples })]);
// A block-compressed format's DFD: its model, its block's dimensions, bytesPlane0 and samples.
const blockDfd = (model, dims, plane0, samples) => dfd([block({ model, transfer: 1, dims,
    planes: [plane0, 0, 0, 0, 0, 0, 0, 0], samples })]);

const cases = {
    // The identifier, and a file shorter than the header or its level index.
    'ktx1': ktx1,
    // A KTX 1 identifier cut short, with its last byte wrong, and with its second byte wrong: none is a KTX 1 file.
    'ktx1-cut': ktx1.subarray(0, 8),
    'ktx1-last-byte': changed(ktx1, 11, 0x0b),
    'ktx1-byte-1': changed(ktx1, 1, 0x4c),
    // «KTX 10» and «KTX 21»: neither KTX 1's identifier nor KTX2's.
    'identifier-ktx-10': changed(base, 5, 0x31),
    'identifier-ktx-21': changed(base, 6, 0x31),
    'identifier-first-byte': ktx2({ post: (f) => { f[0] = 0xac; return f; } }),
    'identifier-last-byte': ktx2({ post: (f) => { f[11] = 0x0b; return f; } }),
    'cut-in-identifier': base.subarray(0, 7),
    'cut-in-header': base.subarray(0, 79),
    'header-alone': base.subarray(0, 80),
    'cut-in-level-index': base.subarray(0, 100),
    'wrong-identifier-short': ktx2({ post: (f) => { f[3] = 0x59; return f.subarray(0, 40); } }),

    // ktxCheckHeader2_.
    'format-prohibited': ktx2({ h: { vkFormat: 11 } }),
    'format-prohibited-extension': ktx2({ h: { vkFormat: 1000156002 } }),
    'format-unknown': ktx2({ h: { vkFormat: 185 } }),
    'format-unknown-extension': ktx2({ h: { vkFormat: 1000999999 } }),
    'format-last-standard': ktx2({ h: { vkFormat: 184 } }),
    'format-extension': ktx2({ h: { vkFormat: 1000066000 }, dfd: rgba8Dfd({ transfer: 1 }) }),
    'basislz-with-format': ktx2({ h: { ss: 1 } }),
    'uastc-hdr-intermediate-with-format': ktx2({ h: { ss: 4 } }),
    'width-0': ktx2({ h: { width: 0 }, levelSizes: [64] }),
    'depth-without-height': ktx2({ h: { height: 0, depth: 2 } }),
    'array-of-volumes': ktx2({ h: { depth: 2, layers: 2 } }),
    'cube-of-lines': ktx2({ h: { height: 0, faces: 6 } }),
    'cube-of-volumes': ktx2({ h: { depth: 4, faces: 6 } }),
    'cube-not-square': ktx2({ h: { height: 2, faces: 6 } }),
    'faces-2': ktx2({ h: { faces: 2 } }),
    'faces-0': ktx2({ h: { faces: 0 }, levelSizes: [64] }),
    'supercompression-5': ktx2({ h: { ss: 5 } }),
    'levels-33': ktx2({ h: { width: 4, levels: 33 } }),
    'levels-past-the-chain': ktx2({ h: { levels: 4 } }),
    'levels-whole-chain': ktx2({ h: { levels: 3 } }),
    'levels-0': ktx2({ h: { levels: 0 } }),
    'levels-64': ktx2({ h: { levels: 64 } }),
    // A chain whose length only the height or the depth allows.
    'levels-by-height': ktx2({ h: { height: 16, levels: 5 } }),
    'levels-by-depth': ktx2({ h: { depth: 16, levels: 5 } }),
    'line': ktx2({ h: { height: 0 } }),
    'volume': ktx2({ h: { depth: 4 } }),
    'cube': ktx2({ h: { faces: 6 } }),
    'array': ktx2({ h: { layers: 3 } }),
    'type-size-0': ktx2({ h: { typeSize: 0 } }),
    // A size of 2^31, past a 32-bit target's isize, which libktx reads.
    'width-2-31': ktx2({ h: { width: 2 ** 31 }, levelSizes: [64] }),
    'height-2-31': ktx2({ h: { height: 2 ** 31 }, levelSizes: [64] }),
    'depth-2-31': ktx2({ h: { depth: 2 ** 31 }, levelSizes: [64] }),
    'layers-2-31': ktx2({ h: { layers: 2 ** 31 }, levelSizes: [64] }),

    // The regions the index points at, and the level index.
    'dfd-past-the-end': ktx2({ index: { dfdLen: 400 } }),
    'dfd-a-byte-past-the-end': ktx2({ post: (f) => { f.writeUInt32LE(f.length - 104 + 1, 52); return f; } }),
    // Level 0's offset with its high word set, 4 GiB past the file.
    'level-offset-high-word': ktx2({ post: (f) => { f.writeUInt32LE(1, 84); return f; } }),
    'kvd-past-the-end': ktx2({ index: { kvdOff: 196, kvdLen: 100 } }),
    'sgd-offset-past-the-end': ktx2({ index: { sgdOff: 273, sgdLen: 0 } }),
    'sgd-past-the-end': ktx2({ index: { sgdOff: 200, sgdLen: 80 } }),
    'level-past-the-end': ktx2({ entries: [[208, 65, 65]] }),
    'level-offset-past-the-end': ktx2({ entries: [[273, 0, 0]] }),
    'level-to-the-end': ktx2({ entries: [[208, 64, 64]] }),
    'level-lengths-differ': ktx2({ uncompressed: [63] }),
    'level-lengths-differ-zstd': ktx2({ h: { ss: 2 }, uncompressed: [100] }),
    'levels-largest-first-touching': ktx2({ h: { levels: 2 }, entries: [[224, 64, 64], [288, 16, 16]],
        post: (f) => Buffer.concat([f, Buffer.alloc(304 - f.length)]) }),
    'levels-largest-first-apart': ktx2({ h: { levels: 2 }, entries: [[224, 64, 64], [304, 16, 16]],
        post: (f) => Buffer.concat([f, Buffer.alloc(320 - f.length)]) }),
    'level-past-level-0': ktx2({ h: { levels: 2 }, entries: [[240, 48, 48], [224, 80, 80]] }),
    'levels-apart': ktx2({ h: { levels: 2 }, entries: [[256, 64, 64], [224, 16, 16]],
        post: (f) => Buffer.concat([f, Buffer.alloc(320 - f.length)]) }),

    // The DFD: where it is and its size, ktxFormatSize_initFromDfd's checks of its blocks, and the constructor's.
    'dfd-offset-0': ktx2({ index: { dfdOff: 0 } }),
    'dfd-length-12': ktx2({ index: { dfdLen: 12 } }),
    'dfd-length-15': ktx2({ index: { dfdLen: 15 } }),
    'dfd-offset-0-length-12': ktx2({ index: { dfdOff: 0, dfdLen: 12 } }),
    'dfd-offset-says-later': ktx2({ index: { dfdOff: 108 } }),
    'dfd-after-a-gap': ktx2({ dfdShift: 4 }),
    'dfd-total-not-its-length': ktx2({ dfd: dfd([block({ samples: rgba8() })], 96), index: { dfdLen: 92 } }),
    'dfd-vendor-1': ktx2({ dfd: rgba8Dfd({ vendor: 1 }) }),
    'dfd-type-1': ktx2({ dfd: rgba8Dfd({ type: 1 }) }),
    'dfd-blocks-leave-4': ktx2({ dfd: dfd([block({ samples: rgba8() }), Buffer.alloc(4)]) }),
    'dfd-second-block-size-0': ktx2({ dfd: dfd([block({ samples: rgba8() }), block({ vendor: 5, size: 0 })]) }),
    'dfd-block-past-the-dfd': ktx2({ dfd: dfd([block({ samples: rgba8(), size: 92 })]) }),
    'dfd-second-block': ktx2({ dfd: dfd([block({ samples: rgba8() }), block({ vendor: 5, type: 3, version: 7 })]) }),
    'dfd-second-block-size-25': ktx2({ dfd: dfd([block({ samples: rgba8() }),
        Buffer.concat([block({ vendor: 5, size: 25 }), Buffer.alloc(1)])]) }),
    'dfd-version-1': ktx2({ dfd: rgba8Dfd({ version: 1 }) }),
    'dfd-total-24': ktx2({ dfd: dfd([block({ size: 20 }).subarray(0, 20)]) }),
    'dfd-without-a-sample': ktx2({ dfd: dfd([block({})]) }),
    'dfd-block-20-compressed': ktx2({ dfd: dfd([block({ model: 128, size: 20, planes: [8, 0, 0, 0, 0, 0, 0, 0] }).subarray(0, 20),
        block({ vendor: 5, size: 24 })]) }),
    'dfd-block-20-uncompressed': ktx2({ dfd: dfd([block({ model: 1, size: 20 }).subarray(0, 20),
        block({ vendor: 5, size: 24 })]) }),
    'dfd-block-28-uncompressed': ktx2({ dfd: dfd([block({ size: 28, tail: Buffer.alloc(4) }),
        block({ vendor: 5, size: 16 }).subarray(0, 16)]) }),
    'dfd-block-28-compressed': ktx2({ dfd: dfd([block({ model: 128, size: 28, planes: [8, 0, 0, 0, 0, 0, 0, 0],
        tail: Buffer.alloc(4) }), block({ vendor: 5, size: 16 }).subarray(0, 16)]) }),
    // A DFD of 40 bytes; a basic block of 36, which holds no whole sample; a compressed one of 48, a sample and 8 bytes.
    'dfd-total-40': ktx2({ dfd: dfd([block({ size: 36, tail: Buffer.alloc(12) })]) }),
    'dfd-block-36-uncompressed': ktx2({ dfd: dfd([block({ size: 36, tail: Buffer.alloc(12) }),
        block({ vendor: 5, size: 12 }).subarray(0, 12)]) }),
    'dfd-block-48-compressed': ktx2({ h: { vkFormat: 131 }, levelSizes: [8], dfd: dfd([block({ model: 128, transfer: 1,
        dims: [3, 3, 0, 0], planes: [8, 0, 0, 0, 0, 0, 0, 0], samples: [{ bits: 64 }], tail: Buffer.alloc(8) })]) }),
    'dfd-planes-rebuilt': ktx2({ dfd: rgba8Dfd({ planes: [0, 0, 0, 0, 0, 0, 0, 0] }) }),
    'dfd-planes-rebuilt-256': ktx2({ dfd: dfd([block({ planes: [0, 0, 0, 0, 0, 0, 0, 0],
        samples: [{ offset: 2040, bits: 8, channel: 0 }] })]) }),
    'dfd-planes-rebuilt-past-255': ktx2({ dfd: dfd([block({ planes: [0, 0, 0, 0, 0, 0, 0, 0],
        samples: [{ offset: 2040, bits: 9, channel: 0 }] })]) }),
    'depth-three-samples': ktx2({ h: { vkFormat: 126 }, dfd: dfd([block({ primaries: 0, transfer: 1, samples: [
        { bits: 32, channel: 14, q: 0xc0 }, { offset: 32, channel: 13 }, { offset: 40, channel: 13 }] })]) }),
    'stencil-first': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ primaries: 0, transfer: 1, samples: [
        { channel: 13 }, { offset: 8, channel: 7 }, { offset: 3, channel: 9, q: 0x40 }] })]) }),
    'e5b9g9r9-upper-changed': ktx2({ h: { vkFormat: 123 }, dfd: dfd([block({ transfer: 1, samples: [
        { bits: 9, channel: 0, upper: 8447 }, { offset: 27, bits: 5, channel: 0, q: 0x20, lower: 15, upper: 31 },
        { offset: 9, bits: 9, channel: 1, upper: 8448 }, { offset: 27, bits: 5, channel: 1, q: 0x20, lower: 15, upper: 31 },
        { offset: 18, bits: 9, channel: 2, upper: 8448 }, { offset: 27, bits: 5, channel: 2, q: 0x20, lower: 15, upper: 31 },
    ] })]) }),
    'e5b9g9r9-primaries-0': ktx2({ h: { vkFormat: 123 }, dfd: dfd([block({ primaries: 0, transfer: 1, samples: [
        { bits: 9, channel: 0, upper: 8448 }, { offset: 27, bits: 5, channel: 0, q: 0x20, lower: 15, upper: 31 },
        { offset: 9, bits: 9, channel: 1, upper: 8448 }, { offset: 27, bits: 5, channel: 1, q: 0x20, lower: 15, upper: 31 },
        { offset: 18, bits: 9, channel: 2, upper: 8448 }, { offset: 27, bits: 5, channel: 2, q: 0x20, lower: 15, upper: 31 },
    ] })]) }),
    'e5b9g9r9-last-upper-changed': ktx2({ h: { vkFormat: 123 }, dfd: dfd([block({ transfer: 1, samples: [
        { bits: 9, channel: 0, upper: 8448 }, { offset: 27, bits: 5, channel: 0, q: 0x20, lower: 15, upper: 31 },
        { offset: 9, bits: 9, channel: 1, upper: 8448 }, { offset: 27, bits: 5, channel: 1, q: 0x20, lower: 15, upper: 31 },
        { offset: 18, bits: 9, channel: 2, upper: 8448 }, { offset: 27, bits: 5, channel: 2, q: 0x20, lower: 15, upper: 30 },
    ] })]) }),
    // Depth and stencil after another channel, each with a type the other lacks: depth with red's slot, stencil with
    // green's, and no mixed-type refusal where either is there.
    'depth-after-green': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ primaries: 0, transfer: 1,
        planes: [5, 0, 0, 0, 0, 0, 0, 0], samples: [{ channel: 1 }, { offset: 8, bits: 32, channel: 14, q: 0x80 }] })]) }),
    'stencil-after-float-red': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ primaries: 0, transfer: 1,
        planes: [5, 0, 0, 0, 0, 0, 0, 0], samples: [{ bits: 32, channel: 0, q: 0x80 }, { offset: 32, channel: 13 }] })]) }),
    'planes-1-set': ktx2({ dfd: rgba8Dfd({ planes: [4, 1, 0, 0, 0, 0, 0, 0] }) }),
    'planes-4-set': ktx2({ dfd: rgba8Dfd({ planes: [4, 0, 0, 0, 1, 0, 0, 0] }) }),
    'sample-position-set': ktx2({ dfd: dfd([block({ samples: [{ channel: 0 }, { offset: 8, channel: 1, position: 1 },
        { offset: 16, channel: 2 }, { offset: 24, channel: 15, q: 0x10 }] })]) }),
    'yuv-channel-3': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ model: 2, primaries: 0, transfer: 1, samples: [
        { channel: 0 }, { offset: 8, channel: 3 }] })]) }),
    'signed-alpha-alone': ktx2({ dfd: dfd([block({ samples: [{ channel: 0 }, { offset: 8, channel: 1 },
        { offset: 16, channel: 2 }, { offset: 24, channel: 15, q: 0x50 }] })]) }),
    'float-blue-alone': ktx2({ dfd: dfd([block({ samples: [{ channel: 0 }, { offset: 8, channel: 1 },
        { offset: 16, channel: 2, q: 0x80 }, { offset: 24, channel: 15, q: 0x10 }] })]) }),
    'channel-7': ktx2({ dfd: dfd([block({ samples: [{ channel: 0 }, { offset: 8, channel: 7 }] })]) }),
    'channel-7-without-red': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ transfer: 1, planes: [2, 0, 0, 0, 0, 0, 0, 0],
        samples: [{ channel: 1 }, { offset: 8, channel: 7 }] })]) }),
    'yuv-channel-3-after-float': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ model: 2, primaries: 0, transfer: 1,
        planes: [3, 0, 0, 0, 0, 0, 0, 0], samples: [{ channel: 0 }, { offset: 8, channel: 1, q: 0x80 },
            { offset: 16, channel: 3 }] })]) }),
    'yuva': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ model: 2, primaries: 0, transfer: 1, samples: [{ channel: 0 },
        { offset: 8, channel: 1 }, { offset: 16, channel: 2 }, { offset: 24, channel: 15 }] })]) }),
    'red-twice-apart': ktx2({ dfd: dfd([block({ samples: [{ channel: 0 }, { offset: 8, channel: 1 },
        { offset: 16, channel: 0 }, { offset: 24, channel: 15, q: 0x10 }] })]) }),
    'red-16-big-endian': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [2, 0, 0, 0, 0, 0, 0, 0], transfer: 1,
        samples: [{ offset: 8, channel: 0, upper: 0xff }, { offset: 0, channel: 0, upper: 0xff }] })]) }),
    'red-16-gap': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [3, 0, 0, 0, 0, 0, 0, 0], transfer: 1,
        samples: [{ offset: 0, channel: 0 }, { offset: 16, channel: 0 }] })]) }),
    'endianness-mixed': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [4, 0, 0, 0, 0, 0, 0, 0], transfer: 1,
        samples: [{ offset: 8, channel: 0 }, { offset: 0, channel: 0 }, { offset: 16, channel: 1 },
            { offset: 24, channel: 1 }] })]) }),
    'endianness-mixed-little-first': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [4, 0, 0, 0, 0, 0, 0, 0],
        transfer: 1, samples: [{ offset: 0, channel: 0 }, { offset: 8, channel: 0 }, { offset: 24, channel: 1 },
            { offset: 16, channel: 1 }] })]) }),
    'red-16-little-endian': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [2, 0, 0, 0, 0, 0, 0, 0], transfer: 1,
        samples: [{ offset: 0, channel: 0 }, { offset: 8, channel: 0 }] })]) }),
    'red-32-uneven-samples': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [4, 0, 0, 0, 0, 0, 0, 0], transfer: 1,
        samples: [{ offset: 0, channel: 0 }, { offset: 8, bits: 16, channel: 0 }, { offset: 24, channel: 0 }] })]) }),
    'packed-red-ends-mid-byte': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [2, 0, 0, 0, 0, 0, 0, 0],
        transfer: 1, samples: [{ offset: 8, bits: 4, channel: 0 }, { offset: 0, channel: 0 }] })]) }),
    'packed-red-starts-mid-byte': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [2, 0, 0, 0, 0, 0, 0, 0],
        transfer: 1, samples: [{ offset: 8, channel: 0 }, { offset: 3, bits: 5, channel: 0 }] })]) }),
    // Packed only by a sample's end, red met again after green.
    'packed-red-again': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [3, 0, 0, 0, 0, 0, 0, 0], transfer: 1,
        samples: [{ offset: 0, bits: 4, channel: 0 }, { offset: 8, channel: 1 }, { offset: 16, bits: 4, channel: 0 }] })]) }),
    'packed-red-split': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ planes: [2, 0, 0, 0, 0, 0, 0, 0], transfer: 1,
        samples: [{ offset: 0, bits: 5, channel: 0 }, { offset: 5, bits: 3, channel: 0 }] })]) }),
    'yuv-third-y': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ model: 2, primaries: 0, transfer: 1, dims: [1, 0, 0, 0],
        samples: [{ channel: 0 }, { offset: 8, channel: 1 }, { offset: 16, channel: 0 }, { offset: 24, channel: 2 },
            { offset: 32, channel: 0 }], planes: [5, 0, 0, 0, 0, 0, 0, 0] })]) }),
    'model-lab': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ model: 4, transfer: 1, samples: rgba8(1) })]) }),
    'model-unspecified': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ model: 0, transfer: 1, samples: rgba8(1) })]) }),
    'transfer-20': ktx2({ h: { vkFormat: 37 }, dfd: rgba8Dfd({ transfer: 20 }) }),
    'transfer-19': ktx2({ h: { vkFormat: 37 }, dfd: rgba8Dfd({ transfer: 19 }) }),
    'transfer-8': ktx2({ h: { vkFormat: 37 }, dfd: rgba8Dfd({ transfer: 8 }) }),
    'transfer-9': ktx2({ h: { vkFormat: 37 }, dfd: rgba8Dfd({ transfer: 9 }) }),
    'transfer-11': ktx2({ h: { vkFormat: 37 }, dfd: rgba8Dfd({ transfer: 11 }) }),
    'srgb-format-linear': ktx2({ dfd: rgba8Dfd({ transfer: 1 }) }),
    'unorm-format-srgb': ktx2({ h: { vkFormat: 37 } }),
    'undefined-format-srgb': ktx2({ h: { vkFormat: 0 } }),
    'display-p3': ktx2({ dfd: rgba8Dfd({ primaries: 10 }) }),
    'bt2020-pq': ktx2({ h: { vkFormat: 97 }, levelSizes: [128], dfd: dfd([block({ primaries: 4, transfer: 10,
        planes: [8, 0, 0, 0, 0, 0, 0, 0], samples: [0, 1, 2, 15].map((c, i) => ({ offset: 16 * i, bits: 16, channel: c,
            q: 0xc0, lower: 0xbf800000, upper: 0x3f800000 })) })]) }),
    'bt601-primaries': ktx2({ dfd: rgba8Dfd({ primaries: 2 }) }),
    'premultiplied': ktx2({ dfd: rgba8Dfd({ flags: 1 }) }),
    'basislz-uastc': ktx2({ h: { vkFormat: 0, ss: 1 }, dfd: uastcDfd(), sgd: Buffer.alloc(8, 1), levelSizes: [16] }),
    'uastc-hdr-intermediate-uastc': ktx2({ h: { vkFormat: 0, ss: 4 }, dfd: uastcDfd(), sgd: Buffer.alloc(8, 1),
        levelSizes: [16] }),
    'compressed-without-a-sample': ktx2({ h: { vkFormat: 0 }, dfd: dfd([block({ model: 128, dims: [3, 3, 0, 0],
        planes: [8, 0, 0, 0, 0, 0, 0, 0] }), block({ vendor: 5, size: 16 }).subarray(0, 16)]) }),
    'etc1s-three-samples': ktx2({ h: { vkFormat: 0, ss: 1 }, sgd: Buffer.alloc(8, 1), levelSizes: [16],
        dfd: dfd([block({ model: 163, dims: [3, 3, 0, 0], planes: [8, 8, 0, 0, 0, 0, 0, 0], samples: [
            { bits: 64, channel: 0 }, { offset: 64, bits: 64, channel: 15 }, { offset: 64, bits: 64, channel: 4 }] })]) }),
    'uastc-two-samples': ktx2({ h: { vkFormat: 0 }, levelSizes: [16], dfd: dfd([block({ model: 166, dims: [3, 3, 0, 0],
        planes: [16, 0, 0, 0, 0, 0, 0, 0], samples: [{ bits: 64, channel: 3 }, { offset: 64, bits: 64, channel: 3 }] })]) }),
    'uastc-block-8': ktx2({ h: { vkFormat: 0 }, levelSizes: [16], dfd: uastcDfd({ dims: [7, 7, 0, 0] }) }),
    'etc1s': ktx2({ h: { vkFormat: 0, ss: 1 }, dfd: etc1sDfd(), sgd: Buffer.alloc(8, 1), levelSizes: [16] }),
    'uastc': ktx2({ h: { vkFormat: 0 }, dfd: uastcDfd(), levelSizes: [16] }),
    'uastc-rrr': ktx2({ h: { vkFormat: 0 }, levelSizes: [16], dfd: dfd([block({ model: 166, dims: [3, 3, 0, 0],
        planes: [16, 0, 0, 0, 0, 0, 0, 0], samples: [{ bits: 128, channel: 4 }] })]) }),
    'bc7-8-bytes': ktx2({ h: { vkFormat: 145 }, levelSizes: [16], dfd: dfd([block({ model: 134, transfer: 1, dims: [3, 3, 0, 0],
        planes: [8, 0, 0, 0, 0, 0, 0, 0], samples: [{ bits: 64 }] })]) }),
    'bc7-planes-rebuilt': ktx2({ h: { vkFormat: 145 }, levelSizes: [16], dfd: dfd([block({ model: 134, transfer: 1,
        dims: [3, 3, 0, 0], planes: [0, 0, 0, 0, 0, 0, 0, 0], samples: [{ bits: 128 }] })]) }),
    // A 16-byte block's size from both planes, and bytesPlane0 rebuilt by each of dfdutils' rules, bytesPlane1 making
    // up the 16 bytes.
    'bc7-planes-8-and-8': ktx2({ h: { vkFormat: 145 }, levelSizes: [16], dfd: bc7Dfd([8, 8], [{ bits: 128 }]) }),
    'bc7-rebuilt-depth-24': ktx2({ h: { vkFormat: 145 }, levelSizes: [16],
        dfd: bc7Dfd([0, 12], [{ bits: 24, channel: 14 }]) }),
    'bc7-rebuilt-depth-16-stencil': ktx2({ h: { vkFormat: 145 }, levelSizes: [16],
        dfd: bc7Dfd([0, 12], [{ bits: 16, channel: 14 }, { offset: 16, channel: 13 }]) }),
    'bc7-rebuilt-depth-32-stencil': ktx2({ h: { vkFormat: 145 }, levelSizes: [16],
        dfd: bc7Dfd([0, 8], [{ bits: 32, channel: 14 }, { offset: 32, channel: 13 }]) }),
    'bc7-rebuilt-largest-offset': ktx2({ h: { vkFormat: 145 }, levelSizes: [16],
        dfd: bc7Dfd([0, 0], [{ bits: 8 }, { offset: 8, bits: 120 }]) }),
    // Each block format's channels: BC2 and BC3, ETC1, PVRTC and PVRTC2, ASTC as RGB, ETC1S as RRR and GGG, and a
    // model no rule names, with five channel ids.
    'bc2': ktx2({ h: { vkFormat: 135 }, levelSizes: [16], dfd: blockDfd(129, [3, 3, 0, 0], 16,
        [{ bits: 64, channel: 15 }, { offset: 64, bits: 64 }]) }),
    'bc3': ktx2({ h: { vkFormat: 137 }, levelSizes: [16], dfd: blockDfd(130, [3, 3, 0, 0], 16,
        [{ bits: 64, channel: 15 }, { offset: 64, bits: 64 }]) }),
    'etc1': ktx2({ h: { vkFormat: 0 }, levelSizes: [8], dfd: blockDfd(160, [3, 3, 0, 0], 8, [{ bits: 64 }]) }),
    'pvrtc1': ktx2({ h: { vkFormat: 1000054000 }, levelSizes: [8], dfd: blockDfd(164, [7, 3, 0, 0], 8, [{ bits: 64 }]) }),
    'pvrtc2': ktx2({ h: { vkFormat: 1000054002 }, levelSizes: [8], dfd: blockDfd(165, [7, 3, 0, 0], 8, [{ bits: 64 }]) }),
    'astc-rgb': ktx2({ h: { vkFormat: 157 }, levelSizes: [16], dfd: blockDfd(162, [3, 3, 0, 0], 16,
        [{ bits: 128, channel: 3 }]) }),
    'etc1s-rrr-ggg': ktx2({ h: { vkFormat: 0, ss: 1 }, sgd: Buffer.alloc(8, 1), levelSizes: [16], dfd: etc1sDfd({
        samples: [{ bits: 64, channel: 3, upper: 0xffffffff }, { offset: 64, bits: 64, channel: 4, upper: 0xffffffff }] }) }),
    'model-135-five-channels': ktx2({ h: { vkFormat: 0 }, levelSizes: [16], dfd: blockDfd(135, [3, 3, 0, 0], 16,
        [0, 1, 2, 3, 4].map((c) => ({ offset: 8 * c, channel: c }))) }),
    // UASTC's 16-byte block, and its 4x4 block in each dimension; the UASTC HDR 6x6 intermediate with its SGD and without.
    'uastc-8-bytes': ktx2({ h: { vkFormat: 0 }, levelSizes: [16], dfd: uastcDfd({ planes: [8, 0, 0, 0, 0, 0, 0, 0] }) }),
    'uastc-block-4x6': ktx2({ h: { vkFormat: 0 }, levelSizes: [16], dfd: uastcDfd({ dims: [3, 5, 0, 0] }) }),
    'uastc-fourth-dimension': ktx2({ h: { vkFormat: 0 }, levelSizes: [16], dfd: uastcDfd({ dims: [3, 3, 0, 1] }) }),
    'uastc-hdr-intermediate': ktx2({ h: { vkFormat: 0, ss: 4 }, sgd: Buffer.alloc(8, 1), levelSizes: [16],
        dfd: blockDfd(168, [5, 5, 0, 0], 16, [{ bits: 128, upper: 0xffffffff }]) }),
    'uastc-hdr-intermediate-without-sgd': ktx2({ h: { vkFormat: 0, ss: 4 }, levelSizes: [16],
        dfd: blockDfd(168, [5, 5, 0, 0], 16, [{ bits: 128, upper: 0xffffffff }]) }),

    // Key/value data (ktxHashList_Deserialize, then KTXorientation and KTXanimData).
    'kvd-offset-wrong': ktx2({ kvd: kv([{ key: 'KTXwriter', value: Buffer.from('craft\0') }]), index: { kvdOff: 200 } }),
    'kvd-offset-without-length': ktx2({ index: { kvdOff: 196 } }),
    'kvd-5-bytes-left': ktx2({ kvd: Buffer.concat([kv([{ key: 'KTXwriter', value: Buffer.from('ab\0') }]), Buffer.alloc(5)]) }),
    'kvd-6-bytes-left': ktx2({ kvd: Buffer.concat([kv([{ key: 'KTXwriter', value: Buffer.from('ab\0') }]),
        u32(2), Buffer.from('a\0')]) }),
    'kvd-entry-past-the-data': ktx2({ kvd: kv([{ key: 'KTXwriter', value: Buffer.from('craft\0'), size: 40 }]) }),
    'kvd-entry-a-byte-past-the-data': ktx2({ kvd: kv([{ key: 'KTXwriter', value: Buffer.from('craft\0'), size: 17 }]) }),
    // A key KTXanimData's length that is not it: no animation.
    'kvd-key-ktxanimdata-lowercase': ktx2({ kvd: kv([{ key: 'KTXanimdata', value: anim(1, 30, 2).subarray(0, 8) }]) }),
    'kvd-key-without-nul': ktx2({ kvd: kv([{ key: Buffer.from('KTXwriter'), value: Buffer.alloc(0) }]) }),
    'kvd-key-with-bom': ktx2({ kvd: kv([{ key: Buffer.from('\xef\xbb\xbfKTXwriter\0', 'latin1'), value: Buffer.from('a\0') }]) }),
    'kvd-key-empty': ktx2({ kvd: kv([{ key: '', value: Buffer.from('craft\0') }]) }),
    'kvd-value-empty': ktx2({ kvd: kv([{ key: 'KTXwriter' }]) }),
    'kvd-last-unpadded': ktx2({ kvd: kv([{ key: 'KTXwriter', value: Buffer.from('ab\0') },
        { key: 'a', value: Buffer.from('b'), padded: false }]) }),
    'orientation': ktx2({ kvd: kv([{ key: 'KTXorientation', value: Buffer.from('rd\0') }]) }),
    'orientation-short': ktx2({ kvd: kv([{ key: 'KTXorientation', value: Buffer.from('r\0') }]) }),
    'orientation-twice': ktx2({ kvd: kv([{ key: 'KTXorientation', value: Buffer.from('rd\0') },
        { key: 'KTXorientation', value: Buffer.from('rd\0') }]) }),
    'orientation-line': ktx2({ h: { height: 0 }, kvd: kv([{ key: 'KTXorientation', value: Buffer.from('r\0') }]) }),
    'animation': ktx2({ h: { layers: 3 }, kvd: kv([{ key: 'KTXanimData', value: anim(1, 30, 2) }]) }),
    'animation-not-an-array': ktx2({ kvd: kv([{ key: 'KTXanimData', value: anim(1, 30, 2) }]) }),
    'animation-8-bytes': ktx2({ h: { layers: 3 }, kvd: kv([{ key: 'KTXanimData', value: anim(1, 30, 2).subarray(0, 8) }]) }),
    'animation-twice-short-first': ktx2({ h: { layers: 3 }, kvd: kv([
        { key: 'KTXanimData', value: anim(1, 30, 2).subarray(0, 8) }, { key: 'KTXanimData', value: anim(1, 30, 2) }]) }),
    'animation-twice-short-last': ktx2({ h: { layers: 3 }, kvd: kv([
        { key: 'KTXanimData', value: anim(1, 30, 2) }, { key: 'KTXanimData', value: anim(1, 30, 2).subarray(0, 8) }]) }),
    // KTXanimData n times, only the first of 12 bytes: which of a key's entries libktx finds depends on its hash
    // table's state, a fact these record.
    ...Object.fromEntries([9, 10, 11, 12, 13].map((n) => [`animation-${n}-times-long-first`, ktx2({ h: { layers: 3 },
        kvd: kv(Array.from({ length: n }, (_, i) => ({ key: 'KTXanimData',
            value: i === 0 ? anim(1, 30, 2) : anim(1, 30, 2).subarray(0, 8) }))) })])),

    // Supercompression global data.
    'sgd-without-supercompression': ktx2({ sgd: Buffer.alloc(8, 1) }),
    'sgd-with-zstd': ktx2({ h: { ss: 2 }, sgd: Buffer.alloc(8, 1) }),
    'sgd-with-zlib': ktx2({ h: { ss: 3 }, sgd: Buffer.alloc(8, 1) }),
    'sgd-offset-without-length': ktx2({ index: { sgdOff: 200 } }),
    'basislz-without-sgd': ktx2({ h: { vkFormat: 0, ss: 1 }, dfd: etc1sDfd(), levelSizes: [16] }),
};

for (const [name, bytes] of Object.entries(cases)) writeFileSync(join(dir, `${name}.ktx2`), bytes);
console.log(`wrote ${Object.keys(cases).length} files to ${dir}`);
