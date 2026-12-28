# Barba e sobrancelha desenhadas fio a fio no espaço da textura do rosto. Gera src/assets/gente/pelo0-3.webp e tools/gente_barba.json
#   python3 tools/gente_pelos.py package/assets
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from gente_geo import Corpo, pack, pinta
R = sys.argv[1] if len(sys.argv) > 1 else 'package/assets'; AQ = os.path.dirname(os.path.abspath(__file__)); S = AQ + '/../src/assets/gente/'
U0, V0, LU, LV = .75, .325, .25, .375; W, H = 768, 1152; N = H # janela da textura que contém o rosto
c = Corpo(R); P = c.neutro('m'); q = (c.fv < 13380).all(1); fv, fu = c.fv[q], c.fu[q]; uv = c.uv[fu]; pos = P[fv]
k = (uv[..., 0].min(1) > U0 - .01) & (1 - uv[..., 1].max(1) > V0 - .02) & (1 - uv[..., 1].max(1) < V0 + LV) & (pos[..., 1].min(1) > 6.6)
tri = lambda a: np.concatenate([a[:, [0, 1, 2]], a[:, [0, 2, 3]]])
px = lambda t: np.stack([(t[..., 0] - U0) / LU * W, (1 - t[..., 1] - V0) / LV * H], -1)
I, M = pinta(px(tri(uv[k])), tri(pos[k]), N); I, M = I[:, :W], M[:, :W]
A = np.arctan2(I[..., 0], I[..., 2] - .4); Y = I[..., 1]; aA = abs(A)
# ---- contornos em (ângulo em volta da cabeça, altura), metade do rosto
def forma(pols, menos=(), g=400):
    im = Image.new('L', (int(1.8 * g), int(2.4 * g)), 0); d = ImageDraw.Draw(im); f = lambda p: [(x * g, (9 - y) * g) for x, y in p]
    for p in pols: d.polygon(f(p), fill=255)
    for p in menos: d.polygon(f(p), fill=0)
    return im
def amostra(im, borda, g=400): # borda macia, na largura pedida
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(borda * g))).astype(np.float32) / 255
    x = np.clip(aA * g, 0, a.shape[1] - 1).astype(int); y = np.clip((9 - Y) * g, 0, a.shape[0] - 1).astype(int); return a[y, x] * M
labios = [(-.1, 7.875), (.03, 7.862), (.06, 7.872), (.12, 7.85), (.19, 7.80), (.235, 7.757), (.19, 7.695), (.12, 7.65), (.05, 7.635), (-.1, 7.635)]
bigode = [(-.1, 7.90), (.0, 7.905), (.035, 7.925), (.07, 7.965), (.13, 7.965), (.19, 7.935), (.255, 7.875), (.31, 7.80), (.345, 7.72), (.34, 7.66), (.27, 7.66), (.22, 7.74), (.0, 7.80), (-.1, 7.80)]
canto = [(.245, 7.78), (.325, 7.79), (.37, 7.70), (.37, 7.5), (.2, 7.5), (.215, 7.66)]
mosca = [(-.1, 7.63), (.05, 7.63), (.08, 7.60), (.13, 7.585), (.20, 7.60), (.25, 7.60), (.3, 7.4), (.25, 7.0), (-.1, 7.0)]
queixo = [(-.1, 7.54), (.12, 7.545), (.25, 7.60), (.35, 7.68), (.385, 7.55), (.40, 7.40), (.40, 6.8), (-.1, 6.8)]
lateral = [(.33, 7.745), (.42, 7.705), (.52, 7.70), (.64, 7.725), (.76, 7.775), (.87, 7.85), (.96, 7.96), (1.02, 8.10), (1.05, 8.30), (1.06, 8.62), (1.31, 8.62), (1.31, 7.98), (1.30, 7.75), (1.24, 7.5), (1.2, 6.8), (.2, 6.8), (.2, 7.55), (.3, 7.6)]
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
cheia = amostra(forma([bigode, canto, mosca, queixo, lateral], [labios]), .012); cava = amostra(forma([bigode, canto, mosca, queixo], [labios]), .012); big = amostra(forma([bigode], [labios]), .012); rala = amostra(forma([bigode, canto, mosca, queixo, lateral], [labios]), .05)
deg = 1 - .55 * ss(7.92, 8.32, Y) * ss(.9, 1.05, aA) + .30 * ss(8.4, 8.62, Y) * ss(.9, 1.05, aA) # degradê da costeleta
ralo = 1 - .5 * ss(.40, .75, aA) * ss(7.42, 7.80, Y); fil = 1 - .35 * ss(.045, .0, aA) * ss(7.86, 7.9, Y)
sob = 1 - .55 * np.exp(-((aA - .125) / .05) ** 2 - ((Y - 7.59) / .035) ** 2); cheia *= deg * ralo * fil * sob; cava *= fil * sob; big *= fil; rala *= (1 - .5 * ss(8.0, 8.5, Y)) * ralo
# ---- fios: a direção de crescimento em 3D vira direção na textura
def B(a, s=5):
    r = int(s * 3); z = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); z /= z.sum(); a = np.pad(a.astype(np.float32), r, 'edge')
    for ax in (0, 1): a = np.apply_along_axis(lambda v: np.convolve(v, z, 'same'), ax, a)
    return a[r:-r, r:-r]
def grad(a): m = B(M.astype(np.float32)) + 1e-4; f = B(np.where(M, a, 0)) / m; return np.gradient(f, axis=1), np.gradient(f, axis=0)
Au, Av = grad(A); Yu, Yv = grad(Y); det = Au * Yv - Av * Yu; det = np.where(abs(det) < 1e-8, 1e-8, det); sg = np.sign(A)
no_big = ss(7.80, 7.86, Y) * ss(.4, .32, aA); dy = -1 + .45 * no_big * ss(.3, .0, aA); da = np.where(True, -.22 * np.clip(aA, 0, .8), 0) * (1 - no_big) + no_big * 1.0; da = da * sg; dy = dy * (1 - .35 * no_big)
du = (da * Yv - dy * Av) / det; dv = (dy * Au - da * Yu) / det; l = np.hypot(du, dv) + 1e-9; du /= l; dv /= l
esc = 2; rg = np.random.default_rng(7)
def fios(mascara, n, comp, larg, vmin):
    im = Image.new('L', (W * esc, H * esc), 0); d = ImageDraw.Draw(im); p = np.clip(mascara, 0, 1); idx = rg.choice(W * H, n, p=(p / p.sum()).ravel()); val = np.sort(vmin + (1 - vmin) * rg.random(n) ** .8)
    for i, v in zip(idx, val):
        y, x = divmod(int(i), W); x += rg.random(); y += rg.random(); L = comp * (.55 + .7 * rg.random()); g = rg.normal(0, .22); cur = rg.normal(0, .05); pts = [(x * esc, y * esc)]; a0 = None
        for s in range(5):
            xi, yi = min(W - 1, max(0, int(x))), min(H - 1, max(0, int(y))); a = np.arctan2(dv[yi, xi], du[yi, xi]) + g + cur * s; x += np.cos(a) * L / 5; y += np.sin(a) * L / 5; pts.append((x * esc, y * esc))
        for s in range(5): d.line([pts[s], pts[s + 1]], fill=int(255 * v * (1 - .13 * s)), width=larg if s < 3 else max(1, larg - 1))
    return np.asarray(im.resize((W, H), Image.BOX)).astype(np.float32)
area = np.clip(rala * 1.4, 0, 1); longos = fios(area, 21000, 34, 2, .3); curtos = fios(area, 30000, 5, 2, .4)
fora = ~M; perto = B(M.astype(np.float32), 5); estende = lambda a: np.where(fora & (perto > .004), B(np.where(M, a, 0), 5) / np.maximum(perto, .004), a) # passa da costura, para não clarear a borda
cheia, cava, big, rala = map(estende, (cheia, cava, big, rala))
def salva(n, *cs): im = Image.fromarray(np.clip(np.stack(cs, -1), 0, 255).astype(np.uint8)); im.save(S + n + '.webp', quality=80, method=6); return os.path.getsize(S + n + '.webp') // 1024
kb = salva('pelo0', longos, curtos, rala * 255) + salva('pelo1', cheia * 255, cava * 255, big * 255)
# ---- sobrancelhas: cada plaquinha do MakeHuman está presa a pontos do rosto; projeta o desenho na pele
SOB = ['001', '009', '008', '010', '011', '002']; cam = []
for s in SOB:
    m, p = pack(f'{R}/proxies/eyebrows_eyebrow{s}.pack'); w = p['weights'].reshape(-1, 3); r = p['refs'].reshape(-1, 3); al = c.uvde[r]; alvo = (al * w[..., None]).sum(1) / w.sum(1)[:, None]
    f4, fu4, uu = p['faceVerts'].reshape(-1, 4), p['faceUVs'].reshape(-1, 4), p['uvs'].reshape(-1, 2); D, mm = pinta(px(tri(alvo[f4])) * esc, tri(uu[fu4]), N * esc); D, mm = D[:H * esc, :W * esc], mm[:H * esc, :W * esc]
    t = np.asarray(Image.open(f'{R}/textures/eyebrows_eyebrow{s}.png').convert('RGBA'))[..., 3].astype(np.float32); th, tw = t.shape; x = np.clip(D[..., 0] * tw, 0, tw - 1).astype(int); y = np.clip((1 - D[..., 1]) * th, 0, th - 1).astype(int)
    cam.append(np.asarray(Image.fromarray(np.where(mm, t[y, x], 0).astype(np.uint8)).resize((W, H), Image.BOX)).astype(np.float32)); print('sob', s, mm.sum())
kb += salva('pelo2', *cam[:3]) + salva('pelo3', *cam[3:]); print('pelos KB', kb)
# ---- volume da barba por vértice (0..1), para as camadas que saem da pele
vol = B(cheia * (.45 + .55 * ss(.75, .3, aA)) * (1 - .45 * no_big), 6); Q = 128; g = np.asarray(Image.fromarray(vol.astype(np.float32)).resize((Q, Q), Image.BOX)); json.dump({'janela': [U0, V0, LU, LV], 'n': Q, 'v': [round(float(x), 2) for x in g.ravel()]}, open(AQ + '/gente_barba.json', 'w'), separators=(',', ':'))
