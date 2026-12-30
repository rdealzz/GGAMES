import { damp } from '../../../shared/util.js';
import { Mola } from '../mola.js';
import { Recuo } from './recuo.js';

export const EIXOS = ['x', 'y', 'z', 'gx', 'gy', 'gz'];
const afina = (m, [w, z]) => { m.w = w; m.z = z; }, nova = () => new Mola(1, 0.5);
/** Limite sem batente: no começo quase não segura, e perto do máximo segura cada vez mais. Vai na saída da mola; antes dela, o resultado mudaria com o FPS e com o ritmo do mouse */
const macio = (v, max) => max * Math.tanh(v / max);
const onda = (l, t) => { let v = 0; for (const [w, a, k] of l) v += Math.sin(t * w + a) * k; return v; };

// Cada camada olha o estado e escreve os seus sinais em `s`, na ordem de `sinais`. Não sabe onde a arma está nem quanto vai movê-la:
// isso é a tabela de ganhos do perfil. Para criar uma, basta a classe, a linha em CAMADAS e os números em perfis.js.
// liga(p): recebe os números da arma que entrou na mão. A mola continua de onde estava.

/** A vista vira e a arma chega depois */
class Atraso {
  sinais = ['x', 'y', 'rola']; X = nova(); Y = nova(); R = nova(); x = 0; y = 0;
  liga(p) { afina(this.X, p.molaX); afina(this.Y, p.molaY); afina(this.R, p.molaRola); }
  passo(dt, E, p, s) {
    this.X.passo(dt, E.girou * p.porGiro); this.Y.passo(dt, -E.inclinou * p.porGiro * p.vertical); this.R.passo(dt, E.girou * p.porGiro); const solta = 1 - E.mira * p.cai;
    this.x = macio(this.X.x, p.maxX); this.y = macio(this.Y.x, p.maxY); s[0] = this.x * solta; s[1] = this.y * solta; s[2] = macio(this.R.x, p.maxX) * solta;
  }
}
/** O corpo anda, arranca e freia, e a arma tem massa: arrancar joga a arma para trás, frear joga para a frente */
class Embalo {
  sinais = ['lado', 'frente']; L = nova(); F = nova();
  liga(p) { afina(this.L, p.lado.mola); afina(this.F, p.frente.mola); }
  passo(dt, E, { lado: l, frente: f }, s) {
    this.L.bate(-E.arrancoLado * l.arranco); this.F.bate(-E.arrancoFrente * f.arranco);
    s[0] = macio(this.L.passo(dt, E.lado * l.v), l.max); s[1] = macio(this.F.passo(dt, E.frente * f.v), f.max);
  }
}
/** Balanço de andar, no mesmo passo da câmera e do som */
class Passo {
  sinais = ['lado', 'pe', 'volta']; forca = 0;
  passo(dt, E, p, s) {
    this.forca = damp(this.forca, E.chao ? E.corrida : 0, p.resposta, dt); const a = this.forca * p.forca * (1 - E.agachado * p.agachado), b = (E.passada - p.defasa) * Math.PI;
    s[0] = Math.sin(b) * a; s[1] = ((1 + Math.cos(b * 2)) / 2) * a; s[2] = Math.sin(b * 2) * a;
  }
}
class Folego { sinais = ['ar']; passo(dt, E, p, s) { s[0] = onda(p.ondas, E.t) * p.forca * (1 - E.agachado * p.agachado); } }
class Tremor { sinais = ['mao']; passo(dt, E, p, s) { s[0] = onda(p.ondas, E.t) * p.forca * (1 - E.agachado * p.agachado); } }
class Queda {
  sinais = ['v']; V = nova();
  liga(p) { afina(this.V, p.mola); }
  empurra(v) { this.V.bate(v); }
  passo(dt, E, p, s) { s[0] = this.V.passo(dt, E.chao ? 0 : macio(E.velY * p.porV, p.max)); }
}
/** A câmera acompanha só parte do recuo; o resto a arma mostra, apontando para onde a bala vai */
class Rumo { sinais = ['lado', 'cima']; passo(dt, E, p, s) { const k = E.faca ? 0 : (1 - E.mira) * p.sobra; s[0] = E.desvioX * k; s[1] = E.desvioY * k; } }
class Agachado { sinais = ['a']; passo(dt, E, p, s) { s[0] = E.agachado; } }

const CAMADAS = { atraso: Atraso, embalo: Embalo, passo: Passo, folego: Folego, tremor: Tremor, queda: Queda, agachado: Agachado, recuo: Recuo, rumo: Rumo };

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
  /** Todas as molas em repouso */
  zera() { for (const { c } of this.l) for (const m of Object.values(c)) if (m instanceof Mola) m.zera(); }
  passo(dt, E) {
    const Q = this.quadril.fill(0), M = this.mira.fill(0);
    for (const { c, s, p, g: [q, m] } of this.l) { c.passo(dt, E, p, s); for (let i = 0; i < s.length; i++) for (let j = 0; j < 6; j++) { Q[j] += s[i] * q[i * 6 + j]; M[j] += s[i] * m[i * 6 + j]; } }
  }
}
