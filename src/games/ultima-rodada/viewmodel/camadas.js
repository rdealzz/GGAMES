import { Spring, clamp, damp } from '../../../shared/util.js';
import { Recuo } from './recuo.js';

export const EIXOS = ['x', 'y', 'z', 'gx', 'gy', 'gz'];
export const afina = (m, [k, c]) => { m.k = k; m.c = c; };
const onda = (l, t) => { let v = 0; for (const [w, a, k] of l) v += Math.sin(t * w + a) * k; return v; };

// Cada camada olha o estado e escreve os seus sinais em `s`, na ordem de `sinais`. Não sabe onde a arma está nem quanto vai movê-la:
// isso é a tabela de ganhos do perfil. Para criar uma, basta a classe, a linha em CAMADAS e os números em perfis.js.
// liga(p): recebe os números da arma que entrou na mão. A mola continua de onde estava.

/** A vista vira e a arma chega depois */
class Atraso {
  sinais = ['x', 'y']; X = new Spring(0, 0); Y = new Spring(0, 0);
  liga(p) { afina(this.X, p.mola); afina(this.Y, p.mola); }
  empurra(v) { this.X.v += v; }
  passo(dt, E, p, s) {
    const q = Math.max(dt * 60, 0.3), solta = 1 - E.mira * p.cai;
    s[0] = this.X.step(dt, clamp((E.dx * p.porX) / q, -p.maxX, p.maxX)) * solta; s[1] = this.Y.step(dt, clamp((E.dy * p.porY) / q, -p.maxY, p.maxY)) * solta;
  }
}
/** O corpo anda, arranca e freia, e a arma tem massa */
class Embalo {
  sinais = ['lado', 'frente', 'tomba']; L = new Spring(0, 0); F = new Spring(0, 0); T = new Spring(0, 0);
  liga(p) { afina(this.L, p.lado.mola); afina(this.F, p.frente.mola); afina(this.T, p.tomba.mola); }
  passo(dt, E, { lado: l, frente: f, tomba: t }, s) {
    s[0] = this.L.step(dt, clamp(E.lado * l.v + E.trancoLado * l.t, -l.max, l.max)); s[1] = this.F.step(dt, clamp(E.frente * f.v + E.trancoFrente * f.t, -f.max, f.max)); s[2] = this.T.step(dt, clamp(E.lado * t.v + E.trancoLado * t.t, -t.max, t.max));
  }
}
/** Balanço de andar, no mesmo passo da câmera e do som */
class Passo {
  sinais = ['lado', 'pe', 'volta']; forca = 0;
  passo(dt, E, p, s) {
    this.forca = damp(this.forca, E.chao ? E.corrida : 0, p.resposta, dt); const a = this.forca * (1 - E.agachado * p.agachado), b = (E.passada - p.defasa) * Math.PI;
    s[0] = Math.sin(b) * a; s[1] = ((1 + Math.cos(b * 2)) / 2) * a; s[2] = Math.sin(b * 2) * a;
  }
}
class Folego { sinais = ['ar']; passo(dt, E, p, s) { s[0] = onda(p.ondas, E.t); } }
class Tremor { sinais = ['mao']; passo(dt, E, p, s) { s[0] = onda(p.ondas, E.t); } }
class Queda {
  sinais = ['v']; V = new Spring(0, 0);
  liga(p) { afina(this.V, p.mola); }
  empurra(v) { this.V.v += v; }
  passo(dt, E, p, s) { s[0] = this.V.step(dt, E.chao ? 0 : clamp(E.velY * p.porV, -p.max, p.max)); }
}
class Agachado { sinais = ['a']; passo(dt, E, p, s) { s[0] = E.agachado; } }

const CAMADAS = { atraso: Atraso, embalo: Embalo, passo: Passo, folego: Folego, tremor: Tremor, queda: Queda, agachado: Agachado, recuo: Recuo };

/** Tabela { sinal: { eixo: ganho } } em números corridos: 6 por sinal. Nome errado para aqui, e não numa arma que não se mexe */
function corridos(nome, sinais, tabela) {
  const g = new Float64Array(sinais.length * 6);
  for (const s in tabela) { const i = sinais.indexOf(s); if (i < 0) throw new Error(`Perfil: a camada ${nome} não tem o sinal ${s}`); for (const e in tabela[s]) { const j = EIXOS.indexOf(e); if (j < 0) throw new Error(`Perfil: ${nome}.${s} não tem o eixo ${e}`); g[i * 6 + j] = tabela[s][e]; } }
  return g;
}

/** Animação procedural: soma as camadas em dois desvios de 6 eixos, um para a arma no quadril e outro para ela no olho */
export class Camadas {
  constructor() {
    this.uma = {}; // cada camada pelo nome, para quem precisa empurrar uma delas
    this.l = Object.entries(CAMADAS).map(([nome, C]) => { const c = (this.uma[nome] = new C()); return { nome, c, s: new Float64Array(c.sinais.length), p: null, g: null }; });
    this.quadril = new Float64Array(6); this.mira = new Float64Array(6); this.ganhos = new Map();
  }
  liga(perfil) {
    if (this.perfil === perfil) return; this.perfil = perfil;
    let g = this.ganhos.get(perfil); if (!g) this.ganhos.set(perfil, (g = this.l.map(({ nome, c }) => [corridos(nome, c.sinais, perfil[nome].quadril), corridos(nome, c.sinais, perfil[nome].mira)])));
    this.l.forEach((l, i) => { l.p = perfil[l.nome]; l.g = g[i]; l.c.liga?.(l.p); });
  }
  passo(dt, E) {
    const Q = this.quadril.fill(0), M = this.mira.fill(0);
    for (const { c, s, p, g: [q, m] } of this.l) { c.passo(dt, E, p, s); for (let i = 0; i < s.length; i++) for (let j = 0; j < 6; j++) { Q[j] += s[i] * q[i * 6 + j]; M[j] += s[i] * m[i * 6 + j]; } }
  }
}
