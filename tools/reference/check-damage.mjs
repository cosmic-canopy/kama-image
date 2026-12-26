// Holds each damaged fixture's row in tests/src/expected_jpeg.kama, libjpeg-turbo's first warning and the byte
// expected-jpeg.c finds for it, to where derive-jpeg.mjs put the fault: two readings of one file, one from where
// libjpeg-turbo stood when it spoke and one from the edit that damaged it. Run by tools/reference/jpeg.sh:
//
//   node check-damage.mjs <damage.txt> <expected_jpeg.kama>
import fs from 'node:fs';

const [log, expected] = process.argv.slice(2);
const want = new Map();
for (const line of fs.readFileSync(log, 'utf8').split('\n')) {
    const [tag, name, code, at] = line.trim().split(/\s+/);
    if (tag === 'damage') want.set(name, `${code} ${at}`);
}
const got = new Map();
for (const m of fs.readFileSync(expected, 'utf8').matchAll(/t\.damaged\(name: "([^"]+)", libjpeg: "([^"]+)", at: (-?\d+)\)/g)) {
    got.set(m[1], `${m[2]} ${m[3]}`);
}
let bad = 0;
for (const [name, w] of want) {
    const g = got.get(name);
    if (g !== w) { console.error(`check-damage: ${name}: libjpeg-turbo ${g ?? 'gives no damaged row'}, its edit ${w}`); bad = 1; }
}
for (const name of got.keys()) {
    if (!want.has(name)) { console.error(`check-damage: ${name}: a damaged row no damage edit made`); bad = 1; }
}
if (bad) process.exit(1);
console.log(`check-damage: ${want.size} damaged fixtures, each where its edit put the fault`);
