import * as THREE from 'three';
import { damp } from '../../../shared/util.js';
import { MAO } from '../models.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), MED = [0, 0, 0];
const ALTO = new THREE.Vector3(-0.75, 0.1, 0.35), CHAVE = 1.55, AMBIENTE = 0.5; // de onde vem o céu aberto, na sombra; luz dele e do ambiente na mão e na arma
const DURA_CLARAO = 0.07;

// A luz do mapa chegando à arma e às mãos. É o único lugar desta pasta que sabe para onde a vista aponta, porque o sol
// não gira com ela. Nada do movimento passa por aqui.
export class Luz {
  constructor(cena) {
    this.cena = cena; this.sol = new THREE.DirectionalLight(0xffffff, 1); this.ceu = new THREE.HemisphereLight(0xffffff, 0x8a7a68, 1);
    // A mão faz sombra na arma, e a arma nela mesma
    const s = this.sol.shadow; this.sol.castShadow = true; s.mapSize.set(1024, 1024); Object.assign(s.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.5, far: 5 }); s.bias = -0.0006; s.normalBias = 0.0012; s.radius = 2.2;
    this.clarao = new THREE.PointLight(0xffa850, 0, 1.6, 1.6); this.postes = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 30, 1.7)); // clarão do tiro e os dois postes mais perto
    cena.add(this.sol, this.sol.target, this.ceu, this.clarao, ...this.postes);
    this.batido = 1; this.aberto = 1; // quanto do sol e quanto do céu chega em quem segura
  }
  usa(mapa) {
    const t = mapa.theme; this.mapa = mapa; this.aberto = 1; this.cena.environment = mapa.scene.environment; this.cena.environmentIntensity = t.ambient * AMBIENTE;
    this.rebate = t.night ? 0.5 : 0.85; this.ceu.color.set(t.night ? '#9fb6e6' : '#ffffff'); this.corSol = new THREE.Color(t.sunColor); this.corCeu = new THREE.Color(t.night ? '#a9bdf0' : '#e9f0ff'); this.sol.color.copy(this.corSol);
    this.direcao = new THREE.Vector3(...t.sun).normalize();
  }
  /** bate: 1 se o sol alcança quem segura. boca: a do cano, no espaço da vista. tiro: segundos desde o último, ou nada se não há clarão */
  passo(dt, camera, bate, boca, tiro, brilho) {
    const { mapa, sol, ceu } = this, t = mapa.theme; this.batido = damp(this.batido, bate, 7, dt);
    if (mapa.rebate) { const m = mapa.rebate.media(camera.position, MED), v = (m[0] * 0.2126 + m[1] * 0.7152 + m[2] * 0.0722) / mapa.rebate.aberto[0]; this.aberto = damp(this.aberto, Math.min(1.1, 0.3 + v * 0.8), 5, dt); this.cena.environmentIntensity = t.ambient * AMBIENTE * this.aberto; } // em beco, chega menos céu na arma
    // Na sombra quem ilumina é o pedaço de céu aberto: a mesma luz sai do sol e vai para o alto, à esquerda de quem joga, mais fraca. Assim a mão nunca fica chapada
    const k = this.batido * this.batido * (3 - 2 * this.batido); Q.copy(camera.quaternion).invert();
    sol.intensity = t.sunPower * k + (t.night ? 0.45 : 1) * CHAVE * this.aberto * (1 - k); sol.color.copy(this.corSol).lerp(this.corCeu, 1 - k); sol.shadow.radius = 2.2 + 3.5 * (1 - k); ceu.intensity = this.rebate * (1 + (1 - k) * (t.night ? 0.1 : 0.5));
    sol.target.position.set(0.05, -0.1, -0.42); sol.target.updateMatrixWorld();
    sol.position.copy(V.set(0, 1, 0).applyQuaternion(Q).add(ALTO).normalize().lerp(V2.copy(this.direcao).applyQuaternion(Q), k).normalize()).multiplyScalar(3).add(sol.target.position);
    // O reflexo do mapa chega girado para a vista
    MAO.sondaQ.value.setFromMatrix4(M4.makeRotationFromQuaternion(camera.quaternion)); MAO.sondaC.value.copy(camera.position); this.cena.environmentRotation.setFromQuaternion(Q);
    this.clarao.position.copy(boca); this.clarao.intensity = tiro < DURA_CLARAO ? 1.5 * brilho * (1 - tiro / DURA_CLARAO) ** 2 : 0; // a luz do gás cai depressa
    const L = mapa.lampadas; if (!L.length) { for (const p of this.postes) p.intensity = 0; return; }
    L.sort((a, b) => a.position.distanceToSquared(camera.position) - b.position.distanceToSquared(camera.position)); this.postes.forEach((p, i) => { p.intensity = L[i].intensity; p.color.copy(L[i].color); p.position.copy(L[i].position).sub(camera.position).applyQuaternion(Q); });
  }
}
