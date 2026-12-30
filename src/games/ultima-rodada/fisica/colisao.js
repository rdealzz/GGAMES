import { Posto, caixa, cunha } from './convexo.js';
import { firme, materia } from './materiais.js';

// Mundo parado (paredes, escadas, rampas) e as perguntas que se fazem a ele: até onde dá para ir, onde a bala bate, que altura tem o chão.
// Quem se mexe por conta da física (caixa, porta) entra nas mesmas contas por `moveis`.
let ID = 0; const CEL = 4, SOBRA = 0.002; // SOBRA: distância que se guarda da parede, para o passo seguinte não começar dentro dela

/** Planos de um sólido para o movimento de gente: as faces, a caixa em volta e, nas paredes retas, a quina cortada em 45° que deixa contornar sem enganchar */
export function planosDe(p, quina) {
  const L = [], { WN, WD, forma, W, min, max } = p, poe = (x, y, z, d) => { for (const q of L) if (q[0] * x + q[1] * y + q[2] * z > 0.9999) return; L.push([x, y, z, d]); };
  for (let f = 0; f < forma.nf; f++) poe(WN[f * 3], WN[f * 3 + 1], WN[f * 3 + 2], WD[f]);
  poe(1, 0, 0, max.x); poe(-1, 0, 0, -min.x); poe(0, 1, 0, max.y); poe(0, -1, 0, -min.y); poe(0, 0, 1, max.z); poe(0, 0, -1, -min.z);
  if (quina) for (const x of [-Math.SQRT1_2, Math.SQRT1_2]) for (const z of [-Math.SQRT1_2, Math.SQRT1_2]) { let d = -1e9; for (let i = 0; i < W.length; i += 3) d = Math.max(d, W[i] * x + W[i + 2] * z); poe(x, 0, z, d); }
  return Float64Array.from(L.flat());
}

export class Colisao {
  constructor(w2, d2) {
    this.w2 = w2; this.d2 = d2; this.solidos = []; this.moveis = []; this.nx = Math.ceil((w2 * 2) / CEL) + 2; this.nz = Math.ceil((d2 * 2) / CEL) + 2; this.grade = Array.from({ length: this.nx * this.nz }, () => []); this.vez = 0; this.lista = [];
    this.terra = this.novo(caixa(-w2 - 60, -4, -d2 - 60, w2 + 60, 0, d2 + 60), 'chao', false); // chão do mapa
  }
  novo(forma, feito, vaza) { const p = new Posto(forma); return { id: ++ID, p, min: p.min, max: p.max, planos: planosDe(p, true), feito, vaza, reto: forma.nf === 6 && forma.ne === 3, corpo: null, vez: 0 }; }
  celulas(s, f) { const a = (v, o, n) => Math.min(n - 1, Math.max(0, Math.floor((v + o) / CEL) + 1)); for (let j = a(s.min.z, this.d2, this.nz); j <= a(s.max.z, this.d2, this.nz); j++) for (let i = a(s.min.x, this.w2, this.nx); i <= a(s.max.x, this.w2, this.nx); i++) f(this.grade[j * this.nx + i]); }
  poe(s) { this.solidos.push(s); this.celulas(s, (l) => l.push(s)); return s; }
  tira(s) { const x = (l) => { const i = l.indexOf(s); if (i >= 0) l.splice(i, 1); }; x(this.solidos); this.celulas(s, x); }
  /** `vaza`: barra gente, mas tiro e visão passam (janela) */
  caixa(x0, y0, z0, x1, y1, z1, vaza = false, feito = 'metal') { return this.poe(this.novo(caixa(x0, y0, z0, x1, y1, z1), feito, vaza)); }
  cunha(x0, z0, x1, z1, alt, dx, dz, feito) { return this.poe(this.novo(cunha(x0, z0, x1, z1, alt, dx, dz), feito, false)); }

  /** Tudo que pode encostar nesta caixa. A lista é sempre a mesma: use antes de pedir outra */
  perto(x0, y0, z0, x1, y1, z1, out = this.lista, comMoveis = true) {
    const { nx, nz, w2, d2, grade } = this, v = ++this.vez, c = (q, o, n) => Math.min(n - 1, Math.max(0, Math.floor((q + o) / CEL) + 1)); let n = 0; if (y0 < 0.05) out[n++] = this.terra;
    for (let j = c(z0, d2, nz); j <= c(z1, d2, nz); j++) for (let i = c(x0, w2, nx); i <= c(x1, w2, nx); i++) for (const s of grade[j * nx + i]) {
      if (s.vez === v) continue; s.vez = v; const a = s.min, b = s.max; if (a.x < x1 && b.x > x0 && a.z < z1 && b.z > z0 && a.y < y1 && b.y > y0) out[n++] = s;
    }
    if (comMoveis) for (const s of this.moveis) { const a = s.min, b = s.max; if (a.x < x1 && b.x > x0 && a.z < z1 && b.z > z0 && a.y < y1 && b.y > y0) { s.atualiza(); out[n++] = s; } }
    out.length = n; return out;
  }
  /** Quanto do caminho (dx, dy, dz) um corpo em pé de raio r e altura h anda, com os pés em (x, y, z). Devolve de 0 a 1 em out.t, com a normal e o sólido */
  varre(L, x, y, z, dx, dy, dz, r, h, out, pula = null) {
    out.t = 1; out.s = null; out.x = out.y = out.z = 0;
    for (let k = 0; k < L.length; k++) {
      const s = L[k], N = s.planos; if (s === pula) continue; let ent = -1e9, sai = 1e9, q = -1, fora = false;
      for (let i = 0; i < N.length; i += 4) {
        const nx = N[i], ny = N[i + 1], nz = N[i + 2], a = nx * x + ny * y + nz * z - N[i + 3] - r + ny * (ny > 0 ? r : h - r), b = nx * dx + ny * dy + nz * dz; // o corpo é redondo nas pontas: numa rampa ele encosta, não flutua
        if (a > 0) { fora = true; if (b >= -1e-12) { ent = 2; break; } }
        if (b < -1e-12) { const t = (a - SOBRA) / -b; if (t > ent) { ent = t; q = i; } } else if (b > 1e-12) { const t = -a / b; if (t < sai) sai = t; }
      }
      if (!fora || q < 0 || ent > sai || ent >= out.t) continue; // quem já está dentro é empurrado para fora por `solta`, não travado
      out.t = Math.max(0, ent); out.x = N[q]; out.y = N[q + 1]; out.z = N[q + 2]; out.s = s;
    }
    return out;
  }
  /** Está dentro de alguém? Devolve o sólido e, em out, a saída mais curta */
  dentro(L, x, y, z, r, h, out, so = null) {
    for (let k = 0; k < L.length; k++) {
      const s = L[k], N = s.planos; if (so && !so(s)) continue; let m = -1e9, q = 0;
      for (let i = 0; i < N.length; i += 4) { const ny = N[i + 1], a = N[i] * x + ny * y + N[i + 2] * z - N[i + 3] - r + ny * (ny > 0 ? r : h - r); if (a > m) { m = a; q = i; if (a >= -1e-6) break; } }
      if (m < -1e-6) { out.t = -m; out.x = N[q]; out.y = N[q + 1]; out.z = N[q + 2]; out.s = s; return s; }
    }
    return null;
  }
  cabe(x, y, z, r, h) { return !this.dentro(this.perto(x - r, y, z - r, x + r, y + h, z + r, undefined, false), x, y, z, r, h, TMP); }

  /** Raio até o primeiro sólido. `o` e `d` são {x, y, z}, d com tamanho 1 */
  raio(o, d, max, out, comMoveis = true) {
    const ox = o.x, oy = o.y, oz = o.z, dx = d.x, dy = d.y, dz = d.z; out.t = max; out.s = null; out.x = out.y = out.z = 0;
    if (dy < 0 && oy > 0) { const t = -oy / dy; if (t < max) { out.t = t; out.y = 1; out.s = this.terra; } }
    // Anda de casa em casa na grade e para quando a próxima já está além do que se achou
    const { nx, nz, grade } = this, v = ++this.vez, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, px = (ox + this.w2) / CEL + 1, pz = (oz + this.d2) / CEL + 1, tx = Math.abs(dx) < 1e-9 ? 1e18 : CEL / Math.abs(dx), tz = Math.abs(dz) < 1e-9 ? 1e18 : CEL / Math.abs(dz);
    let i = Math.floor(px), j = Math.floor(pz), ax = tx > 1e17 ? 1e18 : (dx > 0 ? i + 1 - px : px - i) * tx, az = tz > 1e17 ? 1e18 : (dz > 0 ? j + 1 - pz : pz - j) * tz, t = 0;
    while (t < out.t) {
      if (i >= 0 && j >= 0 && i < nx && j < nz) { const l = grade[j * nx + i]; for (let k = 0; k < l.length; k++) { const s = l[k]; if (s.vez === v) continue; s.vez = v; if (!s.vaza) fura(s, ox, oy, oz, dx, dy, dz, out); } } else if ((i < 0 && sx < 0) || (j < 0 && sz < 0) || (i >= nx && sx > 0) || (j >= nz && sz > 0)) break;
      if (ax < az) { t = ax; ax += tx; i += sx; } else { t = az; az += tz; j += sz; }
    }
    if (comMoveis) for (const s of this.moveis) { const c = s.c, x = c.x - ox, y = c.y - oy, z = c.z - oz, b = x * dx + y * dy + z * dz, q = s.raio; if (b < -q || b - q > out.t || x * x + y * y + z * z - b * b > q * q) continue; s.atualiza(); fura(s, ox, oy, oz, dx, dy, dz, out); }
    return out;
  }
  /** Altura do chão logo abaixo de (x, y, z), e de que é feito em out.s */
  piso(x, y, z, out = TMP) { RO.x = x; RO.y = y + 0.02; RO.z = z; this.raio(RO, ABAIXO, y + 1, out, false); return out.s ? RO.y - out.t : 0; }
  /** Dá para ficar de pé nesta superfície? */
  static pisavel(s, ny) { return ny >= firme(s.feito); }
  static atrito(s) { return s ? materia(s.feito).atrito : 1; }
}
export const TMP = { t: 0, x: 0, y: 0, z: 0, s: null };
const RO = { x: 0, y: 0, z: 0 }, ABAIXO = { x: 0, y: -1, z: 0 };
function fura(s, ox, oy, oz, dx, dy, dz, out) {
  let ent = 0, sai = out.t, q = -1; const a = s.min, b = s.max;
  if (s.reto) { // caixa alinhada: três fatias
    for (let e = 0; e < 3; e++) {
      const o = e === 0 ? ox : e === 1 ? oy : oz, d = e === 0 ? dx : e === 1 ? dy : dz, m = e === 0 ? a.x : e === 1 ? a.y : a.z, M = e === 0 ? b.x : e === 1 ? b.y : b.z;
      if (Math.abs(d) < 1e-9) { if (o < m || o > M) return; continue; } let t0 = (m - o) / d, t1 = (M - o) / d; if (t0 > t1) { const w = t0; t0 = t1; t1 = w; } if (t0 > ent) { ent = t0; q = e; } if (t1 < sai) sai = t1; if (ent > sai) return;
    }
    if (q < 0 || ent >= out.t) return; out.t = ent; out.s = s; out.x = q === 0 ? -Math.sign(dx) : 0; out.y = q === 1 ? -Math.sign(dy) : 0; out.z = q === 2 ? -Math.sign(dz) : 0; return;
  }
  const { WN, WD, forma } = s.p; for (let f = 0; f < forma.nf; f++) { const n = f * 3, e = WN[n] * ox + WN[n + 1] * oy + WN[n + 2] * oz - WD[f], v = WN[n] * dx + WN[n + 1] * dy + WN[n + 2] * dz; if (v > -1e-9 && v < 1e-9) { if (e > 0) return; continue; } const t = -e / v; if (v < 0) { if (t > ent) { ent = t; q = n; } } else if (t < sai) sai = t; if (ent > sai) return; }
  if (q < 0 || ent >= out.t) return; out.t = ent; out.s = s; out.x = WN[q]; out.y = WN[q + 1]; out.z = WN[q + 2];
}
