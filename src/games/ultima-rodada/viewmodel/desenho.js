import * as THREE from 'three';
import { filtraTudo } from '../../../shared/receitas.js';
import { PROFUNDIDADE } from '../../../shared/shell.js';
import { magra } from '../magra.js';

const FAIXA = 0.02; // a arma usa os primeiros 2% da profundidade: nunca atravessa parede (ver post.js)

// Desenha braços e arma por cima do cenário e escolhe quanto isso custa em cada placa
export class Desenho {
  constructor({ cena, lente, arma, bracos, luz }) {
    Object.assign(this, { cena, cam: lente.cam, arma, bracos, sol: luz.sol }); this.capricha = false; this.vezSombra = false; this.semSombra = false; this.espera = 0; this.filtrado = [];
    // Primeira peça da fila, sem triângulos: aperta a profundidade só depois do mapa de sombra
    const f = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial()); f.geometry.setDrawRange(0, 0); f.frustumCulled = false; f.renderOrder = -99; f.onBeforeRender = (r) => r.getContext().depthRange(0, FAIXA); cena.add(f);
  }
  aquece(r) { this.comTudo(() => { this.marca(r); this.render(r); }); }
  /** Põe todas as armas em cena só enquanto `faz` roda */
  comTudo(faz) {
    const { raiz, clarao: F, vistas } = this.arma, l = [...raiz.children]; for (const v of Object.values(vistas)) raiz.add(v); const vis = F.visible; F.visible = true; F.frustumCulled = false; raiz.add(F);
    const fora = []; this.cena.traverse((o) => { if (o.isMesh && (o.frustumCulled || !o.visible)) { fora.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); // lente e relógio ficam fora do quadro e só subiam no meio da partida
    const res = faz(); for (const [o, v, f] of fora) { o.visible = v; o.frustumCulled = f; }
    F.visible = vis; raiz.clear(); for (const o of l) raiz.add(o); return res;
  }
  /** Texturas de lado: mais leituras na placa boa, menos na fraca */
  filtro(r, nivel) {
    const a = nivel > 3 ? 4 : nivel > 1 ? 2 : 1, v = this.arma.raiz.children[0], m = this.bracos.maos, F = this.filtrado; if (F[0] === a && F[1] === v && F[2] === m) return;
    this.filtrado = [a, v, m]; filtraTudo(r, this.cena, a);
  }
  /** Placa fraca: sem a sombra da mão na arma, e com malhas de um quinto dos triângulos. As outras armas se afinam uma por vez, com o jogo andando */
  leve(sim) {
    const v = this.arma.vista, m = this.bracos.maos; this.semSombra = sim; this.sol.shadow.intensity = sim ? 0 : 1; if (v && (v.afinada !== sim || m.afinada !== sim)) { this.afina(v, sim); this.afina(m, sim, m.d.g, m.e.g); }
    if (sim && ++this.espera > 40) { this.espera = 0; const o = Object.values(this.arma.vistas).find((x) => !x.afinada); if (o) this.afina(o, true); }
  }
  afina(dono, sim, ...raizes) { dono.afinada = sim; for (const r of raizes.length ? raizes : [dono]) r.traverse((o) => { if (o.isMesh) o.geometry = sim ? magra((o.userData.cheia ??= o.geometry)) : o.userData.cheia || o.geometry; }); }
  /** Só a profundidade de braços e arma, antes do cenário (ver post.js) */
  marca(r) {
    const fora = [], sm = r.shadowMap.autoUpdate; this.cena.traverseVisible((o) => { if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && [o.material].flat().some((m) => m.transparent || m.depthWrite === false || m.alphaTest > 0 || !m.visible)) fora.push(o); });
    for (const o of fora) o.visible = false; this.cena.overrideMaterial = PROFUNDIDADE; r.shadowMap.autoUpdate = false;
    r.render(this.cena, this.cam); r.getContext().depthRange(0, 1);
    this.cena.overrideMaterial = null; r.shadowMap.autoUpdate = sm; for (const o of fora) o.visible = true;
  }
  render(r) {
    const sh = this.sol.shadow; sh.autoUpdate = !sh.map || (this.capricha && !this.semSombra); if (!sh.autoUpdate && !this.semSombra && (this.vezSombra = !this.vezSombra)) sh.needsUpdate = true; // a sombra da arma nela mesma: quadro sim, quadro não
    r.render(this.cena, this.cam); r.getContext().depthRange(0, 1);
  }
}
