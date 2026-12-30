import * as THREE from 'three';
import { Clarao } from '../clarao.js';
import { GUN_INFO } from '../medidas.js';

const EIXO_ALAVANCA = 0.066; // altura do eixo em torno do qual a alavanca do ferrolho sobe
const FRENTE = new THREE.Vector3(0, 0, -1), BOCA = new THREE.Vector3();

// A arma na cena: guarda os modelos já montados, põe um na mão, mexe as peças e acende o clarão na boca do cano
export class Arma {
  constructor(constroi) {
    this.constroi = constroi; this.raiz = new THREE.Group(); this.vistas = {}; this.vista = null; this.info = null; this.knife = undefined; this.brilho = 0; this.fogo = new Clarao(2);
  }
  pega(id, look) { return (this.vistas[[id, look.skin, look.knife]] ??= this.constroi(id, look)); }
  /** Põe a arma na mão. Devolve se ela mudou */
  poe(id, look) {
    const v = this.pega(id, look); if (this.vista === v && this.raiz.children.includes(v)) return false;
    this.vista = v; this.info = GUN_INFO[id]; this.knife = look.knife; this.raiz.clear(); this.raiz.add(v, this.fogo.mesh); this.fogo.apaga(); return true;
  }
  /** As partes: { gun, mag, bolt } */
  get pecas() { return this.vista.userData; }
  /** Um lugar da arma, no espaço dela, `antes` metros aquém da boca do cano */
  boca(out, antes = 0) { return out.set(0, this.info.eject[1] || 0.05, this.info.muzzle + antes); }
  /** O fogo sai menor com a arma no olho, para não tapar o alvo */
  dispara([forca, desenho], mira) { this.brilho = forca || 0.6; this.fogo.acende(this.boca(BOCA, -0.008), FRENTE, [forca * (1 - 0.6 * mira), desenho], this.info.hold === 'pistol' ? 0.13 : 0.15); }
  mexe({ puxa, ergue, pente }, p, faca) {
    if (faca) return;
    const { bolt, mag } = this.pecas, a = ergue * 0.95; bolt.position.set(EIXO_ALAVANCA * Math.sin(a), EIXO_ALAVANCA * (1 - Math.cos(a)), puxa * p.ferrolho.curso); bolt.rotation.z = a;
    if (pente) { mag.position.set(pente[0], pente[1], pente[2]); mag.rotation.set(pente[3], 0, pente[4]); } else { mag.position.set(0, 0, 0); mag.rotation.set(0, 0, 0); }
  }
}
