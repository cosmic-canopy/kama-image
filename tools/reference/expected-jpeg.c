/* The JPEG fixtures' expectations, from libjpeg-turbo (AGENTS.image.md § Decided, 7 and 9): each fixture decoded as
 * Chromium and Firefox both decode one, JDCT_ISLOW with fancy upsampling and block smoothing (Chromium's
 * jpeg_image_decoder.cc:552-555, Firefox's nsJPEGDecoder.cpp:474-478), to RGBA with an alpha of 255, as
 * @kama/image's default decode gives it, and a grey one kept grey too. Prints kama source for
 * tests/src/expected_jpeg.kama:
 *
 *   expected-jpeg <dir>/<file.jpg>...
 *   expected-jpeg --cuts <file.jpg>    a sound file's every cut, a line each, as `imagetests --cuts <file.jpg>` prints
 *                                      the decoder's, to compare the two where a digest differs
 *   expected-jpeg --picture <file.jpg> <length> <out>   a sound file's picture, cut to that length or whole at its own,
 *                                      written to <out> for jpeg-pictures.mjs
 *
 * A decoded file is its size, its format and the CRC-32 of its samples in the layout `Image.bytes()` hands out. A
 * damaged file, one named damaged-*, is libjpeg-turbo's first warning or its refusal, whichever comes first: its
 * message code, and the byte it names, as decided on 2026-12-26 (decision 9). libjpeg-turbo names no byte, so the
 * byte is found from where it stood when it spoke:
 *
 *   JWRN_HUFF_BAD_CODE    the first byte of the entropy-coded segment holding the byte last read: the byte after its
 *                         scan's header, or after the restart marker before it. The bit reader never reads past a
 *                         marker, and a marker it has read ends at the byte before the next segment's first
 *   JWRN_HIT_MARKER       the 0xFF of the marker that cut the segment short, the last two bytes read
 *   JWRN_MUST_RESYNC      the 0xFF of the restart marker out of turn, the last two bytes read
 *   JWRN_JPEG_EOF         the file's length
 *   JWRN_ADOBE_XFORM      the transform's byte of the last Adobe APP14 before the first scan, the one
 *                         default_decompress_parms reads once, at the first SOS (examine_app14 keeps each one's)
 *   JWRN_BOGUS_PROGRESSION  the Ss of the scan whose header was the last read, its third byte from the end:
 *                         start_pass_phuff_decoder warns as the scan starts, before any of its data is read
 *   JERR_NO_HUFF_TABLE    the table selectors, in the scan header last read, of the first of its components whose
 *                         table is not defined, as start_pass makes each in turn (a sequential scan's DC then AC, a
 *                         progressive first DC scan's DC, an AC scan's AC; jpeg_make_d_derived_tbl)
 *
 *   JERR_BAD_PROGRESSION  the Ss of the scan whose header was the last read, as JWRN_BOGUS_PROGRESSION
 *   JERR_BAD_MCU_SIZE     the frame header's 0xFF
 *   JERR_BAD_HUFF_TABLE   while a DHT is read, its table's first byte, that and its 16 counts the last read (get_dht);
 *                         as a scan starts, the selectors of the first of its components whose table has more codes of
 *                         a length than there are (C.2, jpeg_make_d_derived_tbl)
 *
 * Any other has no byte yet, and a damaged fixture whose first warning it is fails the run until its rule is written
 * here with that fixture.
 *
 * Three warnings are read past in every file, as the decoder reads them past, since the picture is whole and exactly
 * the file's (decision 9, 2026-12-26): JWRN_JFIF_MAJOR, a JFIF APP0 of a major version other than 1, read as any
 * (examine_app0); JWRN_EXTRANEOUS_DATA for bytes after a segment's coded data, before a restart
 * marker or the marker that ends a scan; and JWRN_NOT_SEQUENTIAL, a sequential scan's Ss, Se, Ah and Al other than
 * 0, 63, 0 and 0, read as those (jdhuff.c:86-92). Whether libjpeg-turbo warns of the first, and at which marker,
 * depends on where its bit buffer stands. Bytes it has read with a restart marker are counted with no warning
 * (process_restart, jdhuff.c:519, the only count kept so), and the count is added to the next warning, at whatever
 * marker that comes (jdmarker.c:925-927). So the warning is read past where its marker is one the file's walk reaches
 * with nothing before it but fill bytes or a segment's coded data: a segment's end, or a table or scan header after
 * one, whose count was kept from a restart. Junk between a file's segments stops the walk, and its warning is one a
 * sound fixture fails on. Bytes after a restart marker past a scan's last MCU, which only the marker reader meets
 * (JTRC_PARMLESS_MARKER), are read past in a file of one scan, whose scan holds more than its frame, and are junk in
 * one of several (jpeg_has_multiple_scans), where they may be a table whose marker was damaged (2026-12-26).
 *
 * Every file is read through a source that hands libjpeg-turbo one byte a call, so decode_mcu never takes its fast
 * path, which reads a bad Huffman code as 0 with no warning (jdhuff.h:240-241, taken while 512 bytes a block are
 * buffered, jdhuff.c:783-785), and its bit reader stops at a marker, never reading past it (jdhuff.c:301). Each byte
 * read is so where libjpeg-turbo stood, at most one past it. A fixture not named damaged-* that libjpeg-turbo warns
 * on fails the run, and so does a damaged one it reads with no warning. tools/reference/jpeg.sh builds libjpeg-turbo
 * without SIMD and runs it.
 *
 * A sound file that ends early is held too, at every length from its first scan's first data byte to one byte short
 * of the file: libjpeg-turbo's picture of it, a fake EOI given at its end as jdatasrc.c gives one, and whether any of
 * the picture is missing, as `Image.isPartial()` says it (decision 9, 2026-12-26). A cut inside a segment between two
 * scans is read as the file ended at that segment's 0xFF, since the fake EOI's bytes would be read as the segment's
 * own. Something is missing where the bits ran out in a scan (JWRN_HIT_MARKER), or else where a component was never
 * sent (no quant_table latched) or a progressive file's coefficient is not known in full (its coef_bits not 0). A row
 * holds the CRC-32 of the cuts in order, five bytes each: the picture's CRC-32, highest byte first, then 1 or 0.
 *
 * And every fixture, sound or damaged, is held at every single-bit flip, each byte's from its lowest bit: a row holds
 * the CRC-32 of the flips in order, five bytes each, 1 and the picture's CRC-32 where libjpeg-turbo reads the file with
 * no warning but those three, or five of 0 where it warns of it or refuses it. */
#include <setjmp.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <jpeglib.h>
#include <jerror.h>

/* libjpeg-turbo's message codes by name, from jerror.h's own list: the enum came with the first inclusion */
#define JMESSAGE(code, string) #code,
static const char *const g_codes[] = {
#include <jerror.h>
    NULL
};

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

/* The file, handed to libjpeg-turbo a byte a call, then a fake EOI, as jdatasrc.c's fill_mem_input_buffer gives one */
struct bytes {
    struct jpeg_source_mgr pub;
    const unsigned char *data;
    size_t n, handed;
};
static const JOCTET g_eoi[2] = { 0xFF, JPEG_EOI };
static void src_init(j_decompress_ptr d) { (void)d; }
static void src_term(j_decompress_ptr d) { (void)d; }
static boolean src_fill(j_decompress_ptr d) {
    struct bytes *s = (struct bytes *)d->src;
    if (s->handed < s->n) {
        s->pub.next_input_byte = s->data + s->handed;
        s->pub.bytes_in_buffer = 1;
        s->handed++;
    } else {
        WARNMS(d, JWRN_JPEG_EOF);
        s->pub.next_input_byte = g_eoi;
        s->pub.bytes_in_buffer = 2;
    }
    return TRUE;
}
/* as jdatasrc.c's skip_input_data */
static void src_skip(j_decompress_ptr d, long num) {
    struct jpeg_source_mgr *s = d->src;
    if (num <= 0) return;
    while (num > (long)s->bytes_in_buffer) {
        num -= (long)s->bytes_in_buffer;
        (void)(*s->fill_input_buffer)(d);
    }
    s->next_input_byte += num;
    s->bytes_in_buffer -= (size_t)num;
}

/* The first byte of each entropy-coded segment, and the code byte of each marker reached, found by walking the file
 * as B.1.1 lays it out: each marker past any fill 0xFF and its segment's length, which TEM and a restart marker have
 * none of, and a scan's data to the first marker
 * in it that is not 0xFF 0x00 or a restart marker, each restart marker ending a segment and beginning one. The walk
 * stops at a byte that is not 0xFF where a marker is due, junk between two segments. */
struct layout {
    long *starts; size_t nstarts;
    long *marks; size_t nmarks;
    long *between; size_t nbetween;   /* each segment after the first scan, but the scans' data: its 0xFF, then its end */
    long adobe, frame;                /* the last Adobe transform before the first scan, the first frame header */
    int scanned;
};
static void push(long **a, size_t *n, long v) {
    *a = realloc(*a, (*n + 1) * sizeof **a);
    (*a)[(*n)++] = v;
}
static void lay_out(const unsigned char *b, size_t n, struct layout *l) {
    memset(l, 0, sizeof *l);
    l->adobe = -1;
    l->frame = -1;
    size_t p = 2;
    while (p + 3 < n && b[p] == 0xFF) {
        while (p + 3 < n && b[p + 1] == 0xFF) p++;
        unsigned c = b[p + 1];
        push(&l->marks, &l->nmarks, (long)(p + 1));
        if (c == 0xD9) return;
        if (c == 0x01 || (c >= 0xD0 && c <= 0xD7)) { p += 2; continue; }
        size_t length = ((size_t)b[p + 2] << 8) | b[p + 3];
        /* examine_app14's Adobe marker: 12 bytes of data or more, beginning "Adobe" */
        if (c == 0xEE && !l->scanned && length >= 2 + 12 && p + 4 + 12 <= n && memcmp(b + p + 4, "Adobe", 5) == 0) {
            l->adobe = (long)(p + 4 + 11);
        }
        if (l->frame < 0 && c >= 0xC0 && c <= 0xC2) l->frame = (long)p;
        if (l->scanned) {
            push(&l->between, &l->nbetween, (long)p);
            push(&l->between, &l->nbetween, (long)(p + 2 + length));
        }
        p += 2 + length;
        if (c != 0xDA) continue;
        l->scanned = 1;
        push(&l->starts, &l->nstarts, (long)p);
        while (p < n) {
            if (b[p] != 0xFF) { p++; continue; }
            size_t q = p + 1;
            while (q < n && b[q] == 0xFF) q++;
            if (q >= n) return;
            if (b[q] == 0) { p = q + 1; continue; }
            push(&l->marks, &l->nmarks, (long)q);
            if (b[q] >= 0xD0 && b[q] <= 0xD7) { push(&l->starts, &l->nstarts, (long)(q + 1)); p = q + 1; continue; }
            p = q - 1;
            break;
        }
    }
}
/* the greatest of `a` at or before `at`, or -1 */
static long at_or_before(const long *a, size_t n, long at) {
    long best = -1;
    for (size_t i = 0; i < n; i++) if (a[i] <= at && a[i] > best) best = a[i];
    return best;
}

struct err {
    struct jpeg_error_mgr pub;
    jmp_buf jump;
    int spoke, code;
    long at;
    char msg[JMSG_LENGTH_MAX];
    struct bytes *src;
    const struct layout *lay;
    int cut, ran;     /* the file is cut, and the bits ran out in a scan */
    int stray;        /* the marker reader's last marker: a restart marker no scan was due, or TEM, else 0 */
};
/* Whether a table has more codes of some length than there are (C.2) */
static int overfull(const JHUFF_TBL *t) {
    long code = 0;
    for (int l = 1; l <= 16; l++) {
        code = (code << 1) + t->bits[l];
        if (code > 1L << l) return 1;
    }
    return 0;
}
/* The byte libjpeg-turbo's first warning or refusal names, from where it stood (the header's table), or -1 */
static long byte_of(j_common_ptr c, int code) {
    struct err *e = (struct err *)c->err;
    long handed = (long)e->src->handed;
    if (code == JWRN_JPEG_EOF) return (long)e->src->n;
    if (code == JWRN_ADOBE_XFORM) return e->lay->adobe;
    if (code == JWRN_BOGUS_PROGRESSION || code == JERR_BAD_PROGRESSION) return handed - 3;
    if (code == JERR_BAD_MCU_SIZE) return e->lay->frame;
    j_decompress_ptr d = (j_decompress_ptr)c;
    if (code == JERR_BAD_HUFF_TABLE && d->unread_marker == 0xC4) return handed - 17;
    if (code == JERR_NO_HUFF_TABLE || code == JERR_BAD_HUFF_TABLE) {
        int ns = d->comps_in_scan;
        int dc = !d->progressive_mode || (d->Ss == 0 && d->Ah == 0);
        int ac = !d->progressive_mode || d->Ss != 0;
        for (int i = 0; i < ns; i++) {
            int td = d->cur_comp_info[i]->dc_tbl_no, ta = d->cur_comp_info[i]->ac_tbl_no;
            int noDc = dc && (td < 0 || td >= NUM_HUFF_TBLS || d->dc_huff_tbl_ptrs[td] == NULL || overfull(d->dc_huff_tbl_ptrs[td]));
            int noAc = ac && (ta < 0 || ta >= NUM_HUFF_TBLS || d->ac_huff_tbl_ptrs[ta] == NULL || overfull(d->ac_huff_tbl_ptrs[ta]));
            /* the header ends at the byte before `handed`: its length, Ns, then each component's id and selectors */
            if (noDc || noAc) return handed - (6 + 2 * ns) + 4 + 2 * i;
        }
        return -1;
    }
    if (code == JWRN_HUFF_BAD_CODE) return at_or_before(e->lay->starts, e->lay->nstarts, handed - 1);
    if (code == JWRN_HIT_MARKER || code == JWRN_MUST_RESYNC) return handed - 2;
    return -1;
}
static void first_spoken(j_common_ptr c) {
    struct err *e = (struct err *)c->err;
    if (e->spoke) return;
    e->spoke = 1;
    e->code = c->err->msg_code;
    e->at = byte_of(c, e->code);
    (*c->err->format_message)(c, e->msg);
}
static void on_error(j_common_ptr c) {
    first_spoken(c);
    longjmp(((struct err *)c->err)->jump, 1);
}
/* Whether a warning is one the decoder reads past (the header's three). next_marker raises JWRN_EXTRANEOUS_DATA once it
 * has read the marker's code, the last byte handed, which must be one the walk reached. */
static int read_past(j_common_ptr c, int code) {
    struct err *e = (struct err *)c->err;
    if (code == JWRN_NOT_SEQUENTIAL || code == JWRN_JFIF_MAJOR) return 1;
    if (code != JWRN_EXTRANEOUS_DATA) return 0;
    if (e->stray) return e->stray >= JPEG_RST0 && e->stray <= JPEG_RST0 + 7 && !jpeg_has_multiple_scans((j_decompress_ptr)c);
    long at = (long)e->src->handed - 1;
    for (size_t i = 0; i < e->lay->nmarks; i++) if (e->lay->marks[i] == at) return 1;
    return 0;
}
/* a warning is a level below 0; a trace message, 0 and above, is not one */
static void on_message(j_common_ptr c, int level) {
    struct err *e = (struct err *)c->err;
    int code = c->err->msg_code;
    /* read_markers traces each marker it meets, a restart marker or TEM as this one */
    if (level >= 0) { e->stray = code == JTRC_PARMLESS_MARKER ? c->err->msg_parm.i[0] : 0; return; }
    if (e->cut) {
        /* what a sound file's cut gives: its end, a scan's bits run out, a restart marker not there, then codes read
         * from the zeros put after them, and bytes after coded data; any other is a warning a cut does not explain */
        if (code == JWRN_HIT_MARKER) e->ran = 1;
        if (code == JWRN_JPEG_EOF || code == JWRN_HIT_MARKER || code == JWRN_MUST_RESYNC || code == JWRN_EXTRANEOUS_DATA
            || code == JWRN_NOT_SEQUENTIAL || code == JWRN_JFIF_MAJOR || (code == JWRN_HUFF_BAD_CODE && e->ran)) return;
    } else if (read_past(c, code)) return;
    first_spoken(c);
}

/* Whether any of a cut file's picture is missing (the header's last rule), once libjpeg-turbo has read it all */
static int missing(j_decompress_ptr d) {
    if (((struct err *)d->err)->ran) return 1;
    for (int c = 0; c < d->num_components; c++) {
        if (d->comp_info[c].quant_table == NULL) return 1;
        for (int k = 0; d->progressive_mode && k < DCTSIZE2; k++) if (d->coef_bits[c][k] != 0) return 1;
    }
    return 0;
}

/* `data` decoded to `space`, JCS_EXT_RGBA or JCS_GRAYSCALE: its samples, or NULL where libjpeg-turbo refused it, and
 * in `e` its first warning or refusal. `grey` says whether the file is one component. `cut` says `data` is a sound
 * file's first bytes, and `part` then whether any of its picture is missing. */
static unsigned char *decode(const unsigned char *data, unsigned long n, const struct layout *lay, J_COLOR_SPACE space,
                             int cut, int *w, int *h, size_t *bytes, int *grey, int *part, struct err *e) {
    struct jpeg_decompress_struct d;
    struct bytes src;
    unsigned char *volatile px = NULL;
    d.err = jpeg_std_error(&e->pub);
    e->pub.error_exit = on_error;
    e->pub.emit_message = on_message;
    e->spoke = 0;
    e->cut = cut;
    e->ran = 0;
    e->stray = 0;
    e->code = 0;
    e->at = -1;
    e->msg[0] = 0;
    e->src = &src;
    e->lay = lay;
    if (setjmp(e->jump)) {
        jpeg_destroy_decompress(&d);
        free(px);
        return NULL;
    }
    jpeg_create_decompress(&d);
    memset(&src, 0, sizeof src);
    src.pub.init_source = src_init;
    src.pub.fill_input_buffer = src_fill;
    src.pub.skip_input_data = src_skip;
    src.pub.resync_to_restart = jpeg_resync_to_restart;
    src.pub.term_source = src_term;
    src.data = data;
    src.n = n;
    d.src = &src.pub;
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
    *part = cut && missing(&d);
    jpeg_finish_decompress(&d);
    jpeg_destroy_decompress(&d);
    return px;
}

/* A sound file's every cut, from its first scan's first data byte to one byte short of the file: the row's digest, or
 * with `list` a line each, its length, the picture's CRC-32 and whether any is missing. Not 0 where libjpeg-turbo
 * refused one or warned of what a cut does not explain. */
static int cuts(const char *path, const unsigned char *data, size_t n, const struct layout *lay, int list) {
    long from = lay->starts[0];
    unsigned char *all = malloc((n - (size_t)from) * 5 + 1), *o = all;
    int bad = 0;
    for (size_t length = (size_t)from; length < n; length++) {
        size_t read = length;
        for (size_t i = 0; i < lay->nbetween; i += 2) {
            if ((long)length > lay->between[i] && (long)length < lay->between[i + 1]) read = (size_t)lay->between[i];
        }
        struct err e;
        int w = 0, h = 0, grey = 0, part = 0;
        size_t bytes = 0;
        unsigned char *px = decode(data, (unsigned long)read, lay, JCS_EXT_RGBA, 1, &w, &h, &bytes, &grey, &part, &e);
        if (e.spoke) {
            fprintf(stderr, "%s, cut to %zu bytes: libjpeg-turbo: %s\n", path, length, e.msg);
            bad = 1;
        }
        unsigned long crc = px ? crc_of(px, bytes) : 0;
        if (list) printf("%zu %lu %d\n", length, crc, part);
        for (int k = 24; k >= 0; k -= 8) *o++ = (unsigned char)(crc >> k);
        *o++ = (unsigned char)part;
        free(px);
    }
    if (!list) printf("    t.cut(name: \"%s\", from: %ld, crc: %luui32);\n", base(path), from, crc_of(all, (size_t)(o - all)));
    free(all);
    return bad;
}

/* A file's every single-bit flip: the row's digest, or with `list` a line each, the byte, the bit, the picture's CRC-32
 * or `-` where libjpeg-turbo gave none, and its first warning or refusal and the byte it names, or `-` where it was
 * silent but for what the decoder reads past. */
static void flips(const char *path, unsigned char *data, size_t n, int list) {
    unsigned char *all = malloc(n * 40), *o = all;
    for (size_t at = 0; at < n; at++) {
        for (int bit = 0; bit < 8; bit++) {
            data[at] ^= (unsigned char)(1 << bit);
            struct layout lay;
            lay_out(data, n, &lay);
            struct err e;
            int w = 0, h = 0, grey = 0, part = 0;
            size_t bytes = 0;
            unsigned char *px = decode(data, (unsigned long)n, &lay, JCS_EXT_RGBA, 0, &w, &h, &bytes, &grey, &part, &e);
            unsigned long crc = px ? crc_of(px, bytes) : 0;
            int read = px && !e.spoke;
            *o++ = (unsigned char)read;
            for (int k = 24; k >= 0; k -= 8) *o++ = (unsigned char)(read ? crc >> k : 0);
            if (list) {
                printf("%zu %d ", at, bit);
                if (px) printf("%lu ", crc); else printf("- ");
                if (e.spoke) printf("%s %ld\n", g_codes[e.code], e.at); else printf("- -1\n");
            }
            free(px);
            free(lay.starts);
            free(lay.marks);
            free(lay.between);
            data[at] ^= (unsigned char)(1 << bit);
        }
    }
    if (!list) printf("    t.flips(name: \"%s\", crc: %luui32);\n", base(path), crc_of(all, (size_t)(o - all)));
    free(all);
}

/* A sound file's picture, cut to `length` bytes, or whole at its own, written to `out` as it is decoded: its width and
 * height, four bytes each, the highest first, then its samples as RGBA. */
static int picture(const char *path, const unsigned char *data, size_t n, const struct layout *lay, size_t length,
                   const char *out) {
    size_t read = length < n ? length : n;
    for (size_t i = 0; i < lay->nbetween; i += 2) {
        if ((long)length > lay->between[i] && (long)length < lay->between[i + 1]) read = (size_t)lay->between[i];
    }
    struct err e;
    int w = 0, h = 0, grey = 0, part = 0;
    size_t bytes = 0;
    unsigned char *px = decode(data, (unsigned long)read, lay, JCS_EXT_RGBA, length < n, &w, &h, &bytes, &grey, &part, &e);
    if (!px || e.spoke) { fprintf(stderr, "%s, %zu bytes of it: libjpeg-turbo: %s\n", path, length, e.msg); free(px); return 1; }
    FILE *f = fopen(out, "wb");
    if (!f) { fprintf(stderr, "%s: cannot write\n", out); free(px); return 1; }
    for (int k = 24; k >= 0; k -= 8) fputc((w >> k) & 255, f);
    for (int k = 24; k >= 0; k -= 8) fputc((h >> k) & 255, f);
    fwrite(px, 1, bytes, f);
    free(px);
    return fclose(f) != 0;
}

enum mode { ROWS, CUTS, FLIPS, PICTURE };

static int one(const char *path, enum mode mode, size_t length, const char *out) {
    int list = mode == CUTS;
    FILE *f = fopen(path, "rb");
    if (!f) { fprintf(stderr, "%s: cannot open\n", path); return 1; }
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    fseek(f, 0, SEEK_SET);
    unsigned char *data = malloc(n > 0 ? (size_t)n : 1);
    size_t got = fread(data, 1, (size_t)n, f);
    fclose(f);
    if (got != (size_t)n) { fprintf(stderr, "%s: short read\n", path); free(data); return 1; }
    if (mode == FLIPS) { flips(path, data, (size_t)n, 1); free(data); return 0; }
    struct layout lay;
    lay_out(data, (size_t)n, &lay);
    if (mode == PICTURE) return picture(path, data, (size_t)n, &lay, length, out);
    struct err e;
    int damaged = strncmp(base(path), "damaged-", 8) == 0;
    int w = 0, h = 0, grey = 0, part = 0, bad = 0;
    size_t bytes = 0;
    unsigned char *px = decode(data, (unsigned long)n, &lay, JCS_EXT_RGBA, 0, &w, &h, &bytes, &grey, &part, &e);
    if (list) {
        if (damaged || e.spoke) { fprintf(stderr, "%s: --cuts takes a sound file\n", path); bad = 1; }
        else bad = cuts(path, data, (size_t)n, &lay, 1);
    } else if (damaged) {
        if (!e.spoke) { fprintf(stderr, "%s: libjpeg-turbo reads it with no warning\n", path); bad = 1; }
        else if (e.at < 0) { fprintf(stderr, "%s: libjpeg-turbo: %s (%s), whose byte has no rule yet\n", path, e.msg, g_codes[e.code]); bad = 1; }
        else printf("    t.damaged(name: \"%s\", libjpeg: \"%s\", at: %ld);\n", base(path), g_codes[e.code], e.at);
    } else if (e.spoke) {
        fprintf(stderr, "%s: libjpeg-turbo: %s\n", path, e.msg);
        bad = 1;
    } else {
        printf("    t.decoded(name: \"%s\", width: %d, height: %d, format: PixelFormat::Rgba8Unorm, alpha: AlphaMode::Opaque, crc: %luui32);\n",
               base(path), w, h, crc_of(px, bytes));
        if (grey) {
            free(px);
            px = decode(data, (unsigned long)n, &lay, JCS_GRAYSCALE, 0, &w, &h, &bytes, &grey, &part, &e);
            if (e.spoke) { fprintf(stderr, "%s: libjpeg-turbo, kept grey: %s\n", path, e.msg); bad = 1; }
            else printf("    t.grey(name: \"%s\", format: PixelFormat::R8Unorm, crc: %luui32);\n", base(path), crc_of(px, bytes));
        }
        bad |= cuts(path, data, (size_t)n, &lay, 0);
    }
    if (!list) flips(path, data, (size_t)n, 0);
    free(px);
    free(lay.starts);
    free(lay.marks);
    free(lay.between);
    free(data);
    return bad;
}

int main(int argc, char **argv) {
    crc_init();
    if (argc == 3 && strcmp(argv[1], "--cuts") == 0) return one(argv[2], CUTS, 0, NULL);
    if (argc == 3 && strcmp(argv[1], "--flips") == 0) return one(argv[2], FLIPS, 0, NULL);
    if (argc == 5 && strcmp(argv[1], "--picture") == 0) return one(argv[2], PICTURE, (size_t)strtoul(argv[3], NULL, 10), argv[4]);
    printf("// Generated by tools/reference/jpeg.sh from libjpeg-turbo %s, built without SIMD: do not edit. Each fixture as\n",
           getenv("LJT_VERSION") ? getenv("LJT_VERSION") : "(unknown)");
    printf("// libjpeg-turbo decodes it at the browsers' settings (tools/reference/expected-jpeg.c): its size, format and the\n");
    printf("// CRC-32 of its samples as RGBA, then kept grey where it is one component, then the CRC-32 of its every cut's\n");
    printf("// picture and whether any of it is missing; a damaged one, libjpeg-turbo's first warning or refusal and the byte\n");
    printf("// it names, as expected-jpeg.c finds it; and of each, the CRC-32 of its every single-bit flip's answer.\n");
    printf("import { image::PixelFormat, image::AlphaMode, Table };\n\n");
    printf("export { fillExpectedJpeg };\n\n");
    printf("fn void fillExpectedJpeg(ref Table t) {\n");
    int bad = 0;
    for (int i = 1; i < argc; i++) bad |= one(argv[i], ROWS, 0, NULL);
    printf("}\n");
    return bad;
}
