import * as THREE from 'three';

// Caminhos numa grade de 1 m tirada do mundo sólido. Dois jeitos de andar por ela:
//  path     caminho de um ponto a outro (A*), para os bots
//  miraEm   uma conta só, a partir do jogador, que serve para a horda inteira
const P = new THREE.Vector3();

export class Navegacao {
  /** de: ponto do mapa que com certeza dá para alcançar. Ilhas fechadas ficam de fora */
  constructor(mundo, de) {
    this.mundo = mundo; this.w2 = mundo.w2; this.d2 = mundo.d2; this.de = de;
    this.nw = Math.round(this.w2 * 2); this.nh = Math.round(this.d2 * 2);
    const n = this.nw * this.nh;
    this.custo = new Float32Array(n); this.antes = new Int32Array(n);
    this.filaK = []; this.filaN = []; // monte do A*: custo e casa, lado a lado
    this.dist = null; this.filas = Array.from({ length: 16 }, () => []);
    this.refaz();
  }
  /** Relê o mundo. Chame quando uma porta abrir ou fechar */
  refaz() {
    const { nw, nh } = this, livre = new Uint8Array(nw * nh);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) livre[j * nw + i] = this.mundo.toca(i + 0.5 - this.w2, 0.05, j + 0.5 - this.d2, 0.42, 1.7) ? 0 : 1;
    this.free = livre;
    const a = this.nearestFree(this.de), visto = new Uint8Array(nw * nh), q = [a]; visto[a] = 1;
    while (q.length) { const n = q.pop(); for (const m of [n - 1, n + 1, n - nw, n + nw]) if (livre[m] && !visto[m]) { visto[m] = 1; q.push(m); } }
    this.free = visto;
    this.open = []; visto.forEach((v, n) => v && this.open.push(n));
  }
  point(n) { return new THREE.Vector3((n % this.nw) + 0.5 - this.w2, 0, Math.floor(n / this.nw) + 0.5 - this.d2); }
  anywhere() { return this.point(this.open[Math.floor(Math.random() * this.open.length)]); }
  nearestFree(p) {
    const ci = Math.floor(p.x + this.w2), cj = Math.floor(p.z + this.d2);
    let best = -1, bd = 1e9;
    for (let r = 0; r < 6 && best < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= this.nw || j >= this.nh || !this.free[j * this.nw + i]) continue;
      const d = (i + 0.5 - this.w2 - p.x) ** 2 + (j + 0.5 - this.d2 - p.z) ** 2;
      if (d < bd) { bd = d; best = j * this.nw + i; }
    }
    return best;
  }
  /** Ponto livre qualquer num raio em volta */
  around(p, r) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.283, q = P.set(p.x + Math.cos(a) * r * Math.random(), 0, p.z + Math.sin(a) * r * Math.random());
      if (this.free[Math.floor(q.z + this.d2) * this.nw + Math.floor(q.x + this.w2)]) return q.clone();
    }
    return p.clone();
  }

  // ── A* ──
  entra(k, n) {
    const K = this.filaK, N = this.filaN; let i = K.length; K.push(k); N.push(n);
    while (i) { const q = (i - 1) >> 1; if (K[q] <= K[i]) break; this.troca(i, q); i = q; }
  }
  sai() {
    const K = this.filaK, N = this.filaN, topo = N[0], k = K.pop(), n = N.pop();
    if (K.length) { K[0] = k; N[0] = n; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= K.length) break; if (c + 1 < K.length && K[c + 1] < K[c]) c++; if (K[i] <= K[c]) break; this.troca(c, i); i = c; } }
    return topo;
  }
  troca(a, b) { const K = this.filaK, N = this.filaN, k = K[a], n = N[a]; K[a] = K[b]; N[a] = N[b]; K[b] = k; N[b] = n; }
  path(from, to) {
    const { nw, nh, free, custo: g, antes } = this, a = this.nearestFree(from), b = this.nearestFree(to);
    if (a < 0 || b < 0) return [];
    g.fill(1e9); antes.fill(-1); this.filaK.length = this.filaN.length = 0;
    const bx = b % nw, by = Math.floor(b / nw);
    g[a] = 0; this.entra(0, a);
    while (this.filaK.length) {
      const n = this.sai();
      if (n === b) break;
      const x = n % nw, y = Math.floor(n / nw);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy, m = Y * nw + X;
        if (X < 0 || Y < 0 || X >= nw || Y >= nh || !free[m] || !free[y * nw + X] || !free[Y * nw + x]) continue;
        const c = g[n] + (dx && dy ? 1.414 : 1);
        if (c < g[m]) { g[m] = c; antes[m] = n; this.entra(c + Math.hypot(X - bx, Y - by), m); }
      }
    }
    if (b !== a && antes[b] < 0) return [];
    const out = [];
    for (let n = b; n >= 0; n = antes[n]) out.push(this.point(n));
    return out.reverse();
  }

  // ── Rota da horda ── cada casa guarda a distância até o jogador
  miraEm(p) {
    const { nw, nh, free } = this, a = this.nearestFree(p); if (a < 0) return;
    const D = (this.dist ??= new Uint16Array(nw * nh)), F = this.filas; D.fill(65535); D[a] = 0; for (const l of F) l.length = 0; F[0].push(a);
    for (let d = 0, vazias = 0; vazias < 16; d++) { // filas por distância: 10 em linha reta, 14 na diagonal
      const l = F[d & 15]; if (!l.length) { vazias++; continue; } vazias = 0;
      for (let k = 0; k < l.length; k++) {
        const n = l[k]; if (D[n] !== d) continue;
        const x = n % nw, e = x > 0 && free[n - 1], r = x < nw - 1 && free[n + 1], c = n >= nw && free[n - nw], b = n < nw * (nh - 1) && free[n + nw];
        if (e) this.vai(n - 1, d + 10); if (r) this.vai(n + 1, d + 10); if (c) this.vai(n - nw, d + 10); if (b) this.vai(n + nw, d + 10);
        if (e && c && free[n - nw - 1]) this.vai(n - nw - 1, d + 14); if (r && c && free[n - nw + 1]) this.vai(n - nw + 1, d + 14);
        if (e && b && free[n + nw - 1]) this.vai(n + nw - 1, d + 14); if (r && b && free[n + nw + 1]) this.vai(n + nw + 1, d + 14);
      }
      l.length = 0;
    }
  }
  vai(m, d) { if (d < this.dist[m]) { this.dist[m] = d; this.filas[d & 15].push(m); } }
  /** Distância andando até o jogador, em metros (Infinity se não há caminho) */
  longe(p) { const n = this.nearestFree(p), d = n < 0 || !this.dist ? 65535 : this.dist[n]; return d === 65535 ? Infinity : d / 10; }
  /** Próximo ponto para quem está em `p` seguir a rota */
  rumo(p, out) {
    let n = this.nearestFree(p); if (n < 0 || !this.dist) return null; const { nw, free, dist: D } = this;
    for (let k = 0; k < 2; k++) { let m = n; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = n + dy * nw + dx; if (!free[q] || D[q] >= D[m]) continue; if (dx && dy && (!free[n + dx] || !free[n + dy * nw])) continue; m = q; } n = m; }
    return out.set((n % nw) + 0.5 - this.w2, 0, Math.floor(n / nw) + 0.5 - this.d2);
  }
}
