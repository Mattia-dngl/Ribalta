"""Monta i fotogrammi in fogli WebP per il gioco, con le posizioni degli accessori.
Uso: python build.py <cartella PNG> <cartella accessori> <uscita> [id...]"""
import hashlib, json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
src, hats, out = map(Path, sys.argv[1:4]); W, H = 384, 480
IDS = 'sport musica cinema storia geografia scienza attualita cultura cibo gaming'.split()
MOODS = ['idle', 'happy', 'laugh', 'sad', 'angry', 'shock']
KEY = dict(idle=0, happy=10, laugh=3, sad=6, angry=4, shock=12)     # fotogramma migliore per le figure ferme
# Appoggio degli accessori nello spazio del corpo: testa (x, y, z, mezza larghezza, inclinazione), orecchie (y, larghezza, altezza), collo (y, z), corona d'alloro (y, larghezza)
FIT = json.loads(Path(__file__).with_name('fit.json').read_text())


def slots(k, info):
    f = FIT[k]; L, R = np.array(info['eyeL']), np.array(info['eyeR']); mid = (L + R) / 2; ux = (R - L) / np.linalg.norm(R - L); uy = np.array([0, 1., 0]); n = np.cross(ux, uy); d = np.linalg.norm(R - L)
    def at(x, y, z, sx, sy=None, tilt=0):
        a = np.radians(tilt); X = ux * np.cos(a) + uy * np.sin(a); Y = -ux * np.sin(a) + uy * np.cos(a); o = ux * x + uy * y + n * z
        return o, X * sx, Y * (sy or sx)
    return [at(*f['top'][:4], tilt=f['top'][4]), at(mid @ ux, mid[1] + .06, mid @ n + .16, *f['eyes']), at(f['ears'][3] if len(f['ears']) > 3 else 0, f['ears'][0], f.get('earz', .1), f['ears'][1], f['ears'][2]), at(info['mouth_open'][0] * ux[0] + info['mouth_open'][2] * ux[2], *f['neck']), at(0, f['laur'][0], .05, f['laur'][1])]


def track(k, info):
    vp = np.array(info['vp']).reshape(4, 4).T; sl = slots(k, info); res = {}
    def px(M, p): q = vp @ (M @ np.append(p, 1)); return np.array([(q[0] / q[3] + 1) / 2 * W, (1 - q[1] / q[3]) / 2 * H])
    for clip, ms in info['tr'].items():
        rows = []
        for m in ms:
            M = np.array(m).reshape(4, 4).T
            for o, X, Y in sl:
                a = px(M, o); rows += [*(px(M, o + X) - a), *(px(M, o - Y) - a), *a]
        res[clip] = [round(float(v)) if abs(v) > 100 else round(float(v), 1) for v in rows]
    return res


def one(k):
    info = json.loads((src / k / 'info.json').read_text()); o = {}; size = [0, 0]
    (out / f'{k}.json').write_text(json.dumps(track(k, info), separators=(',', ':')))
    for clip in info['tr']:
        fr = [Image.open(p).convert('RGBA') for p in sorted((src / k / clip).glob('*.png'))]
        bb = [f.getbbox() for f in fr if f.getbbox()]; x0, y0, x1, y1 = min(b[0] for b in bb), min(b[1] for b in bb), max(b[2] for b in bb), max(b[3] for b in bb)
        x0 = x0 // 24 * 24; y0 = y0 // 24 * 24; w = -(-(x1 - x0) // 24) * 24; h = -(-(y1 - y0) // 24) * 24
        cols = min(len(fr), max(1, round((len(fr) * h / w) ** .5))); rows = -(-len(fr) // cols); S = Image.new('RGBA', (cols * w, rows * h))
        for i, f in enumerate(fr): S.paste(f.crop((x0, y0, x0 + w, y0 + h)), (i % cols * w, i // cols * h))
        f = out / f'{k}-{clip}.webp'; S.save(f, quality=50, alpha_quality=40, method=6); size[0] += f.stat().st_size
        s = S.resize((S.width // 3, S.height // 3), Image.LANCZOS); f = out / f'{k}-{clip}-s.webp'; s.save(f, quality=52, alpha_quality=40, method=6); size[1] += f.stat().st_size
        o[clip] = [len(fr), cols, x0, y0, w, h]
    st = [Image.open(src / k / c / f'{KEY[c]:03d}.png').convert('RGBA').resize((160, 200), Image.LANCZOS) for c in MOODS]
    return k, o, size, st


if __name__ == '__main__':
    out.mkdir(parents=True, exist_ok=True); ids = sys.argv[4:] or IDS; A = Image.new('RGBA', (960, 2000)); C = {}
    with ProcessPoolExecutor(4) as ex:
        for k, o, size, st in ex.map(one, ids):
            C[k] = o; print(k, [round(s / 1024) for s in size], 'KB', {c: v[4:] for c, v in o.items() if c in ('idle', 'dance', 'enter')})
            for i, im in enumerate(st): A.paste(im, (i * 160, IDS.index(k) * 200))
    for p in hats.glob('*.png'): Image.open(p).convert('RGBA').save(out / f'x-{p.stem}.webp', quality=84, alpha_quality=90, method=5)
    if len(ids) == 10:
        A.save(out / 'ferme.webp', quality=80, alpha_quality=88, method=5)
        v = hashlib.sha1(b''.join(p.read_bytes() for p in sorted(out.glob('*.webp')))).hexdigest()[:8]; (out / 'fogli.json').write_text(json.dumps(dict(key=[KEY[m] for m in MOODS], c=C, v=v), separators=(',', ':')))
