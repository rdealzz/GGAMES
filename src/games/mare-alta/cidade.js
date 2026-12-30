import * as THREE from 'three';
import { clamp, lerp, noise, rng } from '../../shared/util.js';
import { AVENIDAS, BRZ, RECUO, RX, RZ, costa, inland, orlaZ } from './mapa.js';
import { Obra, T, materialObra } from './obra.js';
import { lugaresNovos } from './bairros.js';

const PASTEL = ['#e6ddcd', '#dcc79f', '#cfa98a', '#a9beb1', '#c5cccd', '#d0b3a4', '#d9cfaa', '#aebbc6', '#c9bfc4', '#e8e5de', '#e6ddcd', '#d5c8b2'];
const VIVAS = ['#b8694a', '#4f7f7a', '#bd9748', '#96503f', '#56718f', '#768a5c', '#a8707d', '#c9b277', '#66869a', '#b08258'];
const PREDIO = ['#ece7dc', '#d9d3c6', '#e8ddc7', '#cfd6d8', '#dcd0bd', '#f1efe9', '#c9bfae', '#e3d5cc'];

export function construir(w) {
  const R = rng(2027), pick = (a) => a[Math.floor(R() * a.length)], o = new Obra(), ch = (x, z) => w.ground(x, z), fios = [], plantas = (w.plantas = []);
  const planta = (x, z, W, D, ry, solido = true) => { plantas.push({ x, z, w: W, d: D, ry }); if (solido) w.addBox(x, z, W, D, ry); };

  // ══ Ruas ══
  const camadas = [new Obra(260), new Obra(260), new Obra(260)];
  const fita = (r, lev, ob, fechar) => {
    const P = r.pts, n = P.length, C = r.half > 7 ? 8 : 4; let ant = null, v = 0;
    for (let i = 0; i < n; i++) {
      const p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, lin = [];
      if (i) v += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z);
      if (i % 2 && i !== n - 1 && r.bairro) continue;
      for (let k = 0; k <= C; k++) { const q = (k / C - 0.5) * 2 * p.half, x = p.x + (dz / l) * q, z = p.z - (dx / l) * q; lin.push([x, w.height(x, z) + lev, z, q, v]); }
      if (ant) { ob.base(p.x, 0, p.z); for (let k = 0; k < C; k++) { const q = [lin[k], lin[k + 1], ant[k + 1], ant[k]]; ob.face(q.map((c) => [c[0] - p.x, c[1], c[2] - p.z]), q.map((c) => [c[3], c[4]]), '#555', [r.tipo, 1, 0, p.half]); } }
      ant = lin;
    }
  };
  for (const r of w.ruas) fita(r, r.bairro ? 0.035 : 0.06, camadas[r.bairro ? 0 : 1]);
  const remendo = (x0, x1, z0, z1, t, lev = 0.085, uv) => { const ob = camadas[2].base((x0 + x1) / 2, 0, (z0 + z1) / 2), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0, nx = Math.max(1, Math.round(W / 3)), nz = Math.max(1, Math.round(D / 3)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const q = [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]].map(([a, b]) => [x0 + (W * a) / nx, z0 + (D * b) / nz]); ob.face(q.map(([x, z]) => [x - cx, w.height(x, z) + lev, z - cz]), q.map(([x, z]) => (uv ? [z - cz, x - cx] : [x - cx, z - cz])), '#555', [t, 1, 0, 50]); } };
  for (const x of RX) {
    const h = AVENIDAS.includes(x) ? 6.6 : 4.6;
    for (const z of RZ) { remendo(x - h, x + h, z - 4.6, z + 4.6, T.asfalto); for (const s of [-1, 1]) { if (!(s < 0 && z === RZ[0] && h < 5)) remendo(x - h + 0.3, x + h - 0.3, z + s * 6.6 - 1.5, z + s * 6.6 + 1.5, T.faixa, 0.1); if (!(s < 0 && x === RX[0]) && !(s > 0 && x === RX.at(-1))) remendo(x + s * (h + 2) - 1.5, x + s * (h + 2) + 1.5, z - 4.3, z + 4.3, T.faixa, 0.1, true); } }
    const zo = orlaZ(x) - 8.6; remendo(x - h + 0.3, x + h - 0.3, zo - 4, zo - 1, T.faixa, 0.1);
    if (h > 5) remendo(x - h, x + h, BRZ + 9.8, BRZ + 15, T.asfalto);
  }

  // Rampa de cimento na guia, em toda entrada de carro. (x, z) = ponto da guia; ry aponta para a rua
  const rampaGuia = (x, z, ry, W = 3.5) => {
    const s = Math.sin(ry), c = Math.cos(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], alt = ([px, pz], l) => [px - x, w.height(px, pz) + l, pz - z], A = P(-W / 2, -0.04), B = P(W / 2, -0.04), C = P(W / 2 + 0.3, 0.62), E = P(-W / 2 - 0.3, 0.62), A2 = P(-W / 2 - 0.3, -0.04), B2 = P(W / 2 + 0.3, -0.04), m = [T.calcada, 1, 5, 0];
    o.base(x, 0, z); o.face([alt(E, 0.04), alt(C, 0.04), alt(B, 0.156), alt(A, 0.156)], [[0, 0], [W, 0], [W, 0.7], [0, 0.7]], '#a9a398', m); o.face([alt(E, 0.04), alt(A, 0.156), alt(A2, 0.04)], [[0, 0], [0.3, 0.7], [0, 0.7]], '#97918a', m); o.face([alt(C, 0.04), alt(B2, 0.04), alt(B, 0.156)], [[0, 0], [0.3, 0.7], [0, 0.7]], '#97918a', m);
  };
  // Faixa inclinada entre dois pontos do lote atual (coordenadas locais): entrada de garagem
  const entrada = (gx, z0, y0, z1, y1, W, cor = '#a8a196') => {
    const X = W / 2; o.face([[gx - X, y1, z1], [gx + X, y1, z1], [gx + X, y0, z0], [gx - X, y0, z0]], [[0, 0], [W, 0], [W, z1 - z0], [0, z1 - z0]], cor, [T.calcada, 1, 1.2, 0]);
    for (const s of [-1, 1]) { const q = [[gx + s * X, Math.min(y0, y1) - 0.8, z0], [gx + s * X, Math.min(y0, y1) - 0.8, z1], [gx + s * X, y1, z1], [gx + s * X, y0, z0]]; if (s > 0) q.reverse(); o.face(q, [[0, 0], [1, 0], [1, 1], [0, 1]], '#8f897e', [T.parede, 1, z1 - z0, 9]); }
    const [px, pz] = o.mundo(gx, (z0 + z1) / 2); w.addPiso(px, pz, W, z1 - z0, o.ry, o.b[1] + y0, o.b[1] + y1);
  };

  // Quadras com um prédio só ficam planas por dentro
  const PLANAS = ['-1,0', '-1,1', '-1,3', '10,0', '10,1', '10,3'];
  for (const q of w.quadras) if (PLANAS.includes(`${q.i},${q.j}`)) { const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2; w.nivelar(x, z, q.x1 - q.x0 - 12, q.z1 - q.z0 - 12, 0, w.height(x, z), 7); }

  // ══ Quadras: calçada com meio-fio ══
  const chao = (x0, x1, z0, z1, lev, t, cor, piso = 1, saia = 0) => { // superfície que acompanha o terreno; z1 pode ser função de x
    const cx = (x0 + x1) / 2, f = typeof z1 === 'function' ? z1 : () => z1, g = typeof z0 === 'function' ? z0 : () => z0, cz = g(cx) + 1, nx = Math.max(1, Math.ceil((x1 - x0) / 8)), mt = t === T.liso ? [0, 0.9, 0, 0] : [t, 1, piso, 0]; o.base(cx, 0, cz);
    const y = (x, z) => w.height(x, z) + lev;
    for (let i = 0; i < nx; i++) { const a = lerp(x0, x1, i / nx), b = lerp(x0, x1, (i + 1) / nx), nz = Math.max(1, Math.ceil((f(a) - g(a)) / 14)); for (let j = 0; j < nz; j++) { const q = [[a, (j + 1) / nz], [b, (j + 1) / nz], [b, j / nz], [a, j / nz]].map(([x, k]) => [x, lerp(g(x), f(x), k)]); o.face(q.map(([x, z]) => [x - cx, y(x, z), z - cz]), q, cor, mt); }
      if (saia) for (const [zf, s] of [[f, 1], [g, -1]]) { const q = [[a, zf(a)], [b, zf(b)]]; if (s < 0) q.reverse(); o.face([[q[0][0] - cx, y(...q[0]) - saia, q[0][1] - cz], [q[1][0] - cx, y(...q[1]) - saia, q[1][1] - cz], [q[1][0] - cx, y(...q[1]), q[1][1] - cz], [q[0][0] - cx, y(...q[0]), q[0][1] - cz]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#b9b5ab', [0, 0.9, 0, 0]); } }
    if (saia) for (const [x, s] of [[x0, -1], [x1, 1]]) { const za = g(x), zb = f(x), n = Math.ceil((zb - za) / 14); for (let j = 0; j < n; j++) { const q = [lerp(za, zb, j / n), lerp(za, zb, (j + 1) / n)]; if (s > 0) q.reverse(); o.face([[x - cx, y(x, q[0]) - saia, q[0] - cz], [x - cx, y(x, q[1]) - saia, q[1] - cz], [x - cx, y(x, q[1]), q[1] - cz], [x - cx, y(x, q[0]), q[0] - cz]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#b9b5ab', [0, 0.9, 0, 0]); } }
  };
  // Pátio no mesmo quadriculado do terreno: o mato nunca fura o piso
  const grade4 = (a, b) => { const l = [a]; for (let v = Math.floor(a / 4) * 4 + 4; v < b - 0.2; v += 4) if (v > a + 0.2) l.push(v); l.push(b); return l; };
  const patioChao = (x0, x1, z0, z1, lev, t, cor, piso = 1) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, X = grade4(x0, x1), Z = grade4(z0, z1); o.base(cx, 0, cz);
    for (let i = 1; i < X.length; i++) for (let j = 1; j < Z.length; j++) { const q = [[X[i - 1], Z[j]], [X[i], Z[j]], [X[i], Z[j - 1]], [X[i - 1], Z[j - 1]]]; o.face(q.map(([x, z]) => [x - cx, w.height(x, z) + lev, z - cz]), q, cor, [t, 1, piso, 0]); } w.addPiso((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0, 0, 0, lev); };
  const MIOLO = { '6,0': 0, '7,0': 0, '4,0': 0, '2,1': 0 };
  for (const q of w.quadras) {
    const f = (x) => w.fundoQuadra(q, x), id = `${q.i},${q.j}`, b = q.j >= 4 ? 5.2 : 3, C = [T.calcada, '#a39d92', 1.1];
    if (id in MIOLO) { chao(q.x0, q.x1, q.z0, f, 0.15, T.calcada, '#8f8a80', 3.2, 0.3); continue; }
    chao(q.x0, q.x1, q.z0, f, 0.138, q.j >= 4 ? T.grama : T.grama, '#5d7336', 1, 0.3); chao(q.x0, q.x1, q.z0, q.z0 + b, 0.15, ...C); chao(q.x0, q.x1, (x) => f(x) - b, f, 0.15, ...C); chao(q.x0, q.x0 + b, q.z0 + b, (x) => f(x) - b, 0.15, ...C); chao(q.x1 - b, q.x1, q.z0 + b, (x) => f(x) - b, 0.15, ...C);
  }
  chao(-940, 940, (x) => costa(x) - RECUO + 8.6, (x) => costa(x) - 61, 0.15, T.ondas, '#fff', 1, 0.45); // calçadão

  // ══ Peças da rua ══
  // Vidro do poste, virado para baixo: só acende quando escurece. A luz que ele joga na rua está em hora.js
  const lampada = (d, y, l, c, k) => { o.caixa(0, y - 0.02, d, l, 0.05, c, { cor: '#ffc27a', e: -26, faces: 'fbde' }); o.face([[-l / 2, y - 0.03, d - c / 2], [l / 2, y - 0.03, d - c / 2], [l / 2, y - 0.03, d + c / 2], [-l / 2, y - 0.03, d + c / 2]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#ffc27a', [0, 0.4, 0, -26]); const [X, Z] = o.mundo(0, d); w.luzes.push({ x: X, y: o.b[1] + y, z: Z, h: y, k }); };
  const vitrine = (lz, W, k = 0.3) => { for (let a = -W / 2 + 2; a < W / 2; a += 4.2) { const [X, Z] = o.mundo(a, lz + 1.2); w.luzes.push({ x: X, y: o.b[1] + 2.7, z: Z, h: 2.7, k: k * 0.12, loja: true }); } }; // claridade que a loja joga na calçada
  const poste = (x, z, ry, alto = 8) => { o.base(x, ch(x, z), z, ry); o.tubo(0, -0.2, 0, 0.13, 0.09, alto, { cor: '#a8a59d', n: 7, r: 0.9 }); o.tuboEntre([0, alto - 0.5, 0], [0, alto - 0.1, 2.1], 0.045, { cor: '#8b8f92', m: 0.6, rg: 0.4 }); o.caixa(0, alto - 0.17, 2.3, 0.26, 0.1, 0.62, { cor: '#dfe3e4', r: 0.4 }); lampada(2.3, alto - 0.2, 0.2, 0.5, 1.15); w.addSolid(x, z, 0.16); };
  const posteLuz = (x, z, ry) => { o.base(x, ch(x, z), z, ry); o.tubo(0, -0.2, 0, 0.17, 0.12, 9, { cor: '#9d988d', n: 6, r: 0.95 }); o.caixa(0, 8.1, 0, 2.1, 0.1, 0.1, { cor: '#6b5a45' }); o.caixa(0, 7, 0, 1.3, 0.09, 0.09, { cor: '#6b5a45' }); if (R() < 0.3) { o.tubo(0.32, 6.1, 0, 0.23, 0.23, 0.75, { cor: '#8d9290', n: 8, m: 0.3 }); } o.tuboEntre([0, 6.3, 0], [0, 6.7, 1.7], 0.035, { cor: '#8b8f92' }); o.caixa(0, 6.62, 1.85, 0.22, 0.1, 0.5, { cor: '#e4e6e4' }); lampada(1.85, 6.59, 0.17, 0.4, 0.85); w.addSolid(x, z, 0.2); };
  const lixeira = (x, z) => { o.base(x, ch(x, z), z); o.tubo(0, 0.25, 0, 0.19, 0.24, 0.62, { cor: '#e2761b', n: 9, r: 0.5 }); o.tubo(0.24, 0, 0, 0.03, 0.03, 0.95, { cor: '#555' }); };
  const lugar = (t, lx, lz, a, giro = 0) => { const [x, z] = o.mundo(lx, lz); w.pontos.push({ t, x, z, h: o.ry + giro, a }); };
  const banco = (x, z, ry) => { o.base(x, ch(x, z), z, ry); for (const s of [-0.7, 0.7]) o.caixa(s, 0, 0, 0.12, 0.44, 0.42, { cor: '#8f8b83', r: 0.95 }); for (const d of [-0.16, 0, 0.16]) o.caixa(0, 0.44, d, 1.8, 0.05, 0.13, { cor: '#8a5a34', lado: T.madeira, cima: T.madeira }); o.caixa(0, 0.62, -0.24, 1.8, 0.28, 0.05, { cor: '#8a5a34', lado: T.madeira }); w.addBox(x, z, 1.8, 0.5, ry); for (const k of [-0.45, 0.45]) lugar('banco', k, 0.02, 0.47); };
  const semaforo = (x, z, ry) => { o.base(x, ch(x, z), z, ry); o.tubo(0, -0.1, 0, 0.09, 0.08, 5.4, { cor: '#2e3336', n: 7, m: 0.4 }); o.tuboEntre([0, 5.2, 0], [-3.6, 5.4, 0], 0.055, { cor: '#2e3336', m: 0.4 }); for (const px of [-3.5, -0.0]) { const y = px ? 4.75 : 3; o.caixa(px, y, 0.12, 0.32, 0.92, 0.2, { cor: '#15181a', r: 0.6 }); [['#3a0b08', 0], ['#3a2a06', 0], ['#19e07a', 2.5]].forEach(([c, e], i) => o.caixa(px, y + 0.64 - i * 0.29, 0.21, 0.2, 0.2, 0.04, { cor: c, e, r: 0.3 })); } w.addSolid(x, z, 0.14); };
  const pare = (x, z, ry) => { o.base(x, ch(x, z), z, ry); o.tubo(0, 0, 0, 0.03, 0.03, 2.3, { cor: '#c9c9c4', m: 0.4 }); o.tuboEntre([0, 2.25, 0.03], [0, 2.25, 0.055], 0.33, { cor: '#b51a1a', n: 8 }); w.addSolid(x, z, 0.1); };
  const arvoreRua = (x, z, t = 'arvore') => w.canteiros.push([x, z, t]);
  const fio = (a, b, cai = 0.7) => { let p = a; for (let i = 1; i <= 6; i++) { const t = i / 6, q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - cai * 4 * t * (1 - t), lerp(a[2], b[2], t)]; fios.push(...p, ...q); p = q; } };

  // Postes com fiação nas ruas do bairro (um lado só)
  const linhaPostes = (pts, ry) => { let ant = null; for (const [x, z] of pts) { posteLuz(x, z, ry); const y = ch(x, z), s = Math.sin(ry), c = Math.cos(ry), at = [-1, -0.4, 0.4, 1].map((k) => [x + c * k, y + 8.2, z - s * k]).concat([-0.55, 0.55].map((k) => [x + c * k, y + 7.05, z - s * k])); if (ant) at.forEach((p, i) => fio(ant[i], p)); ant = at; } };
  RX.forEach((x, i) => { const av = AVENIDAS.includes(x), h = av ? 6.6 : 4.6, l = []; for (let z = RZ[0] + 11; z < orlaZ(x) - 20; z += 29.5) l.push([x + h + 0.55, z]); if (i < RX.length - 1) linhaPostes(l, -Math.PI / 2); });
  for (const z of RZ) { const l = []; for (let x = RX[0] + 20; x < RX.at(-1) - 8; x += 31.33) if (RX.every((q) => Math.abs(q - x) > 8)) l.push([x, z + 5.15]); linhaPostes(l, Math.PI); }
  for (const x of AVENIDAS) for (const z of RZ) for (const s of [-1, 1]) semaforo(x + s * 7.3, z + s * 6, s > 0 ? 0 : Math.PI);
  for (const x of RX) if (!AVENIDAS.includes(x)) { pare(x - 5.2, orlaZ(x) - 14, 0); for (const z of [RZ[1], RZ[3], RZ[5]]) pare(x - 5.3, z - 6, Math.PI); }

  // ══ Construções ══
  const ferro = { cor: '#cfd3d2', r: 0.35, m: 0.5 };
  function arCond(x, y, z, ry = 0) { o.caixa(x, y, z, 0.82, 0.56, 0.32, { cor: '#dcdcd6', lado: T.portao, ry, r: 0.6 }); }
  // Portas de entrada: dupla de vidro nos prédios, pivotante de madeira nas casas modernas
  const porta2 = (x, z) => { const M = { cor: '#23292b', m: 0.6, r: 0.4 }; for (const s of [-1, 1]) { const c = x + s * 0.53; o.caixa(c, 0.12, z + 0.03, 0.9, 2.2, 0.03, { cor: '#6f8f90', r: 0.06, m: 0.35 }); for (const q of [-0.48, 0.48]) o.caixa(c + q, 0, z + 0.045, 0.09, 2.45, 0.09, M); for (const [y, h] of [[0, 0.14], [2.31, 0.14]]) o.caixa(c, y, z + 0.045, 0.96, h, 0.09, M); o.caixa(x + s * 0.17, 0.85, z + 0.13, 0.035, 0.7, 0.05, { cor: '#d5d8d8', m: 0.8, r: 0.25 }); } };
  const pivo = (x, z, c) => { o.caixa(x, 0, z + 0.05, 1.7, 2.75, 0.1, { cor: '#2b2622' }); o.caixa(x, 0.06, z + 0.11, 1.42, 2.55, 0.07, { cor: c, lado: T.madeira }); o.caixa(x + 0.52, 0.65, z + 0.19, 0.045, 1.3, 0.05, { cor: '#d5d8d8', m: 0.8, r: 0.25 }); o.caixa(x, 0, z + 0.75, 2.1, 0.07, 1.3, { cor: '#cfc8ba', cima: T.calcada }); };

  const R2 = rng(911); // detalhes de fachada sorteiam à parte: mexer neles não muda a cidade de lugar
  const TOLDOS = ['#8f2f24', '#1f5a4a', '#24486e', '#b98a2c', '#5a5f63', '#7a3f5a'];
  // Toldo de lona: pano inclinado, saia na frente e dois braços
  function toldo(x, y, z, W, fundo = 1.25) {
    const c = TOLDOS[Math.floor(R2() * TOLDOS.length)], X = W / 2, a = [x - X, y, z], b = [x + X, y, z], e = [x + X, y - 0.52, z + fundo], d = [x - X, y - 0.52, z + fundo], n = Math.max(2, Math.round(W / 0.6)), L = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), uv = [[0, 0], [1, 0], [1, 1], [0, 1]], mt = [0, 0.9, 0, 0];
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, k = i % 2 ? '#e9e3d4' : c, q = [L(d, e, t0), L(d, e, t1), L(a, b, t1), L(a, b, t0)]; o.face(q, uv, k, mt); o.face([...q].reverse(), uv, k, mt); const s = [q[0], q[1]].map((p) => [p[0], p[1] - 0.2, p[2]]); o.face([s[0], s[1], q[1], q[0]], uv, k, mt); o.face([q[0], q[1], s[1], s[0]], uv, k, mt); }
    for (const k of [-X + 0.05, X - 0.05]) o.tuboEntre([x + k, y - 0.7, z], [x + k, y - 0.5, z + fundo - 0.04], 0.018, { cor: '#3a3d40', n: 5, m: 0.5 });
  }
  function predio(x, z, ry, W, D, andares, { cor = pick(PREDIO), acento = pick(VIVAS), terreo = 'loja', guarda = pick(['vidro', 'vidro', 'muro', 'grade']), nome } = {}) {
    const y = Math.min(ch(x - 8, z), ch(x + 8, z)) - 0.1, sd = R() * 50; o.base(x, y, z, ry); planta(x, z, W, D, ry);
    const H = andares * 3, b = 4.1;
    o.caixa(0, 0, 0, W, b, D, { cor: terreo === 'loja' ? '#b9b2a5' : cor, lado: terreo === 'loja' ? T.loja : T.parede, seed: sd, cima: T.calcada, corCima: '#9b978e' });
    if (terreo === 'loja') { vitrine(D / 2, W); o.caixa(0, b - 0.95, 0, W + 0.5, 0.95, D + 0.5, { cor: '#d8d2c6', r: 0.8 }); o.caixa(0, b - 1.02, D / 2 + 0.95, W * 0.98, 0.12, 1.5, { cor: '#cfc9bc' }); const n = Math.max(1, Math.floor(W / 6.5)); for (let i = 0; i < n; i++) { o.letreiro(lerp(-W / 2, W / 2, (i + 0.5) / n), b - 0.82, D / 2 + 0.262, Math.min(5.2, (W / n) * 0.86), 0.66, nome && !i ? nome : Math.floor(R() * 16), 0.22); if (R2() < 0.55) toldo(lerp(-W / 2, W / 2, (i + 0.5) / n), b - 1.04, D / 2 + 0.03, (W / n) * 0.8); } }
    else { o.caixa(0, 0, D / 2 + 1.4, 4.2, 3.2, 2.8, { cor: '#4a5a5c', lado: T.vidro, seed: sd, corCima: '#cfc9bc' }); porta2(0, D / 2 + 2.8); o.caixa(0, 3.2, D / 2 + 1.6, 5.2, 0.22, 3.6, { cor: '#efeae0' }); o.caixa(-W * 0.32, 0, D / 2 + 0.06, 4.4, 2.7, 0.1, { cor: '#7d858a', lado: T.portao }); }
    const recuo = 1.35, var0 = W * 0.36; // varandas nos dois lados da fachada, faixa colorida no meio
    o.caixa(0, b, 0, W, H, D, { cor, lado: T.predio, frente: T.varanda, seed: sd, cima: T.calcada, corCima: '#a19c92' });
    o.caixa(0, b, D / 2 + 0.2, W * 0.14, H + 1.7, 0.5, { cor: acento, lado: T.parede, seed: sd }); o.caixa(0, b, -D / 2 - 0.1, W * 0.2, H + 1, 0.3, { cor: acento, lado: T.parede, seed: sd });
    for (let a = 0; a < Math.floor(H / 3); a++) for (const [f, s, g] of [[D / 2 + 0.46, 1, 'f'], [-D / 2 - 0.26, -1, 'b']]) { o.caixa(0, b + a * 3 + 1.1, f, 1.5, 1.15, 0.03, { cor: '#e4e0d6', faces: g }); for (const q of [-0.34, 0.34]) o.caixa(q, b + a * 3 + 1.18, f + s * 0.02, 0.62, 0.99, 0.03, { cor: '#22343b', r: 0.1, m: 0.3, faces: g }); } // janela da escada em cada andar
    for (let a = 0; a < andares; a++) for (const s of [-1, 1]) {
      const px = s * (W / 2 - var0 / 2 - 0.12), py = b + a * 3;
      o.caixa(px, py - 0.08, D / 2 + recuo / 2, var0, 0.17, recuo, { cor: '#e9e4d9', fundo: true });
      if (guarda === 'vidro') { o.caixa(px, py + 0.09, D / 2 + recuo - 0.05, var0, 0.92, 0.03, { cor: '#4d6f6d', r: 0.07, m: 0.35 }); o.caixa(px, py + 1.01, D / 2 + recuo - 0.05, var0, 0.05, 0.07, ferro); for (const q of [-1, 1]) o.caixa(px + q * (var0 / 2 - 0.02), py + 0.09, D / 2 + recuo / 2, 0.03, 0.92, recuo, { cor: '#4d6f6d', r: 0.07, m: 0.35 }); }
      else if (guarda === 'muro') { o.caixa(px, py + 0.09, D / 2 + recuo - 0.08, var0, 0.95, 0.14, { cor: a % 2 ? cor : acento, lado: T.parede }); for (const q of [-1, 1]) o.caixa(px + q * (var0 / 2 - 0.07), py + 0.09, D / 2 + recuo / 2, 0.14, 0.95, recuo, { cor, lado: T.parede }); }
      else { o.caixa(px, py + 1, D / 2 + recuo - 0.05, var0, 0.05, 0.05, { cor: '#33383a', m: 0.5 }); const n = Math.floor(var0 / 0.3); for (let i = 0; i <= n; i++) o.caixa(px - var0 / 2 + (i * var0) / n, py + 0.09, D / 2 + recuo - 0.05, 0.025, 0.92, 0.025, { cor: '#33383a', m: 0.5, faces: 'fbde' }); }
      if (R() < 0.3) o.caixa(px + (R() - 0.5) * var0 * 0.6, py + 0.09, D / 2 + 0.75, 0.5, 0.75 + R() * 0.4, 0.4, { cor: pick(['#3f6b35', '#7a4b2c', '#c9c4b8', '#b04a2e']) });
      if (R() < 0.28) arCond(s * (W / 2 + 0.17), py + 0.8, (R() - 0.5) * D * 0.7, Math.PI / 2);
    }
    // Friso em cada laje e tubo de descida: a luz do sol risca a lateral, que era lisa
    for (let a = 1; a <= andares; a++) { const Y = b + a * 3 - 0.12; for (const s of [-1, 1]) o.caixa(s * (W / 2 + 0.03), Y, 0, 0.06, 0.13, D, { cor: '#d9d3c7', faces: s > 0 ? 'dtb' : 'etb', fundo: true, r: 0.9 }); }
    for (const s of [-1, 1]) { const q = (R2() < 0.5 ? -1 : 1) * (D / 2 - 0.3); o.tubo(s * (W / 2 + 0.1), 0.2, q, 0.055, 0.055, b + H - 0.4, { cor: '#c9c4b8', n: 6, tampa: false, r: 0.6 }); }
    const topo = b + H; for (const [px, pz, a, c] of [[0, D / 2 - 0.1, W, 0.2], [0, -D / 2 + 0.1, W, 0.2], [W / 2 - 0.1, 0, 0.2, D], [-W / 2 + 0.1, 0, 0.2, D]]) o.caixa(px, topo, pz, a, 1, c, { cor, lado: T.parede });
    o.caixa(0, topo, -D * 0.12, W * 0.34, 3.1, D * 0.42, { cor: acento, lado: T.parede, cima: T.calcada }); o.tubo(W * 0.3, topo, -D * 0.2, 0.9, 0.9, 1.5, { cor: '#2f6fae', n: 12, r: 0.5 }); o.tubo(W * 0.06, topo + 3.1, -D * 0.1, 0.05, 0.02, 4.5, { cor: '#c23a2a' });
    return y;
  }
  const muro = (x0, z0, x1, z1, h, cor) => { const L = Math.hypot(x1 - x0, z1 - z0); o.caixa((x0 + x1) / 2, -0.6, (z0 + z1) / 2, L, h + 0.6, 0.18, { cor, lado: T.parede, ry: Math.atan2(-(z1 - z0), x1 - x0) }); o.caixa((x0 + x1) / 2, h, (z0 + z1) / 2, L + 0.06, 0.07, 0.28, { cor: '#cfc7b8', ry: Math.atan2(-(z1 - z0), x1 - x0) }); };
  const solidoLocal = (lx, lz, W, D, ry) => { const [x, z] = o.mundo(lx, lz); w.addBox(x, z, W, D, ry); };
  // Do portão até a rua: na cidade é a rampa da guia; na encosta, uma entrada de cimento até o asfalto
  const descida = (gx, zf, rua) => {
    const s = o.b[3], c = o.b[4], y = o.b[1]; let d = 0.2, p = o.mundo(gx, zf + d);
    if (rua === undefined) { while (d < 9 && w.quadraEm(...p)) p = o.mundo(gx, zf + (d += 0.1)); if (d < 9) { const [bx, by, bz] = o.b, ry = o.ry; rampaGuia(...p, Math.atan2(s, c)); o.base(bx, by, bz, ry); } return; }
    while (d < 26 && w.roadDist(...p) > -0.6) p = o.mundo(gx, zf + (d += 0.4)); if (d < 26) { const y0 = Math.max(0.055, w.height(...o.mundo(gx, zf + 0.2)) - y + 0.05); entrada(gx, zf + 0.15, y0, zf + d, w.height(...p) - y + 0.085, 4.2); }
  };
  // Altura do lote de encosta: a da rua em frente ao portão
  const nivelRua = (x, z, ry, gx, P, y) => { const s = Math.sin(ry), c = Math.cos(ry); for (let d = P / 2; d < P / 2 + 26; d += 0.5) { const q = [x + gx * c + d * s, z - gx * s + d * c]; if (w.roadDist(...q) < -1) return w.height(...q) + 0.12; } return y; };
  // Casa num lote de L x P metros. A frente do lote fica em +z local
  function casa(x, z, ry, L, P, { andares = R() < 0.45 ? 2 : 1, cor = pick(R() < 0.6 ? PASTEL : VIVAS), aberta = false, muroH = R() < 0.55 ? 1.9 : 0.95, venda, rua } = {}) {
    const s0 = Math.sin(ry), c0 = Math.cos(ry), canto = (a, b) => ch(x + a * c0 + b * s0, z - a * s0 + b * c0); if (rua !== undefined) w.nivelar(x, z, L, P, ry, (rua = nivelRua(x, z, ry, L / 2 - 2.1, P, rua)));
    const alto = Math.max(canto(-L / 2, -P / 2), canto(L / 2, -P / 2), canto(-L / 2, P / 2), canto(L / 2, P / 2), canto(0, 0)), y = rua !== undefined ? Math.max(rua, alto - 0.7) : alto - 0.02, sd = R() * 90; o.base(x, y, z, ry);
    const W = L - (L > 13 ? 4.6 : 3.6), D = Math.min(P * 0.52, 11), cx = -(L - W) / 2 + 0.5, cz = P > 24 ? P / 2 - 8.4 - R() * 1.6 - D / 2 : -P / 2 + D / 2 + 1.6, h = andares * 3, f = cz + D / 2, borda = P / 2 - 0.15, mc = R() < 0.5 ? cor : '#ded6c8', gx = L / 2 - 2.1;
    const yr = canto(gx, P / 2 + 0.2) - y + 0.012, zr = Math.max(f + 1, borda - 4.5); // o portão fica na altura da calçada
    o.caixa(0, -1.2, 0, L, 1.23, P, { cor: '#8b9a5a', cima: T.grama, corCima: '#5f7a34', lado: T.parede, faces: 'fbde' }); { const X = gx - 1.85, G = (a, b, u, v) => o.face([[a, 0.03, v], [b, 0.03, v], [b, 0.03, u], [a, 0.03, u]], [[a, v], [b, v], [b, u], [a, u]], '#5f7a34', [T.grama, 1, 0, 0]); G(-L / 2, X, -P / 2, P / 2); G(X, L / 2, -P / 2, zr); G(gx + 1.85, L / 2, zr, P / 2); }
    o.caixa(gx, 0.03, f / 2 - 3 + zr / 2, 3.7, 0.025, zr - f + 6, { cor: '#a8a196', cima: T.calcada }); w.addPiso(...o.mundo(0, 0), L, P, ry, y + 0.05); entrada(gx, zr, 0.055, P / 2 + 0.2, yr, 3.7);
    if (venda !== 'x') planta(...o.mundo(cx, cz), W, D, ry);
    o.caixa(cx, 0, cz, W, h, D, { cor, lado: T.casa, seed: sd }); o.caixa(cx, 0, cz, W + 0.12, 0.35, D + 0.12, { cor: '#7d7468', lado: T.parede });
    const tc = pick(['#a5583c', '#b0674a', '#8c4a35', '#a86a50']), oit = R() < 0.35; o.telhado(cx, h, cz, W, D, 1.9 + D * 0.08, { cor: tc, oitao: oit, parede: cor });
    if (andares === 2) { o.caixa(cx - W * 0.2, 2.93, f + 0.65, W * 0.5, 0.15, 1.4, { cor: '#e6dfd2', fundo: true }); o.caixa(cx - W * 0.2, 4.02, f + 1.3, W * 0.5, 0.05, 0.05, { cor: '#2e3234' }); for (let i = 0; i <= 14; i++) o.caixa(cx - W * 0.45 + (i * W * 0.5) / 14, 3.08, f + 1.3, 0.025, 0.95, 0.025, { cor: '#2e3234', faces: 'fbde' }); }
    else { const vw = W * 0.62; o.face([[cx - vw / 2 - 0.3, 2.45, f + 2.5], [cx + vw / 2 + 0.3, 2.45, f + 2.5], [cx + vw / 2 + 0.3, 3.02, f], [cx - vw / 2 - 0.3, 3.02, f]], [[0, 0], [vw, 0], [vw, 2.6], [0, 2.6]], tc, [T.telha, 1, 0, 0]); o.face([[cx - vw / 2 - 0.3, 2.95, f], [cx + vw / 2 + 0.3, 2.95, f], [cx + vw / 2 + 0.3, 2.38, f + 2.5], [cx - vw / 2 - 0.3, 2.38, f + 2.5]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#7a5236', [T.madeira, 1, 0, 0]); for (const s of [-1, 0, 1]) o.tubo(cx + s * (vw / 2 - 0.1), 0, f + 2.3, 0.1, 0.1, 2.45, { cor: '#e9e2d4', n: 8 }); o.caixa(cx, 0, f + 1.25, vw, 0.12, 2.5, { cor: '#9c5a3c', cima: T.calcada }); }
    o.caixa(cx, 0.1, f + 0.03, 0.95, 2.15, 0.09, { cor: pick(['#5a3320', '#2f4f4a', '#7a4a2a', '#eae4d8']), lado: T.madeira });
    // Garagem coberta ao lado e muro com portões
    o.caixa(gx, 2.55, f - 2.6, 3.7, 0.16, 6.4, { cor: '#ddd6c9', fundo: true }); o.tubo(gx + 1.7, 0, f + 0.4, 0.09, 0.09, 2.55, { cor: '#ddd6c9' });
    const pg = gx - 1.75, pg2 = gx + 1.75; muro(-L / 2, borda, pg - 1.15, borda, muroH, mc); solidoLocal((-L / 2 + pg - 1.15) / 2, borda, pg - 1.15 + L / 2, 0.3, ry);
    if (!aberta) { o.caixa(gx, yr + 0.02, borda, 3.4, Math.max(1.5, muroH) - yr, 0.07, { cor: pick(['#2f3436', '#6e3f24', '#e2ded4', '#3f5b50']), lado: T.portao, seed: 1 }); solidoLocal(gx, borda, 3.4, 0.3, ry); }
    o.caixa(pg - 0.6, -0.3, borda, 0.95, Math.max(1.4, muroH) + 0.3, 0.06, { cor: '#3a3f41', lado: T.portao, seed: 1 }); for (const q of [pg, pg - 1.12, pg2]) o.caixa(q, -0.6, borda, 0.26, Math.max(1.6, muroH + 0.12) + 0.6, 0.26, { cor: mc, lado: T.parede });
    for (const s of [-1, 1]) { muro(s * (L / 2 - 0.05), -P / 2, s * (L / 2 - 0.05), P / 2, 1.9, mc); solidoLocal(s * (L / 2 - 0.05), 0, 0.25, P, ry); }
    if (R() < 0.5) { o.caixa(cx + W * 0.28, h + 0.2, cz - D * 0.3, 1.5, 1.9, 1.5, { cor: '#d9d2c4', lado: T.parede }); o.tubo(cx + W * 0.28, h + 2.1, cz - D * 0.3, 0.62, 0.72, 0.85, { cor: '#2f73b5', n: 12, r: 0.45 }); }
    for (let i = 0; i < 3; i++) { const [mx, mz] = o.mundo(-L / 2 + 1 + R() * (L - 6), borda - 0.9); w.canteiros.push([mx, mz, 'moita']); }
    quintal(-L / 2 + 0.6, L / 2 - 0.6, -P / 2 + 0.5, cz - D / 2 - 0.6, cor, tc);
    if (R() < 0.4 && P - D > 9) { const [mx, mz] = o.mundo(-L / 2 + 2.2, f + 4.2); w.canteiros.push([mx, mz, R() < 0.5 ? 'coco' : 'arvore']); }
    descida(gx, P / 2, rua); const v = o.mundo(gx, Math.min(f + 2.2, zr - 2.4)), pt = o.mundo(cx, f + 1.4), ru = o.mundo(gx, borda + 3); return { vagas: vagasEm(ry, [[gx, f - 9.05], [gx, f - 2.9], [gx, f + 3.25]].slice(andares === 2 && rua === undefined ? 0 : 1)), vaga: { x: v[0], z: v[1], h: ry }, porta: { x: pt[0], z: pt[1] }, rua: { x: ru[0], z: ru[1], h: ry }, y };
  }
  // Fundo do lote: piscina, edícula, horta ou varal e uma árvore de sombra
  function quintal(x0, x1, z0, z1, cor, telha) {
    const P = z1 - z0, W = x1 - x0; if (P < 7) return; const u = R(), xm = (x0 + x1) / 2; { const [a, b] = o.mundo(R() < 0.5 ? x0 + 2.2 : x1 - 2.2, z1 - P * 0.35); w.canteiros.push([a, b, R() < 0.25 ? 'coco' : 'arvore']); }
    if (u < 0.36) { const pw = Math.min(7, W - 4); o.caixa(xm, 0.03, z0 + 4, pw + 2, 0.07, 5.6, { cor: '#cbbfa8', cima: T.calcada }); o.caixa(xm, 0.06, z0 + 4, pw, 0.06, 3.4, { cor: '#1c8fa4', r: 0.04, m: 0.1 }); for (const s of [-1, 1]) o.caixa(xm + s * 1.2, 0.1, z0 + 7.6, 0.6, 0.26, 1.7, { cor: '#f1ece2' }); }
    else if (u < 0.7) { const W2 = Math.min(5.5, W * 0.5), xe = R() < 0.5 ? x0 + W2 / 2 + 0.3 : x1 - W2 / 2 - 0.3; o.caixa(xe, 0, z0 + 2.4, W2, 2.6, 3.8, { cor, lado: T.casa, seed: R() * 40 }); o.telhado(xe, 2.6, z0 + 2.4, W2, 3.8, 1.1, { cor: telha, beiral: 0.4 }); solidoLocal(xe, z0 + 2.4, W2, 3.8, o.ry); }
    else { for (let i = 0; i < 4; i++) o.caixa(x0 + 2 + i * 1.7, 0.03, z0 + 3.4, 1, 0.25, 4.4, { cor: '#6a4a2c', cima: T.grama, corCima: '#4f8a2a' }); for (const s of [0, 4.2]) o.caixa(x1 - 5.4 + s, 0, z0 + 5, 0.08, 1.9, 0.08, { cor: '#8b8f92' }); o.tuboEntre([x1 - 5.4, 1.85, z0 + 5], [x1 - 1.2, 1.85, z0 + 5], 0.012, { cor: '#ddd', n: 4 }); for (let i = 0; i < 4; i++) { const a = x1 - 5 + i * 0.98, f = [[a, 1, z0 + 5], [a + 0.7, 1, z0 + 5], [a + 0.7, 1.84, z0 + 5], [a, 1.84, z0 + 5]], v = [[0, 0], [1, 0], [1, 1], [0, 1]], c = pick(['#f1ece2', '#c8402b', '#2b6fc0', '#e7ae2a', '#8fb6a8']); o.face(f, v, c, [0, 0.95, 0, 0]); o.face([...f].reverse(), v, c, [0, 0.95, 0, 0]); } }
  }
  function moderna(x, z, ry, L, P, { grande = false, cor = '#f0ede6', rua } = {}) {
    if (rua !== undefined) w.nivelar(x, z, L, P, ry, (rua = nivelRua(x, z, ry, L / 2 - 4, P, rua))); const s0 = Math.sin(ry), c0 = Math.cos(ry), y = Math.max(rua ?? -99, (rua === undefined ? 0 : -0.7) + Math.max(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => ch(x + (a * L * c0 + b * P * s0) / 2, z + (-a * L * s0 + b * P * c0) / 2)))), sd = R() * 40, W = L * (grande ? 0.62 : 0.6), D = P * 0.38, cz = -P / 2 + D / 2 + 2, f = cz + D / 2, cx = -L * 0.12, gx = L / 2 - 4; o.base(x, y, z, ry);
    o.caixa(0, -4, 0, L, 4.05, P, { cor: '#b7ae9e', cima: T.grama, corCima: '#5b7a30', lado: T.parede }); planta(...o.mundo(cx, cz), W, D, ry); w.addPiso(...o.mundo(0, 0), L, P, ry, y + 0.07); descida(gx, P / 2 - 0.2, rua);
    o.caixa(cx, 0.05, cz, W, 3.3, D, { cor: '#8a6a48', lado: T.madeira, frente: T.vidro, seed: sd }); o.caixa(cx + W * 0.08, 3.35, cz + 0.6, W * 0.86, 3.2, D + 0.8, { cor, lado: T.parede, frente: T.vidro, seed: sd + 3, cima: T.calcada, corCima: '#b7b1a5' });
    o.caixa(cx + W * 0.08, 3.2, cz + 1.5, W * 0.98, 0.3, D + 3.4, { cor, fundo: true }); o.caixa(cx + W * 0.08, 6.5, cz + 1.2, W * 0.94, 0.34, D + 2.6, { cor, fundo: true, cima: T.calcada, corCima: '#a9a396' }); o.caixa(cx + W * 0.08, 3.5, f + 2.95, W * 0.94, 0.95, 0.04, { cor: '#53726f', r: 0.07, m: 0.35 });
    for (const s of [-1, 1]) o.caixa(cx + W * 0.08 + s * W * 0.47, 0.05, f + 2.8, 0.35, 3.2, 0.35, { cor });
    o.caixa(cx - W * 0.42, 0.05, cz, W * 0.12, 7.6, D * 0.5, { cor: '#6d6760', lado: T.tijolo });
    pivo(cx, f, '#8f5a32');
    // Piscina e deque
    const px = cx - L * 0.08, pz = f + 6.2; o.caixa(px, 0.05, pz, 12.5, 0.12, 6.6, { cor: '#9a6b42', lado: T.madeira, cima: T.madeira }); o.caixa(px, 0.1, pz, 9.6, 0.1, 3.9, { cor: '#1c9fb4', r: 0.04, m: 0.1 }); o.caixa(px, 0.09, pz, 10.1, 0.1, 4.4, { cor: '#ece6da', faces: 'fbde' });
    for (const s of [-3, -1, 1, 3]) { o.caixa(px + s, 0.17, pz - 2.75, 0.62, 0.28, 1.8, { cor: '#f1ece2' }); o.caixa(px + s, 0.42, pz - 3.5, 0.62, 0.1, 0.7, { cor: '#f1ece2' }); }
    o.caixa(gx, 0.05, (f + P / 2) / 2, 6.4, 0.03, P / 2 - f + 4, { cor: '#bdb6a9', cima: T.calcada }); o.caixa(gx, 3.1, cz + 1, 6.6, 0.25, 7.5, { cor, fundo: true }); for (const s of [-1, 1]) o.caixa(gx + s * 3.1, 0, cz + 4.4, 0.25, 3.1, 0.25, { cor });
    muro(-L / 2, P / 2 - 0.2, gx - 3.4, P / 2 - 0.2, 1.1, cor); solidoLocal((-L / 2 + gx - 3.4) / 2, P / 2 - 0.2, gx - 3.4 + L / 2, 0.3, ry); for (const s of [-1, 1]) { muro(s * L / 2, -P / 2, s * L / 2, P / 2, 1.8, cor); solidoLocal(s * L / 2, 0, 0.3, P, ry); }
    for (let i = 0; i < 9; i++) { const [mx, mz] = o.mundo(-L / 2 + 1 + i * ((gx - 3 + L / 2) / 9), P / 2 - 1.1); w.canteiros.push([mx, mz, 'moita']); } for (const s of [[-L / 2 + 2, P / 2 - 3], [-L / 2 + 2, f + 2], [gx - 4.3, P / 2 - 2.6]]) { const [mx, mz] = o.mundo(...s); w.canteiros.push([mx, mz, 'coco']); }
    const v = o.mundo(gx - 1.5, cz + 2), pt = o.mundo(cx, f + 1.7), ru = o.mundo(gx, P / 2 + 3), pa = L / 2 - 3.35, V = Math.PI / 2; // debaixo da laje, de frente para a rua; o resto encostado no muro ou no jardim
    return { vagas: vagasEm(ry, grande ? [[gx - 4.7, cz + 1], [gx - 1.6, cz + 1], [gx + 1.6, cz + 1], [pa, 1, -V], [pa, 3.9, -V], [pa, 6.8, -V], [3.1, 2.2, V], [3.1, 5.1, V], [3.1, 8, V]] : [[gx - 1.6, cz + 1], [gx + 1.6, cz + 1], [pa, 3, -V], [pa, 5.9, -V]]), vaga: { x: v[0], z: v[1], h: ry }, porta: { x: pt[0], z: pt[1] }, rua: { x: ru[0], z: ru[1], h: ry }, y };
  }
  function loja(x, z, ry, W, D, andares = 1 + Math.floor(R() * 2), nome) {
    const y = Math.min(ch(x - 4, z), ch(x + 4, z)) - 0.05, cor = pick([...PASTEL, ...VIVAS]), sd = R() * 70; o.base(x, y, z, ry); planta(x, z, W, D, ry);
    o.caixa(0, 0, 0, W, 3.9, D, { cor, lado: T.parede, frente: T.loja, seed: sd, cima: T.zinco, corCima: '#8d8f8c' }); vitrine(D / 2, W); if (andares > 1) o.caixa(0, 3.9, -0.3, W, (andares - 1) * 3, D - 0.6, { cor, lado: T.casa, seed: sd, cima: T.zinco, corCima: '#9a8f82' });
    const tp = 3.9 + (andares - 1) * 3; o.caixa(0, tp, D / 2 - (andares > 1 ? 0.7 : 0.1), W, 0.85, 0.2, { cor, lado: T.parede }); o.caixa(0, 3, D / 2 + 0.06, W, 0.9, 0.14, { cor: '#2b2f31' }); o.letreiro(0, 3.06, D / 2 + 0.14, Math.min(W * 0.92, 6.2), 0.78, nome ?? Math.floor(R() * 16), 0.25);
    if (R() < 0.7) { const c = pick(['#c8402b', '#1f7f74', '#e0a62a', '#2b5f9c', '#f0ebe0']), t = W * 0.96; o.face([[-t / 2, 2.35, D / 2 + 1.7], [t / 2, 2.35, D / 2 + 1.7], [t / 2, 2.98, D / 2 + 0.1], [-t / 2, 2.98, D / 2 + 0.1]], [[0, 0], [t, 0], [t, 1.7], [0, 1.7]], c, [0, 0.9, 0, 0]); o.face([[-t / 2, 2.97, D / 2 + 0.1], [t / 2, 2.97, D / 2 + 0.1], [t / 2, 2.34, D / 2 + 1.7], [-t / 2, 2.34, D / 2 + 1.7]], [[0, 0], [1, 0], [1, 1], [0, 1]], c, [0, 0.9, 0, 0]); o.face([[-t / 2, 2.12, D / 2 + 1.7], [t / 2, 2.12, D / 2 + 1.7], [t / 2, 2.35, D / 2 + 1.7], [-t / 2, 2.35, D / 2 + 1.7]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#f0ebe0', [0, 0.9, 0, 0]); }
    if (R() < 0.4) for (const s of [-1, 1]) mesa(...o.mundo(s * W * 0.27, D / 2 + 1.5), 0);
  }
  function mesa(x, z, sol) { o.base(x, ch(x, z), z, R() * 3); const c = pick(['#e3b323', '#c7372a', '#f2efe8']); o.tubo(0, 0, 0, 0.05, 0.05, 0.72, { cor: '#ddd' }); o.tubo(0, 0.7, 0, 0.42, 0.42, 0.04, { cor: c, n: 12, r: 0.4 }); for (let i = 0; i < 3; i++) { const a = i * 2.1, s = Math.sin(a) * 0.75, k = Math.cos(a) * 0.75; lugar('mesa', s, k, 0.44, a + Math.PI); o.caixa(s, 0.4, k, 0.42, 0.05, 0.42, { cor: c, ry: a, r: 0.4 }); o.caixa(s + Math.sin(a) * 0.2, 0.45, k + Math.cos(a) * 0.2, 0.42, 0.42, 0.04, { cor: c, ry: a, r: 0.4 }); for (const [p, q] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) o.caixa(s + p, 0, k + q, 0.04, 0.4, 0.04, { cor: c, faces: 'fbde' }); } if (sol) guardaSol(0, 0, sol); }
  function guardaSol(x, z, c, h = 2.25) { o.tubo(x, 0, z, 0.03, 0.025, h, { cor: '#eee' }); const n = 8, r = 1.35; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, p = [x + Math.sin(a) * r, h - 0.42, z + Math.cos(a) * r], q = [x + Math.sin(b) * r, h - 0.42, z + Math.cos(b) * r], t = [x, h + 0.08, z], k = i % 2 ? '#f4efe4' : c; o.face([p, q, t], [[0, 0], [1, 0], [0, 1]], k, [0, 0.85, 0, 0.06]); o.face([q, p, t], [[0, 0], [1, 0], [0, 1]], k, [0, 0.85, 0, 0.1]); } }
  const casinha = (x, z, ry, W, D, n) => { // casas do morro, uma em cima da outra
    let y = Math.min(ch(x - W / 2, z - D / 2), ch(x + W / 2, z - D / 2), ch(x - W / 2, z + D / 2), ch(x + W / 2, z + D / 2)); const alto = Math.max(ch(x, z - D / 2), ch(x, z + D / 2)); planta(x, z, W, D, ry); o.base(x, y, z, ry); const base = Math.max(0, alto - y) + 0.2; o.caixa(0, -1.2, 0, W, base + 1.2, D, { cor: '#9c9385', lado: T.parede }); let h = base;
    for (let a = 0; a < n; a++) { const ti = R() < 0.4, sx = (R() - 0.5) * 0.9 * (a ? 1 : 0), c = ti ? '#b06a4c' : pick(VIVAS); o.caixa(sx, h, 0, W - a * 0.25, 2.8, D - a * 0.2, { cor: c, lado: ti ? T.tijolo : T.casa, seed: R() * 99, cima: T.calcada, corCima: '#8e887d' }); if (ti) for (const s of [-1, 1]) o.caixa(sx + s * W * 0.24, h + 1, D / 2 - a * 0.1 + 0.02, 1, 1, 0.06, { cor: '#2a3a3e', r: 0.1, m: 0.2 }); o.caixa(sx, h + 2.8, 0, W + 0.35, 0.16, D + 0.35, { cor: '#aaa396', cima: T.calcada, fundo: true }); h += 2.96; }
    const u = R(); if (u < 0.55) o.tubo(W * 0.25, h, -D * 0.2, 0.55, 0.64, 0.8, { cor: '#2f73b5', n: 11, r: 0.45 }); if (u > 0.35 && u < 0.8) { o.face([[-W / 2 - 0.3, h + 1.9, D / 2 + 0.3], [W / 2 + 0.3, h + 1.9, D / 2 + 0.3], [W / 2 + 0.3, h + 2.5, -D / 2 - 0.3], [-W / 2 - 0.3, h + 2.5, -D / 2 - 0.3]], [[0, 0], [W, 0], [W, D], [0, D]], '#9b9d99', [T.zinco, 1, 0, 0]); for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.caixa(p * W * 0.46, h, q * D * 0.46, 0.12, q > 0 ? 1.9 : 2.45, 0.12, { cor: '#8b6a4a' }); }
    if (R() < 0.5) { const a = o.mundo(-W / 2, 0); fio([a[0], y + h, a[1]], [a[0] + (R() - 0.5) * 24, y + h + (R() - 0.5) * 3, a[1] + (R() - 0.5) * 24], 1); }
  };

  // ══ Distribuição pelo bairro ══
  const L = w.lugares; L.casas = {};
  // Vagas da garagem: cada uma é [x, z, giro] no lote atual, com a frente para +z
  const vagasEm = (ry, l) => l.map(([a, b, g = 0]) => { const [x, z] = o.mundo(a, b); return { x, z, h: ry + g }; });
  const lotes = (q, fazer) => { // duas fileiras de lotes, uma para cada rua
    const W = q.x1 - q.x0, zs = q.z0 + 2.6, ze = w.fundoQuadra(q, (q.x0 + q.x1) / 2) - 2.6, P = (ze - zs) / 2 - 0.4; for (const s of [-1, 1]) { let x = q.x0 + 2.6; const fim = q.x1 - 2.6; while (fim - x > 11) { let l = 12.5 + R() * 4; if (fim - x - l < 11.5) l = Math.min(20, fim - x); fazer(x + l / 2, s < 0 ? zs + P / 2 : ze - P / 2, s < 0 ? Math.PI : 0, l, P, q); x += l + 0.25; } }
  };
  const NOVOS = lugaresNovos({ o, w, R, pick, ch, planta, muro, solidoLocal, chao, patioChao, loja, predio, rampaGuia, gol, banco, poste, fio, casa, moderna });
  const s0k = (q, x, ry) => (ry ? q.z0 : w.fundoQuadra(q, x)); // guia da frente do lote
  const venda = { '8,2': ['vila', 0], '1,3': ['sobrado', 0], '3,3': ['kitnet', 1] };
  for (const q of w.quadras) {
    const { i, j } = q, cx = (q.x0 + q.x1) / 2, ze = w.fundoQuadra(q, cx), cz = (q.z0 + ze) / 2, W = q.x1 - q.x0, id = `${i},${j}`, avE = AVENIDAS.includes(RX[q.n + 1]), avD = AVENIDAS.includes(RX[q.n]);
    for (let k = 0; k < 5; k++) { const x = q.x0 + 9 + k * ((W - 18) / 4); if (R() < 0.65) { arvoreRua(x, q.z0 + 1.1, R() < 0.25 ? 'coco' : 'arvore'); } }
    if (R() < 0.8) lixeira(q.x0 + 4, q.z0 + 1);
    if (NOVOS.especiais[id]) { NOVOS.especiais[id](q); continue; }
    if (id === '5,2') { praca(q); continue; }
    if (id === '6,0') { oficina(q); continue; }
    if (id === '7,0') { posto(q); continue; }
    if (id === '8,1') { campo(q); continue; }
    if (id === '4,0' || id === '2,1') { galpao(cx, cz, W - 8, ze - q.z0 - 10, id === '2,1' ? 'MERCADINHO MARÉ' : 'AUTO CENTER'); continue; }
    if (j === 5) { // de frente para o mar
      const alt = 8 + Math.floor(R() * 9), D = Math.min(18, ze - q.z0 - 26);
      if (id === '6,5') { const y = predio(cx, orlaZ(cx) - 8.6 - 14, 0, 26, 17, 17, { terreo: 'hall', guarda: 'vidro', cor: '#f1efe9', acento: '#2f6f6a' }); rampaGuia(cx - 8, orlaZ(cx) - 8.6, 0, 8); L.casas.cobertura = { vagas: [-11.6, -8.7, -5.8, 5.8, 8.7].map((a) => ({ x: cx + a, z: orlaZ(cx) - 8.6 - 2.3, h: 0 })), porta: { x: cx, z: orlaZ(cx) - 8.6 - 1.4 }, vaga: { x: cx - 8.3, z: orlaZ(cx) - 8.6 - 2.9, h: Math.PI / 2 }, rua: { x: cx - 8, z: orlaZ(cx) - 4, h: Math.PI / 2 }, y }; for (const s of [-1, 0, 1]) predio(cx + s * 27, q.z0 + 12, Math.PI, 23, 14, 5 + s); patio(q, q.z0 + 21, orlaZ(cx) - 34); for (const s of [-1, 1]) loja(cx + s * 27, orlaZ(cx + s * 27) - 8.6 - 11, 0, 24, 16, 2); continue; }
      patio(q, q.z0 + 19, orlaZ(cx) - 8.6 - D - 7);
      for (const s of [-1, 1]) { const x = cx + s * W * 0.255, zf = orlaZ(x) - 8.6; predio(x, zf - D / 2 - 5, 0, W * 0.4, D, alt + Math.floor((R() - 0.5) * 6), { terreo: R() < 0.6 ? 'loja' : 'hall', nome: R() < 0.3 ? 'POUSADA FAROL' : undefined }); if (zf - D - 10 - q.z0 > 14) predio(x, q.z0 + 9.5, Math.PI, W * 0.38, 12, 3 + Math.floor(R() * 4)); }
      continue;
    }
    if (j === 4) { patio(q, q.z0 + 21.5, ze - 21.5); for (const s of [-1, 1]) for (const t of [-1, 1]) { const x = cx + s * W * 0.25, z = t < 0 ? q.z0 + 12 : ze - 12; if (R() < 0.62) predio(x, z, t < 0 ? Math.PI : 0, W * 0.4, 15, 3 + Math.floor(R() * 6)); else for (const u of [-1, 1]) loja(x + u * W * 0.105, z + t * 1.5, t < 0 ? Math.PI : 0, W * 0.2, 15); } continue; }
    const lado = avE ? 1 : avD ? -1 : 0; // comércio de frente para a avenida
    if (lado) { const n = 5, l = (ze - q.z0 - 6) / n; for (let k = 0; k < n; k++) loja(lado > 0 ? q.x1 - 9.6 : q.x0 + 9.6, q.z0 + 3 + l * (k + 0.5), lado > 0 ? Math.PI / 2 : -Math.PI / 2, l - 0.3, 13); }
    const q2 = id === '5,1' ? { ...q, x1: q.x0 } : lado ? { ...q, x0: lado < 0 ? q.x0 + 17 : q.x0, x1: lado > 0 ? q.x1 - 17 : q.x1 } : q; let n = 0; const alvo = venda[id];
    lotes(q2, (x, z, ry, l, P) => { const k = n++; if (alvo && k === 5 - (alvo[0] === 'kitnet' ? 2 : 0)) { if (alvo[0] === 'kitnet') { const y = predio(x, z + 2, ry, Math.min(l - 1, 15), 13, 4, { terreo: 'loja', guarda: 'grade', cor: '#e8ddc7', acento: '#d9713f' }), c = Math.cos(ry), W = Math.min(l - 1, 15), X = W / 6; o.caixa(X, 0, 6.53, 2, 3.05, 0.14, { cor: '#d9713f', lado: T.parede }); o.caixa(X, 0.05, 6.62, 1.1, 2.3, 0.08, { cor: '#4a2f20', lado: T.madeira }); o.caixa(X + 0.38, 1, 6.68, 0.05, 0.22, 0.06, { cor: '#d5d8d8', m: 0.8, r: 0.25 }); o.caixa(X, 2.5, 6.62, 1.1, 0.35, 0.05, { cor: '#22343b', r: 0.1, m: 0.3 }); const pt = o.mundo(X, 7.9), fr = o.mundo(0, 6.4)[1], ru = z + (c * P) / 2; rampaGuia(x, s0k(q, x, ry), ry, 9); chao(x - W / 2, x + W / 2, Math.min(fr, ru), Math.max(fr, ru), 0.17, T.calcada, '#b3ada1', 1.2); L.casas.kitnet = { porta: { x: pt[0], z: pt[1] }, vaga: { x: x - 4, z: z + c * (P / 2 + 5.4), h: Math.PI / 2 }, vagas: [{ x: x - 4, z: z + c * (P / 2 + 5.4), h: Math.PI / 2 }], rua: { x, z: z + c * (P / 2 + 7), h: Math.PI / 2 }, y }; } else L.casas[alvo[0]] = casa(x, z, ry, l, P, { andares: alvo[0] === 'sobrado' ? 2 : 1, aberta: true, cor: alvo[0] === 'sobrado' ? '#e9b98f' : '#b9d3c4', muroH: 1.1 }); return; } const u = R(); if (u < 0.07 && j > 1) predio(x, z, ry, Math.min(l - 1.5, 16), P * 0.5, 3 + Math.floor(R() * 2)); else casa(x, z, ry, l, P, { aberta: R() < 0.22 }); });
  }

  // Pátio de condomínio: piscina, vagas cobertas, jardim e muros entre os prédios
  function patio(q, z0, z1) {
    const P = z1 - z0; if (P < 12) return; const cx = (q.x0 + q.x1) / 2, cz = (z0 + z1) / 2, W = q.x1 - q.x0, y = ch(cx, cz) - 0.02; o.base(cx, y, cz);
    for (const s of [-1, 1]) { muro(s * (W / 2 - 3), -P / 2, s * (W / 2 - 3), P / 2, 2.1, '#d6cfc0'); solidoLocal(s * (W / 2 - 3), 0, 0.3, P, 0); }
    muro(0, -P / 2, 0, P / 2, 2.1, '#d6cfc0'); solidoLocal(0, 0, 0.3, P, 0);
    for (const s of [-1, 1]) {
      const px = s * W * 0.25;
      if (P > 26) { const pz = P * 0.18; o.caixa(px, 0.02, pz, 19, 0.06, 11, { cor: '#c9bda6', cima: T.calcada }); o.caixa(px, 0.05, pz, 13.4, 0.12, 5.6, { cor: '#e9e4d8', faces: 'fbedt' }); o.caixa(px, 0.08, pz, 12.6, 0.1, 4.8, { cor: '#1c8fa4', r: 0.04, m: 0.1 }); for (let i = 0; i < 6; i++) { const lx = px - 6 + i * 2.4, lz = pz + 4.2; o.caixa(lx, 0.3, lz, 0.62, 0.06, 1.9, { cor: '#ece7dc' }); o.caixa(lx, 0.36, lz + 0.8, 0.62, 0.3, 0.08, { cor: '#ece7dc' }); if (i % 3 === 1) guardaSol(lx + 1.1, lz, pick(['#d9d2c0', '#3f7f7a', '#c0503a'])); } }
      const vz = -P / 2 + 3.4; o.caixa(px, 0.01, vz, W * 0.38, 0.05, 6, { cor: '#8b877f', cima: T.calcada }); o.caixa(px, 2.35, vz, W * 0.38, 0.12, 5.4, { cor: '#c8c4ba', fundo: true, cima: T.zinco, corCima: '#8f9391' }); for (let i = 0; i <= 5; i++) { const lx = px - W * 0.19 + (i * W * 0.38) / 5; o.tubo(lx, 0, vz + 2.4, 0.06, 0.06, 2.35, { cor: '#9aa0a2', n: 6 }); if (i < 5) o.caixa(lx + W * 0.038, 0.07, vz, 0.1, 0.012, 5, { cor: '#e6e6e0', faces: 't' }); }
      for (let i = 0; i < 9; i++) { const [mx, mz] = o.mundo(px + (R() - 0.5) * W * 0.4, P * 0.5 - 1.5 - R() * 2); w.canteiros.push([mx, mz, i < 2 ? 'coco' : i < 4 ? 'arvore' : 'moita']); }
    }
  }
  function praca(q) {
    q.praca = true; const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, W = q.x1 - q.x0, D = q.z1 - q.z0;
    for (const s of [-1, 1]) for (const t of [-1, 1]) chao(cx + (s < 0 ? -W / 2 + 4 : 3), cx + (s < 0 ? -3 : W / 2 - 4), cz + (t < 0 ? -D / 2 + 4 : 3), cz + (t < 0 ? -3 : D / 2 - 4), 0.2, T.grama, '#5f7d33');
    // Coreto
    o.base(cx, ch(cx, cz), cz); o.tubo(0, 0, 0, 5, 5, 0.6, { cor: '#d9d2c2', n: 8 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; o.tubo(Math.sin(a) * 4.3, 0.6, Math.cos(a) * 4.3, 0.11, 0.09, 3.1, { cor: '#f3efe6', n: 8 }); const b = ((i + 1) / 8) * 6.283; o.tuboEntre([Math.sin(a) * 4.3, 1.5, Math.cos(a) * 4.3], [Math.sin(b) * 4.3, 1.5, Math.cos(b) * 4.3], 0.04, { cor: '#f3efe6' }); } o.tubo(0, 3.7, 0, 5.3, 0.4, 1.9, { cor: '#a8502f', n: 8, tipo: T.telha }); o.tubo(0, 5.6, 0, 0.1, 0.02, 1, { cor: '#d8b04a', m: 0.7 }); w.addSolid(cx, cz, 4.9);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; banco(cx + Math.sin(a) * 9.5, cz + Math.cos(a) * 9.5, a + Math.PI); }
    for (const s of [-1, 1]) for (const t of [-1, 1]) for (let k = 0; k < 4; k++) arvoreRua(cx + s * (9 + (k % 2) * 13 + R() * 4), cz + t * (13 + Math.floor(k / 2) * 14 + R() * 3), k === 3 ? 'coco' : 'arvore');
    for (let i = 0; i < 40; i++) { const s = i % 4; w.canteiros.push([cx + (s < 2 ? (s ? 1 : -1) * 4 : -W / 2 + 6 + i * 1.8), cz + (s < 2 ? -D / 2 + 6 + i * 1.7 : (s === 2 ? 1 : -1) * 4), 'moita']); }
  }
  // Igreja virada para a praça
  { const x = 47, z = 224; const y = ch(x, z); /* fica no lote do outro lado da rua */ L.igreja = { x, z }; void y; }
  function campo(q) {
    const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, y = ch(cx, cz); chao(q.x0 + 5, q.x1 - 5, q.z0 + 8, q.z1 - 8, 0.2, T.grama, '#4f8a2f'); o.base(cx, y, cz); const l = (x, z, W, D) => o.caixa(x, 0.08, z, W, 0.02, D, { cor: '#f4f4f0', faces: 't' }), A = 34, B = 22; l(0, B, A * 2, 0.12); l(0, -B, A * 2, 0.12); l(A, 0, 0.12, B * 2); l(-A, 0, 0.12, B * 2); l(0, 0, 0.12, B * 2);
    for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283; o.caixa(Math.sin(a) * 6, 0.08, Math.cos(a) * 6, 1.35, 0.02, 0.12, { cor: '#f4f4f0', faces: 't', ry: a }); } for (const s of [-1, 1]) { gol(s * A, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 5); }
    for (const s of [-1, 1]) { for (let i = -4; i < 4; i++) o.face([[i * 9, 0, s * 25.5], [i * 9 + 9, 0, s * 25.5], [i * 9 + 9, 3, s * 25.5], [i * 9, 3, s * 25.5]].slice(), [[0, 0], [1, 0], [1, 1], [0, 1]], '#fff', [0, 0.5, 0.5, 0]) || 0; }
  }
  function gol(x, z, ry, W = 5) { const s = Math.sin(ry), c = Math.cos(ry), P = (a, b, d) => [x + a * c + d * s, b, z - a * s + d * c], k = { cor: '#f7f7f4', n: 7 }; for (const q of [-1, 1]) { o.tuboEntre(P((q * W) / 2, 0, 0), P((q * W) / 2, 2.2, 0), 0.055, k); o.tuboEntre(P((q * W) / 2, 2.2, 0), P((q * W) / 2, 0, -1.4), 0.025, k); } o.tuboEntre(P(-W / 2, 2.2, 0), P(W / 2, 2.2, 0), 0.055, k); }
  function galpao(x, z, W, D, nome) { const y = ch(x, z) - 0.1; o.base(x, y, z); planta(x, z - 6, W, D - 12, 0); o.caixa(0, 0, -6, W, 7, D - 12, { cor: '#d9d4c8', lado: T.parede, cima: T.zinco, corCima: '#9da09e' }); o.caixa(0, 5.2, D / 2 - 11.9, W, 2.4, 0.4, { cor: '#c8321f' }); o.letreiro(0, 5.5, D / 2 - 11.68, 17, 1.9, nome, 0.3); o.caixa(0, 0, D / 2 - 11.95, W * 0.7, 4.4, 0.2, { cor: '#889', lado: T.loja, seed: 5 }); for (let i = 0; i < 9; i++) o.caixa(-W / 2 + 4 + i * ((W - 8) / 8), 0.12, D / 2 - 4, 0.12, 0.02, 5, { cor: '#efeee8', faces: 't' }); }

  // ── Oficina: galpão aberto de frente para a avenida ──
  function oficina(q) {
    rampaGuia(q.x1, (q.z0 + q.z1) / 2, Math.PI / 2, 26);
    const cz = (q.z0 + q.z1) / 2, W = 34, D = 22, x = q.x1 - 14 - D / 2, z = cz, ry = Math.PI / 2, y = ch(x, z);
    chao(q.x0 + 4, q.x1 - 0.5, q.z0 + 5, q.z1 - 5, 0.165, T.calcada, '#77736b', 4); o.base(x, y, z, ry); plantas.push({ x, z, w: W, d: D, ry });
    const esc = '#c9ccca', cla = '#e9e5db'; o.caixa(0, 0, -D / 2, W, 6.4, 0.35, { cor: esc, lado: T.parede }); solidoLocal(0, -D / 2, W, 0.6, ry);
    for (const s of [-1, 1]) { o.caixa(s * W / 2, 0, 0, 0.35, 6.4, D, { cor: esc, lado: T.parede }); solidoLocal(s * W / 2, 0, 0.6, D, ry); o.caixa(s * W / 6, 0, D / 2 - 0.2, 0.5, 5.2, 0.5, { cor: cla }); solidoLocal(s * W / 6, D / 2 - 0.2, 0.6, 0.6, ry); }
    o.caixa(0, 6.4, 0, W + 1.4, 0.35, D + 1.6, { cor: '#33383b', fundo: true, cima: T.zinco, corCima: '#73797b' }); o.caixa(0, 5, D / 2 + 0.1, W + 0.4, 2.2, 0.5, { cor: '#ef4b2f', r: 0.5 }); o.letreiro(0, 4.95, D / 2 + 0.37, 15, 1.5, 'OFICINA MARÉ ALTA', 0.9);
    o.caixa(0, 0.02, 0, W - 0.6, 0.03, D - 0.4, { cor: '#6b6f70', r: 0.25, faces: 't' });
    for (let i = 0; i < 3; i++) { const px = (i - 1) * (W / 3); for (const s of [-1.9, 1.9]) o.caixa(px + s, 0.05, 1, 0.12, 0.015, D - 5, { cor: '#e8b021', faces: 't' }); for (let k = 0; k < 3; k++) o.caixa(px, 6.2, -6 + k * 6, 0.35, 0.09, 3, { cor: '#fff6e4', e: 7, fundo: true });
      if (i !== 1) { for (const s of [-1.55, 1.55]) { o.caixa(px + s, 0, -1, 0.3, 3, 0.35, { cor: '#c8321f', r: 0.4 }); solidoLocal(px + s, -1, 0.4, 0.4, ry); } o.caixa(px, 2.95, -1, 3.5, 0.16, 0.35, { cor: '#c8321f' }); } }
    for (let i = 0; i < 6; i++) { const px = -W / 2 + 2 + i * 2.1, c = pick(['#b01e1e', '#1f4f9a', '#2b2f31']); o.caixa(px, 0, -D / 2 + 0.75, 1.9, 0.95 + (i % 2) * 0.5, 0.7, { cor: c, lado: T.portao, seed: 0, r: 0.35 }); } for (let i = 0; i < 5; i++) for (let k = 0; k < 4 - (i % 3); k++) o.tubo(W / 2 - 2 - i * 0.85, k * 0.24, -D / 2 + 0.9, 0.36, 0.36, 0.22, { cor: '#17181a', n: 14, r: 0.9 });
    solidoLocal(-W / 2 + 7, -D / 2 + 0.7, 13, 1, ry); solidoLocal(W / 2 - 3.6, -D / 2 + 0.9, 4.6, 1, ry);
    const c = o.mundo(0, 0.5), e = o.mundo(0, D / 2 + 9), sai = o.mundo(0, D / 2 + 13); L.oficina = { x: c[0], z: c[1], h: ry, entrada: { x: e[0], z: e[1] }, saida: { x: sai[0] + 2, z: sai[1], h: ry }, y };
  }
  function posto(q) {
    rampaGuia(q.x0, q.z0 + 32, -Math.PI / 2, 12); rampaGuia(q.x0 + 22, q.z0, Math.PI, 10); rampaGuia(q.x0 + 44, q.z0, Math.PI, 10);
    const x = q.x0 + 30, z = q.z0 + 32, y = ch(x, z); chao(q.x0 + 0.5, q.x0 + 62, q.z0 + 2, q.z0 + 62, 0.165, T.calcada, '#9a968e', 3); o.base(x, y, z, 0); plantas.push({ x, z, w: 26, d: 16, ry: 0 });
    o.caixa(0, 5.2, 0, 26, 1.1, 16, { cor: '#f2efe8', fundo: true }); o.caixa(0, 5.35, 0, 26.2, 0.45, 16.2, { cor: '#1f7f74', e: 0.15 }); for (const s of [-1, 1]) for (const t of [-1, 1]) { o.caixa(s * 8, 0, t * 4, 0.6, 5.2, 0.6, { cor: '#e8e4da' }); solidoLocal(s * 8, t * 4, 0.9, 3.4, 0); o.caixa(s * 8, 0.02, t * 4, 1.4, 0.18, 4.6, { cor: '#c9c4b8' }); o.caixa(s * 8, 0.2, t * 4 + 1.3, 0.75, 1.75, 0.5, { cor: '#1f7f74', r: 0.35 }); o.caixa(s * 8, 1.15, t * 4 + 1.3, 0.8, 0.5, 0.52, { cor: '#12181a', r: 0.15, e: 0.1 }); o.caixa(s * 5, 5.14, t * 4, 1.4, 0.06, 1.4, { cor: '#fff6e4', e: 6, fundo: true, faces: 'f' }); }
    o.letreiro(0, 5.42, 8.14, 6.4, 0.66, 'POSTO MARÉ', 0.8); loja(q.x0 + 30, q.z0 + 62, Math.PI, 20, 9, 1, 'PADARIA PÃO QUENTE'); o.base(q.x0 + 4, ch(q.x0 + 4, q.z0 + 5), q.z0 + 5, -0.6); o.caixa(0, 0, 0, 2.2, 6.4, 0.4, { cor: '#1f7f74' }); o.letreiro(0, 5, 0.21, 2.1, 0.6, 'POSTO MARÉ', 0.8); w.addSolid(q.x0 + 4, q.z0 + 5, 0.9); L.posto = { x, z };
  }

  // ── Igreja na cabeceira da praça ──
  { const x = 47, z = 178, y = ch(x, z), c = '#efe9db', f = '#b99a5c'; o.base(x, y, z, 0); planta(x, z, 11, 21, 0); L.igreja = { x, z };
    o.caixa(0, 0, 0, 11, 8, 21, { cor: c, lado: T.parede }); o.telhado(0, 8, 0, 11, 21, 3.4, { cor: '#a5583c', oitao: true, parede: c, beiral: 0.4 }); o.caixa(0, 0, 10.7, 12, 9.6, 0.7, { cor: c, lado: T.parede }); o.caixa(0, 9.6, 10.7, 6.5, 2.3, 0.7, { cor: c, lado: T.parede }); o.caixa(0, 9.4, 10.8, 12.4, 0.3, 1, { cor: f });
    for (const s of [-1, 1]) { o.caixa(s * 5.1, 0, 10.8, 2.9, 12.2, 2.9, { cor: c, lado: T.parede }); for (const h of [4.4, 9.4, 12.2]) o.caixa(s * 5.1, h, 10.8, 3.2, 0.28, 3.2, { cor: f }); o.caixa(s * 5.1, 9.9, 12.24, 1.1, 1.9, 0.06, { cor: '#1c1a17' }); o.caixa(s * 5.1, 5.4, 12.24, 0.9, 2, 0.06, { cor: '#234a63', r: 0.15 }); o.tubo(s * 5.1, 12.45, 10.8, 1.75, 0.05, 3, { cor: '#8d7a5a', n: 8 }); o.tubo(s * 5.1, 15.4, 10.8, 0.04, 0.04, 1.2, { cor: '#d8b04a', m: 0.7 }); o.caixa(s * 5.1, 16.1, 10.8, 0.5, 0.07, 0.07, { cor: '#d8b04a', m: 0.7 }); for (let i = 0; i < 4; i++) o.caixa(s * 5.52, 2.6, -7 + i * 4.4, 0.08, 3, 1.1, { cor: '#234a63', r: 0.15 }); }
    o.caixa(0, 0, 11.08, 2.6, 4, 0.12, { cor: '#4a2f1c', lado: T.madeira }); o.caixa(0, 6, 11.08, 2, 2, 0.1, { cor: '#8a3a2a', r: 0.2 }); for (let i = 0; i < 4; i++) o.caixa(0, 0, 12.6 + (3 - i) * 0.35, 8, 0.15 * (i + 1), 0.7 * (4 - i) * 0 + 0.36, { cor: '#c9c1b0' }); }
  // ── Casas na calçada de cima da Rua da Estação ──
  for (let x = -556; x < 545; ) { const l = 14 + R() * 4, m = x + l / 2; x += l + 0.4; if (AVENIDAS.some((a) => Math.abs(a - m) < 12 + l / 2) || (m > -114 && m < -10)) { if (m > -114 && m < -10) for (const [a, b] of [[0, 62], [5, 56], [-5, 50]]) w.canteiros.push([m + a, b - R() * 3, R() < 0.25 ? 'coco' : 'arvore']); continue; } const rua = w.height(m, 62) + 0.1; if (R() < 0.12) { w.canteiros.push([m - 3, 50, 'arvore'], [m + 4, 42, 'arvore'], [m + 2, 56, 'coco']); continue; } casa(m, 48, 0, l, 25, { rua, aberta: R() < 0.2 }); w.canteiros.push([m - l / 2 + 2.6, 62.6, R() < 0.3 ? 'coco' : 'arvore']); }
  // ── Faixa entre a BR e o bairro: concessionária, galpões e estacionamentos ──
  { const x = -62, z = 14, ry = Math.PI, W = 46, D = 22, y = ch(x, z) + 0.02; for (const [a, b, c, d] of [[x - 40, x + 40, -34, 40]]) patioChao(a, b, c, d, 0.1, T.calcada, '#827e76', 5); o.base(x, y, z, ry); planta(x, z, W, D, ry);
    o.caixa(0, 0, 0, W, 6.2, D, { cor: '#e9e6de', lado: T.parede, frente: T.vidro, seed: 3, cima: T.zinco, corCima: '#8b8f90' }); for (const s of [-1, 1]) o.caixa(s * (W / 2 + 0.02), 0, 5.4, 0.1, 6, 10, { cor: '#fff', lado: T.vidro, seed: 5 }); o.caixa(0, 6.1, 1.4, W + 2.4, 1.7, D + 4, { cor: '#1b1f22', fundo: true, r: 0.4 }); o.letreiro(0, 6.25, D / 2 + 3.42, 21, 1.4, 'AUTO CENTER', 1); for (let i = -2; i <= 2; i++) o.caixa(i * 10.8, 0, D / 2 + 2.9, 0.5, 6.1, 0.5, { cor: '#1b1f22' });
    for (let i = 0; i < 12; i++) for (const t of [-1]) o.caixa(-33 + i * 6, 0.11, 32 * -t - 4, 0.12, 0.015, 5.4, { cor: '#e6e6e0', faces: 't' }); for (const s of [-1, 1]) { o.tubo(s * 35, 0, 40, 0.09, 0.07, 9, { cor: '#c9cdd0', m: 0.5 }); for (const [c, k] of [['#2f9e4f', 0], ['#e7c12a', 1.2]]) { o.face([[s * 35, 7.6 - k, 40], [s * 35 + 2, 7.6 - k, 40.4], [s * 35 + 2, 8.7 - k, 40.4], [s * 35, 8.8 - k, 40]], [[0, 0], [1, 0], [1, 1], [0, 1]], c, [0, 0.9, 0, 0]); o.face([[s * 35 + 2, 7.6 - k, 40.4], [s * 35, 7.6 - k, 40], [s * 35, 8.8 - k, 40], [s * 35 + 2, 8.7 - k, 40.4]], [[0, 0], [1, 0], [1, 1], [0, 1]], c, [0, 0.9, 0, 0]); } }
    const e = o.mundo(0, D / 2 + 9), v = o.mundo(-14, D / 2 + 13); L.concessionaria = { x: e[0], z: e[1], vaga: { x: v[0], z: v[1], h: Math.PI / 2 }, frente: o.mundo(0, D / 2 + 4) }; }
  for (const [x, n, W, D, z] of [[70, 'MERCADINHO MARÉ', 52, 30, 14], [138, 'PEIXARIA', 24, 22, 10], [262, 'GGAMES RACING', 58, 34, 12], [345, 'BIKE & CIA', 30, 24, 10], [430, 'PET SHOP', 36, 26, 12], [-262, 'SURF SHOP', 40, 26, 10], [-335, 'PAPELARIA', 26, 22, 10], [-420, 'IMOBILIÁRIA', 44, 30, 14]]) {
    const y = ch(x, z), c = pick(['#d2ccbf', '#a9aeac', '#b9a888', '#7f8d92', '#c2b7a5']); patioChao(x - W / 2 - 5, x + W / 2 + 5, -36, z + D / 2 + 4, 0.09, T.calcada, '#7d7971', 4); o.base(x, y, z, Math.PI); planta(x, z, W, D, Math.PI); o.caixa(0, 0, 0, W, 7.4, D, { cor: c, lado: T.zinco, cima: T.zinco, corCima: '#8a8d8b' }); o.caixa(0, 0, D / 2 + 0.05, W * 0.62, 4.3, 0.16, { cor: '#8b8f90', lado: T.loja, seed: x }); for (const s of [-1, 1]) o.caixa(s * W * 0.4, 0, D / 2 + 0.05, W * 0.14, 4.6, 0.14, { cor: '#5c6467', lado: T.portao, seed: 0 }); o.caixa(0, 5, D / 2 + 0.1, W, 2.5, 0.3, { cor: pick(['#b8402c', '#1f6f66', '#2b5478', '#c99a35', '#2b2f31']) }); o.letreiro(0, 5.35, D / 2 + 0.27, Math.min(W * 0.62, 18), 1.7, n, 0.3); for (let i = 0; i < W / 5; i++) o.caixa(-W / 2 + 2 + i * 5, 0.1, D / 2 + 22, 0.12, 0.012, 5, { cor: '#e6e6e0', faces: 't' });
  }
  NOVOS.bombeiros(-512, 14); NOVOS.hotel(512, 14); NOVOS.industria(); NOVOS.varzea(604, 300); NOVOS.varzea(-598, 470);
  for (let x = -560; x < 564; x += 9) if (AVENIDAS.every((a) => Math.abs(a - x) > 14)) { const z = -24 + R() * 6; if (R() < 0.6 && w.piso(x, z) === null) arvoreRua(x, z, R() < 0.3 ? 'coco' : 'arvore'); if (R() < 0.25) arvoreRua(x, -42 + R() * 2, 'coco'); }

  // ══ Morro e alameda ══
  const encosta = (r, passo, lado, dist, fazer) => { let d = 0; for (let i = 12; i < r.pts.length - 14; i++) { d += 2; if (d < passo) continue; d = 0; const p = r.pts[i], q = r.pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); for (const s of lado) { const nx = (dz / l) * s, nz = (-dx / l) * s; for (const k of dist) fazer(p.x + nx * k, p.z + nz * k, Math.atan2(-nx, -nz), p, k); } } };
  const rua = (n) => w.ruas.find((r) => r.nome === n), morro = rua('Ladeira do Morro'), alto = rua('Alameda do Mirante');
  // A casa à venda do morro escolhe o lugar antes das casinhas
  const vista = (() => { let me = null, d0 = 1e9; for (const s of [-1, 1]) for (let i = 40; i < morro.pts.length - 60; i++) { const a = morro.pts[i], b = morro.pts[i + 1], m = Math.hypot(b.x - a.x, b.z - a.z), nx = ((b.z - a.z) / m) * s, nz = (-(b.x - a.x) / m) * s, x = a.x + nx * 17.5, z = a.z + nz * 17.5, d = Math.hypot(a.x + nx * 5 + 739, a.z + nz * 5 - 272.5); if (d < d0) { d0 = d; me = { x, z, ry: Math.atan2(-nx, -nz), y: a.y }; } } return me; })();
  L.casas.morro = casa(vista.x, vista.z, vista.ry, 14, 19, { andares: 2, cor: '#d8a531', aberta: true, muroH: 1, rua: vista.y + 0.1 });
  let nM = 0;
  encosta(morro, 9.5, [-1, 1], [12, 21.5, 31, 40], (x, z, ry, p, k) => { if (p.z > 560 || p.z < 60 || w.roadDist(x, z) < 5.4 || inland(x, z) < 130 || Math.hypot(x - vista.x, z - vista.z) < 15 || w.clareiras.some((c) => x > c[0] - 5 && x < c[1] + 5 && z > c[2] - 5 && z < c[3] + 5)) return; if (nM++ === 58) return; if (R() < 0.1 + k * 0.004) return; const W = 5.8 + R() * 2.4, D = 5.6 + R() * 2; for (const s of w.near(x, z)) if (Math.hypot(s.x - x, s.z - z) < (s.hw ? s.hw + W * 0.55 : W * 0.7)) return; casinha(x, z, ry + (R() - 0.5) * 0.16, W, D, 1 + Math.floor(R() * 2.7)); });
  let nA = 0; encosta(alto, 46, [-1, 1], [23], (x, z, ry, p) => { if (inland(x, z) < 120 || w.roadDist(x, z) < 12) return; for (const s of w.near(x, z)) if (Math.hypot(s.x - x, s.z - z) < 17) return; const g = nA++ === 4, r = moderna(x, z, ry, g ? 34 : 27, 30, { grande: g, cor: pick(['#f0ede6', '#e2ddd2', '#d6d2c8', '#f6f3ec']), rua: p.y + 0.15 }); if (g) L.casas.mansao = r; });
  // Casa de frente para a praia, a leste do bairro
  for (const x of [598, 700, 738, 776, 814, 852, -598, -710, -748, -786, -824, -862]) { const z = orlaZ(x) - 8.6 - 19; if (w.roadDist(x, z) < 11) continue; const rua = w.height(x, z + 19) + 0.1, r = Math.abs(x) % 4 < 2 || x === 738 ? moderna(x, z, 0, 27, 29, { cor: pick(['#f0ede6', '#e8dccb']), rua }) : casa(x, z, 0, 22, 28, { andares: 2, rua }); if (x === 738) L.casas.praia = r; }

  // ══ Orla: quiosques, areia, postes, píer, largada ══
  for (let x = -925; x < 930; x += 34) { poste(x, orlaZ(x) + 9.6, Math.PI, 9); if (R() < 0.7) banco(x + 11, costa(x + 11) - 66.5, 0); if (R() < 0.35) lixeira(x + 14, orlaZ(x + 14) + 10); }
  for (let x = -900; x < 930; x += 40) if (Math.abs(x) > 480) poste(x, orlaZ(x) - 9.8, 0, 9);
  const quiosque = (x, n) => { const z = costa(x) - 56, y = ch(x, z); o.base(x, y, z); o.tubo(0, -0.3, 0, 5.6, 5.6, 0.45, { cor: '#a9794c', n: 18, tipo: T.madeira }); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; o.tubo(Math.sin(a) * 4.5, 0.1, Math.cos(a) * 4.5, 0.12, 0.1, 2.9, { cor: '#7a5533', n: 7 }); } o.tubo(0, 0.1, 0, 2.3, 2.3, 1.1, { cor: '#c98f55', n: 14, tipo: T.madeira }); o.tubo(0, 1.2, 0, 2.6, 2.6, 0.08, { cor: '#e8dcc3', n: 18 }); o.tubo(0, 1.25, 0, 1, 1, 1.8, { cor: pick(VIVAS), n: 12 }); o.tubo(0, 2.75, 0, 6.3, 0.5, 2.7, { cor: '#c79f5c', n: 22, tipo: T.palha }); o.tubo(0, 2.74, 0, 0.4, 6.2, 0.02, { cor: '#6f4f2c', n: 18, tampa: false }); o.letreiro(0, 2.55, 4.75, 3.2, 0.5, 'QUIOSQUE ' + n, 0.3, Math.PI); o.letreiro(0, 2.55, -4.75, 3.2, 0.5, 'QUIOSQUE ' + n, 0.3, Math.PI); w.addSolid(x, z, 2.6); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; w.addSolid(x + Math.sin(a) * 4.5, z + Math.cos(a) * 4.5, 0.15); o.tubo(Math.sin(a + 0.3) * 3.1, 0.12, Math.cos(a + 0.3) * 3.1, 0.18, 0.2, 0.7, { cor: '#8a5a34', n: 8 }); } for (let i = 0; i < 5; i++) { const a = -1.2 + i * 0.6, px = x + Math.sin(a) * (9 + (i % 2) * 2.6), pz = z + Math.cos(a) * (8 + (i % 2) * 2); mesa(px, pz, pick(['#d23c2a', '#1f8f86', '#e7ae2a'])); } };
  [-640, -330, 95, 390, 660].forEach((x, i) => quiosque(x, (i % 3) + 1));
  const CAMPOS = [-760, -480, -210, 250, 540, 800];
  for (let i = 0; i < 260; i++) { // guarda-sóis, cadeiras e toalhas
    const x = (R() - 0.5) * 1780, s = R() < 0.62 ? 11 + R() * 11 : 45 + R() * 8, z = costa(x) - s; if (noise(x / 60 + 9, 3) < 0.36 || w.naTrilha(x, z, 9) || (s < 26 && CAMPOS.some((q) => Math.abs(q - x) < 19))) continue; let ok = true; for (const q of w.near(x, z)) if (Math.hypot(q.x - x, q.z - z) < 3.2 + (q.r || 0)) ok = false; if (!ok) continue; o.base(x, ch(x, z) - 0.03, z, R() * 1.2 - 0.6); const c = pick(['#d23c2a', '#e7ae2a', '#1f8f86', '#2b6fc0', '#e06a94', '#e8761f']); guardaSol(0, 0, c, 2.1); w.addSolid(x, z, 0.2);
    for (const k of [-1, 1]) if (R() < 0.8) { const px = k * 0.95, cc = pick(['#f2efe8', c, '#2b6fc0', '#e7ae2a']); lugar('cadeira', px, 0.22, 0.27); o.face([[px - 0.27, 0.28, 0.75], [px + 0.27, 0.28, 0.75], [px + 0.27, 0.34, 0.1], [px - 0.27, 0.34, 0.1]], [[0, 0], [1, 0], [1, 1], [0, 1]], cc, [0, 0.8, 0, 0]); o.face([[px - 0.27, 0.34, 0.1], [px + 0.27, 0.34, 0.1], [px + 0.27, 0.95, -0.3], [px - 0.27, 0.95, -0.3]], [[0, 0], [1, 0], [1, 1], [0, 1]], cc, [0, 0.8, 0, 0]); o.face([[px + 0.27, 0.34, 0.1], [px - 0.27, 0.34, 0.1], [px - 0.27, 0.95, -0.3], [px + 0.27, 0.95, -0.3]], [[0, 0], [1, 0], [1, 1], [0, 1]], cc, [0, 0.8, 0, 0]); for (const g of [-0.27, 0.27]) { o.tuboEntre([px + g, 0, 0.62], [px + g, 0.95, -0.32], 0.014, { cor: '#ddd', n: 4 }); o.tuboEntre([px + g, 0, -0.35], [px + g, 0.5, 0.35], 0.014, { cor: '#ddd', n: 4 }); } }
    if (R() < 0.45) { lugar('toalha', 0.2, 1.95, 0); o.caixa(0.2, 0.035, 2, 0.95, 0.015, 1.9, { cor: pick(['#f2efe8', '#e8a07a', '#7cc4bd', '#e9cf7a', '#c86f8a']), faces: 't', r: 1 }); } if (R() < 0.2) { o.tuboEntre([1.9, 0, -0.4], [2.15, 1.95, -0.4], 0.24, { cor: pick(['#f2efe8', '#e7ae2a', '#1f8f86']), n: 8, r1: 0.05, rg: 0.25 }); }
  }
  for (const x of CAMPOS) { // campinhos e redes na areia
    const z = costa(x) - 13, y = ch(x, z); o.base(x, y - 0.1, z, 0); if (x % 20 === 0 && Math.abs(x) !== 480) { gol(-15, 0, Math.PI / 2, 4); gol(15, 0, -Math.PI / 2, 4); } else { for (const s of [-1, 1]) o.tubo(s * 4.6, 0, 0, 0.05, 0.05, 2.5, { cor: '#e7ae2a' }); o.caixa(0, 1.5, 0, 9.1, 0.07, 0.03, { cor: '#f2efe8' }); o.caixa(0, 2.38, 0, 9.1, 0.07, 0.03, { cor: '#f2efe8' }); const a = o.mundo(0, 0); for (let i = 0; i <= 24; i++) { const px = a[0] - 4.5 + i * 0.375; fios.push(px, y + 1.42, a[1], px, y + 2.3, a[1]); } for (let i = 1; i < 6; i++) fios.push(a[0] - 4.5, y + 1.42 + i * 0.147, a[1], a[0] + 4.5, y + 1.42 + i * 0.147, a[1]); }
  }
  for (const x of [-600, -90, 310, 730]) { // postos de salva-vidas
    const z = costa(x) - 44, y = ch(x, z); o.base(x, y, z); w.addSolid(x, z, 2); for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) o.tubo(a, -0.3, b, 0.11, 0.09, 2.9, { cor: '#d8c7a4', n: 6 }); o.caixa(0, 2.5, 0.3, 3.4, 0.14, 4, { cor: '#b98a58', lado: T.madeira, cima: T.madeira, fundo: true }); o.caixa(0, 2.64, -0.4, 2.4, 1.05, 2.3, { cor: '#d23c2a', r: 0.6 }); o.caixa(0, 3.69, -0.4, 2.3, 0.8, 2.2, { cor: '#1d3b40', r: 0.1, m: 0.2 }); o.telhado(0, 4.5, -0.3, 2.6, 2.7, 0.8, { cor: '#f0e8d6', beiral: 0.45 }); for (let i = 0; i < 6; i++) o.caixa(0, 0.35 + i * 0.4, 2.35 + (6 - i) * 0.22, 0.9, 0.06, 0.22, { cor: '#b98a58' }); o.tubo(1.5, 2.6, 2.1, 0.03, 0.03, 2.6, { cor: '#eee' }); o.face([[1.5, 4.6, 2.1], [2.6, 4.55, 2.2], [2.6, 5.15, 2.2], [1.5, 5.2, 2.1]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#2f9e4f', [0, 0.9, 0, 0]); o.face([[2.6, 4.55, 2.2], [1.5, 4.6, 2.1], [1.5, 5.2, 2.1], [2.6, 5.15, 2.2]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#2f9e4f', [0, 0.9, 0, 0]);
  }
  { // Píer de madeira
    const x = -405, z0 = costa(x) - 44, len = 128, y = 2.05; w.ramps.push({ x, z: z0 + len / 2, sin: 0, cos: 1, w: 5.6, l: len, h: 0, y }); o.base(x, y, z0 + len / 2); for (let k = 0; k < 8; k++) { o.base(x, y, z0 + (k + 0.5) * (len / 8)); o.caixa(0, -0.16, 0, 5.6, 0.16, len / 8, { cor: '#9a744b', lado: T.madeira, cima: T.madeira, fundo: true }); for (const s of [-1, 1]) { o.caixa(s * 2.7, 0.95, 0, 0.12, 0.08, len / 8, { cor: '#8a6540' }); o.caixa(s * 2.7, 0.5, 0, 0.06, 0.06, len / 8, { cor: '#8a6540' }); for (let j = 0; j < 6; j++) o.caixa(s * 2.7, 0, -len / 16 + (j + 0.5) * (len / 48), 0.12, 1, 0.12, { cor: '#8a6540' }); for (const t of [-0.25, 0.25]) o.tubo(s * 2.3, -9, (t * len) / 8, 0.2, 0.2, 9, { cor: '#5f4a35', n: 7 }); } if (k % 2) o.tubo(2.7, 1, 0, 0.05, 0.05, 2.6, { cor: '#2e3336' }); } for (const s of [-1, 1]) w.addBox(x + s * 2.75, z0 + len / 2 + 6, 0.2, len - 12, 0); w.addBox(x, z0 + len, 5.6, 0.3, 0); L.pier = { x, z: z0 + len - 6 }; }
  const barco = (x, z, ry, c) => { o.base(x, 0, z, ry); const S = [[-3.4, 0], [-3, 0.95], [-1, 1.2], [1.4, 1.1], [3.1, 0.55], [4, 0]]; for (let i = 0; i < 5; i++) for (const s of [1, -1]) { const [a, p] = S[i], [b, q] = S[i + 1], f = [[a, -0.3, p * 0.55 * s], [b, -0.3, q * 0.55 * s], [b, 0.85 + (b > 2 ? 0.35 : 0), q * s], [a, 0.85 + (a > 2 ? 0.35 : 0), p * s]].map(([u, v, t]) => [t, v, u]); o.face(s > 0 ? f : f.reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], i % 1 ? c : '#f2efe8', [0, 0.4, 0, 0]); const d = [[a, 0.62, p * s * 0.97], [b, 0.62, q * s * 0.97], [b, 0.62, 0], [a, 0.62, 0]].map(([u, v, t]) => [t, v, u]); o.face(s > 0 ? d : d.reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], '#b98a58', [T.madeira, 1, 0, 0]); } o.caixa(0, 0.62, -0.6, 1.5, 1.3, 1.9, { cor: c }); o.caixa(0, 1.4, 0.38, 1.3, 0.45, 0.05, { cor: '#1d3b40', r: 0.1 }); o.caixa(0, 1.95, -0.5, 1.9, 0.08, 2.5, { cor: '#f2efe8', fundo: true }); };
  for (let i = 0; i < 11; i++) { const x = -470 + (i % 6) * 26 + R() * 10; barco(x < -396 && x > -414 ? x + 22 : x, costa(x) + 30 + Math.floor(i / 6) * 26 + R() * 10, R() * 6, pick(VIVAS)); } for (const [x, d] of [[250, 210], [-60, 300], [620, 170]]) barco(x, costa(x) + d, 1.3, '#2b6fc0');

  { // Largada: pórtico, arquibancada e xadrez no asfalto
    const x = 60, z = orlaZ(x), h = Math.PI / 2, a = w.perto(w.anel, x, z), p = w.anel[a], q = w.anel[a + 1], ry = Math.atan2(q.x - p.x, q.z - p.z), y = w.height(x, z); L.largada = { x: p.x, z: p.z, h: ry, i: a }; void h;
    o.base(p.x, y, p.z, ry); for (const s of [-1, 1]) { const px = s * 9.7; for (const [u, v] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) o.tubo(px + u, 0, v, 0.07, 0.07, 7.6, { cor: '#c9cdd0', m: 0.7, r: 0.35, n: 6 }); for (let k = 0; k < 8; k++) { const y0 = k * 0.95, d = k % 2 ? 1 : -1; for (const t of [-0.45, 0.45]) { o.tuboEntre([px - 0.45 * d, y0, t], [px + 0.45 * d, y0 + 0.95, t], 0.035, { cor: '#c9cdd0', m: 0.7 }); o.tuboEntre([px + t, y0, -0.45 * d], [px + t, y0 + 0.95, 0.45 * d], 0.035, { cor: '#c9cdd0', m: 0.7 }); } } const [sx, sz] = o.mundo(px, 0); w.addBox(sx, sz, 1.2, 1.2, ry); }
    o.caixa(0, 6.1, 0, 20.6, 1.7, 1, { cor: '#101316', fundo: true }); o.letreiro(0, 6.2, 0.52, 11, 1.5, 'LARGADA', 1.1); o.letreiro(0, 6.2, -0.52, 11, 1.5, 'CHEGADA', 1.1, Math.PI); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) if ((k + j) % 2) for (const t of [0.51, -0.51]) o.caixa(s * (6.4 + k * 0.4), 6.13 + j * 0.4, t, 0.4, 0.4, 0.02, { cor: '#f4f4f0' }); for (let i = 0; i < 5; i++) o.caixa(-2 + i, 5.75, 0, 0.42, 0.35, 0.5, { cor: '#1fdc6e', e: 2.2 });
    const ob = camadas[2].base(p.x, 0, p.z, ry); for (let k = -4; k < 4; k++) { const f = [[k * 2.1, 0.9], [k * 2.1 + 2.1, 0.9], [k * 2.1 + 2.1, -0.9], [k * 2.1, -0.9]]; ob.face(f.map(([u, v]) => { const [gx, gz] = ob.mundo(u, v); return [u, w.height(gx, gz) + 0.11, v]; }), f, '#555', [T.xadrez, 1, 0, 50]); }
    const n = [Math.cos(ry), -Math.sin(ry)]; for (const [d, k] of [[-20, -12.5], [20, -12.5]]) { const s = inland(p.x + n[0] * 12, p.z + n[1] * 12) < RECUO ? 1 : -1, [bx, bz] = [p.x + Math.sin(ry) * d + n[0] * s * 14.5, p.z + Math.cos(ry) * d + n[1] * s * 14.5]; void k; o.base(bx, ch(bx, bz), bz, Math.atan2(-n[0] * s, -n[1] * s)); for (let r = 0; r < 5; r++) { o.caixa(0, 0, 1.6 - r * 0.8, 24, 0.45 + r * 0.42, 0.8, { cor: r % 2 ? '#d23c2a' : '#e7e2d6', r: 0.6 }); } o.caixa(0, 0, -2.2, 24, 3.6, 0.1, { cor: '#33383b', lado: T.portao, seed: 1 }); w.addBox(bx - n[0] * -s * 0.2, bz, 24, 4, Math.atan2(-n[0] * s, -n[1] * s)); }
  }

  // ══ BR e serra: defensas, placas e outdoors ══
  const defensa = (r, s, de, ate) => { let ant = null; for (let i = de; i < ate; i += 2) { const p = r.pts[i], q = r.pts[Math.min(r.pts.length - 1, i + 1)], a = r.pts[Math.max(0, i - 1)], dx = q.x - a.x, dz = q.z - a.z, l = Math.hypot(dx, dz), d = (p.half + 0.75) * s, x = p.x + (dz / l) * d, z = p.z - (dx / l) * d; if (w.ruas.some((u) => u !== r && !w.anel.includes(u.pts[3]) && [u.pts[0], u.pts.at(-1)].some((e) => Math.hypot(e.x - p.x, e.z - p.z) < 17 && ((e === u.pts[0] ? u.pts[8].x - e.x : u.pts.at(-9).x - e.x) * dz - (e === u.pts[0] ? u.pts[8].z - e.z : u.pts.at(-9).z - e.z) * dx) * s > 0))) { ant = null; continue; } const y = w.height(x, z), P = [x, y, z]; if (ant) { o.base(x, y, z); const A = [ant[0] - x, ant[1] - y, ant[2] - z]; for (const [h0, h1, k] of [[0.42, 0.55, 0.05], [0.55, 0.62, -0.03], [0.62, 0.76, 0.05]]) { const nx = (dz / l) * -s * k, nz = (-dx / l) * -s * k, f = [[A[0] + nx, A[1] + h0, A[2] + nz], [nx, h0, nz], [nx, h1, nz], [A[0] + nx, A[1] + h1, A[2] + nz]]; o.face(f, [[0, 0], [1, 0], [1, 1], [0, 1]], '#b9bfc2', [0, 0.38, 0.75, 0]); o.face([...f].reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], '#a5abae', [0, 0.45, 0.7, 0]); } o.caixa(0, -0.2, 0, 0.11, 0.95, 0.11, { cor: '#8f9598', m: 0.5 }); w.addBox((ant[0] + x) / 2, (ant[2] + z) / 2, 0.24, Math.hypot(A[0], A[2]), Math.atan2(A[0], A[2])); } ant = P; } };
  const br = rua('BR-101'), serra = rua('Estrada da Serra');
  for (const s of [-1, 1]) { for (const n of ['Subida do Pontal', 'Descida do Costão']) defensa(rua(n), s, 20, rua(n).pts.length - 20); defensa(br, s, 30, br.pts.length - 30); }
  for (const s of [-1, 1]) defensa(serra, s, 16, serra.pts.length - 16);
  const placaVerde = (i, s, textos) => { const p = br.pts[i], q = br.pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz), x = p.x + (dz / l) * s * 13, z = p.z - (dx / l) * s * 13; o.base(x, w.height(x, z), z, Math.atan2(-dx * s, -dz * s)); for (const k of [-1.9, 1.9]) o.tubo(k, -0.3, 0, 0.09, 0.09, 5, { cor: '#9aa0a2', m: 0.5 }); textos.forEach((t, k) => o.letreiro(0, 4 - k * 0.86, 0.12, 5.6, 0.84, t, 0.04)); o.caixa(0, 4.86 - textos.length * 0.86, 0.02, 5.8, textos.length * 0.86 + 0.1, 0.1, { cor: '#0b6b45' }); w.addSolid(x, z, 2); };
  [120, 420, 700, 960].forEach((i) => { placaVerde(i, 1, ['BR-101  NORTE', 'CENTRO', 'PRAIA  2 km']); placaVerde(i + 60, -1, ['BR-101  NORTE', 'SERRA  MIRANTE']); });
  [250, 560, 830].forEach((i, k) => { const p = br.pts[i], s = k % 2 ? 1 : -1, x = p.x, z = p.z + 23 * s, y = w.height(x, z); o.base(x, y, z, s > 0 ? Math.PI - 0.35 : 0.35); for (const q of [-4, 4]) o.tubo(q, -0.5, 0, 0.2, 0.2, 5.5, { cor: '#6b7073', m: 0.4 }); o.caixa(0, 4.5, 0, 12.4, 4.4, 0.35, { cor: '#101316' }); o.letreiro(0, 5.8, 0.19, 11.6, 1.45, k === 1 ? 'CORRIDA HOJE' : 'GGAMES RACING', 0.35); w.addSolid(x, z, 1); });
  { let u = 0; for (let i = 30; i < serra.pts.length - 30; i += 5) { const a = serra.pts[i - 12], b = serra.pts[i], c = serra.pts[i + 12], k = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x); if (Math.abs(k) < 260 || i - u < 5) continue; u = i; const s = k > 0 ? 1 : -1, l = Math.hypot(c.x - a.x, c.z - a.z), x = b.x + ((c.z - a.z) / l) * s * 7.6, z = b.z - ((c.x - a.x) / l) * s * 7.6, y = w.height(x, z); o.base(x, y, z, Math.atan2(b.x - x, b.z - z)); o.tubo(0, 0, 0, 0.04, 0.04, 1.4, { cor: '#999' }); o.caixa(0, 1, 0.04, 0.6, 0.72, 0.04, { cor: '#e7ae12' }); for (const [m, n] of [[1, 0], [-1, 0]]) for (const f of [0]) { void n; void f; o.face([[-0.16 * m * m, 1.36, 0.07], [0.12, 1.06, 0.07], [0.22, 1.06, 0.07], [-0.06, 1.36, 0.07]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#15181a', [0, 0.6, 0, 0]); } o.face([[-0.06, 1.36, 0.07], [0.22, 1.66, 0.07], [0.12, 1.66, 0.07], [-0.16, 1.36, 0.07]], [[0, 0], [1, 0], [1, 1], [0, 1]], '#15181a', [0, 0.6, 0, 0]); } }
  { // Mirante no alto da serra
    const i = w.perto(serra.pts, 95, -826), p = serra.pts[i], x = p.x + 2, z = p.z + 15, y = p.y + 0.05; w.ramps.push({ x, z, sin: 0, cos: 1, w: 26, l: 16, h: 0, y }); o.base(x, y, z); o.caixa(0, -9, 0, 26, 9, 16, { cor: '#a59a88', lado: T.tijolo, cima: T.calcada, corCima: '#a39d92' }); for (let k = 0; k <= 13; k++) o.caixa(-13 + k * 2, 0, 7.9, 0.1, 1.05, 0.1, { cor: '#e8e2d4' }); o.caixa(0, 1.05, 7.9, 26, 0.09, 0.14, { cor: '#8a5a34' }); o.caixa(0, 0.55, 7.9, 26, 0.05, 0.05, { cor: '#e8e2d4' }); w.addBox(x, z + 7.9, 26, 0.3, 0); L.mirante = { x, z }; for (const k of [-8, 0, 8]) banco(x + k, z + 5.5, 0); }


  { const V = Object.values(L.casas).flatMap((c) => c.vagas); w.canteiros = w.canteiros.filter(([x, z, t]) => !V.some((v) => { const dx = x - v.x, dz = z - v.z, s = Math.sin(v.h), c = Math.cos(v.h), r = t === 'moita' ? 0.4 : 0.6; return Math.abs(dx * c - dz * s) < 1.1 + r && Math.abs(dx * s + dz * c) < 3 + r; })); } // nada brota em cima de vaga
  const m = w.matObra; for (const k of o.malhas(m, { pre: true, corta: (w.cortes = []) })) w.fixo.add(k);
  // De cima para baixo: rua e calçada vêm antes do terreno, que só pinta o que sobrou à vista
  camadas.forEach((c, i) => { const mt = materialObra({ polygonOffset: true, polygonOffsetFactor: -2 - i * 2, polygonOffsetUnits: -4 - i * 4 }); for (const k of c.malhas(mt, { sombra: false, ordem: i - 3 })) w.fixo.add(k); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fios, 3)); const li = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x15181a, transparent: true, opacity: 0.75 })); w.fixo.add(li);
}
