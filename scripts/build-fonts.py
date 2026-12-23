"""Smaller copies of our three typefaces, made once and kept in src/assets/fonts.

Run again only if a typeface changes:  python3 scripts/build-fonts.py   (needs fonttools and brotli)

The full files hold hundreds of letters and signs the site never uses, and a first visit on a phone paid for
all of them. These copies keep Latin letters with their accents, figures and punctuation. Any other letter
comes from the full file, which a browser fetches only when a page needs it (see src/styles/fonts.css).
Fraunces and IBM Plex are free under the SIL Open Font License 1.1 (src/assets/fonts/OFL.txt). The licence
reserves the name "Plex" for the original, so the smaller copies carry names of their own.
"""
import pathlib
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

root = pathlib.Path(__file__).resolve().parent.parent
src, out = root / 'node_modules', root / 'src/assets/fonts'
LATIN = 'U+20-7E,U+A0-FF,U+131,U+152-153,U+2009,U+200A,U+2010,U+2011,U+2013,U+2014,U+2018-201A,U+201C-201E,U+2020,U+2022,U+2026,U+202F,U+2030,U+2032,U+2033,U+2039,U+203A,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215'
# The italic is used for one line of the home page, so it keeps plain letters and one weight.
PLAIN = 'U+20-7E,U+2014,U+2018,U+2019'
JOBS = [
    ('@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2', 'display', 'APHTF Display', LATIN, {'wght': (400, 600)}),
    ('@fontsource-variable/fraunces/files/fraunces-latin-wght-italic.woff2', 'display-italic', 'APHTF Display', PLAIN, {'wght': 420}),
    *[(f'@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-{w}-normal.woff2', f'sans-{w}', 'APHTF Sans', LATIN, None) for w in (400, 500, 600)],
    *[(f'@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-{w}-normal.woff2', f'mono-{w}', 'APHTF Mono', LATIN, None) for w in (400, 500)],
    # For the pictures shown when a page is shared (src/lib/drawcard.ts). Never sent to a visitor.
    ('@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2', 'share', 'APHTF Display', LATIN, {'wght': 600}),
    ('@fontsource-variable/fraunces/files/fraunces-latin-wght-italic.woff2', 'share-italic', 'APHTF Display', PLAIN, {'wght': 420}),
]
for path, name, family, chars, axes in JOBS:
    font = TTFont(src / path, recalcTimestamp=False)  # the same input always gives the same file
    if axes:
        font = instancer.instantiateVariableFont(font, axes)
    opt = subset.Options()
    opt.layout_features = ['kern', 'liga', 'clig', 'calt', 'ccmp', 'locl', 'mark', 'mkmk', 'tnum', 'lnum']
    opt.hinting = False
    opt.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    opt.notdef_outline = True
    s = subset.Subsetter(opt)
    s.populate(unicodes=subset.parse_unicodes(chars))
    s.subset(font)
    for rec in list(font['name'].names):
        if rec.nameID in (1, 3, 4, 16):
            font['name'].setName(family, rec.nameID, rec.platformID, rec.platEncID, rec.langID)
        elif rec.nameID == 6:
            font['name'].setName(family.replace(' ', '') + '-' + name, 6, rec.platformID, rec.platEncID, rec.langID)
    # The program that draws letters as shapes reads the older format.
    font.flavor = 'woff' if name.startswith('share') else 'woff2'
    file = out / f'{name}.{font.flavor}'
    font.save(file)
    print(f'{name:16} {(src / path).stat().st_size / 1024:5.1f} KB -> {file.stat().st_size / 1024:5.1f} KB')
