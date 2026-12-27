// The second reference for tools/reference/ktx2-textures.sh: libktx's `ktxTexture2_TranscodeBasis`, which reads the file
// with a reader of its own and calls the transcoder it ships. Prints what expected-textures.cpp prints, but the alpha.
//
//   expected-textures-libktx <file.ktx2>...
#include <ktx.h>
#include <stdio.h>
#include <string.h>

static unsigned crc(unsigned c, const unsigned char *b, size_t n) {
    c = ~c;
    for (size_t i = 0; i < n; i++) { c ^= b[i]; for (int k = 0; k < 8; k++) c = (c >> 1) ^ (0xedb88320u & (0u - (c & 1))); }
    return ~c;
}

int main(int argc, char **argv) {
    static const struct { const char *name; ktx_transcode_fmt_e as; } formats[] = {
        { "Rgba8Unorm", KTX_TTF_RGBA32 }, { "Bc7RgbaUnorm", KTX_TTF_BC7_RGBA }, { "Etc2Rgb8Unorm", KTX_TTF_ETC1_RGB },
        { "Etc2Rgba8Unorm", KTX_TTF_ETC2_RGBA }, { "Astc4x4Unorm", KTX_TTF_ASTC_4x4_RGBA } };
    for (int i = 1; i < argc; i++) {
        const char *name = strrchr(argv[i], '/') ? strrchr(argv[i], '/') + 1 : argv[i];
        for (int k = 0; k < 5; k++) {
            ktxTexture2 *t = 0;
            if (ktxTexture2_CreateFromNamedFile(argv[i], KTX_TEXTURE_CREATE_LOAD_IMAGE_DATA_BIT, &t) != KTX_SUCCESS) { printf("%s refused\n", name); break; }
            const int etc1s = t->supercompressionScheme == KTX_SS_BASIS_LZ, two = ktxTexture2_GetNumComponents(t) % 2 == 0;
            int wanted = k < 2 || (k == 2 && etc1s && !two) || (k == 3 && etc1s && two) || (k == 4 && !etc1s);
            if (wanted) {
                KTX_error_code e = ktxTexture2_TranscodeBasis(t, formats[k].as, 0);
                unsigned sum = 0;
                for (unsigned l = 0; e == KTX_SUCCESS && l < t->numLevels; l++) {
                    ktx_size_t at = 0;
                    ktxTexture_GetImageOffset(ktxTexture(t), l, 0, 0, &at);
                    sum = crc(sum, ktxTexture_GetData(ktxTexture(t)) + at, ktxTexture_GetImageSize(ktxTexture(t), l));
                }
                if (e == KTX_SUCCESS) printf("%s %s %u %u %u %u\n", name, formats[k].name, t->baseWidth, t->baseHeight, t->numLevels, sum);
                else printf("%s %s failed: %s\n", name, formats[k].name, ktxErrorString(e));
            }
            ktxTexture2_Destroy(t);
        }
    }
    return 0;
}
