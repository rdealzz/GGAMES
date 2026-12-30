import * as THREE from 'three';
import { lerp } from '../../../shared/util.js';

// A câmera que só enxerga a arma. Fica parada na origem: quem se mexe é a arma. O campo de visão é outro, para ela não esticar nas bordas
export class Lente {
  constructor() { this.cam = new THREE.PerspectiveCamera(54, 1, 0.01, 10); }
  proporcao(a) { this.cam.aspect = a; this.cam.updateProjectionMatrix(); }
  /** De um ponto da arma (no espaço da vista) para o mundo. Ela é desenhada com outra lente, então o que vale é onde ela aparece na tela */
  noMundo(p, camera) { const d = Math.max(0.12, -p.z), k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((this.cam.fov * Math.PI) / 360); return p.set(p.x * k, p.y * k, -d).applyMatrix4(camera.matrixWorld); }
  ajusta(p, mira) { const f = this.cam.aspect < 1 ? p.lente.emPe : p.lente.fov; this.cam.fov = lerp(f, p.noOlho?.arma || f, mira); this.cam.updateProjectionMatrix(); }
}
