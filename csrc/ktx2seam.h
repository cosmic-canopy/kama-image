// ktx2seam.h: what the package asks the page to transcode a KTX2 with, on the web (js/ktx2seam.js). Declares and never
// defines, and only a build for the web calls it (src/web/texturing_web.kama).
#ifndef KTX2SEAM_H
#define KTX2SEAM_H

#include <stdint.h>

int32_t ktx2seam_web_new(const uint8_t *file, int32_t size, const int64_t *plan, int32_t steps, int32_t bytes);
int32_t ktx2seam_web_state(int32_t id);
int32_t ktx2seam_web_code(int32_t id);
void ktx2seam_web_take(int32_t id, uint8_t *into, int32_t bytes);
int32_t ktx2seam_web_turn(void);
void ktx2seam_web_file(int32_t id, uint8_t *into, int32_t size);
void ktx2seam_web_drop(int32_t id);

#endif
