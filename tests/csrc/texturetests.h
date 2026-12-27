// texturetests.h: what the texture requests' cases ask of their page (js/texturetests.js). Declares and never defines, and
// only a build for the web calls it (src/texturepage_web.kama).
#ifndef TEXTURETESTS_H
#define TEXTURETESTS_H

#include <stdint.h>

void texturetests_browser(int32_t mode);
int32_t texturetests_count(int32_t what);

#endif
