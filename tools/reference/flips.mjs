// Sorts what tools/reference/flips.sh wrote: each single-bit flip of each JPEG fixture, libjpeg-turbo's answer
// (`<byte> <bit> <picture's CRC-32 or -> <its first warning or refusal, or -> <the byte it names, or -1>`) beside this
// package's (the same, a refusal's kind and byte). It prints how many of each pair there are, and fails on one that
// disagrees:
//
//   - a file this package decodes and libjpeg-turbo refuses, warns of (but for what the decoder reads past,
//     expected-jpeg.c's three warnings) or gives another picture;
//   - a file this package refuses and libjpeg-turbo reads with no warning but those three;
//   - a warning inside a scan (WARNED) that both name, of another kind or at another byte, where this package had read
//     to it: a refusal before it is of another fault, which libjpeg-turbo passed over or met later.
//
//   node flips.mjs <directory>
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
// the kind and the byte a scan's fault is held to (jpegdecode.kama's kindOf)
const WARNED = { JWRN_HUFF_BAD_CODE: 'image data', JWRN_HIT_MARKER: 'image data', JWRN_MUST_RESYNC: 'image data', JWRN_JPEG_EOF: 'truncated' };
const count = new Map(), first = new Map();
let bad = 0, flips = 0;
const tally = (what, where, wrong) => {
    if (!count.has(what)) first.set(what, where);
    count.set(what, (count.get(what) ?? 0) + 1);
    if (wrong) bad++;
};
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ours')).sort()) {
    const name = file.slice(0, -'.ours'.length);
    const read = (ext) => fs.readFileSync(path.join(dir, name + ext), 'utf8').split(/\r?\n/).filter(Boolean);
    const a = read('.reference'), b = read('.ours');
    if (a.length !== b.length || a.length === 0) throw new Error(`flips: ${name}: ${a.length} lines of libjpeg-turbo's, ${b.length} of ours`);
    a.forEach((line, i) => {
        const [at, bit, picture, code, codeAt] = line.split(' ');
        const m = /^(\d+) (\d) (\S+) (.*) (-?\d+)$/.exec(b[i]);
        if (!m || m[1] !== at || m[2] !== bit) throw new Error(`flips: ${name}: line ${i + 1}: '${line}' beside '${b[i]}'`);
        const [, , , ours, kind, kindAt] = m;
        const where = `${name}, byte ${at} bit ${bit}: ${b[i]}, libjpeg-turbo ${line}`;
        flips++;
        if (ours !== '-') {
            if (code !== '-') tally(`decoded, where libjpeg-turbo says ${code}`, where, true);
            else tally(picture === ours ? 'decoded, the same picture' : 'decoded, another picture', where, picture !== ours);
        } else if (code === '-') {
            tally(`refused (${kind}), where libjpeg-turbo reads it with no warning`, where, true);
        } else {
            const held = WARNED[code] === kind && kindAt !== codeAt;
            tally(`refused (${kind}), libjpeg-turbo ${code}${held ? ', at another byte' : ''}`, where, held);
        }
    });
}
for (const [what, n] of [...count].sort((x, y) => y[1] - x[1])) console.log(`${String(n).padStart(7)}  ${what}`);
if (bad) {
    for (const [what, where] of first) if (/^decoded, (where|another)|with no warning|another byte/.test(what)) console.error(`flips: ${what}: ${count.get(what)}, first ${where}`);
    process.exit(1);
}
console.log(`flips: ${flips} flips, none disagrees`);
