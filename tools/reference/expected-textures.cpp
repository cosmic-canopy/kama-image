// What Basis Universal's own KTX2 reader makes of a file, for tools/reference/ktx2-textures.sh: `basist::ktx2_transcoder`,
// which this package leaves out of its build, at the commit it vendors, unpatched. A line for each format the file can be
// asked for in: the file, the format, its width, height and levels, whether it has alpha, and the CRC-32 of its levels'
// bytes from the largest. A file it refuses prints one line, "refused".
//
//   expected-textures <file.ktx2>...
#include "transcoder/basisu_transcoder.h"
#include <cstdio>
#include <cstring>
#include <vector>

static uint32_t crc(uint32_t c, const std::vector<uint8_t> &b) {
    c = ~c;
    for (uint8_t v : b) { c ^= v; for (int k = 0; k < 8; k++) c = (c >> 1) ^ (0xedb88320u & (0u - (c & 1))); }
    return ~c;
}

int main(int argc, char **argv) {
    using namespace basist;
    basisu_transcoder_init();
    const struct { const char *name; transcoder_texture_format as; } formats[] = {
        { "Rgba8Unorm", transcoder_texture_format::cTFRGBA32 }, { "Bc7RgbaUnorm", transcoder_texture_format::cTFBC7_RGBA },
        { "Etc2Rgb8Unorm", transcoder_texture_format::cTFETC1_RGB }, { "Etc2Rgba8Unorm", transcoder_texture_format::cTFETC2_RGBA },
        { "Astc4x4Unorm", transcoder_texture_format::cTFASTC_4x4_RGBA } };
    for (int i = 1; i < argc; i++) {
        const char *name = strrchr(argv[i], '/') ? strrchr(argv[i], '/') + 1 : argv[i];
        FILE *f = fopen(argv[i], "rb");
        if (!f) return 1;
        std::vector<uint8_t> file;
        for (int c; (c = fgetc(f)) != EOF;) file.push_back((uint8_t)c);
        fclose(f);
        ktx2_transcoder t;
        if (!t.init(file.data(), (uint32_t)file.size()) || !t.start_transcoding()) { printf("%s refused\n", name); continue; }
        for (const auto &format : formats) {
            const bool texels = format.as == transcoder_texture_format::cTFRGBA32;
            // the targets this package chooses from: ETC1S never ASTC, UASTC never ETC2, and ETC2 with alpha as the file has it
            if (format.as == transcoder_texture_format::cTFASTC_4x4_RGBA && !t.is_uastc()) continue;
            if (format.as == transcoder_texture_format::cTFETC1_RGB && (t.is_uastc() || t.get_has_alpha())) continue;
            if (format.as == transcoder_texture_format::cTFETC2_RGBA && (t.is_uastc() || !t.get_has_alpha())) continue;
            uint32_t sum = 0;
            bool good = true;
            for (uint32_t level = 0; level < t.get_levels() && good; level++) {
                ktx2_image_level_info info;
                good = t.get_image_level_info(info, level, 0, 0);
                const uint32_t units = texels ? info.m_orig_width * info.m_orig_height : info.m_total_blocks;
                const uint32_t bytes = texels ? 4 : basis_get_bytes_per_block_or_pixel(format.as);
                std::vector<uint8_t> out((size_t)units * bytes);
                good = good && t.transcode_image_level(level, 0, 0, out.data(), units, format.as, 0);
                sum = crc(sum, out);
            }
            if (good) printf("%s %s %u %u %u %d %u\n", name, format.name, t.get_width(), t.get_height(), t.get_levels(), t.get_has_alpha(), sum);
            else printf("%s %s failed\n", name, format.name);
        }
    }
}
