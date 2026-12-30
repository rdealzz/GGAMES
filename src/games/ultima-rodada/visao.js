import * as THREE from 'three';
import { clamp, damp, lerp } from '../../shared/util.js';
import { PROFUNDIDADE } from '../../shared/shell.js';
import { filtraTudo } from '../../shared/receitas.js';
import { GUN_INFO, MAO, MIRA, buildView, maos } from './models.js';
import { PEGADAS } from './pegadas.js';
import { inv } from './skins.js';
import { desenho } from './coice.js';
import { Clarao } from './clarao.js';
import { magra } from './magra.js';
import { LEVE } from '../../shared/leve.js';
import { LANCA } from './gestos.js';
import { Animacao } from './vista/animacao.js';
import { Pecas } from './vista/arma.js';
import { Bracos } from './vista/bracos.js';
import { ajuste, perfil } from './vista/perfil.js';
import { Procedural } from './vista/procedural.js';

// Primeira pessoa: a cena da arma e das mãos, a luz dela e a ordem das coisas. O movimento mora em vista/, um arquivo por assunto:
//   sinais (quem segura) → animacao (o que está fazendo) + procedural (peso) → aqui vira a posição da arma → arma (peças) → bracos (mãos)
// Nenhum deles conhece o de baixo; a câmera (olhos.js) não conhece nenhum.
export const sua = (t) => t * t * (3 - 2 * t);
const POSES = {}, poses = (id, faca) => (POSES[id + faca] ??= (() => { const P = Object.fromEntries(Object.entries(PEGADAS[id === 'faca' ? 'faca:' + faca : id]).map(([k, v]) => [k, Float32Array.from(v)])); P.reto ??= P.punho; return P; })()); // `reto`: dedo fora do gatilho

export class Visao {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
    this.root = new THREE.Group();
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.fill = new THREE.HemisphereLight(0xffffff, 0x8a7a68, 1);
    // A mão faz sombra na arma, e a arma nela mesma
    const sh = this.sun.shadow; this.sun.castShadow = true; sh.mapSize.set(1024, 1024); Object.assign(sh.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.5, far: 5 }); sh.bias = -0.0006; sh.normalBias = 0.0012; sh.radius = 2.2;
    this.clarao = new THREE.PointLight(0xffa850, 0, 1.6, 1.6); this.postes = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 30, 1.7)); // clarão do tiro e os dois postes mais perto
    this.scene.add(this.root, this.sun, this.sun.target, this.fill, this.clarao, ...this.postes);
    // Primeira peça da fila, sem triângulos: aperta a profundidade só depois do mapa de sombra, para a arma nunca atravessar parede
    const faixa = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial()); faixa.geometry.setDrawRange(0, 0); faixa.frustumCulled = false; faixa.renderOrder = -99; faixa.onBeforeRender = (r) => r.getContext().depthRange(0, 0.02); this.scene.add(faixa);
    this.views = {};
    this.lit = 1; this.amb = 0.5; this.chave = 1.55; // luz do ambiente e luz do céu aberto na mão e na arma
    this.anima = new Animacao(); this.fisica = new Procedural(); this.pecas = new Pecas(); this.bracos = new Bracos(); this.tranco = (y, torce, z) => this.fisica.tranco(y, torce, z); this.mirava = 0;
    this.fogo = new Clarao(2); this.brilho = this.mira = 0;
  }
  // Monta tudo antes da partida para não travar na primeira troca
  prepare() { this.vesteMaos(); this.views = {}; this.id = null; for (const id of Object.keys(GUN_INFO)) this.get(id, mine(id)); this.maos.afinada = null; if (LEVE.on) for (const v of Object.values(this.views)) this.afina(v, true); }
  aquece(r) { this.comTudo(() => { this.marca(r); this.render(r); }); }
  /** Põe todas as armas em cena só enquanto `faz` roda */
  comTudo(faz) { const l = [...this.root.children]; for (const v of Object.values(this.views)) this.root.add(v); this.fogo.amostra(); this.root.add(this.fogo.mesh);
    const fora = []; this.scene.traverse((o) => { if (o.isMesh && (o.frustumCulled || !o.visible)) { fora.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); // lente e relógio ficam fora do quadro e só subiam no meio da partida
    const res = faz(); for (const [o, v, f] of fora) { o.visible = v; o.frustumCulled = f; }
    this.fogo.apaga(); this.root.clear(); for (const o of l) this.root.add(o); return res; }
  vesteMaos() { const m = maos(); if (this.maos === m) return; if (this.maos) this.scene.remove(this.maos.d.g, this.maos.e.g); this.maos = m; this.bracos.veste(m); this.scene.add(m.d.g, m.e.g); }
  get olhando() { const a = this.anima; return a.gesto === 'olha' && a.olha < a.inspecao.fim - 0.9; }
  get(id, look) { return (this.views[[id, look.skin, look.knife]] ??= buildView(id, look)); }
  /** Olhar a arma. Pedir de novo no meio passa para o carregador. Devolve 'arma', 'pente' ou null, se agora não dá */
  inspect(qual) { const a = this.anima; return a.inspeciona(qual || (a.gesto === 'olha' && a.exame === 'arma' ? 'pente' : 'arma')); }
  use(map) {
    this.map = map; this.ceu = 1;
    this.scene.environment = map.scene.environment;
    this.scene.environmentIntensity = map.theme.ambient * this.amb;
    this.rebate = map.theme.night ? 0.5 : 0.85; this.fill.color.set(map.theme.night ? '#9fb6e6' : '#ffffff');
    this.corSol = new THREE.Color(map.theme.sunColor); this.corCeu = new THREE.Color(map.theme.night ? '#a9bdf0' : '#e9f0ff'); this.sun.color.copy(this.corSol);
    this.sunDir = new THREE.Vector3(...map.theme.sun).normalize();
  }
  set(id, look) {
    const v = this.get(id, look);
    if (this.view === v && this.root.children.includes(v)) return;
    this.id = id; this.view = v; this.info = GUN_INFO[id]; this.knife = look.knife; this.perfil = perfil(id); this.fisica.usa(this.perfil);
    this.root.clear(); this.root.add(v, this.fogo.mesh); this.P = poses(id, id === 'faca' ? look.knife : '');
    this.fogo.apaga();
    this.equip();
  }
  equip() { this.anima.saca(); this.bracos.corta(); }
  /** Facada rápida: a faca já entra golpeando */
  facada(look) { this.set('faca', look); this.anima.desde = 1; }
  /** Granada pela mão esquerda. Devolve quanto tempo ela ainda fica na mão */
  lanca(tipo) { if (!this.anima.lanca()) return 0; this.bracos.pega(tipo); return LANCA.solta; }
  /** `n`: quantos tiros a rajada já tem. A arma pende para o lado em que o desenho do recuo leva a mira (coice.js) */
  fire(w, heavy, n = 0) {
    this.anima.atira(w.melee, heavy); if (w.melee) return;
    const D = desenho(w); this.fisica.tiro(clamp(D[clamp(Math.floor(n), 0, D.length - 1)][0] / (w.lado || 1), -1, 1)); this.brilho = w.fogo[0] || 0.6;
    this.fogo.acende(TMP.set(0, this.info.eject[1] || 0.05, this.info.muzzle - 0.008), FRENTE, [w.fogo[0] * (1 - 0.6 * this.mira), w.fogo[1]], this.info.hold === 'pistol' ? 0.13 : 0.15);
  }
  land(v) { this.fisica.pousa(v); }
  jump() { this.fisica.pula(); }
  /** Ponto da arma (boca do cano, janela da cápsula) no mundo. Ela é desenhada com outra lente, então o que vale é onde ela aparece na tela */
  noMundo(x, y, z, camera, out) {
    this.root.updateMatrix(); out.set(x, y, z).applyMatrix4(this.root.matrix); const d = Math.max(0.12, -out.z), k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((this.cam.fov * Math.PI) / 360);
    return out.set(out.x * k, out.y * k, -d).applyMatrix4(camera.matrixWorld);
  }
  boca(camera, out) { return this.root.visible ? this.noMundo(0, this.info.eject[1] || 0.05, this.info.muzzle - 0.02, camera, out) : out.set(0.05, -0.09, -0.7).applyMatrix4(camera.matrixWorld); } // pela luneta a arma não aparece
  janela(camera, out) { const e = this.info.eject; return this.root.visible ? this.noMundo(e[0], e[1], e[2], camera, out) : out.set(0.1, -0.09, -0.4).applyMatrix4(camera.matrixWorld); }

  /** `s`: Sinais já lidos neste quadro, os mesmos que a câmera usa */
  update(dt, f, camera, light, s) {
    this.set(f.gun.id, f.gun.pintura ? { skin: f.gun.pintura } : f.isPlayer || !f.skins ? mine(f.gun.id) : f.skins(f.gun.id));
    const w = f.weapon, info = this.info, U = this.view.userData, a = this.anima, m = this.fisica, e = (this.mira = sua(f.isPlayer ? f.ads : 0)), faca = info.hold === 'knife';
    this.fogo.passo(dt); if (s.novo) m.zera(); a.passo(dt, s, f, w, info, faca ? 0 : e); m.passo(dt, s, faca ? 0 : e); this.pecas.passo(dt, a, f, w, info, U, this.knife, this.tranco);
    if (e >= 1 && this.mirava < 1) m.tranco(-0.0012, 0.006, 0.002); this.mirava = e; // a coronha encosta no ombro

    this.coloca(e, faca, f.punch); this.cam.fov = lerp(ajuste.fov + (this.cam.aspect < 1 ? 20 : 0), MIRA[this.id]?.arma || 54, e); this.cam.updateProjectionMatrix();
    this.bracos.passo(dt, { a, s, m, pecas: this.pecas, raiz: this.root, P: this.P, U, info, visivel: this.root.visible });

    // A luz do sol só bate na arma quando bate em quem segura
    this.lit = damp(this.lit, light, 7, dt);
    if (this.map.rebate) { const m = this.map.rebate.media(camera.position, MED), v = (m[0] * 0.2126 + m[1] * 0.7152 + m[2] * 0.0722) / this.map.rebate.aberto[0]; this.ceu = damp(this.ceu, Math.min(1.1, 0.3 + v * 0.8), 5, dt); this.scene.environmentIntensity = this.map.theme.ambient * this.amb * this.ceu; } // em beco, chega menos céu na arma
    // Na sombra quem ilumina é o pedaço de céu aberto: a mesma luz sai do sol e vai para o alto, à esquerda de quem joga, mais fraca. Assim a mão nunca fica chapada
    const M = this.map.theme, L0 = this.lit, sol = L0 * L0 * (3 - 2 * L0), ceu = (M.night ? 0.45 : 1) * this.chave * this.ceu;
    this.sun.intensity = M.sunPower * sol + ceu * (1 - sol); this.sun.color.copy(this.corSol).lerp(this.corCeu, 1 - sol); this.sun.shadow.radius = 2.2 + 3.5 * (1 - sol); this.fill.intensity = this.rebate * (1 + (1 - sol) * (M.night ? 0.1 : 0.5));
    this.sun.target.position.set(0.05, -0.1, -0.42); this.sun.target.updateMatrixWorld();
    this.sun.position.copy(TMP.set(0, 1, 0).applyQuaternion(Q.copy(camera.quaternion).invert()).add(ALTO).normalize().lerp(TMP2.copy(this.sunDir).applyQuaternion(Q), sol).normalize()).multiplyScalar(3).add(this.sun.target.position);
    // O reflexo do mapa chega girado para a câmera
    MAO.sondaQ.value.setFromMatrix4(M4.makeRotationFromQuaternion(camera.quaternion)); MAO.sondaC.value.copy(camera.position);
    this.clarao.position.copy(this.root.position).add(TMP.set(0, 0.06, info.muzzle - 0.05)); this.clarao.intensity = a.tiro < 0.07 && !w.melee ? 1.5 * this.brilho * (1 - a.tiro / 0.07) ** 2 : 0; // a luz do gás cai depressa
    const L = this.map.lampadas; if (L.length) { L.sort((a, b) => a.position.distanceToSquared(camera.position) - b.position.distanceToSquared(camera.position)); this.postes.forEach((p, i) => { p.intensity = L[i].intensity; p.color.copy(L[i].color); p.position.copy(L[i].position).sub(camera.position).applyQuaternion(Q); }); } else for (const p of this.postes) p.intensity = 0;
    this.scene.environmentRotation.setFromQuaternion(Q); // reflexos acompanham para onde se olha
  }
  // Descanso + animação dão a pose; o peso entra por cima, girando em volta do pivô: o ombro com a arma baixa, o ponto da mira com ela no olho
  coloca(e, faca, coice) {
    const { pos, giro, pivo } = this.perfil, c = this.anima.corpo, { p, r } = this.fisica, j = ajuste, G = Math.PI / 180, M = faca ? null : MIRA[this.id], k = faca ? 0 : e, s = 1 - k, q = 1 - k * 0.6, arco = Math.sin(k * Math.PI), R = this.root;
    R.position.set((pos[0] + j.x / 100) * s + c[0] * q, (pos[1] + j.y / 100) * s + (M ? -M.y * k : 0) + c[1] * q - arco * 0.013, (pos[2] - j.z / 100) * s + (M ? (-M.d - M.z) * k : 0) + c[2] * q);
    R.quaternion.setFromEuler(EU.set((giro[0] + j.gx * G) * s + c[3] * q, (giro[1] + j.gy * G) * s + c[4] * q, (giro[2] - j.gz * G) * s + c[5] * q + arco * 0.05 * s, 'YXZ'));
    TMP.set(pivo[0] * s, pivo[1] * s, pivo[2] * s - (M ? M.d * k : 0)); const sobra = s * 0.45; Q.setFromEuler(EU.set(r[0] + (faca ? 0 : coice.y * sobra), r[1] + (faca ? 0 : coice.x * sobra), r[2], 'YXZ')); // a câmera acompanha só parte do recuo; o resto a arma mostra, apontando para onde a bala vai
    R.position.sub(TMP).applyQuaternion(Q).add(TMP); R.position.x += p[0]; R.position.y += p[1]; R.position.z += p[2]; R.quaternion.premultiply(Q); R.updateMatrix();
  }
  /** Texturas de lado: mais leituras na placa boa, menos na fraca */
  filtro(r, nivel) {
    const a = nivel > 3 ? 4 : nivel > 1 ? 2 : 1, v = this.root.children[0], F = (this.filtrado ??= []); if (F[0] === a && F[1] === v && F[2] === this.maos) return;
    this.filtrado = [a, v, this.maos]; filtraTudo(r, this.scene, a);
  }
  /** Placa fraca: sem a sombra da mão na arma, e com malhas de um quinto dos triângulos. As outras armas se afinam uma por vez, com o jogo andando */
  leve(sim) {
    this.semSombra = sim; this.sun.shadow.intensity = sim ? 0 : 1; const v = this.view; if (v && (v.afinada !== sim || this.maos.afinada !== sim)) { this.afina(v, sim); this.afina(this.maos, sim, this.maos.d.g, this.maos.e.g); }
    if (sim && (this.espera = (this.espera || 0) + 1) > 40) { this.espera = 0; const o = Object.values(this.views).find((x) => !x.afinada); if (o) this.afina(o, true); }
  }
  afina(dono, sim, ...raizes) { dono.afinada = sim; for (const r of raizes.length ? raizes : [dono]) r.traverse((o) => { if (o.isMesh) o.geometry = sim ? magra((o.userData.cheia ??= o.geometry)) : o.userData.cheia || o.geometry; }); }
  /** Só a profundidade de braços e arma, antes do cenário (ver post.js) */
  marca(r) {
    this.maos.d.g.visible = this.root.visible; this.maos.e.g.visible &&= this.root.visible;
    const fora = [], sm = r.shadowMap.autoUpdate; this.scene.traverseVisible((o) => { if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && [o.material].flat().some((m) => m.transparent || m.depthWrite === false || m.alphaTest > 0 || !m.visible)) fora.push(o); });
    for (const o of fora) o.visible = false; this.scene.overrideMaterial = PROFUNDIDADE; r.shadowMap.autoUpdate = false;
    r.render(this.scene, this.cam); r.getContext().depthRange(0, 1);
    this.scene.overrideMaterial = null; r.shadowMap.autoUpdate = sm; for (const o of fora) o.visible = true;
  }
  render(r) {
    this.maos.d.g.visible = this.root.visible; this.maos.e.g.visible &&= this.root.visible;
    const sh = this.sun.shadow; sh.autoUpdate = !sh.map || (this.capricha && !this.semSombra); if (!sh.autoUpdate && !this.semSombra && (this.vezSombra = !this.vezSombra)) sh.needsUpdate = true; // a sombra da arma nela mesma: quadro sim, quadro não
    r.render(this.scene, this.cam);
    r.getContext().depthRange(0, 1);
  }
}
const EU = new THREE.Euler();
export const mine = (id) => ({ skin: inv.skin(id), knife: id === 'faca' ? inv.knife : undefined });
const FRENTE = new THREE.Vector3(0, 0, -1), TMP = new THREE.Vector3(), TMP2 = new THREE.Vector3(), ALTO = new THREE.Vector3(-0.75, 0.1, 0.35), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), MED = [0, 0, 0];
