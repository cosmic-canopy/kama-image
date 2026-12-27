#!/usr/bin/env bash
# tools/test.sh — @kama/image's gate: the roadmap's shape, `kama check` on the package and on its tests, then the tests
# program built debug and release and run natively, and built for the web, debug and release, and run under node, where
# its fixtures are embedded. Every leg holds every fixture to libpng's answer (tests/src/expected.kama, from tools/reference/run.sh).
# Natively, in debug and in release, the sweep then decodes every single-bit flip and every truncation of every fixture
# libpng decodes, and every single-bit flip of every JPEG fixture, and fails on a trap (tests/src/sweep.kama): in a part
# for each processor, side by side, which together must make every decode there is. tests/kama.json compiles the package and std at the
# release level in a debug build (debug.optimize), which keeps kama's overflow traps and bounds checks. The web's check of
# a JPEG, as node answers with it, is held to the native decoder on every one of those flips (tools/web-check.mjs). Last,
# every leg's encoded bytes for the encoder's fixed set (tests/src/promise.kama's `encoded` lines) are held to each
# other's.
#
#   tools/test.sh
#
# Run it from msys2 UCRT64 on Windows (bash -lic, so emcc and node are on PATH for the wasm leg), or any shell elsewhere.
# A leg with no `emcc` or `node` is skipped, and says so. Every failure is a FAIL line.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*) PLAT="${MSYSTEM:-$(uname -s)}-$(uname -m)"; EXE=.exe ;;
    *) PLAT="$(uname -s)-$(uname -m)"; EXE= ;;
esac
if [ -n "${KAMA:-}" ]; then :
elif command -v kama >/dev/null 2>&1; then KAMA=kama
elif [ -x "$ROOT/../kama/out/$PLAT/kama$EXE" ]; then KAMA="$ROOT/../kama/out/$PLAT/kama$EXE"
else echo "test: no kama (set KAMA)" >&2; exit 1
fi

parts="$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 4)"
[ "$parts" -le 16 ] || parts=16
failed=0
legs=()   # the logs of the legs that ran, whose encoded lines must agree
step() { echo; echo "== $*"; }
# Every failure the gate meets is a FAIL line, which CI annotates as it is printed (.github/annotate.awk): kama's own
# errors and a build's log print none. `must` runs a command the gate holds to pass and names it when it does not;
# `quiet` drops a command's output but not must's FAIL line; `buildFailed` shows a failed build's last lines, then
# names it. From kyoten's tools/test.sh.
must() {
    local what="$1"; shift
    "$@" && return 0
    echo "FAIL $what: exit $?"
    failed=1
}
quiet() { "$@" > /dev/null; }
buildFailed() {
    local what="$1" log="$2"
    tail -n 20 "$log"
    echo "FAIL $what did not build: its log is $log"
    failed=1
}
gateCase() {
    local name="$1" want="$2" got="$3"
    if [ "$got" = "$want" ]; then echo "ok   gate: $name"
    else echo "FAIL gate: $name: said '$got', where '$want'"; failed=1; fi
}
# A run's last line is its count; a run that ends without one ended early, whatever its exit status.
counted() {
    local log="$1" leg="$2"
    if ! grep -q '^image tests: [0-9]* cases, 0 failed$' "$log"; then
        echo "FAIL the tests ($leg): $(tail -1 "$log")"
        failed=1
    fi
}

# The sweep's parts, each a log: every one ends in its count, and their decodes of each format add up to all there are.
swept() {
    local leg="$1"; shift
    local log
    for log in "$@"; do counted "$log" "sweep, $leg"; done
    cat "$@" | tr -d '\r' | awk -v leg="$leg" '
        /^image sweep: / { f = $3; sub(/,/, "", f); made[f] += $6; all[f] = $9; refused[f] += $10 }
        END {
            for (f in made) {
                sub(/,/, "", all[f])
                if (made[f] != all[f]) { print "FAIL the sweep (" leg "): " f " " made[f] " decodes, of " all[f]; bad = 1 }
                else { print "image sweep: " f " " made[f] " decodes, " refused[f] " refused" }
                seen++
            }
            if (seen != 2) { print "FAIL the sweep (" leg "): " seen + 0 " formats swept, of 2"; bad = 1 }
            exit bad
        }' || failed=1
}

step "the gate's own verdicts, crafted"
mkdir -p tests/out
gateCase "a command that passes says nothing" "failed=0" "$(failed=0; must "a pass" true; echo "failed=$failed")"
gateCase "a command that fails is named with its exit status, and the gate goes on" \
    "FAIL a refusal: exit 3"$'\n'"failed=1" "$(failed=0; must "a refusal" sh -c 'exit 3'; echo "failed=$failed")"
gateCase "a quiet command's output is dropped, and its failure still named" \
    "FAIL a quiet refusal: exit 4"$'\n'"failed=1" \
    "$(failed=0; must "a quiet refusal" quiet sh -c 'echo said; exit 4'; echo "failed=$failed")"
printf 'line %s\n' 1 2 3 > tests/out/crafted-build.log
gateCase "a failed build shows its log's end, then is named, and the gate goes on" \
    $'line 1\nline 2\nline 3\n'"FAIL the crafted program did not build: its log is tests/out/crafted-build.log"$'\n'"failed=1" \
    "$(failed=0; buildFailed "the crafted program" tests/out/crafted-build.log; echo "failed=$failed")"

for k in 0 1; do
    printf '%s\n' "image sweep: PNG, 3 files, $((40 + k)) decodes of 81, 7 refused, in 5 ms" \
        "image sweep: JPEG, 2 files, 16 decodes of 32, 9 refused, in 5 ms" "image tests: 5 cases, 0 failed" > "tests/out/crafted-sweep-$k.log"
done
gateCase "a sweep whose parts make every decode is counted" "failed=0" \
    "$(failed=0; swept crafted tests/out/crafted-sweep-0.log tests/out/crafted-sweep-1.log > /dev/null; echo "failed=$failed")"
gateCase "a sweep short of a part fails" \
    $'FAIL the sweep (crafted): JPEG 16 decodes, of 32\nFAIL the sweep (crafted): PNG 40 decodes, of 81\nfailed=1' \
    "$(failed=0; swept crafted tests/out/crafted-sweep-0.log > tests/out/crafted-swept.log; sort tests/out/crafted-swept.log; echo "failed=$failed")"
gateCase "a sweep whose part ended early fails" "FAIL the tests (sweep, crafted): image sweep: PNG, 3 files" \
    "$(failed=0; head -1 tests/out/crafted-sweep-0.log | cut -d, -f1,2 > tests/out/crafted-sweep-2.log; swept crafted tests/out/crafted-sweep-2.log | head -1)"

if command -v node >/dev/null 2>&1; then
    # tools/web-check.mjs, on a crafted fixture's flips: what may differ, and each thing that may not
    crafted="tests/out/crafted-flips"
    webCheck() {
        rm -rf "$crafted"
        mkdir -p "$crafted/native" "$crafted/node"
        printf '%s\n' '0 0 77 - -1' "0 1 - header 9" '0 2 - image data 5' '0 3 - image data 5' > "$crafted/native/a.jpg.flips"
        printf '%b' "$1" > "$crafted/node/a.jpg.flips"
        node tools/web-check.mjs "$crafted/native" "$crafted/node" | tail -1
    }
    gateCase "the web's check that agrees passes" "web-check: 1 files, 4 flips, none disagrees" \
        "$(webCheck '0 0 - unsupported -1\n0 1 - header 9\n0 2 - unsupported -1\n0 3 - truncated 8\n')"
    gateCase "one that refuses a file read natively fails" "web-check: 1 disagree, of 4 flips" \
        "$(webCheck '0 0 - header 9\n0 1 - header 9\n0 2 - unsupported -1\n0 3 - image data 5\n')"
    gateCase "one that passes a file refused natively fails" "web-check: 1 disagree, of 4 flips" \
        "$(webCheck '0 0 - unsupported -1\n0 1 - unsupported -1\n0 2 - unsupported -1\n0 3 - image data 5\n')"
    gateCase "one that names another byte fails" "web-check: 1 disagree, of 4 flips" \
        "$(webCheck '0 0 - unsupported -1\n0 1 - header 8\n0 2 - unsupported -1\n0 3 - image data 5\n')"
    gateCase "one that names another kind fails" "web-check: 1 disagree, of 4 flips" \
        "$(webCheck '0 0 - unsupported -1\n0 1 - truncated 9\n0 2 - unsupported -1\n0 3 - image data 5\n')"
    gateCase "one whose run ended early fails" "web-check: 1 disagree, of 0 flips" "$(webCheck '0 0 - unsupported -1\n')"
    gateCase "and its exit status says so" "exit 1" \
        "$(node tools/web-check.mjs "$crafted/native" "$crafted/node" > /dev/null || echo "exit $?")"
fi

step "the roadmap"
must "tools/check-roadmap.sh" sh tools/check-roadmap.sh

step "kama check"
must "kama check kama.json" "$KAMA" check kama.json
must "kama pkg install tests/kama.json" quiet "$KAMA" pkg install tests/kama.json
must "kama check tests/kama.json" "$KAMA" check tests/kama.json

for mode in debug release; do
    step "native, $mode"
    flag=; [ "$mode" = release ] && flag=--release
    mkdir -p "tests/out/native-$mode"
    rm -f "tests/out/native-$mode/imagetests$EXE"
    if ! "$KAMA" build tests/kama.json $flag -o "tests/out/native-$mode/imagetests$EXE" > "tests/out/build-native-$mode.log" 2>&1; then
        buildFailed "the tests program, native, $mode," "tests/out/build-native-$mode.log"
        continue
    fi
    log="tests/out/native-$mode.log"
    (cd tests && "./out/native-$mode/imagetests$EXE") > "$log" 2>&1 || true
    grep -E '^(FAIL|image tests:)' "$log" || true
    counted "$log" "native $mode"
    legs+=("$log")
    # every single-bit flip and every truncation, a part for each processor; a trap ends a part before its count
    step "the sweep, native $mode, in $parts parts"
    logs=()
    rm -f "tests/out/sweep-$mode"-*.log
    for ((k = 0; k < parts; k++)); do
        logs+=("tests/out/sweep-$mode-$k.log")
        (cd tests && "./out/native-$mode/imagetests$EXE" "--sweep=$k/$parts") > "${logs[k]}" 2>&1 &
    done
    wait || true
    grep -hE '^FAIL' "${logs[@]}" || true
    swept "native $mode" "${logs[@]}"
done

# The wasm leg runs a debug build and a release build, as the native legs do (kyoten's rendering.md § Decided,
# 2026-11-17): a wasm release runs Closure over its JS since kama 0.9.966 (KR-289), and a program ships that build.
for mode in debug release; do
    step "wasm, $mode, under node"
    if command -v emcc >/dev/null 2>&1 && command -v node >/dev/null 2>&1; then
        flag=; [ "$mode" = release ] && flag=--release
        mkdir -p "tests/out/wasm-$mode"
        rm -f "tests/out/wasm-$mode/imagetests.js"
        if ! "$KAMA" build tests/kama.json $flag --target WASM -o "tests/out/wasm-$mode/imagetests.js" \
                > "tests/out/build-wasm-$mode.log" 2>&1; then
            buildFailed "the tests program for the web, $mode," "tests/out/build-wasm-$mode.log"
            continue
        fi
        log="tests/out/wasm-$mode.log"
        (cd tests && node "out/wasm-$mode/imagetests.js") > "$log" 2>&1 || true
        grep -E '^(FAIL|image tests:)' "$log" || true
        counted "$log" "wasm $mode"
        legs+=("$log")
        # A release build's JS that still names emscripten's `UTF8ToString` was never run through Closure, so the leg
        # would test nothing of what a program ships (a root manifest's `"release": { "closure": false }` does that).
        if [ "$mode" = release ] && grep -q 'UTF8ToString' "tests/out/wasm-$mode/imagetests.js"; then
            echo "FAIL the wasm leg, release: its JS still names UTF8ToString, so Closure never ran over it"
            failed=1
        fi
    else
        echo "skip the wasm leg, $mode: no emcc or node on PATH"
    fi
done

# On the web a JPEG is checked before the browser is asked for its picture (src/jpeg/detail/check.kama), and node, with no
# browser to ask, answers with the check alone: held to the native decoder's answer on every single-bit flip of every
# fixture (tools/web-check.mjs), both programs the debug builds, whose traps end a run short.
step "the web's check of a JPEG beside the native decoder, on every flip"
if [ -f tests/out/wasm-debug/imagetests.js ] && [ -f "tests/out/native-debug/imagetests$EXE" ]; then
    rm -rf tests/out/flips
    mkdir -p tests/out/flips/native tests/out/flips/node
    # shellcheck disable=SC2016 # the inner shell expands them
    (cd tests && ls fixtures/jpeg | EXE="$EXE" xargs -P "$parts" -I{} sh -c \
        '"./out/native-debug/imagetests$EXE" --flips "{}" > "out/flips/native/{}.flips"
         node out/wasm-debug/imagetests.js --flips "{}" > "out/flips/node/{}.flips"') || true
    must "the web's check of a JPEG" node tools/web-check.mjs tests/out/flips/native tests/out/flips/node
else
    echo "skip the web's check beside the native decoder: a debug leg did not build or was skipped"
fi

# The encoder's promise: the same bytes on every leg. A leg that printed no encoded line fails, so none passes by
# printing nothing.
step "the same encoded bytes on every leg"
first=
for log in "${legs[@]}"; do
    grep '^encoded ' "$log" | tr -d '\r' > "$log.encoded" || true
    if [ ! -s "$log.encoded" ]; then echo "FAIL $log: no encoded line"; failed=1; continue; fi
    if [ -z "$first" ]; then first="$log.encoded"
    elif ! cmp -s "$first" "$log.encoded"; then
        echo "FAIL the encoded bytes differ between $first and $log.encoded:"
        diff "$first" "$log.encoded" | head -6 || true   # diff's status would end the script under pipefail
        failed=1
    fi
done
[ -n "$first" ] && echo "${#legs[@]} legs, $(wc -l < "$first") encoded lines each"

echo
if [ "$failed" = 0 ]; then echo "test: all passed"; else echo "test: FAILED"; exit 1; fi
