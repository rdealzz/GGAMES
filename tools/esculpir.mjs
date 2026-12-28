// Esculpe os combatentes e as mãos em primeira pessoa: `npm run esculpir`
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { box, build, both, cone, cut, ell, fold, mirror, noise, pack, plane, shell } from './sdf.mjs';

const M = { jacket: 0, pants: 1, glove: 2, boot: 3, vest: 4, pouch: 5, helmet: 6, hard: 7, skin: 8, mask: 9, lens: 10, band: 11, sole: 12, strap: 13, grip: 14 };
const both2 = (...l) => l.flatMap((p) => [p, mirror(p)]);

// ── Combatente: frente em +Z, esquerda em +X, braços abertos na pose de montagem ──
export const J = { hips: [0, 0.96, 0], spine: [0, 1.08, 0], chest: [0, 1.24, 0], neck: [0, 1.48, -0.01], head: [0, 1.56, 0], shL: [0.18, 1.43, -0.01], elL: [0.357, 1.207, -0.01], wrL: [0.515, 1.007, 0.01], haL: [0.572, 0.935, 0.02], hpL: [0.095, 0.93, 0], knL: [0.108, 0.505, 0.012], anL: [0.115, 0.09, -0.02], toL: [0.125, 0.03, 0.13] };
const bones = {
  hips: { a: J.hips, b: [0, 0.9, 0] }, spine: { a: J.spine, b: J.chest }, chest: { a: J.chest, b: [0, 1.44, 0] }, neck: { a: J.neck, b: J.head }, head: { a: J.head, b: [0, 1.75, 0] },
  upperL: { a: J.shL, b: J.elL }, foreL: { a: J.elL, b: J.wrL }, handL: { a: J.wrL, b: J.haL }, thighL: { a: J.hpL, b: J.knL }, shinL: { a: J.knL, b: J.anL }, footL: { a: J.anL, b: J.toL },
};
for (const n of ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot']) { const m = (p) => [-p[0], p[1], p[2]]; bones[n + 'R'] = { a: m(bones[n + 'L'].a), b: m(bones[n + 'L'].b) }; }
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const TB = ['hips', 'spine', 'chest', 'neck'], AB = ['chest', 'upperL', 'foreL'], LB = ['hips', 'thighL', 'shinL'];
const mb = (p) => ({ ...mirror(p), bones: p.bones?.map((n) => n.replace(/L$/, 'R')) });
const pair = (...l) => l.flatMap((p) => [p, mb(p)]);

const jacket = {
  mat: M.jacket, cell: 0.0155, k: 0.05, lo: [-0.62, 0.86, -0.26], hi: [0.62, 1.58, 0.26],
  prims: [
    { f: ell([0, 1.0, 0], [0.165, 0.1, 0.12]), bones: TB }, { f: ell([0, 1.12, 0.005], [0.15, 0.13, 0.108]), bones: TB },
    { f: ell([0, 1.3, 0.005], [0.178, 0.16, 0.122]), bones: TB }, { f: cone([-0.12, 1.42, -0.015], [0.12, 1.42, -0.015], 0.062), bones: TB },
    { f: cone([0, 1.42, -0.015], [0, 1.52, 0], 0.064, 0.06), bones: ['chest', 'neck'] },
    ...pair({ f: cone([0.04, 1.49, -0.02], [0.17, 1.44, -0.012], 0.04, 0.052), bones: ['chest', 'neck', 'upperL'] },
      { f: ell([0.192, 1.418, -0.01], [0.068, 0.075, 0.068]), bones: AB }, { f: cone(J.shL, J.elL, 0.062, 0.05), bones: AB },
      { f: cone(mix(J.shL, J.elL, 0.35), mix(J.shL, J.elL, 0.7), 0.058, 0.054), bones: AB }, { f: cone(J.elL, J.wrL, 0.05, 0.036), bones: AB, sharp: 6 }, { f: ell(mix(J.elL, J.wrL, 0.28), [0.05, 0.055, 0.05]), bones: AB }),
  ],
  // Pregas: mais fortes na cintura e na dobra do cotovelo
  disp: (x, y, z) => { const a = Math.abs(x), el = Math.hypot(a - J.elL[0], y - J.elL[1]), w = 0.35 + Math.exp(-el * el / 0.006) + Math.exp(-((y - 1.03) ** 2) / 0.004) * (a < 0.2 ? 1 : 0) + Math.exp(-((a - 0.17) ** 2 + (y - 1.36) ** 2) / 0.005) * 0.7; const u = a > 0.2 ? (a + y) * 0.7 : y, v = a > 0.2 ? (a - y) * 0.7 : x; return -0.0075 * w * (fold(noise(v * 11 + 3, u * 42 + noise(x * 13, y * 13, z * 13) * 3, z * 13)) ** 2 - 0.35) - 0.004 * (noise(x * 24, y * 24, z * 24) - 0.5); },
};
const pants = {
  mat: M.pants, cell: 0.0155, k: 0.04, lo: [-0.26, 0.1, -0.2], hi: [0.26, 1.08, 0.2],
  prims: [{ f: ell([0, 0.96, -0.004], [0.158, 0.1, 0.12]), bones: ['hips', 'spine'] }, { f: ell([0, 0.88, -0.005], [0.09, 0.06, 0.09]), bone: 'hips' },
    ...pair({ f: ell([0.078, 0.915, -0.045], [0.085, 0.09, 0.085]), bones: ['hips', 'thighL'] }, { f: cone([0.095, 0.87, 0], J.knL, 0.092, 0.064), bones: LB }, { f: ell([0.105, 0.74, 0.022], [0.078, 0.15, 0.076]), bones: LB },
      { f: cone(J.knL, [0.115, 0.17, -0.02], 0.063, 0.054), bones: LB, sharp: 6 }, { f: ell([0.113, 0.385, -0.03], [0.062, 0.12, 0.066]), bones: LB }, { f: ell([0.115, 0.185, -0.018], [0.066, 0.034, 0.068]), bone: 'shinL' })],
  disp: (x, y, z) => { const a = Math.abs(x), w = 0.4 + Math.exp(-((y - 0.5) ** 2) / 0.005) + 1.3 * Math.exp(-((y - 0.22) ** 2) / 0.004) + 0.9 * Math.exp(-((y - 0.88) ** 2) / 0.003); return -0.0075 * w * (fold(noise(x * 11 + z * 6, y * 36 + noise(x * 14, y * 9, z * 14) * 3.4, z * 11 + a * 4)) ** 2 - 0.35); },
  // A coxa direita e a esquerda não se fundem
};
const pocket = pair({ f: box([0.178, 0.71, 0.0], [0.016, 0.08, 0.06], 0.012, [0, 0, 0.06]), bone: 'thighL', mat: M.pants }, { f: box([0.186, 0.782, 0], [0.013, 0.02, 0.064], 0.008, [0, 0, 0.06]), bone: 'thighL', mat: M.pants });

const hy = 1.655; // centro da cabeça
const head = {
  mat: M.mask, cell: 0.0105, k: 0.028, lo: [-0.14, 1.47, -0.15], hi: [0.14, 1.8, 0.16],
  prims: [{ f: ell([0, hy + 0.015, -0.005], [0.074, 0.09, 0.094]), bone: 'head' }, { f: ell([0, hy - 0.05, 0.03], [0.054, 0.055, 0.062]), bone: 'head' }, { f: cone([0, hy - 0.092, 0.07], [0, hy - 0.09, 0.055], 0.02), bone: 'head' }, { f: cone([0, hy + 0.012, 0.09], [0, hy - 0.022, 0.108], 0.008, 0.014), k: 0.018, bone: 'head' },
    ...both2({ f: cone([0.012, hy + 0.034, 0.088], [0.045, hy + 0.03, 0.07], 0.009), k: 0.02, bone: 'head' }, { f: ell([0.04, hy - 0.015, 0.066], [0.022, 0.018, 0.02]), bone: 'head' }), { f: cone([0, 1.46, -0.012], [0, 1.6, -0.005], 0.062, 0.056), bones: ['neck', 'head', 'chest'] }],
  paint: (x, y, z, m) => (z > 0.045 && y > hy - 0.012 && y < hy + 0.034 && Math.abs(x) < 0.062 ? M.skin : m),
  disp: (x, y, z) => (y < hy - 0.05 ? -0.0035 * (fold(noise(x * 14, y * 60 + noise(x * 20, y * 20, z * 20) * 2, z * 14)) - 0.5) : 0),
};
const lensS = both(shell(ell([0, hy + 0.012, 0.012], [0.084, 0.077, 0.11]), 0.006), box([0, hy + 0.01, 0.1], [0.075, 0.021, 0.062], 0.012));
const helmetS = cut(shell(ell([0, hy + 0.035, -0.008], [0.102, 0.108, 0.122]), 0.008), (x, y, z) => { const lim = hy + (z > 0.05 ? 0.045 : z > -0.055 ? 0.045 + 0.012 * Math.cos((z - 0.05) * 30) : -0.012); return y - lim; }, 0.008);
const helmet = {
  mat: M.helmet, cell: 0.0082, k: 0, lo: [-0.15, 1.55, -0.17], hi: [0.15, 1.83, 0.17],
  prims: [{ f: helmetS, bone: 'head' }, { f: ell([0, hy + 0.04, -0.008], [0.1, 0.105, 0.12]), bone: 'head', mat: M.helmet, off: 1 }, { f: lensS, bone: 'head', mat: M.lens },
    { f: box([0, hy + 0.096, 0.1], [0.02, 0.024, 0.012], 0.005, [-0.5, 0, 0]), bone: 'head', mat: M.hard }, { f: box([0, hy + 0.146, -0.03], [0.019, 0.006, 0.05], 0.004, [0.12, 0, 0]), bone: 'head', mat: M.strap },
    { f: box([0, hy + 0.055, -0.137], [0.04, 0.026, 0.012], 0.008, [0.2, 0, 0]), bone: 'head', mat: M.pouch },
    ...both2({ f: box([0.105, hy + 0.055, 0.0], [0.007, 0.01, 0.058], 0.004), bone: 'head', mat: M.hard }, { f: ell([0.09, hy - 0.004, -0.004], [0.026, 0.042, 0.034]), bone: 'head', mat: M.hard }, { f: ell([0.106, hy - 0.004, -0.004], [0.017, 0.03, 0.024]), bone: 'head', mat: M.pouch }, { f: cone([0.088, hy + 0.02, 0.02], [0.03, hy - 0.098, 0.058], 0.0065), bone: 'head', mat: M.strap }, { f: cone([0.085, hy + 0.012, 0.05], [0.09, hy + 0.012, -0.01], 0.006), bone: 'head', mat: M.hard }),
    { f: cone([0.1, hy - 0.02, 0.02], [0.03, hy - 0.052, 0.103], 0.0045), bone: 'head', mat: M.hard }, { f: ell([0.022, hy - 0.054, 0.106], [0.012, 0.009, 0.009]), bone: 'head', mat: M.hard }],
};
helmet.prims = helmet.prims.filter((p) => !p.off);
const curved = (c, h, r, R) => { const b = box([0, 0, 0], h, r); return (x, y, z) => { const s = Math.sign(c[2]) || 1, zz = (z - c[2]) * s + (x - c[0]) ** 2 * R; return b(x - c[0], y - c[1], zz) * 0.9; }; };
const vest = {
  mat: M.vest, cell: 0.0115, k: 0.012, lo: [-0.28, 0.6, -0.33], hi: [0.28, 1.52, 0.27], ao: 0.07,
  prims: [
    { f: curved([0, 1.265, 0.142], [0.142, 0.155, 0.02], 0.016, 1.3), bones: ['chest', 'spine'] }, { f: curved([0, 1.265, -0.142], [0.142, 0.165, 0.02], 0.016, 1.3), bones: ['chest', 'spine'] },
    { f: both(shell(ell([0, 1.17, 0], [0.19, 0.6, 0.15]), 0.012), box([0, 1.175, 0], [0.3, 0.062, 0.3], 0.008)), bones: ['chest', 'spine'] },
    ...both2({ f: cone([0.095, 1.4, 0.14], [0.105, 1.475, 0.03], 0.019), k: 0.01, bone: 'chest' }, { f: cone([0.105, 1.475, 0.03], [0.1, 1.4, -0.14], 0.019), k: 0.01, bone: 'chest' }),
    ...[-0.092, 0, 0.092].flatMap((x) => [{ f: box([x, 1.17, 0.186 - x * x * 1.6], [0.04, 0.072, 0.021], 0.009), k: 0, bone: 'chest', mat: M.pouch }, { f: box([x, 1.236, 0.19 - x * x * 1.6], [0.034, 0.024, 0.014], 0.006), k: 0, bone: 'chest', mat: M.hard }, { f: box([x, 1.2, 0.208 - x * x * 1.6], [0.013, 0.04, 0.004], 0.003), k: 0, bone: 'chest', mat: M.strap }]),
    { f: box([-0.01, 1.35, 0.17], [0.07, 0.038, 0.014], 0.008), k: 0, bone: 'chest', mat: M.pouch }, { f: box([-0.01, 1.355, 0.185], [0.046, 0.02, 0.003], 0.002), k: 0, bone: 'chest', mat: M.band },
    { f: box([0.118, 1.36, 0.152], [0.024, 0.056, 0.02], 0.007), k: 0, bone: 'chest', mat: M.hard }, { f: cone([0.128, 1.4, 0.145], [0.134, 1.56, 0.075], 0.0055), k: 0, bone: 'chest', mat: M.hard },
    // Mochila
    { f: box([0, 1.285, -0.205], [0.112, 0.135, 0.05], 0.03), k: 0, bone: 'chest', mat: M.pouch }, { f: box([0, 1.225, -0.262], [0.078, 0.062, 0.022], 0.016), k: 0, bone: 'chest', mat: M.pouch }, { f: box([0, 1.36, -0.254], [0.05, 0.018, 0.005], 0.003), k: 0, bone: 'chest', mat: M.band },
    ...both2({ f: box([0.066, 1.27, -0.255], [0.009, 0.125, 0.006], 0.003), k: 0, bone: 'chest', mat: M.strap }),
    // Cinto e coldre
    { f: both(shell(ell([0, 0.985, 0], [0.176, 0.5, 0.138]), 0.012), box([0, 0.985, 0], [0.3, 0.026, 0.3], 0.006)), k: 0, bone: 'hips', mat: M.strap }, { f: box([0, 0.985, 0.148], [0.024, 0.02, 0.008], 0.004), k: 0, bone: 'hips', mat: M.hard },
    { f: box([0.13, 0.965, 0.1], [0.032, 0.045, 0.024], 0.012, [0, 0.8, 0]), k: 0, bone: 'hips', mat: M.pouch }, { f: box([0.178, 0.955, -0.02], [0.022, 0.055, 0.04], 0.012), k: 0, bone: 'hips', mat: M.pouch }, { f: box([-0.07, 0.96, -0.142], [0.055, 0.05, 0.026], 0.014), k: 0, bone: 'hips', mat: M.pouch },
    { f: box([-0.188, 0.79, 0.008], [0.017, 0.075, 0.034], 0.009, [0.08, 0, -0.05]), k: 0, bone: 'thighR', mat: M.hard }, { f: box([-0.194, 0.878, -0.012], [0.013, 0.045, 0.017], 0.006, [-0.3, 0, 0]), k: 0, bone: 'thighR', mat: M.grip },
    { f: both(shell(cone([-0.098, 0.86, 0.005], [-0.104, 0.68, 0.01], 0.094, 0.082), 0.007), box([-0.1, 0.765, 0], [0.2, 0.014, 0.2], 0.003)), k: 0, bone: 'thighR', mat: M.strap },
  ],
};
const armD = [0.62, -0.785, 0];
const armband = { mat: M.band, cell: 0.009, lo: [-0.42, 1.2, -0.12], hi: [0.42, 1.45, 0.12], prims: both2({ f: both(shell(cone(J.shL, J.elL, 0.077, 0.067), 0.0075), box(mix(J.shL, J.elL, 0.5), [0.2, 0.024, 0.2], 0.004, [0, 0, 0.667])), bone: 'upperL' }) };
// Mão enluvada, dedos fechados em volta de uma empunhadura
function fist() {
  const w = J.wrL, d = armD, f = [0, 0, 1], s = [0.785, 0.62, 0]; // direção do braço, frente, dorso
  const at = (a, b, c) => [0, 1, 2].map((i) => w[i] + d[i] * a + f[i] * b + s[i] * c);
  const o = [{ f: cone(at(0.02, 0, 0), at(0.075, 0.012, 0.004), 0.031, 0.034), k: 0.02 }, { f: cone(at(0.03, 0.02, 0), at(0.085, 0.03, 0.004), 0.024, 0.024), k: 0.02 }, { f: cone(at(0.03, -0.018, 0), at(0.085, -0.022, 0.002), 0.024, 0.022), k: 0.02 }];
  for (let i = 0; i < 4; i++) { const z = 0.036 - i * 0.021, L = [0.034, 0.038, 0.036, 0.03][i]; const a = at(0.092, z, 0.012), b = at(0.092 + L, z, -0.004), c = at(0.098 + L * 0.55, z, -0.038), e = at(0.075, z, -0.046); o.push({ f: cone(a, b, 0.0125, 0.0115), k: 0.006 }, { f: cone(b, c, 0.0115, 0.0105), k: 0.004 }, { f: cone(c, e, 0.0105, 0.0095), k: 0.004 }); }
  o.push({ f: cone(at(0.035, 0.035, -0.012), at(0.07, 0.058, -0.028), 0.017, 0.0135), k: 0.014 }, { f: cone(at(0.07, 0.058, -0.028), at(0.1, 0.05, -0.044), 0.0135, 0.011), k: 0.006 }, { f: cone(at(-0.022, 0, 0), at(0.012, 0, 0), 0.04, 0.036), k: 0.008, mat: M.strap });
  return o.map((p) => ({ ...p, bone: 'handL' }));
}
const hands = { mat: M.glove, cell: 0.009, lo: [-0.68, 0.8, -0.1], hi: [0.68, 1.08, 0.13], prims: both2(...fist()) };
const boots = {
  mat: M.boot, cell: 0.012, k: 0.022, lo: [-0.2, -0.01, -0.12], hi: [0.2, 0.62, 0.2],
  prims: both2({ f: cone([0.115, 0.21, -0.022], [0.115, 0.09, -0.024], 0.057, 0.05), bone: 'shinL' }, { f: ell([0.116, 0.062, -0.04], [0.046, 0.055, 0.052]), bone: 'footL' }, { f: cone([0.118, 0.07, 0], [0.125, 0.048, 0.11], 0.048, 0.04), bone: 'footL' }, { f: ell([0.127, 0.045, 0.125], [0.05, 0.04, 0.055]), bone: 'footL' },
    { f: box([0.122, 0.013, 0.045], [0.05, 0.013, 0.135], 0.012), k: 0.004, bone: 'footL', mat: M.sole }, ...[0, 1, 2, 3, 4].map((i) => ({ f: cone([0.095, 0.1 + i * 0.026, 0.05 - i * 0.009], [0.142, 0.1 + i * 0.026, 0.05 - i * 0.009], 0.0055), k: 0.003, bone: i > 1 ? 'shinL' : 'footL', mat: M.strap })),
    { f: ell([0.109, 0.505, 0.055], [0.056, 0.076, 0.032]), k: 0, bone: 'shinL', mat: M.hard }, { f: ell([0.109, 0.51, 0.071], [0.036, 0.05, 0.024]), k: 0.006, bone: 'shinL', mat: M.pouch }, { f: both(shell(cone([0.108, 0.56, 0.005], [0.111, 0.44, 0], 0.071, 0.066), 0.005), (x, y, z) => Math.min(Math.abs(y - 0.55), Math.abs(y - 0.455)) - 0.011), k: 0, bone: 'shinL', mat: M.strap }),
};
const pocketL = { cell: 0.0095, lo: [-0.23, 0.6, -0.1], hi: [0.23, 0.83, 0.1], prims: pocket, disp: (x, y, z) => -0.003 * (noise(x * 30, y * 30, z * 30) - 0.5) };
const soldier = build([jacket, pants, pocketL, head, helmet, vest, armband, hands, boots], bones);
// Versão leve para quem está longe
const far = (l, c) => ({ ...l, cell: c });
const soldierFar = build([far(jacket, 0.03), far(pants, 0.03), far(head, 0.022), far(helmet, 0.0165), far(vest, 0.021), far(hands, 0.02), far(boots, 0.023)], bones);

// ── Mãos em primeira pessoa, em volta do punho (origem da arma, cano em -Z) ──
function finger(pts, r, extra = {}) { const o = []; for (let i = 0; i < pts.length - 1; i++) { const a = r * (1 - i * 0.07); o.push({ f: cone(pts[i], pts[i + 1], a, a * 0.94), k: i ? 0.0035 : 0.01, ...extra }); if (i) o.push({ f: ell(pts[i], [a * 1.06, a * 1.06, a * 1.06]), k: 0.004, ...extra }); } return o; }
function hand(wrist, elbow, knuckles, thumb, palm) {
  const p = [];
  knuckles.forEach((f, i) => { p.push({ f: cone(wrist.map((v, a) => v + (f[0][a] - v) * 0.16), f[0], 0.0165, 0.0128), k: 0.017 }); p.push(...finger(f, [0.0102, 0.0106, 0.0102, 0.0092][i])); });
  p.push(...finger(thumb, 0.0135)); p.push({ f: ell(palm[0], palm[1]), k: 0.016 });
  const dir = elbow.map((v, i) => v - wrist[i]), L = Math.hypot(...dir), u = dir.map((v) => v / L), q = (t) => wrist.map((v, i) => v + u[i] * t);
  p.push({ f: cone(wrist, q(0.05), 0.0265, 0.029), k: 0.014 });
  const seam = (x, y, z) => -0.0009 * (noise(x * 160, y * 160, z * 160) - 0.5) - 0.0016 * (fold(noise(x * 45, y * 45, z * 45)) ** 3 - 0.2);
  const lo = [0, 1, 2].map((a) => Math.min(...[wrist, q(0.05), ...knuckles.flat(), ...thumb].map((v) => v[a])) - 0.04), hi = [0, 1, 2].map((a) => Math.max(...[wrist, q(0.05), ...knuckles.flat(), ...thumb].map((v) => v[a])) + 0.04);
  const layers = [{ mat: M.glove, cell: 0.0031, lo, hi, prims: p, disp: seam, ao: 0.022 }];
  // Proteção rígida nos nós dos dedos e fita do pulso
  const hard = knuckles.map((f) => { const mid = f[0].map((v, a) => v + (palm[2][a]) * 0.0065); return { f: ell(mid, [0.0105, 0.0105, 0.0105]), k: 0.005, mat: M.hard }; });
  knuckles.forEach((f) => { const m = f[0].map((v, a) => v + (f[1][a] - v) * 0.5 + palm[2][a] * 0.0055); hard.push({ f: ell(m, [0.0085, 0.0085, 0.0085]), k: 0.002, mat: M.pouch }); });
  layers.push({ cell: 0.0031, lo, hi, prims: hard, ao: 0.015 });
  const tapeF = shell(cone(q(0.012), q(0.034), 0.0305, 0.0315), 0.0024), perp = (x, y, z) => Math.abs((x - wrist[0]) * u[0] + (y - wrist[1]) * u[1] + (z - wrist[2]) * u[2] - 0.023) - 0.011;
  layers.push({ mat: M.strap, cell: 0.0032, lo, hi, prims: [{ f: both(tapeF, perp, 0.002) }], ao: 0.015 });
  const s0 = q(0.052), s1 = q(L), slo = [0, 1, 2].map((a) => Math.min(s0[a], s1[a]) - 0.08), shi = [0, 1, 2].map((a) => Math.max(s0[a], s1[a]) + 0.08);
  layers.push({ mat: M.jacket, cell: 0.0062, k: 0.012, lo: slo, hi: shi, ao: 0.03, prims: [{ f: cone(s0, s1, 0.036, 0.056) }, { f: cone(q(0.052), q(0.066), 0.0385, 0.0385), k: 0.004 }], disp: (x, y, z) => { const t = (x - wrist[0]) * u[0] + (y - wrist[1]) * u[1] + (z - wrist[2]) * u[2]; return -0.0065 * (fold(noise(x * 16 + 5, t * 46 + noise(x * 24, y * 24, z * 24) * 3, y * 16)) ** 2 - 0.3) * Math.min(1, Math.max(0, (t - 0.06) * 14)); } });
  return build(layers);
}
const n3 = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const direita = hand([0.014, -0.062, 0.112], [0.1, -0.23, 0.46],
  [[[0.031, -0.008, 0.022], [0.031, -0.004, -0.024], [0.016, -0.005, -0.046], [-0.002, -0.007, -0.046]], [[0.036, -0.03, 0.018], [0.034, -0.032, -0.022], [0.006, -0.034, -0.037], [-0.02, -0.034, -0.024], [-0.026, -0.034, -0.008]], [[0.036, -0.051, 0.024], [0.034, -0.053, -0.014], [0.006, -0.055, -0.029], [-0.02, -0.055, -0.016], [-0.026, -0.055, 0]], [[0.032, -0.07, 0.033], [0.031, -0.073, 0], [0.006, -0.075, -0.014], [-0.017, -0.075, -0.004], [-0.022, -0.075, 0.01]]],
  [[0.004, -0.03, 0.082], [-0.018, -0.008, 0.055], [-0.031, 0.004, 0.018], [-0.031, 0.006, -0.008]], [[0.016, -0.045, 0.066], [0.021, 0.034, 0.03], n3([1, 0.25, 0])]);
const apoio = hand([-0.034, -0.052, 0.092], [-0.2, -0.25, 0.4],
  [[[0.012, -0.024, -0.036], [0.038, -0.012, -0.043], [0.044, 0.014, -0.042], [0.034, 0.032, -0.04]], [[0.013, -0.027, -0.013], [0.041, -0.014, -0.017], [0.047, 0.015, -0.017], [0.036, 0.035, -0.016]], [[0.011, -0.028, 0.01], [0.04, -0.015, 0.009], [0.046, 0.013, 0.008], [0.036, 0.032, 0.008]], [[0.006, -0.028, 0.032], [0.034, -0.018, 0.034], [0.042, 0.005, 0.033], [0.035, 0.022, 0.032]]],
  [[-0.028, -0.036, 0.042], [-0.041, -0.012, 0.008], [-0.04, 0.012, -0.022], [-0.034, 0.024, -0.042]], [[-0.012, -0.032, 0.03], [0.03, 0.018, 0.042], n3([0.1, -1, 0])]);
const pistola = hand([-0.05, -0.085, 0.092], [-0.21, -0.25, 0.42],
  [[[-0.046, -0.026, 0.004], [-0.03, -0.028, -0.04], [0.004, -0.031, -0.055], [0.032, -0.031, -0.042]], [[-0.049, -0.047, 0.008], [-0.031, -0.05, -0.034], [0.004, -0.052, -0.048], [0.034, -0.052, -0.034]], [[-0.048, -0.067, 0.014], [-0.03, -0.071, -0.025], [0.004, -0.073, -0.038], [0.032, -0.073, -0.024]], [[-0.044, -0.085, 0.024], [-0.028, -0.09, -0.01], [0.002, -0.092, -0.022], [0.026, -0.091, -0.01]]],
  [[-0.036, -0.045, 0.064], [-0.044, -0.014, 0.034], [-0.041, 0, -0.004], [-0.038, 0.004, -0.032]], [[-0.043, -0.055, 0.045], [0.018, 0.034, 0.03], n3([-1, 0, 0])]);

for (const [n, m] of Object.entries({ soldier, soldierFar, direita, apoio, pistola })) console.log(n, m.pos.length / 3, 'vértices', m.idx.length / 3, 'triângulos');
const S = pack({ soldier, soldierFar }), H = pack({ direita, apoio, pistola });
writeFileSync(new URL('../src/assets/malhas/combatente.bin', import.meta.url), gzipSync(S, { level: 9 }));
writeFileSync(new URL('../src/assets/malhas/maos.bin', import.meta.url), gzipSync(H, { level: 9 }));
console.log('KB', (S.length / 1024) | 0, (H.length / 1024) | 0);
