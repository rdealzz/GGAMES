// Esculpe a mão enluvada em primeira pessoa, com ossos nos dedos: `npm run mao`
import { writeFileSync } from 'node:fs';
import { both, box, build, cone, ell, field, fold, noise, shell } from './sdf.mjs';
import { empacota, simplifica } from './compacta.mjs';
import { CADEIAS, COTOVELO, DEDOS, OSSOS, POLEGAR, RAIOS } from '../src/games/ultima-rodada/ossosMao.js';

const M = { jacket: 0, glove: 2, pouch: 5, hard: 7, strap: 13, grip: 14 };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), uni = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const passo = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Para cada dedo: quanto se andou desde a base (negativo = dentro da palma) e a distância até o eixo
const linha = CADEIAS.map((c, i) => { const s = [0]; for (let k = 0; k < 3; k++) s.push(s[k] + Math.hypot(...sub(c.pts[k + 1], c.pts[k]))); return { ...c, s, r: RAIOS[i] }; });
function no(L, p) {
  let bd = 1e9, bs = 0;
  for (let k = 0; k < 3; k++) { const a = L.pts[k], v = sub(L.pts[k + 1], a), l2 = dot(v, v), t0 = dot(sub(p, a), v) / l2, t = Math.min(k === 2 ? 9 : 1, Math.max(k ? 0 : -9, t0)), d = Math.hypot(...sub(p, add(a, v, Math.min(1, Math.max(0, t))))); if (d < bd) { bd = d; bs = L.s[k] + t * Math.sqrt(l2); } }
  return [bs, bd];
}
function pesos(x, y, z) {
  const p = [x, y, z], out = {}, soma = (n, w) => { if (w > 1e-4) out[n] = (out[n] || 0) + w; }, br = passo(-0.012, 0.03, z);
  const l = linha.map((L, i) => { const [s, d] = no(L, p); return { i, s, w: Math.exp(-((d / (i === 4 ? 0.013 : 0.0092)) ** 2)) + 1e-9 }; }), W = l.reduce((a, q) => a + q.w, 0);
  for (const { i, s, w } of l) {
    const L = linha[i], k = w / W, o = 2 + i * 3, larg = i === 4 ? 0.017 : 0.011, a = passo(-larg, larg, s), b = passo(-0.0075, 0.0075, s - L.s[1]), c = passo(-0.0065, 0.0065, s - L.s[2]);
    soma(0, k * (1 - a) * br); soma(1, k * (1 - a) * (1 - br)); soma(o, k * a * (1 - b)); soma(o + 1, k * a * b * (1 - c)); soma(o + 2, k * a * b * c);
  }
  return Object.entries(out).map(([n, w]) => [+n, w]);
}

const pele = [], duro = [], placa = (c, h, rot, alto = 0.0021) => { const b = box(c, h, 0.0016, rot); return { f: (x, y, z) => { const d = b(x, y, z); return d > 0.006 ? d : both(() => Math.abs(luva(x, y, z)) - alto, () => d, 0.0016)(x, y, z); }, k: 0.0004, mat: M.hard }; }, base = [[-0.012, 0.0015, -0.014], [-0.003, 0.003, -0.012], [0.006, 0.002, -0.012], [0.0145, -0.001, -0.014]];
DEDOS.forEach((d, i) => {
  const r = RAIOS[i], [a, b, c, e] = d.pts, cima = (p, q) => uni(cruz(d.eixo, sub(q, p))).map((v) => -v); // costas do dedo
  pele.push({ f: cone(base[i], a, 0.0135, 0.0122), k: 0.014 }, { f: ell(add(a, [0, 1, 0], 0.0012), [r * 1.14, r * 1.1, r * 1.22]), k: 0.008 });
  // Cada parte engorda no meio e afina na junta, com a polpa macia do lado da palma
  [[a, b, 1, 0.95], [b, c, 0.94, 0.88], [c, mix(c, e, 0.8), 0.88, 0.8]].forEach(([p, q, r0, r1], k) => {
    const u = cima(p, q), m = mix(p, q, k === 2 ? 0.66 : 0.5); pele.push({ f: cone(p, q, r * r0, r * r1), k: k ? 0.003 : 0.009 }, { f: ell(add(m, u, -r * 0.13), [r * 0.9, r * 0.9, r * (k === 2 ? 1.25 : 1.9)]), k: 0.003 });
    if (k) pele.push({ f: ell(add(p, u, r * 0.13), [r * 0.9, r * 0.9, r * 1.3]), k: 0.002 });
  });
  // Protetor de borracha: nó dos dedos e duas lâminas na primeira parte
  const u = cima(a, b), dir = uni(sub(b, a)), ang = -Math.atan2(-dir[1], -dir[2]), gz = Math.atan2(-dir[0], -dir[2]);
  duro.push(placa(add(a, [0, 1, 0], r), [r * 0.78, 0.007, r * 1.05], [-0.12, gz, 0], 0.0027));
  for (const t of [0.4, 0.64]) duro.push(placa(add(mix(a, b, t), u, r), [r * 0.62, 0.006, 0.0042], [ang, gz, 0]));
  duro.push(placa(add(mix(b, c, 0.5), cima(b, c), r * 0.9), [r * 0.55, 0.005, 0.0062], [-Math.atan2(-(c[1] - b[1]), -(c[2] - b[2])), gz, 0], 0.0018));
});
{ const [a, b, c, e] = POLEGAR.pts, r = RAIOS[4];
  pele.push({ f: cone(a, b, 0.0155, 0.0135), k: 0.017 }, { f: ell(mix(a, b, 0.55), [0.0165, 0.0135, 0.021]), k: 0.013 }, { f: cone(b, c, r * 1.05, r * 0.95), k: 0.008 }, { f: ell(b, [r * 1.12, r * 1.1, r * 1.12]), k: 0.006 }, { f: cone(c, mix(c, e, 0.78), r * 0.95, r * 0.82), k: 0.003 }, { f: ell(c, [r * 1.0, r * 1.0, r * 1.02]), k: 0.004 });
  const pol = add(mix(c, e, 0.55), uni(cruz(POLEGAR.eixo, sub(e, c))), r * 0.22); pele.push({ f: ell(pol, [r * 0.86, r * 0.86, r * 1.15]), k: 0.006 });
  duro.push({ f: ell(add(mix(b, c, 0.5), uni(cruz(POLEGAR.eixo, sub(c, b))), -r * 0.74), [r * 0.62, r * 0.42, r * 0.9]), k: 0.001, mat: M.hard }); }
pele.push({ f: ell([0.0025, -0.0045, -0.056], [0.0385, 0.0135, 0.043]), k: 0.012 }, { f: ell([0.0255, -0.0105, -0.039], [0.0155, 0.0125, 0.033]), k: 0.012 }, { f: ell([-0.012, -0.0065, -0.07], [0.022, 0.0115, 0.022]), k: 0.012 },
  { f: cone([-0.0085, -0.001, 0.012], [-0.0095, -0.001, 0.062], 0.0195, 0.0215), k: 0.016 }, { f: cone([0.0085, -0.002, 0.012], [0.0095, -0.002, 0.062], 0.0188, 0.0212), k: 0.016 });
// Rugas da luva: na raiz do polegar, no pulso e uma pele fina em tudo
const ruga = (x, y, z) => { const pu = Math.exp(-((z - 0.012) ** 2) / 0.00022), po = Math.exp(-((x + 0.026) ** 2 + (y + 0.012) ** 2 + (z + 0.034) ** 2) / 0.00028); return -0.0007 * (noise(x * 130, y * 130, z * 130) - 0.5) - (0.0021 * pu + 0.0017 * po + 0.0005) * (fold(noise(x * 34 + z * 30, y * 40, z * 95 + x * 40)) ** 3 - 0.22); };
const luva = field({ prims: pele });
// Costas de tecido, palma e polpa dos dedos de couro sintético
const palma = (x, y, z, m) => { if (m !== M.glove) return m; const p = [x, y, z]; let best = 1e9, lado = y < -0.0145 ? 1 : -1; for (const L of linha) { const [s, d] = no(L, p); if (s > 0.002 && d < L.r * 1.7 && d < best) { best = d; const k = s < L.s[1] ? 0 : s < L.s[2] ? 1 : 2, a = L.pts[k], v = uni(sub(L.pts[k + 1], a)), q = sub(p, a), n = cruz(L.eixo, v); lado = dot(sub(q, v.map((w) => w * dot(q, v))), n) > L.r * (L === linha[4] ? 0.4 : 0.12) ? 1 : -1; } } return lado > 0 && z < 0.004 ? M.grip : M.glove; };
const lo = [-0.092, -0.085, -0.225], hi = [0.075, 0.04, 0.085], C = 0.0021;
const fita = both(shell(both(cone([-0.0092, -0.001, 0.02], [-0.0092, -0.001, 0.056], 0.0225, 0.0236), cone([0, 0, 0], [0, 0, 1], 9), 0), 0.0017), (x, y, z) => Math.abs(z - 0.037) - 0.0105, 0.0015), fita2 = both(shell(cone([0.0092, -0.002, 0.02], [0.0092, -0.002, 0.056], 0.022, 0.0232), 0.0017), (x, y, z) => Math.abs(z - 0.037) - 0.0105, 0.0015);
const camadas = [
  { mat: M.glove, cell: C, lo, hi, prims: pele, disp: ruga, ao: 0.016, pesos, paint: palma },
  { mat: M.hard, cell: 0.0019, lo, hi, prims: duro, ao: 0.012, pesos },
  { mat: M.strap, cell: 0.0024, lo, hi, ao: 0.012, pesos, prims: [{ f: fita }, { f: fita2, k: 0.002 }, { f: box([0.004, 0.0215, 0.037], [0.013, 0.0021, 0.0082], 0.0018), k: 0, mat: M.hard }] },
  // Manga com dobras que acompanham o braço, e o punho de elástico
  { mat: M.jacket, cell: 0.004, k: 0.012, ao: 0.03, lo: [-0.085, -0.085, 0.036], hi: [0.085, 0.085, 0.39], pesos: () => [[0, 1]],
    prims: [{ f: both(cone([0, 0, 0.042], [COTOVELO[0], COTOVELO[1], COTOVELO[2] + 0.04], 0.0335, 0.056), (x, y, z) => 0.049 - z, 0.004) }, { f: both(cone([0, 0, 0.04], [0, 0, 0.08], 0.0352, 0.0362), (x, y, z) => Math.abs(z - 0.0565) - 0.0075, 0.005), k: 0.004 }],
    // Pregas de crista redonda: mais juntas perto do punho e do cotovelo
    disp: (x, y, z) => { const t = z - 0.05, n = noise(x * 13 + 5, t * 30 + noise(x * 20, y * 20, z * 20) * 2.6, y * 13) * 2 - 1, p = 1.1 - Math.sqrt(n * n + 0.06), m = noise(x * 34, t * 52, y * 34 + 9) - 0.5; return (-0.0088 * (p * p - 0.32) - 0.0016 * m) * Math.min(1, Math.max(0, (t - 0.016) * 24)) * (0.75 + 0.5 * Math.exp(-((t - 0.05) ** 2) / 0.0012)); } },
];
const ossos = Object.fromEntries(OSSOS.map((n) => [n, { a: [0, 0, 0], b: [0, 0, 0.01] }])), m = build(camadas, ossos), s = simplifica(m, 0.62, 0.0016), bin = empacota({ mao: s });
console.log('mão:', m.pos.length / 3, 'vértices', m.idx.length / 3, '→', s.idx.length / 3, 'triângulos', (bin.length / 1024) | 0, 'KB');
writeFileSync(new URL('../src/assets/malhas/mao.bin', import.meta.url), bin);
