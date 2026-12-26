/* The JPEG fixtures' expectations, from libjpeg-turbo (AGENTS.image.md § Decided, 7 and 9): each fixture decoded as
 * Chromium and Firefox both decode one, JDCT_ISLOW with fancy upsampling and block smoothing (Chromium's
 * jpeg_image_decoder.cc:552-555, Firefox's nsJPEGDecoder.cpp:474-478), to RGBA with an alpha of 255, as
 * @kama/image's default decode gives it, and a grey one kept grey too. Prints kama source for
 * tests/src/expected_jpeg.kama:
 *
 *   expected-jpeg <dir>/<file.jpg>...
 *
 * A decoded file is its size, its format and the CRC-32 of its samples in the layout `Image.bytes()` hands out. A
 * fixture libjpeg-turbo warns on fails the run: every crafted fixture must decode with none, and a damaged file's
 * refusal is a later step's. tools/reference/jpeg.sh builds libjpeg-turbo without SIMD and runs it. */
#include <setjmp.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <jpeglib.h>

static unsigned long g_crc[256];
static void crc_init(void) {
    for (unsigned long n = 0; n < 256; n++) {
        unsigned long c = n;
        for (int k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320UL ^ (c >> 1) : c >> 1;
        g_crc[n] = c;
    }
}
static unsigned long crc_of(const unsigned char *b, size_t n) {
    unsigned long c = 0xffffffffUL;
    for (size_t i = 0; i < n; i++) c = g_crc[(c ^ b[i]) & 0xff] ^ (c >> 8);
    return (c ^ 0xffffffffUL) & 0xffffffffUL;
}

static const char *base(const char *path) {
    const char *s = strrchr(path, '/'), *t = strrchr(path, '\\');
    if (t > s) s = t;
    return s ? s + 1 : path;
}

struct err { struct jpeg_error_mgr pub; jmp_buf jump; int warned; char msg[JMSG_LENGTH_MAX]; };
static void on_error(j_common_ptr c) {
    struct err *e = (struct err *)c->err;
    (*c->err->format_message)(c, e->msg);
    longjmp(e->jump, 1);
}
/* a warning is a level below 0; a trace message, 0 and above, is not one */
static void on_message(j_common_ptr c, int level) {
    struct err *e = (struct err *)c->err;
    if (level < 0 && !e->warned) { e->warned = 1; (*c->err->format_message)(c, e->msg); }
}

/* `data` decoded to `space`, JCS_EXT_RGBA or JCS_GRAYSCALE: its samples, or NULL with `why` where libjpeg-turbo
 * failed or warned. `grey` says whether the file is one component. */
static unsigned char *decode(const unsigned char *data, unsigned long n, J_COLOR_SPACE space, int *w, int *h,
                             size_t *bytes, int *grey, char *why) {
    struct jpeg_decompress_struct d;
    struct err e;
    unsigned char *volatile px = NULL;
    d.err = jpeg_std_error(&e.pub);
    e.pub.error_exit = on_error;
    e.pub.emit_message = on_message;
    e.warned = 0;
    if (setjmp(e.jump)) {
        strcpy(why, e.msg);
        jpeg_destroy_decompress(&d);
        free(px);
        return NULL;
    }
    jpeg_create_decompress(&d);
    jpeg_mem_src(&d, data, n);
    jpeg_read_header(&d, TRUE);
    *grey = d.num_components == 1;
    d.out_color_space = space;
    d.dct_method = JDCT_ISLOW;
    d.do_fancy_upsampling = TRUE;
    d.do_block_smoothing = TRUE;
    jpeg_start_decompress(&d);
    *w = (int)d.output_width;
    *h = (int)d.output_height;
    size_t stride = (size_t)d.output_width * (size_t)d.output_components;
    *bytes = stride * d.output_height;
    px = malloc(*bytes ? *bytes : 1);
    while (d.output_scanline < d.output_height) {
        JSAMPROW row = px + stride * d.output_scanline;
        jpeg_read_scanlines(&d, &row, 1);
    }
    jpeg_finish_decompress(&d);
    jpeg_destroy_decompress(&d);
    if (e.warned) {
        strcpy(why, e.msg);
        free(px);
        return NULL;
    }
    return px;
}

static int one(const char *path) {
    FILE *f = fopen(path, "rb");
    if (!f) { fprintf(stderr, "%s: cannot open\n", path); return 1; }
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    fseek(f, 0, SEEK_SET);
    unsigned char *data = malloc(n > 0 ? (size_t)n : 1);
    size_t got = fread(data, 1, (size_t)n, f);
    fclose(f);
    if (got != (size_t)n) { fprintf(stderr, "%s: short read\n", path); free(data); return 1; }
    char why[JMSG_LENGTH_MAX] = "";
    int w = 0, h = 0, grey = 0;
    size_t bytes = 0;
    unsigned char *px = decode(data, (unsigned long)n, JCS_EXT_RGBA, &w, &h, &bytes, &grey, why);
    if (!px) { fprintf(stderr, "%s: libjpeg-turbo: %s\n", path, why); free(data); return 1; }
    printf("    t.decoded(name: \"%s\", width: %d, height: %d, format: PixelFormat::Rgba8Unorm, alpha: AlphaMode::Opaque, crc: %luui32);\n",
           base(path), w, h, crc_of(px, bytes));
    free(px);
    if (grey) {
        px = decode(data, (unsigned long)n, JCS_GRAYSCALE, &w, &h, &bytes, &grey, why);
        if (!px) { fprintf(stderr, "%s: libjpeg-turbo, kept grey: %s\n", path, why); free(data); return 1; }
        printf("    t.grey(name: \"%s\", format: PixelFormat::R8Unorm, crc: %luui32);\n", base(path), crc_of(px, bytes));
        free(px);
    }
    free(data);
    return 0;
}

int main(int argc, char **argv) {
    crc_init();
    printf("// Generated by tools/reference/jpeg.sh from libjpeg-turbo %s, built without SIMD: do not edit. Each fixture as\n",
           getenv("LJT_VERSION") ? getenv("LJT_VERSION") : "(unknown)");
    printf("// libjpeg-turbo decodes it at the browsers' settings (tools/reference/expected-jpeg.c): its size, format and the\n");
    printf("// CRC-32 of its samples as RGBA, then kept grey where it is one component.\n");
    printf("import { image::PixelFormat, image::AlphaMode, Table };\n\n");
    printf("export { fillExpectedJpeg };\n\n");
    printf("fn void fillExpectedJpeg(ref Table t) {\n");
    int bad = 0;
    for (int i = 1; i < argc; i++) bad |= one(argv[i]);
    printf("}\n");
    return bad;
}
