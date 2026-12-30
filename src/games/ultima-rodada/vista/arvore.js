import * as THREE from 'three';
import { clamp } from '../../../shared/util.js';

// Árvore de mistura. Uma pose do corpo da arma são 6 números: x, y, z (metros) e giro x, y, z (radianos).
// Cada nó tem `avalia(c)`, que devolve a sua pose; `c` é o contexto do quadro (ver animacao.js). Nada aqui cria
// objeto durante o jogo, e ramo com peso zero nem é calculado.
export const CANAIS = 6;
const nada = new Float64Array(CANAIS);

/** Folha: `f(c, out)` escreve a pose */
export const clipe = (f) => { const out = new Float64Array(CANAIS); return { avalia(c) { f(c, out); return out; } }; };
/** Pose parada, por tipo de arma: `poses[c.tipo]` */
export const pose = (poses) => ({ avalia: (c) => poses[c.tipo] || nada });
/** Mistura em linha: `pontos` = [[valor, nó], ...]. Só os dois vizinhos do valor de agora contam */
export function linha(param, pontos) {
  const out = new Float64Array(CANAIS), n = pontos.length;
  return { avalia(c) {
    const v = param(c); let i = 0; while (i < n - 2 && v > pontos[i + 1][0]) i++;
    const k = clamp((v - pontos[i][0]) / (pontos[i + 1][0] - pontos[i][0]), 0, 1); if (k === 0) return pontos[i][1].avalia(c); if (k === 1) return pontos[i + 1][1].avalia(c);
    const a = pontos[i][1].avalia(c), b = pontos[i + 1][1].avalia(c); for (let j = 0; j < CANAIS; j++) out[j] = a[j] + (b[j] - a[j]) * k; return out;
  } };
}
/** Soma camadas: `camadas` = [[nó, peso(c)], ...] */
export function soma(camadas) {
  const out = new Float64Array(CANAIS);
  return { avalia(c) { out.fill(0); for (const [no, peso] of camadas) { const k = peso(c); if (Math.abs(k) < 1e-4) continue; const p = no.avalia(c); for (let j = 0; j < CANAIS; j++) out[j] += p[j] * k; } return out; } };
}

/**
 * Troca de animação sem pulo e sem parada (inercialização). Em vez de misturar a animação velha com a nova, guarda a
 * diferença entre as duas, com a velocidade que o corpo levava, e deixa essa diferença morrer. Pode ser interrompida quantas vezes for.
 */
export class Inercia {
  constructor(n) { this.n = n; this.off = new Float64Array(n); this.vel = new Float64Array(n); this.era = new Float64Array(n); this.leva = new Float64Array(n); this.muda = false; this.novo = true; }
  /** A próxima pose é de outra animação. Sem `solta`, ela entra seca */
  emenda() { this.muda = true; }
  corta() { this.novo = true; }
  /** Escreve em `out` a pose emendada. `w(i)`: rapidez de cada canal */
  passo(dt, alvo, out, w) {
    const { n, off, vel, era, leva } = this;
    if (this.novo) { this.novo = this.muda = false; off.fill(0); vel.fill(0); leva.fill(0); for (let i = 0; i < n; i++) out[i] = era[i] = alvo[i]; return; }
    if (this.muda) { this.muda = false; for (let i = 0; i < n; i++) { off[i] = era[i] - alvo[i]; vel[i] = leva[i]; } }
    let antes = -1, e = 1; const id = dt > 1e-5 ? 1 / dt : 0;
    for (let i = 0; i < n; i++) {
      let x = off[i];
      if (x || vel[i]) { const r = typeof w === 'number' ? w : w(i); if (r !== antes) { antes = r; e = Math.exp(-r * dt); } const k = vel[i] + r * x; x = (x + k * dt) * e; vel[i] = (vel[i] - r * k * dt) * e; if (Math.abs(x) < 1e-6 && Math.abs(vel[i]) < 1e-5) x = vel[i] = 0; off[i] = x; }
      const y = alvo[i] + x; leva[i] = (y - era[i]) * id; era[i] = y; out[i] = y;
    }
  }
}

// O mesmo para a pose de uma mão (27 números, ver maos.js): o giro é quatérnio, então a diferença dele é guardada como eixo e ângulo
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), eixo = (q, out, k) => { const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z), a = l > 1e-7 ? (2 * Math.atan2(l, q.w * s) * s) / l : 0; out[k] = q.x * a; out[k + 1] = q.y * a; out[k + 2] = q.z * a; };
const deEixo = (v, k, q) => { const a = Math.hypot(v[k], v[k + 1], v[k + 2]); if (a < 1e-7) return q.identity(); const s = Math.sin(a / 2) / a; return q.set(v[k] * s, v[k + 1] * s, v[k + 2] * s, Math.cos(a / 2)); };
export class InerciaMao {
  constructor() { this.i = new Inercia(26); this.a = new Float64Array(26); this.b = new Float64Array(26); this.q = new THREE.Quaternion(); this.v = new Float64Array(3); this.off = new Float64Array(6); this.novo = true; }
  emenda() { this.i.emenda(); this.muda = true; }
  corta() { this.i.corta(); this.novo = true; }
  passo(dt, P, w) {
    const { a, b, off, v } = this; for (let j = 0; j < 3; j++) a[j] = P[j]; for (let j = 0; j < 20; j++) a[3 + j] = P[7 + j]; this.i.passo(dt, a, b, w); for (let j = 0; j < 3; j++) P[j] = b[j]; for (let j = 0; j < 20; j++) P[7 + j] = b[3 + j];
    Q.fromArray(P, 3);
    if (this.novo) { this.novo = this.muda = false; off.fill(0); v.fill(0); this.q.copy(Q); return; }
    if (this.muda) { this.muda = false; eixo(Q2.copy(this.q).multiply(Q.clone().invert()), off, 0); off[3] = v[0]; off[4] = v[1]; off[5] = v[2]; }
    const r = w(0), e = Math.exp(-r * dt); for (let j = 0; j < 3; j++) { const x = off[j], k = off[j + 3] + r * x; off[j] = (x + k * dt) * e; off[j + 3] = (off[j + 3] - r * k * dt) * e; }
    deEixo(off, 0, Q2).multiply(Q); if (dt > 1e-5) { eixo(Q.copy(Q2).multiply(this.q.invert()), v, 0); for (let j = 0; j < 3; j++) v[j] /= dt; } this.q.copy(Q2).toArray(P, 3);
  }
}
