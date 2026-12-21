# @kama/image roadmap, the detail

Each row's reasoning: what drives it, what it builds, what it needs, what is open, and what done means. A row's
questions are asked when it comes up, measured first, and their answers are recorded in
[AGENTS.image.md](AGENTS.image.md) § Decided. When a row ships, its section goes: what was built is the `SPEC.md`, and
how it was decided is the git log. `tools/check-roadmap.sh` holds every section to a row.

**Every row keeps the decided design** (AGENTS.image.md § Decided): the `Image` type, strict decoding within limits that
never ends the program, a module per format, and an encoder whose bytes depend only on the image and its options. Every
row is test-first: a change starts with a test that fails without it, and a case green on its first run is proved by
mutation.

<a id="header"></a>
## IMG-14: a header read

**What drives it:** kyoten's rendering.md § Decided, 2026-12-20, the owner: `@kama/graphics`' glTF loader names
glTF-Validator's six image rules that read an image (its size not a power of two, its format unrecognized, broken, cut
short or not the declared one, and colour, pixel-aspect or animation features) from facts this package reads, rather
than from header readers of its own or a whole decode at parse. The validator reads headers alone
(`lib/src/data_access/image_decoder.dart` at `40a561d`), as glTF-Transform's `ImageUtils` does. KTX2's header too, as
the owner decided the same day that a KTX2 image is recognized where a glTF file lists `KHR_texture_basisu`.

- **What it builds** (AGENTS.image.md § Decided, 6):
  - `ImageInfo`, one value for every format, and `readHeader(bytes:)`, which tells the format by its signature, as the
    validator's `detectCodec` tells PNG, JPEG, WebP and KTX2, in a module of its own;
  - each format module's read of its own header, never its pixels, `ImageInfo` built from it: PNG to its first IDAT
    (IHDR, tRNS, cICP, iCCP, sRGB, gAMA, cHRM, pHYs and acTL), JPEG to its frame header (size, bits and channels), WebP
    its first chunk (VP8, VP8L or VP8X, with its animation and ICC flags), and KTX2 its header (`pixelWidth`,
    `pixelHeight` and the rest);
  - PNG's decode reading its header through PNG's header read, one parse to the first IDAT;
  - reading as strict as a decode, within limits, never ending the program (decision 2): a header cut short, broken or
    of a format it does not know is an `ImageError` naming the byte.
- **On every leg in kama, the web included:** a header read decodes nothing, so decision 5's browser decoders do not
  reach it, and it costs a page only the modules it imports.
- **Its questions,** the type the facts come in and whether PNG's decode reads its header through it: decided on
  2026-12-20 (AGENTS.image.md § Decided, 6).
- **Done:** each format's facts as the validator's `ImageInfo` gives them on its own cases, KTX2's as its specification
  and glTF-Transform's `KTX2ImageUtils.getSize` read them, each refusal named.

<a id="fuzz"></a>
## IMG-3: coverage-guided fuzzing, a stopgap

**What drives it:** decision 2. The flip-and-cut sweep covers one bit and one cut at a time; a fuzzer steered by coverage
reaches the combinations no sweep enumerates, and it is how libpng and the `png` crate are fuzzed (OSS-Fuzz).

- **What it builds:**
  - a libFuzzer target over kama's emitted C, in the WSL2 Ubuntu 26.04 that kama set up on the Windows box. Its clang
    21.1.8 has `libclang_rt.fuzzer` and `libclang_rt.asan` (RESEARCH.md § 3.3);
  - a kama built there, and a corpus seeded from PngSuite;
  - a run of a fixed length, outside the per-commit gate, whose findings become test cases.
- **Its first question:** how a C entry (`LLVMFuzzerTestOneInput`) reaches a kama decode.
- **It is replaced by** kama's KR-205, `kama fuzz`, when that ships. This row then retires.
