# Writes src/assets/fonts/eveday-pen.woff2: Nanum Pen Script's Hangul (every syllable, since typing shows half-built
# ones such as 줫 on the way to 줘서), its jamo and Latin, in one file. Google serves the font in ~90 slices, so a letter
# keeps meeting a syllable whose slice is not loaded yet and showing it in another font until it is. The OFL (src/assets/fonts/OFL.txt) lets a changed
# copy ship only under a name without "Nanum", hence Eveday Pen.
#   pip install fonttools brotli
#   curl -LO https://github.com/google/fonts/raw/main/ofl/nanumpenscript/NanumPenScript-Regular.ttf
#   python scripts/pen-font.py NanumPenScript-Regular.ttf src/assets/fonts/eveday-pen.woff2
import sys
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

src, out = sys.argv[1:3]
hangul = [*range(0xAC00, 0xD7A4), *range(0x3131, 0x318F)]
latin = [*range(0x20, 0x7F), *range(0xA0, 0x100), *range(0x2010, 0x2028), *range(0x2030, 0x203B), *range(0x3000, 0x3040), *range(0xFF01, 0xFF5F)]

options = Options()
options.flavor = 'woff2'
options.hinting = False
options.desubroutinize = True
options.layout_features = []
options.name_IDs = ['*']
font = TTFont(src, recalcTimestamp=False)
subsetter = Subsetter(options)
subsetter.populate(unicodes=hangul + latin)
subsetter.subset(font)
for record in font['name'].names:
    if record.nameID in (1, 3, 4, 6, 16):
        record.string = 'EvedayPen-Regular' if record.nameID in (3, 6) else 'Eveday Pen'
font.flavor = 'woff2'
font.save(out)
