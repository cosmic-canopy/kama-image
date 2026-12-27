#!/usr/bin/env bash
# Every single-bit flip of every JPEG fixture, this package's answer beside libjpeg-turbo's (AGENTS.image.md § Decided,
# 9): expected-jpeg.c and `imagetests` print a line a flip each, and flips.mjs sorts the pairs and fails on one that
# disagrees. The gate's sweep holds the same answers to a digest a fixture (expected_jpeg.kama's `flips` rows), so this
# shows which flip a digest differs by, and holds the byte each fault is named at too. Run on purpose. Needs
# tools/reference/jpeg.sh run first, node, and kama (KAMA, else the one on PATH).
set -euo pipefail
cd "$(dirname "$0")/../.."
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) EXE=.exe ;; *) EXE= ;; esac
out=out/reference/flips
reference="$PWD/out/reference/jpeg/expected-jpeg$EXE"
ours="$PWD/tests/out/native-release/imagetests$EXE"
[ -x "$reference" ] || { echo "flips.sh: no $reference: run tools/reference/jpeg.sh" >&2; exit 1; }
"${KAMA:-kama}" build tests/kama.json --release -o "$ours" > /dev/null
rm -rf "$out"
mkdir -p "$out"
out="$PWD/$out"
export reference ours out
cd tests
# each name an argument and never `-I{}`, as in tools/test.sh
# shellcheck disable=SC2016 # the inner shell expands them
ls fixtures/jpeg | xargs -P "$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)" -n 1 sh -c \
    '"$reference" --flips "fixtures/jpeg/$1" > "$out/$1.reference" && "$ours" --flips "$1" > "$out/$1.ours"' sh
node ../tools/reference/flips.mjs "$out"
