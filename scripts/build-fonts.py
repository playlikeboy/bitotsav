"""Makes apps/web/src/fonts/*.woff2 from @fontsource-variable/anek-devanagari.

Anek leaves room above the letters for Devanagari marks, so Latin text sits high
in buttons and fields. This moves the line box, not the letters, until capitals
and small letters are centred. Safari has no ascent-override, so it is done in
the files.

    npm pack @fontsource-variable/anek-devanagari && tar xf *.tgz
    pip install fonttools brotli
    python scripts/build-fonts.py package/files
"""

import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUT = Path(__file__).resolve().parent.parent / "apps/web/src/fonts"
SOURCES = {
    "anek-devanagari-latin-standard-normal.woff2": "anek-latin.woff2",
    "anek-devanagari-devanagari-wght-normal.woff2": "anek-devanagari.woff2",
}


def centre(font: TTFont) -> None:
    os2, hhea = font["OS/2"], font["hhea"]
    line = hhea.ascent - hhea.descent
    middle = (os2.sCapHeight + os2.sxHeight) // 2
    ascent = (line + middle) // 2
    descent = ascent - line
    hhea.ascent = os2.sTypoAscender = os2.usWinAscent = ascent
    hhea.descent = os2.sTypoDescender = descent
    os2.usWinDescent = -descent


# The full Hindi file is large and only fetched when someone writes in Hindi. These words are
# part of the theme, so they get their own small file that is always there, even offline.
THEME_WORDS = "जंगल की आग कली फूल अनेक"


def theme_words(folder: str) -> None:
    font = TTFont(Path(folder) / "anek-devanagari-devanagari-standard-normal.woff2")
    subsetter = Subsetter(Options(layout_features=["*"]))
    subsetter.populate(text=THEME_WORDS)
    subsetter.subset(font)
    font = instancer.instantiateVariableFont(font, {"wght": 800, "wdth": (75, 100, 100)})
    centre(font)
    font.flavor = "woff2"
    font.save(OUT / "anek-theme.woff2")


def main(folder: str) -> None:
    theme_words(folder)
    for source, target in SOURCES.items():
        font = TTFont(Path(folder) / source)
        centre(font)
        font.flavor = "woff2"
        font.save(OUT / target)


if __name__ == "__main__":
    main(sys.argv[1])
