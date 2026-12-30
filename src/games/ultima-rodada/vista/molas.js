import { rng } from '../../../shared/util.js';

// Molas da primeira pessoa. A conta é a solução exata da mola amortecida, não um passo aproximado:
// o mesmo empurrão dá o mesmo movimento a 30 ou a 240 quadros por segundo.

/** `w`: rapidez (rad/s). `z`: freio; abaixo de 1 passa do ponto e volta, que é o que dá peso */
export class Mola {
  constructor(w, z = 1) { this.x = this.v = 0; this.afina(w, z); }
  afina(w, z = this.z) { this.w = w; this.z = Math.min(z, 0.9995); this.dt = -1; return this; }
  zera(x = 0) { this.x = x; this.v = 0; }
  /** Empurrão que, sozinho, leva a mola até `pico` antes de voltar */
  empurra(pico) { this.v += pico * this.w * Math.exp((this.z / Math.sqrt(1 - this.z * this.z)) * Math.acos(this.z)); }
  passo(dt, alvo = 0) {
    if (dt !== this.dt) { const { w, z } = this, d = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), s = (e * Math.sin(d * dt)) / d, c = e * Math.cos(d * dt); this.dt = dt; this.a = c + z * w * s; this.b = s; this.c = -w * w * s; this.d = c - z * w * s; }
    const y = this.x - alvo, v = this.v; this.x = alvo + y * this.a + v * this.b; this.v = y * this.c + v * this.d; return this.x;
  }
}

// Ruído liso de uma dimensão, de -1 a 1. Nunca repete no tempo de uma partida
const sorteio = rng(77), T = Float32Array.from({ length: 512 }, () => sorteio() * 2 - 1);
export function ruido(t, semente = 0) { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f), a = T[(i + semente * 37) & 511]; return a + (T[(i + 1 + semente * 37) & 511] - a) * u; }
/** Duas camadas: a deriva lenta e um tremor por cima dela */
export const vagueia = (t, semente) => ruido(t, semente) * 0.72 + ruido(t * 2.7 + 9, semente + 5) * 0.28;
/** Segue `alvo` com rapidez diferente na subida e na descida */
export const segue = (x, alvo, sobe, desce, dt) => x + (alvo - x) * (1 - Math.exp(-(alvo > x ? sobe : desce) * dt));
/** Limite macio: cresce junto com x e encosta em `max` sem quina */
export const macio = (x, max) => max * Math.tanh(x / max);
