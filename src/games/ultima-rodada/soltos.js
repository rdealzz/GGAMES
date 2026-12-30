import * as THREE from 'three';
import { rng } from '../../shared/util.js';
import { PORTA } from './fisica/planta.js';
import { Molde } from './palco.js';
import { comRebate } from './rebate.js';
import { materialPeca } from './superficies.js';

// O que se vê do que a física move: caixas, papelão, tambores, pneus e folhas de porta. Uma malha por tipo e material, repetida:
// o monte inteiro custa poucos pedidos de desenho, e só quem está em movimento atualiza a própria posição.
const M4 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UM = new THREE.Vector3(1, 1, 1);
let CARTAO = null; const cartao = () => (CARTAO ??= comRebate(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })));
const CORES = { caixa: ['#ffffff', '#ead9c2', '#d8c9b4'], papelao: ['#ffffff', '#f0e2cc', '#dfd2be'], tambor: ['#3f6f86', '#a8492f', '#b98a2c', '#5d6664', '#4f6b3f'], pneu: ['#ffffff', '#cfcfcf'], porta: ['#ffffff'] };
/** Posição e giro entre o passo anterior e o atual */
export function entre(b, k, p, q) { const { ac, c, aq, q: B } = b; p.set(ac.x + (c.x - ac.x) * k, ac.y + (c.y - ac.y) * k, ac.z + (c.z - ac.z) * k); q.set(aq[0], aq[1], aq[2], aq[3]); if (!b.dorme) q.slerp(Q2.set(B[0], B[1], B[2], B[3]), k); else q.set(B[0], B[1], B[2], B[3]); }

function molde(tipo, vila) {
  const M = new Molde();
  if (tipo === 'caixa') {
    const e = 0.3, c = '#d9bd94', r = '#b48d60'; M.cx('madeira', 0.56, 0.56, 0.56, 0, 0, 0, c, 0.004);
    for (const s of [-1, 1]) for (const t of [-1, 1]) { M.cx('madeira', 0.075, 0.6, 0.075, s * (e - 0.0375), 0, t * (e - 0.0375), r, 0.006); M.cx('madeira', 0.45, 0.075, 0.03, 0, s * (e - 0.0375), t * (e - 0.015), r, 0.005); M.cx('madeira', 0.03, 0.075, 0.45, t * (e - 0.015), s * (e - 0.0375), 0, r, 0.005); }
    for (const t of [-1, 1]) { M.cx('madeira', 0.58, 0.07, 0.022, 0, 0, t * (e - 0.012), r, 0.004, 0, 0, 0.72 * t); M.cx('madeira', 0.022, 0.07, 0.58, t * (e - 0.012), 0, 0, r, 0.004, 0.72 * t); for (const s of [-1, 0, 1]) M.cx('madeira', 0.6, 0.022, 0.13, 0, t * (e - 0.011), s * 0.2, c, 0.004); }
  }
  if (tipo === 'papelao') { M.cx('cartao', 0.5, 0.4, 0.4, 0, 0, 0, '#a98356', 0.006); M.cx('cartao', 0.502, 0.002, 0.055, 0, 0.2, 0, '#c9b48c', 0.0005); for (const s of [-1, 1]) { M.cx('cartao', 0.002, 0.09, 0.055, s * 0.2505, 0.155, 0, '#c9b48c', 0.0005); M.cx('cartao', 0.16, 0.09, 0.002, 0.1, -0.08, s * 0.2005, '#e8e2d4', 0.0005); M.cx('cartao', 0.1, 0.012, 0.0024, 0.1, -0.06, s * 0.201, '#3a3530', 0.0005); M.cx('cartao', 0.12, 0.012, 0.0024, 0.1, -0.085, s * 0.201, '#3a3530', 0.0005); } }
  if (tipo === 'tambor') { const perfil = [[0, -0.425], [0.27, -0.425], [0.275, -0.44], [0.29, -0.43], [0.283, -0.41], [0.283, -0.165], [0.293, -0.15], [0.293, -0.135], [0.283, -0.12], [0.283, 0.12], [0.293, 0.135], [0.293, 0.15], [0.283, 0.165], [0.283, 0.41], [0.29, 0.43], [0.275, 0.44], [0.27, 0.42], [0, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)); M.por('liso', new THREE.LatheGeometry(perfil, 24), '#ffffff'); M.cl('liso', 0.035, 0.035, 0.018, 0.15, 0.428, 0.08, '#cfd2ce', 'y', 10); }
  if (tipo === 'pneu') { const perfil = [[0.19, -0.075], [0.2, -0.095], [0.27, -0.1], [0.315, -0.09], [0.33, -0.06], [0.332, -0.022], [0.322, -0.016], [0.322, 0.016], [0.332, 0.022], [0.33, 0.06], [0.315, 0.09], [0.27, 0.1], [0.2, 0.095], [0.19, 0.075], [0.2, 0.05], [0.26, 0.04], [0.26, -0.04], [0.2, -0.05], [0.19, -0.075]].map(([x, y]) => new THREE.Vector2(x, y)); M.por('cartao', new THREE.LatheGeometry(perfil, 26), '#1b1b1c'); }
  if (tipo === 'porta') { // folha com a dobradiça em x = 0, para o lado +x
    const { larga: L, alta: H } = PORTA, a = L - 0.012, m = 'madeira', c = vila ? '#7d9a86' : '#a9793f', r = vila ? '#5f7d6b' : '#7d5629', w = 0.13; M.cx(m, a - 0.02, H - 0.05, 0.036, a / 2 + 0.006, H / 2 + 0.015, 0, c, 0.003);
    for (const [x, y, lx, ly] of [[w / 2, 0, w, H], [a - w / 2, 0, w, H]]) M.cx(m, lx, ly - 0.03, 0.062, x + 0.008, H / 2 + 0.015, 0, r, 0.006); for (const y of [0.13, 1.02, H - 0.08]) M.cx(m, a - 2 * w + 0.02, 0.17, 0.058, a / 2 + 0.008, y, 0, r, 0.006);
    for (const s of [-1, 1]) { M.cx('liso', 0.09, 0.3, 0.006, a - 0.09, 1.1, s * 0.034, '#b9b6a8', 0.002); M.cx('liso', a - 0.05, 0.2, 0.005, a / 2 + 0.008, 0.13, s * 0.0325, '#8d8c84', 0.002); }
    for (const y of [0.3, 1.1, 1.9]) M.cl('liso', 0.018, 0.018, 0.13, 0.004, y, 0, '#6b6c68', 'y', 10);
  }
  const g = new THREE.Group(), o = M.fecha(g, { cartao: cartao() }); g.clear(); return Object.values(o).map((m) => ({ geo: m.geometry, mat: m.material }));
}

export class Soltos {
  constructor(map) {
    this.map = map; this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; this.lotes = []; const W = map.mundo, r = rng(9), vila = map.id === 'vila';
    for (const tipo of ['caixa', 'papelao', 'tambor', 'pneu', 'porta']) {
      const l = tipo === 'porta' ? W.portas : W.soltos.filter((b) => b.tipo === tipo); if (!l.length) continue;
      const cores = l.map(() => new THREE.Color(CORES[tipo][Math.floor(r() * CORES[tipo].length)]));
      const malhas = molde(tipo, vila).map(({ geo, mat }) => { const m = new THREE.InstancedMesh(geo, mat, l.length); m.name = 'solto'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cores.forEach((c, i) => m.setColorAt(i, c)); this.g.add(m); return m; });
      this.lotes.push({ l, malhas });
    }
    map.scene.add(this.g); this.mostra(1, true);
  }
  /** Leva cada peça que se mexeu para onde a física diz. k: quanto do passo atual já passou */
  mostra(k, tudo = false) {
    for (const { l, malhas } of this.lotes) {
      let mudou = false; for (let i = 0; i < l.length; i++) { const b = l[i]; if (!b.mexeu && !tudo) continue; if (b.dorme) b.mexeu = false; entre(b, k, P, Q); if (b.lado > 0) Q.multiply(VIRA); M4.compose(P, Q, UM); for (const m of malhas) m.setMatrixAt(i, M4); mudou = true; }
      if (mudou) for (const m of malhas) m.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() { this.g.traverse((o) => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose(); } }); this.g.removeFromParent(); }
}
const VIRA = new THREE.Quaternion(0, 1, 0, 0); // a folha da direita é a mesma, virada meia volta

/** Granada de mão e de fumaça, com alça e pino. Devolve um grupo com as malhas prontas para clonar */
export function moldeGranada(tipo) {
  const g = new THREE.Group(), lata = tipo === 'fumaca', cor = lata ? '#9aa7ad' : '#4d5c36', M = [], add = (geo, c, metalness = 0.2, roughness = 0.6) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, metalness, roughness })); m.castShadow = true; M.push(m); g.add(m); };
  if (lata) { add(new THREE.CylinderGeometry(0.031, 0.031, 0.125, 18), cor); add(new THREE.CylinderGeometry(0.0315, 0.0315, 0.018, 18).translate(0, 0.03, 0), '#c9b23a'); }
  else { const p = [[0, -0.048], [0.018, -0.047], [0.033, -0.034], [0.039, -0.01], [0.038, 0.012], [0.03, 0.034], [0.017, 0.045], [0, 0.046]].map(([x, y]) => new THREE.Vector2(x, y)); add(new THREE.LatheGeometry(p, 18), cor, 0.1, 0.75); add(new THREE.CylinderGeometry(0.0395, 0.0395, 0.006, 18).translate(0, 0, 0), '#b99a35', 0.1); }
  const t = lata ? 0.062 : 0.045; add(new THREE.CylinderGeometry(0.012, 0.015, 0.024, 12).translate(0, t + 0.012, 0), '#a9aaa4', 0.8, 0.35); add(new THREE.BoxGeometry(0.012, 0.075, 0.004).rotateX(0.32).translate(0, t - 0.014, 0.035), '#a9aaa4', 0.8, 0.35); add(new THREE.BoxGeometry(0.012, 0.005, 0.032).translate(0, t + 0.024, 0.012), '#a9aaa4', 0.8, 0.35); return g;
}
