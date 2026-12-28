# Leitura dos pacotes do MakeHuman (CC0) e mapa "ponto da textura -> ponto do rosto"
import gzip, struct, json
import numpy as np
TIPO = {'Float32Array': '<f4', 'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Int16Array': '<i2', 'Uint8Array': 'u1'}
def pack(f):
    b = gzip.decompress(open(f, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = (8 + n + 3) // 4 * 4
    return h['meta'], {a['name']: np.frombuffer(b, TIPO[a['type']], a['length'], o + a['offset']) for a in h['arrays']}
class Corpo:
    def __init__(s, raiz):
        s.raiz = raiz; s.meta, s.a = pack(raiz + '/base.pack'); s.tm, s.t = pack(raiz + '/targets.pack'); s.P0 = s.a['positions'].reshape(-1, 3); s.fv = s.a['faceVerts'].reshape(-1, 4); s.fu = s.a['faceUVs'].reshape(-1, 4); s.uv = s.a['uvs'].reshape(-1, 2)
        s.uvde = np.zeros((len(s.P0), 2)); s.uvde[s.fv.ravel()] = s.uv[s.fu.ravel()]
    def alvo(s, n):
        c0, c, q = s.tm['targets'][n]; t = s.t; i = np.cumsum(t['idx'][c0:c0 + c].astype(np.int64)); D = np.zeros((len(s.P0), 3), np.float32)
        for k, x in enumerate('xyz'):
            d = (t[x + 'lo'][c0:c0 + c].astype(np.int32) | (t[x + 'hi'][c0:c0 + c].astype(np.int32) << 8)).astype(np.int16).astype(np.int64); D[i, k] = (((np.cumsum(d) + 32768) % 65536) - 32768) * q
        return D
    def neutro(s, g):
        g = 'male' if g == 'm' else 'female'; return s.P0 + .6 * s.alvo(f'macrodetails/caucasian-{g}-young') + .4 * s.alvo(f'macrodetails/african-{g}-young')
def pinta(tris, vals, n, m=None): # triângulos em pixels (T,3,2) com valores (T,3,k) -> imagem interpolada (n,n,k) e máscara
    k = vals.shape[-1]; I = np.zeros((n, n, k), np.float32); M = np.zeros((n, n), bool)
    for t, v in zip(tris, vals):
        x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int); x0, y0, x1, y1 = max(0, x0), max(0, y0), min(n - 1, x1), min(n - 1, y1)
        if x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); (ax, ay), (bx, by), (cx, cy) = t; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        a = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; b = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d; c = 1 - a - b; q = (a >= -.02) & (b >= -.02) & (c >= -.02)
        if q.any(): I[Y[q], X[q]] = a[q][:, None] * v[0] + b[q][:, None] * v[1] + c[q][:, None] * v[2]; M[Y[q], X[q]] = True
    return I, M
