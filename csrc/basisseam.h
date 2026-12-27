// basisseam.h: Basis Universal's transcoder as this package calls it (src/ktx2/detail/transcode.kama; on a page
// js/ktx2seam.js too, in its worker). One call, which reads a plan and nothing else of a file's headers.
#ifndef BASISSEAM_H
#define BASISSEAM_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// The levels of the KTX2 in `file` transcoded into `into`, each from and to where `plan` says, on this thread; any number
// of threads may each be in a call. 0 when every level is done, 1 when there was no memory for it, 2 when the codebooks
// ETC1S's levels share are not ones a level can be read by, and 16 + n when level n's data is not.
//
// `plan` is 16 numbers, then 8 for each level, every offset a byte's in `file` but the last's, in `into`:
//
//   0 the target: 0 RGBA8, 1 ASTC 4x4, 2 BC7, 3 ETC2 RGB, 4 ETC2 RGBA     1 whether it is UASTC, else ETC1S
//   2 whether ETC1S's levels each hold a second slice, for alpha          3 the levels
//   4 the most bytes a level takes once Zstandard's is undone, 0 for none
//   5 6 7 the endpoints' offset, bytes and count     8 9 10 the selectors'     11 12 the tables' offset and bytes
//
//   0 1 the level's width and height in texels       2 3 its data's offset and bytes, ETC1S's first slice's
//   4 the bytes its data is once Zstandard's is undone, 0 where it is stored as it is
//   5 6 ETC1S's second slice's offset and bytes      7 where it goes
//
// Nothing here checks that a plan stays inside `file` and `into`: plan.kama has.
int32_t basisseam_transcode(const uint8_t *file, const int64_t *plan, uint8_t *into);

#ifdef __cplusplus
}
#endif

#endif
