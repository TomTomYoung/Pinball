#!/usr/bin/env python3
"""Inline the pinned Phaser bundle and its license into a portable copy."""
from pathlib import Path
import sys
root = Path(__file__).resolve().parents[1]
phaser = root/'node_modules/phaser'
source = (root/'index.html').read_text(encoding='utf-8')
tag = '<script src="https://cdnjs.cloudflare.com/ajax/libs/phaser/3.60.0/phaser.min.js"></script>'
code = (phaser/'dist/phaser.min.js').read_text(encoding='utf-8')
assert source.count(tag)==1 and '</script' not in code.lower()
license = (phaser/'LICENSE.md').read_text(encoding='utf-8')
out = Path(sys.argv[1]) if len(sys.argv)>1 else root/'Pinball-FX.html'
if out.resolve()==(root/'index.html').resolve():
    raise ValueError('Choose a different output filename')
out.write_text(source.replace(tag,'<script type="text/javascript">\n/*\n'+license+'*/\n'+code+'\n</script>'),encoding='utf-8')
