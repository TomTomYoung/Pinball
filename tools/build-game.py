#!/usr/bin/env python3
"""Package local media into the directly-openable index.html. No server required."""
import argparse
import base64
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--cue', action='append', default=[], metavar='NAME=STUDIO.zip')
parser.add_argument('--variant', choices=['image','node'], default='image')
parser.add_argument('--out', type=Path, default=ROOT/'index.html')
args=parser.parse_args()
manifest=json.loads((ROOT/'assets/manifest.json').read_text(encoding='utf-8'))
manifest['assets'].extend(json.loads((ROOT/'assets/fx/manifest.json').read_text(encoding='utf-8'))['assets'])
mimes={'webp':'image/webp','png':'image/png','svg':'image/svg+xml','wav':'audio/wav','ogg':'audio/ogg'}
pack={}
for asset in manifest['assets']:
    data=(ROOT/'assets'/asset['path']).read_bytes()
    if hashlib.sha256(data).hexdigest()!=asset['sha256']:
        raise SystemExit('Stale asset manifest: '+asset['path'])
    pack[asset['id']]={**asset,'url':'data:'+mimes[asset['format']]+';base64,'+base64.b64encode(data).decode()}
if args.cue:
    from studio import import_cue
    for entry in args.cue:
        name, sep, archive=entry.partition('=')
        if not sep or not archive:
            parser.error('Use --cue NAME=STUDIO.zip')
        import_cue(pack,name,archive,args.variant)
template=(ROOT/'src/index.template.html').read_text(encoding='utf-8')
template=template.replace('/* PINBALL_ARCADE_STYLE */',(ROOT/'src/arcade.css').read_text(encoding='utf-8'))
runtime=(ROOT/'src/media.js').read_text(encoding='utf-8')+'\n'+(ROOT/'src/feedback.js').read_text(encoding='utf-8')
tables=(ROOT/'src/tables.js').read_text(encoding='utf-8')
assert template.count('__PINBALL_ASSET_PACK__')==1
assert template.count('/* PINBALL_MEDIA_RUNTIME */')==1
assert template.count('/* PINBALL_TABLES_RUNTIME */')==1
html=template.replace('__PINBALL_ASSET_PACK__',json.dumps(pack,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c'))
html=html.replace('/* PINBALL_MEDIA_RUNTIME */',runtime)
html=html.replace('/* PINBALL_TABLES_RUNTIME */',tables)
for token,file in [('PINBALL_ENTITY_MODEL','entity-model.js'),('PINBALL_ENTITY_RUNTIME','entity-runtime.js'),('PINBALL_LAB_TABLES','lab-tables.js'),('PINBALL_ACTION_MODEL','action-model.js'),('PINBALL_ACTION_PRESETS','action-presets.js'),('PINBALL_ACTION_RUNTIME','action-runtime.js'),('PINBALL_ACTION_TABLES','action-tables.js')]:
    assert html.count('/* '+token+' */')==1
    html=html.replace('/* '+token+' */',(ROOT/'src'/file).read_text(encoding='utf-8'))
args.out.write_text(html,encoding='utf-8')
print(f'Built {args.out.name}: {len(pack)} embedded media files, {len(html.encode()):,} bytes.')

