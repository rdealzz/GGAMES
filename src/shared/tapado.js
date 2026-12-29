import * as THREE from 'three';

// O que está atrás de prédio não é desenhado. Em cada um dos 512 rumos em volta da câmera fica anotado até que
// altura os prédios da frente tapam a vista, do mais perto para o mais longe. Uma peça some quando está atrás deles
// e nem o topo dela passa dessa altura, em todos os rumos que ela ocupa. É conta exata, na hora: nada pisca ao virar
// a câmera. A sombra das peças escondidas continua valendo.
const RUMOS = 512, PASSO = (Math.PI * 2) / RUMOS, ALCANCE = 460, volta = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export class Tapado {
  constructor(renderer) {
    this.ligado = false; this.muros = []; this.pecas = []; this.moveis = []; this.H = new Float32Array(RUMOS); this.olho = new THREE.Vector3(1e9, 0, 0); this.escondidas = 0; this.M = []; this.P = [];
    const S = (this.S = renderer.shadowMap), faz = (this.faz = S.render); S.render = (...a) => { const l = this.ligado; this.ligado = false; faz.apply(S, a); this.ligado = l; };
  }
  /** Caixa maciça que tapa a vista: centro, meia largura, meia fundura, seno e cosseno do giro, chão e topo */
  muro(x, z, hw, hd, s, c, topo) { this.muros.push({ x, z, hw, hd, s, c, topo, R: Math.hypot(hw, hd), perto: 0, longe: 0 }); }
  vigia(m) { const T = this, ve = m.intersectsFrustum; m.tapado = false; m.intersectsFrustum = function (f) { return !(T.ligado && this.tapado) && ve.call(this, f); }; return m; }
  /** Peça parada, com a caixa que a contém */
  peca(m, caixa) { this.vigia(m); this.pecas.push({ m, x0: caixa.min.x, x1: caixa.max.x, y1: caixa.max.y, z0: caixa.min.z, z1: caixa.max.z, d: 0 }); }
  /** Coisa que anda (carro, pessoa): grupo, onde está, raio e altura */
  movel(grupo, pos, raio, alto) { const l = []; grupo.traverse((o) => { if (o.isMesh) l.push(this.vigia(o)); }); const p = { grupo, pos, raio, alto, l, m: null, d: 0, movel: true, estava: false }; this.moveis.push(p); return p; }

  /** Coisa que saiu de cena. E tudo de uma vez, para trocar de mapa */
  tira(grupo) { this.moveis = this.moveis.filter((q) => q.grupo !== grupo); }
  zera() { this.muros = []; this.pecas = []; this.moveis = []; }

  passo(cam) {
    const e = this.olho.setFromMatrixPosition(cam.matrixWorld), H = this.H.fill(-1e9), M = this.M, P = this.P, W = cam.matrixWorld.elements, ex = e.x, ez = e.z; M.length = P.length = 0;
    // Só interessa o que está na frente: meia abertura na diagonal, com folga. Olhando muito para cima ou para baixo, vale tudo
    let fx = -W[8], fz = -W[10]; const f = Math.hypot(fx, fz) || 1, p = cam.projectionMatrix.elements, meia = Math.atan(1 / p[0]) + (f < 0.97 ? 0.35 : 0.06), corte = f < 0.8 || meia > 1.5 ? -2 : Math.cos(meia); fx /= f; fz /= f;
    const naFrente = (dx, dz, d, r) => d < r * 1.5 || dx * fx + dz * fz > corte * d - r * 1.2;
    for (const o of this.muros) { const dx = o.x - ex, dz = o.z - ez, d2 = dx * dx + dz * dz; if (d2 > ALCANCE * ALCANCE) continue; const d = Math.sqrt(d2); if (o.R / d < 0.02 || !naFrente(dx, dz, d, o.R)) continue; o.longe = d + o.R; M.push(o); }
    M.sort((a, b) => a.longe - b.longe);
    const entra = (q) => { const dx = (q.x0 + q.x1) / 2 - ex, dz = (q.z0 + q.z1) / 2 - ez, r = Math.max(q.x1 - q.x0, q.z1 - q.z0) * 0.71; if (!naFrente(dx, dz, Math.hypot(dx, dz), r)) { if (q.movel) { if (q.estava) { q.estava = false; for (const m of q.l) m.tapado = false; } } else q.m.tapado = false; return; } /* fora da vista quem decide é o quadro da câmera */ const a = Math.max(q.x0 - ex, 0, ex - q.x1), b = Math.max(q.z0 - ez, 0, ez - q.z1); q.d = Math.hypot(a, b); P.push(q); };
    for (const q of this.moveis) { if (!q.grupo.visible) continue; q.x0 = q.pos.x - q.raio; q.x1 = q.pos.x + q.raio; q.z0 = q.pos.z - q.raio; q.z1 = q.pos.z + q.raio; q.y1 = q.pos.y + q.alto; entra(q); }
    for (const q of this.pecas) if (q.m.visible) entra(q);
    P.sort((a, b) => a.d - b.d); let k = 0; this.escondidas = 0;
    for (const q of P) { while (k < M.length && M[k].longe <= q.d) this.levanta(M[k++], e, H); const t = q.d > 1 && k > 0 && this.atras(q, e, H); if (t) this.escondidas++; if (q.movel) { if (t !== q.estava) { q.estava = t; for (const m of q.l) m.tapado = t; } } else q.m.tapado = t; }
  }
  levanta(o, e, H) {
    const dx = e.x - o.x, dz = e.z - o.z, a = dx * o.c - dz * o.s, b = dx * o.s + dz * o.c; if (Math.abs(a) < o.hw + 0.4 && Math.abs(b) < o.hd + 0.4) return;
    const meio = Math.atan2(-dx, -dz); let lo = 9, hi = -9; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const u = i * o.hw, v = j * o.hd, X = u * o.c + v * o.s - dx, Z = -u * o.s + v * o.c - dz, r = volta(Math.atan2(X, Z) - meio); lo = Math.min(lo, r); hi = Math.max(hi, r); }
    const alto = o.topo - e.y, i0 = Math.ceil((meio + lo) / PASSO), i1 = Math.floor((meio + hi) / PASSO); let ant = null;
    for (let i = i0; i <= i1; i++) { // cada rumo só conta se os dois lados dele batem na parede
      const s = Math.sin(i * PASSO), c = Math.cos(i * PASSO), u = s * o.c - c * o.s, v = s * o.s + c * o.c; let t0 = 0, t1 = 1e9;
      for (const [p, q, h] of [[a, u, o.hw], [b, v, o.hd]]) { if (Math.abs(q) < 1e-7) { if (Math.abs(p) > h) t1 = -1; continue; } const x = (-h - p) / q, y = (h - p) / q; t0 = Math.max(t0, Math.min(x, y)); t1 = Math.min(t1, Math.max(x, y)); }
      const h = t1 > t0 && t0 > 0.5 ? alto / (alto > 0 ? t0 : t1) : null; if (h !== null && ant !== null) { const n = (((i - 1) % RUMOS) + RUMOS) % RUMOS, m = Math.min(h, ant); if (m > H[n]) H[n] = m; } ant = h;
    }
  }
  atras(q, e, H) {
    const mx = (q.x0 + q.x1) / 2 - e.x, mz = (q.z0 + q.z1) / 2 - e.z, meio = Math.atan2(mx, mz); let lo = 9, hi = -9, longe = 0;
    for (const x of [q.x0, q.x1]) for (const z of [q.z0, q.z1]) { const X = x - e.x, Z = z - e.z, r = volta(Math.atan2(X, Z) - meio); lo = Math.min(lo, r); hi = Math.max(hi, r); longe = Math.max(longe, Math.hypot(X, Z)); }
    const alto = q.y1 - e.y, t = alto / (alto > 0 ? q.d : longe) + 0.002, i1 = Math.floor((meio + hi) / PASSO); for (let i = Math.floor((meio + lo) / PASSO); i <= i1; i++) if (H[((i % RUMOS) + RUMOS) % RUMOS] < t) return false; return true;
  }
  dispose() { this.S.render = this.faz; }
}
