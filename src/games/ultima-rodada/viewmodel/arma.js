import * as THREE from 'three';
import { canvasTexture } from '../../../shared/textures.js';
import { GUN_INFO } from '../medidas.js';

const EIXO_ALAVANCA = 0.066; // altura do eixo em torno do qual a alavanca do ferrolho sobe

function materialClarao() {
  const tex = canvasTexture(256, 256, (x) => {
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 126); g.addColorStop(0, '#fff'); g.addColorStop(0.18, '#ffe9b0'); g.addColorStop(0.45, 'rgba(255,150,50,.4)'); g.addColorStop(1, 'rgba(255,90,0,0)');
    x.fillStyle = g; x.translate(128, 128);
    for (let i = 0; i < 9; i++) { x.rotate(0.7 + (i % 3) * 0.13); x.beginPath(); x.ellipse(0, 0, 60 + (i % 4) * 22, 13 + (i % 3) * 5, 0, 0, 7); x.fill(); }
  }, false);
  return new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(9, 6.5, 4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
}

// A arma na cena: guarda os modelos já montados, põe um na mão, mexe as peças e acende o clarão na boca do cano
export class Arma {
  constructor(constroi) {
    this.constroi = constroi; this.raiz = new THREE.Group(); this.vistas = {}; this.vista = null; this.info = null; this.knife = undefined; this.brilho = 1;
    this.clarao = new THREE.Sprite(materialClarao());
  }
  pega(id, look) { return (this.vistas[[id, look.skin, look.knife]] ??= this.constroi(id, look)); }
  /** Põe a arma na mão. Devolve se ela mudou */
  poe(id, look) {
    const v = this.pega(id, look); if (this.vista === v && this.raiz.children.includes(v)) return false;
    this.vista = v; this.info = GUN_INFO[id]; this.knife = look.knife; this.raiz.clear(); this.raiz.add(v, this.clarao);
    this.clarao.position.set(0, this.info.eject[1] || 0.05, this.info.muzzle - 0.05); return true;
  }
  /** As partes: { gun, mag, bolt } */
  get pecas() { return this.vista.userData; }
  dispara(mudo) { const c = this.clarao; c.material.rotation = Math.random() * 6; c.scale.setScalar((0.13 + Math.random() * 0.1) * (mudo ? 0.28 : 1)); this.brilho = mudo ? 0.18 : 1; }
  mexe({ puxa, ergue, pente, tiro }, p, faca) {
    this.clarao.visible = tiro < 0.045 && !faca; if (faca) return;
    const { bolt, mag } = this.pecas, a = ergue * 0.95; bolt.position.set(EIXO_ALAVANCA * Math.sin(a), EIXO_ALAVANCA * (1 - Math.cos(a)), puxa * p.ferrolho.curso); bolt.rotation.z = a;
    if (pente) { mag.position.set(pente[0], pente[1], pente[2]); mag.rotation.set(pente[3], 0, pente[4]); } else { mag.position.set(0, 0, 0); mag.rotation.set(0, 0, 0); }
  }
}
