// Esculpe os carros de src/games/mare-alta/formas.js, um arquivo por carro.
// Uso: npm run carros            (todos)
//      npm run carros -- siri    (só um)
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { FORMAS, arred, curve, sst } from '../src/games/mare-alta/formas.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { box, cone, ell, pack, polygonize, smin } from './sdf.mjs';

const smax = (a, b, k) => -smin(-a, -b, k), { abs, hypot, sqrt, max, min, pow } = Math;
const MAT = { corpo: 0, tinta: 1, brilho: 2, fosco: 3, metal: 4, carbono: 5, placa: 6, friso: 7 };

// Distância até um polígono, com cantos arredondados
function poly(pts, r = 0) {
  const inner = arred(pts, r);
  return (x, y) => {
    let m = 1e9, s = 1;
    for (let i = 0, j = inner.length - 1; i < inner.length; j = i++) {
      const [ax, ay] = inner[i], [bx, by] = inner[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = min(1, max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
      m = min(m, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
      const a = y >= ay, b = y < by, c = ex * wy > ey * wx;
      if ((a && b && c) || (!a && !b && !c)) s = -s;
    }
    return s * sqrt(m);
  };
}

export function carroceria(c) {
  const t0 = c.teto, T = curve(c.topo, c.st ?? 0.07), G = curve([[t0[0][0] - 0.12, 0.35], ...t0, [t0.at(-1)[0] + 0.12, 0.35]], c.sg ?? 0.1), B = curve(c.base, 0.05), W = curve(c.planta, 0.14), S = curve(c.perfil, 0.035), F = curve(c.frente, 0.035), R = curve(c.tras, 0.03), CW = curve(c.cab.w, 0.15);
  const zf = c.wb / 2, zr = -c.wb / 2, rad = c.raio, Rf = c.R, Rt = c.Rt || c.R, af = c.vao ?? 0.05;
  const slope = (f, v) => { const d = (f(v + 0.01) - f(v - 0.01)) / 0.02; return sqrt(1 + d * d); };
  const front = (x, y) => F(y) - c.fc * pow(abs(x), c.fp) + (c.nariz?.(abs(x), y) ?? 0), rear = (x, y) => R(y) + c.tc * pow(abs(x), c.tp) - (c.anca?.(abs(x), y) ?? 0);
  const todos = (c.cortes || []).map((k) => ({ ...k, f: poly(k.p, k.r) })), cuts = todos.filter((k) => !k.claro), claros = todos.filter((k) => k.claro);
  const side = (y, z) => {
    let X = W(z) - S(y) + (c.lado?.(y, z) ?? 0);
    for (const [w, r] of [[zf, Rf], [zr, Rt]]) {
      const d = hypot(z - w, y - r), e = r + af;
      X += (c.aba ?? 0.01) * Math.exp(-(((d - e) / 0.05) ** 2)) * sst(0.1, 0.35, y);
      if (c.largo) X += c.largo * sst(e + 0.125, e + 0.1, d) * sst(0.12, 0.3, y);
    }
    return X;
  };
  const liso = (sx, y, z) => {
    const x = abs(sx);
    const t = T(z), w = W(z), Y = t - (c.queda ?? 0.05) * pow(x / w, 2.6) + (c.capo?.(x, z) ?? 0);
    let d = smax((y - Y) / slope(T, z), x - side(y, z), rad.ombro);
    d = smax(d, z - front(x, y), rad.ponta);
    d = smax(d, rear(x, y) - z, rad.pontaT ?? rad.ponta);
    d = smax(d, B(z) - y, rad.base);
    // Cabine
    const k = c.cab, zz = z > 0 ? z + k.wrapF * x * x * sst(0, 0.5, z) : z - k.wrapR * x * x * sst(-0.4, -1.2, z);
    const g = (y - (G(zz) - k.crown * (x / 0.7) ** 2)) / slope(G, zz), h = (x - (CW(z) - k.tumble * (y - k.y) - (k.curva ?? 0.12) * max(0, y - k.y) ** 2)) / sqrt(1 + k.tumble ** 2);
    let cabin = smax(g, h, rad.cab);
    cabin = smax(cabin, (k.y - 0.25) - y, 0.02);
    d = smin(d, cabin, rad.uniao ?? 0.035);
    if (c.extra) d = c.extra(d, x, y, z, { smin, smax, box, cone, ell });
    for (const q of claros) { const o = q.v === 't' ? z - rear(x, y) - q.d : q.v === 'f' ? front(x, y) - q.d - z : side(y, z) - q.d - x; if (q.v === 't' ? z < zr : q.v === 'f' ? z > zf : x > 0.5) d = smax(d, -max(q.v === 'l' ? q.f(z, y) : q.f(x, y), o), q.k ?? 0.01); }
    return d;
  };
  const f = (sx, y, z) => {
    let d = liso(sx, y, z); const x = abs(sx);
    // Entradas de ar, grades e saídas
    for (const q of cuts) {
      let e;
      if (q.v === 'f') { if (z < zf - 0.2) continue; e = max(q.f(x, y), front(x, y) - q.d - z); }
      else if (q.v === 't') { if (z > zr) continue; e = max(q.f(x, y), z - rear(x, y) - q.d); }
      else if (q.v === 'l') { if (x < 0.5) continue; e = max(q.f(z, y), side(y, z) - q.d - x); }
      else { if (y < 0.6) continue; e = max(q.f(x, z), T(z) - (c.queda ?? 0.05) * pow(x / W(z), 3) + (c.capo?.(x, z) ?? 0) - q.d - y); }
      d = smax(d, -e, q.k ?? 0.004);
    }
    // Caixas de roda
    for (const [a, r] of [[zf, Rf], [zr, Rt]]) d = smax(d, -max(hypot(z - a, y - r) - r - af, 0.52 - x), 0.004);
    return d;
  };
  // Prende os vértices perto de uma borda exatamente em cima dela: quina sem serrilhado
  const grad = (x, y, z, e = 0.004) => { const g = [liso(x + e, y, z) - liso(x - e, y, z), liso(x, y + e, z) - liso(x, y - e, z), liso(x, y, z + e) - liso(x, y, z - e)], l = hypot(...g) || 1; return g.map((v) => v / l); };
  const prender = (m, cell) => {
    const R0 = cell * 0.8;
    for (let i = 0; i < m.pos.length; i += 3) {
      let [x, y, z] = m.pos.slice(i, i + 3), eixo = -1;
      if (abs(liso(x, y, z)) > R0) continue;
      for (const [a, r] of [[zf, Rf], [zr, Rt]]) { const h = hypot(z - a, y - r), e = h - r - af; if (abs(e) < R0 && x > 0.6) { const k = (r + af) / h; z = a + (z - a) * k; y = r + (y - r) * k; eixo = 0; } }
      if (eixo < 0) for (const q of cuts) {
        const [u, v, ax] = q.v === 'l' ? [z, y, 0] : q.v === 'c' ? [x, z, 1] : [x, y, 2];
        if ((q.v === 'f' && z < zf - 0.2) || (q.v === 't' && z > zr) || (q.v === 'l' && x < 0.5) || (q.v === 'c' && y < 0.6)) continue;
        const e = q.f(u, v); if (abs(e) > R0) continue;
        const gu = q.f(u + 0.001, v) - q.f(u - 0.001, v), gv = q.f(u, v + 0.001) - q.f(u, v - 0.001), l = hypot(gu, gv) || 1, nu = u - (gu / l) * e, nv = v - (gv / l) * e;
        if (ax === 0) { z = nu; y = nv; } else if (ax === 1) { x = nu; z = nv; } else { x = nu; y = nv; } eixo = ax; break;
      }
      if (eixo < 0) continue;
      const p = [x, y, z]; for (let k = 0; k < 6; k++) { const g = grad(...p); if (abs(g[eixo]) < 0.15) break; p[eixo] -= Math.max(-cell, Math.min(cell, liso(...p) / g[eixo])) * 0.9; }
      if (hypot(p[0] - m.pos[i], p[1] - m.pos[i + 1], p[2] - m.pos[i + 2]) > cell * 2.2) continue;
      const g = grad(...p); for (let k = 0; k < 3; k++) { m.pos[i + k] = p[k]; m.normal[i + k] = g[k]; }
    }
  };
  const top = (x, z) => T(z) - (c.queda ?? 0.05) * pow(abs(x) / W(z), 2.6) + (c.capo?.(abs(x), z) ?? 0);
  return { f, liso, cuts, prender, front, rear, side, top, T, G, W, zf, zr };
}

// Peças soltas: retrovisor, aerofólio, saídas de escape…
const PECAS = {
  retrovisor: (c) => { const z = c.esp?.[0] ?? 0.62, y = c.esp?.[1] ?? 1.02, x = c.esp?.[2] ?? 0.93, m = c.espMat ?? MAT.brilho; if (c.espTipo === 'picape') { const [w, h] = c.espT; return [{ mat: m, cell: 0.009, lo: [x - w - 0.2, y - h - 0.16, z - 0.16], hi: [x + w + 0.04, y + h + 0.05, z + 0.2], k: 0.014, prims: [
    { f: (px, py, pz) => { const u = (px - x) / w, v = (py - y) / h, back = z - 0.05; let d = smax(box([x, y, z], [w + 0.012, h + 0.012, 0.075 - 0.02 * u * u - 0.012 * v * v], 0.034)(px, py, pz), back - pz, 0.01); return max(d, -(max(abs(px - x) - w + 0.006, abs(py - y) - h + 0.006, pz - back - 0.014) - 0.004)); } },
    { f: cone([x - w * 0.55, y - h * 0.72, z + 0.02], [x - w - 0.17, y - h * 0.72 - 0.055, z + 0.05], 0.026, 0.034) }] }]; }
    return c.espTipo === 'redondo' ? [
    { mat: m, cell: 0.012, lo: [x - 0.24, y - 0.14, z - 0.16], hi: [x + 0.16, y + 0.14, z + 0.16], k: 0.02, prims: [{ f: (px, py, pz) => max(ell([x, y, z], [0.125, 0.07, 0.1])(px, py, pz), smax(z - 0.045 - pz, -1, 0.01)) }, { f: cone([x - 0.06, y - 0.04, z], [x - 0.2, y - 0.075, z + 0.02], 0.018, 0.022) }] }] : [
    // Carcaça com ponta, friso no meio e dois braços
    { mat: m, cell: 0.0085, lo: [x - 0.26, y - 0.13, z - 0.14], hi: [x + 0.17, y + 0.12, z + 0.17], k: 0.012, prims: [{ f: (px, py, pz) => { const u = (px - x) / 0.13, t = (c.espAlt ?? 0.062) * (1 - 0.32 * sst(-0.2, 1, u)), back = z - 0.05 - 0.02 * u; let d = smax(ell([x, y, z - 0.02], [0.142, t, 0.118])(px, py, pz) * 1, abs(py - y - 0.004) - t * 0.86, 0.03); d = smax(d, back - pz, 0.012); d = max(d, -(max(abs(px - x) - 0.112, abs(py - y - 0.002) - t * 0.68, pz - back - 0.012) - 0.004)); return smax(d, -(hypot(py - y + 0.028 - (pz - z) * 0.05, max(0, back + 0.02 - pz)) - 0.0035), 0.004); } },
      { f: cone([x - 0.09, y - 0.03, z + 0.01], [x - 0.24, y - 0.05, z + 0.035], 0.013, 0.015) }, { f: cone([x - 0.08, y - 0.05, z + 0.005], [x - 0.24, y - 0.088, z + 0.045], 0.012, 0.016) }] }]; },
  splitter: (c, b) => [{ mat: MAT.brilho, cell: 0.012, lo: [0, 0.09, b.zf + c.R], hi: [1.08, 0.24, 2.7], prims: [{ f: (x, y, z) => { const e = z - (b.front(x, 0.2) + (c.lip ?? 0.035)); return max(smax(smax(e, x - (b.W(z) - 0.005), 0.06), abs(y - (c.lipY ?? 0.145)) - 0.014, 0.018), b.zf + c.R + 0.09 - z); } }] }],
  saia: (c, b) => [{ mat: MAT.brilho, cell: 0.014, lo: [0.5, 0.09, b.zr], hi: [1.05, 0.3, b.zf], prims: [{ f: (x, y, z) => max(abs(y - (c.saiaY ?? 0.175)) - 0.016, x - (b.W(z) - 0.008 + 0.02 * sst(0.2, -0.8, z)), 0.6 - x, z - (b.zf - c.R - 0.07), b.zr + (c.Rt || c.R) + 0.07 - z) - 0.006 }] }],
  // Lábio que nasce da própria tampa: por baixo é sólido, sem vão
  ducktail: (c, b) => { const yb = c.duckY ?? c.topo[1][1], zt = b.rear(0, yb), y0 = c.duck ?? 0.035, w = c.duckW ?? 0.72; return [{ mat: c.duckMat ?? MAT.brilho, cell: 0.012, lo: [0, yb - 0.16, zt - 0.09], hi: [w + 0.06, yb + 0.2, zt + 0.5], prims: [{ f: (x, y, z) => { const q = z - b.rear(x, yb) + 0.014 + y0 * 0.35, top = b.T(z) - (c.queda ?? 0.05) * pow(abs(x) / b.W(z), 2.6) + 0.002 + y0 * sst(0.24, 0.02, q) - 0.075 * sst(w - 0.2, w + 0.02, x); return smax(max(y - top, q - 0.24, -0.012 - b.liso(x, y, z), yb - 0.075 + 0.5 * q - y), max(-q, x - w), 0.012); } }] }]; },
  placa: (c, b) => { const [y0, w] = c.placaF, z0 = b.front(0, y0) + 0.012; return [{ mat: MAT.placa, cell: 0.012, lo: [0, y0 - w * 0.16, z0 - 0.05], hi: [w * 0.56, y0 + w * 0.16, z0 + 0.03], prims: [{ f: (x, y, z) => box([0, y0, 0], [w / 2, w * 0.145, 0.006], 0.004)(x, y, z - z0 + 0.12 * x * x) }] }]; },
  escapes: (c, b) => tubos(c, b, c.escX, c.escR ?? 0.05),
  // Relevo: um desenho em qualquer vista vira peça sólida que acompanha a lataria. `a` = de quanto até quanto para fora
  relevo: (c, b) => c.relevo.map((q) => {
    const g = poly(q.p, q.r ?? 0.015), F = (q.furos || []).map((h) => poly(h, q.rf ?? 0.015)), us = q.p.map((v) => v[0]), vs = q.p.map((v) => v[1]), A = typeof q.a === 'function' ? q.a : () => q.a, k = q.k ?? 0.01, u0 = min(...us), u1 = max(...us), v0 = min(...vs), v1 = max(...vs);
    const S = { f: (x, y, z) => z - b.front(x, y), t: (x, y, z) => b.rear(x, y) - z, l: (x, y, z) => x - b.side(y, z), c: (x, y, z) => y - b.top(x, z) }[q.v], uv = { f: (x, y) => [x, y], t: (x, y) => [x, y], l: (x, y, z) => [z, y], c: (x, y, z) => [x, z] }[q.v];
    const E = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const u = max(q.v === 'l' ? -9 : 0, u0) + ((u1 - max(q.v === 'l' ? -9 : 0, u0)) * i) / 8, v = v0 + ((v1 - v0) * j) / 8, [a0, a1] = A(u, v), s = { f: () => b.front(u, v), t: () => -b.rear(u, v), l: () => b.side(v, u), c: () => b.top(u, v) }[q.v](); E.push(s + a0, s + a1); }
    const e0 = min(...E) - 0.03, e1 = max(...E) + 0.03, m = 0.03, X = [u0 <= 0 ? 0 : u0 - m, u1 + m], Y = [v0 - m, v1 + m];
    const [lo, hi] = { f: [[X[0], Y[0], e0], [X[1], Y[1], e1]], t: [[X[0], Y[0], -e1], [X[1], Y[1], -e0]], l: [[max(0.3, e0), Y[0], u0 - m], [e1, Y[1], u1 + m]], c: [[X[0], e0, Y[0]], [X[1], e1, Y[1]]] }[q.v];
    return { mat: MAT[q.m ?? 'fosco'], cell: q.cell ?? (q.m === 'friso' ? 0.0085 : 0.011), alvo: 0.3, lo, hi, prims: [{ f: (x, y, z) => { const w = uv(x, y, z), [a0, a1] = A(...w), s = S(x, y, z); let d = smax(g(...w), max(s - a1, a0 - s), k); for (const h of F) d = smax(d, -h(...w), 0.012); return d; } }] };
  }),
  // Para-choque: casca grossa em volta da ponta do carro, com furos
  choque: (c, b) => c.choque.map((q) => {
    const F = (q.furos || []).map((h) => poly(h, q.rf ?? 0.02)), s = q.v === 'f' ? 1 : -1, L = c.wb / 2 + 1.6, k = q.k ?? 0.03; // q.z = onde começa, perto da roda
    return { mat: MAT[q.m ?? 'fosco'], alvo: 0.16, cell: q.cell ?? 0.014, lo: [0, q.y[0] - 0.04, s > 0 ? q.z - 0.03 : -L], hi: [1.2, q.y[1] + 0.04, s > 0 ? L : -q.z + 0.03], prims: [{ f: (x, y, z) => { const l = b.liso(x, y, z), y0 = q.y[0] + (q.sobe ?? 0) * x * x, y1 = q.y[1] + (q.sobe1 ?? 0) * x * x; let d = smax(smax(l - q.t, y - y1, k), y0 - y, k); d = smax(d, q.z - s * z, 0.012); for (const h of F) if (s * z > c.wb / 2 + 0.55) d = smax(d, -h(x, y), 0.008); return max(d, -0.02 - l); } }] };
  }),
  // Alargadores de plástico em volta das rodas
  abas: (c, b) => [b.zf, b.zr].map((w, i) => { const r = i ? c.Rt || c.R : c.R, a = r + (c.vao ?? 0.05), L = c.abaL ?? 0.05, H = c.abaH ?? 0.1; return { mat: MAT[c.abaM ?? 'fosco'], alvo: 0.16, cell: 0.013, lo: [0.6, 0.3, w - a - 0.2], hi: [1.24, r + a + 0.2, w + a + 0.2], prims: [{ f: (x, y, z) => { const d = hypot(z - w, y - r) - a, dq = pow(pow(abs(z - w), 3.2) + pow(max(0, y - r), 3.2), 1 / 3.2) - a, s = b.liso(x, y, z); return max(smax(smax(s - L * sst(H * 1.25, H * 0.35, dq), -d - 0.004, 0.014), smax(dq - H, (c.abaY ?? 0.42) - y, 0.01), 0.012), -0.03 - s); } }] }; }),
  // Chassi, eixos e diferencial, que aparecem por baixo da picape
  chassi: (c, b) => { const R = c.R, y = c.chaoY ?? 0.5, zf = b.zf, zr = b.zr; return [{ mat: MAT.fosco, alvo: 0.16, cell: 0.02, lo: [0, 0.18, zr - 1.0], hi: [0.9, y + 0.16, zf + 0.75], k: 0.02, prims: [
    { f: box([0.44, y, (zf + zr) / 2 - 0.15], [0.045, 0.06, (zf - zr) / 2 + 0.75], 0.015) }, { f: cone([0, R, zr], [0.8, R, zr], 0.045) }, { f: ell([0.04, R, zr], [0.17, 0.155, 0.16]) }, { f: cone([0.02, R, zr], [0.08, y, zf - 0.6], 0.035) },
    { f: cone([0.3, R - 0.06, zf - 0.05], [0.8, R - 0.1, zf], 0.032) }, { f: cone([0.3, R - 0.06, zf + 0.2], [0.8, R - 0.1, zf], 0.028) }, { f: box([0, R + 0.02, zf], [0.34, 0.09, 0.3], 0.04) }, { f: cone([0.62, R - 0.08, zr + 0.1], [0.55, y + 0.12, zr + 0.28], 0.032) }, { f: cone([0.44, y, zr + 0.75], [0.6, R - 0.05, zr], 0.028) }] }]; },
  estribo: (c, b) => { const [y0, x0, z0, z1] = c.estribo; return [{ mat: MAT.fosco, cell: 0.012, lo: [0.55, y0 - 0.07, z0 - 0.04], hi: [x0 + 0.1, y0 + 0.16, z1 + 0.04], k: 0.02, prims: [{ f: (x, y, z) => smax(box([x0, y0, (z0 + z1) / 2], [0.078, 0.026, (z1 - z0) / 2], 0.022)(x, y, z), -(max(abs(x - x0) - 0.045, abs(((z * 14) % 1 + 1) % 1 - 0.5) / 14 - 0.022, y0 + 0.021 - y)), 0.004) }, ...[0.12, 0.5, 0.88].map((t) => ({ f: cone([x0 - 0.05, y0, z0 + (z1 - z0) * t], [x0 - 0.3, y0 + 0.08, z0 + (z1 - z0) * t], 0.02) }))] }]; },
  // Lanterninhas do teto das picapes grandes
  marcas: (c, b) => { const g = (x, z) => { let y = 2.3; for (let k = 0; k < 70; k++) y -= b.liso(x, y, z) * 0.7; return y; }; return c.marcas.map(([x, z]) => { const y = g(x, z); return { mat: MAT.brilho, cell: 0.008, lo: [x ? x - 0.09 : 0, y - 0.04, z - 0.09], hi: [x + 0.09, y + 0.06, z + 0.09], prims: [{ f: ell([x, y, z], [0.058, 0.026, 0.05]) }] }; }); },
  // Santo-antônio: arco tubular na frente da caçamba
  arco: (c, b) => { const [z, x, y0, y1] = c.arco; return [{ mat: MAT.brilho, cell: 0.014, lo: [0, y0 - 0.12, z - 1.1], hi: [x + 0.12, y1 + 0.1, z + 0.16], k: 0.03, prims: [{ f: cone([0, y1, z], [x - 0.2, y1 - 0.012, z], 0.034) }, { f: cone([x - 0.2, y1 - 0.012, z], [x - 0.07, y1 - 0.11, z], 0.034) }, { f: cone([x - 0.07, y1 - 0.11, z], [x, y0, z - 0.02], 0.034) }, { f: cone([x - 0.08, y1 - 0.13, z], [x, y0 + 0.02, z - 0.85], 0.032) }, { f: cone([0, y1 - 0.24, z], [x - 0.05, y1 - 0.24, z], 0.02) }, ...[0.16, 0.42].map((q) => ({ f: cone([q, y1 - 0.24, z], [q, y1, z], 0.016) })), { f: box([x, y0, z - 0.42], [0.05, 0.016, 0.5], 0.012) }] }]; },
  // Lâminas dentro da grade principal
  laminas: (c, b) => { const q = b.cuts[c.laminaDe ?? 0], ys = q.p.map((v) => v[1]), y0 = min(...ys), n = c.laminaN ?? 9, st = (max(...ys) - y0) / n, gr = c.laminaG ?? 0.0075; return [{ mat: MAT[c.laminaM ?? 'brilho'], cell: c.laminaCel ?? 0.009, lo: [0, y0 - 0.03, b.zf + 0.4], hi: [max(...q.p.map((v) => v[0])) + 0.05, max(...ys) + 0.03, max(b.front(0, y0), b.front(0, max(...ys))) + 0.06],
    prims: [{ f: (x, y, z) => { const e = q.f(x, y), s = z - b.front(x, y), k = c.laminaPe ? x / 0.031 + 0.1 : (y - y0) / st, sp = c.laminaPe ? 0.031 : st; return min(max(e + 0.004, abs(k - Math.floor(k) - 0.5) * sp - (c.laminaPe && !c.laminaG ? 0.0055 : gr), abs(s + 0.026) - 0.013) - 0.002, c.laminaAro === false ? 9 : max(abs(e - 0.001) - (c.laminaG ? 0.009 : 0.0055), abs(s - 0.001) - 0.012) - 0.002); } }] }]; },
  puxador: (c, b) => (Array.isArray(c.puxador[0]) ? c.puxador : [c.puxador]).flatMap(([z0, y0]) => { return [{ mat: MAT.tinta, cell: 0.008, lo: [0.6, y0 - 0.05, z0 - 0.16], hi: [1.12, y0 + 0.05, z0 + 0.16], prims: [{ f: (x, y, z) => { const s = b.liso(x, y, z), u = (z - z0) / 0.112, h = 0.017 * sqrt(max(0.05, 1 - u * u * 0.75)); return max(smax(smax(abs(s - 0.008) - 0.007, abs(y - y0 - z * 0.02 + z0 * 0.02) - h, 0.008), abs(z - z0) - 0.112, 0.012), -0.01 - s); } }] }]; }),
  barbatana: (c, b) => { const z0 = c.barbatana, y0 = b.G(z0) - 0.012; return [{ mat: MAT.brilho, cell: 0.008, lo: [0, y0 - 0.03, z0 - 0.14], hi: [0.05, y0 + 0.09, z0 + 0.14], prims: [{ f: (x, y, z) => { const t = (z0 + 0.1 - z) / 0.2, h = 0.062 * sst(0, 0.85, t); return smax(smax(y - y0 - h, x - 0.02 * (1 - 0.7 * (y - y0) / 0.07) * sst(-0.02, 0.35, t), 0.012), max(z0 - 0.095 - z + (y - y0) * 0.35, y0 - 0.03 - y), 0.01); } }] }]; },
  limpadores: (c, b) => { const g = (x, z) => { let y = c.alto ?? 1.4; for (let k = 0; k < 70; k++) y -= b.liso(x, y, z) * 0.7; return y + 0.012; }, z1 = c.limpa ?? 1.06, A = [[-0.1, z1], [0.18, z1 - 0.055], [0.46, z1 - 0.085], [0.62, z1 - 0.13]].map(([x, z]) => [x, g(x, z), z]); return [{ mat: MAT.fosco, cell: 0.0085, lo: [0.0, min(...A.map((q) => q[1])) - 0.06, z1 - 0.3], hi: [0.75, max(...A.map((q) => q[1])) + 0.06, z1 + 0.1], prims: [0, 1, 2].map((i) => ({ f: cone(A[i], A[i + 1], 0.0085) })) }]; },
  difusor: (c, b) => { const z0 = b.rear(0, 0.4); return [{ mat: MAT.fosco, cell: 0.02, lo: [0, 0.12, z0 - 0.1], hi: [0.6, 0.42, z0 + 0.6], prims: (c.aletas ?? [0.08, 0.24]).map((x) => ({ f: box([x, 0.265, z0 + 0.13], [0.007, 0.075, 0.17], 0.006, [-0.32, 0, 0]) })) }]; },
};
// ── Peças da oficina ──
const KITS = {
  // Pista: lábio longo, aletas no para-choque, saia larga e difusor alto
  pista: (c, b) => [
    { mat: MAT.carbono, cell: 0.013, lo: [0, 0.07, b.zf + c.R], hi: [1.12, 0.26, 2.8], prims: [{ f: (x, y, z) => { const e = z - (b.front(x, 0.2) + 0.085), w = b.W(z) + 0.02; return min(max(smax(smax(e, x - w, 0.05), abs(y - (c.lipY ?? 0.145) + 0.015) - 0.013, 0.017), b.zf + c.R + 0.07 - z), max(abs(x - w) - 0.007, y - 0.225 + 0.1 * sst(b.zf + c.R + 0.4, b.zf + c.R + 0.1, z), (c.lipY ?? 0.145) - 0.015 - y, z - b.front(x, 0.2) - 0.01, b.zf + c.R + 0.09 - z) - 0.003); } }] },
    { mat: MAT.carbono, cell: 0.012, lo: [0.55, 0.25, b.zf + c.R], hi: [1.12, 0.66, 2.7], prims: [0, 1].map((i) => ({ f: (x, y, z) => { const y0 = 0.36 + i * 0.13 + (z - b.zf) * -0.22 + 0.11, s = b.liso(x, y, z); return max(abs(y - y0) - 0.005, s - 0.085 * sst(b.zf + c.R + 0.42, b.zf + c.R + 0.12, z), -0.02 - s, b.zf + c.R + 0.075 - z, z - b.zf - c.R - 0.42) - 0.003; } })) },
    { mat: MAT.carbono, cell: 0.014, lo: [0.5, 0.07, b.zr], hi: [1.16, 0.34, b.zf], prims: [{ f: (x, y, z) => { const w = b.W(z) + 0.055 * sst(0.7, -0.7, z), y0 = (c.saiaY ?? 0.175) - 0.02, z0 = b.zr + (c.Rt || c.R) + 0.07; return min(max(abs(y - y0) - 0.01, x - w, 0.6 - x, z - (b.zf - c.R - 0.07), z0 - z), max(abs(x - w + 0.006) - 0.006, y - y0 - 0.1 * sst(z0 + 0.34, z0 + 0.06, z), y0 - y, z0 - z, z - z0 - 0.36)) - 0.005; } }] },
    { mat: MAT.carbono, cell: 0.015, lo: [0, 0.08, -2.8], hi: [0.85, 0.46, -1.7], prims: [{ f: (x, y, z) => { const zt = b.rear(0, 0.35), y0 = 0.16 + (b.zr - 0.45 - z) * 0.28; return max(abs(y - y0) - 0.008, x - 0.66, zt - 0.09 - z, z - b.zr + 0.42) - 0.004; } }, ...[0.12, 0.34, 0.62].map((x0) => ({ f: (x, y, z) => { const zt = b.rear(0, 0.35), y0 = 0.16 + (b.zr - 0.45 - z) * 0.28; return max(abs(x - x0) - 0.006, y0 - 0.075 - y, y - y0, zt - 0.1 - z, z - b.zr + 0.5) - 0.003; } }))] },
  ],
  // Largo: para-lamas parafusados
  largo: (c, b) => [b.zf, b.zr].flatMap((w, i) => {
    const r = i ? c.Rt || c.R : c.R, a = r + (c.vao ?? 0.05), L = 0.052 + i * 0.012;
    return [{ mat: MAT.tinta, cell: 0.014, lo: [0.55, 0.13, w - a - 0.2], hi: [1.28, r + a + 0.2, w + a + 0.2], ao: 1, prims: [{ f: (x, y, z) => { const d = hypot(z - w, y - r) - a, s = b.liso(x, y, z), e = L * sst(0.125, 0.0, d) ** 0.7; return smax(smax(s - e, -d - 0.004, 0.012), smax(d - 0.125, 0.15 - y, 0.01), 0.006) ; } }].map((p) => ({ f: (x, y, z) => max(p.f(x, y, z), -0.02 - b.liso(x, y, z)) })) },
      { mat: MAT.metal, cell: 0.007, lo: [0.55, 0.2, w - a - 0.2], hi: [1.28, r + a + 0.2, w + a + 0.2], prims: [0.35, 0.85, 1.35, 1.79, 2.29, 2.79].map((t) => { const y = r + Math.sin(t) * (a + 0.097), z = w + Math.cos(t) * (a + 0.097); let x = 1.24; for (let k = 0; k < 50; k++) x -= max(0.0008, b.liso(x, y, z) * 0.8); return { f: ell([x + 0.012, y, z], [0.007, 0.011, 0.011]) }; }) }];
  }),
};
function tubos(c, b, xs, r) {
  const y = c.escY ?? 0.3, z = b.rear(xs[0], y) - 0.02 + (c.escZ ?? 0);
  const o = c.escOval ?? 1; return [
    { mat: MAT.metal, cell: 0.0095, lo: [0, y - 0.1, z - 0.06], hi: [max(...xs) + 0.13, y + 0.1, z + 0.24], prims: xs.map((x) => ({ f: (px, py, pz) => { const q = hypot((px - x) / o, py - y); return min(max(abs(q - r) - 0.0045, z - pz, pz - z - 0.2), hypot(q - r, pz - z) - 0.0085) - 0.001; } })) },
    { mat: MAT.fosco, cell: 0.012, lo: [0, y - 0.1, z], hi: [max(...xs) + 0.13, y + 0.1, z + 0.24], prims: xs.map((x) => ({ f: (px, py, pz) => max(hypot((px - x) / o, py - y) - r + 0.002, z + 0.075 - pz, pz - z - 0.19) })) }];
}

// Menos triângulos onde a lataria é lisa, sem mexer nas quinas nem nas normais.
function simplificar(m, alvo, erro) {
  const pos = Float32Array.from(m.pos), nrm = Float32Array.from(m.normal), idx = Uint32Array.from(m.idx);
  const [q] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nrm, 3, [0.35, 0.35, 0.35], null, Math.floor((idx.length * alvo) / 3) * 3, erro, ['LockBorder']);
  const map = new Map(), out = { pos: [], normal: [], idx: [] };
  for (const v of q) { if (!map.has(v)) { map.set(v, map.size); out.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); out.normal.push(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]); } out.idx.push(map.get(v)); }
  return out;
}

function esculpir(b, layers, cell, small) {
  const out = { pos: [], normal: [], idx: [], mat: [], ao: [], si: [], fundo: [] };
  for (const L of layers) {
    const corpo = L.mat === MAT.corpo ; L.cell = corpo ? cell : L.cell * (small ? 2.4 : 1);
    if (L.lo[0] === 0) L.lo[0] = -L.cell / 2;
    let m = polygonize(L, L.cell, L.lo, L.hi);
    if (L.lo[0] < 0) for (let i = 0; i < m.pos.length; i += 3) if (abs(m.pos[i]) < L.cell * 0.3) { m.pos[i] = 0; m.normal[i] = 0; }
    if (corpo) b.prender(m, L.cell);
    m = simplificar(m, small ? 0.5 : corpo ? 0.16 : L.alvo ?? 0.35, small ? 0.01 : corpo ? 0.0012 : 0.002);
    const base = out.pos.length / 3;
    for (let i = 0; i < m.pos.length; i += 3) {
      const [x, y, z] = m.pos.slice(i, i + 3), [nx, ny, nz] = m.normal.slice(i, i + 3);
      if (Number.isNaN(x + y + z)) throw new Error('forma inválida');
      out.pos.push(x, y, z); out.normal.push(nx, ny, nz);
      let occ = 0; const far = corpo ? 0.16 : 0.06;
      for (let s = 1; s <= 5; s++) { const e = (s / 5) * far; occ += max(0, e - b.f(x + nx * e, y + ny * e, z + nz * e)) / e / 5; }
      out.ao.push(max(0.1, 1 - occ * 1.1) * (0.55 + 0.45 * sst(0.1, 0.5, y + ny * 0.2)));
      out.mat.push(L.mat * 32 + (corpo ? Math.round(31 * sst(0.001, 0.02, -b.liso(x, y, z))) : 0)); // material + quanto está dentro de um recorte
    }
    for (const v of m.idx) out.idx.push(v + base);
  }
  return out;
}

await MeshoptSimplifier.ready;
const only = process.argv.slice(2);
for (const [id, c] of Object.entries(FORMAS)) {
  if (only.length && !only.includes(id)) continue;
  const t = Date.now(), b = carroceria(c), len = c.comp ?? c.wb / 2 + 1.35, W = c.meia ?? 1.12, H = c.alto ?? 1.62, fino = process.env.RAPIDO ? 0.022 : c.cel ?? 0.0145, parts = (l) => l.flatMap((p) => (typeof p === 'function' ? p(c, b, { MAT, box, cone, ell, smax, smin, sst, max, min, abs, hypot }) : PECAS[p](c, b)));
  const corpo = (cell) => ({ mat: MAT.corpo, cell, lo: [-cell / 2, 0.06, -len], hi: [W, H, len], prims: [{ f: b.f }] });
  const all = {
    corpo: esculpir(b, [corpo(0), ...parts(c.pecas)].map((L, i) => (i ? L : corpo(fino))), fino),
    longe: esculpir(b, [corpo(0.045), ...parts([...c.pecas, ...c.kit])], 0.045, true),
    original: esculpir(b, parts(c.kit)), pista: esculpir(b, c.picape ? parts(c.kit) : KITS.pista(c, b)), largo: esculpir(b, KITS.largo(c, b)), pato: esculpir(b, c.picape ? PECAS.arco(c, b) : PECAS.ducktail(c, b)),
  };
  const gz = gzipSync(pack(all, true), { level: 9 });
  writeFileSync(new URL(`../src/assets/malhas/carro-${id}.bin`, import.meta.url), gz);
  console.log(id, Object.entries(all).map(([k, m]) => `${k} ${m.idx.length / 3}`).join(', '), 'triângulos;', (gz.length / 1024) | 0, 'KB', `(${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
