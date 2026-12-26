# @kama/image roadmap, the detail

Each row's reasoning: what drives it, what it builds, what it needs, what is open, and what done means. A row's
questions are asked when it comes up, measured first, and their answers are recorded in
[AGENTS.image.md](AGENTS.image.md) § Decided. When a row ships, its section goes: what was built is the `SPEC.md`, and
how it was decided is the git log. `tools/check-roadmap.sh` holds every section to a row.

**Every row keeps the decided design** (AGENTS.image.md § Decided): the `Image` type, strict decoding within limits that
never ends the program, a module per format, and an encoder whose bytes depend only on the image and its options. Every
row is test-first: a change starts with a test that fails without it, and a case green on its first run is proved by
mutation.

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

<a id="jpeg"></a>
## IMG-4: JPEG, natively kama's decoder, on the web the browser's

**What drives it:** `@kama/graphics`' GFX-2, whose glTF maps are PNG or JPEG. Decisions 7 and 9: natively a decoder
written in kama, its pixels libjpeg-turbo's RGB at the browsers' settings (`JDCT_ISLOW`, fancy upsampling, block
smoothing); glTF's JPEGs (SOF0, SOF1 and SOF2 at 8 bits, one component or three); a damaged file refused, as a PNG
is; one request on every leg.

**Its steps, each test-first, each case held byte for byte to libjpeg-turbo 3.2.2 built without SIMD:**

1. **The reference:** a `tools/reference/` program on libjpeg-turbo that writes each fixture's size, format and the
   CRC-32 of its RGB samples into a committed `tests/src/expected_jpeg.kama`, run on purpose as `expected.c` is for
   libpng. The fixtures are crafted by libjpeg-turbo's `cjpeg` from images the tool draws, one for each sampling,
   restart interval and progressive script the steps reach, so each carries this package's licence.
2. **Baseline, grey:** Huffman decoding (`jdhuff.c`), dequantization and the accurate integer IDCT (`jidctint.c`), its
   range limit, blocks past the image's edge.
3. **Baseline, three components at 4:4:4:** the colour model as libjpeg-turbo reads it (`jdapimin.c`'s
   `default_decompress_parms`: JFIF, an Adobe marker's transform, the component ids), and its YCbCr to RGB in fixed
   point (`jdcolor.c`).
4. **Subsampled chroma:** interleaved MCUs, and fancy upsampling at h2v1 and h2v2 (`jdsample.c`), at every sampling
   factor libjpeg-turbo reads.
5. **Restart intervals, and SOF1's tables.**
6. **Progressive:** spectral selection and successive approximation (`jdphuff.c`), every coefficient held, then block
   smoothing (`jdcoefct.c`'s `decompress_smooth_data`), which a progressive file is drawn with.
7. **Refusals and limits:** each refusal names what failed and at which byte; `partial: true` gives libjpeg-turbo's
   picture of a file that ends early; `DecodeLimits` held from the frame header, the coefficients of a progressive
   file included, before anything is allocated; the flip-and-cut sweep over every fixture, in debug and release.
8. **The request,** one shape on every leg, answered at its first check natively.
9. **The web:** the browser's decoder behind the same request, the bytes as they are (no colour conversion, no
   orientation applied), each option checked in the pinned browsers.

**Done means:** every fixture's samples equal libjpeg-turbo's on every leg it decodes on natively, each of the sample
models' JPEGs among them, and `@kama/graphics` drawing a glTF's JPEG maps, its own row's work. **Not this row's:** CMYK,
YCCK and lossless (IMG-15); arithmetic coding and 12 bits, refused on every leg.
