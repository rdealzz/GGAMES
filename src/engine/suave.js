import * as THREE from 'three';
import { lerp, wrapAngle } from '../core/util.js';

// Imagem lisa sobre regras em passo fixo. Antes de cada passo guarda onde cada um estava; na hora de desenhar, põe todo mundo
// entre o passo anterior e o atual; antes do próximo passo, devolve a posição de verdade. As regras nunca veem a posição emprestada.
// Sem isso, um monitor de 144 Hz mostraria 1 ou 0 passos por quadro, e o movimento tremeria.
const SALTO2 = 1; // quem andou mais de 1 m num passo renasceu ou foi levado: não desliza até lá

class Rastro {
  constructor() { this.pos = new THREE.Vector3(); this.real = new THREE.Vector3(); this.a = new Float64Array(6); this.r = new Float64Array(6); this.passo = -1; }
}
const le = (o, l) => { l[0] = o.yaw || 0; l[1] = o.pitch || 0; l[2] = o.crouch || 0; l[3] = o.ads || 0; l[4] = o.punch?.x || 0; l[5] = o.punch?.y || 0; };

export class Suave {
  constructor() { this.rastros = new WeakMap(); this.passo = 0; this.postos = []; }
  /** Antes de um passo. `cada(f)` chama f para tudo que se move */
  guarda(cada) {
    this.passo++;
    cada((o) => { let t = this.rastros.get(o); if (!t) this.rastros.set(o, (t = new Rastro())); t.passo = this.passo; t.pos.copy(o.pos); le(o, t.a); });
  }
  /** Antes de desenhar. A mira do jogador vem direto do mouse, sem passar por aqui: girar não tem atraso */
  aplica(cada, alfa) {
    cada((o) => {
      const t = this.rastros.get(o); if (!t || t.passo !== this.passo || t.pos.distanceToSquared(o.pos) > SALTO2) return;
      t.real.copy(o.pos); le(o, t.r); this.postos.push(o);
      o.pos.lerpVectors(t.pos, t.real, alfa);
      if (!o.punch) { if (o.yaw !== undefined) o.yaw = t.a[0] + wrapAngle(t.r[0] - t.a[0]) * alfa; return; }
      if (!o.isPlayer) { o.yaw = t.a[0] + wrapAngle(t.r[0] - t.a[0]) * alfa; o.pitch = lerp(t.a[1], t.r[1], alfa); }
      o.crouch = lerp(t.a[2], t.r[2], alfa); o.ads = lerp(t.a[3], t.r[3], alfa); o.punch.x = lerp(t.a[4], t.r[4], alfa); o.punch.y = lerp(t.a[5], t.r[5], alfa);
    });
  }
  /** Antes de qualquer regra rodar de novo */
  desfaz() {
    for (const o of this.postos) {
      const t = this.rastros.get(o), r = t.r; o.pos.copy(t.real);
      if (!o.punch) { if (o.yaw !== undefined) o.yaw = r[0]; continue; }
      if (!o.isPlayer) { o.yaw = r[0]; o.pitch = r[1]; }
      o.crouch = r[2]; o.ads = r[3]; o.punch.x = r[4]; o.punch.y = r[5];
    }
    this.postos.length = 0;
  }
}
