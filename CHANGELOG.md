# Changelog

All notable changes to `@kama/image`. The format is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
package follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.5] — 2027-01-02

### Changed

- **It needs kama 0.9.1523 or later,** for kama's `const` rules (its KR-532): `ConstView<uint8>` is spelled
  `View<const uint8>` there, and no compiler reads both spellings. The types are the ones they were, so a program
  that names none of them changes nothing but its compiler.

## [0.1.4] — 2026-12-27

### Added

- `image::ktx2::decode`, `request` and `requestOn`: a KTX2 of glTF's two kinds, ETC1S and UASTC, plain or under
  Zstandard, flat, transcoded to ASTC 4x4, BC7, ETC2 or RGBA8, whichever is best of what the device takes, with the
  file's mip levels. What comes out is byte for byte what Basis Universal's own reader and libktx give. On the web a
  request is answered by a Web Worker running the program's own wasm, at most two a page, or by the page's thread, one
  file each turn of its event loop, where a page can make none (IMG-5).
- `image::TextureData`, `TextureFormat`, `TextureOptions`, `TextureRequest` and `TextureStatus`: a texture as a GPU takes
  it, with its depth, layers, faces and mip levels, apart from `Image`, whose samples are pixels.
- Basis Universal's transcoder and its Zstandard decoder, vendored at `6d1d5f2`, and `THIRD-PARTY-NOTICES.md`, which a
  program that decodes a KTX2 carries. A program that does not is the same size as before.

## [0.1.3] — 2026-12-27

There is no 0.1.2: it was never published, and what it held is here.

### Added

- `image::jpeg::request` and `DecodeRequest`: a JPEG decoded, its samples libjpeg-turbo 3.2.2's byte for byte:
  sequential and progressive, one component or three at any whole sampling, restart intervals and block smoothing, with
  `keepGrey`, `partial` and `DecodeLimits`. A damaged file is refused at its byte; rows past the frame's in a file of
  one scan, as some cameras write them, are read past. Natively a decoder written in kama answers at the first poll. On
  the web the browser decodes it, a frame or more later, with no Exif orientation or ICC profile applied, once kama has
  checked the file: a cut or malformed one is refused as natively, and only a fault inside the coded data is the
  browser's to draw or refuse (IMG-4).
- `image::jpeg::requestOn` and `image::png::requestOn`, with the contracts `Workers` and `Job`: natively a decode handed to
  threads of the program's own, answered through the same `DecodeRequest`, and on the web as before, with no thread
  started. `ImageErrorKind::NotRun`, for a job dropped unrun. `Image`, `ImageError`, `DecodeOptions` and what they hold
  are `Sendable` (IMG-16).

### Changed

- `Image.isPartial()` says whether any of the picture is missing, where it said rows are: a JPEG cut short may miss
  detail and no row.

## [0.1.1] — 2026-12-21

### Added

- `image::png::readHeader` and `PngHeader`: a PNG's facts to its first `IDAT`, no pixel decoded: its size, depth,
  colour type, interlacing, palette, alpha and colour space as the decode gives them, `pHYs`'s pixel dimensions and
  `acTL`'s frames and plays. The decode reads its header through the same parse (IMG-14).
- `image::header::readHeader`, `ImageInfo` and `ImageFormat`: a file's facts whatever its format, told by its
  signature: its format, size, channels, bits, alpha, colour space, pixel shape and frames, built from the format's own
  header (`PngHeader.info()`), in a module that imports no decoder.
- `image::jpeg::readHeader` and `JpegHeader`: a JPEG's facts to its frame header, its size, precision, components and
  process, its JFIF density and whether an ICC profile is embedded, refused as libjpeg-turbo refuses it there and
  stricter in two places glTF-Validator refuses; `ImageFormat::Jpeg`.
- `image::webp::readHeader` and `WebPHeader`: a WebP's facts as libwebp's demuxer reads them, which Chrome and Firefox
  read WebP through: its canvas, whether it is extended, lossy or lossless, its alpha, an embedded ICC profile, and an
  animation's frames and loop count, each frame's bitstream header read and none of its pixels; refused as the demuxer
  refuses it, and a `VP8X` of any size but 10 as `WebPGetFeatures` refuses it; `ImageFormat::WebP`, read by
  `image::header::readHeader` from a first byte of `R`.
- `image::ktx2::readHeader`, `Ktx2Header` and `Ktx2Supercompression`: a KTX2's facts as libktx reads them before its
  pixels, the reader Godot 4 reads KTX through: its size with depth, layers, faces and levels, `vkFormat`,
  supercompression scheme, the DFD's colour model, primaries, transfer function and premultiplied alpha, and a
  `KTXanimData` animation; and as an `ImageInfo`, the channels, bits and alpha its DFD's samples give and its colour
  space. Refused as libktx refuses it, and stricter in five places where libktx reads other bytes than the file names
  or has no single answer; `ImageFormat::Ktx2`, read by `image::header::readHeader` from a first byte of `0xAB`.
- `image::header::formatOf`: the format whose whole signature a file starts with, no header read, as WHATWG's MIME
  Sniffing matches an image type and by KTX2's identifier, for holding a declared media type to a file's content.

### Changed

- Needs kama 0.9.1111 or later, `"kama": ">=0.9.1111"`, where 0.1.0 needed 0.9.949: the minimum is raised to the
  compiler this package's CI builds at each bump of it.
- `ImageError.message()` prints a chunk type's digits and spaces, a WebP chunk's (`VP8X`, `VP8 `), where it printed `?`.
- A palette image with no `PLTE` is refused at its first `IDAT`'s type, before that chunk's CRC or a cut inside it is
  read, as libpng's `png_read_info` refuses it: still `ChunkOrder`, now where the header read stops.

## [0.1.0] — 2026-12-06

### Added

- `Image`: a pixel format named as WebGPU names its texture formats, an alpha mode, a colour space and typed samples,
  handed out as bytes or by type with no copy; built from samples with `fromSamples8`, `fromSamples16` and
  `fromSamplesF32`.
- `ImageError` and `ImageErrorKind`: what a decode refuses, at which byte and in which chunk.
- `DecodeOptions` and `DecodeLimits`: what a decode may allocate, the longest chunk it reads, and how many ancillary
  chunks a file may hold.
- `image::png::decode`: every colour type and bit depth, palettes, `tRNS` and Adam7 interlacing, strict, held to
  libpng's pixels on PngSuite and crafted cases.
- The colour chunks: `ColorSpace` by the PNG Third Edition's precedence (cICP, iCCP, sRGB, then gAMA and cHRM), with
  `Gamma`, `Custom` and `IccProfile`, the gamma and the chromaticities; and kept on the image, the ICC profile and its
  name, Exif data, the rendering intent, the cICP code points, the mastering display (`MasteringDisplay`) and the content
  light levels (`ContentLight`).
- `DecodeOptions.keepGrey`: a grey PNG as one channel, or two with alpha.
- `Image.convert(to:)`: another pixel format, sample by sample, with the metadata kept.
- `DecodeOptions.partial` and `Image.isPartial()`: the rows a file that ends early holds, for a viewer.
- The tests' sweep: every single-bit flip and every truncation of every fixture, in debug and in release.
- `image::png::encode` with `EncodeOptions.standard()` and `archival()`, and `Filter`: the image as it is held at 8 or
  16 bits (an opaque image without its alpha), libpng's adaptive filter, IDAT chunks of 65,536 bytes, and the colour
  chunks that decode back to the image's colour space with everything it carries; the same bytes on every target, and
  with `archival()` across kama versions.
- `ImageErrorKind::Metadata`: metadata the format cannot hold, or that contradicts the image's colour space.

### Fixed

- The decoder drops a cICP whose matrix is not 0, and keeps a good colour chunk after a broken one of its type, as
  libpng does.

### Notes

- Seeded with `kama seed` on kama 0.9.947 (2026-11-14). Requires kama 0.9.949.
