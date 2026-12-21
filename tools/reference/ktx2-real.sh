#!/usr/bin/env bash
# Writes tests/fixtures/ktx2/real/*.ktx2: KTX2 files made by Khronos' own `ktx create` (KTX-Software), so KTX2's header
# read is held to the DFDs, the level indexes and the key/value data its encoder writes. Each file's pixels are bytes of
# no meaning; a header read never reads them. `--testrun` keeps the tool's version out of KTXwriter, so a rerun with the
# same KTX-Software writes the same bytes. Run on purpose, never by the gate: its output is committed, and
# tools/reference/ktx2.sh then records libktx's answer for each file.
#
#   KTX=<KTX-Software build>/Release/ktx tools/reference/ktx2-real.sh
#
# KTX-Software at 7078dfd, built with:
#   cmake -S . -B <build> -DCMAKE_BUILD_TYPE=Release -DKTX_FEATURE_TESTS=OFF -DKTX_FEATURE_TOOLS=ON \
#         -DKTX_FEATURE_GL_UPLOAD=OFF -DKTX_FEATURE_VK_UPLOAD=OFF -DBUILD_SHARED_LIBS=OFF
#   cmake --build <build> -j 8
set -euo pipefail
cd "$(dirname "$0")/../.."
KTX="${KTX:-ktx}"
out=tests/fixtures/ktx2/real
rm -rf "$out"
mkdir -p "$out"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# `raw <file> <bytes> <seed>`: bytes that vary, so no encoder takes a short cut over a flat image.
raw() { node -e "const b=Buffer.alloc($2); for (let i=0;i<b.length;i++) b[i]=(i*53+$3)&255; require('fs').writeFileSync('$1',b)"; }
# `make <name> <format> <bytes per image> <images> <ktx create's options...>`
make() {
    local name="$1" format="$2" bytes="$3" images="$4"; shift 4
    local inputs=()
    for ((i = 0; i < images; i++)); do raw "$tmp/$name.$i.raw" "$bytes" $((17 + i)); inputs+=("$tmp/$name.$i.raw"); done
    "$KTX" create --testrun --raw --format "$format" "$@" "${inputs[@]}" "$out/$name.ktx2"
}
# A mip chain's images differ in size, one input a level, largest first.
mips() {
    raw "$tmp/m0.raw" 64 17; raw "$tmp/m1.raw" 16 18; raw "$tmp/m2.raw" 4 19
    "$KTX" create --testrun --raw --format R8G8B8A8_UNORM --width 4 --height 4 --levels 3 \
        "$tmp/m0.raw" "$tmp/m1.raw" "$tmp/m2.raw" "$out/mips.ktx2"
}

make r8          R8_UNORM                    16  1 --width 4 --height 4
make rgba8-srgb  R8G8B8A8_SRGB              256  1 --width 8 --height 8
make rgb565      R5G6B5_UNORM_PACK16         32  1 --width 4 --height 4
make rgba16f     R16G16B16A16_SFLOAT        128  1 --width 4 --height 4
make e5b9g9r9    E5B9G9R9_UFLOAT_PACK32      64  1 --width 4 --height 4
make d32         D32_SFLOAT                  64  1 --width 4 --height 4
make d24s8       D24_UNORM_S8_UINT           64  1 --width 4 --height 4
make s8          S8_UINT                     16  1 --width 4 --height 4
make yuv422      G8B8G8R8_422_UNORM          32  1 --width 4 --height 4
make bc1-rgb     BC1_RGB_UNORM_BLOCK          8  1 --width 4 --height 4
make bc1-rgba    BC1_RGBA_SRGB_BLOCK          8  1 --width 4 --height 4
make bc4         BC4_UNORM_BLOCK              8  1 --width 4 --height 4
make bc5         BC5_UNORM_BLOCK             16  1 --width 4 --height 4
make bc6h        BC6H_UFLOAT_BLOCK           16  1 --width 4 --height 4
make bc7         BC7_SRGB_BLOCK              16  1 --width 4 --height 4
make etc2-rgb    ETC2_R8G8B8_SRGB_BLOCK       8  1 --width 4 --height 4
make etc2-rgba   ETC2_R8G8B8A8_UNORM_BLOCK   16  1 --width 4 --height 4
make etc2-rgba1  ETC2_R8G8B8A1_UNORM_BLOCK    8  1 --width 4 --height 4
make eac-r11     EAC_R11_UNORM_BLOCK          8  1 --width 4 --height 4
make eac-rg11    EAC_R11G11_SNORM_BLOCK      16  1 --width 4 --height 4
make astc        ASTC_4x4_SRGB_BLOCK         16  1 --width 4 --height 4
make astc-hdr    ASTC_4x4_SFLOAT_BLOCK       16  1 --width 4 --height 4
make cube        R8G8B8A8_SRGB               64  6 --width 4 --height 4 --cubemap
make array       R8G8B8A8_SRGB               64  3 --width 4 --height 4 --layers 3
make volume      R8_UNORM                    16  2 --width 4 --height 4 --depth 2
make line        R8G8B8A8_UNORM              16  1 --width 4 --height 1 --1d
make zstd        R8G8B8A8_SRGB              256  1 --width 8 --height 8 --zstd 3
make zlib        R8G8B8A8_SRGB              256  1 --width 8 --height 8 --zlib 3
make etc1s-rgba  R8G8B8A8_SRGB              256  1 --width 8 --height 8 --encode basis-lz
make etc1s-rgb   R8G8B8_SRGB                192  1 --width 8 --height 8 --encode basis-lz
make uastc-zstd  R8G8B8A8_SRGB              256  1 --width 8 --height 8 --encode uastc --zstd 3
mips
echo "wrote $(ls "$out" | wc -l) files to $out"
