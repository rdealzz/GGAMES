// Colisão e linha de visão. As caixas do mapa ficam em duas buscas prontas:
//   · uma árvore de caixas dentro de caixas (BVH), para raio: tiro, visão dos bots, som abafado, sol na arma;
//   · uma grade de 2 m, para corpo: em cada passo ninguém encosta em mais de quatro casas.
// O resultado é o mesmo da conta que olhava caixa por caixa, inclusive no empate (vale a primeira da lista).
// Tudo mora em listas de números: aqui dentro nada é criado durante a partida.
const FOLHA = 2, CASA = 2, PILHA = new Int32Array(64);

export class Espaco {
  constructor(solidos) {
    const n = (this.n = solidos.length), C = (this.C = new Float64Array(n * 6)); this.solidos = solidos;
    for (let i = 0; i < n; i++) { const { min: a, max: b } = solidos[i]; C.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6); }
    this.arvore(solidos); this.grade();
  }
  // ── Árvore ── cada nó: caixa em N, e em E o começo e a quantidade (folha) ou o filho da direita e zero (o da esquerda vem logo depois)
  arvore(solidos) {
    const C = this.C, id = (this.id = Int32Array.from(solidos.keys()).filter((i) => !solidos[i].vaza)), N = [], E = [];
    const faz = (a, b) => {
      const no = N.length / 6, m = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let k = a; k < b; k++) { const o = id[k] * 6; for (let q = 0; q < 3; q++) { m[q] = Math.min(m[q], C[o + q]); m[q + 3] = Math.max(m[q + 3], C[o + q + 3]); } }
      N.push(...m); E.push(a, b - a); if (b - a <= FOLHA) return;
      // Onde partir: o corte que deixa as duas caixas menores e com menos coisa dentro (heurística da área)
      let custo = Infinity, onde = 0, ordem = null; const A = new Float64Array(b - a);
      for (const e of [0, 2]) {
        const l = id.slice(a, b).sort((p, q) => C[p * 6 + e] + C[p * 6 + e + 3] - C[q * 6 + e] - C[q * 6 + e + 3] || p - q);
        const area = (de, ate, passo, usa) => { let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; for (let k = de, n = 1; k !== ate; k += passo, n++) { const o = l[k] * 6; x0 = Math.min(x0, C[o]); y0 = Math.min(y0, C[o + 1]); z0 = Math.min(z0, C[o + 2]); x1 = Math.max(x1, C[o + 3]); y1 = Math.max(y1, C[o + 4]); z1 = Math.max(z1, C[o + 5]); usa(k, n * ((x1 - x0) * (z1 - z0) * 0.3 + (y1 - y0) * (x1 - x0 + z1 - z0))); } };
        area(b - a - 1, -1, -1, (k, v) => { A[k] = v; }); area(0, b - a - 1, 1, (k, v) => { if (v + A[k + 1] < custo) { custo = v + A[k + 1]; onde = k + 1; ordem = l; } });
      }
      id.set(ordem, a); const meio = a + onde; faz(a, meio); E[no * 2] = N.length / 6; E[no * 2 + 1] = 0; faz(meio, b);
    };
    if (id.length) faz(0, id.length); this.N = Float64Array.from(N); this.E = Int32Array.from(E);
  }
  // ── Grade ── lista corrida das caixas de cada casa, em ordem. Quem passa da borda conta na casa da borda
  grade() {
    const { C, n } = this; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { const o = i * 6; x0 = Math.min(x0, C[o]); z0 = Math.min(z0, C[o + 2]); x1 = Math.max(x1, C[o + 3]); z1 = Math.max(z1, C[o + 5]); }
    if (!n) x0 = z0 = x1 = z1 = 0; this.gx = x0; this.gz = z0; const L = (this.L = Math.max(1, Math.ceil((x1 - x0) / CASA))), A = (this.A = Math.max(1, Math.ceil((z1 - z0) / CASA))), l = Array.from({ length: L * A }, () => []);
    for (let i = 0; i < n; i++) { const o = i * 6; for (let j = this.lin(C[o + 2]); j <= this.lin(C[o + 5]); j++) for (let c = this.col(C[o]); c <= this.col(C[o + 3]); c++) l[j * L + c].push(i); }
    const ini = (this.ini = new Int32Array(L * A + 1)); l.forEach((q, k) => (ini[k + 1] = ini[k] + q.length)); this.lis = Int32Array.from(l.flat());
  }
  col(x) { const c = Math.floor((x - this.gx) / CASA); return c < 0 ? 0 : c >= this.L ? this.L - 1 : c; }
  lin(z) { const c = Math.floor((z - this.gz) / CASA); return c < 0 ? 0 : c >= this.A ? this.A - 1 : c; }

  /** Primeira caixa no caminho: a distância é devolvida, `this.eixo` e `this.qual` dizem a face e a caixa (-1: nada até `max`).
   *  Com `basta`, para na primeira caixa mais perto que isso: para saber se há visão, não importa qual parede está na frente */
  raio(o, d, max, basta = -1) {
    const { N, E, C, id } = this, ox = o.x, oy = o.y, oz = o.z, ix = Math.abs(d.x) < 1e-9 ? 0 : 1 / d.x, iy = Math.abs(d.y) < 1e-9 ? 0 : 1 / d.y, iz = Math.abs(d.z) < 1e-9 ? 0 : 1 / d.z;
    let best = max, eixo = -1, qual = -1, p = 0; if (E.length) PILHA[p++] = 0;
    while (p) {
      const no = PILHA[--p], b = no * 6; let t0 = 0, t1 = best, u, v;
      if (ix) { u = (N[b] - ox) * ix; v = (N[b + 3] - ox) * ix; if (u > v) { const q = u; u = v; v = q; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue; } else if (ox < N[b] || ox > N[b + 3]) continue;
      if (iz) { u = (N[b + 2] - oz) * iz; v = (N[b + 5] - oz) * iz; if (u > v) { const q = u; u = v; v = q; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue; } else if (oz < N[b + 2] || oz > N[b + 5]) continue;
      if (iy) { u = (N[b + 1] - oy) * iy; v = (N[b + 4] - oy) * iy; if (u > v) { const q = u; u = v; v = q; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue; } else if (oy < N[b + 1] || oy > N[b + 4]) continue;
      const a = E[no * 2], n = E[no * 2 + 1]; if (!n) { // o lado de onde o raio vem primeiro: a parede da frente corta o resto da busca
        const e = N[(no + 1) * 6] + N[(no + 1) * 6 + 3] - N[a * 6] - N[a * 6 + 3], f = N[(no + 1) * 6 + 2] + N[(no + 1) * 6 + 5] - N[a * 6 + 2] - N[a * 6 + 5];
        if (e * d.x + f * d.z > 0) { PILHA[p++] = no + 1; PILHA[p++] = a; } else { PILHA[p++] = a; PILHA[p++] = no + 1; } continue;
      }
      for (let k = a; k < a + n; k++) {
        const s = id[k], c = s * 6; let g0 = 0, g1 = best, ax = -1;
        if (ix) { u = (C[c] - ox) * ix; v = (C[c + 3] - ox) * ix; if (u > v) { const q = u; u = v; v = q; } if (u > g0) { g0 = u; ax = 0; } if (v < g1) g1 = v; if (g0 > g1) continue; } else if (ox < C[c] || ox > C[c + 3]) continue;
        if (iy) { u = (C[c + 1] - oy) * iy; v = (C[c + 4] - oy) * iy; if (u > v) { const q = u; u = v; v = q; } if (u > g0) { g0 = u; ax = 1; } if (v < g1) g1 = v; if (g0 > g1) continue; } else if (oy < C[c + 1] || oy > C[c + 4]) continue;
        if (iz) { u = (C[c + 2] - oz) * iz; v = (C[c + 5] - oz) * iz; if (u > v) { const q = u; u = v; v = q; } if (u > g0) { g0 = u; ax = 2; } if (v < g1) g1 = v; if (g0 > g1) continue; } else if (oz < C[c + 2] || oz > C[c + 5]) continue;
        if (ax >= 0 && (g0 < best || (g0 === best && qual >= 0 && s < qual))) { best = g0; eixo = ax; qual = s; if (best < basta) { this.eixo = eixo; this.qual = qual; return best; } }
      }
    }
    this.eixo = eixo; this.qual = qual; return best;
  }
  /** Primeira caixa da lista que encosta num corpo em `p`, com meia largura `r` e altura `h` (-1: nenhuma) */
  corpo(p, r, h) {
    const { C, ini, lis, L, n } = this, px = p.x, py = p.y, pz = p.z, i0 = this.col(px - r), i1 = this.col(px + r), j1 = this.lin(pz + r); let best = n;
    for (let j = this.lin(pz - r); j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = ini[j * L + i], f = ini[j * L + i + 1]; k < f; k++) {
      const s = lis[k], c = s * 6; if (s >= best) break;
      if (px + r > C[c] && px - r < C[c + 3] && pz + r > C[c + 2] && pz - r < C[c + 5] && py + h > C[c + 1] && py < C[c + 4]) { best = s; break; }
    }
    return best < n ? best : -1;
  }
}
