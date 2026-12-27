#!/bin/sh
# vendor-basisu.sh — Basis Universal's transcoder and its Zstandard decoder, vendored (AGENTS.package.md, "Vendoring a C
# library"; AGENTS.image.md § Decided, 8, 11 and 12).
#
# It owns third_party/basisu/transcoder/, third_party/basisu/zstd/, their licences and third_party/VENDORED.md. Nothing it
# writes is hand-edited: moving the pin is a change to SHA below, a run, a read of the diff, the reference run again
# (tools/reference/ktx2-textures.sh), and a version bump of the package.
#
# No release is used: the pin is a commit past v2.5, for its fix of an out-of-bounds read, so it is fetched by commit and
# the commit verified. The files are the ones csrc/basisseam.cpp includes under the switches it sets, as the compiler
# lists them, so a pin that includes another one is copied whole or does not compile. third_party/basisu/image.patch,
# this package's and kept in the repository, is applied to the copy; one that no longer applies fails here.
#
#   tools/vendor-basisu.sh            # fetch, copy, patch
#   tools/vendor-basisu.sh --check    # do it aside and compare, changing nothing
set -eu

SHA=6d1d5f299fb03a98040950c35459e26f4a28629b
REPO=https://github.com/BinomialLLC/basis_universal

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
fail() { echo "vendor-basisu: $1" >&2; exit 1; }
for t in git clang++ patch; do command -v "$t" >/dev/null 2>&1 || fail "needs $t on PATH"; done

git init -q "$WORK/up"
git -C "$WORK/up" fetch -q --depth 1 --filter=blob:none "$REPO" "$SHA" || fail "could not fetch $REPO at $SHA"
git -C "$WORK/up" -c core.autocrlf=false checkout -q FETCH_HEAD -- transcoder zstd LICENSE NOTICE
[ "$(git -C "$WORK/up" rev-parse FETCH_HEAD)" = "$SHA" ] || fail "what was fetched is not $SHA"

# Beside a copy of the seam, patched, so the compiler can say what the seam includes of it.
mkdir -p "$WORK/pkg/csrc" "$WORK/pkg/third_party/basisu"
cp "$ROOT/csrc/basisseam.cpp" "$ROOT/csrc/basisseam.h" "$WORK/pkg/csrc/"
cp -R "$WORK/up/transcoder" "$WORK/up/zstd" "$WORK/pkg/third_party/basisu/"
patch -s -p1 -d "$WORK/pkg/third_party/basisu" < "$ROOT/third_party/basisu/image.patch" || fail "image.patch does not apply at $SHA"
( cd "$WORK/pkg" && clang++ -std=gnu++17 -MM csrc/basisseam.cpp ) | tr ' \\' '\n\n' | sed -n 's#^.*third_party/basisu/##p' | sort -u > "$WORK/files"
grep -q '^transcoder/basisu_transcoder.cpp$' "$WORK/files" || fail "csrc/basisseam.cpp does not include the transcoder"
echo zstd/zstddeclib.c >> "$WORK/files"

OUT="$WORK/out/basisu"
mkdir -p "$OUT/transcoder" "$OUT/zstd"
while read -r f; do cp "$WORK/pkg/third_party/basisu/$f" "$OUT/$f"; done < "$WORK/files"
cp "$WORK/up/LICENSE" "$WORK/up/NOTICE" "$OUT/"
cp "$WORK/up/zstd/LICENSE" "$OUT/zstd/"
cp "$ROOT/third_party/basisu/image.patch" "$OUT/"
cat > "$WORK/out/VENDORED.md" <<EOF
# Vendored by tools/vendor-basisu.sh. Do not edit: run the script.

- \`basisu/\`: Basis Universal ($REPO, commit $SHA), Apache-2.0
  (\`basisu/LICENSE\`, \`basisu/NOTICE\`): the transcoder's source and the $(($(grep -c '^transcoder/' "$WORK/files") - 1)) files it includes under the switches
  \`csrc/basisseam.cpp\` sets. \`basisu/image.patch\`, this package's, is applied to it. Its encoder, tools and tests are not
  here.
- \`basisu/zstd/\`: the Zstandard 1.5.7 decoder Basis Universal carries, one file, taken under its BSD licence
  (\`basisu/zstd/LICENSE\`).
EOF

if [ "${1:-}" = --check ]; then
  diff -r "$WORK/out" "$ROOT/third_party" > "$WORK/diff" || { head -20 "$WORK/diff"; fail "third_party/ is not what $SHA and image.patch give"; }
  echo "vendor-basisu: third_party/ is what $SHA and image.patch give"
  exit 0
fi
rm -rf "$ROOT/third_party"
cp -R "$WORK/out" "$ROOT/third_party"
echo "vendor-basisu: $(wc -l < "$WORK/files") files at $SHA"
