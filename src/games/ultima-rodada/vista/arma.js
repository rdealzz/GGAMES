import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../shared/util.js';
import { BOMBEIA, CICLO, PUXA, TROCA, TUBO } from '../gestos.js';
import { PIVOT, RING } from '../models.js';
import { BOMBA, NADE } from '../weapons.js';

const TAU = Math.PI * 2, seg = (t, a, b) => smoothstep(a, b, t), mola = (t) => t * t * t * (t * (t * 6 - 15) + 10), T3 = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), LONGE = [0, 0, 0, 0, 0];

// As peças que se mexem dentro da arma: ferrolho, carregador, telha da escopeta, cartucho na mão e a faca girando nos dedos.
// Não sabe onde a arma está nem quem a segura; as mãos leem daqui onde cada peça ficou.
export class Pecas {
  constructor() { this.telha = 0; this.leva = 0; this.punhado = LONGE; this.abre = 0; }
  /** `a`: Animacao. `U`: { gun, mag, bolt } da arma. `tranco(y, torce, z)`: devolve à arma o soco de cada encaixe */
  passo(dt, a, f, w, info, U, faca, tranco) {
    const melee = info.hold === 'knife', pist = info.hold === 'pistol', bomba = !!info.bomba, { rec, gesto: g } = a, T = a.tiro;
    if (info.hold === 'nade') { U.gun.visible = !(f.lanca >= NADE.sai); this.abre = 0; return; } // largou: a mão segue vazia. O anel vai com a esquerda (bracos.js)
    if (a.mudou) this.antes = 0;
    if (bomba) this.cartuchos(a, f);
    // Ferrolho recua a cada tiro e trava aberto com o pente vazio
    let bolt = w.scope || bomba ? 0 : Math.max(0, 1 - T / 0.085) * (T < 0.012 ? T / 0.012 : 1), ergue = 0, mg = null; const agora = g === 'troca' ? rec : g === 'olha' ? a.olha : 0, bate = (t) => this.antes < t && agora >= t;
    if (pist && f.gun.ammo === 0 && (rec < 0 || rec < 0.79)) bolt = 1;
    if (bomba) { mg = rec >= 0 ? this.cart : null; bolt = Math.max(g === 'ciclo' ? BOMBEIA.telha(T)[0] : 0, this.telha); }
    else if (g === 'troca') {
      mg = TROCA[info.hold].pente(rec); if (a.vazia && !w.scope) bolt = Math.max(rec < 0.79 && pist ? 1 : 0, PUXA(rec)[0] * (pist ? 1.12 : 1));
      if (bate(0.19)) tranco(-0.004, 0.018, 0.002); if (bate(0.6)) tranco(0.011, -0.03, -0.004); if (a.vazia && bate(0.815)) tranco(-0.004, 0.024, -0.009); // tirar, encaixar e soltar
    }
    if (g === 'olha' && !melee) {
      const O = a.inspecao, t = a.olha;
      if (a.exame === 'pente') { mg = O.pente(t); if (bate(O.estala[0])) tranco(-0.003, 0.014, 0.001); if (bate(O.estala[1])) tranco(0.009, -0.024, -0.003); }
      else { const p = O.puxa(t)[0]; if (w.scope) { ergue = seg(t, 3.0, 3.2) * (1 - seg(t, 3.85, 4.02)); bolt = p * 1.4; } else bolt = Math.max(bolt, p); if (bate(3.9)) tranco(-0.003, 0.016, -0.006); }
    }
    this.antes = agora;
    if (g === 'ciclo' && !bomba) { const k = CICLO.ferrolho(T); ergue = k[0]; bolt = k[1]; }
    if (!melee) {
      const b = U.bolt, n = ergue * 0.95; b.position.set(0.066 * Math.sin(n), 0.066 * (1 - Math.cos(n)), bolt * (bomba ? 0.076 : pist ? 0.034 : w.scope ? 0.075 : 0.042)); b.rotation.z = n; b.updateMatrix();
      if (mg) { U.mag.position.set(mg[0], mg[1], mg[2]); U.mag.rotation.set(mg[3], 0, mg[4]); } else { U.mag.position.set(0, 0, 0); U.mag.rotation.set(0, 0, 0); } U.mag.updateMatrix();
    }
    this.gira(dt, a, U, melee, faca);
  }
  /** Recarga da escopeta: onde estão a arma, o cartucho e a mão neste instante */
  cartuchos(a, f) {
    this.telha = 0; a.deitada = null; const { rec, total } = a; if (rec < 0) return; const R = f.rec, t = (rec * total) / (R?.k || 1), n = R?.n || 4, x = (t - BOMBA.entra) / BOMBA.cada, i = clamp(Math.floor(x), 0, n - 1), c = clamp(x - i, 0, 1), sobra = t - BOMBA.entra - n * BOMBA.cada, fim = R?.vazia ? BOMBA.puxa : BOMBA.fim;
    const m = (this.punhado = TUBO.mao(x < 0 ? 0 : c)), volta = R?.vazia ? 0.3 : fim, k = mola(clamp(t / (BOMBA.entra * 0.9), 0, 1)) * (1 - mola(clamp(sobra / fim, 0, 1))), [e, s] = x >= 0 && x < n ? TUBO.tranco(c) : [0, 0];
    this.leva = x < 0 ? clamp(t / BOMBA.entra, 0, 1) : 1 - clamp(sobra / volta, 0, 1);
    // O cartucho fica na ponta dos dedos, com o vermelho para fora, e escorrega para dentro no fim
    const q = x >= 0 && x < n && c < 0.77 ? m : x < 0 ? TUBO.mao(0) : null, d = q ? 0.022 * (1 - clamp((c - 0.6) / 0.16, 0, 1)) : 0; this.cart = q ? [q[0], q[1] + Math.sin(q[3]) * d, q[2] - Math.cos(q[3]) * d, q[3], q[4]] : LONGE;
    if (R?.vazia && sobra > 0.3) this.telha = BOMBEIA.telha(sobra - 0.3 + 0.17)[0];
    a.deitada = TUBO.deita.map((v, j) => v * k + (j === 1 ? e * 0.004 : j === 3 ? e * 0.018 - s * 0.01 : j === 5 ? e * 0.02 : 0) * k);
  }
  /** A faca gira na mão ao sacar e ao inspecionar. `abre`: quanto os dedos têm de deixar passar */
  gira(dt, a, U, melee, k) {
    const t = a.gesto === 'olha' ? a.olha : 99, g = U.gun, spin = (n, a, b, x) => n * TAU * (1 - mola(clamp((x - a) / (b - a), 0, 1))), volta = (a, b) => mola(clamp((t - a) / (b - a), 0, 1));
    g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); if (!melee) { this.abre = 0; return; }
    let turn = 0, py = -0.042, pz = 0.02, phi = 0, psi = 0; const s = a.desde;
    if (k === 'garra') { pz = RING.z; py = RING.y; turn = spin(-2, 0.05, 0.85, s); }
    else if (k === 'asa') { phi = lerp(Math.PI, -TAU, mola(clamp((s - 0.08) / 0.62, 0, 1))); psi = lerp(0, -TAU, mola(clamp((s - 0.2) / 0.66, 0, 1))); if (s > 0.95) phi = psi = 0; }
    else turn = spin(k === 'baioneta' ? -1 : 1, 0.06, 0.62, s);
    if (t < 4.4) {
      if (k === 'garra') turn -= TAU * 3 * volta(0.45, 1.7) + TAU * 2 * volta(2.3, 3.3);
      else if (k === 'asa') { phi -= TAU * (volta(0.35, 1.0) + volta(1.1, 1.7) + volta(2.4, 3.15)); psi -= TAU * (volta(0.45, 1.12) + volta(1.2, 1.8) + volta(2.55, 3.3)); }
      else turn += TAU * volta(1.75, 2.5);
    }
    if (k === 'asa') { // cabo solto e lâmina giram nos pinos
      const [a, b] = PIVOT;
      U.bolt.rotation.x = phi; U.bolt.position.copy(a).sub(T3.copy(a).applyAxisAngle(X, phi));
      U.mag.rotation.x = psi; U.mag.position.copy(b).sub(a).applyAxisAngle(X, phi).add(a).sub(T3.copy(b).applyAxisAngle(X, psi));
    }
    if (turn) { g.rotation.x = turn; g.position.set(0, py, pz).sub(T3.set(0, py, pz).applyAxisAngle(X, turn)); }
    const giro = turn + phi + psi, vel = Math.abs(giro - (this.giro ?? giro)) / Math.max(dt, 1e-3); this.giro = giro; this.abre = damp(this.abre, clamp(vel / 9, 0, 1), 14, dt);
  }
}
