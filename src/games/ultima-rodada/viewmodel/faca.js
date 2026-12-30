import * as THREE from 'three';
import { clamp, damp, lerp } from '../../../shared/util.js';
import { suave } from '../maos.js';
import { PIVOT, RING } from '../models.js';

const TAU = Math.PI * 2, AX = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3(), OLHA_FACA = 4.4;

/** A faca gira na mão ao sacar e ao inspecionar */
export class GiroDaFaca {
  constructor() { this.abre = 0; this.antes = null; } // abre: quanto os dedos soltam o cabo para ela passar
  passo(dt, { gun, bolt, mag }, faca, knife, s, t) { // s, t: segundos desde o saque e desde a inspeção
    gun.position.set(0, 0, 0); gun.rotation.set(0, 0, 0); if (!faca) return;
    const volta = (a, b) => suave((t - a) / (b - a)), saque = (n, a, b) => n * TAU * (1 - suave((s - a) / (b - a)));
    let giro = 0, py = -0.042, pz = 0.02, phi = 0, psi = 0;
    if (knife === 'garra') { pz = RING.z; py = RING.y; giro = saque(-2, 0.05, 0.85); }
    else if (knife === 'asa') { phi = lerp(Math.PI, -TAU, suave((s - 0.08) / 0.62)); psi = lerp(0, -TAU, suave((s - 0.2) / 0.66)); if (s > 0.95) phi = psi = 0; }
    else giro = saque(knife === 'baioneta' ? -1 : 1, 0.06, 0.62);
    if (t < OLHA_FACA) {
      if (knife === 'garra') giro -= TAU * 3 * volta(0.45, 1.7) + TAU * 2 * volta(2.3, 3.3);
      else if (knife === 'asa') { phi -= TAU * (volta(0.35, 1.0) + volta(1.1, 1.7) + volta(2.4, 3.15)); psi -= TAU * (volta(0.45, 1.12) + volta(1.2, 1.8) + volta(2.55, 3.3)); }
      else giro += TAU * volta(1.75, 2.5);
    }
    if (knife === 'asa') { // cabo solto e lâmina giram nos pinos
      const [a, b] = PIVOT;
      bolt.rotation.x = phi; bolt.position.copy(a).sub(V.copy(a).applyAxisAngle(AX, phi));
      mag.rotation.x = psi; mag.position.copy(b).sub(a).applyAxisAngle(AX, phi).add(a).sub(V.copy(b).applyAxisAngle(AX, psi));
    }
    if (giro) { gun.rotation.x = giro; gun.position.set(0, py, pz).sub(V.set(0, py, pz).applyAxisAngle(AX, giro)); }
    const soma = giro + phi + psi, vel = Math.abs(soma - (this.antes ?? soma)) / Math.max(dt, 1e-3); this.antes = soma; this.abre = damp(this.abre, clamp(vel / 9, 0, 1), 14, dt);
  }
}
