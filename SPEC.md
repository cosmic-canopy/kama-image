# @kama/image — the specification

What this package **is**, written after each piece lands. Never speculative: what is described here exists and is
tested. What comes next is [ROADMAP.md](ROADMAP.md), the decided design and its reasons are
[AGENTS.image.md](AGENTS.image.md) § Decided, the evidence behind them is [RESEARCH.md](RESEARCH.md), and the history is
the git log and [CHANGELOG.md](CHANGELOG.md).

**Where it stands** (2026-11-14, kama 0.9.949): the `Image` type with `convert(to:)`, and PNG whole:
- **decoding** (IMG-1): every colour type and bit depth, palettes, `tRNS`, Adam7 interlacing, an APNG's default image and
  the colour chunks, strict and within limits, with `keepGrey` and `partial`;
- **encoding** (IMG-2): `standard()` and `archival()`, libpng's adaptive filter and the five fixed ones, the colour
  chunks written back, the same bytes on every target;
- **its header** (IMG-14's first part, 2026-12-20, kama 0.9.1165): read to its first `IDAT` with no pixel decoded,
  through the parse the decode reads its header by, and given as the `ImageInfo` that `image::header::readHeader`
  gives for any format;
- **JPEG's header** (IMG-14's second part): read to its frame header, as libjpeg-turbo refuses it there;
- **WebP's header** (IMG-14's third part, 2026-12-20): read as libwebp's demuxer reads it, each frame's bitstream
  header with it, as Chrome and Firefox refuse it;
- **KTX2's header** (IMG-14's fourth part, 2026-12-21): read as libktx reads it before its pixels, its DFD and
  key/value data with it, as Godot 4 refuses it;
- **JPEG decoding** (IMG-4, 2026-12-26): a decode request, the one shape of a decode on every leg; natively a decoder of
  sequential and progressive files, of one component or three, chroma subsampled at any whole factor, with restart
  intervals and block smoothing, libjpeg-turbo 3.2.2's samples byte for byte, those of a file that ends early too with
  `partial`; and on the web the browser's, once the file is checked by the same reading of its markers;
- **decode jobs** (IMG-16, 2026-12-27): a JPEG's decode or a PNG's handed natively to threads of the program's own;
- **KTX2 decoding** (IMG-5, 2026-12-27): glTF's two kinds of texture, ETC1S and UASTC, flat, transcoded by Basis
  Universal's own transcoder to ASTC, BC7, ETC2 or RGBA8 as the device takes them, on the web by the page's own workers.

Every PngSuite file and the crafted cases are held to libpng's pixels, to what libpng keeps of their colour chunks and
to the filter libpng's writer chooses for each row, natively and on wasm under node, debug and release: on Windows,
macOS and Linux with kama 0.10.0, which CI builds; its floor is 0.9.1523. Published as 0.1.0
(2026-12-06); the header reads come with 0.1.1, JPEG's decode
and decode jobs with 0.1.3, KTX2's decode with 0.1.4, and kama's `const` rules with 0.1.5 (2027-01-02).

## Using it

Everything is `import { image::… }`, and each format is a module of its own, `import { image::png::decode }`, so a
program carries only the formats it imports.

```kama
import { std::fs::readFile, std::collections::DynamicArray, image::Image, image::ImageError, image::DecodeOptions,
         image::png::decode };

DynamicArray<uint8> file = …;                                   // a PNG's bytes, from anywhere
Result<Image, ImageError> r = decode(bytes: file.view(), options: DecodeOptions.defaults());
match (give r) {
    case Ok(value: img): { borrow img.bytes() as b { … upload b … } }
    case Err(error: e): { string why = e.message(); … }        // "chunk CRC in IDAT at byte 57"
};
```

```kama
import { image::png::encode, image::png::EncodeOptions };

Result<DynamicArray<uint8>, ImageError> png = encode(image: img, options: EncodeOptions.standard());   // or archival()
```

## Invariants

- **No file ends the program.** A file that breaks its format, or would pass a limit, is an `ImageError`. Every size
  read from a file is checked against the limits before it is multiplied, and every number reaches an index only
  through `try cast`. What a decode allocates by the file is at most `DecodeLimits.maxBytes` in all.
  A KTX2's blocks are read by vendored C++, which is handed a plan kama has checked: every offset inside the file and
  every write inside the texture (§ KTX2's decode).
- **A decode is strict.** A broken critical chunk, image data that does not decode to exactly the image, a bad
  Adler-32 and a truncated file are refused. An ancillary chunk that is broken, repeated or out of place is dropped,
  as libpng drops it. It is stricter than libpng in one place: a palette in a grey image, which libpng drops, is refused.
- **No thread is started.** Natively a decode runs on the thread that asks for it, or on workers the program hands in
  (§ Decode jobs).
- **Nothing converts silently.** An image keeps the file's precision; a 16-bit PNG decodes to 16-bit samples.
- **An image's samples are typed and handed out without a copy:** `bytes()` for every format, and `samples8()`,
  `samples16()` and `samplesF32()` for the format's own type.

## Images

`Image` is a `type resource`: its width and height (`isize`), a `PixelFormat`, an `AlphaMode`, a `ColorSpace`, and its
samples row by row from the top, four channels interleaved where the format has four.

- **`PixelFormat`** names the WebGPU texture format the samples upload to: `R8Unorm`, `Rg8Unorm`, `Rgba8Unorm`,
  `R16Unorm`, `Rg16Unorm`, `Rgba16Unorm`, `Rgba16Float` (a half float's bits as `uint16`) and `Rgba32Float`. It is
  `@nonExhaustive`. `channels()` and `sampleBytes()` answer 1, 2 or 4.
- **`AlphaMode`:** `Opaque`, `Straight` or `Premultiplied`.
- **`ColorSpace`**, a value:
  - `primaries`: `Unspecified`, `Bt709`, `DisplayP3`, `Bt2020`, `Custom` (chromaticities no named set matches) or
    `IccProfile` (an embedded profile describes them);
  - `transfer`: `Unspecified`, `Srgb`, `Linear`, `Gamma` (a power curve), `Pq`, `Hlg` or `IccProfile`;
  - `gamma`: a gAMA chunk's value as PNG stores it, the encoding exponent × 100000 (45455 is 1/2.2), when the transfer
    came from one, else 0;
  - `chromaticities`: a cHRM chunk's white point and primaries (`Chromaticities`, CIE x and y × 100000), when the
    primaries came from one, else all 0;
  - built with `unspecified()`, `srgb()`, `linearSrgb()` and `make(primaries:, transfer:)`.
- **Built from samples:** `Image.fromSamples8`, `fromSamples16` and `fromSamplesF32(width:, height:, format:, alpha:,
  colorSpace:, samples:)` take a `FixedArray` of exactly width × height × channels samples of the format's type, and
  refuse anything else as `ImageErrorKind::Samples`.
- **Read:** `width()`, `height()`, `format()`, `alpha()`, `colorSpace()`, `isPartial()`; and the windows `bytes()` (every sample in the
  host's byte order, little-endian on every target kama builds for), `samples8()`, `samples16()` and `samplesF32()`,
  each empty unless the image holds samples of its type. Each window is a mint: `borrow img.bytes() as b { … }`.
- **What a file says besides its pixels,** kept as it says it and never applied to the samples:
  - `iccProfile()`, a window on the embedded ICC profile's bytes, and `iccProfileName()`, its name as UTF-8;
  - `exif()`, a window on the Exif data's bytes;
  - `renderingIntent()`, an `Optional<RenderingIntent>` (`Perceptual`, `RelativeColorimetric`, `Saturation`,
    `AbsoluteColorimetric`);
  - `cicp()`, an `Optional<Cicp>`: H.273's `primaries`, `transfer` and `matrix` code points and `fullRange`, kept
    whether or not `ColorSpace` names them (a PNG's matrix is always 0, since one that is not is dropped);
  - `masteringDisplay()`, an `Optional<MasteringDisplay>`: its red, green, blue and white x and y in units of
    0.00002, and its `maxLuminance` and `minLuminance` in units of 0.0001 cd/m²;
  - `contentLight()`, an `Optional<ContentLight>`: `maxCll` and `maxFall`, in units of 0.0001 cd/m².
- **`convert(to:)`** gives the image in another `PixelFormat`, sample by sample, and keeps its colour space, alpha mode
  and metadata (nothing here converts colour):
  - 8 to 16 bits is × 257, and 16 to 8 rounds as libpng's `scale_16` does;
  - a float to an unorm clamps to 0 to 1, a NaN is 0, and rounds half up;
  - to a half float rounds to nearest even, past 65504 is infinity, and the subnormals are kept;
  - one channel becomes two as (g, 1) and four as (g, g, g, 1), and two become four as (g, g, g, a);
  - fewer channels than the image has are refused as `Unsupported`, since which to keep is the program's to say.
- **Set,** by a decoder or by a program about to encode: `setColorSpace`, `setIccProfile(name:, profile:)`, `setExif`,
  `setRenderingIntent`, `setCicp`, `setMasteringDisplay` and `setContentLight`. None changes the samples.

## Errors

`ImageError` (`implements Error`) is a value: `kind()`, `at()` (the byte of the file it failed at, -1 when it is no one
byte's) and `chunk()` (the chunk's type as PNG stores it, a WebP chunk's the same way, 0 for none;
`chunkCode(text: "IDAT")` gives the number). `message()` names all three: "chunk CRC in IDAT at byte 57", "header in
VP8X at byte 16".

`ImageErrorKind` (`@nonExhaustive`): `Signature`, `Truncated`, `ChunkType`, `ChunkCrc`, `ChunkOrder`, `Header`,
`Palette`, `Data`, `DataChecksum`, `Limit`, `Unsupported`, `Samples`, `Metadata`, `Taken` (a decode request polled
after its image was handed over) and `NotRun` (a decode job its workers dropped unrun), each with `name()`.

## Textures

An `image::TextureData` is a texture as a GPU takes it, blocks of a compressed format or texels, never pixels to read:
`Image` and everything that takes one are apart from it.

```kama
import { image::TextureData, image::TextureOptions, image::ImageError, image::ktx2::decode };

TextureOptions options = TextureOptions.defaults();
options.bc = true;                                          // what the device was given: texture-compression-bc
Result<TextureData, ImageError> r = decode(bytes: file.view(), options: options);
…
borrow t.bytes() as b {
    for (isize i = 0; i < t.levels(); i = i + 1) {
        … upload b.slice(from: t.levelStart(level: i), count: t.levelBytes(level: i)), t.rowBytes(level: i) a row of blocks …
    }
}
```

- **`TextureFormat`** (`@nonExhaustive`): `Rgba8Unorm`, `Bc7RgbaUnorm`, `Etc2Rgb8Unorm`, `Etc2Rgba8Unorm` and
  `Astc4x4Unorm`, each a WebGPU texture format; its sRGB variant is the program's to ask for, by the map's use or by
  `colorSpace()`. `blockWidth()`, `blockHeight()` (4, and 1 for `Rgba8Unorm`) and `blockBytes()`.
- **Facts:** `format()`; `width()`, `height()` and `depth()` of level 0 in texels; `layers()`; `faces()`, 6 for a cube
  map, else 1; `levels()`; `alpha()`, `Opaque` where the format's fourth channel holds nothing of the file's; and
  `colorSpace()`, what the file says it is, which nothing here converts.
- **Levels:** `levelWidth(level:)`, `levelHeight(level:)` and `levelDepth(level:)`, each half the level before's, rounded
  down, and at least 1; `rowBytes(level:)`, a row of blocks, and `rows(level:)`, the rows of blocks in one slice, with
  no padding; `levelStart(level:)` and `levelBytes(level:)`, where a level is in `bytes()`.
- **`bytes()`** is a window on them all: the levels from the largest, each its layers in turn, each layer its faces, each
  face its slices of depth.
- **Built by a program,** `TextureData.fromBytes(format:, width:, height:, depth:, layers:, faces:, levels:, alpha:,
  colorSpace:, bytes:)`: refused as `Samples` where the bytes are not exactly the texture's, or where no texture is:
  a size below 1, faces but 1 and 6, a cube map that is deep or not square, an array of 3D textures, or more levels than
  the size halves to.
- **`TextureOptions`**, a value: `bc`, `etc2` and `astc`, the compressed formats the device takes, all false by default;
  and `limits`, a `DecodeLimits`, whose `maxBytes` alone a texture is held to.

## Decode requests

A format the browser decodes on the web is decoded through a request, one shape on every leg: its module's
`request(bytes:, options:)` gives an `image::DecodeRequest`, which a program polls once a frame where it loads its
assets. The bytes are read only while the request is made, so the file may be dropped at once.

```kama
import { image::DecodeRequest, image::DecodeStatus, image::DecodeOptions, image::jpeg::request };

DecodeRequest r = request(bytes: file.view(), options: DecodeOptions.defaults());
…
DecodeStatus s = r.poll();                                      // once a frame
match (give s) {
    case Ready(image: img): { … }                               // once: the image is handed over
    case Failed(error: e): { … }                                // at this poll and every one after
    case Pending: { }                                           // not yet: never, natively
};
```

`poll()` gives `DecodeStatus::Pending` until the decode answers, then `Ready(image)` once, or `Failed(error)` at that
poll and every one after; a poll after `Ready` is `Failed` with `Taken`. Natively the file is decoded as the request is
made, and its first poll answers. On the web a file refused before the browser is asked is answered at the first poll too,
and any other once the browser has decoded it, a frame or more later. A request dropped unanswered gives up the browser's
picture.

## Decode jobs

Natively a decode takes its caller's thread, about 45 ms for a 2048 by 2048 JPEG on a desktop CPU. `requestOn` hands it to threads of the
program's own instead, and answers through the same `DecodeRequest`:

```kama
import { image::Job, image::Workers, image::jpeg::requestOn };

type resource Threads implements Workers {                      // the program's, over whatever threads it has
    public fn void run(Owned<Job> job) { … }                    // to a free thread, which calls job.run() once
}

Shared<Threads> threads = new Threads.make();
DecodeRequest r = requestOn(bytes: file.view(), options: DecodeOptions.defaults(), workers: copy threads);
```

- **`image::jpeg::requestOn` and `image::png::requestOn`** take what `request` takes and a `Shared<Workers>`. The job
  holds a copy of the file and the options, so the file may be dropped at once, as with `request`.
- **`Workers`** is a contract of one method, `run(job:)`, called on the thread that asks. **`Job`** is one of one, `run()`,
  and `Sendable`: run once, on any thread. `Image`, `ImageError`, `DecodeOptions` and what they hold are `Sendable` too.
- **`Pending` until a worker has run it,** then as any request: the same image, or the same refusal at the same byte. A
  file is refused by its job, where `request` refuses it as it is asked for.
- **A job dropped unrun is `Failed` with `NotRun`,** at that poll and every one after.
- **A request dropped before its job begins gives up the decode:** the job, run, does nothing. One begun runs to its end.
- **A request holds its workers until it is answered,** so a program may let go of them once it has asked.
- **On the web no job is made.** The browser decodes a JPEG off the page's thread by itself, so `requestOn` is `request`,
  and a PNG is decoded on the page as it is asked for, answered at the first poll. So a web build starts no thread.

## Decode options

`DecodeOptions.defaults()` holds `keepGrey` and `partial` (both false) and `limits`, a `DecodeLimits`. With `partial`, a file
that ends early, after its image data begins, gives what it holds of the image, for a viewer, and `Image.isPartial()`
says whether any of the picture is missing. For a PNG that is the rows decoded before the cut: a cut image data
chunk's bytes are kept unchecked, the stream's end and Adler-32 are not looked for, every whole row is reconstructed
(pass by pass for Adam7), and the rest of the image is 0. For a JPEG it is libjpeg-turbo's picture of the cut file
(§ JPEG decoding). A cut before any image data, and image data that is corrupt or short in a whole file, are still
refused. With `keepGrey`, a grey image decodes to
one channel (`R8Unorm`, `R16Unorm`), and grey with alpha, its own or a `tRNS` key's, to two (`Rg8Unorm`, `Rg16Unorm`), for
height maps and masks; any other image decodes as without it. A caller raises or lowers each limit:

| limit | default | what it bounds |
|---|---|---|
| `maxBytes` | 536,870,912 (512 MiB) | what a decode allocates by the file, in all: the samples, a PNG's compressed data and the rows on the way, and a JPEG's components and their coefficients, or on the web its picture as the page reads it back (§ JPEG decoding), or a texture's blocks and what its transcoder holds beside them (§ KTX2's decode); not its working tables, the same for any file and under 48 KB, or for a KTX2 under 400 KB |
| `maxChunkBytes` | 8,000,000 | every chunk of a PNG but image data |
| `maxAncillaryChunks` | 1,000 | how many ancillary chunks a PNG may hold |

A JPEG's segments need neither of the last two: none passes 65,535 bytes, and its decode keeps nothing of one it passes
over.

## Header reads

`image::header::readHeader(bytes:, options:) -> Result<ImageInfo, ImageError>` tells a file's format by its signature's
first byte and reads that format's header with no pixel decoded, held to `options`' limits as a decode is. It is a
module of its own, so a program that reads headers imports no decoder.

- **`ImageFormat`** (`@nonExhaustive`): `Png`, `Jpeg`, `WebP` and `Ktx2`, with `name()` (`"PNG"`, `"JPEG"`, `"WebP"`,
  `"KTX2"`) and `mimeType()` (`"image/png"`, `"image/jpeg"`, `"image/webp"`, `"image/ktx2"`). A first byte of 137 is
  read as a PNG, of `0xFF` as a JPEG, of `R` (`0x52`) as a WebP, and of `0xAB` as a KTX2.
- **`ImageInfo`**, a value, built with `ImageInfo.make(…)` from a format's own header (`PngHeader.info()`,
  `JpegHeader.info()`, `WebPHeader.info()`, `Ktx2Header.info()`):
  - `format()`, `width()` and `height()`;
  - `channels()`, 1 to 4 with the alpha counted: grey 1, grey with alpha 2, colour 3, colour with alpha 4, whether the
    alpha is stored or a key's (a PNG's `tRNS`), a palette's entries counting as colour, and a JPEG's four components
    (CMYK or YCCK) as colour, as stb_image's `stbi_info` counts them;
  - `bitDepth()`, the bits the file stores a sample at, a palette image's index's;
  - `hasAlpha()` and `colorSpace()`, unspecified where the file says nothing;
  - `squarePixels()`, true where the file says nothing, and `frames()`, 1 for a still image.
- **Refused:** an empty file as `Truncated` at byte 0; a first byte no format's signature starts with as `Signature` at
  byte 0; past it, as that format's own header read refuses the file, kind, byte and chunk.

`image::header::formatOf(bytes:) -> Optional<ImageFormat>` names the format whose whole signature a file starts with,
reading no header: a PNG's eight bytes, JPEG's `FF D8 FF`, and WebP's `RIFF`, four bytes of any value and `WEBPVP`, as
WHATWG's MIME Sniffing matches an image type (§ 6.1), and KTX2's twelve-byte identifier; none for anything else, a file
shorter than its signature among them. It is the format a file claims, which a caller holds a declared media type to
(glTF's data uri, whose declared type glTF-Validator holds to its content's signature); `readHeader` may still refuse a
file it names.

## PNG

`image::png::decode(bytes:, options:) -> Result<Image, ImageError>`:

- **Every colour type and bit depth** (grey at 1, 2, 4, 8 and 16 bits, RGB, palette at 1 to 8, grey with alpha, RGBA),
  palettes and `tRNS` (a palette's alphas, a grey or RGB key), and Adam7 interlacing. An animated PNG decodes to its
  default image: `acTL`, `fcTL` and `fdAT` are ancillary chunks this decoder leaves alone.
- **Expanded to four channels at the file's own depth:** `Rgba8Unorm` up to 8 bits (grey below 8 scaled as libpng
  scales it), `Rgba16Unorm` at 16, or kept grey with `keepGrey`. `Straight` when the file has alpha or a `tRNS`,
  otherwise `Opaque`.
- **Refused:**

  | kind | when |
  |---|---|
  | `Signature` | the first 8 bytes are not PNG's |
  | `Truncated` | the file ends inside a chunk, or before `IEND` |
  | `ChunkType` | a chunk's type is not four ASCII letters |
  | `ChunkCrc` | a critical chunk's CRC does not match, at the CRC's byte |
  | `ChunkOrder` | a chunk before `IHDR`, a second `IHDR` or `PLTE`, a palette in a grey image, a palette after the image data, image data split by another chunk, a palette image with no `PLTE` (at its first `IDAT`, before that chunk's CRC is read), `IEND` before any image data |
  | `Header` | `IHDR` is not 13 bytes, a width or height of 0 or past 2³¹−1, a bit depth its colour type does not take, a compression or filter method other than 0, an interlace method past 1 |
  | `Palette` | a `PLTE` that is not a whole number of entries, is empty, holds more than 256 or more than the bit depth allows, or a pixel naming an entry past its end |
  | `Data` | image data that is not a zlib stream, that inflates to fewer or more bytes than the image needs, or a row with no filter 0 to 4 |
  | `DataChecksum` | the zlib stream's Adler-32 does not match |
  | `Limit` | the image, its data or a chunk would pass a limit, or an `iCCP` profile inflates past one, or Exif data would pass `maxBytes` |
  | `Unsupported` | a critical chunk this decoder does not know |
- **The colour space,** by the PNG Third Edition's precedence (§ 4.3):
  1. a `cICP` this package names: matrix 0, full range, primaries 1 (`Bt709`), 9 (`Bt2020`) or 12 (`DisplayP3`), and
     transfer 13 (`Srgb`), 8 (`Linear`), 16 (`Pq`) or 18 (`Hlg`);
  2. else an `iCCP`, as `IccProfile` for both. The profile is never matched against sRGB's, as libpng since 1.6.47 does
     not;
  3. else `sRGB`, as `Bt709` and `Srgb`;
  4. else `gAMA` and `cHRM` together or alone: a gAMA of 100000 is `Linear`, any other `Gamma`; chromaticities within
     0.001 of BT.709's, Display P3's or BT.2020's are named, any others `Custom`.
- **The colour chunks kept,** each as libpng 1.6.50 keeps it: `cICP`, `iCCP`, `sRGB`, `gAMA`, `cHRM`, `mDCV` and `cLLI`
  before `PLTE` and `IDAT` and once; `eXIf` anywhere after `IHDR`, once. "Once" counts only a chunk libpng would take
  (pngrutil.c's `png_handle_chunk`), so a broken one leaves room for a good one after it: a `cICP` counts once it is in
  place and four bytes long, even when its matrix drops it, and a `gAMA` of 0 counts. An `iCCP` profile is inflated within
  `maxChunkBytes` and `maxBytes`, and kept when it passes libpng's checks:
  - its declared length is its length, and at least 132;
  - a version 4 profile's length is a multiple of 4;
  - its tag table, and each tag, lie inside it;
  - its rendering intent is below `0xffff`;
  - it has the `acsp` signature;
  - an RGB profile is on a colour image and a grey one on a grey image;
  - it is not an abstract profile.
- **Dropped:**
  - an ancillary chunk with a bad CRC, a repeated one, or one out of place;
  - a `tRNS` the wrong length for its colour type;
  - an `sRGB` intent past 3;
  - a `gAMA` of 0, which libpng 1.6.59 reports as 1.0 (PNG Third Edition § 13.2), or past 2³¹−1;
  - a `cHRM` value past 2³¹−1;
  - a `cICP` whose matrix is not 0, which the PNG Third Edition forbids (§ 11.3.2.6) and libpng's `png_set_cICP` refuses;
  - an `iCCP` whose name is not 1 to 79 bytes, whose compression method is not 0, or whose profile is malformed;
  - an `eXIf` that does not start `II*\0` or `MM\0*`;
  - every ancillary chunk this decoder does not read.

  Bytes after `IEND` are not read.

### PNG's header

`image::png::readHeader(bytes:, options:) -> Result<PngHeader, ImageError>` reads a PNG to its first `IDAT` and decodes
no pixel. The decode reads its header through the same parse, so the two agree on every fact and every refusal before the
image data.

- **`PngHeader`**, a value:
  - `width()` and `height()`, `bitDepth()` and `colourType()` (0 grey, 2 RGB, 3 a palette's, 4 grey with alpha, 6
    RGBA), `interlaced()`;
  - `paletteEntries()`, a palette image's `PLTE` entries, else 0;
  - `hasAlpha()`, an alpha channel, or a `tRNS` before the data that gives one;
  - `colorSpace()`, as the decode gives it;
  - from `pHYs` (9 bytes, before `IDAT`, once, as libpng takes it): `hasPixelDimensions()`, `pixelsPerUnitX()` and
    `pixelsPerUnitY()`, `inMetres()` (unit 1), and `squarePixels()`, true where there is no `pHYs`;
  - from `acTL` (8 bytes, before `IDAT`, once, at least one frame): `animated()`, `frames()` (1 for a still image) and
    `plays()` (0 forever, and for a still image);
  - `dataOffset()`, the first `IDAT`'s byte;
  - `info()`, its facts as an `ImageInfo`: a `tRNS`'s alpha counted as a channel, and `bitDepth()` IHDR's.
- **Refused** as the decode refuses a file up to its first `IDAT`, and there, as libpng's `png_read_info` does, a palette
  image with no `PLTE` (`ChunkOrder` at the `IDAT`'s byte). Nothing past that `IDAT`'s length and type is read, so a cut
  or a broken CRC after it is the decode's to refuse.

## JPEG's header

`image::jpeg::readHeader(bytes:) -> Result<JpegHeader, ImageError>` reads a JPEG to its frame header (SOF) and decodes
no pixel. Nothing it reads allocates with the file, so it takes no options.

- **`JpegHeader`**, a value:
  - from the frame header: `width()` and `height()`, `bitDepth()` (8 or 12, or 2 to 16 lossless), `components()` (1, 3
    or 4), `progressive()`, `lossless()` and `arithmetic()`;
  - from a JFIF APP0 (14 bytes or more, as libjpeg-turbo's `examine_app0` reads it): `hasJfif()`, `densityUnit()` (0 an
    aspect ratio alone, 1 dots an inch, 2 a centimetre), `densityX()` and `densityY()`, and `squarePixels()`, false only
    where both densities are given and differ;
  - `hasIccProfile()`: ICC_PROFILE APP2s of one count, each numbered from 1 to it once, holding some profile, as
    libjpeg-turbo's `jpeg_read_icc_profile` assembles them, and `colorSpace()`, then `IccProfile` for both, else
    unspecified;
  - `frameOffset()`, the frame header's marker's byte;
  - `info()`, its facts as an `ImageInfo`: no alpha, one frame.
- **Passed over:** `0xFF` fill bytes before a marker, RST and TEM markers, and every table, comment, restart interval,
  DNL and APPn segment, by its length; tables are a decode's, never read here.
- **Refused,** as libjpeg-turbo refuses a file up to its frame header (`src/jdmarker.c` and `src/jdinput.c` at
  `a09e1684e4`), every error naming no chunk:

  | kind | when |
  |---|---|
  | `Signature` | the first two bytes are not SOI's `FF D8` |
  | `Truncated` | the file ends before its frame header is whole |
  | `ChunkType` | a byte that is no marker's where a marker starts: one that is not `0xFF`, or a marker code of 0 |
  | `ChunkOrder` | a second SOI, or a scan or EOI before the frame header, at its marker |
  | `Header` | a segment's length below 2, a restart interval segment that is not 4 bytes, a width or no components, a frame header's length that is not its components', a lossy precision other than 8 or 12 or a lossless one outside 2 to 16, a sampling factor outside 1 to 4 |
  | `Unsupported` | a differential or reserved frame header (SOF5 to SOF8, SOF13 to SOF15), DHP, EXP, a JPGn or reserved marker, a height of 0 (one a DNL gives later), a width or height past libjpeg-turbo's 65,500, 2 or 5 or more components |

  It is stricter than libjpeg-turbo, which warns and reads on, in two places: a byte that is no marker's before a
  marker, and a segment's length below 2. glTF-Validator refuses both. And 2 or 5 to 10 components, which
  libjpeg-turbo reads with no colour model, are refused as stb_image refuses them.

## JPEG decoding

`image::jpeg::request(bytes:, options:) -> DecodeRequest` decodes a JPEG natively with a decoder ported from
libjpeg-turbo 3.2.2 at the browsers' settings (`JDCT_ISLOW`), so its samples are libjpeg-turbo's byte for byte. On the
web the browser decodes it, once the file is checked (below), and the native decoder adds nothing to a web build. A sound
file has the same samples on every leg.

- **Decoded:** one component, or three each sampled at any whole factor of the image's, at 8 bits, sequential (SOF0
  or SOF1) in one scan or several, or progressive (SOF2), each scan's band and successive approximation as
  libjpeg-turbo's `jdphuff.c` decodes them: a band's first AC scan sent again writes only the coefficients its symbols
  name, as `decode_mcu_AC_first` does, leaving the rest as the scan before left them. A file of one scan is turned to
  samples block by block; a file of several
  holds every component's coefficients to its last, every block an interleaved scan codes among them. Each component's
  quantization table is latched at the first scan that holds it, as `latch_quant_tables` does, so a table redefined
  later changes only a component not yet scanned. A progressive file is drawn with block smoothing where
  `smoothing_ok` says, as `decompress_smooth_data` gives it: a block's first coefficients still 0 and not known to full
  precision are estimated from the DC coefficients of the 5 by 5 blocks about it. Its quantization tables are of 8 or
  16 bits a multiplier, with any Huffman tables a file defines, and, for a sequential file alone, the standard's (K.3)
  in slots 0 and 1 where it defines none, as libjpeg-turbo's `jinit_huff_decoder` installs them and
  `jinit_phuff_decoder` does not. A restart interval: after each
  interval's MCUs but the scan's last, the bits left are thrown away, the restart marker due (RST0 to RST7, in turn) is
  read past with any fill bytes before it, and each DC prediction begins again at 0, and any end-of-band run ends, as
  `process_restart` does. Bytes after a segment's coded data, before its restart marker or the marker that ends its
  scan, are read past, as libjpeg-turbo reads them past, warning of them or not as its bit buffer stands
  (`JWRN_EXTRANEOUS_DATA`). So are the bytes after a restart marker past the last MCU of a file of one scan, a
  sequential one whose first scan holds every component: the scan holds more rows than its frame, "extra lines at the
  bottom of a video frame" as RFC 2435 § 3.1.9 tells of. A sequential scan's Ss, Se, Ah and Al are read as 0, 63, 0 and 0 whatever they hold, as
  libjpeg-turbo reads them (`JWRN_NOT_SEQUENTIAL`). An arithmetic coder's conditioning (DAC) is passed over by its
  length, whatever it holds, as Chromium's and Firefox's builds pass it over. Its blocks past the image's edge are decoded and cut away. Three components are YCbCr or RGB as libjpeg-turbo's `default_decompress_parms` guesses: a
  JFIF APP0 is YCbCr, whatever its version (`JWRN_JFIF_MAJOR`); else the transform of the last Adobe APP14 before the first scan, 0 RGB and 1 YCbCr; else
  component ids `R`, `G` and `B` are RGB and any others YCbCr. A component sampled below the image's own is upsampled as
  libjpeg-turbo's `jinit_upsampler` chooses: fancy (triangle) at twice across, twice down or both, twice across only
  where it is more than 2 samples across, and by repeating at any other whole factor; its edges repeat its first and
  last real samples, as `jdmainct.c`'s context rows do, never the blocks' padding. YCbCr becomes RGB in libjpeg-turbo's
  fixed point. It decodes to `Rgba8Unorm` with an opaque
  alpha, grey in each colour channel, or a grey file with `keepGrey` to `R8Unorm`; alpha `Opaque`, and the colour space
  `colorSpace()` of its header.
- **Cut short, with `partial`:** a file that ends after its first scan's header gives the picture libjpeg-turbo gives
  it, byte for byte, as its sources put an EOI at the file's end:
  - The MCU the bits run out in is read to its end from zeros, and every MCU of that scan after it is left as it was:
    in a file of one scan, blocks of 0, which are mid-grey, and in a file of several, what the scans before left. A
    component no scan sent is 128 throughout.
  - A file that ends before a restart marker begins the next interval from zeros, as `process_restart` does before a
    marker it leaves unread.
  - A progressive file is block-smoothed below the last MCU row the cut scan reached by the precision each component's
    coefficients had before its own last scan (`prev_coef_bits_latch`), and in the file's first scan by none known.
  - A file that ends inside a segment between two scans, or before the next marker, gives the picture of the scans
    before it. The unfinished segment is not read, where libjpeg-turbo takes its own EOI's bytes for the segment's and
    usually refuses the file. The picture is libjpeg-turbo's of the file ended at that segment's 0xFF.

  `isPartial()` is then true where a scan ran out of bits, a component was never sent, or a progressive file's
  coefficients are not all known in full, and false where only what follows the last scan's data is lost. A file that
  ends before its first scan's header is whole, and every fault but the file's end, is refused as without `partial`.
- **On the web the file is checked, then the browser asked.** The check reads every marker, table and scan header by the
  native decoder's own code, and each scan's restart markers in turn, so a cut or malformed file is refused as natively,
  for the same reason at the same byte. It reads no code of a scan's data. The browser is then handed a copy of what its
  decode reads: every segment in the file's order but the APPns that are neither a JFIF's APP0 nor an Adobe APP14, and
  the comments, so an Exif orientation turns no picture and an ICC profile converts none. Nothing after its EOI is
  handed over, such as a phone's second picture, and a file cut short is ended with an EOI. It decodes through
  `createImageBitmap` with no colour conversion, and its pixels are read back through a `VideoFrame`, never a 2D canvas,
  whose pixels some browsers alter against fingerprinting. What differs from the native leg:
  - **A fault inside a scan's coded data** (`Data` natively) is the browser's to draw or to refuse, as `Data` at no byte
    (`at()` is -1), since no browser says which.
  - **With `partial`, a cut file's picture** is the browser's: libjpeg-turbo's but for the pixels of the one MCU the
    file breaks off in, a pixel about it with them, which a build with its assembly draws otherwise. `isPartial()` is
    true wherever the file's end is missing, though only what follows the last scan's data may be. A cut file the
    browser refuses, as Chrome does a sequential one of several scans, is `Truncated` at its length.
  - **`Limit`** counts the picture as the page reads it back, 4 bytes for each pixel, and the image's own samples, at
    the frame header and before the browser is asked. What the browser allocates to decode it is its own, and is not
    counted.
  - **`Unsupported`, at no byte,** where the page has no `createImageBitmap` or no `VideoFrame`, as under node, or where
    a frame's pixels cannot be read: Chrome and Edge have both since 94, Firefox since 130 and Safari since 16.4.
- **Refused:** what its header read refuses, then, each at its byte and naming no chunk:

  | kind | when |
  |---|---|
  | `Unsupported` | arithmetic coding, a lossless file, 12 bits, four components, a sampling factor that is no whole multiple of a component's, a marker read_markers does not know |
  | `Truncated` | the file ends in a segment, a scan, before a restart marker or before EOI, unless `partial` reads it |
  | `ChunkType` | a byte that is no marker's where a marker starts, one after a restart marker past its scan's last MCU among them in a file that may hold several scans, where it may be a table whose marker was damaged |
  | `ChunkOrder` | a second frame header, SOI, EOI before the scan, a second scan of a sequential file whose first scan holds every component (`JERR_EOI_EXPECTED`) |
  | `Header` | a table that names a slot past the fourth, a Huffman table libjpeg-turbo's `jpeg_make_d_derived_tbl` refuses, a segment whose length does not end on a table's end, a scan header's length, components or tables that are not the frame's, a component's quantization table undefined at its first scan, an MCU of more than 10 blocks, an Adobe transform past 1 on three components, a progressive scan's band or approximation that libjpeg-turbo refuses (`JERR_BAD_PROGRESSION`), a progression it warns of, an AC band before the component's first DC scan or an Ah other than the Al last sent (`JWRN_BOGUS_PROGRESSION`), a Huffman table a scan needs and the file does not define, a DC refinement needing none (`JERR_NO_HUFF_TABLE`) |
  | `Data` | a Huffman code that no table's code of 16 bits or fewer matches, a scan that needs bits past its marker, a marker other than the restart marker due, where libjpeg-turbo warns (`JWRN_MUST_RESYNC`), a first DC scan's DC coefficient past int's range (`JERR_BAD_DCT_COEF`), a refinement's newly nonzero coefficient of a size other than 1, where it warns (`JWRN_HUFF_BAD_CODE`) |
  | `Limit` | what the decode allocates by the file, past `maxBytes`, at the frame header and before any is allocated |

  That is, in bytes: 64 for each block an interleaved scan codes, those past the image's edge too, and 128 more for its
  coefficients in a file of several scans or a progressive one; 4 for each pixel across; and the image's own samples.
  An image of the format's 65,500 by 65,500 needs 21 GB in one grey scan.

  A fault inside a scan's coded data is at the first byte of the entropy-coded segment that holds it: the byte after
  the scan's header, or after the restart marker before it. That covers a Huffman code no table matches, a
  refinement's coefficient of a size other than 1, and a DC coefficient past int's range. A reader's look-ahead stands
  past the fault, so the byte it reached says nothing of where the fault is. A scan that needs bits past its marker,
  and a marker other than the restart marker due, are at that marker's own 0xFF, the last where fill bytes stand before
  it. A file that ends first is at its length.

## WebP's header

`image::webp::readHeader(bytes:) -> Result<WebPHeader, ImageError>` reads a WebP as libwebp's demuxer reads it, which
Chrome and Firefox read WebP through, and each frame's bitstream header as the demuxer has `WebPGetFeatures` read it
(libwebp at `8d94efee91`: `src/demux/demux.c`, `src/dec/webp_dec.c`, `vp8_dec.c` and `vp8l_dec.c`). It decodes no
pixel and takes no options. The file is the RIFF its header gives: bytes past it are not read. A simple file (a `VP8 ` or
`VP8L` chunk first) is read to its image, an `ALPH` chunk after it and the chunk after those; an extended one (`VP8X`
first) is walked to its end by its chunks' headers.

- **`WebPHeader`**, a value:
  - `width()` and `height()`, the canvas: a `VP8X`'s, or a simple file's image's;
  - `extended()`, a `VP8X` first; `lossy()` and `lossless()`, every frame `VP8 `, or every frame `VP8L`, so an
    animation of both is neither;
  - `hasAlpha()`, the demuxer's: an extended file's alpha flag, whatever its `ALPH` chunks, and a simple file's lossless
    image's alpha bit, dropped where an `ALPH` chunk follows it, as the demuxer drops it;
  - `hasIccProfile()`, as the browsers take one: the ICC flag and the first `ICCP` chunk, wherever it is, holding some
    profile; and `colorSpace()`, then `IccProfile` for both, else unspecified, though RFC 9649 has a reader assume sRGB;
  - `animated()`, the animation flag; `frames()`, the `ANMF` chunks an animation holds, 1 for a still image; and
    `plays()`, the first `ANIM`'s loop count, 0 forever and for a still image;
  - `info()`, its facts as an `ImageInfo`: 3 channels, 4 with alpha, 8 bits, square pixels.
- **Passed over:** bytes past the RIFF, `EXIF`, `XMP `, unknown chunks and a second `ANIM`, each padded to an even size;
  and in a file without the animation flag, `ANMF` chunks after a still image, read and not counted.
- **Refused,** as libwebp's demuxer refuses a file, every error inside a chunk naming that chunk:

  | kind | when |
  |---|---|
  | `Signature` | the file does not start `RIFF`, a size, then `WEBP` |
  | `Truncated` | the file ends before its RIFF header is whole, or before the RIFF's size |
  | `ChunkOrder` | a first chunk that is not `VP8 `, `VP8L` or `VP8X`; a second `VP8X`, or a second still image; an `ALPH` chunk before a `VP8L`, a second one before an image, or one after its image where it is kept; a still image or an `ALPH` chunk in an animation or after an `ANIM`; an `ANMF` before any `ANIM`; a frame with no image, at the chunk where it should be; and no image, or frames without the animation flag, at the RIFF's end |
  | `Header` | a RIFF size below 12 or past libwebp's largest chunk; a chunk whose size, padded, passes the RIFF, or bytes too few for a chunk's header left in it; a `VP8X` that is not 10 bytes, a reserved flag set (`0x01`, `0x40`, `0x80`), or a canvas of 2³² pixels or more; an `ANIM` short of 6 bytes, an `ANMF` short of 16, one whose own width and height make 2³² pixels, or one whose frame's chunks pass it; a still image that is not the canvas's size, or a frame past the canvas's edge, at its image; a `VP8 ` frame that is no shown key frame of profile 0 to 3 with its start code, a first partition shorter than its chunk, and a width and a height not 0, or a chunk short of its 10 bytes; a `VP8L` image without its `0x2f`, of a version but 0, or a chunk short of its 5 bytes |

  It is stricter than the demuxer in one place: a `VP8X` of any size but 10, which `WebPGetFeatures` and `WebPDecode`
  refuse, as Chrome does through `WebPGetFeatures` for a still image with no alpha. The flags' reserved bits are refused
  as the demuxer refuses them, where RFC 9649 has a reader ignore them.

## KTX2's header

`image::ktx2::readHeader(bytes:) -> Result<Ktx2Header, ImageError>` reads a KTX2 as libktx reads it before its pixels,
the reader Godot 4 reads KTX through (KTX-Software at `7078dfd`: `ktxCheckHeader2_` in `lib/src/checkheader.c`;
`ktxTexture2_constructFromStreamAndHeader` and `ktxFormatSize_initFromDfd` in `lib/src/texture2.c`; `interpretDFD` in
`external/dfdutils/interpretdfd.c`; `ktxHashList_Deserialize` in `lib/src/hashlist.c`), in libktx's order. It reads the
header, the level index, the DFD, the key/value data and the supercompression global data's place, no level's data, and
takes no options. Every error names no chunk.

- **`Ktx2Header`**, a value:
  - `width()`, `height()` and `depth()`, as stored: a height of 0 for a 1D texture, a depth of 0 but for a 3D one;
  - `layers()`, 0 for a texture that is no array; `faces()`, 6 for a cube map; `levels()`, 0 where the file asks for
    them to be generated;
  - `vkFormat()`, 0 for a format the DFD alone describes, and `supercompression()`, a `Ktx2Supercompression`
    (`@nonExhaustive`: `None`, `BasisLz`, `Zstd`, `Zlib`, `UastcHdr6x6Intermediate`);
  - `colorModel()`, `colorPrimaries()` and `transferFunction()`, the basic block's codes as the Khronos Data Format
    specification numbers them, and `premultipliedAlpha()`, its flag;
  - `animated()`, a `KTXanimData` entry, and its `duration()`, `timescale()` and `loopCount()`, each 0 for no animation;
  - `colorSpace()`: BT.709, BT.2020 and Display P3 primaries, and linear, sRGB, PQ (EOTF and OETF) and HLG (EOTF, OETF
    and unnormalized OETF) transfer functions, each on its own, and otherwise unspecified;
  - `info()`, its facts as an `ImageInfo`: a level 0 image's size, 1 high for a 1D texture; square pixels; an
    animation's layers as its frames, else 1; and the channels, bits and alpha the DFD gives:

    | model | channels, bits, alpha |
    |---|---|
    | uncompressed (below 128) | a channel for each channel id its samples name, at most 4, alpha where one is 15; bits the widest channel's, a channel's samples one after another adding up (E5B9G9R9's 14) |
    | BC1A | 4 with alpha where a sample is channel 1, else 3; 8 bits |
    | BC2, BC3, BC7, PVRTC, PVRTC2 | 4 with alpha; 8 bits |
    | BC4; BC5 | 1; 2; 8 bits |
    | BC6H, UASTC HDR 4x4 and 6x6 | 3; 16 bits |
    | ETC1 | 3; 8 bits |
    | ETC2 | EAC's red (channel 0), with its green 2, else 1, at 11 bits; else 3, 4 with alpha where a sample is 15, 8 bits |
    | ASTC | 3 where its sample is channel 3 (RGB), else 4 with alpha; 16 bits where its sample is float, else 8 |
    | ETC1S | 4 with alpha where its second sample is channel 15, else 3; 8 bits |
    | UASTC | 4 with alpha where its sample is channel 3 (RGBA), else 3; 8 bits |
    | any other at 128 or more | as uncompressed, at 8 bits |

- **Refused,** as libktx refuses a file:

  | kind | when |
  |---|---|
  | `Signature` | the file does not start with KTX2's identifier, `«KTX 20»\r\n\x1A\n`, at the first byte that differs |
  | `Truncated` | the file ends before its 80-byte header or its level index, or before a region the index names: the DFD, the key/value data, the supercompression global data or a level, each at the file's end |
  | `Unsupported` | a KTX 1 file, at byte 5; a `vkFormat` past libktx's list; an array of 3D textures; a supercompression scheme past 4; a DFD `interpretDFD` cannot read (no sample, a second plane, a sample position, mixed signed or float channels, a channel id it does not know, a channel's samples neither one byte before another nor, unpacked, straight after, a channel met again, or a colour model but RGBSDA or YUVSDA), at the sample or field |
  | `Header` | a prohibited `vkFormat` (a scaled or multi-planar format); one with BasisLZ or the UASTC HDR intermediate; a width of 0, or a depth without a height; a cube map that is not 2D and square, or faces but 1 and 6; more levels than 32 or than the size halves to; a level whose length is not its uncompressed length with no supercompression, or one outside the levels' span; a DFD at no offset, under 16 bytes, not straight after the level index, or whose total is not its length; a first block that is not a Khronos basic block of version 2, blocks that do not fill the DFD, one whose size is not a multiple of 4, a DFD under 44 bytes or a basic block under 24; a rebuilt `bytesPlane0` past 255; a depth format of more than two samples; a basic block not 24 bytes and whole samples; a transfer function past 19, or not sRGB's for an sRGB format, or sRGB's for a format with an sRGB variant; BasisLZ without ETC1S or the UASTC HDR intermediate without its model; no sample; ETC1S or UASTC of too many samples or not 4 by 4 blocks; a 16-byte block format whose block is not 16 bytes; key/value data not straight after the DFD, an entry past it, a key without its NUL, empty or opened by a byte-order mark, a `KTXorientation` not one letter a dimension, a `KTXanimData` not 12 bytes or on no array, or either given twice; key/value data or supercompression global data at an offset with no length; supercompression global data with no scheme that takes it, or none where BasisLZ or the UASTC HDR intermediate needs it |
  | `Limit` | a width, height, depth or layer count past the target's `isize`, 2³¹ on wasm32 |

  It is stricter than libktx in five places, each where libktx reads bytes other than the ones the file names, or has
  no single answer: the DFD where the specification puts it, straight after the level index, where libktx reads it
  from there whatever its offset says; every level within the levels' span, where libktx's check wraps around below
  the smallest level's offset; a descriptor block's size a multiple of 4, as the specification requires, where
  libktx's walk steps by the size's whole words; a basic block of at least 24 bytes before its samples are counted,
  where libktx's count wraps around and `interpretDFD` reads past the DFD; and a `KTXorientation` or `KTXanimData`
  given once, as the specification requires, where which of a key's entries libktx finds depends on its hash table.

## KTX2's decode

`image::ktx2::decode(bytes:, options:) -> Result<TextureData, ImageError>` transcodes a KTX2 on the thread that calls:
glTF's two kinds (`KHR_texture_basisu`), ETC1S under BasisLZ and UASTC, stored as it is or under Zstandard, flat, with
the mip levels the file holds. The blocks are Basis Universal's to transcode, from its own source at `6d1d5f2`, vendored
(`third_party/VENDORED.md`), and what comes out is byte for byte what its own reader and libktx give on x86-64, on every
platform: its float arithmetic is compiled with `-ffp-contract=off`, since an ARM Mac's compiler would otherwise round
it another way.

- **The format a file becomes** is the best the device takes, as Khronos' KTX Developer Guide ranks them:

  | the file | with `astc` | with `etc2` | with `bc` | with none of its own |
  |---|---|---|---|---|
  | UASTC | `Astc4x4Unorm` | | else `Bc7RgbaUnorm` | `Rgba8Unorm` |
  | ETC1S | | `Etc2Rgb8Unorm`, or `Etc2Rgba8Unorm` with alpha | else `Bc7RgbaUnorm` | `Rgba8Unorm` |

  A texture whose width or height is not a multiple of 4 is `Rgba8Unorm`, since WebGPU makes no compressed one.
- **Alpha** is there where UASTC's samples are RGBA or RRRG, or ETC1S has a second slice, and is `Premultiplied` where the
  DFD says so, else `Straight`. Where a file of one or two channels holds them is its encoder's choice: most often the
  first in red, green and blue, and the second in alpha.
- **`levels()`** is the file's, 1 where it asks for them to be generated. `KTXorientation` and `KTXswizzle` are not
  applied: glTF has a file hold neither, or the ones that change nothing.
- **`request(bytes:, options:)`** gives an `image::TextureRequest`, a `DecodeRequest` of a texture: `poll()` is a
  `TextureStatus`, `Pending`, `Ready(texture)` once, or `Failed(error)`, and `Failed` with `Taken` after `Ready`.
  Natively it answers at its first poll. **`requestOn(bytes:, options:, workers:)`** hands the transcode natively to the
  program's own threads (§ Decode jobs).
- **On the web** both are transcoded by a Web Worker, so a page's frame is held for the copy alone. The file is planned on
  the page, so all but what its blocks alone can say is refused at the first poll.
  - The worker runs the program's own wasm, fetched again from the browser's cache, in a memory of its own, and calls the
    transcoder in it by itself. A page has at most two, made as files are asked for and ended once there has been nothing
    for a second. A request dropped gives up its texture.
  - Where a page can make no worker, the thread that polls transcodes, one file each turn of its event loop. That is
    where its Content-Security-Policy allows no worker from `blob:`, where the program is built with threads (its memory
    is then shared), and node.
  - `decode` transcodes on the page, whose frame waits for it: up to 160 ms for a texture of 2048 by 2048.
  - A program pays for the transcoder, about 85 KB of wasm at `--release`, where it reaches a KTX2's decode or request, and
    not for importing them.
- **`Limit`** counts the texture and what is held beside it: UASTC's largest level with Zstandard's undone; ETC1S's
  codebooks, 8 bytes an endpoint and 11 a selector, and 8 bytes for each block across; and through a request on the web
  the texture three times over and the file once more. The transcoder's working tables, under 400 KB for any file, are not counted.
- **Refused:** what its header read refuses, then, each at its byte and naming no chunk:

  | kind | when |
  |---|---|
  | `Unsupported` | a `vkFormat`, so a format stored as it is; a 1D or 3D texture, an array, a cube map; a colour model but ETC1S and UASTC, Basis Universal's HDR kinds among them; UASTC under zlib |
  | `Header` | a UASTC level whose size, once Zstandard's is undone, is not its blocks'; ETC1S's global data too short for its levels or its codebooks, or with none of one; a slice that is empty, or past its level; a second slice that is neither alpha nor green |
  | `Data` | a level its transcoder cannot read, at the level's first byte: a Zstandard frame that is not one or is another size, a UASTC block of the mode the format reserves, an ETC1S slice whose codes run out or name no codebook entry; or codebooks it cannot, at their first byte |
  | `Limit` | what the decode holds by the file, past `maxBytes`, or a level of 2 GiB, at the width and before any is allocated |

  Most of a level's bits have no wrong value, so a damaged file is often a damaged picture, as with every reader of
  it. A KTX2 holds no checksum but the one a Zstandard frame may.

## PNG encoding

`image::png::encode(image:, options:) -> Result<DynamicArray<uint8>, ImageError>` writes an image as a PNG file:

```kama
import { image::png::encode, image::png::EncodeOptions };

Result<DynamicArray<uint8>, ImageError> r = encode(image: img, options: EncodeOptions.archival());
```

- **The bytes depend only on the image and the options,** on every target, for one kama version, and with `archival()`
  across kama versions too. The gate holds every leg's bytes for a fixed set of images to each other's, and
  `archival()`'s to the lengths and CRC-32s written in the tests.
- **`EncodeOptions`** (`image::png`), a value: `level`, std's `DeflateLevel`, and `filter`, a `Filter`.
  - `standard()`, the default: `Level6` and `Adaptive`;
  - `archival()`: `Frozen` and `Adaptive`, for a file kept in a repository, such as a golden image.
- **`Filter`:** `Adaptive` takes for each row the filter libpng 1.6.50's writer takes with all five allowed: the least
  sum of the filtered bytes, each read as a signed number; None, Sub, Up, Average and Paeth tried in that order, and the
  earlier kept on a tie; an image one row high allows only None and Sub, and one a column wide only None and Up. `None`,
  `Sub`, `Up`, `Average` and `Paeth` are that one filter on every row.
- **The image as it is held,** at 8 or 16 bits (16-bit samples big-endian), with no palette, no depth below 8 and no
  interlacing; an opaque image's alpha channel is not written:

  | format | `Straight` | `Opaque` |
  |---|---|---|
  | `R8Unorm`, `R16Unorm` | grey | grey |
  | `Rg8Unorm`, `Rg16Unorm` | grey with alpha | grey |
  | `Rgba8Unorm`, `Rgba16Unorm` | RGBA | RGB |

- **The image data** is deflated at the options' level into `IDAT` chunks of 65,536 bytes, together, the last no longer.
- **The chunks,** in libpng's order: `IHDR`, `cLLI`, `mDCV`, `cICP`, `iCCP`, `sRGB`, `gAMA`, `cHRM`, `eXIf`, `IDAT`,
  `IEND`. Never `tIME` or text.
- **A file decodes back to the image's colour space, with everything the image carries:**
  - what it carries is written back as it is: its cICP, its ICC profile and the profile's name (deflated at the
    options' level), its rendering intent as `sRGB`, its Exif data, its mastering display and its content light levels;
  - where nothing it carries gives its colour space, the colour space is written: sRGB as `sRGB` (intent perceptual)
    with a `gAMA` of 45455 and BT.709's `cHRM` beside it, as the PNG Third Edition recommends; linear sRGB, Display P3,
    and BT.2020 with PQ or HLG as a `cICP`; a gamma as `gAMA` and chromaticities as `cHRM`, a named set's when the
    colour space holds none; `Unspecified` as nothing.
- **Refused:**

  | kind | when |
  |---|---|
  | `Unsupported` | premultiplied alpha, or float samples (`Rgba16Float`, `Rgba32Float`): `convert(to:)` gives a unorm format |
  | `Truncated` | an image with any of its picture missing, `isPartial()` |
  | `Header` | a width or height past 2³¹ − 1 |
  | `Metadata`, in `cICP` | a cICP whose matrix is not 0 |
  | `Metadata`, in `iCCP` | a profile libpng would not keep on the colour type written (an RGB profile for colour, a grey one for grey), or a name that is not 1 to 79 printable Latin-1 characters with no leading, trailing or double space |
  | `Metadata`, in `eXIf` | Exif data that does not start `II*\0` or `MM\0*` |
  | `Metadata` | a colour space the chunks cannot give back: an ICC colour space with no profile, sRGB beside a profile or a cICP that names another space, sRGB's curve with no primaries, a gamma of 0, custom primaries without chromaticities or with a negative one |

## Tests

`tools/test.sh` is the gate: the roadmap's shape (`tools/check-roadmap.sh`), `kama check` on the package and its tests,
then `tests/`, one program, built debug and release and run natively, and built for the web and run under node with its
fixtures embedded: 4,552 cases natively and 4,331 under node, with 148 more there of KTX2's requests. On the web its page's
cases, 879 of JPEG and 226 of KTX2, are run headless in each browser `tools/browsers.mjs` finds, the pinned Firefox and
Chrome for Testing on CI. Last, every leg's encoded bytes for the encoder's fixed set are held to
each other's:

- **Every fixture held to libpng's answer:** PngSuite 2017jul19's 176 files (`tests/fixtures/pngsuite/`, with its
  licence) and 40 crafted cases (`tests/fixtures/crafted/`, written by `tools/reference/craft.mjs`):
  - each decoded one has the same size, format, alpha and samples (their CRC-32) as libpng 1.6.59 decodes it;
  - each also has what libpng keeps of its colour chunks (the profile and Exif data by CRC-32, the cICP code points,
    mDCV by CRC-32, cLLI), and the colour space they give by the precedence above;
  - each is decoded again with `keepGrey`: a grey one has the format and samples libpng gives it without
    `png_set_gray_to_rgb` (54 of them), and any other is unchanged;
  - each refused one has the kind of error libpng's words name;
  - each decoded one is encoded with `standard()` and `archival()`, and kept grey, and decoded again to the same
    format, alpha, samples, colour space and metadata, exactly;
  - each row's filter under `Adaptive` is the one libpng 1.6.59's writer chooses for the same rows with all five
    filters allowed (expected.c's `chosen_filters` writes them, inflates its own image data and records each row's
    filter byte), kept grey too. Two crafted cases, one row high and one column wide, halve their samples from pixel to
    pixel, so Average would win on them were it allowed.

  The expectations are `tests/src/expected.kama`, written on purpose by `tools/reference/run.sh` from
  `tools/reference/expected.c`, never by the gate.
- **The refusals no fixture reaches,** each on a PNG built byte by byte (`tests/src/strict.kama`): each limit, the
  chunk rules, IHDR's other fields, `tRNS` kept and dropped, image data that is malformed or the wrong length, a pixel
  past the palette's end, an error's message, and an image built from samples that do not fit it.
- **The colour chunks' rules no fixture reaches** (`tests/src/colour.kama`):
  - each libpng check on an ICC profile, one field at a time;
  - a profile's compression method and name, a Latin-1 name, and a profile that inflates past `maxChunkBytes`;
  - the tolerance a named set of chromaticities is matched within;
  - a cICP this package does not name;
  - a gAMA of 0, out of place, or repeated, and one after a gAMA of 0;
  - Exif repeated, short, or past `maxBytes`;
  - mDCV and cLLI of the wrong length.
- **The header read of any format** (`tests/src/info.kama`): every fixture read as any format and as a PNG, to the
  same facts or the same refusal; each colour type's channels and bits, with and without a `tRNS`; the pixels' shape,
  the frames and the colour space; and what is refused before a format's reader, and passed on from PNG's.
- **JPEG's header read** (`tests/src/jpeg.kama`, on JPEGs built marker by marker): each fact, the ICC profile's
  numbering, what is passed over, each refusal above at its byte, the two stricter places with glTF-Validator's own
  `invalid_image_data.jpg`, its `cyan.jpg` to its frame header read as the validator reads it, the same files read as
  any format, and every single-bit flip and every cut of a header read or refused with no trap.
- **JPEG decoding** (`tests/src/jpegdecode.kama`), on the 104 fixtures of `tests/fixtures/jpeg/`, which
  `tools/reference/jpeg.sh` writes with libjpeg-turbo 3.2.2's `cjpeg` from images `craft-jpeg.mjs` draws, or derives
  from another by editing its markers and scans (`derive-jpeg.mjs`), each answered at its first poll natively, and
  under node, with no browser to ask, by the web's check, which refuses the damaged ones and passes the rest:
  - 78 sound ones, the colour model's every branch among them, held to libjpeg-turbo's size, format and samples (their
    CRC-32) as `expected-jpeg.c` decodes them, with `keepGrey` to its grey samples where it is one component, with
    `partial` the same and not partial, and `Taken` at the next poll;
  - every cut of each, from its first scan's first data byte: with `partial`, libjpeg-turbo's picture and whether any
    of it is missing, one digest a fixture (`imagetests --cuts <file>` and `expected-jpeg --cuts` print each cut's), and
    without it `Truncated` at the cut; and every cut before that byte refused alike with `partial` and without;
  - 26 damaged ones, refused as the kind libjpeg-turbo's first warning or refusal gives and at the byte its edit put the fault,
    with `keepGrey`, with `partial` and with `partial` a byte short; the one that is only cut gives its picture there;
  - what may not follow a scan, each refused at its byte with `partial` and without, and what is read past there, the
    picture whole;
  - the limit each kind of file needs, worked out by hand, decoded within and refused a byte under, and a frame header
    of 65,500 by 65,500 refused within the default limit, each as `Limit` at the frame header.
- **Decode jobs** (`tests/src/workers.kama`), on workers that run nothing until a case says so: a JPEG and a PNG, grey
  ones with `keepGrey`, one past its limit and a damaged one, each `Pending` until its job runs and then what the same
  file gives alone, its bytes gone by then; a job dropped unrun; workers held while a request is pending and let go of
  once it is answered; and 200 jobs whose requests are dropped, in under a quarter of the time 200 decodes take. Then
  every JPEG fixture on four isolates at once (`threads_native.kama`). On the web no job is handed over.
- **JPEG's check on the web:** node's answer to every single-bit flip of every fixture, 772,432 of them, held to the
  native decoder's (`tools/web-check.mjs`): what the native decoder reads is passed, and what it refuses is refused
  alike, but for a fault in a scan's coded data.
- **JPEG on a page** (`tests/src/page_web.kama`, `imagetests --page`), decoded by its browser, in a debug build and a
  release build:
  - every sound fixture libjpeg-turbo's byte for byte, plain, with `keepGrey` and with `partial`, an Exif orientation
    and an ICC profile among them;
  - every damaged one refused by the check at once, or, its fault inside a scan's coded data, drawn or refused as
    `Data`;
  - 128 cuts of 13 fixtures, with `partial`, held to libjpeg-turbo's pictures pixel by pixel
    (`tests/fixtures/jpeg-pictures/`, by `jpeg-pictures.mjs`, which the native leg is held to exactly) but for one MCU
    and a pixel about it;
  - a picture 32,769 across and one as far down, past the longest side Chromium makes a `VideoFrame` of;
  - how many bytes the browser is handed of a plain file, one cut short, one with a second file after it, and ones with
    a comment and an APP5, an Exif orientation or an ICC profile;
  - a browser unlike these (`tests/js/imagetests.js`): one with no `VideoFrame` or no `createImageBitmap`, one that
    refuses a file, gives a picture of another size, makes no frame, copies none, or gives its samples in each order a
    frame may have;
  - every bitmap and frame closed, and no picture held once its request is dropped, answered or not.
- **WebP's header read** (`tests/src/webp.kama`, on WebPs built chunk by chunk): each fact, the ICC profile, an
  animation's frames, what is passed over, each refusal above at its byte and chunk, the stricter place, glTF-Validator's
  four WebP files and three libwebp's encoder made, read as Pillow reads them through libwebp's demuxer, the same files
  read as any format, and every single-bit flip and every cut of three of them read or refused with no trap.
- **KTX2's header read** (`tests/src/ktx2.kama`, on 32 files `ktx create` wrote and 191 crafted field by field,
  `tools/reference/ktx2-real.sh` and `craft-ktx2.mjs`): each file's facts or its refusal's kind and byte; each held to
  libktx's answer, its facts or its refusal's kind (`tests/src/expected_ktx2.kama`, from `tools/reference/ktx2.sh`),
  but the five stricter places, each listed with its reason and each required to differ, and a file shorter than the
  identifier that is not KTX2's, `Signature` where libktx finds it cut short; 306 `vkFormat`s, each libktx's
  `vkformat_enum.h` names, each from 0 to 200 and ten others, on an sRGB file and a linear one, read where libktx
  reads it and refused as libktx's error names where it refuses it, 612 in all; a width, height, depth or layer count
  of 2³¹ read as libktx reads it where `isize` holds it, and refused as `Limit` at its field on wasm32; the same files
  read as any format; and every single-bit flip and every cut of five of them read or refused with no trap.
- **KTX2 decoding** (`tests/src/textures.kama`), on 20 files `ktx create` encodes, both kinds, of one to four channels,
  with mip levels and without, under Zstandard and not, 1 by 1 to 64 by 64 (`tests/fixtures/ktx2/textures/`, by
  `tools/reference/ktx2-textures.sh`):
  - each in every format it can become, 60 in all, held to what Basis Universal's own KTX2 reader, which this package does
    not build, makes of it at the vendored commit, unpatched, level by level by CRC-32 (`expected_textures.kama`); the
    script holds that to libktx's answer, whose reader and copy of the transcoder are its own, and none differs. Each
    again from an odd address;
  - the format each kind becomes for each of the eight sets of features a device may have; its levels' sizes and rows;
  - every file the header read's cases hold, decoded, or refused where its kind or its header says so; each refusal above
    at its byte; the least `maxBytes` of each kind, worked out by hand; and a texture built from bytes, of each shape;
  - a file crafted so that Basis Universal before its fix of 2026-12-24 reads past a table's end, which AddressSanitizer
    reports with that header put back and not with this one;
  - every flip and cut of four files, whose textures' CRC-32s are the same on every leg.
- **KTX2's requests** (`tests/src/texturerequests.kama`, `threads_native.kama`): natively as decode jobs are, then all 60
  on four isolates at once, before any other transcode, so the transcoder's tables are filled by whichever is first. On
  the web (`texturepage_web.kama`): `imagetests --textures`, in each browser, 226 cases, debug and release, and
  `--textures=node` under node, 148, on its one thread:
  - all 60, three damaged files and one of 2048 by 2048, which a worker's memory grows for, asked at once, by two workers
    and no more, each held to `decode`'s answer;
  - requests dropped; the least `maxBytes` of a request; the workers ended at rest, not where they are given files within the
    second, and made again;
  - a browser unlike these (`tests/js/texturetests.js`): with no `Worker`, one whose worker finds no wasm or never starts,
    each file then the page's, one a tick; one whose worker ends at a file; and one whose server gives the wasm no media
    type.
- **What the transcoder adds to a page that never asks for a KTX2** (`tests/unasked`): the same program built for the web at
  `--release` with what could ask for one and without, its wasm within 2 KB of the other's.
- **The header read** (`tests/src/header.kama`): every fixture's header against its decode (size, depth, colour type,
  interlacing, palette, alpha, colour space, and a refusal of the same kind, byte and chunk wherever the header read
  refuses); each colour type's alpha, with a `tRNS` before the data and after it; `pHYs` and `acTL` read, absent, out
  of place, the wrong length, with a bad CRC, repeated, and after a broken one, and an `acTL` of no frames; and where the
  read stops: a cut before and inside its first `IDAT`, a palette image with no `PLTE`, a bad `IDAT` CRC, image data
  that does not inflate, a `PLTE` after the data, no PNG signature, and a header past its limits.
- **`convert(to:)`** (`tests/src/convert.kama`): every 8-bit value to 16 bits and every 16-bit value to 8, half floats
  from known float32 values (a tie, the largest finite, infinity, the smallest subnormal) and back, clamping and NaN,
  each channel mapping, the refusals, and the metadata kept.
- **`partial`** (`tests/src/partial.kama`, on files whose data is stored, so a cut lands on a known row): a cut in a
  row, a cut after the image data, a whole file, an Adam7 file cut after two passes, a cut before any image data, data
  corrupt before the cut, data short in a whole file, and a partial image converted.
- **The encoder** (`tests/src/encode.kama`): each fixed filter on every row, at 1, 2, 3, 4, 6 and 8 bytes a pixel, on
  13 × 7, 13 × 1 and 1 × 7 images; the colour type and depth each format and alpha mode are written as; an opaque
  image's alpha not written, whatever it holds; noise cut into IDAT chunks of exactly 65,536 bytes; and the refusals.
- **The colour chunks written** (`tests/src/encodecolour.kama`): each colour space's exact chunk list and data, in
  libpng's order; what an image carries written back and decoded again; and each `Metadata` refusal.
- **The promise** (`tests/src/promise.kama`): a fixed set (every colour type at 8 and 16 bits, sRGB and PQ chunks, a
  profile, a smooth gradient and noise across two IDAT chunks) is encoded with both options. `archival()`'s length and
  CRC-32 are written down for each, and each leg prints an `encoded` line for both, which `tools/test.sh` holds to every
  other leg's: native debug, native release, and wasm at kama's `-Oz`.
- **libpng reads every file the encoder writes** (`tools/reference/encoded.sh`, run on purpose, since the gate has no
  libpng): each fixture encoded with `archival()`, and each grey one kept grey, is decoded by libpng 1.6.59 with any
  warning a failure, and libpng's answer on it is its answer on the fixture: size, format, alpha, samples, colour
  chunks and each row's chosen filter (`tools/reference/compare.mjs`). On 2026-11-14, all 254 files (200, and 54
  kept grey) were read with no warning, and none differed.
- **The sweep** (`tests/src/sweep.kama`, `imagetests --sweep=K/N`), natively in debug and in release, in a part for each
  processor, whose decodes the gate adds up to all there are. Of the PNGs, every single-bit flip
  and every truncation of every fixture libpng decodes (crafted ones up to 3 KB), each truncation again with `partial`,
  1,323,740 decodes, with no trap. Each flip and each whole-file truncation has its header read too, held to the decode
  as above: a refusal of the same kind, byte and chunk, or, where the decode alone refuses, at or past the first
  `IDAT`. A flip
  inside a chunk's type or data has the chunk's CRC put right first, as libpng's OSS-Fuzz harness has libpng ignore
  CRCs, so the flip reaches the code behind the check. The debug build compiles the package and std at the release
  level (`debug.optimize` in `tests/kama.json`), which keeps kama's overflow traps and bounds checks: about 24 s a leg
  on the Windows box in one part, where `-O0` took 405 s.

  Of the JPEGs, every single-bit flip of all 99 fixtures, decoded without `partial` and with it, 1,458,416 decodes, with
  no trap:
  - without it, held to libjpeg-turbo's answer: the same picture where it reads the file with no warning but those read
    past, and refused where it warns or refuses. The reference gives a digest a fixture, and `tools/reference/flips.sh`,
    run on purpose, shows which flip one differs by and holds the byte of a fault inside a scan too;
  - with it, the same picture and not partial where the file decodes, the same refusal where it is refused for anything
    but its end, and a picture or `Truncated` where it ends early;
  - and its header read refused only as the decode refuses it, of the same kind at the same byte.

  Of the textures (`tests/src/texturesweep.kama`), every single-bit flip and every truncation of each file, in every format
  it can become, 631,863 decodes, with no trap, and no truncated file read.
