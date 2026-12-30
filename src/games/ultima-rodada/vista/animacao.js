import { clamp, smoothstep } from '../../../shared/util.js';
import { BOMBEIA, CICLO, CONFERE, CORTA, LANCA, MANIA, OLHA, SACA, TROCA } from '../gestos.js';
import { CANAIS, Inercia, clipe, linha, pose, soma } from './arvore.js';
import { PASSO } from '../fisica/materiais.js';
import { segue, vagueia } from './molas.js';

const PI = Math.PI, nada = new Float64Array(CANAIS);
// As regras andam em passos fixos, mais lentos que uma tela de 180 Hz: o relógio da granada corre com o quadro, sem se afastar do delas
const liso = (meu, v, dt) => (v ? clamp(meu + dt, v - PASSO, v + PASSO) : 0);

// ── Ciclos ── c.s = Sinais. A fase vem do relógio dos pés (movimento.js), o mesmo do som e da câmera. A arma chega um pouco depois do corpo.
// Parado: respiração e deriva. O pulmão levanta os ombros e o cano sobe um tico depois
const parado = clipe((c, o) => {
  const { t, ar01, fundo } = c.s, b = ar01 - 0.5, n = t + 40;
  o[0] = vagueia(n * 0.31, 1) * 0.0034; o[1] = b * 0.0046 * fundo + vagueia(n * 0.37, 2) * 0.0022; o[2] = b * 0.0024 * fundo + vagueia(n * 0.27, 3) * 0.0026;
  o[3] = b * 0.0095 * fundo + vagueia(n * 0.43, 4) * 0.0075; o[4] = vagueia(n * 0.34, 6) * 0.0095; o[5] = vagueia(n * 0.29, 7) * 0.0125 - b * 0.004 * fundo;
});
// Um passo nunca é igual ao outro: força, lado e compasso variam com ruído, e a perna direita pisa mais forte que a esquerda
const ciclo = (A) => clipe((c, o) => {
  const f = c.s.passada, h = f - 0.2 + vagueia(f * 0.31, 11) * 0.07, m = 1 + vagueia(f * 0.47, 12) * 0.24, n = 1 + vagueia(f * 0.41, 13) * 0.24, s = Math.sin(PI * h), d = 1 + 0.12 * s;
  const [x, y, z, rx, ry, rz] = A;
  o[0] = s * x * m; o[1] = -(1 + Math.cos(2 * PI * h)) * 0.5 * y * n * d; o[2] = Math.sin(2 * PI * h + 0.7) * z * n;
  o[3] = Math.sin(2 * PI * h + 1) * rx * n; o[4] = Math.sin(PI * h - 0.35) * ry * m; o[5] = Math.sin(PI * h + 0.4) * rz * m;
});
const andando = ciclo([0.0065, 0.0075, 0.0022, 0.007, 0.009, 0.013]), correndo = ciclo([0.0135, 0.0165, 0.005, 0.0165, 0.019, 0.032]), disparando = ciclo([0.021, 0.019, 0.008, 0.026, 0.034, 0.055]);

// ── Posturas ── [x, y, z, giro x, y, z] somados ao descanso
const CORRE = pose({ rifle: [0.002, -0.007, 0.01, -0.012, 0.02, 0.012], sniper: [0.002, -0.007, 0.01, -0.012, 0.02, 0.012], pistol: [0, -0.003, 0.012, 0.012, 0.012, 0.01], nade: [0, -0.003, 0.012, 0.012, 0.012, 0.01], knife: [0.002, -0.002, 0.01, -0.03, 0.03, -0.03] });
const DISPARA = pose({ rifle: [-0.012, -0.024, 0.026, -0.035, 0.19, 0.13], sniper: [-0.014, -0.022, 0.03, -0.03, 0.17, 0.12], pistol: [-0.012, 0.008, 0.046, 0.1, 0.14, 0.1], nade: [-0.006, -0.012, 0.03, 0.05, 0.08, 0.05], knife: [-0.004, 0.006, 0.016, -0.03, 0.12, -0.12] });
const AGACHA = pose({ rifle: [-0.007, 0.009, 0.016, 0.012, 0.02, 0.085], sniper: [-0.007, 0.01, 0.016, 0.01, 0.015, 0.06], pistol: [-0.008, 0.007, 0.018, 0.012, 0.015, 0.05], knife: [-0.008, 0.01, 0.01, 0.06, 0.04, 0.05] });
const NO_AR = pose({ rifle: [0.003, -0.006, 0.014, 0.03, 0.012, -0.03], sniper: [0.003, -0.006, 0.014, 0.025, 0.01, -0.025], pistol: [0.002, -0.004, 0.016, 0.04, 0.008, -0.02], knife: [0.008, 0.004, 0.012, 0.05, 0.06, -0.05] });

// ── A árvore do corpo ──
//  soma ─┬─ linha(ritmo): parado ─ andando ─ correndo ─ disparando   (no ar os ciclos somem)
//        ├─ respiração por baixo da corrida
//        ├─ posturas: corre, dispara, agacha, no ar
//        └─ tudo encolhe com a arma no olho
const corpo = soma([
  [linha((c) => c.ritmo, [[0, parado], [0.42, andando], [0.88, correndo], [1.5, disparando]]), (c) => c.solto * (1 - c.s.ar) * (1 - c.s.agacha * 0.3)],
  [parado, (c) => c.solto * Math.min(1, Math.max(c.ritmo * 1.6, c.s.ar)) * 0.55],
  [CORRE, (c) => c.solto * smoothstep(0.35, 0.95, c.ritmo) * (1 - c.gestual)], [DISPARA, (c) => c.solto * c.corre], [AGACHA, (c) => c.solto * c.s.agacha * (1 - c.gestual * 0.6)], [NO_AR, (c) => c.solto * c.s.ar * (1 - c.gestual * 0.5)],
]);

/**
 * Escolhe o gesto de agora (sacar, atirar com ferrolho, recarregar, golpear, inspecionar...), soma ao corpo e emenda um no outro.
 * Sai: `corpo` (6 números somados ao descanso) e `gesto`, que a arma e as mãos leem para saber o que fazer.
 */
export class Animacao {
  constructor() {
    this.F = new Float64Array(CANAIS); this.vai = new Float64Array(CANAIS); this.corpo = new Float64Array(CANAIS); this.varia = new Float64Array(CANAIS).fill(1); this.inercia = new Inercia(CANAIS);
    Object.assign(this, { tiro: 9, desde: 9, olha: 99, pino: 0, lanca: 0, quieto: 0, mania: null, gesto: '', corre: 0, gestual: 0, ritmo: 0, lado: -1 });
  }
  /** Arma nova na mão */
  saca() { this.tiro = 9; this.desde = 0; this.olha = 99; this.gesto = 'saca'; this.mania = null; this.quieto = 0; this.inercia.corta(); }
  atira(faca, forte) { if (faca) { this.forte = forte; this.lado = -this.lado; } this.tiro = 0; this.olha = 99; this.mania = null; this.quieto = 0; }
  /** Inspeção. Pedir de novo no meio dela troca: arma, depois carregador */
  inspeciona(qual) {
    if (this.tipo === 'nade' || this.tiro < 0.3 || /^(ciclo|troca|golpe)/.test(this.gesto) || this.desde < 0.5) return null;
    this.exame = qual === 'pente' && this.temPente ? 'pente' : 'arma'; this.olha = 0; this.gesto = ''; this.mania = null; this.quieto = 0; return this.exame;
  }
  get inspecao() { return this.exame === 'pente' ? CONFERE[this.tipo] : OLHA[this.tipo]; }

  passo(dt, s, f, w, info, mira) {
    Object.assign(this, { s, mira, solto: 1 - mira, tipo: w.scope ? 'sniper' : info.hold }); const bomba = !!info.bomba, melee = info.hold === 'knife'; this.temPente = !melee && !bomba;
    this.tiro += dt; this.desde += dt; this.olha += dt; this.pino = liso(this.pino, f.pino || 0, dt); this.lanca = liso(this.lanca, f.lanca || 0, dt); this.leve = f.quer === 2 ? 1 : 0; if (f.reloading || mira > 0.02) this.olha = 99;
    const T = this.tiro, total = (this.total = f.rec?.t || w.reload), rec = (this.rec = f.reloading && !melee ? clamp(1 - f.reloading / total, 0, 1) : -1);
    const ciclo = (w.scope && T < CICLO.fim) || (bomba && T < BOMBEIA.fim), golpe = melee && T < (this.forte ? 0.82 : 0.54);

    // Mania: depois de um tempo sem fazer nada, a pessoa ajeita a mão, confere a arma, solta o ombro. Nunca a mesma duas vezes seguidas
    const quieto = MANIA[this.tipo] && s.calmo > 0 && rec < 0 && !golpe && !ciclo && mira === 0 && this.olha > 90 && T > 5 && this.desde > 3; this.quieto = quieto ? this.quieto + dt : 0;
    if (!quieto) this.mania = null; else if (this.mania) { if ((this.mt += dt) > this.mania.fim) { this.mania = null; this.quieto = 0; } }
    else if (this.quieto > (this.espera ??= 7)) { const l = MANIA[this.tipo]; this.qual = ((this.qual ?? Math.floor(Math.random() * l.length)) + 1 + Math.floor(Math.random() * (l.length - 1))) % l.length; this.mania = l[this.qual]; this.mt = 0; this.espera = 7 + Math.random() * 9; }

    const g = this.lanca ? 'lanca' : this.pino ? 'pino' : rec >= 0 ? 'troca' : golpe ? 'golpe' + this.lado : ciclo ? 'ciclo' : this.olha < (this.inspecao?.fim || 0) ? 'olha' : this.desde < 0.65 ? 'saca' : this.mania ? 'mania' : ''; this.mudou = g !== this.gesto;
    if (this.mudou) { this.gesto = g; if (g !== 'saca') this.inercia.emenda(); if (g === 'troca') this.vazia = f.gun.ammo === 0; if (g) for (let i = 0; i < CANAIS; i++) this.varia[i] = 0.93 + Math.random() * 0.14; }
    this.rapidez = T < 0.12 || g === 'lanca' ? 42 : g === '' ? 15 : 19; // depois de um tiro a emenda é curta

    // Disparada: correndo de frente há um tempo, sem atirar nem mexer na arma, ela baixa e cruza o peito. Um tiro a traz de volta na hora
    const quer = s.embalo > 0.35 && T > 0.7 && mira === 0 && (g === '' || g === 'mania') ? 1 : 0; this.corre = segue(this.corre, quer, 4.2, T < 0.3 || mira > 0 ? 26 : 11, dt); this.ritmo = Math.min(1.5, s.ritmo + this.corre * 0.62);
    this.gestual = segue(this.gestual, g && g !== 'saca' ? 1 : 0, 12, 7, dt);

    this.gesticula(g, T, bomba); const F = this.F, V = this.vai, base = corpo.avalia(this);
    this.inercia.passo(dt, V, F, this.rapidez); for (let i = 0; i < CANAIS; i++) this.corpo[i] = base[i] + F[i];
  }
  /** A pose que o gesto pede agora, em `vai` */
  gesticula(g, T, bomba) {
    const a = g === 'lanca' ? LANCA.solta[this.leve](this.lanca) : g === 'pino' ? LANCA.corpo[this.leve](this.pino) : g === 'troca' ? (bomba ? this.deitada || nada : TROCA[this.tipo === 'pistol' ? 'pistol' : 'rifle'][this.vazia ? 'vazia' : 'cheia'](this.rec)) : g.startsWith('golpe') ? CORTA[this.forte ? 'forte' : this.lado > 0 ? 'leve' : 'volta'](T) : g === 'ciclo' ? (bomba ? BOMBEIA : CICLO).corpo(T) : g === 'olha' ? this.inspecao.corpo(this.olha) : g === 'saca' ? SACA[this.tipo === 'sniper' ? 'rifle' : this.tipo](this.desde) : g === 'mania' ? this.mania.corpo(this.mt) : nada;
    for (let i = 0; i < CANAIS; i++) this.vai[i] = a[i] * (g === 'saca' || g === 'pino' || g === 'lanca' ? 1 : this.varia[i]);
  }
}
