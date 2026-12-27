// imageseam.h: what the package asks the page, on the web (js/imageseam.js). Declares and never defines, and only a build
// for the web calls it (src/web/picture_web.kama).
#ifndef IMAGESEAM_H
#define IMAGESEAM_H

#include <stdint.h>

int32_t imageseam_web_new(int32_t size);
void imageseam_web_piece(int32_t id, const uint8_t *from, int32_t size);
void imageseam_web_decode(int32_t id, const char *type, int32_t width, int32_t height);
int32_t imageseam_web_state(int32_t id);
void imageseam_web_take(int32_t id, uint8_t *into, int32_t size, int32_t channels);
void imageseam_web_drop(int32_t id);

#endif
