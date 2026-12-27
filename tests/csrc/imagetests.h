// imagetests.h: what the tests ask of their page (js/imagetests.js). Declares and never defines, and only the page's
// cases call it (src/page_web.kama).
#ifndef IMAGETESTS_H
#define IMAGETESTS_H

#include <stdint.h>

void imagetests_browser(int32_t mode);
int32_t imagetests_count(int32_t what);

#endif
