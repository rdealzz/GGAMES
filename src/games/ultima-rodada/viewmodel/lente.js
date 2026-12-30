import * as THREE from 'three';
import { lerp } from '../../../shared/util.js';

// A câmera que só enxerga a arma. Fica parada na origem: quem se mexe é a arma. O campo de visão é outro, para ela não esticar nas bordas
export class Lente {
  constructor() { this.cam = new THREE.PerspectiveCamera(54, 1, 0.01, 10); }
  proporcao(a) { this.cam.aspect = a; this.cam.updateProjectionMatrix(); }
  ajusta(p, mira) { const f = this.cam.aspect < 1 ? p.lente.emPe : p.lente.fov; this.cam.fov = lerp(f, p.noOlho?.arma || f, mira); this.cam.updateProjectionMatrix(); }
}
