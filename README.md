# @kama/image

Image codecs for [kama](https://kama-lang.org), on every target kama builds for, the web included. **PNG decodes and
encodes today, a JPEG decodes, on the web by the browser, and a PNG's, a JPEG's, a WebP's or a KTX2's header reads
alone;** KTX2, Radiance HDR, OpenEXR, WebP, AVIF and the rest follow, in the order [ROADMAP.md](ROADMAP.md) gives. It
names no engine and needs no GPU, so a tool, a server, a content pipeline and a renderer use it alike.

```sh
kama pkg add kama.json @kama/image --version ^0.1.3     # from the official registry, registry.kama-lang.org
```

Needs **kama ≥ 0.9.1111**, declared as `"kama": ">=0.9.1111"` in the manifest, so an older compiler is refused by name
rather than failing inside the source.

```kama
import { core::println, std::collections::ConstView, std::collections::DynamicArray,
         image::Image, image::ImageError, image::DecodeOptions,
         image::png::decode, image::png::encode, image::png::EncodeOptions };

// A PNG's bytes in, and the same image written again with archival(): a file to keep in a repository.
fn Result<DynamicArray<uint8>, ImageError> rewrite(ConstView<uint8> file) {
    Result<Image, ImageError> decoded = decode(bytes: file, options: DecodeOptions.defaults());
    match (give decoded) {
        case Ok(value: img): {
            isize w = img.width();
            isize h = img.height();
            println(s: "${w} x ${h}");                   // RGBA at the file's own depth, 8 or 16 bits
            borrow img.bytes() as b { /* every sample, ready for the GPU, with no copy */ }
            return encode(image: img, options: EncodeOptions.archival());
        }
        case Err(error: e): { return Result::Err(error: e); }   // e.message(): "chunk CRC in IDAT at byte 148"
    };
}
```

## Modules

| module | what it holds |
|---|---|
| `image` | `Image` and what it is made of: `PixelFormat`, `AlphaMode`, `ColorSpace` (`Primaries`, `Transfer`, `Chromaticities`) and the metadata a file carries (`RenderingIntent`, `Cicp`, `MasteringDisplay`, `ContentLight`); `ImageError` and `ImageErrorKind`; `DecodeOptions` and `DecodeLimits`; `DecodeRequest` and `DecodeStatus`; `ImageInfo` and `ImageFormat`; `Workers` and `Job`, the threads a program hands a decode |
| `image::header` | `readHeader`: any format's `ImageInfo`, by its signature, with no decoder imported; `formatOf`: the format a signature names |
| `image::jpeg` | `request`: a JPEG decoded, as a request polled until it answers, at once natively and once the browser has decoded it on the web; `requestOn`: the same on threads the program hands in; `readHeader` and `JpegHeader`: its facts to its frame header |
| `image::ktx2` | `readHeader`, `Ktx2Header` and `Ktx2Supercompression`: a KTX2's facts as libktx reads them before its pixels |
| `image::png` | `decode`, `requestOn`, `encode`, `EncodeOptions` and `Filter`; `readHeader` and `PngHeader` |
| `image::webp` | `readHeader` and `WebPHeader`: a WebP's facts as libwebp's demuxer reads them, its frames among them |

Each format is a module of its own, so a program carries only the formats it imports.

## What it promises

- **An image says what it holds.** Its `PixelFormat` is named as WebGPU names its texture formats (`Rgba8Unorm`,
  `Rgba16Unorm`, `Rgba32Float`, …), its samples are handed out as bytes with no copy, and it carries its colour space
  and alpha mode, so a renderer never guesses sRGB against linear, or straight alpha against premultiplied.
- **Nothing converts silently.** A 16-bit PNG decodes to 16-bit samples. `convert(to:)` changes the format when a
  program asks.
- **No file ends the program.** A decode is strict, within limits a caller raises or lowers (512 MiB in all by
  default), and a file it refuses is an `ImageError` naming what failed, in which chunk and at which byte.
- **libpng's answer.** Every PngSuite file and 40 crafted cases decode to libpng 1.6.59's pixels and colour chunks, or
  are refused where libpng refuses them. libpng reads every one the encoder writes back with no warning.
- **The same bytes everywhere.** An encode depends only on the image and its options, on every target.
  `EncodeOptions.standard()` is the fast default. `EncodeOptions.archival()` also keeps its bytes across kama versions,
  for a file kept in a repository, such as a golden image.
- **The colour survives a round trip.** The encoder writes the colour chunks (`cICP`, `iCCP`, `sRGB`, `gAMA`, `cHRM`,
  `mDCV`, `cLLI`, `eXIf`) that decode back to the image's colour space with everything it carries, and refuses, as
  `Metadata`, a colour space they could not give back.

## PNG

- **Decoding:** every colour type and bit depth, palettes and `tRNS`, Adam7 interlacing, and an animated PNG's
  default image. Expanded to RGBA at the file's own depth, or kept grey with `DecodeOptions.keepGrey`, for height maps
  and masks. `DecodeOptions.partial` gives what a file that ends early holds of its image, for a viewer.
- **Its header alone:** `readHeader` gives a PNG's size, depth, colour type, palette, alpha and colour space as the
  decode gives them, its pixels' dimensions (`pHYs`) and its frames and plays (`acTL`), reading to its first `IDAT` with
  no pixel decoded, and refuses a file as the decode does up to there.
- **Encoding:** grey, grey with alpha, RGB or RGBA at 8 or 16 bits, as the image holds them (an opaque image's alpha
  channel is not written), with libpng's adaptive filter or any one of the five. Premultiplied alpha and float samples
  are refused, since PNG cannot hold them.
- **On the web too:** this package's own codec decodes and encodes PNG there, as natively. A browser's decoder drops
  16 bits to 8, not the same way in every browser, and accepts files libpng refuses.

## JPEG

- **Decoding:** sequential and progressive files, one component or three, at any whole sampling, with restart intervals
  and block smoothing. Natively the samples are libjpeg-turbo 3.2.2's byte for byte, from a decoder written in kama. On
  the web the browser decodes, once this package has checked the file, so a page carries no decoder of ours.
- **As a request:** `image::jpeg::request` gives a `DecodeRequest`, polled until it answers.
- **Off your main thread:** `requestOn(bytes:, options:, workers:)`, for a JPEG or a PNG, hands the decode to your own
  threads natively, through a contract of one method, `Workers`. This package starts no thread itself, and on the web
  the browser decodes a JPEG off the page's thread already.

[SPEC.md](SPEC.md) is the whole contract: every refusal, every chunk and every limit.

## Nothing is vendored

The package is written in kama, on std's deflate, zlib and CRC-32: no C library, and nothing to install on any target.
A later format that vendors one will say so here.

## Tests

`tests/` is one program, run natively and on the web under node, each in debug and release: 4,012 cases natively and
3,878 on the web, with the page's own cases in Chrome and Firefox, and every leg's encoded bytes held to every other's.
Natively, the sweep decodes every single-bit flip and every truncation of every PNG fixture libpng decodes, 1,323,740
decodes, and makes 1,544,864 more over the JPEG fixtures, reads each one's header too, and fails on a trap or where the
two disagree. The expected answers are written by a script from libpng's and libjpeg-turbo's own decodes, never by hand.
`tools/test.sh`, in the repository, runs all of it.

## License

Licensed under either of [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option. The PngSuite test images
carry their own licence (`tests/fixtures/pngsuite/PngSuite.LICENSE`).
