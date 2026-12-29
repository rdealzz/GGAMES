// Esculpe a mão enluvada em primeira pessoa, com ossos nos dedos: `npm run mao`
import { writeFileSync } from 'node:fs';
import { both, box, build, cone, cut, ell, field, fold, noise, shell } from './sdf.mjs';
import { empacota, simplifica } from './compacta.mjs';
import { CADEIAS, DEDOS, OSSOS, POLEGAR, RAIOS } from '../src/games/ultima-rodada/ossosMao.js';

const M = { jacket: 0, glove: 2, hard: 7, strap: 13, grip: 14 };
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

// Lugar no dedo: [dedo, distância desde a base, distância ao eixo, lado (1 = costas, -1 = polpa)]
function lugar(p) {
  let best = null; for (const L of linha) { const [s, d] = no(L, p); if (s < 0.002 || d > L.r * 1.7 || (best && d >= best[2])) continue; const k = s < L.s[1] ? 0 : s < L.s[2] ? 1 : 2, a = L.pts[k], v = uni(sub(L.pts[k + 1], a)), q = sub(p, a), n = cruz(L.eixo, v), t = sub(q, v.map((w) => w * dot(q, v))); best = [L, s, d, -dot(t, n) / (Math.hypot(...t) || 1)]; }
  return best;
}
const pele = [], base = [[-0.012, 0.0015, -0.014], [-0.003, 0.003, -0.012], [0.006, 0.002, -0.012], [0.0145, -0.001, -0.014]];
DEDOS.forEach((d, i) => {
  const r = RAIOS[i], [a, b, c, e] = d.pts, cima = (p, q) => uni(cruz(d.eixo, sub(q, p))).map((v) => -v); // costas do dedo
  pele.push({ f: cone(base[i], a, 0.0132, 0.0118), k: 0.014 }, { f: ell(add(a, [0, 1, 0], 0.0016), [r * 1.12, r * 1.12, r * 1.3]), k: 0.007 });
  // Cada parte engorda no meio e afina na junta, com a polpa macia do lado da palma e o nó marcado nas costas
  [[a, b, 1, 0.94], [b, c, 0.94, 0.87], [c, mix(c, e, 0.8), 0.88, 0.78]].forEach(([p, q, r0, r1], k) => {
    const u = cima(p, q), m = mix(p, q, k === 2 ? 0.62 : 0.5); pele.push({ f: cone(p, q, r * r0, r * r1), k: k ? 0.003 : 0.009 }, { f: ell(add(m, u, -r * 0.16), [r * 0.93, r * 0.88, r * (k === 2 ? 1.25 : 1.75)]), k: 0.004 });
    if (k) pele.push({ f: ell(add(p, u, r * 0.17), [r * 0.88, r * 0.88, r * 1.12]), k: 0.0025 });
  });
});
{ const [a, b, c, e] = POLEGAR.pts, r = RAIOS[4];
  pele.push({ f: cone(a, b, 0.0155, 0.0135), k: 0.017 }, { f: ell(mix(a, b, 0.55), [0.0165, 0.0135, 0.021]), k: 0.013 }, { f: cone(b, c, r * 1.05, r * 0.95), k: 0.008 }, { f: ell(b, [r * 1.12, r * 1.1, r * 1.12]), k: 0.006 }, { f: cone(c, mix(c, e, 0.78), r * 0.95, r * 0.82), k: 0.003 }, { f: ell(c, [r * 1.0, r * 1.0, r * 1.02]), k: 0.004 });
  const pol = add(mix(c, e, 0.55), uni(cruz(POLEGAR.eixo, sub(e, c))), r * 0.22); pele.push({ f: ell(pol, [r * 0.86, r * 0.86, r * 1.15]), k: 0.006 }); }
pele.push({ f: ell([0.0025, -0.0045, -0.056], [0.0385, 0.0135, 0.043]), k: 0.012 }, { f: ell([0.0255, -0.0105, -0.039], [0.0155, 0.0125, 0.033]), k: 0.012 }, { f: ell([-0.012, -0.0065, -0.07], [0.022, 0.0115, 0.022]), k: 0.012 },
  // Punho da luva, um pouco aberto no fim, com a bainha dobrada
  { f: both(cone([-0.0085, -0.001, 0.008], [-0.0112, -0.001, 0.07], 0.0192, 0.0232), (x, y, z) => z - 0.0625, 0.002), k: 0.014 }, { f: both(cone([0.0085, -0.002, 0.008], [0.0112, -0.002, 0.07], 0.0186, 0.0228), (x, y, z) => z - 0.0625, 0.002), k: 0.014 });
const oval = (x, y, k = 0) => Math.hypot(Math.max(0, Math.abs(x) - 0.0105 - k), y + 0.0015);
const bainha = (x, y, z) => { const r = oval(x, y) - 0.0229; return Math.hypot(r, (z - 0.0605) * 0.72) - 0.0021; };
// Vincos da luva: juntas dos dedos, raiz do polegar, pulso e uma enrugada leve em tudo
const ruga = (x, y, z) => {
  const pu = Math.exp(-((z - 0.013) ** 2) / 0.00016), po = Math.exp(-((x + 0.026) ** 2 + (y + 0.012) ** 2 + (z + 0.034) ** 2) / 0.00028), G = lugar([x, y, z]); let d = 0;
  if (G) { const [L, s, , c] = G; for (const j of [L.s[1], L.s[2]]) { const t = (s - j) / 0.001, e = Math.exp(-(t * t) / 26); d += e * (c > 0 ? 0.00052 * Math.cos(t * 1.55 + noise(x * 160, y * 160, z * 160) * 1.6) * c : 0.0011 * (1 - Math.abs(Math.cos(t * 0.55))) * -c); } }
  const no2 = Math.exp(-((z + 0.079) ** 2) / 0.00005) * (y > 0 ? 1 : 0); // pregas atrás dos nós dos dedos
  return d - (0.0024 * pu + 0.0018 * po + 0.0009 * no2 + 0.00055) * (fold(noise(x * 30 + z * 24, y * 40, z * 105 + x * 34)) ** 3 - 0.22) - 0.0006 * (noise(x * 110, y * 110, z * 110) - 0.5);
};
const palma = (x, y, z, m) => { if (m !== M.glove) return m; const G = lugar([x, y, z]); return (G ? G[3] < (G[0] === linha[4] ? -0.4 : -0.12) : y < -0.0145) && z < 0.004 ? M.grip : M.glove; };
// Por vértice: distância à junta, costas/polpa, posição no dedo, e quina que gasta
const luva = field({ prims: [...pele, { f: bainha, k: 0.002 }] }), byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
const marca = (x, y, z, n) => { const G = lugar([x, y, z]); let c = 0; const u = Math.abs(n[1]) < 0.9 ? uni([n[2], 0, -n[0]]) : uni([0, -n[2], n[1]]), w = cruz(n, u), H = 0.0045; for (let q = 0; q < 6; q++) { const a = q * 1.0472, C = Math.cos(a) * H, S = Math.sin(a) * H; c += luva(x + u[0] * C + w[0] * S, y + u[1] * C + w[1] * S, z + u[2] * C + w[2] * S); } const cur = byte(128 + (c / 6 / H - 0.18) * 330);
  const m0 = Math.max(-1, Math.min(1, -0.2 + (0.0145 + y) * 260)); if (!G) return [255, byte(128 + m0 * 127), 0, cur]; const [L, s, , f0] = G, w0 = Math.min(1, Math.max(0, (s - 0.002) / 0.02)), f = m0 + (f0 - m0) * w0 * w0 * (3 - 2 * w0), j = Math.abs(s - L.s[1]) < Math.abs(s - L.s[2]) ? L.s[1] : L.s[2]; return [byte(128 + (s - j) * 6000), byte(128 + f * 127), byte((s / 0.12) * 255), cur]; };
const lo = [-0.092, -0.085, -0.225], hi = [0.075, 0.04, 0.072];
// Tira de velcro por cima do pulso, com a ponta solta e o botão
const tira = both(shell((x, y, z) => oval(x, y) - (0.0212 + Math.max(0, z - 0.01) * 0.045), 0.0013), (x, y, z) => Math.abs(z - 0.031 - x * 0.05) - 0.0088, 0.0012);
// ---- antebraço: osso, músculos que descem do cotovelo, tendões no pulso
const elip = (a, b, r0, r1) => (x, y, z) => { const t = Math.max(-0.1, Math.min(1.1, (z - a[2]) / (b[2] - a[2]))), cx = a[0] + (b[0] - a[0]) * t, cy = a[1] + (b[1] - a[1]) * t, rx = r0[0] + (r1[0] - r0[0]) * t, ry = r0[1] + (r1[1] - r0[1]) * t, X = x - cx, Y = y - cy, k0 = Math.hypot(X / rx, Y / ry), k1 = Math.hypot(X / (rx * rx), Y / (ry * ry)); return k1 < 1e-6 ? -Math.min(rx, ry) : (k0 * (k0 - 1)) / k1; };
const braco = [{ f: elip([0, -0.001, 0.04], [0, 0, 0.3], [0.0272, 0.0192], [0.041, 0.041]) }, { f: ell([-0.0175, 0.009, 0.205], [0.0245, 0.0265, 0.092]), k: 0.016 }, { f: ell([0.0085, 0.0175, 0.19], [0.0235, 0.0225, 0.088]), k: 0.014 }, { f: ell([0.0095, -0.0165, 0.195], [0.029, 0.0265, 0.098]), k: 0.018 }, { f: ell([-0.012, -0.0175, 0.18], [0.0205, 0.019, 0.08]), k: 0.014 },
  { f: ell([0.0225, 0.0125, 0.078], [0.0085, 0.0085, 0.0115]), k: 0.01 }, { f: cone([-0.004, 0.0165, 0.05], [0.006, 0.025, 0.13], 0.0026, 0.0045), k: 0.007 }, { f: cone([0.008, 0.0162, 0.05], [0.013, 0.026, 0.13], 0.0024, 0.0045), k: 0.007 }, { f: cone([-0.003, -0.0192, 0.05], [-0.002, -0.026, 0.12], 0.0026, 0.004), k: 0.006 }];
// Veias salientes: caminhos que ondulam pelo braço
const veia = (x, y, z) => { if (z < 0.06) return 0; const a = Math.atan2(y, x); let h = 0; for (const [a0, k, f, w, i] of [[1.15, 1.6, 34, 0.00034, 0], [2.2, -1.1, 41, 0.00028, 3], [-2.5, 1.3, 37, 0.00032, 5]]) { const c = a0 + (z - 0.14) * k + 0.16 * Math.sin(z * f + i) + 0.05 * Math.sin(z * 97 + i), d = Math.atan2(Math.sin(a - c), Math.cos(a - c)) * 0.036; h = Math.max(h, w * Math.exp(-(d * d) / 0.0000042) * (0.55 + 0.45 * Math.sin(z * 23 + i))); } return -h; };
// Manga de camisa dobrada acima do meio do antebraço
const mangaR = (z) => 0.0525 + 0.004 * Math.sin((z - 0.2) * 9), volta = (z0, r, e, w) => (x, y, z) => Math.hypot(Math.max(0, Math.abs(z - z0) - w), Math.hypot(x, y) - r) - e;
const camadas = [
  { mat: M.glove, cell: 0.00145, lo, hi, prims: [...pele, { f: bainha, k: 0.002 }], disp: ruga, ao: 0.014, pesos, paint: palma, cor: marca },
  { mat: M.strap, cell: 0.0016, lo: [-0.05, -0.04, 0.0], hi: [0.05, 0.045, 0.07], ao: 0.01, pesos, cor: () => [255, 128, 0, 128], prims: [{ f: tira }, { f: box([-0.0105, 0.0222, 0.0305], [0.0145, 0.00135, 0.0088], 0.0012, [0.03, 0.05, 0.1]), k: 0.0012 }, { f: cone([-0.019, 0.0222, 0.0302], [-0.019, 0.0255, 0.0302], 0.0037), k: 0.0004, mat: M.hard }] },
  { mat: 8, cell: 0.0026, lo: [-0.07, -0.07, 0.045], hi: [0.07, 0.07, 0.262], ao: 0.02, pesos: () => [[0, 1]], cor: () => [255, 128, 0, 128], prims: braco, disp: (x, y, z) => veia(x, y, z) + 0.0045 * Math.min(1, Math.max(0, (0.069 - z) / 0.007)) },
  { mat: M.jacket, cell: 0.003, ao: 0.025, lo: [-0.08, -0.08, 0.2], hi: [0.08, 0.08, 0.38], pesos: () => [[0, 1]], cor: () => [255, 128, 0, 128],
    prims: [{ f: cut(both((x, y, z) => Math.hypot(x, y) - mangaR(z) - 0.004, (x, y, z) => 0.236 - z, 0.002), (x, y, z) => Math.max(Math.hypot(x, y) - 0.047, z - 0.262), 0.002) }, { f: volta(0.2375, 0.0555, 0.0036, 0.0125), k: 0.0015 }, { f: volta(0.2405, 0.0585, 0.0026, 0.0125), k: 0.0008 }],
    disp: (x, y, z) => { const a = Math.atan2(y, x), n = noise(Math.cos(a) * 1.9 + 4, Math.sin(a) * 1.9 + 4, z * 62) * 2 - 1, p = 1.1 - Math.sqrt(n * n + 0.05); return -(z > 0.258 ? 0.0062 : 0.0021) * (p * p - 0.3) - 0.0018 * (noise(x * 60, y * 60, z * 26) - 0.5); } },
];
const ossos = Object.fromEntries(OSSOS.map((n) => [n, { a: [0, 0, 0], b: [0, 0, 0.01] }]));
// ---- relógio de pulso (só na mão esquerda; modelado já no lado dela)
const zr = 0.0865, pulso = field({ prims: braco }), aro = (x, y, z) => Math.max(pulso(-x, y, z), pulso(-x, y, zr) - 0.0006) - 0.0016; // a pulseira segue a forma do braço
const relogio = [
  { mat: M.strap, cell: 0.0013, lo: [-0.05, -0.04, 0.06], hi: [0.05, 0.05, 0.115], ao: 0.01, pesos: () => [[0, 1]], cor: () => [255, 128, 0, 128], prims: [{ f: both((x, y, z) => Math.abs(aro(x, y, z)) - 0.0014, (x, y, z) => Math.abs(z - zr) - (0.0098 - Math.max(0, 0.012 - y) * 0.06), 0.0012) }], disp: (x, y, z) => (y < 0.012 ? 0.0005 * Math.max(0, Math.cos(Math.atan2(y, x) * 34)) * (Math.abs(z - zr) < 0.0055 ? 1 : 0) : 0) },
  { mat: M.hard, cell: 0.0011, lo: [-0.03, 0.01, 0.06], hi: [0.03, 0.05, 0.115], ao: 0.008, pesos: () => [[0, 1]], cor: () => [255, 128, 0, 200], prims: [{ f: cut(both(box([0, 0.0285, zr], [0.0185, 0.0052, 0.0168], 0.0024), (x, y, z) => (Math.abs(x) + Math.abs(z - zr)) * 0.7071 - 0.0198, 0.0016), box([0, 0.0345, zr], [0.0128, 0.0026, 0.0108], 0.0012), 0.0008) }, ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => ({ f: cone([a * 0.0175, 0.0285, zr + b * 0.0078], [a * 0.0205, 0.0285, zr + b * 0.0078], 0.0019), k: 0.0006 })), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => ({ f: cone([a * 0.0142, 0.033, zr + b * 0.0122], [a * 0.0142, 0.0342, zr + b * 0.0122], 0.0012), k: 0.0002 }))] },
];
const pronta = (l, alvo, erro) => { const m = build(l, ossos); return [m, simplifica(m, alvo, erro)]; }, [m, s] = pronta(camadas, 0.42, 0.0012), [, r] = pronta(relogio, 0.35, 0.002), bin = empacota({ mao: s, relogio: r }, true, 128);
console.log('mão:', m.pos.length / 3, 'vértices', m.idx.length / 3, '→', s.idx.length / 3, 'triângulos; relógio', r.idx.length / 3, (bin.length / 1024) | 0, 'KB');
writeFileSync(new URL('../src/assets/malhas/mao.bin', import.meta.url), bin);
