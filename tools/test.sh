#!/usr/bin/env bash
# tools/test.sh — @kama/image's gate: the roadmap's shape, `kama check` on the package and on its tests, then the tests
# program built debug and release and run natively, and built for the web, debug and release, and run under node, where
# its fixtures are embedded. Every leg holds every fixture to libpng's answer (tests/src/expected.kama, from
# tools/reference/run.sh). Natively, in debug and in release, the sweep then decodes every single-bit flip and every
# truncation of every fixture libpng decodes, every single-bit flip of every JPEG fixture, and every flip and truncation
# of every texture fixture in every format it becomes, and fails on a trap (tests/src/sweep.kama, texturesweep.kama): in a
# part for each processor, side by side, which together must make every decode there is.
# tests/kama.json compiles the package and std at the release level in a debug build (debug.optimize), which keeps
# kama's overflow traps and bounds checks. The web's check of a JPEG, as node answers with it, is held to the native
# decoder on every one of those flips (tools/web-check.mjs). The page's cases, a JPEG decoded by its browser and a KTX2
# transcoded by its workers (tests/src/page_web.kama, texturepage_web.kama), then run headless in every browser
# tools/browsers.mjs finds, debug and release: the pinned Firefox and Chrome for Testing, and Edge and Chrome as installed. Last, every leg's encoded bytes for the encoder's
# fixed set (tests/src/promise.kama's `encoded` lines) are held to each other's.
#
#   tools/test.sh
#
# Run it from msys2 UCRT64 on Windows (bash -lic, so emcc and node are on PATH for the wasm leg), or any shell
# elsewhere. A leg with no `emcc` or `node` is skipped, and says so. KAMA_BROWSER_LEGS=0 leaves the browser legs out,
# saying so, and =1 fails one it would skip, as CI's runners differ (kyoten's web-and-native.md § Decided, 2026-12-26:
# Linux's for this package). Every failure is a FAIL line.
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
# names it; `logged` runs a program whose output the gate reads after, printing it as it comes and keeping it in a log.
# From kyoten's tools/test.sh.
must() {
    local what="$1"; shift
    "$@" && return 0
    echo "FAIL $what: exit $?"
    failed=1
}
logged() {
    local what="$1" log="$2" status=0; shift 2
    "$@" 2>&1 | tee "$log" || status="${PIPESTATUS[0]}"
    if [ "$status" != 0 ]; then echo "FAIL $what: exit $status"; failed=1; fi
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
# `fetchCases <fetch-browsers.sh>`: the pinned Firefox never updates itself (KYR-13; kama-graphics bd42661). The script
# writes Firefox's enterprise policy DisableAppUpdate beside a pinned Firefox, fetched or already there, and refuses a
# Firefox there that is no longer the pinned version, read from its own application.ini, as this Windows machine's had
# updated itself (2026-12-09), naming the folder to remove. Held on crafted folders holding the pinned versions in each
# platform's layout (KAMA_BROWSERS_PLATFORM), so nothing is fetched; each browser's program is an empty file, which
# tools/browsers.mjs then names.
fetchCases() {
    local script="$1" root="$ROOT/tests/out/fetch-browsers" chrome firefox policy n=0
    chrome="$(sed -n 's/^CHROME=//p' "$script")"
    firefox="$(sed -n 's/^FIREFOX=//p' "$script")"
    policy='{ "policies": { "DisableAppUpdate": true } }'
    rm -rf "$root"
    # A crafted folder, its Firefox of the version given (the pin's unless one is named), each application.ini as Firefox
    # writes it, the Windows one with CRLF line endings, so its layout's case holds the version read without its CR.
    craft() {
        local d="$1" version="${2:-$firefox}" c="$1/chrome-$chrome" f="$1/firefox-$firefox"
        mkdir -p "$c/chrome-linux64" "$c/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS" "$c/chrome-win64" \
                 "$f/firefox" "$f/Firefox.app/Contents/Resources" "$f/Firefox.app/Contents/MacOS" "$f/core"
        : > "$c/chrome-linux64/chrome"; : > "$c/chrome-win64/chrome.exe"
        : > "$c/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
        : > "$f/firefox/firefox"; : > "$f/Firefox.app/Contents/MacOS/firefox"; : > "$f/core/firefox.exe"
        printf '[App]\nVendor=Mozilla\nName=Firefox\nVersion=%s\n' "$version" > "$f/firefox/application.ini"
        printf '[App]\nVendor=Mozilla\nName=Firefox\nVersion=%s\n' "$version" > "$f/Firefox.app/Contents/Resources/application.ini"
        printf '[App]\r\nVendor=Mozilla\r\nName=Firefox\r\nVersion=%s\r\n' "$version" > "$f/core/application.ini"
    }
    # What a run on folder <d> as platform <p> says of itself, its exit status, then the policy beside the Firefox in the
    # layout <app>, or "no policy": the folder written as <dir>.
    fetched() {
        local d="$1" p="$2" app="$3" said status=0
        said="$(unset KAMA_BROWSER KAMA_BROWSER_LEGS; KAMA_BROWSERS_INSTALLED=0 KAMA_BROWSERS="$d" KAMA_BROWSERS_PLATFORM="$p" \
                "$script" 2>&1)" || status=$?
        grep '^fetch-browsers: ' <<< "$said" | tr -d '\r' | sed "s|$d|<dir>|g" || true
        echo "exit $status"
        cat "$d/firefox-$firefox/$app/distribution/policies.json" 2>/dev/null || echo "no policy"
    }
    local p app
    for p in Linux:firefox Darwin:Firefox.app/Contents/Resources MINGW64_NT-10.0:core; do
        app="${p#*:}"
        n=$((n + 1)); craft "$root/$n"
        gateCase "fetch-browsers writes Firefox's policy against updating itself beside a pinned Firefox, ${p%%:*}'s layout" \
            "fetch-browsers: Firefox $firefox never updates itself (<dir>/firefox-$firefox/$app/distribution/policies.json)"$'\n'"exit 0"$'\n'"$policy" \
            "$(fetched "$root/$n" "${p%%:*}" "$app")"
    done
    gateCase "fetch-browsers writes nothing beside a Firefox whose policy is there" "exit 0"$'\n'"$policy" \
        "$(fetched "$root/1" Linux firefox)"
    printf '{ "policies": {} }\n' > "$root/1/firefox-$firefox/firefox/distribution/policies.json"
    gateCase "fetch-browsers writes the policy again over one that says otherwise" \
        "fetch-browsers: Firefox $firefox never updates itself (<dir>/firefox-$firefox/firefox/distribution/policies.json)"$'\n'"exit 0"$'\n'"$policy" \
        "$(fetched "$root/1" Linux firefox)"
    n=$((n + 1)); craft "$root/$n" 161.0.1
    gateCase "fetch-browsers refuses a Firefox that updated itself, naming its version and the folder to remove, writing no policy" \
        "fetch-browsers: the Firefox in <dir>/firefox-$firefox is 161.0.1, not the pinned $firefox: it updated itself: remove <dir>/firefox-$firefox and run this again"$'\n'"exit 1"$'\n'"no policy" \
        "$(fetched "$root/$n" Linux firefox)"
    n=$((n + 1)); craft "$root/$n"; rm "$root/$n/firefox-$firefox/firefox/application.ini"
    gateCase "fetch-browsers refuses a Firefox with no application.ini, naming the folder to remove" \
        "fetch-browsers: Firefox $firefox has no <dir>/firefox-$firefox/firefox/application.ini to say its version: remove <dir>/firefox-$firefox and run this again"$'\n'"exit 1"$'\n'"no policy" \
        "$(fetched "$root/$n" Linux firefox)"
    n=$((n + 1)); craft "$root/$n"; : > "$root/$n/firefox-$firefox/firefox/distribution"
    gateCase "fetch-browsers refuses a Firefox whose policy it cannot write, naming the folder to remove" \
        "fetch-browsers: could not write <dir>/firefox-$firefox/firefox/distribution/policies.json, which keeps Firefox $firefox from updating itself: remove <dir>/firefox-$firefox and run this again"$'\n'"exit 1"$'\n'"no policy" \
        "$(fetched "$root/$n" Linux firefox)"
}
# Whether a log holds a line, as written or ending in a carriage return (Windows' programs print one), read from the file
# itself: through a pipe, `grep -q` stops at its first match and the writer is cut off, which pipefail reads as a failure
# where the log outgrows the pipe (macOS's runner; kyoten's KYR-13).
hasLine() { grep -qxF -e "$2" -e "$2"$'\r' "$1"; }
wasm=0
if command -v emcc >/dev/null 2>&1 && command -v node >/dev/null 2>&1; then wasm=1; fi
# A run, bounded, `boundedFor <seconds> <command>...`: `kama run` ends one whose browser never asks for the page (kyoten's
# KY-53, kama 0.9.938), and has no limit on a program that never ends. `timeout` where there is one. macOS has none, so
# there perl, which macOS has, does as it does: the run in a process group of its own, all of it stopped at the bound,
# whatever of it is still there 10 s later killed, since a browser left holding the log's pipe holds the gate as well, and
# status 124. As @kama/graphics' tools/legs.sh.
boundedFor() {
    local secs="$1"; shift
    if command -v timeout >/dev/null 2>&1; then timeout "$secs" "$@"
    else perl -e '
        my $secs = shift; my $late = 0;
        my $pid = fork; defined $pid or die "bounded: no fork: $!\n";
        if (!$pid) { setpgrp(0, 0); exec { $ARGV[0] } @ARGV or do { print STDERR "bounded: $ARGV[0]: $!\n"; exit 127 } }
        setpgrp($pid, $pid);
        $SIG{ALRM} = sub { if ($late++) { kill "KILL", -$pid } else { kill "TERM", -$pid; alarm 10 } };
        $SIG{$_} = sub { kill "TERM", -$pid; exit 130 } for qw(INT TERM HUP);
        alarm $secs;
        1 while waitpid($pid, 0) != $pid;
        my $status = $?;
        if ($late) { for (1 .. 20) { last unless kill 0, -$pid; select undef, undef, undef, 0.5 } kill "KILL", -$pid; exit 124 }
        exit($status & 127 ? 128 + ($status & 127) : $status >> 8);
    ' "$secs" "$@"
    fi
}
# A browser run, given 300 s.
bounded() { boundedFor 300 "$@"; }
# The first line of a page's run is what its program was built as, so a leg that lost its `--release` fails here rather
# than passing as the leg it names.
builtAs() {
    local log="$1" mode="$2" leg="$3"
    if hasLine "$log" "build: $mode"; then
        echo "ok   $leg ran a $mode build"
    else
        echo "FAIL $leg: its program never said \"build: $mode\", so the leg ran another build"
        failed=1
    fi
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
            if (seen != 3) { print "FAIL the sweep (" leg "): " seen + 0 " formats swept, of 3"; bad = 1 }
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
        "image sweep: JPEG, 2 files, 16 decodes of 32, 9 refused, in 5 ms" \
        "image sweep: KTX2, 2 files, 9 decodes of 18, 3 refused, in 5 ms" "image tests: 5 cases, 0 failed" > "tests/out/crafted-sweep-$k.log"
done
gateCase "a sweep whose parts make every decode is counted" "failed=0" \
    "$(failed=0; swept crafted tests/out/crafted-sweep-0.log tests/out/crafted-sweep-1.log > /dev/null; echo "failed=$failed")"
gateCase "a sweep short of a part fails" \
    $'FAIL the sweep (crafted): JPEG 16 decodes, of 32\nFAIL the sweep (crafted): KTX2 9 decodes, of 18\nFAIL the sweep (crafted): PNG 40 decodes, of 81\nfailed=1' \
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

printf 'build: release\r\n' > tests/out/crafted-cr.log
gateCase "a line a Windows program ends in a carriage return is found" "ok   crafted ran a release build"$'\n'"failed=0" \
    "$(failed=0; builtAs tests/out/crafted-cr.log release crafted; echo "failed=$failed")"
gateCase "a page's run of another build fails" \
    "FAIL crafted: its program never said \"build: debug\", so the leg ran another build"$'\n'"failed=1" \
    "$(failed=0; builtAs tests/out/crafted-cr.log debug crafted; echo "failed=$failed")"
gateCase "a logged program that fails is named with its own exit status, after its output" \
    "said"$'\n'"FAIL a crash: exit 134"$'\n'"said"$'\n'"failed=1" \
    "$(failed=0; logged "a crash" tests/out/crafted-run.log sh -c 'echo said; exit 134'
       cat tests/out/crafted-run.log; echo "failed=$failed")"
# The bound where there is no `timeout`, as on macOS (boundedFor): `command` is a crafted function here that finds none,
# so a run is stopped by the other way, its children with it, and one that ends by itself keeps its status. On Windows
# msys2 always has `timeout`, and the perl a runner finds there makes no process group, so there the gate holds that
# alone.
case "$(uname -s)" in
MINGW*|MSYS*|CYGWIN*)
    gateCase "on Windows, timeout is on PATH, so no run is bounded the other way" "found" \
        "$(command -v timeout >/dev/null 2>&1 && echo found || echo missing)" ;;
*)
    noTimeout() { (command() { [ "$2" = timeout ] && return 1; builtin command "$@"; }; boundedFor "$@"); }
    gateCase "with no timeout on PATH, a run past its bound is stopped, what it started with it, and says 124" "status 124, in time, nothing left" \
        "$(began="$(date +%s)"; code=0; noTimeout 1 bash -c 'sleep 20 & echo $! > tests/out/bounded-child.pid; wait' || code=$?
           in="in time"; [ $(( $(date +%s) - began )) -lt 15 ] || in="late"
           left="nothing left"; ! kill -0 "$(cat tests/out/bounded-child.pid)" 2>/dev/null || left="its child left running"
           echo "status $code, $in, $left")"
    gateCase "with no timeout on PATH, what a run started that does not stop when asked is killed, so it holds no pipe" "ended in time" \
        "$(began="$(date +%s)"; noTimeout 1 bash -c '(trap "" TERM; sleep 40; sleep 40) & wait' | cat > /dev/null
           [ $(( $(date +%s) - began )) -lt 25 ] && echo "ended in time" || echo "late")"
    gateCase "with no timeout on PATH, a run that ends within its bound keeps its output and its status" "said it, status 7" \
        "$(code=0; said="$(noTimeout 20 bash -c 'echo said it; exit 7')" || code=$?; echo "$said, status $code")"
    # TERM, not ABRT: a bash that aborts is a crash of one of the system's programs, which Ubuntu tells its user of.
    gateCase "with no timeout on PATH, a run a signal ends says so as a shell does" "status 143" \
        "$(code=0; noTimeout 20 bash -c 'kill -TERM $$' 2>/dev/null || code=$?; echo "status $code")"
    ;;
esac

# The browsers the legs name (tools/browsers.mjs), and the pinned ones' fetch (tools/fetch-browsers.sh), from @kama/gpu's
# gate, since each package keeps its own.
step "the browsers the legs name (tools/browsers.mjs)"
if command -v node >/dev/null 2>&1; then
    mkdir -p tests/out/browsers-none
    gateCase "KAMA_BROWSERS_INSTALLED=0 names no browser as installed, so with none pinned it names none" "exit 3" \
        "$(unset KAMA_BROWSER KAMA_BROWSER_LEGS
           KAMA_BROWSERS_INSTALLED=0 KAMA_BROWSERS=tests/out/browsers-none node tools/browsers.mjs run 2>/dev/null; echo "exit $?")"
    # $KAMA_BROWSERS unset: under msys2 its $HOME is msys2's own, not the Windows profile node reads, and a fetch there was
    # never found. $HOME is a crafted folder here, so the case holds whatever home the shell was started with.
    samePath() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
    pinned="$(unset KAMA_BROWSERS; HOME="$ROOT/tests/out/home" node tools/browsers.mjs dir 2>/dev/null | tr -d '\r' || true)"
    gateCase "tools/browsers.mjs names the folder it reads the pinned browsers from" "a folder" "${pinned:+a folder}"
    gateCase "tools/fetch-browsers.sh fills the folder tools/browsers.mjs reads" "$(samePath "$pinned")" \
        "$(samePath "$(unset KAMA_BROWSERS; HOME="$ROOT/tests/out/home" tools/fetch-browsers.sh --dir 2>&1)")"
    fetchCases tools/fetch-browsers.sh
    flagsOf() { node tools/browsers.mjs flags "$1" | tr '\r\n' '  ' | sed 's/ *$//'; }
    gateCase "the pinned Chrome for Testing runs its network service unsandboxed" \
        "--chromium-arg --disable-features=NetworkServiceSandbox" "$(flagsOf browsers/chrome-157.0.8103.50/chrome-linux64/chrome)"
    gateCase "Firefox takes no flag" "" "$(flagsOf browsers/firefox-160.0/firefox/firefox)"
    gateCase "an installed Chrome takes no flag, as a player's runs" "" "$(flagsOf /usr/bin/google-chrome)"
else
    echo "skip no node on PATH"
fi

# The browser legs, and what the gate says when they do not run: KAMA_BROWSER_LEGS=0 leaves them out, saying so, as CI's
# Windows and macOS runners run; =1 fails a leg that would be skipped, as its Linux runner runs, which holds them; unset,
# each machine runs the browsers it has. Held on a crafted folder with one pinned Firefox in it, and on an empty one.
step "the browser legs switch (KAMA_BROWSER_LEGS, browserLegs), crafted"
LEGS_LEFT_OUT="KAMA_BROWSER_LEGS=0, left out on this runner (kyoten's web-and-native.md § Decided, 2026-12-26)"
# $browsers is what tools/browsers.mjs names, else empty, the gate saying why.
browserLegs() {
    local said status=0
    browsers=""
    if ! command -v node >/dev/null 2>&1; then
        if [ "${KAMA_BROWSER_LEGS:-}" = 1 ]; then echo "FAIL the browser legs: KAMA_BROWSER_LEGS=1, and there is no node on PATH"; failed=1
        else echo "skip the browser legs: no node on PATH"; fi
        return 0
    fi
    said="$(node tools/browsers.mjs run 2> tests/out/browsers-run.err)" || status=$?
    case "$status" in
        0)  if [ "$wasm" = 1 ]; then browsers="$(tr -d '\r' <<< "$said")"
            elif [ "${KAMA_BROWSER_LEGS:-}" = 1 ]; then
                echo "FAIL the browser legs: KAMA_BROWSER_LEGS=1, and there is no emcc on PATH to build their pages"; failed=1
            else echo "skip the browser legs: no emcc or node on PATH (run from an interactive UCRT64 shell, bash -lic)"; fi ;;
        3)  echo "skip the browser legs: tools/browsers.mjs finds no browser (pin one under ~/browsers, or set KAMA_BROWSER)" ;;
        4)  echo "skip the page's cases in a browser: $LEGS_LEFT_OUT" ;;
        5)  echo "FAIL the browser legs: KAMA_BROWSER_LEGS=1, and tools/browsers.mjs finds no browser"; failed=1 ;;
        *)  echo "FAIL tools/browsers.mjs run: exit $status: $(head -n 1 tests/out/browsers-run.err | tr -d '\r')"; failed=1 ;;
    esac
}
if command -v node >/dev/null 2>&1; then
    ff=tests/out/browsers-fake/firefox-160.0
    mkdir -p "$ff/core" "$ff/firefox" "$ff/Firefox.app/Contents/MacOS" tests/out/browsers-none
    : > "$ff/core/firefox.exe"; : > "$ff/firefox/firefox"; : > "$ff/Firefox.app/Contents/MacOS/firefox"
    # A case: its name, what the gate must say, then KAMA_BROWSER_LEGS (or "unset"), the pinned folder, $wasm, and the
    # browser KAMA_BROWSER names, if any.
    legsCase() {
        local name="$1" want="$2" legs="$3" pinned="$4" haswasm="$5" named="${6:-}"
        gateCase "$name" "$want" "$(failed=0; wasm="$haswasm"
            if [ -n "$named" ]; then export KAMA_BROWSER="$named"; else unset KAMA_BROWSER; fi
            export KAMA_BROWSERS_INSTALLED=0 KAMA_BROWSERS="$pinned"
            if [ "$legs" = unset ]; then unset KAMA_BROWSER_LEGS; else export KAMA_BROWSER_LEGS="$legs"; fi
            browserLegs > tests/out/legs-said.txt
            cat tests/out/legs-said.txt; echo "failed=$failed named=$(grep -c . <<< "$browsers" || true)")"
    }
    fake=tests/out/browsers-fake none=tests/out/browsers-none
    leftOut="skip the page's cases in a browser: $LEGS_LEFT_OUT"$'\n'"failed=0 named=0"
    legsCase "unset, a pinned browser is named" "failed=0 named=1" unset "$fake" 1
    legsCase "unset, none pinned: the legs are skipped, saying so" \
        "skip the browser legs: tools/browsers.mjs finds no browser (pin one under ~/browsers, or set KAMA_BROWSER)"$'\n'"failed=0 named=0" \
        unset "$none" 1
    legsCase "0 leaves every browser leg out though one is pinned, saying so" "$leftOut" 0 "$fake" 1
    legsCase "0 leaves them out with no emcc too, saying why" "$leftOut" 0 "$fake" 0
    legsCase "0 leaves out a browser KAMA_BROWSER names" "$leftOut" 0 "$none" 1 "$ff/core/firefox.exe"
    legsCase "unset, KAMA_BROWSER alone is named" "failed=0 named=1" unset "$none" 1 "$ff/core/firefox.exe"
    legsCase "1 with a pinned browser names it" "failed=0 named=1" 1 "$fake" 1
    legsCase "1 with none pinned fails" \
        "FAIL the browser legs: KAMA_BROWSER_LEGS=1, and tools/browsers.mjs finds no browser"$'\n'"failed=1 named=0" 1 "$none" 1
    legsCase "1 with no emcc fails, a skipped leg" \
        "FAIL the browser legs: KAMA_BROWSER_LEGS=1, and there is no emcc on PATH to build their pages"$'\n'"failed=1 named=0" \
        1 "$fake" 0
    legsCase "unset with no emcc skips, saying so" \
        "skip the browser legs: no emcc or node on PATH (run from an interactive UCRT64 shell, bash -lic)"$'\n'"failed=0 named=0" \
        unset "$fake" 0
    legsCase "another value is refused, never read as unset" \
        "FAIL tools/browsers.mjs run: exit 2: browsers: KAMA_BROWSER_LEGS is '2', where 0, 1 or unset"$'\n'"failed=1 named=0" \
        2 "$fake" 1
else
    echo "skip no node on PATH"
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
        # KTX2's requests, which go on from an app's ticks: node has no Worker, so its one thread transcodes
        log="tests/out/textures-node-$mode.log"
        (cd tests && bounded node "out/wasm-$mode/imagetests.js" --textures=node) > "$log" 2>&1 || true
        grep -E '^(FAIL|image tests:)' "$log" || true
        builtAs "$log" "$mode" "the texture requests, node, $mode"
        counted "$log" "the texture requests, node, $mode"
        # A release build's JS that still names emscripten's `UTF8ToString` was never run through Closure, so the leg
        # would test nothing of what a program ships (a root manifest's `"release": { "closure": false }` does that).
        if [ "$mode" = release ] && grep -q 'UTF8ToString' "tests/out/wasm-$mode/imagetests.js"; then
            echo "FAIL the wasm leg, release: its JS still names UTF8ToString, so Closure never ran over it"
            failed=1
        fi
        if [ "$mode" = release ]; then
            for js in js/imageseam.js js/ktx2seam.js; do
                must "the release build keeps $js's names" node tools/closure-names.mjs "$js" tests/out/wasm-release/imagetests.js
            done
        fi
    else
        echo "skip the wasm leg, $mode: no emcc or node on PATH"
    fi
done

# A page pays for Basis Universal's transcoder only where it asks for a KTX2 (AGENTS.image.md § Decided, 8 and 12): a program
# that could ask and never does (tests/unasked), at --release, beside the same one that imports none. What is left between
# them is malloc and free, which emscripten exports for any js/ktx2seam.js names, so the bound is 2 KB; the transcoder is 85.
step "what the transcoder adds to a page that never asks for a KTX2"
if [ "$wasm" = 1 ]; then
    must "kama pkg install tests/unasked/kama.json" quiet "$KAMA" pkg install tests/unasked/kama.json
    must "kama check tests/unasked/kama.json" "$KAMA" check tests/unasked/kama.json
    unasked() {   # its wasm's bytes, built with the flags given
        local out="tests/out/unasked/$1"; shift
        "$KAMA" build tests/unasked/kama.json --release --target WASM "$@" -o "$out/unasked.js" > "$out.log" 2>&1 || { tail -20 "$out.log" >&2; return 1; }
        node "$out/unasked.js" | tr -d '\r' | grep -qx 'unasked: pending false' || { echo "$out/unasked.js did not run" >&2; return 1; }
        wc -c < "$out/unasked.wasm" | tr -d ' '
    }
    mkdir -p tests/out/unasked
    if could="$(unasked could)" && never="$(unasked never --define NEVER_COULD)" && [ "$((could - never))" -le 2048 ]; then
        echo "ok   a page that never asks for a KTX2 holds no transcoder: $could B of wasm, and $never B where it could not ask"
    else
        echo "FAIL a page that never asks for a KTX2 is ${could:-not built} B of wasm, and ${never:-not built} B where it could not ask"
        failed=1
    fi
else
    echo "skip what the transcoder adds to a page: no emcc or node on PATH"
fi

# On the web a JPEG is checked before the browser is asked for its picture (src/jpeg/detail/check.kama), and node, with no
# browser to ask, answers with the check alone: held to the native decoder's answer on every single-bit flip of every
# fixture (tools/web-check.mjs), both programs the debug builds, whose traps end a run short.
step "the web's check of a JPEG beside the native decoder, on every flip"
if [ -f tests/out/wasm-debug/imagetests.js ] && [ -f "tests/out/native-debug/imagetests$EXE" ]; then
    rm -rf tests/out/flips
    mkdir -p tests/out/flips/native tests/out/flips/node
    # Each name an argument and never `-I{}`: macOS's xargs assembles no command past 255 bytes with it (its `-S`).
    # shellcheck disable=SC2016 # the inner shell expands them
    (cd tests && ls fixtures/jpeg | EXE="$EXE" xargs -P "$parts" -n 1 sh -c \
        '"./out/native-debug/imagetests$EXE" --flips "$1" > "out/flips/native/$1.flips"
         node out/wasm-debug/imagetests.js --flips "$1" > "out/flips/node/$1.flips"' sh) || true
    must "the web's check of a JPEG" node tools/web-check.mjs tests/out/flips/native tests/out/flips/node
else
    echo "skip the web's check beside the native decoder: a debug leg did not build or was skipped"
fi

# The page's cases: a JPEG decoded by its browser (`--page`), then a KTX2 transcoded by the page's own workers
# (`--textures`, which fails in a browser with no Worker). Each browser runs a debug build, then a release build, each held
# to the build its program says it is and to its count.
step "the page's cases, in every headless browser present"
browserLegs
[ -z "$browsers" ] || while IFS= read -r browser; do
    name="$(node tools/browsers.mjs kind "$browser" | tr -d '\r')"
    flags=()
    while IFS= read -r f; do [ -n "$f" ] && flags+=("$f"); done < <(node tools/browsers.mjs flags "$browser" | tr -d '\r')
    for mode in debug release; do
        flag=; [ "$mode" = release ] && flag=--release
        for what in page textures; do
            log="tests/out/$what-$name-$mode.log"
            leg="the $what cases, $name, $mode"
            echo "-- $browser, $mode, $what"
            logged "$leg" "$log" bounded env KAMA_BROWSER="$browser" "$KAMA" run tests/kama.json $flag \
                --target WASM --headless ${flags[@]+"${flags[@]}"} -- "--$what" < /dev/null
            builtAs "$log" "$mode" "$leg"
            counted "$log" "$leg"
        done
    done
done <<< "$browsers"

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
