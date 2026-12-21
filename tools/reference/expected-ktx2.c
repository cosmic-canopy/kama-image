/* The KTX2 tests' expectations, from libktx: what KTX-Software's reader makes of one file, as Godot 4 reads a KTX2
 * through it (ktxTexture_CreateFromStream, no flags: the header, level index, DFD, key/value data and SGD read and
 * checked, no image data loaded). Prints one line of kama source for tests/src/expected_ktx2.kama:
 *
 *   expected-ktx2 <file.ktx2> <name>
 *
 * A file libktx reads is its facts as libktx keeps them: its base size (1 for a dimension the texture lacks), its
 * dimensions, its layers (1 for a texture that is no array) and whether it is an array, its faces, its levels and
 * whether the file asked for them to be generated (a levelCount of 0), its vkFormat and supercompression, the DFD's
 * colour model, primaries, transfer function and flags, and whether KTXanimData made it a video. A file libktx refuses
 * is the name of its error code, and a KTX 1 file, which libktx reads as one, is "KTX1". Each is named by its path
 * under tests/fixtures/ktx2/. tools/reference/ktx2.sh runs
 * it once a file, so that a file which crashes it is recorded as such and the next is still read. */
#include <ktx.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static const char *code(KTX_error_code e) {
    switch (e) {
      case KTX_FILE_DATA_ERROR: return "KTX_FILE_DATA_ERROR";
      case KTX_FILE_ISPIPE: return "KTX_FILE_ISPIPE";
      case KTX_FILE_OPEN_FAILED: return "KTX_FILE_OPEN_FAILED";
      case KTX_FILE_OVERFLOW: return "KTX_FILE_OVERFLOW";
      case KTX_FILE_READ_ERROR: return "KTX_FILE_READ_ERROR";
      case KTX_FILE_SEEK_ERROR: return "KTX_FILE_SEEK_ERROR";
      case KTX_FILE_UNEXPECTED_EOF: return "KTX_FILE_UNEXPECTED_EOF";
      case KTX_FILE_WRITE_ERROR: return "KTX_FILE_WRITE_ERROR";
      case KTX_GL_ERROR: return "KTX_GL_ERROR";
      case KTX_INVALID_OPERATION: return "KTX_INVALID_OPERATION";
      case KTX_INVALID_VALUE: return "KTX_INVALID_VALUE";
      case KTX_NOT_FOUND: return "KTX_NOT_FOUND";
      case KTX_OUT_OF_MEMORY: return "KTX_OUT_OF_MEMORY";
      case KTX_TRANSCODE_FAILED: return "KTX_TRANSCODE_FAILED";
      case KTX_UNKNOWN_FILE_FORMAT: return "KTX_UNKNOWN_FILE_FORMAT";
      case KTX_UNSUPPORTED_TEXTURE_TYPE: return "KTX_UNSUPPORTED_TEXTURE_TYPE";
      case KTX_UNSUPPORTED_FEATURE: return "KTX_UNSUPPORTED_FEATURE";
      case KTX_LIBRARY_NOT_LINKED: return "KTX_LIBRARY_NOT_LINKED";
      case KTX_DECOMPRESS_LENGTH_ERROR: return "KTX_DECOMPRESS_LENGTH_ERROR";
      case KTX_DECOMPRESS_CHECKSUM_ERROR: return "KTX_DECOMPRESS_CHECKSUM_ERROR";
      default: return "KTX_UNKNOWN";
    }
}

/* --formats <file> <base>: libktx's answer for the file with each vkFormat read from stdin in its place, one line each:
 * every format libktx's lists name and the values about them, on a base whose DFD says sRGB and one whose says linear,
 * so its prohibited, valid, sRGB and sRGB-variant lists are each held to the read's. */
static int formats(const char *path, const char *base) {
    FILE *f = fopen(path, "rb");
    if (!f) { perror(path); return 2; }
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    fseek(f, 0, SEEK_SET);
    unsigned char *bytes = malloc((size_t)n);
    if (!bytes || fread(bytes, 1, (size_t)n, f) != (size_t)n) { fprintf(stderr, "%s: short read\n", path); return 2; }
    fclose(f);
    unsigned long vk;
    while (scanf("%lu", &vk) == 1) {
        for (int i = 0; i < 4; i++) bytes[12 + i] = (unsigned char)(vk >> (8 * i));
        ktxTexture *tex = NULL;
        KTX_error_code e = ktxTexture_CreateFromMemory(bytes, (ktx_size_t)n, KTX_TEXTURE_CREATE_NO_FLAGS, &tex);
        printf("    t.format(file: \"%s\", vkFormat: %luui32, error: \"%s\");\n", base, vk, e == KTX_SUCCESS ? "read" : code(e));
        if (tex) ktxTexture_Destroy(tex);
    }
    free(bytes);
    return 0;
}

int main(int argc, char **argv) {
    if (argc == 4 && strcmp(argv[1], "--formats") == 0) return formats(argv[2], argv[3]);
    if (argc != 3) { fprintf(stderr, "usage: expected-ktx2 <file.ktx2> <name>\n"); return 2; }
    FILE *f = fopen(argv[1], "rb");
    if (!f) { perror(argv[1]); return 2; }
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    fseek(f, 0, SEEK_SET);
    unsigned char *bytes = malloc(n > 0 ? (size_t)n : 1);
    if (!bytes || fread(bytes, 1, (size_t)n, f) != (size_t)n) { fprintf(stderr, "%s: short read\n", argv[1]); return 2; }
    fclose(f);

    const char *name = argv[2];
    ktxTexture *tex = NULL;
    KTX_error_code e = ktxTexture_CreateFromMemory(bytes, (ktx_size_t)n, KTX_TEXTURE_CREATE_NO_FLAGS, &tex);
    if (e != KTX_SUCCESS) {
        printf("    t.refused(name: \"%s\", error: \"%s\");\n", name, code(e));
    } else if (tex->classId != ktxTexture2_c) {
        printf("    t.refused(name: \"%s\", error: \"KTX1\");\n", name);
        ktxTexture_Destroy(tex);
    } else {
        ktxTexture2 *t2 = (ktxTexture2 *)tex;
        unsigned w3 = t2->pDfd[3];
        printf("    t.read(name: \"%s\", facts: \"%ux%ux%u dimensions %u layers %u array %s faces %u levels %u generated %s"
               " vkFormat %u supercompression %u model %u primaries %u transfer %u flags %u video %s\");\n",
               name, tex->baseWidth, tex->baseHeight, tex->baseDepth, tex->numDimensions, tex->numLayers,
               tex->isArray ? "true" : "false", tex->numFaces, tex->numLevels, tex->generateMipmaps ? "true" : "false",
               t2->vkFormat, (unsigned)t2->supercompressionScheme, w3 & 0xFF, (w3 >> 8) & 0xFF, (w3 >> 16) & 0xFF,
               w3 >> 24, t2->isVideo ? "true" : "false");
        ktxTexture_Destroy(tex);
    }
    free(bytes);
    return 0;
}
