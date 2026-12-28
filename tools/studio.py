"""Use a Battle Studio export for individual collision cues at build time."""
import base64
import hashlib
import io
import json
import math
import struct
import wave
from zipfile import ZipFile


def import_cue(pack, name, archive, variant):
    """Read only the flattened effect and impact. Never unpack or run the ZIP."""
    image_id, sound_id = 'fx-' + name, 'se-' + name
    if image_id not in pack or 'ms' not in pack[image_id]:
        raise ValueError('Unknown pinball effect: ' + name)

    def read(z, path, limit):
        info = z.getinfo(path)
        if info.file_size > limit:
            raise ValueError('Oversized file: ' + path)
        return z.read(info)

    def asset(key, group, fmt, data, **props):
        mime = 'image/png' if fmt == 'png' else 'audio/wav'
        url = 'data:' + mime + ';base64,' + base64.b64encode(data).decode()
        return dict(id=key,group=group,format=fmt,url=url,sha256=hashlib.sha256(data).hexdigest(),**props)

    with ZipFile(archive) as z:
        show = json.loads(read(z,'show.json',256*1024))
        if (show['format'],show['version']) != ('battle-cue',1):
            raise ValueError('Expected a battle-cue v1 export')
        sheet = show['assets'][variant]
        png = read(z, 'media/'+variant+'.png', 8*1024*1024)
        w,h,cols,peak,ms = (sheet[k] for k in ('width','height','cols','peak','ms'))
        if not (isinstance(ms,list) and 1<=len(ms)<=600 and
                all(type(i) is int and i>0 for i in [w,h,cols,*ms]) and
                type(peak) is int and 0<=peak<len(ms) and sum(ms)<=180000):
            raise ValueError('Invalid frame timing')
        size = w*cols, h*math.ceil(len(ms)/cols)
        if (png[:8]!=b'\x89PNG\r\n\x1a\n' or struct.unpack('>II',png[16:24])!=size or
                max(size)>4096 or size[0]*size[1]>16000000):
            raise ValueError('Invalid sprite sheet size')
        visual = asset(image_id,7,'png',png,title=str(sheet['title']),width=w,height=h,
                       cols=cols,peak=peak,ms=ms)
        if sound_id in pack:
            sound = show['assets']['impact']
            wav = read(z,'media/impact.wav',6*1024*1024)
            with wave.open(io.BytesIO(wav),'rb') as audio:
                length = 1000*audio.getnframes()/audio.getframerate()
                if not (audio.getsampwidth()==2 and audio.getnchannels() in (1,2)
                        and audio.getframerate()==48000 and 0<length<=30000):
                    raise ValueError('Expected a 48 kHz PCM16 impact sound')
            anchor = show['shots'][0]['impact'].get('anchorMs',sound['onsetMs'])
            if not (0<=anchor<length):
                raise ValueError('Impact anchor outside file')
            pack[sound_id] = asset(sound_id,9,'wav',wav,title=str(sound['title']),
                                    onsetMs=anchor,lengthMs=length)
        pack[image_id] = visual
