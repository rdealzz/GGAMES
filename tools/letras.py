"""Contornos da Inter (seminegrito, desenho de título) para as letras em 3D do jogo.
Uso: pip install fonttools brotli skia-pathops && python3 tools/letras.py
Lê node_modules/@fontsource-variable/inter (licença OFL) e grava src/assets/letras.json"""
import json, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import OverlapMode, instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
TXT = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç0123456789 .,:;!?()/%$+-º'
f = TTFont(os.path.join(RAIZ, 'node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2'))
eixos = {a.axisTag: (a.minValue, a.maxValue) for a in f['fvar'].axes}
alvo = {k: v for k, v in dict(wght=640, opsz=32).items() if k in eixos}
f = instantiateVariableFont(f, alvo, overlap=OverlapMode.REMOVE)
gs, cmap, upm = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm
out = {}
for ch in TXT:
    n = cmap.get(ord(ch))
    if not n: print('sem', ch); continue
    p = DecomposingRecordingPen(gs); gs[n].draw(p); c = []
    for op, a in p.value:
        if op == 'moveTo': c.append(['M', *a[0]])
        elif op == 'lineTo': c.append(['L', *a[0]])
        elif op == 'qCurveTo':  # vários pontos de controle: abre em curvas simples
            pts = list(a)
            for i in range(len(pts) - 1):
                q = pts[i]; e = pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
                c.append(['Q', *q, *e])
        elif op == 'curveTo': c.append(['C', *a[0], *a[1], *a[2]])
    s = ' '.join(k[0] + ' '.join(str(round(v / upm * 1000)) for v in k[1:]) for k in c)
    out[ch] = [round(gs[n].width / upm * 1000), s]
os2 = f['OS/2']
json.dump({'alto': round(os2.sCapHeight / upm * 1000), 'g': out}, open(os.path.join(RAIZ, 'src/assets/letras.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(eixos, len(out), 'letras', os.path.getsize(os.path.join(RAIZ, 'src/assets/letras.json')) // 1024, 'KB')
