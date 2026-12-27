// Holds the web's check of a JPEG (src/jpeg/detail/check.kama) to the native decoder on every single-bit flip of every
// fixture (AGENTS.image.md § Decided, 9): the tests program prints a line a flip with --flips, `<byte> <bit> <picture or
// -> <the refusal's kind or -> <the byte it names, or -1>`, here natively and under node, where a file the check passes
// is refused as `unsupported` at no byte, since node has no browser to ask.
//
//   - a file the native decoder reads, the check passes;
//   - one it refuses for anything but its coded data (`image data`), the check refuses for the same at the same byte;
//   - one whose coded data it refuses, the check may pass, or refuse at any byte: it reads on past a code it never reads,
//     and may meet a later fault.
//
//   node web-check.mjs <native directory> <node directory>      each a <fixture>.jpg.flips a fixture
import fs from 'node:fs';
import path from 'node:path';

const [native, web] = process.argv.slice(2);
const names = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.flips')).sort();
const files = names(native);
let flips = 0, bad = 0;
const count = new Map(), first = [];
const wrong = (what) => { bad++; if (first.length < 8) first.push(what); };
if (files.length === 0 || files.join() !== names(web).join()) wrong(`${files.length} files native, ${names(web).length} under node`);
for (const file of files) {
    const read = (dir) => (fs.existsSync(path.join(dir, file)) ? fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/).filter(Boolean) : []);
    const a = read(native), b = read(web);
    if (a.length === 0 || a.length !== b.length) { wrong(`${file}: ${a.length} flips native, ${b.length} under node`); continue; }
    a.forEach((line, i) => {
        const m = /^(\d+ \d) (\S+) (.*) (-?\d+)$/.exec(line), w = /^(\d+ \d) (\S+) (.*) (-?\d+)$/.exec(b[i]);
        flips++;
        if (!m || !w || m[1] !== w[1] || w[2] !== '-') { wrong(`${file}: '${line}' beside '${b[i]}'`); return; }
        const passed = w[3] === 'unsupported' && w[4] === '-1';
        const same = w[3] === m[3] && w[4] === m[4];
        const what = m[2] !== '-' ? 'read natively' : m[3] === 'image data' ? 'coded data refused natively' : 'refused natively';
        const how = passed ? 'passed' : same ? 'refused alike' : 'refused otherwise';
        count.set(`${what}, ${how}`, (count.get(`${what}, ${how}`) ?? 0) + 1);
        if (m[2] !== '-' ? !passed : m[3] !== 'image data' && !same) wrong(`${file}: native '${line}', node '${b[i]}'`);
    });
}
for (const [what, n] of [...count].sort((x, y) => y[1] - x[1])) console.log(`${String(n).padStart(8)}  ${what}`);
if (bad) { for (const f of first) console.log(`  ${f}`); console.log(`web-check: ${bad} disagree, of ${flips} flips`); process.exit(1); }
console.log(`web-check: ${files.length} files, ${flips} flips, none disagrees`);
