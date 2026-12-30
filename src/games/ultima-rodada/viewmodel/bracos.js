import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../shared/util.js';
import { CICLO, OLHA } from '../gestos.js';
import { NP, junto, mistura } from '../maos.js';
import { PEGADAS } from '../pegadas.js';

// Mão esquerda solta, relaxada, fora do quadro (no espaço da vista)
const SOLTA = [-0.13, -0.36, -0.3, 0.32, -0.28, 0.3, 0.85, 0.05, 0.35, 0.5, 0.25, 0, 0.45, 0.6, 0.3, -0.04, 0.55, 0.65, 0.35, -0.1, 0.6, 0.7, 0.35, 0, 0.1, 0.25, 0.2];
const ARCO_E = [-0.035, -0.02, 0.01], ARCO_S = [-0.05, 0.035, 0.01], ARCO_D = [0.03, 0.012, 0.015]; // caminho da mão no ar: até o carregador, por cima da arma, até o ferrolho
const SOLTA_CABO = [[1, 0.75], [2, 1], [3, 1.05], [0, 0.35], [4, 0.3]]; // [dedo, quanto abre] para a faca girar
const vai = (t, [a, b]) => clamp((t - a) / (b - a), 0, 1), base = (dedo) => 7 + dedo * 4;
const POSES = {}, poses = (id, faca) => (POSES[id + faca] ??= (() => { const P = Object.fromEntries(Object.entries(PEGADAS[id === 'faca' ? 'faca:' + faca : id]).map(([k, v]) => [k, Float32Array.from(v)])); P.reto ??= P.punho; return P; })()); // `reto`: dedo fora do gatilho
const A1 = new Float32Array(NP), A2 = new Float32Array(NP), M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), UM = new THREE.Vector3(1, 1, 1);

// As duas mãos: pose no espaço da arma, gesto a gesto, dedos vivos e braço puxado pelo cotovelo.
// Lê o que a arma está fazendo (Controle) e onde ela está (Arma); não muda nenhum dos dois.
export class Bracos {
  constructor() {
    this.d = new Float32Array(NP); this.e = new Float32Array(NP); this.de = new Float32Array(NP); this.ee = new Float32Array(NP); // pose de agora e a de onde saiu, para emendar um gesto no outro sem pulo
    this.reto = 0; this.maos = null;
  }
  veste(maos, cena) { if (this.maos === maos) return; if (this.maos) cena.remove(this.maos.d.g, this.maos.e.g); this.maos = maos; cena.add(maos.d.g, maos.e.g); }
  mostra(sim, faca) { if (!this.maos) return; this.maos.d.g.visible = sim; this.maos.e.g.visible = sim && !faca; }
  segura(id, knife) { this.P = poses(id, id === 'faca' ? knife : ''); }

  /** abre: quanto os dedos soltam o cabo da faca. molas: { x, y, tranco }, para o cotovelo sentir o que a arma sente */
  passo(dt, E, C, arma, p, abre, molas) {
    if (C.trocou) { this.de.set(this.d); this.ee.set(this.e); }
    this.direita(dt, E, C, arma, abre); if (!E.faca) this.esquerda(E, C, arma, p); this.respira(E.t);
    if (C.emenda < 1) { A1.set(this.d); mistura(this.de, A1, C.emenda, this.d); if (!E.faca) { A1.set(this.e); mistura(this.ee, A1, C.emenda, this.e); } }
    const raiz = arma.raiz.matrix, c = p.cotovelo;
    junto(this.d, raiz, A1); this.maos.d.aplica(A1, this.cotovelo(c, c.d, A1, this.P.punho, molas));
    if (!E.faca) { junto(this.e, raiz, A2); this.maos.e.aplica(A2, this.cotovelo(c, c.e, A2, this.P.apoio, molas)); }
  }
  // Direita: no punho; o dedo sai do gatilho quando não é hora de atirar
  direita(dt, E, C, arma, abre) {
    const { P, d: D } = this, olha = C.gesto === 'olha';
    this.reto = damp(this.reto, !E.faca && (C.rec >= 0 || olha || C.gesto === 'saca') ? 1 : 0, 11, dt); D.set(P.punho);
    if (!E.faca && this.reto > 0.001) mistura(P.punho, P.reto, this.reto, D);
    if (E.luneta && P.ferrolho && (C.gesto === 'ciclo' || olha)) {
      const [x, ida, volta] = olha ? [C.olhar, [2.45, 3.0], [4.0, 4.6]] : [C.tiro, CICLO.vai, CICLO.volta], leva = vai(x, ida), traz = vai(x, volta), { bolt } = arma.pecas;
      bolt.updateMatrix(); junto(P.ferrolho, bolt.matrix, A1); if (leva * (1 - traz) > 0) mistura(P.reto, A1, x < volta[0] ? leva : 1 - traz, D, ARCO_D);
    }
    if (!E.faca) { const aperta = Math.max(0, 1 - Math.abs(C.tiro - 0.035) / 0.05) * (1 - this.reto); D[8] += aperta * 0.07; D[9] += aperta * 0.16; }
    else if (abre > 0.004) for (const [i, k] of SOLTA_CABO) { const j = base(i); D[j + 1] *= 1 - abre * 0.55 * k; D[j + 2] *= 1 - abre * 0.6 * k; D[j + 3] *= 1 - abre * 0.5 * k; }
  }
  // Esquerda: apoio, carregador, ferrolho
  esquerda(E, C, arma, p) {
    const { P, e: L } = this; L.set(P.apoio); if (E.bomba) L[2] += arma.pecas.bolt.position.z; // a mão vai junto com a telha
    if (C.gesto === 'saca') { this.livre(arma, A1); mistura(A1, P.apoio, vai(C.saque, E.pistola ? [0.06, 0.36] : [0.08, 0.42]), L); }
    if (C.rec >= 0) E.bomba ? this.cartucho(C.cartuchos) : this.carregador(E, C, arma, p);
    if (C.gesto === 'olha') this.inspeciona(E, C, arma);
  }
  cartucho({ mao: m, leva }) {
    const L = this.e; M.compose(V.set(m[0], m[1], m[2]), Q.setFromEuler(EU.set(m[3], 0, m[4])), UM); junto(this.P.pente, M, A1);
    if (leva < 1) { A2.set(L); mistura(A2, A1, leva, L, ARCO_E); } else L.set(A1);
  }
  carregador(E, C, arma, p) {
    const { P, e: L } = this, { rec, vazia } = C, { mag, bolt } = arma.pecas, curso = p.ferrolho.curso; mag.updateMatrix(); junto(P.pente, mag.matrix, A1);
    if (rec < 0.15) mistura(P.apoio, A1, vai(rec, [0.015, 0.145]), L, ARCO_E);
    else if (rec < 0.63) { L.set(A1); const s = smoothstep(0.33, 0.37, rec) * (1 - smoothstep(0.4, 0.45, rec)); for (let i = 8; i < NP; i++) if ((i - 7) % 4) L[i] *= 1 - s * 0.3; } // fora do quadro, troca um pelo outro
    else if (vazia && P.ferrolho && !E.luneta) { // puxa o ferrolho e solta
      const s = clamp((rec - 0.8) / 0.03, 0, 1); M.makeTranslation(0, 0, lerp(bolt.position.z, curso * 1.25, s) - (E.pistola ? curso * (1 - smoothstep(0.7, 0.76, rec)) * 0.4 : 0)); junto(P.ferrolho, M, A2);
      if (rec < 0.83) mistura(A1, A2, vai(rec, [0.63, 0.725]), L, ARCO_S); else mistura(A2, P.apoio, vai(rec, [0.83, 0.975]), L, ARCO_S);
    } else mistura(A1, P.apoio, vai(rec, [0.63, 0.86]), L, ARCO_E);
  }
  inspeciona(E, C, arma) {
    const { P, e: L } = this, O = OLHA[E.classe], t = C.olhar; let de = P.apoio;
    if (O.livre) { this.livre(arma, A1); mistura(P.apoio, A1, vai(t, O.livre), L, ARCO_E); de = A1; }
    if (P.ferrolho && !E.luneta && t > O.vai[0]) { M.makeTranslation(0, 0, arma.pecas.bolt.position.z); junto(P.ferrolho, M, A2); if (t < O.volta[0]) mistura(de, A2, vai(t, O.vai), L, ARCO_S); else mistura(A2, P.apoio, vai(t, O.volta), L, ARCO_S); }
    else if (O.livre && t > O.vai[0]) mistura(de, P.apoio, vai(t, O.vai), L, ARCO_E);
    if (O.tambor) for (let i = 0; i < 4; i++) { const x = (t - O.tambor - (3 - i) * 0.09) / 0.34, h = x > 0 && x < 2 ? Math.sin(x * Math.PI) ** 2 * (x < 1 ? 1 : 0.7) : 0; L[8 + i * 4] -= h * 0.3; L[9 + i * 4] -= h * 0.22; } // tamborila no guarda-mão
  }
  // Dedos nunca ficam parados: cada um respira no seu ritmo
  respira(n) { for (let i = 0; i < 5; i++) { const o = Math.sin(n * (0.9 + i * 0.17) + i * 1.9) * 0.012, u = Math.sin(n * (1.05 + i * 0.13) + i * 2.3) * 0.016, j = base(i); if (i) this.d[j + 2] += o; this.e[j + 1] += u * 0.6; this.e[j + 2] += u; } }
  livre(arma, out) { return junto(SOLTA, M.copy(arma.raiz.matrix).invert(), out); }
  // O cotovelo fica quase parado: é o pulso que dobra. mao: onde ela está; pega: onde segura a arma em repouso
  cotovelo({ base: b, segue: s, atraso: a, tranco: k }, c, mao, pega, m) {
    return V.set(c[0] + (mao[0] - b[0] - pega[0]) * s[0] + m.x * a[0], c[1] + (mao[1] - b[1] - pega[1]) * s[1] + m.y * a[1] + m.tranco * k[0], c[2] + (mao[2] - b[2] - pega[2]) * s[2] + m.tranco * k[1]);
  }
}
