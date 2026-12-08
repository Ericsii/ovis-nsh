"""Regenerate the two checked-in TTFs from Nerd Fonts v3.4.0, using fontTools.

python scripts/prepare-terminal-fonts.py /path/to/FiraCodeNerdFontMono-Regular.ttf
No Python dependency at app build time. Both faces keep the same cmap and metrics.
"""
from hashlib import sha256
from pathlib import Path
import sys

from fontTools.ttLib import TTFont

source = Path(sys.argv[1])
if sha256(source.read_bytes()).hexdigest() != 'ad88c69cb6a497db9f2714e4b414817aabbee621484a1560bfdb3fd73abdd564':
    raise SystemExit('Expected FiraCodeNerdFontMono-Regular.ttf from Nerd Fonts v3.4.0')

out = Path(__file__).resolve().parents[1] / 'fixtures/assets/fonts'
out.mkdir(parents=True, exist_ok=True)
for ligatures, family in [(True, 'Ovis Terminal Mono'), (False, 'Ovis Terminal Mono Plain')]:
    font = TTFont(source, recalcTimestamp=False)
    # Give the two bundled faces unique identities, including on hosts with Fira Code installed.
    postscript = family.replace(' ', '') + '-Regular'
    names = {1: family, 2: 'Regular', 3: postscript + '-6.002-NF3.4.0', 4: family + ' Regular',
             6: postscript, 16: family, 17: 'Regular', 18: family + ' Regular', 21: family, 22: 'Regular'}
    for record in font['name'].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding())
    if not ligatures:
        # Fira Code's programming ligatures use calt. Keep localization and mark composition.
        for feature in font['GSUB'].table.FeatureList.FeatureRecord:
            if feature.FeatureTag in {'calt', 'liga', 'dlig'}:
                feature.Feature.LookupListIndex = []
                feature.Feature.LookupCount = 0
    font.save(out / (postscript + '.ttf'))
