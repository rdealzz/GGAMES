import * as THREE from 'three';
import { clamp, fbm, lerp, noise, smoothstep } from '../../shared/util.js';

// Planta do litoral: relevo, ruas e o que fica em cada lugar. +z é o mar, -z é a serra.
export const SIZE = 2560, N = 640, STEP = SIZE / N, HALF = SIZE / 2;
export const RECUO = 88; // da água até o meio da avenida da orla
const gauss = (v) => Math.exp(-v * v);
export const costa = (x) => 700 + 45 * Math.sin(x / 330 + 0.6) + 14 * Math.sin(x / 140 + 2) + 170 * gauss((x - 1160) / 105) + 120 * gauss((x + 1170) / 100);
export const inland = (x, z) => costa(x) - z; // metros a partir da água
export const orlaZ = (x) => costa(x) - RECUO;

// Ruas do bairro
export const RX = [-564, -470, -376, -282, -188, -94, 0, 94, 188, 282, 376, 470, 564], RZ = [70, 160, 250, 340, 430, 520];
export const AVENIDAS = [-188, 188], BRZ = -60;
const meia = (x) => (AVENIDAS.includes(x) ? 6.6 : 4.6);
const pedra = (x, z, cx, cz, rx, rz, h, p) => { const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2; return d >= 1 ? 0 : h * (1 - d) ** p; };

export function rawHeight(x, z) {
  const s = inland(x, z);
  let y = s < 0 ? Math.max(-14, s * 0.055) : Math.min(s, 70) * 0.045 + clamp(s - 70, 0, 900) * 0.008;
  if (s > 0) {
    const ax = Math.abs(x);
    if (ax > 580 && s > 100) y += smoothstep(585, 735, ax) * smoothstep(110, 290, s) * (0.12 + 0.88 * smoothstep(-20, 130, z)) * (6 + 66 * fbm(x / 210 + 3, z / 210 + 8, 4) ** 1.5);
    if (s > 790) y += smoothstep(800, 1320, s) * (30 + 235 * fbm(x / 340 + 1.7, z / 340 + 4.2, 5) ** 1.5);
    if (s < 72) y += 0.25 * smoothstep(12, 40, s) * smoothstep(72, 55, s) * (noise(x / 9, z / 9) - 0.3); // montinhos da areia
  }
  // Morros de pedra nas pontas da praia
  const r = pedra(x, z, 1195, 735, 105, 135, 150, 0.42) + pedra(x, z, 1235, 560, 120, 130, 78, 0.5) + pedra(x, z, -1200, 700, 95, 120, 96, 0.45) + pedra(x, z, -1235, 520, 110, 120, 60, 0.55);
  return y + r * (0.93 + 0.14 * noise(x / 24, z / 24));
}
export const pedraEm = (x, z) => pedra(x, z, 1195, 735, 108, 138, 1, 0.4) + pedra(x, z, 1235, 560, 123, 133, 1, 0.4) + pedra(x, z, -1200, 700, 98, 123, 1, 0.4) + pedra(x, z, -1235, 520, 113, 123, 1, 0.4);

const amostra = (pts, fechada, passo = 2) => {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), fechada, 'centripetal');
  c.arcLengthDivisions = 2600;
  const l = c.getSpacedPoints(Math.round(c.getLength() / passo));
  if (fechada) l.pop();
  return l;
};

export class Mapa {
  constructor() {
    this.solids = new Map(); // grade de colisão
    this.soltos = []; // coisas que mudam de lugar (carros parados): { x, z, hw, hd, s, c }
    this.moveis = []; // carros andando: só quem está a pé esbarra neles por aqui
    this.clareiras = []; // [x0, x1, z0, z1]: a mata não nasce aqui
    this.pontos = []; // onde alguém pode sentar ou deitar
    this.ramps = [];
    this.pisos = new Map(); // grade de pisos construídos: lotes, garagens, rampas de entrada
    this.criarRuas();
    this.criarRelevo();
  }

  criarRuas() {
    const orla = [], br = [];
    for (let x = -960; x <= 960; x += 60) orla.push([x, orlaZ(x)]);
    for (let x = 1060; x >= -1060; x -= 106) br.push([x, BRZ]);
    const leste = [[1052, 556], [1100, 440], [1062, 315], [1112, 195], [1160, 80], [1140, -25]];
    const oeste = [[-1140, -25], [-1164, 80], [-1116, 190], [-1060, 300], [-1104, 420], [-1056, 540]];
    // Anel principal: orla, subida leste, BR e descida oeste numa volta só
    this.anel = amostra([...orla, ...leste, ...br, ...oeste], true);
    const A = this.anel, perto = (l, x, z) => l.reduce((m, p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; return d < m[1] ? [i, d] : m; }, [0, 1e12])[0];
    this.perto = perto;
    const c1 = perto(A, 960, orlaZ(960)), c2 = perto(A, 1070, BRZ), c3 = perto(A, -1070, BRZ);
    this.marcos = { c1, c2, c3 };
    const serra = amostra([[640, BRZ], [662, -150], [610, -245], [490, -268], [405, -330], [440, -425], [575, -452], [645, -535], [585, -628], [445, -640], [330, -700], [205, -790], [95, -826], [-10, -790], [-62, -700], [-40, -610], [-125, -548], [-262, -566], [-338, -485], [-262, -395], [-335, -312], [-470, -322], [-566, -250], [-604, -150], [-620, BRZ]]);
    const alto = amostra([[640, orlaZ(640)], [636, 520], [690, 425], [790, 372], [880, 312], [975, 330], [1062, 315]]);
    const morro = amostra([[-640, orlaZ(-640)], [-636, 500], [-704, 425], [-662, 335], [-742, 255], [-690, 160], [-634, 50], [-620, BRZ]]);
    const R = (this.ruas = []);
    const rua = (nome, tipo, half, pts, extra = {}) => { pts.forEach((p) => (p.half ??= half)); R.push({ nome, tipo, half, pts, ...extra }); };
    const f = (a, b) => A.slice(a, b + 1);
    const W = { orla: 8.6, br: 9.8, serra: 5.6 };
    A.forEach((p, i) => { const mix = (k, a, b) => lerp(a, b, smoothstep(-16, 16, i - k)); p.half = i < c1 + 100 ? mix(c1, i < 30 ? mix(0, W.serra, W.orla) : W.orla, W.serra) : i < c2 + 100 ? mix(c2, W.serra, W.br) : i > A.length - 60 ? mix(A.length, W.serra, W.orla) : mix(c3, W.br, W.serra); });
    rua('Avenida da Orla', 14, W.orla, f(0, c1)); rua('Subida do Pontal', 16, W.serra, f(c1, c2)); rua('BR-101', 15, W.br, f(c2, c3)); rua('Descida do Costão', 16, W.serra, [...A.slice(c3), A[0]]);
    rua('Estrada da Serra', 16, W.serra, serra); rua('Alameda do Mirante', 13, 5, alto); rua('Ladeira do Morro', 13, 5, morro);
    rua('Marginal da Indústria', 13, 5, amostra([[430, BRZ], [424, -96], [392, -134], [335, -150], ...[250, 150, 50, -50, -150, -250].map((x) => [x, -150]), [-335, -150], [-392, -134], [-424, -96], [-430, BRZ]]));
    const nomes = ['Rua do Costão', 'Rua das Gaivotas', 'Rua do Farol', 'Rua dos Coqueiros', 'Avenida Beira-Rio', 'Rua do Mercado', 'Rua da Praça', 'Rua das Conchas', 'Avenida do Porto', 'Rua dos Pescadores', 'Rua da Maré', 'Rua do Sol', 'Rua do Pontal'];
    const reta = (x0, z0, x1, z1) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2); return Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(lerp(x0, x1, i / n), 0, lerp(z0, z1, i / n))); };
    RX.forEach((x, i) => rua(nomes[i], 13, meia(x), reta(x, AVENIDAS.includes(x) ? BRZ : RZ[0], x, orlaZ(x)), { bairro: true, av: AVENIDAS.includes(x) }));
    ['Rua da Estação', 'Rua Alta', 'Rua do Coreto', 'Rua da Igreja', 'Rua da Feira', 'Rua do Surfe'].forEach((n, i) => rua(n, 13, 4.6, reta(RX[0], RZ[i], RX.at(-1), RZ[i]), { bairro: true }));
    this.serra = serra;
    // Quadras do bairro, já descontando as ruas
    this.quadras = [];
    for (let j = 0; j < RZ.length; j++) for (let i = 0; i < RX.length - 1; i++) this.quadras.push({ n: i, i: i - 1, j, x0: RX[i] + meia(RX[i]), x1: RX[i + 1] - meia(RX[i + 1]), z0: RZ[j] + 4.6, z1: j < RZ.length - 1 ? RZ[j + 1] - 4.6 : null });
    // Trilha do rali, na areia perto da água
    this.sand = Array.from({ length: 881 }, (_, i) => { const x = -880 + i * 2; return new THREE.Vector3(x, 0, costa(x) - lerp(34 + 9 * Math.sin(x / 47), 51, Math.exp(-(((x + 405) / 46) ** 2)))); }); // contorna a entrada do píer
    this.coast = A;
  }
  naTrilha(x, z, folga = 7) { const p = this.sand[clamp(Math.round((x + 880) / 2), 0, 880)]; return Math.abs(p.z - z) < folga && Math.abs(p.x - x) < 9; }
  fundoQuadra(q, x) { return q.z1 ?? orlaZ(x) - 8.6; }

  criarRelevo() {
    const M = N + 1, H = (this.H = new Float32Array(M * M)), D = (this.D = new Float32Array(M * M).fill(99)), RY = new Float32Array(M * M);
    const suave = (r, fechada, w) => { const y = r.map((p) => rawHeight(p.x, p.z)), n = y.length, ac = [0]; const at = (i) => y[fechada ? ((i % n) + n) % n : clamp(i, 0, n - 1)]; for (let i = -w; i < n + w + 1; i++) ac.push(ac.at(-1) + at(i)); return y.map((_, i) => (ac[i + 2 * w + 1] - ac[i]) / (2 * w + 1)); };
    // Limita a rampa de cada trecho: média entre o envelope de cima e o de baixo
    const rampa = (y, g, fechada) => {
      const n = y.length, L = [...y], U = [...y], G = typeof g === 'function' ? g : () => g, voltas = fechada ? 2 : 1;
      for (let k = 1; k < n * voltas; k++) { const i = k % n, a = (i - 1 + n) % n, q = G(i) * 2; if (i || fechada) { L[i] = Math.min(L[i], L[a] + q); U[i] = Math.max(U[i], U[a] - q); } }
      for (let k = n * voltas - 2; k >= 0; k--) { const i = k % n, a = (i + 1) % n, q = G(i) * 2; if (i < n - 1 || fechada) { L[i] = Math.min(L[i], L[a] + q); U[i] = Math.max(U[i], U[a] - q); } }
      return y.map((_, i) => (L[i] + U[i]) / 2);
    };
    const { c1, c2, c3 } = this.marcos;
    rampa(suave(this.anel, true, 26), (i) => (i > c1 && i < c2 ? 0.1 : i >= c2 && i < c3 ? 0.035 : i >= c3 ? 0.1 : 0.03), true).forEach((y, i) => (this.anel[i].y = y));
    { // a avenida fica no nível da praia e do bairro; só sobe depois dele
      const base = suave(this.anel, true, 26), n = this.anel.length, e = this.perto(this.anel, 640, orlaZ(640)), o = this.perto(this.anel, -640, orlaZ(-640));
      this.anel.forEach((p, i) => { const de = i - e, dw = (o - i + n) % n; if (i >= o && i <= e) p.y = base[i]; else if (de > 0 && i < c2) p.y = Math.min(p.y, base[e] + de * 2 * 0.07); else if (i < o || i > c3) p.y = Math.min(p.y, base[o] + dw * 2 * 0.07); });
    }
    for (const r of this.ruas) if (!this.anel.includes(r.pts[0]) || r.bairro) {
      const n = r.pts.length, g = r.bairro ? 0.06 : 0.12, ponta = (p) => { const q = this.anel[this.perto(this.anel, p.x, p.z)]; return Math.hypot(q.x - p.x, q.z - p.z) < 3 ? q.y : null; }, a = ponta(r.pts[0]), b = ponta(r.pts[n - 1]);
      rampa(suave(r.pts, false, r.bairro ? 4 : 22), g).forEach((y, i) => { if (a !== null) { const d = Math.max(0, i * 2 - r.half - 6) * g; y = clamp(y, a - d, a + d); } if (b !== null) { const d = Math.max(0, (n - 1 - i) * 2 - r.half - 6) * g; y = clamp(y, b - d, b + d); } r.pts[i].y = y; });
    }
    for (const r of this.ruas) for (const p of r.pts) {
      const cx = Math.round((p.x + HALF) / STEP), cz = Math.round((p.z + HALF) / STEP), k0 = r.bairro ? 5 : 11;
      for (let j = Math.max(0, cz - k0); j <= Math.min(N, cz + k0); j++) for (let i = Math.max(0, cx - k0); i <= Math.min(N, cx + k0); i++) {
        const k = j * M + i, d = Math.hypot(i * STEP - HALF - p.x, j * STEP - HALF - p.z) - p.half;
        if (d < D[k]) { D[k] = d; RY[k] = p.y; }
      }
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const k = j * M + i, x = i * STEP - HALF, z = j * STEP - HALF, raw = rawHeight(x, z);
      const cidade = Math.abs(x) < 574 && z > 62 && z < orlaZ(x) + 6;
      H[k] = cidade ? raw : D[k] < 34 ? lerp(RY[k], raw, smoothstep(6, 32, D[k])) : raw;
    }
  }

  // Interpola igual aos triângulos da malha, para tudo encostar no chão que se vê
  sample(A, x, z) {
    const fx = clamp((x + HALF) / STEP, 0, N - 0.001), fz = clamp((z + HALF) / STEP, 0, N - 0.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, M = N + 1, k = j * M + i;
    const a = A[k], b = A[k + 1], c = A[k + M], d = A[k + M + 1];
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  height(x, z) { return this.sample(this.H, x, z); }
  roadDist(x, z) { return this.sample(this.D, x, z); } // metros até a beira da rua (negativo = dentro)
  quadraEm(x, z) {
    if (x < RX[0] || x > RX.at(-1) || z < RZ[0] || z > orlaZ(x)) return null;
    const i = Math.min(RX.length - 2, Math.floor((x - RX[0]) / 94)), j = Math.min(RZ.length - 1, Math.floor((z - RZ[0]) / 90)), q = this.quadras[j * (RX.length - 1) + i];
    return x > q.x0 && x < q.x1 && z > q.z0 && z < this.fundoQuadra(q, x) ? q : null;
  }
  calcadao(x, z) { const s = inland(x, z); return s > 61 && s < RECUO - 8.6 && Math.abs(x) < 940; }
  // Piso construído sobre o terreno. y0 no fundo e y1 na frente (+z local); `lev` = acompanha o terreno a essa altura
  addPiso(x, z, w, d, ry, y0, y1 = y0, lev) {
    const o = { x, z, hw: w / 2, hd: d / 2, s: Math.sin(ry), c: Math.cos(ry), y0, y1, lev }, ex = Math.abs(o.c) * o.hw + Math.abs(o.s) * o.hd, ez = Math.abs(o.s) * o.hw + Math.abs(o.c) * o.hd;
    for (let i = Math.floor((x - ex) / 16); i <= Math.floor((x + ex) / 16); i++) for (let j = Math.floor((z - ez) / 16); j <= Math.floor((z + ez) / 16); j++) { const k = i * 4096 + j; let l = this.pisos.get(k); if (!l) this.pisos.set(k, (l = [])); l.push(o); }
  }
  piso(x, z) {
    const l = this.pisos.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)); if (!l) return null; let m = null;
    for (const o of l) { const dx = x - o.x, dz = z - o.z, a = dx * o.c - dz * o.s, b = dx * o.s + dz * o.c; if (Math.abs(a) > o.hw || Math.abs(b) > o.hd) continue; const y = o.lev !== undefined ? this.height(x, z) + o.lev : o.y0 + (o.y1 - o.y0) * (b / o.hd + 1) / 2; m = y; } // o último construído vale: a rampa recorta o lote
    return m;
  }
  // Chão sem o degrau da calçada: é o que define subida, descida e salto dos carros
  liso(x, z) {
    let y = this.piso(x, z) ?? this.height(x, z);
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z, f = dx * r.sin + dz * r.cos, s = dx * r.cos - dz * r.sin;
      if (Math.abs(s) < r.w / 2 && f > -r.l / 2 && f < r.l / 2) y = Math.max(y, r.y + ((f + r.l / 2) / r.l) * r.h);
    }
    return y;
  }
  // Altura da calçada sobre a rua: a guia é chanfrada, sobe em 30 cm
  guia(x, z) {
    if (this.piso(x, z) !== null) return 0;
    const q = this.quadraEm(x, z); if (q) return 0.15 * Math.min(1, Math.min(x - q.x0, q.x1 - x, z - q.z0, this.fundoQuadra(q, x) - z) / 0.3);
    if (Math.abs(x) < 940) { const s = inland(x, z); if (s > 61 && s < RECUO - 8.6) return 0.15 * Math.min(1, Math.min(s - 61, RECUO - 8.6 - s) / 0.3); }
    return 0;
  }
  ground(x, z) { return this.liso(x, z) + this.guia(x, z); }
  // Aplaina o terreno para um lote, sem mexer nas ruas
  nivelar(x, z, W, D, ry, y, borda = 9) {
    const s = Math.sin(ry), c = Math.cos(ry), R = Math.hypot(W, D) / 2 + borda, M = N + 1;
    for (let j = Math.max(0, Math.floor((z - R + HALF) / STEP)); j <= Math.min(N, Math.ceil((z + R + HALF) / STEP)); j++) for (let i = Math.max(0, Math.floor((x - R + HALF) / STEP)); i <= Math.min(N, Math.ceil((x + R + HALF) / STEP)); i++) {
      const k = j * M + i, dx = i * STEP - HALF - x, dz = j * STEP - HALF - z, a = Math.max(0, Math.abs(dx * c - dz * s) - W / 2 - 2), b = Math.max(0, Math.abs(dx * s + dz * c) - D / 2 - 2), d = Math.hypot(a, b);
      this.H[k] = lerp(this.H[k], y, (1 - smoothstep(0, borda, d)) * smoothstep(3.8, 7.5, this.D[k]));
    }
  }
  surface(x, z) {
    if (this.roadDist(x, z) < 0.6 || this.quadraEm(x, z) || this.calcadao(x, z) || this.piso(x, z) !== null) return 'road';
    return inland(x, z) < 68 ? 'sand' : 'grass';
  }

  guardaSolido(o, x0, x1, z0, z1) {
    for (let i = Math.floor(x0 / 16); i <= Math.floor(x1 / 16); i++) for (let j = Math.floor(z0 / 16); j <= Math.floor(z1 / 16); j++) {
      const k = i * 4096 + j; let l = this.solids.get(k); if (!l) this.solids.set(k, (l = [])); l.push(o);
    }
  }
  addSolid(x, z, r) { this.guardaSolido({ x, z, r }, x, x, z, z); }
  addBox(x, z, w, d, ry = 0) { // caixa girada: paredes, casas, muros
    const s = Math.sin(ry), c = Math.cos(ry), ex = (Math.abs(c) * w + Math.abs(s) * d) / 2, ez = (Math.abs(s) * w + Math.abs(c) * d) / 2;
    this.guardaSolido({ x, z, hw: w / 2, hd: d / 2, s, c }, x - ex, x + ex, z - ez, z + ez);
  }
  near(x, z) {
    const r = [], i = Math.floor(x / 16), j = Math.floor(z / 16);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = this.solids.get((i + a) * 4096 + j + b); if (l) for (let n = 0; n < l.length; n++) r.push(l[n]); }
    for (const o of this.soltos) if (Math.abs(o.x - x) < 9 && Math.abs(o.z - z) < 9) r.push(o);
    return r;
  }

  // Empurra um círculo (pessoa) para fora de paredes, postes e carros. Devolve quanto empurrou
  livra(p, R, extra = this.moveis) {
    let total = 0;
    const um = (o) => {
      const dx = p.x - o.x, dz = p.z - o.z; let nx, nz, f;
      if (o.r !== undefined) { const d = Math.hypot(dx, dz); f = o.r + R - d; if (f <= 0 || d < 1e-4) return; nx = dx / d; nz = dz / d; }
      else {
        const a = dx * o.c - dz * o.s, b = dx * o.s + dz * o.c, qa = clamp(a, -o.hw, o.hw), qb = clamp(b, -o.hd, o.hd); let la = a - qa, lb = b - qb; const d = Math.hypot(la, lb); if (d >= R) return;
        if (d > 1e-4) { la /= d; lb /= d; f = R - d; } else { const pa = o.hw - Math.abs(a), pb = o.hd - Math.abs(b); if (pa < pb) { la = Math.sign(a) || 1; lb = 0; f = pa + R; } else { la = 0; lb = Math.sign(b) || 1; f = pb + R; } }
        nx = la * o.c + lb * o.s; nz = -la * o.s + lb * o.c;
      }
      p.x += nx * f; p.z += nz * f; total += f;
    };
    for (const o of this.near(p.x, p.z)) um(o);
    if (extra) for (const o of extra) if (Math.abs(o.x - p.x) < 4 && Math.abs(o.z - p.z) < 4) um(o);
    return total;
  }

  // GPS: caminho mais curto pelas ruas
  grafo() {
    if (this.g) return this.g;
    const nos = [], grade = new Map(), liga = (a, b, d) => { nos[a].v.push([b, d]); nos[b].v.push([a, d]); };
    for (const r of this.ruas) { let ant = -1; r.pts.forEach((p, i) => { if (i % 5 && i !== r.pts.length - 1) return; nos.push({ x: p.x, z: p.z, v: [], r }); const k = nos.length - 1; if (ant >= 0) liga(ant, k, Math.hypot(p.x - nos[ant].x, p.z - nos[ant].z)); ant = k; const q = Math.floor(p.x / 14) * 9999 + Math.floor(p.z / 14); if (!grade.has(q)) grade.set(q, []); grade.get(q).push(k); }); }
    nos.forEach((n, a) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of grade.get((Math.floor(n.x / 14) + i) * 9999 + Math.floor(n.z / 14) + j) || []) if (b > a && nos[b].r !== n.r) { const d = Math.hypot(n.x - nos[b].x, n.z - nos[b].z); if (d < 9) liga(a, b, d + 2); } });
    return (this.g = nos);
  }
  rota(x0, z0, x1, z1) {
    const g = this.grafo(), mais = (x, z) => { let m = 0, d = 1e12; g.forEach((n, i) => { const e = (n.x - x) ** 2 + (n.z - z) ** 2; if (e < d) { d = e; m = i; } }); return m; };
    const a = mais(x1, z1), b = mais(x0, z0), D = new Float64Array(g.length).fill(1e12), de = new Int32Array(g.length).fill(-1), feito = new Uint8Array(g.length), fila = [[0, a]];
    D[a] = 0;
    while (fila.length) {
      const [, k] = fila.shift(); if (feito[k]) continue; feito[k] = 1; if (k === b) break;
      for (const [v, w] of g[k].v) { const n = D[k] + w; if (n < D[v]) { D[v] = n; de[v] = k; let lo = 0, hi = fila.length; while (lo < hi) { const m = (lo + hi) >> 1; if (fila[m][0] < n) lo = m + 1; else hi = m; } fila.splice(lo, 0, [n, v]); } }
    }
    const out = []; for (let k = b; k >= 0; k = de[k]) out.push({ x: g[k].x, z: g[k].z }); out.push({ x: x1, z: z1 });
    return { pts: out, dist: D[b] };
  }
}
