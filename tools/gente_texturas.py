# Texturas das pessoas, a partir dos dados CC0 do MakeHuman ("ara3d-data" no npm). Ver tools/gente.mjs
#   python3 tools/gente_texturas.py package/assets
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
D = (sys.argv[1] if len(sys.argv) > 1 else 'package/assets') + '/textures/'
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); S = R + '/src/assets/gente/'; os.makedirs(S, exist_ok=True)
abre = lambda f, m='RGB': Image.open(D + f).convert(m)
A = lambda im: np.asarray(im).astype(np.float32)
def salva(a, n, q, **k):
    im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); im.save(S + n + '.webp', quality=q, method=6, **k); return os.path.getsize(S + n + '.webp')
tot = 0
# pele: rosto em alta (recorte) e corpo inteiro. O tom fica por conta da mistura entre duas camadas
PELES = ['young_caucasian_male', 'young_asian_male', 'young_african_male', 'old_caucasian_male', 'young_caucasian_female', 'young_asian_female', 'young_african_female', 'old_caucasian_female']
ROSTO = (0.625, 0.165, 1.0, 0.865)
ref = A(abre('skin_young_african_male.jpg').crop((500, 500, 1100, 900))).mean((0, 1))
for i, p in enumerate(PELES):
    im = abre(f'skin_{p}.jpg'); w, h = im.size
    if p == 'young_african_female': # tira o tom avermelhado
        a = A(im); m = A(im.crop((500, 500, 1100, 900))).mean((0, 1)); im = Image.fromarray(np.clip(a * (ref / m * 1.12), 0, 255).astype(np.uint8))
    r = im.crop([int(ROSTO[0] * w), int(ROSTO[1] * h), w, int(ROSTO[3] * h)]).resize((640, 1200), Image.LANCZOS)
    tot += salva(r, f'rosto{i}', 74) + salva(im.resize((768, 768), Image.LANCZOS), f'corpo{i}', 66)
print('peles KB', tot // 1024)
# tecido: três faixas em cinza [desenho | normal x | normal y]
def apaga(g, cx0, cy0, cx1, cy1): # some com o logotipo da estampa original
    n = g.shape[0]; x0, y0, x1, y1 = [int(v * n) for v in (cx0, cy0, cx1, cy1)]; b = A(Image.fromarray(g.astype(np.uint8)).filter(ImageFilter.MedianFilter(5)))
    q = np.median(g[y0:y1, x0:x1]); rg = np.random.default_rng(1); g[y0:y1, x0:x1] = q + (rg.normal(0, 2.2, (y1 - y0, x1 - x0))); return g
PANOS = [('male_casualsuit06', (.02, .02, .98, .40)), ('male_casualsuit03', None), ('male_casualsuit01', None), ('male_casualsuit05', None), ('male_elegantsuit01', 'cor'), ('male_casualsuit04', None), ('female_casualsuit01', (.68, .12, .92, .34)), ('female_sportsuit01', None), ('female_elegantsuit01', None), ('female_casualsuit02', None), ('toigo_halter_dress_midi', None), ('toigo_cut_out_dress', None), ('toigo_strapless_ruffle_top_dress', None), ('shoes01', None), ('shoes02', None), ('shoes05', None)]
import gzip, struct
from PIL import ImageDraw
def uvs(nome): # ilhas da textura que a peça usa
    b = gzip.decompress(open(D + '../proxies/' + nome + '.pack', 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); a = {e['name']: np.frombuffer(b, {'Float32Array': '<f4', 'Uint32Array': '<u4', 'Uint8Array': 'u1'}[e['type']], e['length'], 8 + n + e['offset']) for e in h['arrays']}
    return a['uvs'].reshape(-1, 2)[a['faceUVs'].reshape(-1, 4)]
def sangra(L, f, n): # estende a cor das ilhas para fora, senão a costura escurece de longe
    m = Image.new('L', (n, n), 0); d = ImageDraw.Draw(m)
    for q in uvs(f): d.polygon([(float(u) * n, (1 - float(v)) * n) for u, v in q], fill=255)
    m = np.asarray(m) > 0; e = m.copy(); e[1:] &= m[:-1]; e[:-1] &= m[1:]; e[:, 1:] &= m[:, :-1]; e[:, :-1] &= m[:, 1:]; m = e
    L = [np.where(m, a, 0) for a in L]; w = m.astype(np.float32); med = [a[m].mean() for a in L]
    for _ in range(28):
        s = lambda a: sum(np.roll(a, k, x) for x in (0, 1) for k in (1, -1)); c = s(w); nv = (w == 0) & (c > 0)
        for a in L: z = s(a); a[nv] = z[nv] / c[nv]
        w[nv] = 1
    for a, k in zip(L, med): a[w == 0] = k
    return L
N = 1024; tp = 0; L = set(os.listdir(D))
for i, (f, op) in enumerate(PANOS):
    n = N if i < 10 else 512
    arq = [x for x in ([f'outfit_{f}_dye.jpg', f'outfit_{f}_dye.png', f'outfit_{f}.jpg', f'outfit_{f}.png'] if op != 'cor' else [f'outfit_{f}.jpg']) if x in L][0]
    im = Image.open(D + arq); al = np.asarray(im.convert('RGBA'))[..., 3]
    if al.min() < 250: print('  com transparência:', arq, im.size)
    g = A(im.convert('L').resize((n, n), Image.LANCZOS))
    if isinstance(op, tuple): g = apaga(g, *op)
    nm = f'outfit_{f}_normal.jpg'
    if nm in L: k = A(abre(nm).resize((n, n), Image.LANCZOS)); nx, ny = k[..., 0], k[..., 1]
    else: # sem mapa de relevo: tira do próprio desenho
        b = A(Image.fromarray(g.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1))); nx = 128 - np.gradient(b, axis=1) * 1.6; ny = 128 + np.gradient(b, axis=0) * 1.6
    g, nx, ny = sangra([g, np.array(nx), np.array(ny)], ('shoes_' if f.startswith('shoes') else 'outfit_') + f, n)
    t = salva(np.concatenate([g, nx, ny], 1), f'pano{i}', 62); tp += t; print(' ', i, arq, nm in L, t // 1024)
print('panos KB', tp // 1024)
# cabelo: cinza + transparência
CAB = ['short01', 'short02', 'short04', 'culturalibre_hair_02', 'afro01', 'culturalibre_hair_01', 'long01', 'ponytail01', 'rehmanpolanski_hair_bun_brown', 'toigo_curled_under_bob', 'toigo_blunt_bob_with_bangs', 'braid01']
tc = 0
def fio(im, n):
    a = A(im.convert('RGBA').resize(n, Image.LANCZOS)); g = a[..., :3].mean(-1); al = a[..., 3]; m = al > 100; md = g[m].mean() if m.any() else 128
    g = np.clip((g - md) * (52 / max(8, g[m].std())) + 128, 0, 255) if m.any() else g; return np.where(al > 20, g, 128), al
for i, c in enumerate(CAB):
    g, al = fio(Image.open(D + f'hair_{c}_dye.png'), (512, 512)); t = salva(np.stack([g, g, g, al], -1), f'cabelo{i}', 70, alpha_quality=80); tc += t
at = np.zeros((512, 512, 4), np.float32); at[..., :3] = 90
for i, b in enumerate(['eyebrows_eyebrow001', 'eyebrows_eyebrow009', 'eyebrows_eyebrow008', 'eyebrows_eyebrow002', 'eyebrows_eyebrow011', 'eyebrows_eyebrow004', 'eyelashes_eyelashes01', 'eyelashes_eyelashes02']):
    im = Image.open(D + b + '.png').convert('RGBA').resize((256, 128), Image.LANCZOS); at[i // 2 * 128:(i // 2 + 1) * 128, i % 2 * 256:(i % 2 + 1) * 256, 3] = A(im)[..., 3]
tc += salva(at, 'cabelo12', 80); print('cabelos KB', tc // 1024)
# máscaras no espaço da textura (256²): couro cabeludo e lábio
af = A(abre('skin_young_african_male.jpg', 'L').resize((256, 256), Image.LANCZOS)); br = A(abre('skin_young_caucasian_female.jpg').resize((256, 256), Image.LANCZOS))
yy, xx = np.mgrid[0:256, 0:256] / 255; ca = np.clip((46 - A(Image.fromarray(af.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)))) / 16, 0, 1) * (xx > .63) * (yy > .17) * (yy < .86)
vm = br[..., 0] / (br[..., 1] + 1); la = np.clip((vm - 1.42) / .22, 0, 1) * (np.hypot((xx - .905) , (yy - .515)) < .045)
cod = lambda m: [''.join(chr(40 + int(round(v * 80))) for v in l) for l in m]
json.dump({'couro': cod(ca), 'labio': cod(la)}, open(os.path.dirname(os.path.abspath(__file__)) + '/gente_mascaras.json', 'w'))
print('total KB', (tot + tp + tc) // 1024)
