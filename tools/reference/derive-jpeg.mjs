// A fixture made from another by edits cjpeg cannot write: node derive-jpeg.mjs <in.jpg> <out.jpg> <edit>[,<edit>…].
// jpeg-fixtures.txt names the fixture it starts from as its source, and the edits, in order, as its options. Each edit
// changes the markers before the first scan and leaves the scans as they are, but those that say what else they change.
//
//   strip-dht    every DHT taken out, so the decoder installs the standard's tables in slots 0 and 1, as libjpeg-turbo's
//                jinit_huff_decoder does for a Motion-JPEG frame. cjpeg writes the standard's tables unless it is
//                asked to optimize them, so the fixture decodes as the one it came from.
//   strip-app0   every APP0 (JFIF) taken out
//   strip-app14  every APP14 (Adobe) taken out
//   add-jfif     a JFIF APP0 written after SOI: version 1.01, no density unit, a density of 1 by 1
//   add-jfif-2   the same, its version 2.01, which libjpeg-turbo warns of (JWRN_JFIF_MAJOR) and reads as any
//   adobe-0      an Adobe APP14 written after SOI, its transform 0 (no colour transform: RGB or CMYK)
//   adobe-1      the same, its transform 1 (YCbCr)
//   exif-6       an Exif APP1 written after SOI whose only field is an orientation of 6, a quarter turn, which libjpeg-turbo
//                passes over and a browser applies
//   icc          an ICC profile's APP2 written after SOI, of wide primaries and a linear curve (pngfile.mjs), which
//                libjpeg-turbo passes over and a browser may convert by
//   renumber     the frame's components and the scan's numbered 4, 5 and 6, which name no colour model
//   fill-rst     two fill bytes 0xFF before each of the first scan's restart markers, as B.1.1.2 allows before any
//                marker, which libjpeg-turbo reads past with no warning (next_marker, jpeg_fill_bit_buffer)
//   dqt-after-first  a DQT after the first scan, redefining tables 0 and 1 with every multiplier 1 more: a component
//                the first scan held keeps the table it latched there, and one first in a later scan latches the new
//                one (jdinput.c's latch_quant_tables), so a file of several scans decodes otherwise than its source
//   pad@S.N:K    K bytes of 0x55 put after scan S's entropy-coded segment N, before any fill bytes and the marker
//                after it, N `end` for the scan's last segment, before the marker that ends the scan: the padding the
//                XNO P10 camera writes before each restart marker (zune-image #261), which libjpeg-turbo reads past,
//                warning of it or not as its bit buffer stands (JWRN_EXTRANEOUS_DATA), and the decoder reads past
//                (AGENTS.image.md § Decided, 9, 2026-12-26)
//   pad-ff@S.N:K the same, its second and third bytes 0xFF 0x00, a byte of data stuffed as B.1.1.5 writes one
//   sos@S:A.B.C  scan S's Ss, Se and Ah/Al bytes made A, B and C, a sequential scan's that libjpeg-turbo warns of and
//                reads as 0, 63, 0 and 0 ("there are some baseline files out there with all zeroes in these bytes",
//                jdhuff.c:86-92, JWRN_NOT_SEQUENTIAL), as the decoder does
//   tables@S.I:V the table selectors of scan S's component I (each counted from 0) made V, Td its high four bits and
//                Ta its low
//   height@H     the frame's height made H, fewer rows than its scan holds, as a camera writes "extra lines at the
//                bottom of a video frame" (RFC 2435 § 3.1.9): with a restart interval, the scan's last MCU is followed by
//                restart markers and the data of the rows past the frame, which libjpeg-turbo reads past, warning of it
//   adobe@S:T    an Adobe APP14 with transform T written before scan S's header, S 1 or later: libjpeg-turbo reads
//                the transform once, at the first SOS (default_decompress_parms), so it reads past this one
//
// Two edits write a scan's coded data, which cjpeg never writes: each takes a progressive file's first AC scan S of one
// component sent whole (Ah and Al 0), so no refinement reads its coefficients, and codes its blocks with a table of its
// own, AC slot 3, which cjpeg never uses, defined by a DHT put before it:
//
//   eob-past@S:L scan S's blocks written again, each restart interval's in turn: the first interval's one end-of-band
//                run of L blocks, more than the interval holds, the next's each block's first coefficient 1, and so
//                on. libjpeg-turbo ends the run at the restart marker (process_restart), so the interval after it is
//                read whole
//   ac-again@S:V a scan written before scan S with its header, each block's first coefficient V: the band sent twice,
//                which libjpeg-turbo reads with no warning, its Ah 0 what the first left (jdphuff.c:138-141). Its
//                coefficients stay where S's are 0, since decode_mcu_AC_first writes only those its symbols name
//   twice-refined@S  scan S, a band of one coefficient, written again as three scans: sent at Al 0, sent again at Al
//                1 and refined to Al 0, each block in turn 1, 0 and its bit 1; 1, 0 and 0; 3, 1 and 0; and 0, 0 and a
//                new 1. The first's odd coefficients stay where the second's are 0, so the refinement finds their bit
//                at Al set and leaves them (decode_mcu_AC_refine's "do nothing if already set it")
//   unused-code@S  scan S, a band of one coefficient, written again as two scans: each block in turn 2 and 0, sent at
//                Al 1, then refined to Al 0, each 0 a new 1. The refinement's table gives its first code, all 0 bits,
//                to a symbol of size 2 no block uses, which a refinement may not hold (JWRN_HUFF_BAD_CODE): the file
//                is sound, and one cut in that scan reads the symbol from the zeros libjpeg-turbo puts past the cut
//
// The damage edits, for step 7's refusals (AGENTS.image.md § Decided, 9, 2026-12-26), each printing on stdout where it
// put the fault, `damage <file> <libjpeg-turbo's first warning> <byte>`, for check-damage.mjs to hold
// expected-jpeg.c's byte to, as the decision names it:
//
//   ones@S.N     64 bits of 1, 0xFF 0x00 eight times, put in the middle of scan S's entropy-coded segment N (each
//                counted from 0), where no 0xFF before it is split from its 0x00. Within 27 bits of it a code starts,
//                and no code is all 1s (jdhuff.c's jpeg_make_d_derived_tbl), so 16 of them are a bad code
//                (JWRN_HUFF_BAD_CODE), named at the segment's first byte
//   ones-end@S.N 32 bits of 1 put two bytes before the end of scan S's segment N, near enough the marker after it
//                that libjpeg-turbo's bit reader has read that marker when it finds the bad code (its unread_marker
//                set, as a build of expected-jpeg.c printing it showed on 2026-12-26), which is still named at the
//                segment's first byte
//   cut-scan     the file cut in the middle of its first scan's data (JWRN_JPEG_EOF), named at its length
//   eoi-in-scan  an EOI put in the middle of the first scan's data, cutting it short (JWRN_HIT_MARKER), named at its 0xFF
//   eoi-fill-in-scan  the same with two fill bytes 0xFF before it, named at the marker's own 0xFF, the last
//   rst-swap     the first scan's first two restart markers' numbers swapped, so the first is out of turn
//                (JWRN_MUST_RESYNC), named at its 0xFF
//   adobe-2      an Adobe APP14 written after SOI, its transform 2, which three components do not have: libjpeg-turbo
//                warns and reads it as YCbCr (JWRN_ADOBE_XFORM, jdapimin.c:161-163), named at the transform's byte
//   drop-scan@S  scan S's header and data taken out, so a progressive file's AC scan after it comes before its
//                component's first DC scan (JWRN_BOGUS_PROGRESSION, jdphuff.c:130-131), named at that scan's Ss
//   bogus@S:A.B.C  scan S's Ss, Se and Ah/Al bytes made A, B and C, a refinement's Ah other than the Al its
//                coefficients were last sent at (JWRN_BOGUS_PROGRESSION, jdphuff.c:138-141), named at its Ss
//   bad-band@S:A.B.C  the same, a band or an approximation no progressive scan may have (JERR_BAD_PROGRESSION): an AC
//                band of several components, or an Al past 13
//   sampling@C:V the frame's component C's sampling factors made V, so an interleaved MCU holds more than 10 blocks
//                (JERR_BAD_MCU_SIZE), named at the frame header's 0xFF
//   overfull     the first DHT's first table given three codes 1 bit long, more than there are, taken from another length
//                (JERR_BAD_HUFF_TABLE, C.2's code past its bits in jpeg_make_d_derived_tbl), named at the selectors of
//                the first scan's first component, which uses it
//   dht-257      a DHT of 257 codes put before the first scan (JERR_BAD_HUFF_TABLE, get_dht), named at its table's
//                first byte
//   no-table@S.I:V  tables@ naming a table the file does not define for a table the scan needs, which libjpeg-turbo
//                refuses (JERR_NO_HUFF_TABLE), named at the selectors
//   no-dht       every DHT before the first scan taken out, so a progressive file, whose scans libjpeg-turbo installs
//                no standard tables for (jinit_phuff_decoder), has no table for its first scan's first component
//                (JERR_NO_HUFF_TABLE), named at that component's table selectors in the scan's header
import fs from 'node:fs';
import { iccProfile } from './pngfile.mjs';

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

// Where `rest`'s byte `at` is in the file join() writes.
function inFile(f, at) { return 2 + f.segments.reduce((n, s) => n + s.bytes.length, 0) + at; }

// The scans of `rest`, each its header's 0xFF, its entropy-coded segments' first bytes, each segment's end (the 0xFF
// of the marker after it) and the scan's end, the 0xFF of the first marker after its data that is not a restart.
function scans(r) {
    const out = [];
    let at = 0;
    while (at + 1 < r.length && r[at] === 0xff && r[at + 1] === 0xda) {
        const data = at + 2 + ((r[at + 2] << 8) | r[at + 3]);
        const starts = [data], ends = [];
        let i = data;
        for (;;) {
            if (i >= r.length) throw new Error(`${input}: a scan with no end`);
            if (r[i] !== 0xff) { i++; continue; }
            let q = i + 1;
            while (r[q] === 0xff) q++;
            if (r[q] === 0) { i = q + 1; continue; }
            ends.push(q - 1);
            if (r[q] >= 0xd0 && r[q] <= 0xd7) { starts.push(q + 1); i = q + 1; continue; }
            out.push({ header: at, starts, ends, end: q - 1 });
            at = q - 1;
            break;
        }
        // past the segments between this scan and the next, to its SOS or to EOI
        while (at + 1 < r.length && r[at + 1] !== 0xda && r[at + 1] !== 0xd9) at += 2 + ((r[at + 2] << 8) | r[at + 3]);
    }
    return out;
}

// A byte of segment [from, to) near its middle that no 0xFF before it is split from.
function middle(r, from, to) {
    let at = (from + to) >> 1;
    while (at > from && r[at - 1] === 0xff) at++;
    if (at >= to) throw new Error(`${input}: no middle in [${from}, ${to})`);
    return at;
}

// `bytes` 0xFF 0x00 pairs, put in scan S's segment N where `where` says, from its first byte and its end
function ones(which, bytes, where) {
    const [scan, segment] = which.split('.').map(Number);
    return (f) => {
        const s = scans(f.rest)[scan];
        if (!s || segment >= s.starts.length) throw new Error(`${input}: no segment ${which}`);
        const at = where(f.rest, s.starts[segment], s.ends[segment]);
        const run = Buffer.from(Array.from({ length: bytes }, () => [0xff, 0]).flat());
        const rest = Buffer.concat([f.rest.subarray(0, at), run, f.rest.subarray(at)]);
        return { segments: f.segments, rest, fault: ['JWRN_HUFF_BAD_CODE', s.starts[segment]] };
    };
}

// Two bytes before the segment's end, or the 0xFF before it where that byte is a 0xFF 0x00's 0x00
function twoBack(r, from, to) {
    const at = r[to - 3] === 0xff && r[to - 2] === 0 ? to - 3 : to - 2;
    if (at <= from) throw new Error(`${input}: a segment of fewer than three bytes at ${from}`);
    return at;
}

function cutScan(f) {
    const s = scans(f.rest)[0];
    const at = middle(f.rest, s.starts[0], s.end);
    return { segments: f.segments, rest: Buffer.from(f.rest.subarray(0, at)), fault: ['JWRN_JPEG_EOF', at] };
}

function eoiInScan(f) {
    const s = scans(f.rest)[0];
    const at = middle(f.rest, s.starts[0], s.ends[0]);
    const rest = Buffer.concat([f.rest.subarray(0, at), Buffer.from([0xff, 0xd9]), f.rest.subarray(at)]);
    return { segments: f.segments, rest, fault: ['JWRN_HIT_MARKER', at] };
}

function eoiFillInScan(f) {
    const { rest, fault: [code, at] } = eoiInScan(f);
    return { segments: f.segments, rest: Buffer.concat([rest.subarray(0, at), Buffer.from([0xff, 0xff]), rest.subarray(at)]), fault: [code, at + 2] };
}

function rstSwap(f) {
    const s = scans(f.rest)[0];
    if (s.starts.length < 3) throw new Error(`${input}: fewer than two restart markers in its first scan`);
    const rest = Buffer.from(f.rest);
    const a = s.starts[1] - 1, b = s.starts[2] - 1;
    [rest[a], rest[b]] = [rest[b], rest[a]];
    return { segments: f.segments, rest, fault: ['JWRN_MUST_RESYNC', a - 1] };
}

// K bytes of 0x55, or with `stuffed` its second and third bytes 0xFF 0x00, put after scan S's segment N (`S.N:K`,
// N `end` for its last), before the fill bytes before the marker after it.
function pad(arg, stuffed) {
    const [which, count] = arg.split(':');
    const [scan, segment] = which.split('.');
    const k = Number(count);
    if (!(k >= 1) || (stuffed && k < 3)) throw new Error(`derive-jpeg: pad@${arg}: a count of ${count}`);
    return (f) => {
        const s = scans(f.rest)[Number(scan)];
        const n = segment === 'end' ? s?.ends.length - 1 : Number(segment);
        if (!s || !(n >= 0 && n < s.ends.length)) throw new Error(`${input}: no segment ${which}`);
        let at = s.ends[n];
        while (f.rest[at - 1] === 0xff) at--;
        const run = Buffer.alloc(k, 0x55);
        if (stuffed) { run[1] = 0xff; run[2] = 0; }
        return { segments: f.segments, rest: Buffer.concat([f.rest.subarray(0, at), run, f.rest.subarray(at)]) };
    };
}

// Scan S's Ss, Se and Ah/Al bytes made A, B and C (`S:A.B.C`).
function sos(arg) {
    const [scan, values] = arg.split(':');
    const v = values.split('.').map(Number);
    if (v.length !== 3 || v.some((x) => !(x >= 0 && x <= 255))) throw new Error(`derive-jpeg: sos@${arg}`);
    return (f) => {
        const s = scans(f.rest)[Number(scan)];
        if (!s) throw new Error(`${input}: no scan ${scan}`);
        const rest = Buffer.from(f.rest);
        const spectral = s.header + 5 + 2 * rest[s.header + 4];
        rest[spectral] = v[0];
        rest[spectral + 1] = v[1];
        rest[spectral + 2] = v[2];
        return { segments: f.segments, rest };
    };
}

// The segments before `rest`'s byte `at`: those before the first scan, then those between scans.
function segmentsBefore(f, at) {
    const out = [...f.segments];
    for (const s of scans(f.rest)) {
        if (s.header >= at) break;
        let p = s.end;
        while (p < at && f.rest[p + 1] !== 0xda && f.rest[p + 1] !== 0xd9) {
            const length = (f.rest[p + 2] << 8) | f.rest[p + 3];
            out.push({ code: f.rest[p + 1], bytes: f.rest.subarray(p, p + 2 + length) });
            p += 2 + length;
        }
    }
    return out;
}

// Scan S of `f`, its one component's blocks across and down as per_scan_setup counts a scan of one (its own edge), and
// the restart interval it is coded with; refused unless it is a first AC scan of one component sent whole (Ah, Al 0).
function wholeAcScan(f, scan) {
    const s = scans(f.rest)[scan];
    if (!s) throw new Error(`${input}: no scan ${scan}`);
    const r = f.rest, ns = r[s.header + 4], ss = r[s.header + 5 + 2 * ns], se = r[s.header + 6 + 2 * ns];
    const ahal = r[s.header + 7 + 2 * ns];
    if (ns !== 1 || ss === 0 || ahal !== 0) throw new Error(`${input}: scan ${scan} is no first AC scan of one component sent whole`);
    const before = segmentsBefore(f, s.header);
    const frame = before.find((g) => g.code >= 0xc0 && g.code <= 0xcf && g.code !== 0xc4 && g.code !== 0xc8 && g.code !== 0xcc);
    if (!frame || frame.code !== 0xc2) throw new Error(`${input}: not progressive`);
    const fb = frame.bytes, height = (fb[5] << 8) | fb[6], width = (fb[7] << 8) | fb[8], nf = fb[9];
    let hmax = 1, vmax = 1, h = 0, v = 0;
    for (let i = 0; i < nf; i++) {
        const id = fb[10 + 3 * i], hv = fb[11 + 3 * i];
        hmax = Math.max(hmax, hv >> 4); vmax = Math.max(vmax, hv & 15);
        if (id === r[s.header + 5]) { h = hv >> 4; v = hv & 15; }
    }
    if (!h) throw new Error(`${input}: scan ${scan}'s component is not the frame's`);
    const across = Math.ceil(Math.ceil((width * h) / hmax) / 8), down = Math.ceil(Math.ceil((height * v) / vmax) / 8);
    const dri = before.filter((g) => g.code === 0xdd).pop();
    const interval = dri ? (dri.bytes[4] << 8) | dri.bytes[5] : 0;
    // no later scan may name AC slot 3, which the scan's DHT redefines
    for (const t of scans(r).filter((t) => t.header > s.header)) {
        for (let i = 0; i < r[t.header + 4]; i++) {
            if ((r[t.header + 6 + 2 * i] & 15) === 3) throw new Error(`${input}: a scan after ${scan} names AC slot 3`);
        }
    }
    return { s, ss, se, blocks: across * down, interval };
}

// An AC scan's coded data (G.1.2.2, G.1.2.3): `intervals`, each a restart interval's events in turn, an event a
// coefficient `[run, value]` (in a refinement a newly nonzero one, its value 1 or -1, its sign the bit after its
// symbol), an end-of-band run `{ eob: n }` or a refinement's correction bit `{ bit: b }`, coded with a table of the
// symbols they use, the first 1 bit long, the next 2 and so on, none all 1 bits (C.2); its DHT for AC slot 3 and the
// data, each 0xFF stuffed with 0x00 (B.1.1.5), each interval padded with 1 bits and ended by its restart marker but the
// last (F.1.2.3). `unused` symbols, which no event uses, take the table's first codes.
function writeAcScan(intervals, unused = []) {
    const size = (v) => { let n = 0, m = Math.abs(v); while (m) { n++; m >>= 1; } return n; };
    const coded = intervals.map((events) => events.map((e) => {
        if (e.bit !== undefined) return { symbol: null, extra: e.bit & 1, bits: 1 };
        if (e.eob !== undefined) {
            if (!(e.eob >= 1 && e.eob < 1 << 15)) throw new Error(`derive-jpeg: an end-of-band run of ${e.eob}`);
            const r = size(e.eob) - 1;
            return { symbol: r << 4, extra: e.eob - (1 << r), bits: r };
        }
        const [run, value] = e, s = size(value);
        if (!(run >= 0 && run < 16 && s >= 1 && s <= 10)) throw new Error(`derive-jpeg: no coefficient [${e}]`);
        return { symbol: (run << 4) | s, extra: value > 0 ? value : value + (1 << s) - 1, bits: s };
    }));
    const symbols = [...new Set([...unused, ...coded.flat().filter((c) => c.symbol !== null).map((c) => c.symbol)])];
    if (symbols.length > 16) throw new Error('derive-jpeg: more symbols than a table of lengths 1 to 16 holds');
    const counts = Array.from({ length: 16 }, (_, l) => (l < symbols.length ? 1 : 0));
    const dht = Buffer.from([0xff, 0xc4, 0, 2 + 1 + 16 + symbols.length, 0x13, ...counts, ...symbols]);
    const out = [];
    intervals.forEach((_, n) => {
        let acc = 0, held = 0;
        const put = (value, count) => {
            for (let i = count - 1; i >= 0; i--) {
                acc = (acc << 1) | ((value >> i) & 1);
                if (++held === 8) { out.push(acc); if (acc === 0xff) out.push(0); acc = 0; held = 0; }
            }
        };
        for (const c of coded[n]) {
            const i = symbols.indexOf(c.symbol);
            if (c.symbol !== null) put(((1 << i) - 1) << 1, i + 1);
            put(c.extra, c.bits);
        }
        if (held) put((1 << (8 - held)) - 1, 8 - held);
        if (n + 1 < intervals.length) out.push(0xff, 0xd0 + (n & 7));
    });
    return { dht, data: Buffer.from(out) };
}

// Scan `s`'s header, of one component, with its AC table slot 3, and its Ah and Al `ahal` where given.
function headerOnSlot3(r, s, ahal) {
    const header = Buffer.from(r.subarray(s.header, s.starts[0]));
    header[6] = (header[6] & 0xf0) | 3;
    if (ahal !== undefined) header[9] = ahal;
    return header;
}

// The blocks of a scan `w` cut into its restart intervals, each interval's events by `of(interval, blocks in it, its
// first block)`.
function intervalsOf(w, of) {
    const each = w.interval || w.blocks, out = [];
    for (let n = 0; n * each < w.blocks; n++) out.push(of(n, Math.min(each, w.blocks - n * each), n * each));
    return out;
}

function eobPast(arg) {
    const [scan, run] = arg.split(':').map(Number);
    return (f) => {
        const w = wholeAcScan(f, scan);
        if (!w.interval || !(run > w.interval)) throw new Error(`${input}: eob-past@${arg} needs a run past an interval of ${w.interval}`);
        const tail = w.se > w.ss ? [{ eob: 1 }] : [];
        const { dht, data } = writeAcScan(intervalsOf(w, (n, count) => (n % 2 === 0 ? [{ eob: run }]
            : Array.from({ length: count }, () => [[0, 1], ...tail]).flat())));
        const r = f.rest;
        return { segments: f.segments, rest: Buffer.concat([r.subarray(0, w.s.header), dht, headerOnSlot3(r, w.s), data, r.subarray(w.s.end)]) };
    };
}

function acAgain(arg) {
    const [scan, value] = arg.split(':').map(Number);
    return (f) => {
        const w = wholeAcScan(f, scan);
        const tail = w.se > w.ss ? [{ eob: 1 }] : [];
        const { dht, data } = writeAcScan(intervalsOf(w, (n, count) => Array.from({ length: count }, () => [[0, value], ...tail]).flat()));
        const r = f.rest;
        return { segments: f.segments, rest: Buffer.concat([r.subarray(0, w.s.header), dht, headerOnSlot3(r, w.s), data, r.subarray(w.s.header)]) };
    };
}

function twiceRefined(arg) {
    const scan = Number(arg);
    return (f) => {
        const w = wholeAcScan(f, scan);
        if (w.ss !== w.se) throw new Error(`${input}: twice-refined@${arg} needs a band of one coefficient`);
        // each block's events in the three scans, by its index's class, mod 4: sent at Al 0, at Al 1, then refined
        const classes = [
            [[[0, 1]], [{ eob: 1 }], [{ eob: 1 }, { bit: 1 }]],
            [[[0, 1]], [{ eob: 1 }], [{ eob: 1 }, { bit: 0 }]],
            [[[0, 3]], [[0, 1]], [{ eob: 1 }, { bit: 0 }]],
            [[{ eob: 1 }], [{ eob: 1 }], [[0, 1]]],
        ];
        const r = f.rest;
        const written = [0x00, 0x01, 0x10].map((ahal, pass) => {
            const { dht, data } = writeAcScan(intervalsOf(w, (n, count, from) => Array.from({ length: count },
                (_, j) => classes[(from + j) % 4][pass]).flat()));
            return Buffer.concat([dht, headerOnSlot3(r, w.s, ahal), data]);
        });
        return { segments: f.segments, rest: Buffer.concat([r.subarray(0, w.s.header), ...written, r.subarray(w.s.end)]) };
    };
}

// The byte of scan `s`'s Ss in `r`.
function unusedCode(arg) {
    const scan = Number(arg);
    return (f) => {
        const w = wholeAcScan(f, scan);
        if (w.ss !== w.se) throw new Error(`${input}: unused-code@${arg} needs a band of one coefficient`);
        const r = f.rest;
        const pass = (ahal, classes, unused) => {
            const { dht, data } = writeAcScan(intervalsOf(w, (n, count, from) => Array.from({ length: count },
                (_, j) => classes[(from + j) % 2]).flat()), unused);
            return Buffer.concat([dht, headerOnSlot3(r, w.s, ahal), data]);
        };
        const written = [pass(0x01, [[[0, 1]], [{ eob: 1 }]], []), pass(0x10, [[{ eob: 1 }, { bit: 0 }], [[0, 1]]], [0x02])];
        return { segments: f.segments, rest: Buffer.concat([r.subarray(0, w.s.header), ...written, r.subarray(w.s.end)]) };
    };
}

function ssOf(r, s) { return s.header + 5 + 2 * r[s.header + 4]; }

function dropScan(arg) {
    const n = Number(arg);
    return (f) => {
        const s = scans(f.rest)[n];
        if (!s || !scans(f.rest)[n + 1]) throw new Error(`${input}: no scan ${n} with one after it`);
        // split again, since the segments after the first scan may now come before it
        const g = split(join({ segments: f.segments, rest: Buffer.concat([f.rest.subarray(0, s.header), f.rest.subarray(s.end)]) }));
        return { ...g, fault: ['JWRN_BOGUS_PROGRESSION', ssOf(g.rest, scans(g.rest)[n])] };
    };
}

function bogus(arg, code) {
    const edit = sos(arg);
    return (f) => {
        const g = edit(f);
        return { ...g, fault: [code, ssOf(g.rest, scans(g.rest)[Number(arg.split(':')[0])])] };
    };
}

// Scan S's component I's table selectors made V (`S.I:V`), and with `damage` the fault there.
function tables(arg, damage) {
    const [which, value] = arg.split(':');
    const [scan, component] = which.split('.').map(Number);
    const v = Number(value);
    if (!(v >= 0 && v <= 255)) throw new Error(`derive-jpeg: tables@${arg}`);
    return (f) => {
        const s = scans(f.rest)[scan];
        if (!s || !(component >= 0 && component < f.rest[s.header + 4])) throw new Error(`${input}: no component ${which}`);
        const rest = Buffer.from(f.rest);
        const at = s.header + 6 + 2 * component;
        rest[at] = v;
        return damage ? { segments: f.segments, rest, fault: ['JERR_NO_HUFF_TABLE', at] } : { segments: f.segments, rest };
    };
}

function noDht(f) {
    const segments = f.segments.filter((s) => s.code !== 0xc4);
    return { segments, rest: f.rest, fault: ['JERR_NO_HUFF_TABLE', scans(f.rest)[0].header + 6] };
}

// Where segment `n` before the first scan starts in the file.
function segmentAt(f, n) { return 2 + f.segments.slice(0, n).reduce((sum, s) => sum + s.bytes.length, 0); }

// The frame's component C's sampling factors made V, `C:V`.
function sampling(arg) {
    const [component, v] = arg.split(':').map(Number);
    return (f) => {
        const n = f.segments.findIndex((s) => s.code === 0xc0 || s.code === 0xc1 || s.code === 0xc2);
        const segments = f.segments.map((s) => ({ code: s.code, bytes: Buffer.from(s.bytes) }));
        if (n < 0 || !(component < segments[n].bytes[9])) throw new Error(`${input}: no component ${component}`);
        segments[n].bytes[11 + 3 * component] = v;
        return { segments, rest: f.rest, faultInFile: ['JERR_BAD_MCU_SIZE', segmentAt(f, n)] };
    };
}

// The frame's height made H, fewer than it has.
function height(arg) {
    const h = Number(arg);
    return (f) => {
        const segments = f.segments.map((s) => ({ code: s.code, bytes: Buffer.from(s.bytes) }));
        const frame = segments.find((s) => s.code === 0xc0 || s.code === 0xc1 || s.code === 0xc2);
        if (!(h >= 1) || !frame || h >= frame.bytes.readUInt16BE(5)) throw new Error(`${input}: height@${arg}`);
        frame.bytes.writeUInt16BE(h, 5);
        return { segments, rest: f.rest };
    };
}

// The first DHT's first table given three codes 1 bit long, taken from a length of three or more.
function overfull(f) {
    const n = f.segments.findIndex((s) => s.code === 0xc4);
    const segments = f.segments.map((s) => ({ code: s.code, bytes: Buffer.from(s.bytes) }));
    const b = segments[n].bytes, from = Array.from({ length: 15 }, (_, i) => i + 2).find((l) => b[4 + l] >= 3);
    if (b[5] !== 0 || !from) throw new Error(`${input}: its first table has a code 1 bit long, or no length of three codes`);
    b[5] = 3;
    b[4 + from] -= 3;
    return { segments, rest: f.rest, fault: ['JERR_BAD_HUFF_TABLE', scans(f.rest)[0].header + 6] };
}

// A DHT of 257 codes for AC slot 3 put after the last segment before the first scan, all of them 16 bits long but 2.
function dht257(f) {
    const data = [0x13, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 255, ...Array.from({ length: 257 }, (_, i) => i & 255)];
    const bytes = Buffer.concat([Buffer.from([0xff, 0xc4, (data.length + 2) >> 8, (data.length + 2) & 0xff]), Buffer.from(data)]);
    return { segments: [...f.segments, { code: 0xc4, bytes }], rest: f.rest, faultInFile: ['JERR_BAD_HUFF_TABLE', segmentAt(f, f.segments.length) + 4] };
}

function without(code) { return (f) => ({ segments: f.segments.filter((s) => s.code !== code), rest: f.rest }); }

function first(code, data) {
    const bytes = Buffer.concat([Buffer.from([0xff, code, (data.length + 2) >> 8, (data.length + 2) & 0xff]), Buffer.from(data)]);
    return (f) => ({ segments: [{ code, bytes }, ...f.segments], rest: f.rest });
}

const JFIF = [0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0];
const adobe = (transform) => [0x41, 0x64, 0x6f, 0x62, 0x65, 0, 100, 0, 0, 0, 0, transform];

// An Exif block of one field in its first directory, big-endian: tag 0x0112, a SHORT, 1 of them, 6.
const EXIF_6 = Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0', 'latin1');
// An ICC profile as its specification's Annex B.4 has a JPEG hold one, the first part of one.
const ICC = Buffer.concat([Buffer.from('ICC_PROFILE\0\x01\x01', 'latin1'), iccProfile()]);

// An Adobe APP14 with transform T before scan S's header (`S:T`), S past the first.
function adobeBefore(arg) {
    const [scan, transform] = arg.split(':').map(Number);
    if (!(scan >= 1) || !(transform >= 0 && transform <= 255)) throw new Error(`derive-jpeg: adobe@${arg}`);
    return (f) => {
        const s = scans(f.rest)[scan];
        if (!s) throw new Error(`${input}: no scan ${scan}`);
        const data = adobe(transform);
        const app14 = Buffer.concat([Buffer.from([0xff, 0xee, (data.length + 2) >> 8, (data.length + 2) & 0xff]), Buffer.from(data)]);
        return { segments: f.segments, rest: Buffer.concat([f.rest.subarray(0, s.header), app14, f.rest.subarray(s.header)]) };
    };
}

// An Adobe APP14 after SOI whose transform three components do not have, its fault the transform's byte: SOI's two,
// the marker's four, then the data's twelfth.
function adobeBogus(f) { return { ...first(0xee, adobe(2))(f), faultInFile: ['JWRN_ADOBE_XFORM', 2 + 4 + 11] }; }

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
    'add-jfif': first(0xe0, JFIF), 'add-jfif-2': first(0xe0, JFIF.map((v, i) => (i === 5 ? 2 : v))), 'exif-6': first(0xe1, EXIF_6), icc: first(0xe2, ICC),
    'adobe-0': first(0xee, adobe(0)), 'adobe-1': first(0xee, adobe(1)), renumber,
    'fill-rst': fillRst, 'dqt-after-first': dqtAfterFirst, 'cut-scan': cutScan, 'eoi-in-scan': eoiInScan,
    'eoi-fill-in-scan': eoiFillInScan, 'rst-swap': rstSwap, 'adobe-2': adobeBogus, 'no-dht': noDht, overfull,
    'dht-257': dht257,
};
let f = split(b);
let fault = null;
for (const edit of edits.split(',')) {
    const [name, arg] = edit.split('@');
    const apply = name === 'ones' ? ones(arg, 8, middle) : name === 'ones-end' ? ones(arg, 4, twoBack)
        : name === 'pad' ? pad(arg, false) : name === 'pad-ff' ? pad(arg, true) : name === 'sos' ? sos(arg)
        : name === 'drop-scan' ? dropScan(arg) : name === 'bogus' ? bogus(arg, 'JWRN_BOGUS_PROGRESSION')
        : name === 'bad-band' ? bogus(arg, 'JERR_BAD_PROGRESSION') : name === 'sampling' ? sampling(arg)
        : name === 'tables' ? tables(arg, false) : name === 'no-table' ? tables(arg, true)
        : name === 'height' ? height(arg) : name === 'adobe' ? adobeBefore(arg) : name === 'eob-past' ? eobPast(arg) : name === 'ac-again' ? acAgain(arg)
        : name === 'twice-refined' ? twiceRefined(arg) : name === 'unused-code' ? unusedCode(arg) : known[edit];
    if (!apply) throw new Error(`derive-jpeg: no edit '${edit}'`);
    // a damage edit is the last, so the byte it names is the file's
    if (fault) throw new Error(`derive-jpeg: ${output}: an edit after its damage`);
    f = apply(f);
    if (f.fault) fault = [f.fault[0], inFile(f, f.fault[1])];
    if (f.faultInFile) fault = f.faultInFile;
}
fs.writeFileSync(output, join(f));
if (fault) console.log(`damage ${output.split(/[\\/]/).pop()} ${fault[0]} ${fault[1]}`);
