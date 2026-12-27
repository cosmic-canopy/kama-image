// basisseam.cpp: Basis Universal's transcoder, built as one unit with what this package calls of it (AGENTS.image.md §
// Decided, 8 and 12). Its source is third_party/basisu/, vendored; everything about how it is built is here.

// A stranger's file never ends the program, so the transcoder's asserts are off in a debug build too: each states what a
// plan or an earlier check here already holds, or is followed by a refusal of its own.
#ifndef NDEBUG
#define NDEBUG
#endif

// ETC1S to BC7 and ETC2, and UASTC to BC7 and ASTC, each to RGBA8 too: the formats a device may have (§ Decided, 11). ETC1S
// to ASTC is out, since a device with ASTC has ETC2, and so is the container, which src/ktx2/ reads.
#define BASISD_SUPPORT_KTX2 0
#define BASISD_SUPPORT_KTX2_ZSTD 0
#define BASISD_SUPPORT_UASTC 1
#define BASISD_SUPPORT_BC7_MODE5 1
#define BASISD_SUPPORT_ETC2_EAC_A8 1
#define BASISD_SUPPORT_ASTC 0
#define BASISD_SUPPORT_DXT1 0
#define BASISD_SUPPORT_DXT5A 0
#define BASISD_SUPPORT_ETC2_EAC_RG11 0
#define BASISD_SUPPORT_PVRTC1 0
#define BASISD_SUPPORT_PVRTC2 0
#define BASISD_SUPPORT_ATC 0
#define BASISD_SUPPORT_FXT1 0
#define BASISD_SUPPORT_UASTC_HDR 0
#define BASISD_SUPPORT_XUASTC 0

#include <algorithm>
#include <functional>
#include <initializer_list>
#include <iterator>
#include <limits>
#include <new>
#include <string>
#include <type_traits>
#include <vector>
#include <assert.h>
#include <limits.h>
#include <math.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// Its prints are nothing, in code this package never reaches or before it ends the program. Naming `stderr` or `printf` at
// all would put them, and the JS they need, in every page that imports only this package's PNG.
#define printf(...) 0
#define vprintf(...) 0
#define fprintf(...) 0
#define fputs(...) 0
#include "../third_party/basisu/transcoder/basisu_transcoder.cpp"
#undef printf
#undef vprintf
#undef fprintf
#undef fputs

#include "../third_party/basisu/zstd/zstd.h"
#include "basisseam.h"

namespace {

enum { TO_RGBA8, TO_ASTC, TO_BC7, TO_ETC2_RGB, TO_ETC2_RGBA };
enum { DONE = 0, NO_MEMORY = 1, BAD_CODEBOOKS = 2, BAD_LEVEL = 16 };

// The transcoder's tables, filled at the first call: its own guard is a plain flag, which two threads could both find unset.
void ready() {
    static const bool filled = (basist::basisu_transcoder_init(), true);
    (void)filled;
}

// ETC1S: a level's colour slice and its alpha slice, each decoded over what the other wrote, in the order each format needs.
struct Etc1s {
    basist::basisu_lowlevel_etc1s_transcoder codebooks;
    basist::basisu_transcoder_state state;

    bool slice(basist::block_format as, uint32_t stride, const uint8_t *from, int64_t size, bool alpha, const int64_t *level, int64_t n, uint8_t *into) {
        const uint32_t w = (uint32_t)level[0], h = (uint32_t)level[1];
        return codebooks.transcode_slice(into, (w + 3) / 4, (h + 3) / 4, from, (uint32_t)size, as, stride, false, false, alpha,
                                         (uint32_t)n, w, h, 0, &state);
    }

    bool level(const uint8_t *file, const int64_t *plan, const int64_t *level, int64_t n, uint8_t *into) {
        using basist::block_format;
        const uint8_t *colour = file + level[2], *alpha = file + level[5];
        const bool both = plan[2] != 0;
        switch (plan[0]) {
            case TO_BC7:
                return slice(block_format::cBC7_M5_COLOR, 16, colour, level[3], false, level, n, into)
                       && (!both || slice(block_format::cBC7_M5_ALPHA, 16, alpha, level[6], true, level, n, into));
            case TO_ETC2_RGB:
                return slice(block_format::cETC1, 8, colour, level[3], false, level, n, into);
            case TO_ETC2_RGBA:
                return slice(block_format::cETC2_EAC_A8, 16, alpha, level[6], true, level, n, into)
                       && slice(block_format::cETC1, 16, colour, level[3], false, level, n, into + 8);
            case TO_RGBA8:
                return (!both || slice(block_format::cA32, 4, alpha, level[6], true, level, n, into))
                       && slice(both ? block_format::cRGB32 : block_format::cRGBA32, 4, colour, level[3], false, level, n, into);
            default: return false;
        }
    }
};

int32_t etc1s(const uint8_t *file, const int64_t *plan, uint8_t *into) {
    Etc1s *held = new (std::nothrow) Etc1s();
    if (!held) return NO_MEMORY;
    int32_t done = held->codebooks.decode_tables(file + plan[11], (uint32_t)plan[12])
                   && held->codebooks.decode_palettes((uint32_t)plan[7], file + plan[5], (uint32_t)plan[6],
                                                      (uint32_t)plan[10], file + plan[8], (uint32_t)plan[9]) ? DONE : BAD_CODEBOOKS;
    for (int64_t n = 0; n < plan[3] && done == DONE; n++) {
        const int64_t *level = plan + 16 + 8 * n;
        if (!held->level(file, plan, level, n, into + level[7])) done = (int32_t)(BAD_LEVEL + n);
    }
    delete held;
    return done;
}

int32_t uastc(const uint8_t *file, const int64_t *plan, uint8_t *into) {
    using basist::block_format;
    const block_format as = plan[0] == TO_ASTC ? block_format::cASTC_LDR_4x4 : plan[0] == TO_BC7 ? block_format::cBC7 : block_format::cRGBA32;
    uint8_t *undone = nullptr;
    ZSTD_DCtx *zstd = nullptr;
    int32_t done = DONE;
    if (plan[4] > 0) {
        undone = (uint8_t *)malloc((size_t)plan[4]);
        zstd = ZSTD_createDCtx();
        if (!undone || !zstd) done = NO_MEMORY;
    }
    basist::basisu_lowlevel_uastc_ldr_4x4_transcoder blocks;
    for (int64_t n = 0; n < plan[3] && done == DONE; n++) {
        const int64_t *level = plan + 16 + 8 * n;
        const uint8_t *from = file + level[2];
        size_t size = (size_t)level[3];
        if (level[4] > 0) {
            const size_t made = ZSTD_decompressDCtx(zstd, undone, (size_t)level[4], from, size);
            if (ZSTD_isError(made) || made != (size_t)level[4]) { done = (int32_t)(BAD_LEVEL + n); break; }
            from = undone;
            size = made;
        }
        const uint32_t w = (uint32_t)level[0], h = (uint32_t)level[1];
        if (!blocks.transcode_slice(into + level[7], (w + 3) / 4, (h + 3) / 4, from, (uint32_t)size, as, as == block_format::cRGBA32 ? 4 : 16,
                                    false, true, w, h)) {
            done = (int32_t)(BAD_LEVEL + n);
        }
    }
    ZSTD_freeDCtx(zstd);
    free(undone);
    return done;
}

}  // namespace

extern "C" int32_t basisseam_transcode(const uint8_t *file, const int64_t *plan, uint8_t *into) {
    ready();
    return plan[1] != 0 ? uastc(file, plan, into) : etc1s(file, plan, into);
}
