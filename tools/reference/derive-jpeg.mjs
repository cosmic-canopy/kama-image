// A fixture made from another by edits cjpeg cannot write: node derive-jpeg.mjs <in.jpg> <out.jpg> <edit>[,<edit>…].
// jpeg-fixtures.txt names the fixture it starts from as its source, and the edits, in order, as its options. Each edit
// changes the markers before the first scan and leaves the scan's data as it is, but fill-rst, which changes the first
// scan's restart markers alone, and dqt-after-first, which adds a segment after the first scan.
//
//   strip-dht    every DHT taken out, so the decoder installs the standard's tables in slots 0 and 1, as libjpeg-turbo's
//                jinit_huff_decoder does for a Motion-JPEG frame. cjpeg writes the standard's tables unless it is
//                asked to optimize them, so the fixture decodes as the one it came from.
//   strip-app0   every APP0 (JFIF) taken out
//   strip-app14  every APP14 (Adobe) taken out
//   add-jfif     a JFIF APP0 written after SOI: version 1.01, no density unit, a density of 1 by 1
//   adobe-0      an Adobe APP14 written after SOI, its transform 0 (no colour transform: RGB or CMYK)
//   adobe-1      the same, its transform 1 (YCbCr)
//   renumber     the frame's components and the scan's numbered 4, 5 and 6, which name no colour model
//   fill-rst     two fill bytes 0xFF before each of the first scan's restart markers, as B.1.1.2 allows before any
//                marker, which libjpeg-turbo reads past with no warning (next_marker, jpeg_fill_bit_buffer)
//   dqt-after-first  a DQT after the first scan, redefining tables 0 and 1 with every multiplier 1 more: a component
//                the first scan held keeps the table it latched there, and one first in a later scan latches the new
//                one (jdinput.c's latch_quant_tables), so a file of several scans decodes otherwise than its source
import fs from 'node:fs';

const [input, output, edits] = process.argv.slice(2);
const b = fs.readFileSync(input);
if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error(`${input}: not a JPEG`);

// The segments before the first scan, each its marker code and its bytes (the marker included), and the rest from the
// first SOS on.
function split(b) {
    const segments = [];
    let at = 2;
    for (;;) {
        if (b[at] !== 0xff) throw new Error(`${input}: no marker at ${at}`);
        const code = b[at + 1];
        if (code === 0xda) return { segments, rest: Buffer.from(b.subarray(at)) };
        const length = (b[at + 2] << 8) | b[at + 3];
        segments.push({ code, bytes: Buffer.from(b.subarray(at, at + 2 + length)) });
        at += 2 + length;
    }
}

function join(f) { return Buffer.concat([Buffer.from([0xff, 0xd8]), ...f.segments.map((s) => s.bytes), f.rest]); }

function without(code) { return (f) => ({ segments: f.segments.filter((s) => s.code !== code), rest: f.rest }); }

function first(code, data) {
    const bytes = Buffer.concat([Buffer.from([0xff, code, (data.length + 2) >> 8, (data.length + 2) & 0xff]), Buffer.from(data)]);
    return (f) => ({ segments: [{ code, bytes }, ...f.segments], rest: f.rest });
}

const JFIF = [0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0];
const adobe = (transform) => [0x41, 0x64, 0x6f, 0x62, 0x65, 0, 100, 0, 0, 0, 0, transform];

// The frame header's component ids and the first scan's, from 4.
function renumber(f) {
    const ids = new Map();
    for (const s of f.segments) {
        if (s.code >= 0xc0 && s.code <= 0xcf && s.code !== 0xc4 && s.code !== 0xc8 && s.code !== 0xcc) {
            const n = s.bytes[9];
            for (let i = 0; i < n; i++) { ids.set(s.bytes[10 + 3 * i], 4 + i); s.bytes[10 + 3 * i] = 4 + i; }
        }
    }
    const n = f.rest[4];
    for (let i = 0; i < n; i++) f.rest[5 + 2 * i] = ids.get(f.rest[5 + 2 * i]);
    return f;
}

function fillRst(f) {
    const r = f.rest;
    const start = 2 + ((r[2] << 8) | r[3]);
    const out = [];
    for (let i = 0; i < r.length; i++) {
        if (i >= start && r[i] === 0xff && r[i + 1] >= 0xd0 && r[i + 1] <= 0xd7) out.push(0xff, 0xff);
        out.push(r[i]);
    }
    return { segments: f.segments, rest: Buffer.from(out) };
}

// The first scan's end: the first marker after its data that is not a restart marker.
function scanEnd(r) {
    let i = 2 + ((r[2] << 8) | r[3]);
    while (!(r[i] === 0xff && r[i + 1] !== 0 && !(r[i + 1] >= 0xd0 && r[i + 1] <= 0xd7))) i++;
    return i;
}

function dqtAfterFirst(f) {
    const tables = [];
    for (const s of f.segments) {
        if (s.code !== 0xdb) continue;
        let at = 4;
        while (at < s.bytes.length) {
            const pq = s.bytes[at] >> 4;
            const size = pq ? 128 : 64;
            const t = Buffer.from(s.bytes.subarray(at, at + 1 + size));
            for (let i = 0; i < 64; i++) {
                if (pq) { const v = ((t[1 + 2 * i] << 8) | t[2 + 2 * i]) + 1; t[1 + 2 * i] = v >> 8; t[2 + 2 * i] = v & 255; }
                else if (t[1 + i] < 255) t[1 + i] += 1;
            }
            tables.push(t);
            at += 1 + size;
        }
    }
    const data = Buffer.concat(tables);
    const dqt = Buffer.concat([Buffer.from([0xff, 0xdb, (data.length + 2) >> 8, (data.length + 2) & 0xff]), data]);
    const end = scanEnd(f.rest);
    return { segments: f.segments, rest: Buffer.concat([f.rest.subarray(0, end), dqt, f.rest.subarray(end)]) };
}

const known = {
    'strip-dht': without(0xc4), 'strip-app0': without(0xe0), 'strip-app14': without(0xee),
    'add-jfif': first(0xe0, JFIF), 'adobe-0': first(0xee, adobe(0)), 'adobe-1': first(0xee, adobe(1)), renumber,
    'fill-rst': fillRst, 'dqt-after-first': dqtAfterFirst,
};
let f = split(b);
for (const edit of edits.split(',')) {
    if (!known[edit]) throw new Error(`derive-jpeg: no edit '${edit}'`);
    f = known[edit](f);
}
fs.writeFileSync(output, join(f));
