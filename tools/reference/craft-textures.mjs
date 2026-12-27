// Writes the one KTX2 texture no encoder makes, for tools/reference/ktx2-textures.sh: `node craft-textures.mjs <from.ktx2>
// <to.ktx2>`. Its first Huffman table, which a level's endpoint predictions are read by, has one symbol, whose code is 16
// bits, so 6 past the 10 the transcoder looks up at once; and its level starts with the code that differs from it in the
// last bit alone, a branch no symbol uses. Basis Universal before 6d1d5f2 read that branch past the end of its table. The
// other tables, the codebooks and the rest of the level are <from>'s.
import { readFileSync, writeFileSync } from 'node:fs';
const [from, to] = process.argv.slice(2);
const file = readFileSync(from);
const sgd = Number(file.readBigUInt64LE(64)), levels = file.readUInt32LE(40);
const books = sgd + 20 + 20 * levels, endpoints = file.readUInt32LE(sgd + 4), selectors = file.readUInt32LE(sgd + 8), tables = file.readUInt32LE(sgd + 12);
const start = books + endpoints + selectors;

// The tables' bits, each byte's lowest first.
const bits = [];
for (let i = start; i < start + tables; i++) for (let b = 0; b < 8; b++) bits.push((file[i] >> b) & 1);
let at = 0;
const get = (n) => { let v = 0; for (let i = 0; i < n; i++) v |= bits[at++] << i; return v; };
// The order a table's code lengths' own code lengths come in, basisu.h's.
const order = [17, 18, 19, 20, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15, 16];

// One table read past, as read_huffman_table reads it: its symbols, and their lengths by a code of its own.
const total = get(14), own = new Array(21).fill(0);
for (let i = 0, n = get(5); i < n; i++) own[order[i]] = get(3);
const codes = new Map();
for (let length = 1, code = 0; length <= 7; length++, code <<= 1) {
  for (let s = 0; s < 21; s++) if (own[s] === length) codes.set(length + ':' + code++, s);
}
for (let read = 0; read < total;) {
  let code = 0, length = 0, symbol;
  while (symbol === undefined) { code = code << 1 | get(1); symbol = codes.get(++length + ':' + code); if (length > 7) throw new Error('no such code'); }
  if (symbol <= 16) read++;
  else if (symbol === 17) read += get(3) + 3;
  else if (symbol === 18) read += get(7) + 11;
  else if (symbol === 19) read += get(2) + 3;
  else read += get(7) + 7;
}

// The new table: one symbol, whose length, 16, is the one symbol of the lengths' code, 1 bit.
const table = [];
const put = (v, n) => { for (let i = 0; i < n; i++) table.push((v >> i) & 1); };
put(1, 14);
put(21, 5);
for (const s of order) put(s === 16 ? 1 : 0, 3);
put(0, 1);
const all = table.concat(bits.slice(at));
const packed = Buffer.alloc(Math.ceil(all.length / 8));
all.forEach((b, i) => { packed[i >> 3] |= b << (i & 7); });
if (packed.length > tables) throw new Error('the tables grew');
packed.copy(file, start);
file.fill(0, start + packed.length, start + tables);
// the level's first 16 bits: 15 zeros, then a one
file.writeUInt16LE(0x8000, Number(file.readBigUInt64LE(80)));
writeFileSync(to, file);
