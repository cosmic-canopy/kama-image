# @kama/image — what is true in THIS repo

The two generated files carry the general rules: `AGENTS.md` is the language, and `AGENTS.package.md` is the half a
publishable library needs. `kama agents install` writes both, and a re-install rewrites them, so they are **not**
hand-edited. This file is the project-specific third, and it is the one to edit.

## What this is

**Image codecs for kama: decoding and encoding the image formats programs read and write, on every target.** It names
no engine and needs no GPU, so a tool, a server, a content pipeline and a renderer use it alike.

The owner decided on 2026-11-14 that images are a package of their own (kyoten's
`../kyoten/docs/design/rendering.md` § Decided, GFX-1's part 1, question 2): "If it makes sense to have a separate image
package I'm good with that." It was proposed over a module of `@kama/graphics`, because image formats are general, and
over asking kama for `std::image`, which kama's roadmap does not plan (kama's std has deflate, zlib and crc32, and no
image format). Its first users:
- **`@kama/graphics`' golden images** (its GFX-1): PNGs kept in its repository and compared byte for byte, read and
  written by its tests on every leg, the web included;
- **`@kama/graphics`' textures and screenshots** later (its GFX-2 and GFX-3): GFX-2's open question about a native
  decoder for untrusted files is answered here, by a decoder written in kama, which is memory-safe;
- **cosmic-forge**, which reads PNG headers by hand today (`../cosmic-forge/flows/src/meshes.kama`, `pngSize`).

## Where things stand

**Seeded on 2026-11-14 with `kama seed` on kama 0.9.947+gf919c10e; built on 0.9.949, kyoten's pin.** IMG-1, PNG
decoding, and IMG-2, PNG encoding, are built ([SPEC.md](SPEC.md)): PNG is whole. IMG-14, a header read, is built for
PNG, JPEG, WebP and KTX2, with `image::header::readHeader`, for `@kama/graphics`' glTF image rules (kyoten's rendering.md
§ Decided, 2026-12-20), and IMG-3, coverage-guided fuzzing, stays open ([ROADMAP.md](ROADMAP.md)). Its first user,
`@kama/graphics`' goldens, can write and read PNGs. kama ruled it a first-party package on 2026-11-14, as it ruled `@kama/graphics` one (KR-309), and 0.1.0 is
published (2026-12-06). 0.1.1, the header reads, is published (2026-12-21, tagged `v0.1.1`). 0.1.3,
JPEG's decode and decode jobs (§ Decided, 10), is published (2026-12-27, tagged `v0.1.3`), and so is 0.1.4, KTX2's
decode (IMG-5; § Decided, 11 and 12), the same day (tagged `v0.1.4`), from the Mac (§ Build). 0.1.5, on kama's `const`
rules, is published (2027-01-02, tagged `v0.1.5`), from the Mac.

**A short design pass comes before any code,** as `@kama/graphics`' and `@kama/audio`'s did. Each question is measured
first where it can be, then asked of the owner in full: the problem, an example, the options and the production
answer. The answers are recorded below with their reasons, and the rows they create are in [ROADMAP.md](ROADMAP.md)
(ids `IMG-<n>`). **All five were measured on 2026-11-14, on kama 0.9.949, and put to the owner the same day**: the
evidence is [RESEARCH.md](RESEARCH.md), its probes in `.scratch/img-probe-*/`. All five are decided:

1. **The web: the browser's codecs, or kama's everywhere:** decided (§ Decided, 5).
2. **The image type:** decided (§ Decided, 1).
3. **Untrusted input:** decided (§ Decided, 2).
4. **The formats and their order:** decided (§ Decided, 3).
5. **Encoding:** decided (§ Decided, 4).

IMG-14's two questions, the type a header read's facts come in and whether PNG's decode reads its header through it,
were asked on 2026-12-20 with the peers read at source (RESEARCH § 6), and are decided (§ Decided, 6). IMG-4's and
IMG-5's questions, JPEG's native decoder and Basis Universal's transcoder, were asked on 2026-12-22 as `@kama/graphics`'
GFX-2 reached its decode, and are decided (§ Decided, 7 and 8); GFX-2 builds its texture path on PNG first, so IMG-4
follows it. IMG-4's own three, what the decoder reads, a damaged file and the shape of a decode, were asked as it
started, on 2026-12-25, and are decided (§ Decided, 9). Its steps 1 to 6 are built the same day: the reference
(`tools/reference/jpeg.sh`), the decode request, and natively a decoder of sequential files of one scan or several and
of progressive files, of one component or three, chroma subsampled at any whole factor, with restart intervals and
block smoothing. Step 7's byte was decided as it started, on 2026-12-26 (§ Decided, 9), and its first part built: the
reference reads each file a byte at a time and holds a damaged one to libjpeg-turbo's first warning and its byte. Step
7b's first question was decided the same day (§ Decided, 9), and its first part built: bytes after a segment's coded
data and a sequential scan's Ss, Se, Ah and Al are read past, as libjpeg-turbo reads them. Its second holds three
refusals to libjpeg-turbo, each at its byte: an Adobe transform past 1, read once at the first scan; a bogus
progression; and a Huffman table a scan needs and the file does not define. Its last two items are held on scans
derive-jpeg writes whole, as cjpeg never writes them: an end-of-band run past a restart marker, and a band's first AC
scan sent twice. Step 7c was decided and built the same day (§ Decided, 9): with `partial`, every cut of every sound
fixture gives libjpeg-turbo's picture and says whether any of it is missing. Step 7d holds the limits: what each kind of
file needs, worked out by hand, decoded within and refused a byte under. The count is kept in 64 bits, which a 32-bit
native host needs; no leg here is one, so that is unproved by a run. Step 7e holds every single-bit flip of every JPEG
fixture to libjpeg-turbo's answer in the gate's sweep, which completes step 7. Step 8, the request, was built with step
2: every fixture is asked through it on every leg, natively answered at its first poll and `Taken` at its second, and
on the web refused as `Unsupported`. Step 9, the browser's decoder behind it, was decided and built on 2026-12-26 (§
Decided, 9): the file checked by the native decoder's own reading of its markers (`src/jpeg/detail/markers.kama`,
`check.kama`), then decoded by the browser through `js/imageseam.js`, which knows no format, so WebP's and AVIF's decode
on the web can use it. What it was measured on is RESEARCH § 7. Safari is not run yet: it has no headless mode, and
decodes with Apple's own library, so its pixels may differ by a little.

## Decided

1. **Decided on 2026-11-14: an `Image` is a pixel format the GPU uploads, a colour space and an alpha mode, at the
   file's own precision** (question 2). The owner: "I will defer to you for the kama production grade answer."
   - **`PixelFormat`, a closed set named as WebGPU names its texture formats:** `r8unorm`, `rg8unorm`, `rgba8unorm`,
     `r16unorm`, `rg16unorm`, `rgba16unorm`, `rgba16float` and `rgba32float`. It is `@nonExhaustive`, so a
     later format adds one.
   - **The samples are kept typed:** `uint8`, `uint16` in the host's order, a half float's bits as `uint16` (kama has
     no `float16`), and `float32`. The image hands them out as bytes with no copy (`bytes()` on a view of numbers,
     RESEARCH § 2), so they reach the GPU as they are.
   - **`ColorSpace`** is primaries and transfer, read from the file's `cICP`, `sRGB`, `gAMA` and `cHRM` chunks in the
     precedence the PNG Third Edition gives them. sRGB, linear sRGB, Display P3, and BT.2020 with PQ or HLG are named,
     and *unspecified* when the file says nothing. An `iCCP` profile is kept as its bytes and never applied by a
     decode. `mDCV` and `cLLI` are kept.
   - **`AlphaMode`:** opaque, straight or premultiplied. A PNG decodes straight, or opaque.
   - **A decode expands to four channels at the file's own depth by default.** A palette and `tRNS` become RGBA, and grey
     becomes RGBA too. An option keeps grey as one channel and grey with alpha as two, for height maps and masks.
   - **Nothing converts silently.** `convert(to:)` changes the format when a program asks: `rgba16unorm` to
     `rgba16float`, say, for a web device without `texture-formats-tier1`.
   - **Why** (RESEARCH § 2):
     - A renderer never guesses sRGB against linear, or whether alpha is premultiplied. The `image` crate leaves
       alpha untracked, and Bevy makes every 16-bit image linear.
     - 16 bits survive: The Mallow Man's `pine_bark_disp_2k.png` is a 16-bit grey height map.
     - WebGPU has no three-channel format.
   - **Settled while building IMG-1, the same day, under the owner's word above:**
     - **`Transfer` has `Gamma`, and `Primaries` has `Custom`,** for a gAMA and a cHRM that name no curve or set.
       Their numbers stay on the `ColorSpace` (`gamma`, `chromaticities`), so a renderer is never handed a guess.
       Chromaticities within 0.001 of BT.709's, Display P3's or BT.2020's are named.
     - **An embedded ICC profile is the colour space's source, `IccProfile` for both,** and is never matched against
       sRGB's. libpng recognised known sRGB profiles until 1.6.47 changed to the PNG Third Edition's precedence, and its
       1.6.50 source has no such table. A program that needs the profile's meaning reads `iccProfile()`.
     - **A gAMA of 0 is dropped,** where libpng 1.6.59 reports it as 1.0. A gamma of 0 means nothing, and the PNG Third
       Edition (§ 13.2) lets an unexpected value in an ancillary chunk be ignored. This is the one place the tests hold
       the decoder to its own answer over libpng's.
   - **Fixed when IMG-2 started, the same day, to keep the rule above,** each found by reading libpng 1.6.50's source
     for the encoder and held to libpng 1.6.59 on a crafted file:
     - **a cICP whose matrix is not 0 is dropped.** libpng's `png_set_cICP` refuses it, and the PNG Third Edition
       (§ 11.3.2.6) says the matrix "shall be set to 0", since PNG holds RGB only. The decoder had kept it, so an encoder
       would have written back a chunk libpng drops;
     - **a colour chunk counts as seen only once libpng would take it** (pngrutil.c's `png_handle_chunk`), so a broken
       one (the wrong length, an sRGB intent past 3, a value past 2³¹−1, a malformed profile, Exif with no byte-order
       mark) leaves room for a good one after it. The decoder had dropped the good one. libpng's handler counts a cICP
       whose matrix it drops, and a gAMA of 0, as seen, and so does the decoder.
2. **Decided on 2026-11-14: a decode is strict by default, within limits, and never ends the program** (question 3).
   The owner: "I will take your recommendation."
   - **`DecodeLimits`**, each raisable or lowerable by the caller:
     - 512 MiB a decode may allocate in all (the `image` crate's default);
     - 8,000,000 B for any chunk but IDAT (libpng's);
     - 1,000 text and unknown chunks (libpng's);
     - no width or height limit beyond memory and the format's own 2^31 - 1.
   - **Refused, with an error that names what failed and at which byte:** the signature, a critical chunk's CRC, a
     chunk out of order, the zlib stream and its Adler-32, and a truncated stream. An ancillary chunk with a bad CRC
     is dropped with a warning, as libpng and the PNG Third Edition (§ 13) do.
   - **`partial: true` is opt-in:** it returns the rows decoded before a truncation, for a viewer. It is never the
     default.
   - **Written never to trap:** every size is checked before any arithmetic, and every value read from the file goes
     through `try cast`. The tests run in debug and in release, since release wraps an overflow silently
     (RESEARCH § 3.1).
   - **Proved three ways:**
     - PngSuite's corrupt files and the crafted cases, in the tests;
     - every single-bit flip and every truncation of every PngSuite file, in the gate, in debug and release;
     - a coverage-guided libFuzzer run over kama's emitted C on Linux (WSL2 here, CI later), a **stopgap** until kama's
       KR-205, `kama fuzz`, replaces it.
   - **Why:** RESEARCH § 3.
   - **Settled while building IMG-1:** an iCCP profile that inflates past `maxChunkBytes` or `maxBytes`, and Exif data
     past `maxBytes`, refuse the file as `Limit`, as every limit does. A profile that is merely malformed is dropped.
3. **Decided on 2026-11-14: every format is roadmapped, and PNG is built now** (question 4). The owner: "It sounds like we
   roadmap them all and do what you recommend now."
   - **The order:**
     1. PNG whole: decoded, then encoded;
     2. JPEG;
     3. KTX2 with Basis Universal transcoding;
     4. Radiance HDR, then OpenEXR;
     5. WebP and AVIF;
     6. APNG's frames and JPEG XL;
     7. the long tail as a program pulls it (GIF, TGA, BMP, DDS, QOI, TIFF).
   - **Each format is a module a program imports,** so a page carries only what it imports. Code nothing calls adds
     nothing (RESEARCH § 1.3).
   - **Why:** `@kama/graphics` pulls them in this order: its GFX-1, GFX-2 and GFX-3 (RESEARCH § 4).
4. **Decided on 2026-11-14: the encoder's default is fast and the same everywhere, and an archival setting keeps its bytes
   across kama versions** (question 5). The owner: "I will defer to your production answer."
   - **`EncodeOptions.standard()`** is the default: std's `Level6` with libpng's adaptive filter, which per row takes the
     filter with the least sum of absolute differences.
   - **`EncodeOptions.archival()`** is `Frozen`, for a file kept in a repository. The goldens use it, so a kama bump never
     rewrites an unchanged golden.
   - **The promise:** the bytes depend only on the image and its options, on every target, for one kama version, and
     with `archival()` across versions too. That is std's promise (deflate.kama:42-43), and it was measured on native
     debug, native release, and wasm at `-Oz` and `-O3`.
   - **The filters:** the five fixed filters and `None` can be chosen. On a flat render no filter is smallest, and on a
     photograph the adaptive filter is a third smaller.
   - **The chunks written:** `IHDR`, the colour chunks the image's colour space names (`sRGB` for sRGB, `cICP`
     otherwise, and an `iCCP` passed through when the image carries one), `IDAT` and `IEND`. Never `tIME` or text
     unless the program gives them.
   - **Why** (RESEARCH § 5):
     - On a 1080p photograph, `Frozen` takes 3.9 s against `Level6`'s 0.8 s, which is too slow for a screenshot's
       default.
     - A browser's encoder keeps neither promise.
   - **Settled while building IMG-2, the same day, under the owner's word above,** each from the PNG Third Edition and
     libpng 1.6.50's writer (pngwrite.c, pngwutil.c, pngset.c), and reported to the owner at the session's end:
     1. **The colour type is the image's own, except that an opaque image's alpha channel is not written.** Four channels
        are RGBA, or RGB when `Opaque`; two are grey with alpha, or grey when `Opaque`; one is grey. The depth is 8 or 16,
        16-bit samples big-endian. There is no palette, no depth below 8 and no Adam7.
        - An opaque image then decodes back as `Opaque`, which an RGBA file would not. libpng's simplified writer does
          the same.
        - Making a file smaller by its content (a palette, a lower depth, grey from equal RGB) is left for a later option,
          since it changes what a decode gives back.
     2. **What PNG cannot hold is refused, never converted:**
        - premultiplied alpha and float samples are `Unsupported` (`convert(to:)` gives a unorm format first);
        - an image with rows missing (`isPartial()`) is `Truncated`, since its zeros would be written as the image;
        - a width or height past 2³¹ − 1 is `Header`. No test reaches this, since such an image is 2 GiB of samples; it is
          kept because a cast past it would end the program;
        - metadata PNG cannot hold, or that contradicts the colour space, is `Metadata`, a new kind, with the chunk it is
          about.
     3. **The colour chunks: a file decodes back to the same colour space, with everything the image carried.** In
        libpng's order: `IHDR`, `cLLI`, `mDCV`, `cICP`, `iCCP`, `sRGB`, `gAMA`, `cHRM`, `eXIf`, `IDAT`, `IEND`.
        - **What the image carries is written back as it is:** its cICP (refused when its matrix is not 0, as the decoder
          now drops one), its profile (its name held to the PNG Third Edition's 1 to 79 printable Latin-1 characters with
          no leading, trailing or double space, where libpng's writer rewrites a bad name; the profile held to the
          decoder's libpng checks, an RGB profile on colour and a grey one on grey, on the colour type written), its
          rendering intent as `sRGB`, its Exif (refused without its byte-order mark), and its mastering display and
          light levels.
        - **Where nothing carried gives the colour space, it is written:** sRGB as `sRGB`, with the gAMA of 45455 and the
          cHRM of BT.709 the Third Edition recommends beside it (§ 11.3.2.5, Table 17, and libpng's
          `png_set_sRGB_gAMA_and_cHRM`); another space cICP names as a `cICP`; a space a gAMA and cHRM gave as those, with
          their values; nothing for `Unspecified`.
        - **The check is the decoder's own precedence:** the encoder fills the same record of chunks the decoder fills
          and asks the decoder's `spaceOf` what it gives (`image::png::detail`). A colour space the chunks cannot give
          back is refused: an ICC colour space without a profile, sRGB beside a profile or a cICP that names another
          space, sRGB's curve with no primaries, a gamma of 0, custom primaries without chromaticities.
     4. **`tIME` and text are never written,** since `Image` has no text yet.
     5. **IDAT chunks of 65,536 bytes, the last no longer.** libpng writes 8,192 (its `PNG_ZBUF_SIZE`), the png crate one
        chunk up to 2³¹ − 1, and Pillow max(65,536, 4 × width). A fixed size keeps a later streaming encode byte for byte
        the same, holding 64 KiB rather than the whole stream, at 12 bytes in 64 KiB.
     6. **`Adaptive` is libpng 1.6.50's `png_write_find_filter`:** each filtered byte read as a signed number, its size
        summed; None, Sub, Up, Average and Paeth tried in that order, the earlier kept on a tie; an image one row high
        allowed only None and Sub, and one a column wide only None and Up (`png_write_start_row`). The sums are 64-bit, so
        libpng's 32-bit guard, which keeps only one filter past 33 MB a row, is not copied, and the bytes stay the same on
        every target. Held to libpng's choice on every fixture.
5. **Decided on 2026-11-14: PNG is decoded and encoded by kama on every leg, and the browser's own decoders serve the lossy
   formats on the web** (question 1). The owner first said "I think your recommendation is likely good so far". The
   owner then asked four things, each answered the same day, and confirmed: "sounds good to me".
   - **PNG, on every leg:** kama's codec decodes and encodes.
     - Every browser decodes an 8-bit PNG exactly through a GPU copy, but none keeps 16 bits, and Chromium and Firefox
       turn 16 into 8 differently.
     - Firefox and Chromium accept files libpng refuses.
     - The browsers' encoders give different bytes and lose straight alpha.
   - **JPEG, WebP and AVIF on the web:** the browser's own decoder, faster and smaller there. A lossy format has no one
     exact answer to keep.
     - Natively, kama's or a vendored decoder.
     - Which backs a format on each leg is chosen inside the package by target (`@compileFor(ARCH_WASM32)`), behind
       one API.
     - The details are decided at those rows (IMG-4, IMG-8, IMG-9).
   - **The switches are imports and targets, never a program's flag:**
     - A format a program does not import costs it nothing.
     - No flag turns a PNG decode over to the browser, since that would quietly change what a decode means: 16 bits
       lost, different pixels in Chromium and in Firefox, and broken files accepted.
   - **A browser decode is a request, checked once a frame where a program loads its assets:** one acquire load, 1 ns
     natively and 0.6 ns on wasm (`.scratch/img-probe-poll/`). It is not a callback into kama, which `@kama/gpu`'s rule
     forbids. kama on the web has no way to wait on a promise, and a frame should not wait on a decode anyway.
   - **Not this package's:** a large 8-bit texture on the web is fastest when the browser decodes it straight onto the
     GPU (`copyExternalImageToTexture`, exact for every 8-bit file measured). That is `@kama/graphics`' texture loader's
     to weigh at its GFX-2, since this package names no GPU.
   - **Why:** RESEARCH § 1. kama's PNG decode on the web is slower than the browser's: 295 ms at kama's `-Oz`, or 84 ms
     at `-O3`, against about 30 ms on a 2048² texture. Most of that gap is KIMG-1, kama's KR-332.
6. **Decided on 2026-12-20: a header read gives one `ImageInfo` for every format, built from each format's own header,
   and PNG's decode reads its header through it** (IMG-14's two questions). The owner: "ImageInfo over format headers
   (Recommended)", after asking "is option 1 the production answer? what do peers do?", and "Yes, one parse
   (Recommended)".
   - **`ImageInfo`, one value for every format:**
     - its format, an `ImageFormat`, `@nonExhaustive`: PNG, JPEG, WebP and KTX2 now;
     - its width and height;
     - the channels and the bits a channel the file stores, and whether it has alpha;
     - its `ColorSpace` (decision 1's), unspecified where the file says nothing, never assumed sRGB as glTF-Validator
       assumes it;
     - whether its pixels are square, and how many frames it has.
   - **One read for any format:** `readHeader(bytes:)` tells the format by its signature and reads that format's
     header, no pixels decoded. It is in a module of its own, so a program that reads headers imports no decoder. A
     header cut short, broken or of a format it does not know is an `ImageError` naming the byte (decision 2).
   - **Each format's own header type beneath it:** a format module keeps its header as it reads it, and `ImageInfo` is
     built from that. PNG's is IHDR and the chunks before the first IDAT, `pHYs` and `acTL` among them, which the
     decode does not read today. KTX2's own, `vkFormat`, its levels and its supercompression, comes with IMG-5; the
     owner moved it to KTX2's header read on 2026-12-21, below. A program that needs a format's own facts asks that
     format's module.
   - **PNG's decode reads its header through the header read:** one parse to the first IDAT, and the decode goes on from
     where it stopped. The facts and the decoded image cannot disagree, and the header read is as strict as the decode
     by construction. The decode is held to its pixels through the change by its PngSuite cases against libpng's and
     the flip-and-cut sweep.
   - **Why:** every library that reads several formats gives one shared facts type and keeps a format's own facts on
     that format's type, which its decode reads through: Skia's `SkCodec` and `SkEncodedInfo`, image-rs' `ImageDecoder`
     over the `png` crate's `Info`, Wuffs' `image_config`, stb_image's `stbi_info`, and libpng's `png_read_info` before
     every decode (RESEARCH § 6).
   - **Settled while building it, under the owner's word above:**
     - **PNG's header read holds libpng's chunk rules** for the two chunks it adds: `pHYs` 9 bytes and `acTL` 8, each
       before the first IDAT and once (pngrutil.c's chunk table, `CDpHYs` and `CDacTL`), and `acTL` with at least one
       frame. A palette image with no PLTE is refused at its first IDAT's type, before that chunk's CRC, as
       `png_read_info` refuses it.
     - **`ImageInfo` counts channels as glTF-Validator's ImageInfo does:** a `tRNS`'s alpha is a channel, a palette's
       entries are colour, and a palette's bits are its index's, IHDR's depth.
     - **JPEG's header read follows libjpeg-turbo as PNG's follows libpng** (`a09e1684e4`): it reads to the frame
       header (SOF), refuses what `read_markers`, `get_sof` and `initial_setup` refuse up to there, passes over tables by
       their length, and takes a JFIF's density and an ICC profile's presence as `examine_app0` and
       `jpeg_read_icc_profile` do. Stricter in three places, each with a reason: a byte that is no marker's before a
       marker and a segment's length below 2, which libjpeg-turbo warns of and reads past and glTF-Validator refuses
       (its own `invalid_image_data.jpg` is the first); and 2 or 5 to 10 components, which libjpeg-turbo reads with
       no colour model and stb_image refuses. A JPEG of four components, CMYK or YCCK, is 3 channels of colour, as
       stb_image's `stbi_info` counts it, and `JpegHeader.components()` says 4; glTF-Validator refuses it as invalid
       data, which `@kama/graphics` follows from that fact. A JFIF density whose two values differ makes the pixels not
       square, which glTF-Validator does not read.
     - **WebP's header read follows libwebp's demuxer** (`8d94efee91`, `src/demux/demux.c`), which Chrome and Firefox
       both read WebP through (`WebPDemuxPartial` in blink's `webp_image_decoder.cc` at `e53da48072` and in Gecko's
       `nsWebPDecoder.cpp` at `566fc83f68`), and reads each frame's bitstream header as the demuxer has `WebPGetFeatures`
       read it (`VP8GetInfo`, `VP8LGetInfo`). Where libwebp's readers differ, it takes the stricter, each with a reason:
       - **a `VP8X` of any size but 10 is refused,** as `WebPGetFeatures` and `WebPDecode` refuse it, where the demuxer
         reads past a longer one; Chrome runs `WebPGetFeatures` over a still image with no alpha, so it refuses one;
       - **the `VP8X` flags' reserved bits `0x01`, `0x40` and `0x80` are refused,** as the demuxer refuses them
         (`IsValidExtendedFormat`), where RFC 9649 § 2.7 says "Readers MUST ignore this field": a file the browsers
         refuse is no file a glTF on the web can show.
     - **WebP's facts are the demuxer's, as the browsers read them:** its alpha is the demuxer's `ALPHA_FLAG`, an
       extended file's flag whatever its `ALPH` chunks, and a simple file's lossless bit, which an `ALPH` chunk after the
       image drops; both browsers take alpha from that flag. Where the alpha flag is clear, the demuxer drops an `ALPH`
       chunk and `WebPGetFeatures` counts it; the demuxer's is taken. An ICC profile is the ICC flag and the first
       `ICCP` chunk holding some profile, as Chrome and Firefox fetch it (`WebPDemuxGetChunk(…, "ICCP", 1, …)`), Firefox
       ignoring the flag where there is no chunk.
     - **A WebP with no `ICCP` chunk has an unspecified colour space,** as this decision has every format's where the
       file says nothing. RFC 9649 § 2.7.1.4 says "If this chunk is not present, sRGB SHOULD be assumed", as
       glTF-Validator assumes it; a renderer that follows the RFC reads unspecified as sRGB itself.
   - **Decided on 2026-12-21: KTX2's header read refuses what libktx refuses, and holds a KTX2's own facts now** (the
     owner: "libktx's (Recommended)" and "Hold them now (Recommended)", asked with the readers read at source):
     - **Its refusals are libktx's** before the pixels: `ktxCheckHeader2_` and
       `ktxTexture2_constructFromStreamAndHeader` (KTX-Software `7078dfd`, `lib/src/checkheader.c` and
       `lib/src/texture2.c`), Khronos' reference loader, which Godot 4 reads KTX through (`modules/ktx`, `1c20993`).
       PNG's read follows libpng, JPEG's libjpeg-turbo and WebP's libwebp's demuxer in the same way.
     - **`Ktx2Header` holds what the read checks:**
       - `vkFormat`;
       - the size, with depth;
       - layers, faces and levels;
       - the supercompression scheme;
       - the DFD's colour model;
       - an animation's `KTXanimData`.

       `@kama/graphics`' `KHR_texture_basisu` rules read these, as libktx's own glTF check
       (`KTX_TEXTURE_CREATE_CHECK_GLTF_BASISU_BIT`) does. IMG-5 adds the level data and transcoding.
     - **Rejected:**
       - every rule the KTX 2.0 specification states, as `ktx validate` checks them: that refuses files every engine
         loads, and it is a validator's work, closer to the loader's rules;
       - bounds alone, as ktx-parse (three.js) and the `ktx2` crate (Bevy) check them: a broken header would be left
         for the transcoder or the GPU to meet;
       - Basis Universal's `ktx2_transcoder::init` (three.js' path for a Basis file), which refuses every format but
         Basis and ASTC;
       - only `ImageInfo`'s facts until IMG-5, which would leave the loader's `KHR_texture_basisu` rules waiting.
     - **Settled while building it, under the owner's word above:**
       - **It is held to libktx itself:** `tools/reference/ktx2.sh` builds `expected-ktx2.c` on libktx and records its
         answer for 32 files `ktx create` wrote (`ktx2-real.sh`) and 191 crafted field by field (`craft-ktx2.mjs`),
         each keeping or breaking one of libktx's rules; the read must give libktx's facts or a refusal of the kind
         libktx's error names, but in the five places below. libktx's vkFormat lists are taken from its own compiled
         functions, and the read is held to libktx on 306 `vkFormat`s, each its `vkformat_enum.h` names, each from 0
         to 200 and ten others, each written into an sRGB file and a linear one: 612 answers, 353 read, 207 a data
         error and 52 not supported.
       - **Stricter than libktx in five places, each where libktx reads other bytes than the file names, or has no
         single answer:**
         - **S1, the DFD straight after the level index,** where the specification puts it: libktx reads the DFD from
           there whatever its offset says, so it reads a file whose offset names other bytes;
         - **S2, every level within the levels' span,** from the smallest level's offset to level 0's end: libktx's
           check rebases by the smallest's offset with unsigned arithmetic, which wraps around, so it reads levels
           largest first with a gap between them and refuses them touching;
         - **S3, a descriptor block's size a multiple of 4,** as the specification requires: libktx's walk subtracts a
           block's size but steps by its whole words, so for any other size it reads the next block's size from inside
           a block;
         - **S4, a basic block of at least 24 bytes before its samples are counted:** libktx's count of them wraps
           around below 24, and `interpretDFD` then reads past the DFD for an uncompressed model, so its answer is
           whatever lies there; every other path libktx takes refuses such a block as data error anyway;
         - **S5, `KTXorientation` and `KTXanimData` each given once,** as the specification requires ("Keys must not
           appear more than once"): libktx keeps every entry in a hash table, and which one it finds depends on the
           table's state. Measured on crafted files: of two entries it finds the second, either way round; of 9 to 13 with
           only the first valid, it finds the first of 10, and another of 9, 11, 12 or 13.
       - **A KTX 1 file is `Unsupported` at byte 5,** where its identifier first differs: libktx reads KTX 1, and this
         package does not. A file whose first bytes are not KTX2's is `Signature` at the first that differs, even one
         shorter than the identifier, which libktx, reading 12 bytes first, calls cut short.
       - **A width, height, depth or layer count past the target's `isize` is `Limit`,** at its field: KTX2's are 32-bit
         unsigned, and `isize` is 32-bit on wasm32. Natively none is refused.
       - **Its facts:**
         - `Ktx2Header` gives the header's values as stored (a height of 0 for a 1D texture, levels 0 for generated
           ones) and the DFD's model, primaries and transfer as their codes, the file's own numbers; `colorSpace()` and
           `info()` are the typed view;
         - colour: BT.709, BT.2020 and Display P3, and linear, sRGB, PQ and HLG, each where the DFD names it, as
           three.js' `parseColorSpace` maps BT.709 and Display P3 with sRGB and linear and gives no colour space for
           the rest; `ColorSpace` holds BT.2020, PQ and HLG, so they are kept;
         - channels and bits: ETC1S and UASTC as glTF-Transform's `getChannels` counts them; an uncompressed format
           by the channel ids its samples name, where `getChannels` counts samples, so E5B9G9R9's six samples are 3
           channels and a 64-bit channel's two samples one, at most 4, its bits the widest channel's, a channel's
           samples one after another adding up (E5B9G9R9's 14); a block format, which `getChannels` throws on, by its
           model and the Khronos Data Format specification's channel ids (BC1A's channel 1, ETC2's and EAC's, ASTC's
           RGB, UASTC's RGBA), at 16 bits for BC6H, a float ASTC and UASTC HDR and 11 for EAC;
         - an animation's layers are its frames (the specification's § Animation Sequence), and the size is a level 0
           image's, 1 high for a 1D texture where `KTX2ImageUtils.getSize` gives 0.
   - **Rejected:**
     - `ImageInfo` alone, which would grow every format's own facts as optional fields;
     - a header type for each format and no shared one, four types for a caller that wants a size;
     - the facts as a decoded image's `PixelFormat`, which a JPEG's or a KTX2's header cannot say;
     - a header reader beside PNG's decode, sharing its colour code or not: two parsers of the same chunks, whose
       refusals could drift apart.
7. **Decided on 2026-12-22: JPEG is decoded natively by a decoder written in kama, held byte for byte to
   libjpeg-turbo at the browsers' settings** (IMG-4's question, asked as `@kama/graphics`' GFX-2 reached its decode).
   The owner: "Written in kama (Recommended)". The record, with the peers read at source, is kyoten's rendering.md
   § Decided, 2026-12-22.
   - **Natively, kama's own decoder,** memory-safe as PNG's, under decision 2: strict, within `DecodeLimits`, never
     ending the program.
   - **Its pixels are libjpeg-turbo's RGB output at the settings Chrome and Firefox both set:** `JDCT_ISLOW`, fancy
     upsampling and block smoothing (Chromium's `jpeg_image_decoder.cc:552-555`, Firefox's `nsJPEGDecoder.cpp:474-478`),
     so the native leg draws a JPEG as those browsers do. The tests hold it to libjpeg-turbo itself, as PNG's are held
     to libpng and KTX2's header to libktx. Wuffs' `std/jpeg` (Apache-2.0 OR MIT), which matches libjpeg-turbo byte
     for byte on valid files, is a reference to read.
   - **On the web, the browser's decoder** (decision 5), unchanged.
   - **What libjpeg-turbo reads and the browsers' JPEGs rarely hold** (arithmetic coding, 12-bit, lossless) is asked
     when the row reaches it.
   - **Rejected:** libjpeg-turbo vendored (five CVEs in its decoding path since 2020, two rated high, its SIMD built
     only by NASM); Wuffs vendored (its JPEG only in v0.4's alpha, shipped by no one found); stb_image ("If security is
     a priority, consider using Wuffs instead").
8. **Decided on 2026-12-22: Basis Universal's own transcoder is vendored, with its Zstandard decoder, and built on
   every leg** (IMG-5's question). The owner: "if option 1 is the production best answer yes"; it is what three.js,
   Godot and Filament ship. The record is kyoten's rendering.md § Decided, 2026-12-22.
   - **The transcoder:** Basis Universal at `c9891ef` (since 2026-12-27 `6d1d5f2`, decision 11), tag `v2_50_final_snapshot`, Apache-2.0, its NOTICE carried in
     `THIRD-PARTY-NOTICES.md`; C++17, no exceptions, RTTI or threads; built natively and for wasm, as `@kama/jolt`
     builds Jolt. v3.0 is a decision of its own once it ships.
   - **Zstandard:** its bundled `zstddeclib.c` (zstd 1.5.7), taken under BSD-3, since no browser decodes Zstandard.
   - **The targets WebGPU has no feature for,** PVRTC, ATC and FXT1, are compiled out (`BASISD_SUPPORT_*`).
   - **The container is this package's:** IMG-14's `Ktx2Header` reads it, and a KTX2 of a plain format, which the
     transcoder refuses, is read here too.
   - **Never ending the program:** every size the transcoder would allocate for is held to `DecodeLimits` from the
     header first, since a failed allocation inside it calls `std::terminate()` (`containers_impl.h:38`).
   - **A program that imports no KTX2 pays nothing for it** (decision 3). Its web size is measured when it is built.
   - **Rejected:** libktx (its reader links Basis Universal's encoder, astcenc and a v2.1 fork, and with ETC unpack an
     Ericsson file under a non-open licence); a transcoder written in kama (about 17,000 to 20,000 lines of bit-exact
     C++ to port and a Zstandard decoder, before v3.0 moves it again).
9. **Decided on 2026-12-25: IMG-4's three questions, what the decoder reads, a damaged file and the shape of a
   decode** (asked as the row started, the peers read at source first; the record is kyoten's rendering.md § Decided,
   2026-12-25, the entry on JPEG's questions).
   - **glTF's JPEGs now, the browsers' rest as IMG-15** (the owner: "glTF's set now, rest later (Recommended)").
     This row decodes SOF0, SOF1 and SOF2 at 8 bits, of one component or three: every JPEG glTF 2.0 allows (its
     § 3.9.3.3, "JPEG images MUST NOT contain any start-of-frame markers other than SOF0, SOF1, or SOF2", "one or three
     image components with 8 bits per component"), and each of the 298 JPEG textures of glTF-Sample-Assets (158
     baseline, 140 progressive). CMYK and YCCK, and lossless at 2 to 8 bits, which Chromium and Firefox both draw, are
     IMG-15, so the native leg reaches what the web draws. Arithmetic coding and 12-bit files are refused on every leg,
     as both browsers refuse them: arithmetic decoding is compiled out of Chromium's libjpeg-turbo 3.1.0 and
     Firefox's 3.1.4.1 (each one's `jconfig.h`, `D_ARITH_CODING_SUPPORTED` undefined), and their 8-bit API refuses a
     lossy file of another precision (`jdapistd.c:344-345`, `JERR_BAD_PRECISION`).
   - **A damaged file is refused, as a PNG is** (the owner: "Refuse, as PNG (Recommended)"; decision 2). What
     libjpeg-turbo warns on and reads past, a bad Huffman code, a scan's data cut short or junk before a marker
     (`jerror.h`'s `JWRN_HUFF_BAD_CODE`, `JWRN_HIT_MARKER`, `JWRN_EXTRANEOUS_DATA`), is refused, naming what failed and
     at which byte; `partial: true` gives libjpeg-turbo's picture of a file that ends early, byte for byte. The web
     draws a damaged scan, since the browser's decode cannot be told to refuse it: a departure on damaged files alone,
     and not one of the 315 JPEGs of the sample models on disk draws a warning from libjpeg-turbo 3.1.4.1.
   - **A decode is one request on every leg** (the owner: "One request, every leg (Recommended)"; decision 5's "a
     request, checked once a frame"). A program asks, then checks once a frame; natively the request is answered at the
     first check. The native decoder is built first behind it, then the browser's path; until it is, a JPEG map on the
     web stays undrawn, in `@kama/graphics`' `notDrawn()`, as it is now. Bevy's asset loaders are asynchronous on every
     platform, three.js waits on the browser's promise, and Godot decodes synchronously everywhere, its web build
     libjpeg-turbo compiled in.
   - **Settled with them, as decisions 1 and 7 and glTF already say:** an embedded ICC profile and Exif data are kept
     as their bytes and never applied (decision 1), as glTF requires ("If present, they MUST be ignored", and Exif
     "SHOULD be ignored"), and the web asks the browser for the same when its path is built; the tests are held to
     libjpeg-turbo 3.2.2, built without SIMD, since 3.1.0 (Chromium's, `20ade4d`), 3.1.4.1 (Firefox's) and 3.2.2 gave
     the same bytes on each of 319 files, and its own tests expect the integer path's output alike with SIMD and without
     (`CMakeLists.txt:1080-1083`, only the floating-point DCT's results differing); and `DecodeLimits`' 512 MiB is not
     raised, the largest JPEG of the sample models being 4096 by 4096.
   - **Settled while building step 2, the same day, under the owner's three answers:**
     - **The request is `image::DecodeRequest`, polled as `@kama/gpu`'s requests are:** `poll()` gives `Pending`,
       `Ready(image)` once, or `Failed(error)` at that poll and every one after, and a poll after `Ready` is `Failed`
       with a new kind, `Taken`, as `AdapterRequest.poll` gives `GpuError::Taken`. A format's module makes one
       (`image::jpeg::request(bytes:, options:)`), reading the bytes only then.
     - **On the web it is refused as `Unsupported` until step 9,** and the native decoder is out of a web build by
       `@compileFor`, so it adds nothing to one: the native tests program holds its symbols, the wasm one none.
     - **A file that defines no Huffman table in slot 0 or 1 decodes with the standard's** (K.3), as libjpeg-turbo's
       `jinit_huff_decoder` installs them for a Motion-JPEG frame (`jdhuff.c:819-823`), held by a fixture derived from
       one by taking its DHTs out (`tools/reference/derive-jpeg.mjs`).
     - **The IDCT's arithmetic is libjpeg-turbo's on a 64-bit host:** JLONG is 64 bits and its `int`s are kept to their
       low 32, so a damaged file's out-of-range coefficient gives libjpeg-turbo's sample and never traps; `MULTIPLIER`
       is `int`, as libjpeg-turbo builds without SIMD (`jmorecfg.h:371-377`).
     - **Step 3's colour model is default_decompress_parms' guess** (`jdapimin.c:139-194`), each branch held by a
       fixture whose markers `derive-jpeg.mjs` edits, so each reads wrong under any other guess; an Adobe transform
       past 1 on three components, which libjpeg-turbo warns of and reads as YCbCr (`JWRN_ADOBE_XFORM`), is refused,
       for step 7 to settle with the three below.
     - **Step 4's upsampling is jinit_upsampler's choice** (`jdsample.c`): fancy at h2v1 and h2v2 only for a
       component more than 2 samples across, h1v2 fancy at any width, any other whole factor by repeating, and a
       fractional one refused (`JERR_FRACT_SAMPLE_NOTIMPL`). Each fancy method's edge columns are its general case with
       the neighbour past the edge clamped, and its rows above the first and below the last the first and the last
       (`jdmainct.c`'s `make_funny_pointers` and `set_bottom_pointers`), the last being the component's downsampled
       height's, never the blocks' padding. Held by a fixture for each method, two 4 samples wide among them, and one
       whose luma is the component upsampled.
     - **Step 5's restart is process_restart's** (`jdhuff.c:512-542`, `jdmarker.c:1138-1164`): before each MCU once
       an interval's are read, never after the scan's last, the bits left thrown away, the RSTn due read past with any
       fill bytes before it (a fixture with two before each, derived by `derive-jpeg.mjs`), n counting 0 to 7 from the
       scan's start, and every DC prediction 0. SOF1's 16-bit tables were step 2's, held at 4:2:0 by its fixture.
       Another marker and the file's end are refused, where libjpeg-turbo warns (`JWRN_MUST_RESYNC`) and reads on,
       which step 7 holds with its fixtures, as it does step 2's bad code and data cut short. A whole byte left before
       the marker was refused too until 2026-12-26, when the owner decided it is read past (below).
     - **Step 6 is jdphuff.c, jdcoefct.c and jdinput.c's:** a file is of several scans where it is progressive or its
       first scan holds some of its components alone (`initial_setup`'s `has_multiple_scans`), and holds every
       component's coefficients to its last scan, every block an interleaved scan codes, past the image's edge too,
       stored. A sequential scan writes a block's DC coefficient and each AC coefficient not 0 into what the scans
       before left, as `decode_mcu_slow` writes into the whole-image buffer. Each component's quantization table is
       latched at its first scan, held by two fixtures `derive-jpeg.mjs` gives a DQT after the first scan. The standard
       Huffman tables are a sequential file's alone, as `jinit_phuff_decoder` installs none. Block smoothing is
       `smoothing_ok` and `decompress_smooth_data` term for term, each estimate's terms, gate and multiplier compared
       with the C by script, and its quirk kept: an iMCU row's block rows are counted from that row's own count, so in
       the last, where it has fewer real rows, the rows above it takes stop short, held at 4:2:0 on a 33 by 20 image
       whose luma's last iMCU row has one real block row, its padded row's DC read from the interleaved DC scan's
       dummy blocks. Within one `start_pass`, a table libjpeg-turbo refuses is refused before a warning it reads past
       (`JWRN_NOT_SEQUENTIAL`, `JWRN_BOGUS_PROGRESSION`), since it reads on past the warning and refuses the table.
     - **For step 7 to settle, each with its fixture:** a sequential scan whose Ss, Se, Ah and Al are not 0, 63, 0 and
       0, where libjpeg-turbo warns and decodes it the same ("there are some baseline files out there with all zeroes
       in these bytes", `jdhuff.c:86-92`), and bytes after a scan's last block and before its marker, where
       libjpeg-turbo passes over those its bit buffer had read and warns of the rest (`jdmarker.c:925-927`,
       `JWRN_EXTRANEOUS_DATA`), each read past since the owner's answer of 2026-12-26 (below); and libjpeg-turbo's fast path reads a bad Huffman code as 0
       with no warning (`jdhuff.h:240-241`, taken while a block's worth of bytes is buffered, `jdhuff.c:783-785`),
       where the decoder refuses it, so the reference must find a bad code itself before it can hold such a file; a
       progression libjpeg-turbo warns of (`JWRN_BOGUS_PROGRESSION`), refused; a progressive file that defines no
       Huffman table, refused as libjpeg-turbo refuses it, each held since 2026-12-26 with an Adobe transform past 1
       and any scan's table the file does not define; an end-of-band run past a restart marker, which cjpeg never
       writes and `process_restart` ends; a band's first AC scan sent twice, which cjpeg refuses to write and
       libjpeg-turbo reads with no warning, its first scan's odd coefficients then left for a refinement to find their
       bit at Al set (`decode_mcu_AC_refine`'s "do nothing if already set it"), these two held since 2026-12-26 on
       scans derive-jpeg writes whole, the refinement too, each band first sent at Al 0, as a second send with no
       warning needs (its Ah 0 the Al the first left, `jdphuff.c:138-141`); and for `partial`, the coefficient bits of the scan before the one cut short,
       which `decompress_smooth_data` smooths that scan's rows with (`prev_coef_bits_latch`).
   - **Decided on 2026-12-26, as step 7 started: the byte a damaged file's refusal names** (the owner: "The segment
     holding it (Recommended)"; the record is kyoten's rendering.md § Decided, 2026-12-26). A fault inside a scan's
     coded data, a bad Huffman code among them, is named at the first byte of the entropy-coded segment that holds it,
     the byte after the scan's header or after the restart marker before it, as the PNG decoder names the IDAT chunk:
     the unit a reader can resynchronise at. A fault at a marker or at the file's end is named at its own byte: the
     marker that cuts a scan short, the first byte of junk before a marker, a restart marker out of turn, the file's
     length. The reference feeds libjpeg-turbo a byte at a time, so it never takes its fast path
     (`jdhuff.c:783-785`) and warns of every bad code, its read position inside the segment, since its bit reader
     never reads past a marker (`jdhuff.c:301`). libjpeg-turbo, stb_image, zune-jpeg and wuffs each name a bad code by
     its kind alone.
   - **Decided on 2026-12-26, as step 7b started: what libjpeg-turbo warns of with the picture whole is read past**
     (the owner: "Read past (Recommended)" and "Read as 0,63,0,0 (Recommended)"; the record is kyoten's rendering.md §
     Decided, 2026-12-26, the entry on step 7b's questions).
     - **Bytes after a segment's coded data, before a restart marker or before the marker that ends a scan, are read
       past,** as libjpeg-turbo, zune-jpeg, wuffs and both browsers read them past. A real camera writes them: the XNO
       P10 puts 1 to 15 bytes of `0x55` before 28 of a photo's 29 restart markers (zune-image #261, GNOME glycin #140).
       Whether libjpeg-turbo warns depends on its bit buffer: of that photo's 28 it warns of 24, and counts 4 with no
       warning, adding them to the next warning (`jdhuff.c:519`, `jdmarker.c:925-927, 1142-1145`). It reads 57 bits
       ahead on a 64-bit host and 25 on a 32-bit one (`jdhuff.h:80-93`, `jdhuff.c:282`). So its warning cannot be the
       rule, and the bytes carry nothing.
     - **A sequential scan's Ss, Se, Ah and Al are read as 0, 63, 0 and 0 whatever they hold,** as libjpeg-turbo
       (`jdhuff.c:86-92`, its warning cited in 151 GitHub issues) and wuffs (`decode_jpeg.wuffs:1530-1538`) read them.
     - Each replaces a refusal settled before: step 5's whole byte left before a restart marker, and the first item
       above for step 7 to settle. Junk between two of a file's segments is still refused at its first byte, and the
       rest of what this decision refuses still is. A bogus progression, for one, is real damage: mozjpeg #211's files
       make "DC ... look glitchy".
   - **Decided on 2026-12-26, as step 7c started: a cut between two scans, and what `isPartial()` says** (the owner:
     "Scans before the cut (Recommended)" and "True if anything is missing (Recommended)"; the record is kyoten's
     rendering.md § Decided, 2026-12-26).
     - **With `partial`, a file that ends inside a segment between two scans gives the picture of the scans before it,**
       the unfinished segment not read, held to libjpeg-turbo on the file ended at that segment's 0xFF. libjpeg-turbo's
       stock sources put a fake EOI at the file's end and its marker reader takes those bytes as the segment's own, so
       it usually refuses the file; Chromium, Firefox, wuffs and zune-jpeg give the scans they have. A file that ends
       before its first scan's header is whole is refused, as a PNG that ends before any image data.
     - **`Image.isPartial()` is true where any of the picture is missing:** a scan cut short, a component never sent,
       or a progressive file's coefficients not all known in full. It is false where the end marker alone is lost, as
       a PNG's is where `IEND` alone is.
   - **Settled while building step 7e, the same day, by holding every single-bit flip of every fixture to
     libjpeg-turbo:**
     - **The reference is built without arithmetic coding,** as Chromium and Firefox build theirs, so a DAC segment is
       passed over by its length whatever it holds (`jdmarker.c:432`), where a build with it refuses a bad one. No
       fixture's row changed.
     - **A JFIF APP0 of a major version other than 1 is read as any** (`JWRN_JFIF_MAJOR`), the picture whole.
     - **A marker that cuts a scan short or is out of turn is named at its own 0xFF,** the last where fill bytes stand
       before it, as the markers between segments already were.
     - **Bytes after a restart marker past a scan's last MCU are refused as junk between two segments is,** at their
       first. libjpeg-turbo warns of them alone (`JWRN_EXTRANEOUS_DATA`) and reads on; stb_image refuses them. A scan that holds more restart intervals than its frame has them, and so does a
       table whose marker was damaged into a restart marker, where reading on loses the table with no other warning. A
       restart marker alone there is passed over. The owner decided on it as step 9 started (below).
   - **Decided on 2026-12-26, as step 9, the web's decode, started** (the record, with the browsers and the peers read at
     source, is kyoten's rendering.md § Decided, 2026-12-26, the entry on a JPEG on the web):
     - **The pixels come back through a `VideoFrame` alone** (the owner: "VideoFrame only (Recommended)"):
       `createImageBitmap`, `new VideoFrame(bitmap)`, `copyTo`. A 2D canvas' `getImageData` is altered against
       fingerprinting in Brave, and in Firefox's and Safari's private windows. Where a page has no `VideoFrame`, the
       request is `Unsupported`.
     - **kama checks the file before the browser is asked** (the owner: "kama checks first (Recommended)"): its markers,
       tables and scan headers, by the native decoder's own code, to its end marker. A cut or malformed file is refused
       as natively, at the same byte; a bad code inside a scan's data is the browser's. With `partial` the browser is
       given the file with its end marker added, and `isPartial()` is true wherever the end was missing.
     - **With `partial`, a cut file's picture on the web is the browser's** (the owner: "Browser's picture
       (Recommended)", once measured): every pixel outside the MCU the file breaks off in is libjpeg-turbo's, and that
       MCU's may differ, since the browsers' assembly overflows on its garbage where the C the reference is built from
       does not. A cut file the browser refuses, as Chrome does a sequential one of several scans, is `Truncated` at
       the file's length. No decoder of kama's goes to a page.
     - **Bytes after a restart marker past a scan's last MCU are read past in a file of one scan, and refused in a file of
       several** (the owner: "Read past if one scan (Recommended)"), where they may be a table whose marker was damaged.
     - **The browser legs run on Linux's runner** (the owner: "Linux for this package (Recommended)"), as they need no
       WebGPU (kyoten's web-and-native.md § Decided, 2026-12-08, question 14's exception).
     - **Settled with them:** the browser is given the file without its Exif, its ICC profile or any other segment its
       decode does not read, since no option keeps every browser from applying an orientation.
10. **Decided on 2026-12-27: a decode runs on threads the program hands in, and this package starts none** (IMG-16; the
    owner: "yes build it that way"; the record, with what was measured and the peers read at source, is kyoten's
    frame-phases.md question 11).
    - **Why not kama's job pool:** all it runs ends at its `scope`'s brace, and a long decode on it holds the workers a
      program's own parallel work waits for: a 1.2 ms phase took 5.7 ms beside one.
    - **Why not threads of this package's own:** each package's would be sized as if it were the only one.
    - **Settled in the building:** a contract, `Workers`, handed in as a `Shared` and held by the request until it is
      answered; the two halves share one answer behind a `Locked`, so a request dropped gives up a decode not yet begun,
      as it gives up the browser's picture on the web; and a PNG's decode has the same `requestOn`, since a program that
      hands workers to a loader means all of its images.
    - **A stopgap in one part, and not here:** once kama has a job that outlives its `scope` (KR-3's step 4, KR-320), a
      program's `Workers` runs on that.
11. **Decided on 2026-12-27: a KTX2 decodes to a type of its own, and IMG-5 reads glTF's two kinds** (the record, with
    the peers read at source, is kyoten's rendering.md § Decided, 2026-12-27).
    - **`TextureData`** (the owner: "Its own type (Recommended)"): a GPU format, a size with depth, layers and faces, and
      each level's bytes. `Image` stays pixels, so nothing that reads, converts or encodes pixels can be handed blocks.
    - **ETC1S and UASTC, flat 2D** (the owner: "glTF's now, rest a row (Recommended)"). Cube maps, arrays, 3D textures and
      formats stored as they are become IMG-17. It narrows decision 8, which had plain formats read by this row.
    - **Basis Universal's pin is `6d1d5f2`,** not decision 8's `c9891ef`, which can read past a table's end on a crafted
      ETC1S file.
    - **Settled with them:** the format a file becomes. UASTC is ASTC 4x4, else BC7; ETC1S is ETC2, else BC7, as Khronos'
      KTX Developer Guide and three.js rank them; RGBA8 for a device with neither, and for a side that is not a multiple
      of 4. WebGPU guarantees BC, or both ETC2 and ASTC, so nothing weaker is ever needed.
12. **Decided on 2026-12-27: on the web a KTX2 is transcoded in a Web Worker** (the owner: "A Web Worker (Recommended)";
    the record, with what each way costs, measured, is kyoten's rendering.md § Decided, 2026-12-27).
    - **So this package starts a worker on the web,** where decision 10 has it start no thread. Natively that stands: a
      KTX2 is transcoded on workers the program hands in, or on the thread that asks.
    - **The worker runs the page's own wasm,** compiled again from the browser's cache, and calls the transcoder in it by
      itself, so nothing more is downloaded. At most two, made as they are needed and ended a second after the last texture.
    - **Where no worker starts** (a page whose security policy allows none from a `blob:`, and node), the thread that polls
      transcodes, one texture each turn of its event loop.
    - **Rejected: a piece each frame on the page,** since an ETC1S level cannot be split without rewriting the
      transcoder's loop, and a model's textures would take seconds to appear.
    - **Settled with it: the transcoder is one unit of this package's,** `csrc/basisseam.cpp`, which sets its switches,
      makes its prints nothing and includes its source. A program that imports no KTX2 then pays nothing, measured to the
      byte; its `stderr` alone had cost a PNG program 317 bytes. Five `#if` guards, kept as a patch
      beside the source, let its HDR and XUASTC halves be compiled out, which at this commit they cannot be, and take its first
      use on the web from 90 ms to 26.
    - **Built the same day,** decode, requests, jobs and the worker ([SPEC.md](SPEC.md) § KTX2's decode). What building it
      settled or found:
      - **A program that imports KTX2 and never asks for one holds no transcoder either.** `@kama/graphics`' cube, which has
        no KTX2, first grew by 46 KB after brotli: `js/ktx2seam.js` named the transcoder in its `__deps`, and emscripten
        keeps what a `__deps` names wherever the call is compiled, reached or not. The program now hands the page the
        transcoder's address (`csrc/ktx2seam.h`), and the worker finds it in its own table of functions, so the linker drops
        both together. `tests/unasked` is that program, held by the gate to the same one that imports none: 85,015 B of wasm
        apart before, 1,204 B since, `malloc` and `free`.
      - **kama plans, C++ transcodes** (`src/ktx2/detail/plan.kama`, `csrc/basisseam.h`). Every offset and size a file gives
        is checked in kama and handed over as numbers, so the C++ parses no header, on whichever thread it runs, and a
        page's worker needs nothing of kama's running in it.
      - **The patch has a sixth place.** The transcoder read UASTC's blocks through a pointer that must be a multiple of 4,
        and a program may hold a file anywhere, in a GLB say. Fuzzing found it, not the fixtures; each case now runs from
        an odd address too.
      - **`-ffp-contract=off`, in `kama.json`'s `cxxflags`, keeps BC7's bytes the same everywhere.** Its encoder does its
        arithmetic in floats, and clang on arm64 joins a multiply and an add into one instruction that rounds once, so
        ARM Macs' BC7 differed. CI's macOS leg found it, 11 cases, and holds it. An x86-64 build given `-mfma` and
        `-ffp-contract=on` fails the same 11 with the same bytes, so it can be looked into anywhere. The flag reaches every
        C++ file of a program, as `@kama/jolt`'s does, and no C; `reproducible-float` would reach the whole program and
        change its maths library, which a program that only reads a texture did not ask for.
      - **What it was fuzzed with:** libFuzzer over the seam and a copy of the plan, about 5 million files a minute under
        the address and undefined-behaviour sanitizers, with nothing found after that change; every flip of every fixture
        under the memory sanitizer; and the tests program under the address, undefined-behaviour and thread sanitizers.
      - **A window takes no argument in kama,** so a texture's levels are `bytes()` sliced by `levelStart` and `levelBytes`.

## Where the truth is

- **This repository's documents,** once the design pass writes them: `SPEC.md` is what the package is, `ROADMAP.md` the
  order of work, `KAMA_GAPS.md` what it hits in kama.
- **kyoten's decisions on it** are in `../kyoten/docs/design/rendering.md` § Decided (2026-11-14).
- **kyoten builds it, as `@kama/graphics`' first need**, and drives what production grade means for it, as for
  `@kama/gpu` and `@kama/window` (the owner, 2026-11-08: "The bar is production grade general solutions").

## Rules

- **Never edit `../kama` from here.** A compiler or std gap goes in [KAMA_GAPS.md](KAMA_GAPS.md), with a minimal repro
  and the kama version.
- **Name no engine.** Nothing here names kyoten or a game.
- **Verify, don't trust.** Compile the snippet, run it, read the emitted C. A doc is not evidence, including this one.
- **Test-driven** (the owner, 2026-11-08). A change starts with a test that fails without it, and a bug is fixed only
  after a test reproduces it. The suite passes before every commit.
- **Dependencies are injected** (the owner, 2026-11-08). Code takes what it depends on as a parameter or a contract,
  so a test hands it a fake.
- **Commit on `main`, and push only when the owner asks.**

## Build

    kama check kama.json
    tools/test.sh          # the gate: natively and on wasm under node, each debug and release, the sweep, and the
                           # page's cases in every browser present, debug and release

**Every leg runs a debug build and a release build** (kyoten's rendering.md § Decided, 2026-11-17, the owner's "(A) Debug
+ release"): a wasm release runs Closure over its JS since kama 0.9.966 (KR-289), and a program ships that build. The
wasm leg's release build is held to Closure (its JS names no `UTF8ToString`), and its encoded bytes to every other
leg's. Added in kyoten's thirty-second session: 1,401 cases on it, as on every leg; 2 of 2 mutations caught (the leg
built in debug, and Closure turned off in the tests' manifest).

**The browser legs decode JPEG on a page, and have its workers transcode KTX2,** which node cannot: `imagetests --page`,
its cases in `tests/src/page_web.kama`, and `--textures`, in `tests/src/texturepage_web.kama`, headless in each browser `tools/browsers.mjs` names, the pinned Chrome for Testing and Firefox
(`tools/fetch-browsers.sh`, `~/browsers`) and the ones installed. `KAMA_BROWSER` names one alone,
`KAMA_BROWSERS_INSTALLED=0` leaves the installed ones out, and `KAMA_BROWSER_LEGS=0` leaves every one out, the gate saying
so. With `KAMA_BROWSER_LEGS=1` a leg left out fails the gate. They need no GPU and no display. On CI they run on Linux's
runner alone (kyoten's web-and-native.md § Decided, 2026-12-26).

**Basis Universal is vendored by `tools/vendor-basisu.sh`,** never edited in place: `--check` fails where `third_party/`
is not the pinned commit's files with `image.patch` applied. The textures' expected answers are
`tools/reference/ktx2-textures.sh`'s, which names the checkouts it needs.

On Windows, drive kama from msys2 UCRT64 (kama's `docs/platforms/windows.md`). Where `kama` is not on the `PATH`, use
kyoten's pin, `../kyoten/tools/kama`.

**CI runs the gate** (`.github/workflows/ci.yml`) on GitHub's hosted runners, Linux, Windows and macOS, on `main`'s
newest commit, a newer push cancelling the run before it, and a change to docs alone, but the roadmap, running nothing.
It builds the kama `.kama-version` pins, and no other, cached by its commit. Every failure the gate meets is a FAIL
line, kama's errors and a failed build's included (`must`, `buildFailed`, kyoten's), and each is an annotation
carrying the output after it (`.github/annotate.awk`, kyoten's). A bump is a commit of its own, made with the gate green
on the new compiler, that moves the pin and raises every manifest's `"kama"` minimum to it (kyoten's web-and-native.md
§ Decided, 2026-12-08).

**The version runs ahead of the registry when a consumer builds on a change before it is published** (kyoten's
web-and-native.md § Decided, 2026-12-13, the Cargo book's "Working with an unpublished minor version"; rendering.md §
Decided, 2026-12-21): the manifest says the version `CHANGELOG.md`'s `[Unreleased]` is published as, and the consumer
builds on this checkout through a `kama.local.json` override, which never ships, until it is. It said 0.1.1 ahead of the
registry on 2026-12-21, for `@kama/graphics`' image rules, which read the header reads, until 0.1.1 was published that
day. It said 0.1.2 from 2026-12-26, for `@kama/graphics`' glTF JPEG maps, which ask for a JPEG's decode, and says 0.1.3
since 2026-12-27, for its loader's workers; 0.1.2 was not published. A version is
released as 0.1.0 was: a commit that dates `[Unreleased]`, an annotated tag `v<version>`, the gate green on the pin and
the floor, and `kama publish kama.json --dry-run` read; the owner then publishes it from the Mac, through kama-registry.
