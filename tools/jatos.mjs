// Esculpe os aviões de src/games/caca-livre/formas.js: `npm run jatos` (ou `npm run jatos carcara`).
// Corpo, motores e asas são soldados numa pele só, com a entrada de ar e a cabine escavadas de verdade.
import { writeFileSync } from 'node:fs';
import { FORMAS, curva } from '../src/games/caca-livre/formas.js';
import { polygonize, cone, ell, box } from './sdf.mjs';
import { empacota, simplifica } from './compacta.mjs';

const { abs, max, min, sqrt, pow, hypot, sin, cos, PI } = Math;
// Materiais, na mesma ordem de MATERIAL em src/games/caca-livre/jatos.js
export const M = { tinta: 0, escuro: 1, metal: 2, radome: 3, aro: 4, capacete: 5, visor: 6, macacao: 7, banco: 8, trem: 9, pneu: 10, luz: 11 };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const sst = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Corpo de seções: distância aproximada, certa perto da pele */
function loft(secs, x0 = 0, folga = 0) {
  const c = curva(secs), z0 = secs[0][0], z1 = secs.at(-1)[0], R = max(...secs.map((s) => max(s[1], s[3], s[4]))) + 0.1, y0 = min(...secs.map((s) => s[2] - s[4])), y1 = max(...secs.map((s) => s[2] + s[3]));
  const f = (x, y, z) => {
    x = abs(x - x0); const fora = max(x - R, y0 - y, y - y1, z0 - z, z - z1); if (fora > 0.9) return fora;
    const o = c(z), w = max(0.012, o[0] + folga), h = max(0.012, (y > o[1] ? o[2] : o[3]) + folga), n = o[4], X = x / w, Y = abs(y - o[1]) / h;
    if (X + Y < 1e-6) return -min(w, h); const xn = pow(X, n), yn = pow(Y, n), F = pow(xn + yn, 1 / n), q = pow(F, 1 - n), gx = (q * (X > 0 ? xn / X : 0)) / w, gy = (q * (Y > 0 ? yn / Y : 0)) / h, d = (F - 1) / max(hypot(gx, gy), 0.2 / max(w, h));
    return max(d, z0 - z, z - z1);
  };
  f.c = c; f.z0 = z0; f.z1 = z1; return f;
}
/** Asa com perfil fino, borda da frente em qualquer desenho */
function asa(a, grosso = 0.017) {
  const g = (a.giro * PI) / 180, C = cos(g), S = sin(g), E = a.est, s1 = E.at(-1)[0], zmin = min(...E.map((e) => e[1])), zmax = max(...E.map((e) => e[2]));
  return (x, y, z) => {
    const px = x - a.x, py = y - a.y, s = px * C + py * S, n = abs(-px * S + py * C), fora = max(n - 0.5, zmin - z, z - zmax, s - s1, -s - 0.2); if (fora > 0.8) return fora;
    let i = 0; while (i < E.length - 2 && s > E[i + 1][0]) i++; const A = E[i], B = E[i + 1], L = B[0] - A[0], t = max(0, min(1, (s - A[0]) / L)), le = A[1] + (B[1] - A[1]) * t, te = A[2] + (B[2] - A[2]) * t, c = te - le, u = max(0, min(1, (z - le) / c));
    const m = (A[3] + (B[3] - A[3]) * t) * c * 0.5 * pow(4 * u * (1 - u) + 1e-6, 0.72) * (1 + 0.35 * (0.5 - u)) + grosso * (a.fino ?? 1), sl = (B[1] - A[1]) / L, st = (B[2] - A[2]) / L;
    return smax(n - m, max((le - z) / sqrt(1 + min(sl * sl, 9)), (z - te) / sqrt(1 + min(st * st, 9)), -s - 0.05, s - s1), 0.02);
  };
}

function esculpe(L, { alvo = 0.3, erro = 0.0004, espelha = true, ao = null, fim = null } = {}) {
  const cel = L.cell; if (espelha) L.lo[0] = -cel / 2;
  let m = polygonize(L, cel, L.lo, L.hi);
  if (espelha) for (let i = 0; i < m.pos.length; i += 3) if (abs(m.pos[i]) < cel * 0.55) { m.pos[i] = 0; const [, b, c] = [0, m.normal[i + 1], m.normal[i + 2]], l = hypot(b, c) || 1; m.normal[i] = 0; m.normal[i + 1] = b / l; m.normal[i + 2] = c / l; }
  const f = L.prims[0].f, n = m.pos.length / 3; m.mat = new Array(n); m.ao = new Array(n);
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], a = m.normal[i * 3], b = m.normal[i * 3 + 1], c = m.normal[i * 3 + 2]; let oc = 0; const g = ao || f, S = L.ao ?? 0.7;
    for (let s = 1; s <= 6; s++) { const h = pow(s / 6, 1.6) * S; oc += max(0, h - max(0, g(x + a * h, y + b * h, z + c * h))) / h / 6; }
    m.ao[i] = max(0.05, 1 - oc * 1.15); m.mat[i] = L.pinta ? L.pinta(x, y, z, [a, b, c]) : L.mat; if (Number.isNaN(x + a)) throw new Error('forma inválida');
  }
  if (fim) m.idx = fim(m);
  return simplifica({ ...m, si: [] }, alvo, erro);
}

function jato(id, c) {
  const corpo = loft(c.corpo), dutos = [], nac = c.naceles.map((n) => { // a entrada de ar é cortada inclinada e escavada por dentro
    const f = loft(n.secs, n.x), z0 = n.secs[0][0], lab = id === 'baleia' ? 0.2 : 0.066, corte = (x, y, z) => { const o = f.c(z0); return (z0 + 0.06 + (o[1] + o[2] - y) * n.rasga * 0.5 - z) * 0.85; };
    const den = loft(n.secs.map((s, i) => (i ? s : [s[0] - 0.6, ...s.slice(1)])), n.x, -lab), q = (x, y, z) => max(den(x, y, z), z - z0 - (id === 'baleia' ? 1.1 : 2.6)); q.z0 = z0; dutos.push(q);
    return { f: (x, y, z) => smax(smax(f(x, y, z), corte(x, y, z), 0.02), -q(x, y, z), 0.03), n, z0 };
  });
  const asas = c.asas.map((a) => ({ f: asa(a.id === 'raiz' ? { ...a, est: a.est.map((e, i) => (i < a.est.length - 1 ? e : [e[0], e[1], e[2], e[3] * 0.55])) } : a, id === 'baleia' ? 0.05 : 0.017), k: a.id === 'raiz' ? 0.3 : a.id === 'asa' ? 0.16 : 0.09 })), moveis = c.moveis.map((a) => ({ ...a, f: asa(a) }));
  const vidro = loft(c.vidro), pi = c.peitoril, pil = c.pilones.map(([x, z0, z1]) => { const y0 = c.asas.find((a) => a.id === 'asa')?.y ?? 0.3, zc = (z0 + z1) / 2, h = (z1 - z0) / 2; return (px, py, pz) => { const u = (pz - zc) / h; if (abs(u) > 1.4 || abs(px - x) > 0.5) return max(abs(pz - zc) - h, abs(px - x) - 0.05); return smax(smax(abs(px - x) - 0.052 * sqrt(max(0.02, 1 - u * u)), abs(py - (y0 - 0.275)) - 0.24 + max(0, -u) * 0.05, 0.03), abs(pz - zc) - h, 0.03); }; });
  const tri = c.trilhos.map((t) => cone(t.de, t.ate, t.r)), solto = [...pil, ...tri];
  const cheio = (x, y, z) => {
    let d = corpo(x, y, z); for (const n of nac) d = smin(d, n.f(x, y, z), max(0.03, n.n.solda * sst(n.z0 + 0.1, n.z0 + 2.4, z) + 0.03)); for (const a of asas) d = smin(d, a.f(x, y, z), a.k); for (const s of solto) d = smin(d, s(x, y, z), 0.04); return d;
  };
  const casco = (x, y, z) => { // tira os dutos e a cabine
    let d = cheio(x, y, z);
    if (c.piloto) { const v = vidro(x, y, z); if (v < 0.5) d = smax(d, -max(v + 0.035, pi - 0.62 - y, z - c.vidro.at(-3)[0] - 0.35), 0.02); }
    return d;
  };
  const aro = (x, y, z) => { const v = vidro(x, y, z); return c.piloto ? max(abs(v + 0.012) - 0.04, min(abs(z - c.arcoZ) - 0.045, abs(y - pi) - 0.05, max(z - c.vidro.at(-3)[0] - 5, c.vidro.at(-3)[0] - 0.05 - z)), pi - 0.07 - y) : 9; };
  const lo = () => [0, c.baixo - 0.3, -c.comp / 2 - 2], hi = () => [c.meia + 0.15, c.altura + 0.3, c.comp / 2 + 1.4], tudo = (x, y, z) => { let d = casco(x, y, z); for (const m of moveis) d = min(d, m.f(x, y, z)); return d; };
  const Z = c.corpo[0][0], pinta = (x, y, z) => { for (const q of dutos) if (q(x, y, z) < 0.02 && z > q.z0 + 0.12 && (corpo(x, y, z) > 0.015 || z > q.z0 + 0.5)) return M.escuro; if (c.piloto && vidro(x, y, z) < 0.0 && y < pi + 0.3 && corpo(x, y, z) < -0.03) return M.escuro; if (z < Z + c.comp * 0.105) return M.radome; if (c.bocal && c.naceles.length && z > c.bocal.z - 0.04 && id !== 'baleia') return M.metal; return M.tinta; };
  const out = {}, cel = c.cel * (process.env.RAPIDO ? 1.6 : 1);
  out.corpo = esculpe({ cell: cel, lo: lo(), hi: hi(), prims: [{ f: (x, y, z) => min(casco(x, y, z), aro(x, y, z)) }], pinta: (x, y, z) => (aro(x, y, z) < 0.006 && aro(x, y, z) < casco(x, y, z) ? M.aro : pinta(x, y, z)) }, { alvo: 0.15, erro: 0.0004, ao: tudo });
  for (const m of moveis) { const e = m.est, g = (m.giro * PI) / 180, xs = [m.x, m.x + cos(g) * e.at(-1)[0]], ys = [m.y, m.y + sin(g) * e.at(-1)[0]]; out[m.id] = esculpe({ cell: cel * 0.9, lo: [m.x - 0.2, min(...ys) - 0.3, min(...e.map((q) => q[1])) - 0.1], hi: [max(...xs) + 0.1, max(...ys) + 0.3, max(...e.map((q) => q[2])) + 0.1], prims: [{ f: m.f }], mat: M.tinta }, { alvo: 0.16, erro: 0.0012, espelha: false, ao: tudo }); }
  // Vidro: só a casca de cima
  out.vidro = esculpe({ cell: cel * 0.8, lo: [0, pi - 0.1, c.vidro[0][0] - 0.1], hi: [max(...c.vidro.map((v) => v[1])) + 0.1, max(...c.vidro.map((v) => v[2] + v[3])) + 0.1, c.vidro.at(-1)[0] + 0.1], prims: [{ f: (x, y, z) => max(vidro(x, y, z), pi - 0.03 - y, c.piloto ? -9 : corpo(x, y, z) * -1 - 0.05) }], mat: M.visor }, { alvo: 0.35, erro: 0.0008, ao: () => 9, fim: (m) => { const r = []; for (let i = 0; i < m.idx.length; i += 3) { const t = m.idx.slice(i, i + 3); if (t.every((v) => m.normal[v * 3 + 1] > -0.6)) r.push(...t); } return r; } });
  if (c.piloto) {
    const gente = (z0, y0) => { const p = [ // z0: onde está a cabeça; y0: ombro
      [M.capacete, ell([0, y0 + 0.36, z0], [0.135, 0.15, 0.165])], [M.visor, ell([0, y0 + 0.35, z0 - 0.045], [0.125, 0.085, 0.145])], [M.escuro, ell([0, y0 + 0.265, z0 - 0.13], [0.062, 0.07, 0.075])], [M.escuro, cone([0.03, y0 + 0.23, z0 - 0.16], [0.13, y0 - 0.05, z0 - 0.12], 0.02)],
      [M.macacao, ell([0, y0 - 0.02, z0 + 0.03], [0.24, 0.26, 0.15])], [M.macacao, cone([0.22, y0 + 0.08, z0 + 0.02], [0.3, y0 - 0.2, z0 - 0.1], 0.07, 0.055)], [M.macacao, cone([0.3, y0 - 0.2, z0 - 0.1], [0.24, y0 - 0.24, z0 - 0.38], 0.055, 0.045)], [M.escuro, ell([0.23, y0 - 0.23, z0 - 0.42], [0.045, 0.05, 0.06])],
      [M.banco, box([0, y0 + 0.02, z0 + 0.24], [0.2, 0.5, 0.07], 0.04, [-0.2, 0, 0])], [M.banco, box([0, y0 + 0.42, z0 + 0.25], [0.15, 0.13, 0.09], 0.04)], [M.escuro, box([0, y0 - 0.08, z0 - 0.75], [0.4, 0.2, 0.16], 0.07)], [M.escuro, ell([0, y0 + 0.13, z0 - 0.72], [0.22, 0.1, 0.2])]]; return p; };
    const ps = [...gente(c.piloto[0], c.piloto[1] - 0.02), ...(c.garupa ? gente(c.garupa[0], c.garupa[1] - 0.02) : [])], f = (x, y, z) => { let d = 9; for (const p of ps) d = min(d, p[1](x, y, z)); return max(d, vidro(x, y, z) + 0.03, pi - 0.6 - y); };
    out.miolo = esculpe({ cell: 0.013, lo: [0, pi - 0.65, c.piloto[0] - 1.1], hi: [0.5, pi + 0.7, (c.garupa || c.piloto)[0] + 0.5], prims: [{ f }], ao: 0.3, pinta: (x, y, z) => { let b = 9, m = 1; for (const p of ps) { const d = p[1](x, y, z); if (d < b) { b = d; m = p[0]; } } return m; } }, { alvo: 0.16, erro: 0.002 });
  }
  if (c.trem) {
    const T = c.trem, roda = (cx, cy, cz, r, l) => (x, y, z) => { const q = hypot(y - cy, z - cz) - r + l * 0.4, w = abs(x - cx) - l * 0.6; return min(max(q, w), 0) + hypot(max(q, 0), max(w, 0)) - l * 0.4; }, [zf, rf] = T.frente, [xl, zl, rl] = T.lado, yc = T.chao, P = [
      [M.pneu, roda(0.17, yc + rf, zf, rf, 0.085)], [M.trem, cone([0, yc + rf, zf], [0.12, yc + rf, zf], 0.05)], [M.trem, cone([0, yc + rf, zf], [0, -0.5, zf + 0.12], 0.05, 0.075)], [M.trem, cone([0, yc + rf + 0.45, zf + 0.04], [0, -0.45, zf + 0.95], 0.035)], [M.trem, cone([0, yc + rf + 0.2, zf - 0.1], [0, yc + rf + 0.55, zf - 0.13], 0.025)], [M.luz, ell([0, yc + rf + 0.72, zf - 0.1], [0.07, 0.07, 0.05])],
      [M.pneu, roda(xl, yc + rl, zl, rl, 0.13)], [M.trem, roda(xl + 0.03, yc + rl, zl, rl * 0.52, 0.13)], [M.trem, cone([xl - 0.2, yc + rl, zl], [xl - 0.28, -0.25, zl - 0.15], 0.07, 0.1)], [M.trem, cone([xl - 0.22, yc + rl + 0.4, zl], [xl - 0.65, -0.35, zl - 0.7], 0.045)], [M.trem, cone([xl - 0.22, yc + rl, zl], [xl, yc + rl, zl], 0.06)],
      [M.tinta, box([0.26, -0.92, zf + 0.4], [0.018, 0.28, 0.6], 0.015, [0, 0, 0.12])], [M.tinta, box([xl + 0.12, -0.72, zl - 0.35], [0.018, 0.3, 0.75], 0.015, [0, 0, -0.1])]], f = (x, y, z) => { let d = 9; for (const p of P) d = min(d, p[1](x, y, z)); return d; };
    out.trem = esculpe({ cell: 0.02, lo: [0, yc - 0.05, zf - 0.6], hi: [xl + 0.35, 0.1, zl + 0.7], prims: [{ f }], ao: 0.4, pinta: (x, y, z) => { let b = 9, m = 9; for (const p of P) { const d = p[1](x, y, z); if (d < b) { b = d; m = p[0]; } } return m; } }, { alvo: 0.16, erro: 0.0012 });
  }
  if (c.gancho) out.gancho = esculpe({ cell: 0.02, lo: [0, c.gancho[1] - 0.2, c.gancho[0] - 1.9], hi: [0.2, c.gancho[1] + 0.2, c.gancho[0] + 0.3], prims: [{ f: (x, y, z) => min(cone([0, c.gancho[1] + 0.05, c.gancho[0] - 1.8], [0, c.gancho[1], c.gancho[0]], 0.035)(x, y, z), ell([0, c.gancho[1] - 0.02, c.gancho[0]], [0.09, 0.05, 0.12])(x, y, z)) }], mat: M.trem }, { alvo: 0.3, erro: 0.002 });
  // De longe: tudo junto, poucos triângulos
  const vf = (x, y, z) => max(vidro(x, y, z), pi - y); const semOco = (x, y, z) => { let d = min(cheio(x, y, z), vf(x, y, z)); for (const m of moveis) if (m.id !== 'varre') d = min(d, m.f(x, y, z)); return d; };
  const gordo = (x, y, z) => semOco(x, y, z) - cel * 0.55;
  out.longe = esculpe({ cell: cel * 2.2, lo: lo(), hi: hi(), prims: [{ f: gordo }], pinta: (x, y, z) => (vf(x, y, z) < cel && corpo(x, y, z) > -0.03 && y > pi - 0.02 ? M.visor : pinta(x, y, z)) }, { alvo: 0.055, erro: 0.003 });
  return out;
}

const quais = process.argv.slice(2);
for (const [id, c] of Object.entries(FORMAS)) {
  if (quais.length && !quais.includes(id)) continue; const t = Date.now(), m = jato(id, c), gz = empacota(m, true);
  writeFileSync(new URL(`../src/assets/malhas/jato-${id}.bin`, import.meta.url), gz);
  console.log(id, Object.entries(m).map(([k, v]) => `${k} ${v.idx.length / 3}`).join(', '), 'triângulos;', (gz.length / 1024) | 0, 'KB', `(${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
