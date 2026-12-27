#!/usr/bin/env bash
# Writes the JPEG fixtures and their expectations (AGENTS.image.md § Decided, 7 and 9): libjpeg-turbo, cloned at the
# commit below and built without SIMD, as the tests are held to it, and without arithmetic coding, as Chromium and
# Firefox build theirs, which so pass a DAC segment over by its length; the source images craft-jpeg.mjs draws; each
# fixture of jpeg-fixtures.txt written by its cjpeg into tests/fixtures/jpeg/; and tests/src/expected_jpeg.kama,
# libjpeg-turbo's answer on each (expected-jpeg.c), each damaged one's byte held to where derive-jpeg.mjs put its fault
# (check-damage.mjs); and tests/fixtures/jpeg-pictures/, the pictures held pixel by pixel (jpeg-pictures.mjs). Run on
# purpose, never by the gate: its output is committed, so a libjpeg-turbo that answered otherwise shows as a diff to
# review. Needs git, cmake, a C compiler and node.
set -euo pipefail
cd "$(dirname "$0")/../.."
LJT_VERSION=3.2.2
LJT_COMMIT=1c00544ba99ec151c3f4aa3c93c099f9079950cc
ref=out/reference/jpeg
src=$ref/libjpeg-turbo
mkdir -p "$ref"
if [ ! -d "$src/.git" ]; then
    git clone -q --depth 1 --branch "$LJT_VERSION" https://github.com/libjpeg-turbo/libjpeg-turbo "$src"
fi
[ "$(git -C "$src" rev-parse HEAD)" = "$LJT_COMMIT" ] || { echo "jpeg.sh: libjpeg-turbo is not at $LJT_COMMIT" >&2; exit 1; }
cmake -S "$src" -B "$ref/build" -DWITH_SIMD=0 -DWITH_ARITH_ENC=0 -DWITH_ARITH_DEC=0 -DENABLE_SHARED=0 -DCMAKE_BUILD_TYPE=Release > "$ref/cmake.log"
cmake --build "$ref/build" --target jpeg-static cjpeg-static -j 4 > "$ref/build.log"
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) EXE=.exe ;; *) EXE= ;; esac
node tools/reference/craft-jpeg.mjs "$ref/sources"
out=tests/fixtures/jpeg
rm -rf "$out"
mkdir -p "$out"
: > "$ref/damage.txt"
# a source that is a fixture already written is the one this fixture is derived from, its option the edit
while read -r name source options; do
    case "$name" in ''|'#'*) continue ;; esac
    case "$source" in
        *.jpg) node tools/reference/derive-jpeg.mjs "$out/$source" "$out/$name.jpg" "$options" >> "$ref/damage.txt" ;;
        # shellcheck disable=SC2086 # the options are words
        *) "$ref/build/cjpeg-static$EXE" $options -outfile "$out/$name.jpg" "$ref/sources/$source" ;;
    esac
done < tools/reference/jpeg-fixtures.txt
"${CC:-cc}" -O2 -I "$src/src" -I "$ref/build" -o "$ref/expected-jpeg$EXE" tools/reference/expected-jpeg.c "$ref/build/libjpeg.a" ${LDFLAGS:-}
# tr: a C runtime that writes text as CRLF (Windows') would otherwise give the file another line ending each time
LJT_VERSION="$LJT_VERSION (${LJT_COMMIT:0:7})" "$ref/expected-jpeg$EXE" "$out"/*.jpg | tr -d '\r' > tests/src/expected_jpeg.kama
node tools/reference/jpeg-pictures.mjs "$ref/expected-jpeg$EXE" "$out" tools/reference/jpeg-cuts.txt "$ref/sources" "$ref/build/cjpeg-static$EXE" tests/fixtures/jpeg-pictures tests/src/expected_cuts.kama
node tools/reference/check-damage.mjs "$ref/damage.txt" tests/src/expected_jpeg.kama
echo "wrote tests/src/expected_jpeg.kama: $(grep -c 't.decoded' tests/src/expected_jpeg.kama) decoded, $(grep -c 't.grey' tests/src/expected_jpeg.kama) kept grey, $(grep -c 't.damaged' tests/src/expected_jpeg.kama) damaged"
