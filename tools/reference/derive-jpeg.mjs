// A fixture made from another by an edit cjpeg cannot write: node derive-jpeg.mjs <in.jpg> <out.jpg> <edit>.
// jpeg-fixtures.txt names the fixture it starts from as its source, and the edit as its options.
//
//   strip-dht   every DHT segment before the first scan taken out, so the decoder installs the standard's tables in
//               slots 0 and 1, as libjpeg-turbo's jinit_huff_decoder does for a Motion-JPEG frame. cjpeg writes the
//               standard's tables unless it is asked to optimize them, so the fixture decodes as the one it came from.
import fs from 'node:fs';

const [input, output, edit] = process.argv.slice(2);
const b = fs.readFileSync(input);
if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error(`${input}: not a JPEG`);

function stripDht(b) {
    const kept = [b.subarray(0, 2)];
    let at = 2;
    for (;;) {
        if (b[at] !== 0xff) throw new Error(`${input}: no marker at ${at}`);
        const code = b[at + 1];
        if (code === 0xda) { kept.push(b.subarray(at)); return Buffer.concat(kept); }
        const length = (b[at + 2] << 8) | b[at + 3];
        if (code !== 0xc4) kept.push(b.subarray(at, at + 2 + length));
        at += 2 + length;
    }
}

const edits = { 'strip-dht': stripDht };
if (!edits[edit]) throw new Error(`derive-jpeg: no edit '${edit}'`);
fs.writeFileSync(output, edits[edit](b));
