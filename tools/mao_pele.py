# Pele da mão no plano de tools/mao.mjs (metade costas, metade palma): python3 tools/mao_pele.py package/assets
# Sai mao.webp (cor) e mao_relevo.webp (altura: vincos, tendões, veias, unhas). A base é a foto CC0; o resto é desenhado aqui.
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
D = (sys.argv[1] if len(sys.argv) > 1 else 'package/assets') + '/textures/'; Q = os.path.dirname(os.path.abspath(__file__)); m = json.load(open(Q + '/mao_uv.json'))
uv = np.fromfile(Q + '/mao_uv.bin', np.float32).reshape(m['h'], m['w'], 2); ok = uv[..., 0] >= 0
def foto(n):
    a = np.asarray(Image.open(D + f'skin_{n}.jpg').convert('RGB')).astype(np.float32); h, w = a.shape[:2]; x = np.clip(uv[..., 0] * w - .5, 0, w - 2); y = np.clip((1 - uv[..., 1]) * h - .5, 0, h - 2); i = x.astype(int); j = y.astype(int); u = (x - i)[..., None]; v = (y - j)[..., None]
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v
o = foto('young_caucasian_male_bare') * .35 + foto('middleage_caucasian_male_bare') * .35 + foto('old_caucasian_male_bare') * .30
def tapa(a, w): # preenche o que falta com a cor em volta, do detalhe para o borrão (pirâmide)
    if min(w.shape) < 3: return a / np.maximum(w, 1e-6)[..., None] if w.sum() else a
    H, W = w.shape; P = np.pad(w, ((0, H % 2), (0, W % 2)), mode='edge'); Q2 = np.pad(a, ((0, H % 2), (0, W % 2), (0, 0)), mode='edge') # `a` já vem vezes `w`
    r = lambda x: (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4
    b, v = r(Q2), r(P); m = v > 1e-6; k = np.where(m, 1 / np.maximum(v, 1e-6), 0); b = tapa(b * k[..., None], m.astype(np.float32)) # cada pixel de baixo vale 1 se tiver algo
    up = np.stack([np.asarray(Image.fromarray(b[..., c].astype(np.float32), 'F').resize((W, H), Image.BICUBIC)) for c in range(a.shape[2])], -1); return a + up * (1 - w)[..., None]
salto = np.zeros(ok.shape, bool) # onde a foto pula de um lugar para outro (dobra do plano): apaga uma faixa e emenda
for x in (0, 1):
    d = np.abs(uv - np.roll(uv, 1, x)).max(-1) > .006; d &= ok & np.roll(ok, 1, x); salto |= d
for _ in range(4): salto = salto | np.roll(salto, 1, 0) | np.roll(salto, -1, 0) | np.roll(salto, 1, 1) | np.roll(salto, -1, 1)
w = (ok & ~salto).astype(np.float32); med = o[ok].mean(0); hw = m['w'] // 2; o = np.concatenate([tapa(o[:, i * hw:(i + 1) * hw] * w[:, i * hw:(i + 1) * hw, None], w[:, i * hw:(i + 1) * hw]) for i in (0, 1)], 1)

# ── Tudo em milímetros daqui em diante ──
LW = 1024; q = m['quadro']; K = LW / (q['w'] * 1000); H = round(q['h'] * 1000 * K); X, Z = np.meshgrid(q['x0'] * 1000 + (np.arange(LW) + .5) / K, q['z0'] * 1000 + (np.arange(H) + .5) / K); rng = np.random.default_rng(7)
def borra(a, r):
    lo, hi = float(a.min()), float(a.max()); im = Image.fromarray(((a - lo) / (hi - lo + 1e-9) * 65535).astype(np.uint16).astype(np.int32), 'I') if 0 else Image.fromarray(a.astype(np.float32), 'F')
    n = max(1, int(r * K / 3)); im = im.resize((max(2, a.shape[1] // n), max(2, a.shape[0] // n)), Image.BOX) if n > 1 else im; b = np.asarray(im); k = max(1, round(r * K / n)); g = np.exp(-np.linspace(-2.2, 2.2, 2 * k + 1) ** 2 / 2); g /= g.sum()
    b = np.pad(b, k, mode='edge'); b = np.apply_along_axis(lambda v: np.convolve(v, g, 'valid'), 0, b); b = np.apply_along_axis(lambda v: np.convolve(v, g, 'valid'), 1, b); return np.asarray(Image.fromarray(b.astype(np.float32), 'F').resize((a.shape[1], a.shape[0]), Image.BICUBIC))
def ruido(mm, sx=1, oit=3): # ruído liso, média 0, amplitude ~1; `sx` estica no comprimento da mão
    t = np.zeros((H, LW), np.float32); a = 1
    for _ in range(oit): t += a * np.asarray(Image.fromarray(rng.standard_normal((max(2, int(q['h'] * 1000 / (mm * sx))) + 2, max(2, int(q['w'] * 1000 / mm)) + 2)).astype(np.float32), 'F').resize((LW, H), Image.BICUBIC)); a *= .5; mm /= 2
    return t / 1.3
passo = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); gau = lambda d, l: np.exp(-(d / l) ** 2)
def curva(p, l, f=None): # distância até uma linha macia que passa pelos pontos, com força que some nas pontas
    p = np.array(p, float); n = len(p); T = np.linspace(0, n - 1, 26 * (n - 1)); P = []
    for t in T:
        i = min(int(t), n - 2); u = t - i; a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, n - 1)]; P.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    P = np.array(P); r = np.zeros((H, LW), np.float32); x0, z0 = P.min(0) - 4 * l; x1, z1 = P.max(0) + 4 * l; i0, i1 = np.clip([(x0 - q['x0'] * 1000) * K, (x1 - q['x0'] * 1000) * K], 0, LW).astype(int); j0, j1 = np.clip([(z0 - q['z0'] * 1000) * K, (z1 - q['z0'] * 1000) * K], 0, H).astype(int); xx, zz = X[j0:j1, i0:i1] + dx[j0:j1, i0:i1], Z[j0:j1, i0:i1] + dz[j0:j1, i0:i1]
    for k in range(len(P) - 1):
        a, b = P[k], P[k + 1]; v = b - a; t = np.clip(((xx - a[0]) * v[0] + (zz - a[1]) * v[1]) / (v @ v + 1e-9), 0, 1); d = np.hypot(xx - a[0] - v[0] * t, zz - a[1] - v[1] * t); g = (f((k + t) / (len(P) - 1)) if f else 1) * gau(d, l); r[j0:j1, i0:i1] = np.maximum(r[j0:j1, i0:i1], g)
    return r
some = lambda t: np.minimum(1, np.minimum(t, 1 - t) * 5) ** .7
dx, dz = ruido(9) * .55 + ruido(2.6) * .16, ruido(9) * .55 + ruido(2.6) * .16
base = [np.asarray(Image.fromarray(np.clip(o[:, k * m['w'] // 2:(k + 1) * m['w'] // 2], 0, 255).astype(np.uint8)).resize((LW, H), Image.BICUBIC)).astype(np.float32) / 255 for k in (0, 1)]
DED = []
for d, f in enumerate(m['dedos']): # coordenadas de cada dedo: s ao longo, l para o lado
    p = np.array(f['pts'])[:, [0, 2]] * 1000; S = np.concatenate([[0], np.cumsum([x * 1000 for x in f['L']])]); s = np.full((H, LW), -99., np.float32); l = np.full((H, LW), 99., np.float32); best = np.full((H, LW), 1e9, np.float32)
    for k in range(3):
        a, b = p[k], p[k + 1]; v = b - a; L2 = v @ v; t = ((X - a[0]) * v[0] + (Z - a[1]) * v[1]) / L2; tt = np.clip(t, -9 if k == 0 else 0, 9 if k == 2 else 1); e = np.hypot(X - a[0] - v[0] * tt, Z - a[1] - v[1] * tt); n = e < best; best[n] = e[n]; s[n] = (S[k] + t * (S[k + 1] - S[k]))[n]; l[n] = (((X - a[0]) * v[1] - (Z - a[1]) * v[0]) / np.sqrt(L2))[n]
    DED.append((s, l, S, best))
perto = np.argmin(np.stack([x[3] + (3 if i == 4 else 0) for i, x in enumerate(DED)]), 0); LARG = [8.6, 8.8, 8.3, 7.4, 9.8]
UNHA = [(-56.3, -166, 6.2, 6.8), (-12.1, -182.6, 6.4, 7.0), (25.4, -173, 6, 6.6), (48.7, -139.4, 5, 5.6), (-91.5, -77.5, 7.6, 8.2)]
def pinta(lado):
    global rng; rng = np.random.default_rng(11 + lado); B = base[lado]; L = B @ [.3, .59, .11]; fina = L - borra(L, 2.2); media = L - borra(L, 14); h = np.zeros((H, LW), np.float32) + fina * 1.1; braco = passo(4, 40, Z)
    C = B * (1 + fina[..., None] * 1.5 + media[..., None] * .9) # mais contraste no detalhe da foto
    verm = np.zeros((H, LW), np.float32); claro = np.zeros_like(verm)
    for d, (s, l, S, e) in enumerate(DED):
        dono = (perto == d) & (s > (6 if d < 4 else 30)); a = np.abs(l) / LARG[d]; u, v = s + dz * 1.6, l
        if lado == 0:
            meio = np.clip(1 - (a / 1.5) ** 2, 0, 1) * dono
            for k, n, ab, f in ((1, 7, 1.55, 1.), (2, 4, 1.25, .62)): # vincos da pele que sobra em cima das juntas
                for i in range(n):
                    c = (i - (n - 1) / 2) * ab; arco = np.sign(c) * (v / LARG[d]) ** 2 * (1.1 + abs(c) * .35); g = gau(u - S[k] - c - arco + ruido(3) * .22, .34 + .12 * rng.random()) * f * (1 - .10 * abs(c)); h -= g * meio * .55; C *= 1 - (g * meio * .13)[..., None]
                mo = gau(s - S[k], 6.5) * gau(l, 7.5) * dono; h += mo * .35; verm += mo * (.95 if k == 1 else .6); claro += gau(s - S[k], 3) * gau(l, 5) * dono * .25
            verm += passo(S[3] - 15, S[3] - 6, s) * dono * .55
        else:
            meio = np.clip(1 - (a / 1.7) ** 4, 0, 1) * (perto == d)
            for k, l2, f in ((S[2] + .5, .42, .9), (S[1] - 1.1, .42, .85), (S[1] + 1.1, .42, .95), (S[0] + (13.5 if d < 4 else 33), .5, .85)):
                g = gau(u - k - (v / 9) ** 2 * .8, l2 * 1.25) * f * meio; h -= g * .55; C *= 1 - (g * .19)[..., None] * [.6, 1, 1.05]
            verm += (passo(S[2] + 3, S[2] + 10, s) * .9 + gau(s - (S[2] + S[1]) / 2, 6) * .35 + gau(s - (S[1] + 14) / 2, 7) * .3) * dono * gau(l, 10)
    if lado == 0:
        for d in range(4): # nós da mão e tendões
            x, z = np.array(m['dedos'][d]['pts'][0])[[0, 2]] * 1000; g = gau(np.hypot(X - x, (Z - z) * .85), 10); verm += g * .8; h += g * .3
            for i in range(5): h -= curva([[x - 7, z + (i - 2) * 2.4 + 1.4], [x, z + (i - 2) * 2.6 - .4], [x + 7, z + (i - 2) * 2.4 + 1.2]], .42, some) * .22
            h += curva([[x, z + 9], [x * .72, z + 35], [x * .42 - 2, z + 72]], 2.1, some) * .30
        veias = [([[-24, -84], [-17, -62], [-19, -40], [-12, -18], [-16, 8], [-9, 40], [-14, 84], [-6, 140], [-10, 230]], 1.), ([[-3, -88], [2, -66], [-4, -46], [-12, -20]], .8), ([[24, -80], [16, -60], [19, -38], [10, -12], [14, 16], [6, 52], [12, 100], [4, 170]], .95), ([[2, -66], [16, -60]], .7), ([[6, 52], [-9, 78]], .7), ([[38, -66], [30, -42], [19, -36]], .7)]
        for x, z, a, b in UNHA: # unha: chata, cutícula em volta, meia-lua e ponta clara
            r = np.hypot((X - x) / a, (Z - z) / b); un = passo(1.06, .94, r); bd = gau(r - 1.03, .07); h = h * (1 - un) + un * .1 - bd * .7; lu = passo(.62, .5, np.hypot((X - x) / (a * .75), (Z - z - b * .85) / (b * .55))) * un; pt = passo(-.62, -.72, (Z - z) / b) * un; C = C * (1 - un[..., None]) + un[..., None] * np.array([.86, .63, .56]) * (1 + .03 * ruido(.7, 20)[..., None]); C += (lu * .07 + pt * .11)[..., None] * [1, 1.15, 1.15]; C *= 1 - bd[..., None] * [.10, .20, .22]; verm *= 1 - un; verm += gau(r - 1.25, .22) * .5
    else:
        linhas = [([[-44, -84], [-30, -74], [-17, -52], [-12, -28], [-15, -6]], .62, 1.), ([[-42, -82], [-20, -78], [8, -66], [30, -48]], .55, .9), ([[44, -68], [26, -78], [4, -84], [-12, -97]], .55, .95), ([[4, -14], [2, -44], [-1, -70], [-4, -92]], .4, .5), ([[24, -20], [20, -44]], .36, .4)] # linhas da palma
        for y, f in ((2.5, 1), (7.5, .75), (-3, .5)): linhas.append(([[-24, y + 2], [-8, y - .4], [10, y + .3], [26, y + 2.4]], .75, f * .6)) # pregas do pulso
        for p, l, f in linhas: g = curva(p, l, some) * f; h -= g * .6; C *= 1 - g[..., None] * np.array([.06, .13, .14]); verm += borra(g, 2.) * .35
        for _ in range(70): # vincos miúdos cruzados
            x, z, t, c = rng.uniform(-40, 40), rng.uniform(-98, -2), rng.uniform(0, 3.14), rng.uniform(4, 13); g = curva([[x, z], [x + np.cos(t) * c * .5 + rng.uniform(-1, 1), z + np.sin(t) * c * .5], [x + np.cos(t) * c, z + np.sin(t) * c]], .3, some); h -= g * .34; C *= 1 - g[..., None] * .08
        for x, z, r, f in ((-26, -34, 17, .55), (28, -36, 17, .8), (-34, -90, 12, .7), (-8, -94, 12, .6), (14, -90, 12, .65), (36, -78, 11, .7)): verm += gau(np.hypot(X - x, Z - z), r) * f
        man = passo(.1, 1.1, ruido(4.2)) * passo(6, -8, Z); claro += man * .55; verm += passo(.0, 1.2, -ruido(5)) * passo(6, -8, Z) * .35 # manchas claras e rosadas da palma
        for x in (-4.5, 3.2): h += curva([[x, 4], [x * 1.1, 34], [x * .8 - 1, 84]], 1.9, some) * .55 # tendões do pulso
        veias = [([[-15, 4], [-13, 28], [-17, 56], [-9, 92], [-15, 140], [-8, 220]], .9), ([[9, 8], [13, 34], [8, 66], [14, 110], [6, 180]], .85), ([[8, 66], [-6, 84], [-9, 92]], .7), ([[-2, 12], [0, 40], [-13, 60]], .5), ([[21, 20], [24, 60], [16, 104]], .6)]
    vv = np.zeros((H, LW), np.float32)
    for p, f in veias: vv = np.maximum(vv, curva(p, 1.35, some) * f)
    vb = borra(vv, 1.1); h += vb * (.5 if lado == 0 else .2); C = C * (1 - vb[..., None] * np.array([.15, .075, .03]) * (.9 if lado else .6))
    # Sangue, sol e pintas
    ma = ruido(11) * .5 + ruido(4) * .5; verm += passo(.2, 1.6, ma) * .30; oliva = passo(.1, 1.5, ruido(23)) * .5 * braco; verm = np.clip(verm, 0, 1.5)[..., None]
    C *= 1 + verm * np.array([.05, -.155, -.135]); C *= 1 + claro[..., None] * [.05, .11, .10]; C *= 1 - oliva[..., None] * [.07, .02, .08]; C *= 1 + ruido(1.6)[..., None] * .022 + ruido(38)[..., None] * .03
    for _ in range(170 if lado == 0 else 45): # sardas e uma ou outra pinta
        x, z, r, f = rng.uniform(-45, 45), rng.uniform(-80, 290) if lado == 0 else rng.uniform(20, 290), rng.uniform(.35, .85), rng.uniform(.10, .30)
        if rng.random() < .05: r, f = 1.1, .55
        i, j = int((x - q['x0'] * 1000) * K), int((z - q['z0'] * 1000) * K); R = int(4 * K); sl = np.s_[max(0, j - R):j + R, max(0, i - R):i + R]; C[sl] *= 1 - (gau(np.hypot(X[sl] - x, Z[sl] - z) + dx[sl] * .3, r) * f)[..., None] * [.6, .9, 1.]
    h += ruido(1.1, 1, 2) * .05 + ruido(.75, 2.4, 1) * .05 * (1 if lado == 0 else .5); return C, h
from multiprocessing import get_context
with get_context('fork').Pool(2) as P: cor, alt = zip(*P.map(pinta, (0, 1)))
A = np.concatenate(alt, 1); A = np.clip(.62 + A * .30, 0, 1); C = np.concatenate(cor, 1); G = Q + '/../src/assets/gente/'
for nome, a, qual in (('mao', C, 84), ('mao_relevo', A, 82)): im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); im.save(G + nome + '.webp', quality=qual, method=6); print(nome, im.size, os.path.getsize(G + nome + '.webp') // 1024, 'KB', a.mean(axis=(0, 1)))
if '--fica' not in sys.argv: os.remove(Q + '/mao_uv.bin'); os.remove(Q + '/mao_uv.json')
