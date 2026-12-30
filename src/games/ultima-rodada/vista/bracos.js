import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../../shared/util.js';
import { noBlur } from '../../../shared/malha.js';
import { refletir } from '../../../shared/reflexo.js';
import { CICLO, LANCA } from '../gestos.js';
import { MAO } from '../models.js';
import { NP, dobraBraco, junto, mistura } from '../maos.js';
import { COTOVELO } from '../ossosMao.js';
import { InerciaMao } from './arvore.js';
import { Mola, ruido, segue, vagueia } from './molas.js';

// Braços e mãos. De cima para baixo: o gesto diz onde cada mão quer estar (pose no espaço da arma), a inercialização emenda
// uma pose na outra, os dedos vivem por cima dela (FK), e o braço resolve o resto sozinho (IK): pulso preso na arma, ombro
// preso no corpo, cotovelo no meio, chegando um pouco atrasado porque tem peso.
const FRENTE = COTOVELO[2], BRACO = 0.3, seg = (t, a, b) => smoothstep(a, b, t), vai = (t, [a, b]) => clamp((t - a) / (b - a), 0, 1), v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const OMBRO = { d: v3(0.2, -0.265, 0.03), e: v3(-0.185, -0.285, -0.075), pistol: v3(-0.19, -0.275, -0.06), knife: v3(0.225, -0.27, 0.05) };
const POLO = { d: v3(0.62, -1, 0.3), e: v3(-0.9, -0.85, 0.15), pistol: v3(-0.95, -0.8, 0.1), knife: v3(0.9, -0.9, 0.3) };
// Mão esquerda solta, relaxada, fora do quadro (espaço da câmera)
const SOLTA = [-0.13, -0.36, -0.3, 0.32, -0.28, 0.3, 0.85, 0.05, 0.35, 0.5, 0.25, 0, 0.45, 0.6, 0.3, -0.04, 0.55, 0.65, 0.35, -0.1, 0.6, 0.7, 0.35, 0, 0.1, 0.25, 0.2];
const ARCO_E = [-0.035, -0.02, 0.01], ARCO_S = [-0.05, 0.035, 0.01], ARCO_D = [0.03, 0.012, 0.015], RITMO = [1, 0.93, 0.85, 0.77, 0.96];
const A1 = new Float32Array(NP), A2 = new Float32Array(NP), M = new THREE.Matrix4(), T = new THREE.Vector3(), W = new THREE.Vector3(), O = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), UM = v3(1, 1, 1);

class Cotovelo { // três molas: segue o lugar que a IK manda, com atraso
  constructor() { this.m = [0, 1, 2].map(() => new Mola(25, 0.66)); this.novo = true; this.p = new THREE.Vector3(); }
  passo(dt, q) { const { m, p } = this; if (this.novo) { this.novo = false; m.forEach((o, i) => o.zera(q.getComponent(i))); } for (let i = 0; i < 3; i++) p.setComponent(i, m[i].passo(dt, q.getComponent(i))); return p; }
}
export class Bracos {
  constructor() {
    this.d = new Float32Array(NP); this.e = new Float32Array(NP); this.id = new InerciaMao(); this.ie = new InerciaMao(); this.cd = new Cotovelo(); this.ce = new Cotovelo(); this.reto = 0; this.rap = 19;
    this.w = (i) => this.rap * (i < 3 ? 1 : RITMO[((i - 3) / 4) | 0]); // cada dedo assenta no seu tempo: indicador primeiro, mínimo por último
  }
  /** Arma nova na mão */
  corta() { this.id.corta(); this.ie.corta(); this.cd.novo = this.ce.novo = true; }
  veste(maos) { // a granada que a esquerda lança
    this.maos = maos; if (!this.bola) { const cor = { granada: 0x4c5a37, fumaca: 0x9aa7ad }, mat = (o) => noBlur(refletir(new THREE.MeshStandardMaterial(o), MAO)); this.bola = new THREE.Group(); this.capa = Object.fromEntries(Object.entries(cor).map(([k, color]) => [k, mat({ color, roughness: 0.62 })]));
      const corpo = new THREE.LatheGeometry([[0, -0.036], [0.017, -0.035], [0.0255, -0.028], [0.0285, -0.014], [0.0285, 0.012], [0.0255, 0.025], [0.015, 0.032], [0.0105, 0.034], [0.0105, 0.044], [0, 0.044]].map(([r, y]) => new THREE.Vector2(r, y)), 28), aco = mat({ color: 0x9a9d9f, roughness: 0.35, metalness: 0.9 }), alca = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.05, 0.0035).translate(0.0, 0.02, 0.0305), aco); this.casca = new THREE.Mesh(corpo, this.capa.granada); this.bola.add(this.casca, alca, new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.008, 18).translate(0, 0.041, 0), aco)); this.bola.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } }); this.bola.rotation.set(0.1, 0, Math.PI / 2 + 0.25); this.bola.position.set(-0.004, -0.043, -0.083); this.bola.visible = false; }
    maos.e.raiz.add(this.bola);
  }
  pega(tipo) { this.casca.material = this.capa[tipo] || this.capa.granada; }

  /** `a`: Animacao, `s`: Sinais, `m`: Procedural, `pecas`: Pecas, `raiz`: a arma no espaço da câmera, `P`: as pegadas desta arma, `U`: peças dela */
  passo(dt, { a, s, m, pecas, raiz, P, U, info, visivel }) {
    const { d, e } = this.maos, melee = info.hold === 'knife', pist = info.hold === 'pistol', bomba = !!info.bomba, g = a.gesto, joga = g === 'joga'; this.rap = a.rapidez;
    if (a.mudou && g !== 'saca') { this.id.emenda(); this.ie.emenda(); }
    d.g.visible = visivel; e.g.visible = visivel && (!melee || joga); this.bola.visible = joga && a.joga < LANCA.solta;
    this.direita(dt, a, pecas, P, U, melee); this.id.passo(dt, this.d, this.w); this.vive(this.d, s, m, a, 0, melee); this.braco(dt, d, this.d, this.cd, OMBRO[melee ? 'knife' : 'd'], POLO[melee ? 'knife' : 'd'], raiz, s, m, a, 1);
    if (!e.g.visible) { this.ie.corta(); this.ce.novo = true; return; }
    this.esquerda(a, pecas, P, U, raiz, pist, bomba, melee); this.ie.passo(dt, this.e, this.w); if (!joga) this.vive(this.e, s, m, a, 20, false); this.braco(dt, e, this.e, this.ce, OMBRO[pist ? 'pistol' : 'e'], POLO[pist ? 'pistol' : 'e'], raiz, s, m, a, -1);
  }

  // Direita: sempre no punho. O indicador fica fora do gatilho quando não é hora de atirar
  direita(dt, a, pecas, P, U, melee) {
    const D = this.d, g = a.gesto, T = a.tiro, olha = g === 'olha', fora = !melee && (g === 'troca' || olha || g === 'saca' || g === 'mania' || a.corre > 0.4 || (a.quieto > 3.5 && a.mira === 0)); this.reto = segue(this.reto, fora ? 1 : 0, 10, T < 0.2 ? 60 : 16, dt); D.set(P.punho);
    if (!melee && this.reto > 0.001) mistura(P.punho, P.reto, this.reto, D);
    if (a.tipo === 'sniper' && P.ferrolho && (g === 'ciclo' || (olha && a.exame === 'arma'))) {
      const [v, z, x] = olha ? [[2.45, 3.0], [4.0, 4.6], a.olha] : [CICLO.vai, CICLO.volta, T], k = vai(x, v) * (1 - vai(x, z)); junto(P.ferrolho, U.bolt.matrix, A1); if (k > 0) mistura(P.reto, A1, x < z[0] ? vai(x, v) : 1 - vai(x, z), D, ARCO_D);
    }
    if (!melee) { const ap = Math.max(0, 1 - Math.abs(T - 0.035) / 0.05) * (1 - this.reto); D[8] += ap * 0.07; D[9] += ap * 0.16; } // aperta o gatilho
    if (melee && pecas.abre > 0.004) for (const [i, k] of [[1, 0.75], [2, 1], [3, 1.05], [0, 0.35], [4, 0.3]]) { const j = 7 + i * 4; D[j + 1] *= 1 - pecas.abre * 0.55 * k; D[j + 2] *= 1 - pecas.abre * 0.6 * k; D[j + 3] *= 1 - pecas.abre * 0.5 * k; } // a faca gira: os dedos deixam passar
  }
  // Esquerda: apoio, carregador, ferrolho, granada
  esquerda(a, pecas, P, U, raiz, pist, bomba, melee) {
    const E = this.e, g = a.gesto, rec = a.rec, scope = a.tipo === 'sniper', livre = (o) => junto(SOLTA, M.copy(raiz.matrix).invert(), o), curso = pist ? 0.034 : 0.042;
    if (g === 'joga') return this.granada(a.joga, P, raiz, E, melee, livre);
    E.set(P.apoio); if (bomba) E[2] += U.bolt.position.z; // a mão vai junto com a telha
    if (g === 'saca') { livre(A1); mistura(A1, P.apoio, vai(a.desde, pist ? [0.06, 0.36] : [0.08, 0.42]), E); }
    else if (g === 'troca' && bomba) {
      const m = pecas.punhado, r = pecas.leva; M.compose(T.set(m[0], m[1], m[2]), Q2.setFromEuler(E3.set(m[3], 0, m[4])), UM); junto(P.pente, M, A1);
      if (r < 1) { A2.set(E); mistura(A2, A1, r, E, ARCO_E); } else E.set(A1);
    } else if (g === 'troca') {
      junto(P.pente, U.mag.matrix, A1);
      if (rec < 0.15) mistura(P.apoio, A1, vai(rec, [0.015, 0.145]), E, ARCO_E);
      else if (rec < 0.63) { E.set(A1); const s = seg(rec, 0.33, 0.37) * (1 - seg(rec, 0.4, 0.45)); for (let i = 8; i < 27; i++) if ((i - 7) % 4) E[i] *= 1 - s * 0.3; }
      else if (a.vazia && P.ferrolho && !scope) { const s = clamp((rec - 0.8) / 0.03, 0, 1); M.makeTranslation(0, 0, lerp(U.bolt.position.z, curso * 1.25, s) - (pist ? 0.034 * (1 - seg(rec, 0.7, 0.76)) * 0.4 : 0)); junto(P.ferrolho, M, A2); if (rec < 0.83) mistura(A1, A2, vai(rec, [0.63, 0.725]), E, ARCO_S); else mistura(A2, P.apoio, vai(rec, [0.83, 0.975]), E, ARCO_S); }
      else mistura(A1, P.apoio, vai(rec, [0.63, 0.86]), E, ARCO_E);
    } else if (g === 'olha' && a.exame === 'pente') {
      const K = a.inspecao.mao, t = a.olha; junto(P.pente, U.mag.matrix, A1); if (t < K[1][0]) mistura(P.apoio, A1, vai(t, K[0]), E, ARCO_E); else mistura(A1, P.apoio, vai(t, K[1]), E, ARCO_E);
    } else if (g === 'olha') {
      const I = a.inspecao, t = a.olha; let de = P.apoio;
      if (I.livre) { livre(A1); mistura(P.apoio, A1, vai(t, I.livre), E, ARCO_E); de = A1; }
      if (P.ferrolho && !scope && t > I.vai[0]) { M.makeTranslation(0, 0, U.bolt.position.z); junto(P.ferrolho, M, A2); if (t < I.volta[0]) mistura(de, A2, vai(t, I.vai), E, ARCO_S); else mistura(A2, P.apoio, vai(t, I.volta), E, ARCO_S); } else if (I.livre && t > I.vai[0]) mistura(de, P.apoio, vai(t, I.vai), E, ARCO_E);
      if (I.tambor) this.tamborila(t - I.tambor, E);
    } else if (g === 'mania' && a.mania.mao === 'ajeita') { // larga, escorrega para trás e pega de novo
      const t = a.mt, k = seg(t, 0.15, 0.45) * (1 - seg(t, 0.75, 1.15)), l = seg(t, 0.2, 0.6) * (1 - seg(t, 0.85, 1.4)); if (!pist) E[2] += l * 0.026; for (let i = 0; i < 5; i++) { const j = 7 + i * 4, q = k * (0.8 + 0.1 * i); E[j + 1] -= q * 0.24; E[j + 2] -= q * 0.3; E[j + 3] -= q * 0.16; }
    } else if (g === 'mania' && a.mania.mao === 'tambor') this.tamborila(a.mt - 0.45, E);
  }
  tamborila(t, E) { for (let i = 0; i < 4; i++) { const x = (t - (3 - i) * 0.09) / 0.34, h = x > 0 && x < 2 ? Math.sin(x * Math.PI) ** 2 * (x < 1 ? 1 : 0.7) : 0; E[8 + i * 4] -= h * 0.3; E[9 + i * 4] -= h * 0.22; } }
  granada(t, P, raiz, E, melee, livre) {
    const k = LANCA.mao(t), solta = seg(t, LANCA.solta - 0.02, LANCA.solta + 0.06), p = A2; p[0] = k[0]; p[1] = k[1]; p[2] = k[2]; Q.setFromEuler(E3.set(k[3], k[4], k[5])).toArray(p, 3);
    for (let i = 0; i < 5; i++) { const j = 7 + i * 4, f = i === 4; p[j] = lerp(f ? 0.25 : 0.02, f ? -0.1 : 0.09 - i * 0.06, solta); p[j + 1] = lerp(f ? 0.25 : 0.72, f ? 0 : 0.16, solta); p[j + 2] = lerp(f ? 0.35 : 0.85, 0.2, solta); p[j + 3] = lerp(f ? 0.3 : 0.5, 0.12, solta); }
    junto(p, M.copy(raiz.matrix).invert(), A1); const v = vai(t, LANCA.volta); if (v <= 0) E.set(A1); else { if (melee) livre(A2); mistura(A1, melee ? A2 : P.apoio, v, E, null); }
  }

  // Dedos vivos: cada um respira e reaperta no seu tempo, e no tiro a mão inteira sente
  vive(H, s, m, a, semente, melee) {
    const t = s.t, calma = 1 - a.mira * 0.55, k = m.mao, E = semente > 0;
    for (let i = 0; i < 5; i++) {
      const j = 7 + i * 4, n = semente + i * 3, gat = !E && i === 0; if (gat && this.reto < 0.5) continue; // no gatilho o indicador é preciso
      const v = vagueia(t * (0.42 + i * 0.05), n) * calma, solta = Math.max(0, ruido(t * 0.55, n + 90) - 0.62) * 2.4 * calma, c = (E ? -0.055 : 0.05) * k * (i === 4 ? 0.7 : 1 - Math.abs(i - 1) * 0.16);
      H[j] += v * 0.006; H[j + 1] += v * 0.011 - solta * (i === 4 ? 0.05 : 0.1) + c * 0.55; H[j + 2] += v * 0.021 - solta * 0.1 + c * 1.25; H[j + 3] += vagueia(t * 0.6, n + 40) * 0.016 * calma - c * 0.5;
    }
    // A pegada não é cola: no coice a arma gira um pouco dentro da mão, e a de apoio escorrega um milímetro ou dois
    H[0] += vagueia(t * 0.5, semente + 60) * 0.0006 * calma; H[1] += vagueia(t * 0.46, semente + 63) * 0.0006 * calma; if (E) H[2] += m.recuo * 0.11 + vagueia(t * 0.38, 66) * 0.0008 * calma;
    if (!melee) { Q2.setFromAxisAngle(T.set(1, 0, 0), clamp(-m.sobe * (E ? 0.1 : 0.2), -0.05, 0.05)).multiply(Q.fromArray(H, 3)).toArray(H, 3); }
  }

  // Do pulso ao ombro, no espaço da câmera
  braco(dt, mao, H, cot, base, polo, raiz, s, m, a, lado) {
    junto(H, raiz.matrix, A1); W.set(A1[0], A1[1], A1[2]);
    // O ombro é do corpo: sobe com o ar, fica para trás no giro, recebe o coice e balança com o passo
    O.set(base.x - m.ay * 0.16 + a.corpo[0] * 0.3, base.y + (s.ar01 - 0.5) * 0.009 * s.fundo + m.ax * 0.1 + clamp(a.corpo[1], -0.03, 0.03) * 0.4 + lado * m.balanco * 0.12, base.z + m.recuo * 0.8 + (s.ar01 - 0.5) * 0.004);
    const c = cot.passo(dt, dobraBraco(O, W, polo, BRACO, FRENTE, T)); T.copy(c).sub(W); T.setLength(FRENTE).add(W); mao.aplica(A1, T, 0.95, O);
  }
}
