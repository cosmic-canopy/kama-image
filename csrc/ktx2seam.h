// ktx2seam.h: what the package asks the page to transcode a KTX2 with, on the web (js/ktx2seam.js). Only a build for the
// web calls it (src/web/texturing_web.kama).
#ifndef KTX2SEAM_H
#define KTX2SEAM_H

#include <stdint.h>
#include "basisseam.h"

int32_t ktx2seam_web_new(int32_t (*transcode)(const uint8_t *, const int64_t *, uint8_t *),
                         const uint8_t *file, int32_t size, const int64_t *plan, int32_t steps, int32_t bytes);

// The transcoder is handed to the page by its address, here, so it is in a program only where this call is. Named in the
// page's code (`__deps`), emscripten would keep it, and its 84 KB of tables, in every program that has this call compiled,
// whether or not anything reaches it (tests/unasked).
static inline int32_t ktx2seam_web_ask(const uint8_t *file, int32_t size, const int64_t *plan, int32_t steps, int32_t bytes) {
    return ktx2seam_web_new(basisseam_transcode, file, size, plan, steps, bytes);
}
int32_t ktx2seam_web_state(int32_t id);
int32_t ktx2seam_web_code(int32_t id);
void ktx2seam_web_take(int32_t id, uint8_t *into, int32_t bytes);
int32_t ktx2seam_web_turn(void);
void ktx2seam_web_file(int32_t id, uint8_t *into, int32_t size);
void ktx2seam_web_drop(int32_t id);

#endif
