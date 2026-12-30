import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Boneco } from '../../animation/boneco.js';
import { noBlur } from '../../assets/malha.js';
import { FORMAS, curve } from './formas.js';
import { Espelhos } from './espelhos.js';
import { Painel } from './motoModel.js';
import { tone } from './rodas.js';

// ─────────────────────────────────────────────────────────────
//  INTERIOR: painel, volante, bancos, colunas e quem dirige. Nasce das medidas de formas.js,
//  então cada carro ganha uma cabine do tamanho dele. x positivo é o lado do motorista.
// ─────────────────────────────────────────────────────────────
const V3 = THREE.Vector3, { abs, sin, cos, exp, max, min, PI } = Math, sst = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const PRETO = '#232428', CINZA = '#26282c', COURO = '#1b1c1f', PIANO = '#0a0b0d', METAL = '#a9adb2', TETO = '#85878b';

// Superfície lisa a partir de uma função (u, v) → ponto
function pele(nu, nv, f, vira) {
  const p = [], q = new V3(), I = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { f(i / nu, j / nv, q); p.push(q.x, q.y, q.z); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; vira ? I.push(a, a + 1, b, b, a + 1, b + 1) : I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// Vira a superfície inteira se a normal de amostra não apontar para onde deve
const aponta = (g, i, x, y, z) => { const n = g.attributes.normal; if (n.getX(i) * x + n.getY(i) * y + n.getZ(i) * z < 0) { const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const t = I[k]; I[k] = I[k + 1]; I[k + 1] = t; } g.computeVertexNormals(); } return g; };
const liga = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)), false, 'centripetal'); return (t, o) => c.getPoint(t, o); };
// Barra de seção oval ao longo de uma curva
function barra(pts, larg, alt, n = 14, m = 12, cima = [0, 1, 0]) {
  const c = liga(pts), P = new V3(), A = new V3(), B = new V3(), U = new V3(...cima), S = new V3(), N = new V3(); const L = (v, t) => (typeof v === 'function' ? v(t) : v);
  const g = pele(n, m, (u, v, o) => { c(u, P); c(min(1, u + 0.01), A); c(max(0, u - 0.01), B); A.sub(B).normalize(); S.crossVectors(U, A).normalize(); N.crossVectors(A, S); const a = v * PI * 2, k = 0.7, x = Math.sign(cos(a)) * abs(cos(a)) ** k, y = Math.sign(sin(a)) * abs(sin(a)) ** k; o.copy(P).addScaledVector(S, x * L(larg, u)).addScaledVector(N, y * L(alt, u)); });
  const i = (n >> 1) * (m + 1) + 1, p = g.attributes.position, j = (n >> 1) * (m + 1) + 1 + (m >> 1); return aponta(g, i, p.getX(i) - p.getX(j), p.getY(i) - p.getY(j), p.getZ(i) - p.getZ(j));
}
const caixa = (w, h, d, r, x, y, z, rx = 0, ry = 0, rz = 0) => new RoundedBoxGeometry(w, h, d, 3, r).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);

let mat = null;
function material() {
  if (mat) return mat; mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm;varying vec2 vRm;varying vec3 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm=rm;vI=position;');
    // Grão de couro e plástico, que some de longe
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRm;varying vec3 vI;float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}')
      .replace('#include <roughnessmap_fragment>', 'float gr=h3(floor(vI*700.));float roughnessFactor=vRm.x;if(vRm.x>.5){diffuseColor.rgb*=.86+.28*gr;roughnessFactor*=.92+.12*gr;}').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRm.y;').replace('#include <aomap_fragment>', 'reflectedLight.directSpecular*=vRm.x>.5?.05:.2;if(vRm.x>.5&&vRm.y<.5)reflectedLight.indirectSpecular*=.2;');
  }; return noBlur(mat);
}

export function medidas(spec) {
  const c = FORMAS[spec.id], T = curve(c.teto, c.sg), A = curve(c.topo, c.st), W = curve(c.cab.w, 0.1), P = curve(c.planta, 0.1); let z0 = 0.4, zt = 0; while (z0 < 1.4 && T(z0) > A(z0)) z0 += 0.005; const topo = T(-0.15); while (zt < 0.95 && T(zt) > topo - 0.075) zt += 0.005;
  const olho = [0.36, c.picape ? min(topo - 0.265, A(z0 + 0.12) + 0.285) : topo - 0.205, zt - (c.picape ? 0.3 : 0.27)], yb = min(A(z0 + 0.12), olho[1] - 0.225), W2 = (z, y) => W(z) - max(0, y - c.cab.y) * c.cab.tumble;
  return { c, T, A, piso: c.piso || 0, fim: c.fim, W: W2, P, z0, zt, topo, olho, yb, volante: { x: 0.36, y: olho[1] - max(0.375, (olho[1] - yb + 0.102) * 0.855 + 0.07), z: olho[2] + 0.47, r: 0.178, inc: 0.42 } };
}

function cabine(D, acento) {
  const S = [], add = (g, c = PRETO, r = 0.72, m = 0) => S.push(tone(g, c, r, m)), { T, W, P, z0, zt, yb, olho: [ex, ey, ez], volante: Q, piso, fim } = D, zd = ez + 0.62, faceY = yb - 0.02, L = 0.735;
  // Painel: sai do vidro, faz a quina e desce até os pés. A cúpula cobre os instrumentos
  const perfil = liga([...(fim ? [[0, yb - 0.022, z0 + 0.24]] : []), [0, yb - 0.004, z0 + 0.02], [0, yb + 0.006, z0 - 0.18], [0, yb + 0.004, zd + 0.09], [0, yb - 0.018, zd + 0.01], [0, yb - 0.06, zd - 0.012], [0, yb - 0.13, zd + 0.02], [0, yb - 0.25, zd + 0.05], [0, yb - 0.36, zd + 0.12], [0, yb - 0.52, zd + 0.26]]);
  const cup = (x) => exp(-(((x - ex) / 0.2) ** 4)), dash = (x, v, o) => { perfil(v, o); const s = abs(x) / L, fr = sst(0.55, 0, v); o.x = x; o.z -= 0.34 * s ** 2.4 * fr + 0.05 * s ** 4; const b = exp(-(((v - 0.36) / 0.13) ** 2)); o.y += cup(x) * 0.055 * b; o.z -= cup(x) * 0.075 * exp(-(((v - 0.45) / 0.1) ** 2)); return o; };
  add(pele(64, 46, (u, v, o) => dash((u * 2 - 1) * (L + 0.02), v, o)), PRETO, 0.8);
  // Costura na cor do carro e friso de metal de porta a porta
  const q = new V3(), fio = (v, dy, dz, w, h, c, r, m, a = -L + 0.02, b = L - 0.02) => add(barra(Array.from({ length: 17 }, (_, i) => { dash(a + ((b - a) * i) / 16, v, q); return [q.x, q.y + dy, q.z + dz]; }), w, h, 60, 8), c, r, m);
  fio(0.385, 0.002, -0.001, 0.0016, 0.0012, acento, 0.6, 0); fio(0.66, 0, -0.006, 0.006, 0.004, METAL, 0.28, 0.9, -L + 0.02, 0.12); fio(0.66, 0, -0.006, 0.006, 0.004, METAL, 0.28, 0.9, 0.6, L - 0.02);
  // Moldura do painel digital e da tela central
  const inc = 0.42, yc = yb - 0.102, zc = zd - 0.075; add(caixa(0.335, 0.15, 0.03, 0.012, ex, yc, zc + 0.022, inc), PIANO, 0.2); add(barra([[ex - 0.19, yc + 0.03, zc - 0.01], [ex - 0.17, yc + 0.095, zc + 0.01], [ex, yc + 0.108, zc + 0.002], [ex + 0.17, yc + 0.095, zc + 0.01], [ex + 0.19, yc + 0.03, zc - 0.01]], 0.03, 0.009, 30, 12, [0, 0, -1]), PRETO, 0.82);
  add(caixa(0.275, 0.168, 0.016, 0.008, -0.02, yb - 0.035, zd - 0.02, 0.2, 0.12), PIANO, 0.16);
  // Saídas de ar com aletas
  for (const [x, w] of [[-0.62, 0.075], [-0.11, 0.05], [0.07, 0.05], [0.635, 0.06]]) { dash(x, 0.62, q); const y = yb - 0.17, z = q.z - 0.004, cx = abs(x) < 0.3 ? x : x; add(caixa(w * 2 + 0.012, 0.052, 0.02, 0.008, cx, y, z, 0.1), METAL, 0.3, 0.85); add(caixa(w * 2, 0.042, 0.024, 0.006, cx, y, z - 0.001, 0.1), '#060607', 0.6); for (const k of [-1, 0, 1]) add(caixa(w * 2 - 0.008, 0.0025, 0.014, 0.001, cx, y + k * 0.011, z - 0.009, 0.3), '#2a2c30', 0.4); }
  // Botões do ar, console, alavanca e freio de mão
  for (let i = 0; i < 7; i++) add(caixa(0.024, 0.016, 0.012, 0.004, -0.11 + i * 0.03, yb - 0.235, zd + 0.034, 0.25), i === 3 ? '#8a1015' : CINZA, 0.4); for (const x of [-0.16, 0.12]) add(new THREE.CylinderGeometry(0.02, 0.022, 0.024, 24).rotateX(PI / 2).translate(x, yb - 0.235, zd + 0.03), METAL, 0.25, 0.9);
  const con = 0.52 + piso; add(pele(24, 20, (u, v, o) => { const z = zd + 0.16 - u * 1.0, a = (v - 0.5) * PI, w = 0.125; o.set(Math.sign(sin(a)) * abs(sin(a)) ** 0.35 * w - 0.01, con - 0.32 + 0.32 * max(0, cos(a)) ** 0.22 + 0.12 * sst(0.3, 0, u), z); }), PRETO, 0.75);
  const za = ez + 0.32; add(caixa(0.15, 0.012, 0.3, 0.005, -0.01, con + 0.002, za), PIANO, 0.18); add(new THREE.ConeGeometry(0.042, 0.075, 20, 1, true).translate(0.01, con + 0.04, za + 0.05), COURO, 0.85); add(barra([[0.01, con + 0.05, za + 0.05], [0.012, con + 0.12, za + 0.035]], 0.007, 0.007, 4, 10, [0, 0, 1]), METAL, 0.2, 1); add(new THREE.SphereGeometry(0.026, 24, 16).scale(1, 1.15, 1).translate(0.013, con + 0.145, za + 0.03), COURO, 0.5); add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.004, 20).translate(0.013, con + 0.174, za + 0.03), METAL, 0.2, 1);
  add(barra([[-0.075, con + 0.01, za - 0.24], [-0.075, con + 0.05, za - 0.1], [-0.075, con + 0.085, za + 0.01]], (t) => 0.012 + 0.006 * t, (t) => 0.012 + 0.005 * t, 12, 12), COURO, 0.6); add(new THREE.SphereGeometry(0.012, 14, 10).translate(-0.075, con + 0.087, za + 0.022), METAL, 0.2, 1);
  add(caixa(0.2, 0.09, 0.3, 0.03, -0.01, con + 0.03, ez - 0.12), COURO, 0.7);
  for (const s of [1, -1]) { // portas, colunas e trilhos do teto
    const X = (z) => min(P(z) - 0.075, W(z, yb) + 0.02), zf = zd + 0.3, zr = fim ? fim + 0.1 : -0.62;
    add(pele(30, 26, (u, v, o) => { const z = zf + (zr - zf) * u, y = 0.28 + piso + (yb - 0.295 - piso) * v, rec = 0.035 * exp(-(((v - 0.42) / 0.16) ** 2)) - 0.03 * sst(0.72, 0.98, v) - 0.05 * exp(-(((v - 0.68) / 0.09) ** 2)) * sst(0.02, 0.2, u) * sst(1, 0.8, u); o.set(s * (X(z) + rec), y, z); }, s > 0), CINZA, 0.78);
    add(barra([[s * (X(zf - 0.1) - 0.035), yb - 0.012, zf - 0.06], [s * (X(0) - 0.035), yb - 0.006, 0], [s * (X(zr) - 0.035), yb - 0.004, zr]], 0.04, 0.014, 18, 12), PRETO, 0.8); add(barra([[s * (X(0.3) - 0.055), yb - 0.17, 0.34], [s * (X(0) - 0.06), yb - 0.175, 0], [s * (X(-0.3) - 0.055), yb - 0.17, -0.34]], 0.045, 0.022, 16, 12), COURO, 0.7);
    add(barra([[s * (X(0.3) - 0.034), yb - 0.075, 0.36], [s * (X(0.1) - 0.034), yb - 0.085, 0.06]], 0.002, 0.0035, 8, 8), acento, 0.5, 0.1); add(barra([[s * (X(0.35) - 0.03), yb - 0.09, 0.42], [s * (X(0.3) - 0.055), yb - 0.09, 0.36], [s * (X(0.25) - 0.03), yb - 0.09, 0.29]], 0.005, 0.009, 10, 8), METAL, 0.22, 0.95); add(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 28).rotateZ(PI / 2).translate(s * (X(0.4) - 0.002), 0.42 + piso, 0.42), '#0c0d0e', 0.5);
    const yr = (z) => T(z) - 0.06, xr = (z) => W(z, yr(z)) - 0.02, zp = z0 - 0.3;
    add(barra([[s * (W(zp, yb) + 0.02), yb - 0.05, zp + 0.09], [s * (W((zp + zt) / 2, (yb + yr(zt)) / 2) - 0.012), (yb + yr(zt)) / 2 + 0.03, (zp + zt) / 2 - 0.0], ...[-0.04, -0.22, -0.55, -0.95, -1.3].filter((d) => !fim || zt + d > fim + 0.18).map((d) => [s * xr(zt + d), yr(zt + d) + 0.006, zt + d])], 0.031, 0.027, 60, 14, [s, 0, 0]), TETO, 0.85); const zb = ez - 0.42; add(barra([[s * xr(zb), yr(zb), zb], [s * (W(zb, 1.1) - 0.02), (yr(zb) + yb) / 2, zb - 0.03], [s * (X(zb) - 0.02), yb - 0.06, zb - 0.05]], 0.05, 0.028, 14, 12, [0, 0, 1]), TETO, 0.85);
    add(barra([...(fim ? [[s * xr(fim + 0.14), yr(fim + 0.2), fim + 0.13], [s * (W(fim + 0.1, (yb + yr(fim + 0.2)) / 2) - 0.03), (yr(fim + 0.2) + yb) / 2, fim + 0.09], [s * (W(fim + 0.1, yb) - 0.03), yb - 0.05, fim + 0.07]] : [[s * xr(-1.0), yr(-1.0), -1.0], [s * (W(-1.35, 1.05) - 0.02), (yr(-1.0) + yb) / 2, -1.36], [s * (W(-1.6, yb) - 0.02), yb - 0.05, -1.65]])], 0.09, 0.03, 14, 12, [s, 0, 0]), TETO, 0.85);
    // Bancos: assento, encosto com abas e encosto de cabeça
    const x = s * ex, zs = ez + 0.12, ys = ey - 0.79, B = ez - 0.13; if (s < 0) { add(caixa(0.36, 0.13, 0.5, 0.05, x, ys + 0.02, zs + 0.06, -0.12), COURO, 0.66); for (const k of [1, -1]) add(caixa(0.085, 0.13, 0.46, 0.04, x + k * 0.2, ys + 0.065, zs + 0.05, -0.12), COURO, 0.66); }
    for (const k of [1, -1]) add(caixa(0.1, 0.5, 0.15, 0.045, x + k * 0.195, ys + 0.36, B - 0.02 - (s > 0 ? 0.1 : 0), -0.2, k * -0.25), COURO, 0.66); add(caixa(0.36, 0.6, 0.11, 0.05, x, ys + 0.38, B - 0.07 - (s > 0 ? 0.08 : 0), -0.2), COURO, 0.66); add(caixa(0.27, 0.17, 0.09, 0.04, x, ys + 0.76, B - 0.16 - (s > 0 ? 0.08 : 0), -0.14), COURO, 0.66); if (s < 0) for (const k of [-0.07, 0.07]) add(caixa(0.012, 0.5, 0.012, 0.004, x + k, ys + 0.4, B - 0.012, -0.2), acento, 0.55);
  }
  add(aponta(pele(16, 24, (u, v, o) => { const z = zt + 0.05 - v * (fim ? zt - fim - 0.08 : 1.45), w = W(z, T(z) - 0.06) - 0.01, x = (u * 2 - 1) * w; o.set(x, T(z) - 0.035 - 0.03 * (x / w) ** 4, z); }), 200, 0, -1, 0), TETO, 0.95); add(barra([-1, -0.5, 0, 0.5, 1].map((k) => [k * (W(zt, T(zt)) - 0.04), T(zt) - 0.03 - 0.02 * k * k, zt + 0.03 - 0.05 * k * k]), 0.03, 0.014, 20, 10), TETO, 0.85);
  add(caixa(0.045, 0.03, 0.09, 0.012, 0, T(zt) - 0.035, zt - 0.03), PRETO, 0.5); add(barra([[0, T(zt) - 0.03, zt + 0.02], [0, T(zt) - 0.075, zt + 0.045]], 0.006, 0.006, 4, 8, [0, 0, 1]), PRETO, 0.5); add(caixa(0.25, 0.062, 0.022, 0.011, 0.0, T(zt) - 0.095, zt + 0.045, -0.1, 0.2), PIANO, 0.3);
  if (fim) { add(caixa(1.35, 0.62, 0.14, 0.05, 0, yb - 0.16, fim + 0.2, -0.12), COURO, 0.7); add(caixa(1.7, yb - 0.1 - piso, 0.03, 0.01, 0, (yb + 0.1 + piso) / 2 + 0.05, fim + 0.09), PRETO, 0.95); }
  else { add(pele(8, 8, (u, v, o) => o.set((u * 2 - 1) * 0.66, yb - 0.06 - 0.02 * v, -1.0 - v * 0.75)), PRETO, 0.95); add(caixa(1.2, 0.5, 0.14, 0.05, 0, yb - 0.24, -1.0, -0.2), COURO, 0.7); } add(pele(4, 4, (u, v, o) => o.set((u * 2 - 1) * 0.8, 0.26 + piso, (fim ? 1.6 : 1.1) - v * (fim ? 1.6 - fim : 2.2))), '#0b0b0c', 1); add(caixa(1.9, 0.75, 0.02, 0.005, 0, yb - 0.42, zd + 0.34), '#0b0b0c', 1);
  const g = mergeGeometries(S), p = g.attributes.position, N = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < yb ? 0.42 + 0.58 * sst(0.3 + piso, yb - 0.03, y) : y > yb + 0.12 ? 1 - 0.88 * min(1, max(0, N.getY(i) * 1.6)) : 1; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g;
}
function volante(Q, acento) {
  const S = [], add = (g, c = COURO, r = 0.6, m = 0) => S.push(tone(g, c, r, m)), r = Q.r, R = (a) => r * (sin(a) < -0.72 ? -0.72 / sin(a) * 0.86 + 0.14 : 1) ;
  add(pele(90, 14, (u, v, o) => { const a = u * PI * 2, b = v * PI * 2, k = R(a), e = 0.0148 + 0.0035 * (exp(-((sin(a) / 0.45) ** 2))); o.set(cos(a) * (k + cos(b) * e), sin(a) * (k + cos(b) * e), sin(b) * e * 1.12); }));
  for (const a of [0.12, PI - 0.12]) add(barra([[cos(a) * 0.045, -0.004, 0.012], [cos(a) * 0.1, sin(a) * 0.07 - 0.006, 0.004], [cos(a) * r * 0.985, sin(a) * r * 0.9, 0]], (t) => 0.02 - 0.004 * t, 0.007, 12, 10, [0, 0, 1]), CINZA, 0.45); add(barra([[0, -0.03, 0.012], [0, -r * 0.8, 0.002]], (t) => 0.024 - 0.006 * t, 0.007, 8, 10, [0, 0, 1]), METAL, 0.3, 0.85);
  add(new THREE.SphereGeometry(0.056, 32, 20).scale(0.95, 0.8, 0.38).translate(0, 0, 0.006), COURO, 0.6); for (const s of [1, -1]) { add(caixa(0.03, 0.036, 0.008, 0.004, s * 0.093, 0.004, -0.006), PIANO, 0.25); add(caixa(0.02, 0.0022, 0.003, 0.001, s * 0.093, 0.004, -0.0112), METAL, 0.3, 0.8); add(barra([[s * 0.1, 0.03, 0.035], [s * 0.135, 0.075, 0.03]], 0.014, 0.0025, 4, 8, [0, 0, 1]), METAL, 0.3, 0.9); }
  add(pele(8, 10, (u, v, o) => { const a = PI / 2 + (u - 0.5) * 0.13, b = v * PI * 2, e = 0.0156; o.set(cos(a) * (r + cos(b) * e), sin(a) * (r + cos(b) * e), sin(b) * e * 1.12); }), acento, 0.55); return mergeGeometries(S);
}
function emblema() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 64); g.scale(60, 60); g.fillStyle = '#17323a'; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.strokeStyle = '#e4e8ea'; g.lineWidth = 0.12; g.beginPath(); g.arc(0, 0, 0.9, 0, 7); g.stroke(); g.lineWidth = 0.19; g.lineCap = 'round'; for (const h of [-0.24, 0.24]) { g.beginPath(); g.moveTo(-0.55, h + 0.08); g.bezierCurveTo(-0.28, h - 0.36, -0.12, h + 0.36, 0.1, h); g.bezierCurveTo(0.25, h - 0.25, 0.4, h - 0.1, 0.55, h - 0.02); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export class Interior {
  /** mapa: canvas do minimapa, que aparece ao vivo na tela central */
  constructor(spec, cor, look, mapa) {
    const D = (this.D = medidas(spec)), k = new THREE.Color(cor), h = { h: 0, s: 0, l: 0 }; k.getHSL(h); const ac = h.s < 0.18 ? '#b8141a' : '#' + k.setHSL(h.h, min(0.85, h.s), min(0.5, max(0.32, h.l))).getHexString(), M = material(), Q = D.volante; this.raiz = new THREE.Group(); this.lixo = [];
    const poe = (g, m, pai = this.raiz) => { const o = new THREE.Mesh(g, m); pai.add(o); this.lixo.push(g); return o; }; poe(cabine(D, ac), M);
    this.painel = new Painel(true); this.tMapa = new THREE.CanvasTexture(mapa); this.tMapa.colorSpace = THREE.SRGBColorSpace; const zd = D.olho[2] + 0.62, tela = (t, w, hh, x, y, z, rx, ry, f = 1.25) => { const m = noBlur(new THREE.MeshBasicMaterial({ map: t })); m.color.setScalar(f); const o = poe(new THREE.PlaneGeometry(w, hh).rotateY(PI), m); o.rotation.set(rx, ry, 0, 'YXZ'); o.position.set(x, y, z); this.lixo.push(m); return o; };
    this.painel.t.flipY = true; tela(this.painel.t, 0.225, 0.1325, D.olho[0], D.yb - 0.102 + 0.003, zd - 0.075 + 0.005, 0.42, 0, 1.4);
    this.tMapa.repeat.set(1, 0.6); this.tMapa.offset.set(0, 0.2); tela(this.tMapa, 0.252, 0.148, -0.0205, D.yb - 0.0335, zd - 0.0292, 0.2, 0.12, 0.85);
    this.vol = new THREE.Group(); const eixo = new THREE.Group(); eixo.position.set(Q.x, Q.y, Q.z); eixo.rotation.x = Q.inc; eixo.add(this.vol); this.raiz.add(eixo); poe(volante(Q, ac), M, this.vol); this.tE = emblema(); const e = noBlur(new THREE.MeshStandardMaterial({ map: this.tE, transparent: true, roughness: 0.3, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 })), d = poe(new THREE.CircleGeometry(0.0225, 32).rotateY(PI), e, this.vol); d.position.z = -0.0185; this.lixo.push(e, this.tE, this.tMapa, this.painel.t); poe(barra([[Q.x, Q.y, Q.z + 0.02], [Q.x, Q.y - 0.12, Q.z + 0.3]], 0.03, 0.03, 4, 14, [0, 0, 1]), M);
    this.esp = new Espelhos('', this.raiz, { interno: { w: 0.117, h: 0.0235, p: [0.002, D.T(D.zt) - 0.0952, D.zt + 0.0325], giro: [-0.1, 0.2, 0] } });
    // Quem dirige: a cabeça some e o corpo se ajusta até os olhos baterem com a câmera
    const b = (this.b = new Boneco({ ...look, cabelo: 'raspado', cabeca: 'nada', oculos: false }, 'perto')); b.perto.castShadow = b.perto.receiveShadow = false; this.raiz.add(b.root); const K = b.root.scale.x, o = new V3(), p = new V3(); b.root.position.set(D.olho[0], 0, 0);
    this.s = { modo: 'dirige', assento: (D.olho[1] - 0.8) / K, dir: 0, volante: { x: 0, y: 1, z: 0.4, r: (Q.r - 0.004) / K } };
    for (let i = 0; i < 3; i++) { p.set(Q.x, Q.y, Q.z).sub(b.root.position).divideScalar(K); Object.assign(this.s.volante, { x: p.x, y: p.y, z: p.z }); b.update(0.5, this.s); b.root.updateWorldMatrix(false, true); b.bones.olhoL.getWorldPosition(o); b.root.parent.updateWorldMatrix(true, false); b.root.parent.worldToLocal(o); b.root.position.y += D.olho[1] - o.y; b.root.position.z += D.olho[2] - 0.07 - o.z; }
    this.conta = 0; b.bones.head.scale.setScalar(0.001);
  }
  // Olhando para trás, o corpo de quem dirige sai da frente
  atras(s) { this.b.root.visible = !s; }
  update(dt, { v, marcha, giro, dir }) { const a = max(-2, min(2, dir * 3.1)); this.ang = this.ang === undefined ? a : this.ang + (a - this.ang) * (1 - exp(-14 * dt)); this.vol.rotation.z = -this.ang; this.s.dir = -this.ang / 1.6; this.b.update(dt, this.s); this.painel.mostra(v, marcha, giro); if ((this.conta += dt) > 0.1) { this.conta = 0; this.tMapa.needsUpdate = true; } }
  dispose() { this.b.dispose(); this.esp.dispose(); this.raiz.removeFromParent(); for (const g of this.lixo) g.dispose(); }
}
export const soltarInterior = () => { mat?.dispose(); mat = null; };
