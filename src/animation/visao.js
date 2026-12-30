import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/util.js';
import { canvasTexture } from '../rendering/textures.js';
import { Spring } from './mola.js';
import { FUNDO_ARMA, FUNDO_MAO } from '../engine/shell.js';
import { filtraTudo } from '../rendering/receitas.js';
import { MAO, PIVOT, RING, buildView, maos } from '../weapons/models.js';
import { GUN_INFO, MIRA } from '../weapons/medidas.js';
import { BOMBEIA, CICLO, CORTA, OLHA, PUXA, SACA, TROCA, TUBO } from './gestos.js';
import { NP, junto, mistura } from './maos.js';
import { PEGADAS } from './pegadas.js';
import { inv } from '../weapons/skins.js';
import { BOMBA, COICE } from '../weapons/weapons.js';

// Mola amortecida: dá peso à arma
const REST = { rifle: [0.1, -0.136, -0.35], sniper: [0.108, -0.158, -0.4], pistol: [0.085, -0.112, -0.42], knife: [0.1, -0.125, -0.34] };
export const sua = (t) => t * t * (3 - 2 * t);
const seg = (t, a, b) => smoothstep(a, b, t), vai = (t, [a, b]) => clamp((t - a) / (b - a), 0, 1);
const COTO = { d: [0.235, -0.37, 0.06], e: [-0.1, -0.45, -0.13], pistol: [-0.2, -0.37, -0.02] }; // onde ficam os cotovelos, no espaço da câmera
// Mão esquerda solta, relaxada, fora do quadro (espaço da câmera)
const SOLTA = [-0.13, -0.36, -0.3, 0.32, -0.28, 0.3, 0.85, 0.05, 0.35, 0.5, 0.25, 0, 0.45, 0.6, 0.3, -0.04, 0.55, 0.65, 0.35, -0.1, 0.6, 0.7, 0.35, 0, 0.1, 0.25, 0.2];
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
    // kick, sobe, gira e guina: tranco do tiro, afinados pela assinatura da arma (COICE). ombro: o corpo cede devagar numa rajada
    this.S = { kick: new Spring(420, 26), sobe: new Spring(420, 26), gira: new Spring(420, 26), guina: new Spring(420, 26), ombro: new Spring(95, 17), roll: new Spring(300, 20), sx: new Spring(190, 19), sy: new Spring(190, 19), dip: new Spring(170, 17), tilt: new Spring(90, 15), fwd: new Spring(110, 17) };
    this.bob = this.idle = 0; this.lit = 1; this.amb = 0.5; this.chave = 1.55; // luz do ambiente e luz do céu aberto na mão e na arma
     this.shot = 9; this.since = 9; this.look = 99; this.guarda = 0; this.adianta = 0;
    // Mãos: pose de agora, e a de antes para emendar um gesto no outro sem pulo
    this.off = new Float64Array(6); this.antes = { off: new Float64Array(6), d: new Float32Array(NP), e: new Float32Array(NP), t: 9, dur: 0.25 }; this.pd = new Float32Array(NP); this.pe = new Float32Array(NP); this.gesto = ''; this.abre = 0; this.reto = 0;
    const tex = canvasTexture(256, 256, (x) => {
      const g = x.createRadialGradient(128, 128, 0, 128, 128, 126); g.addColorStop(0, '#fff'); g.addColorStop(0.18, '#ffe9b0'); g.addColorStop(0.45, 'rgba(255,150,50,.4)'); g.addColorStop(1, 'rgba(255,90,0,0)');
      x.fillStyle = g; x.translate(128, 128);
      for (let i = 0; i < 9; i++) { x.rotate(0.7 + (i % 3) * 0.13); x.beginPath(); x.ellipse(0, 0, 60 + (i % 4) * 22, 13 + (i % 3) * 5, 0, 0, 7); x.fill(); }
    }, false);
    this.flashMat = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(9, 6.5, 4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.flash = new THREE.Sprite(this.flashMat);
  }
  // Monta tudo antes da partida para não travar na primeira troca
  prepare() { this.vesteMaos(); this.views = {}; this.id = null; for (const id of Object.keys(GUN_INFO)) this.get(id, mine(id)); }
  aquece(r) { this.comTudo(() => { this.marca(r); this.render(r); }); }
  /** Põe todas as armas em cena só enquanto `faz` roda */
  comTudo(faz) { const l = [...this.root.children]; for (const v of Object.values(this.views)) this.root.add(v); const F = this.flash, vis = F.visible; F.visible = true; F.frustumCulled = false; this.root.add(F);
    const fora = []; this.scene.traverse((o) => { if (o.isMesh && (o.frustumCulled || !o.visible)) { fora.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); // lente e relógio ficam fora do quadro e só subiam no meio da partida
    const res = faz(); for (const [o, v, f] of fora) { o.visible = v; o.frustumCulled = f; }
    F.visible = vis; this.root.clear(); for (const o of l) this.root.add(o); return res; }
  vesteMaos() { const m = maos(); if (this.maos === m) return; if (this.maos) this.scene.remove(this.maos.d.g, this.maos.e.g); this.maos = m; this.scene.add(m.d.g, m.e.g); }
  get olhando() { return this.look < OLHA[this.info?.hold]?.fim - 0.9; }
  get(id, look) { return (this.views[[id, look.skin, look.knife]] ??= buildView(id, look)); }
  inspect() { if (this.shot > 0.3 && this.gesto !== 'ciclo') { this.look = 0; if (this.gesto === 'olha') this.gesto = ''; } }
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
    this.id = id; this.view = v; this.info = GUN_INFO[id]; this.knife = look.knife; const C = (this.C = COICE[id]); for (const k of ['kick', 'sobe', 'gira', 'guina']) { this.S[k].afina(C.hz, C.freio); this.S[k].zera(); }
    this.root.clear(); this.root.add(v, this.flash); this.P = poses(id, id === 'faca' ? look.knife : '');
    this.flash.position.set(0, this.info.eject[1] || 0.05, this.info.muzzle - 0.05);
    this.equip();
  }
  /** Troca de arma: a de agora desce primeiro. O tempo sai do saque da próxima, então a regra não muda */
  troca() { if (this.guarda > 0) return; if (this.view && this.root.visible) this.guarda = GUARDA; else this.equip(); }
  baixa(dt) {
    const antes = this.guarda, a = (t) => -0.66 * (1 - Math.max(0, t) / GUARDA) ** 2, { d, e } = this.maos; this.guarda -= dt; const g = a(this.guarda) - a(antes);
    this.root.position.applyAxisAngle(AX, g); this.root.quaternion.premultiply(Q.setFromAxisAngle(AX, g)); d.g.rotation.x = e.g.rotation.x = a(this.guarda); this.flash.visible = false; this.clarao.intensity = 0; this.shot += dt;
  }
  solta() { this.guarda = 0; if (this.maos) this.maos.d.g.rotation.x = this.maos.e.g.rotation.x = 0; }
  equip() { this.solta(); this.adianta = 0; this.shot = 9; this.since = 0; this.look = 99; this.emenda = 0; this.gesto = 'saca'; this.antes.t = 9; }
  fire(w, heavy) {
    this.shot = 0; this.look = 99;
    const S = this.S;
    if (w.melee) { this.heavy = heavy; this.side = -(this.side || -1); return; }
    const C = this.C, um = 0.88 + Math.random() * 0.24, L = () => (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.45); // nenhum tiro sai igual ao outro, mas todos são da mesma arma
    S.kick.bate(C.tras * um); S.sobe.bate(C.sobe * um); S.gira.bate(C.gira * L()); S.guina.bate(C.guina * L()); S.ombro.v += C.tras * 5;
    this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar((0.13 + Math.random() * 0.1) * C.fogo * (w.mudo ? 0.28 : 1)); this.brilho = w.mudo ? 0.18 : C.fogo;
  }
  land(v) { this.S.dip.v -= Math.min(1.1, v * 0.11); }
  jump() { this.S.dip.v += 0.35; }

  update(dt, f, dx, dy, camera, light) {
    let trocou = false;
    if (this.guarda > 0) { this.baixa(dt); if (this.guarda > 0) return; this.equip(); trocou = true; }
    this.set(f.gun.id, f.gun.pintura ? { skin: f.gun.pintura } : f.isPlayer || !f.skins ? mine(f.gun.id) : f.skins(f.gun.id));
    if (trocou) this.adianta = GUARDA;
    const S = this.S, w = f.weapon, info = this.info, U = this.view.userData, sp = Math.hypot(f.vel.x, f.vel.z), run = clamp(sp / 5.2, 0, 1), hold = info.hold, melee = hold === 'knife', pist = hold === 'pistol';
    this.shot += dt; this.since += dt; this.look += dt; if (f.reloading || f.ads > 0.02) this.look = 99; this.idle += dt;
    if (f.ground) this.bob += sp * dt * 1.8;
    this.amp = damp(this.amp || 0, f.ground ? run : run * 0.15, 10, dt);
    const a = this.amp * (1 - f.crouch * 0.4), b = this.bob, c = Math.cos(f.yaw), s = Math.sin(f.yaw), side = f.vel.x * c - f.vel.z * s, fwd = -f.vel.x * s - f.vel.z * c;
    const kick = S.kick.step(dt), sobe = S.sobe.step(dt), gira = S.gira.step(dt), guina = S.guina.step(dt), ombro = S.ombro.step(dt), roll = S.roll.step(dt), e = sua(f.isPlayer ? f.ads : 0), solta = 1 - e * 0.93, sx = S.sx.step(dt, clamp(-dx * 0.0013 / Math.max(dt * 60, 0.3), -0.055, 0.055)) * solta, sy = S.sy.step(dt, clamp(dy * 0.0011 / Math.max(dt * 60, 0.3), -0.045, 0.045)) * solta, dip = S.dip.step(dt, f.ground ? 0 : clamp(-f.vel.y * 0.006, -0.035, 0.035)), tilt = S.tilt.step(dt, clamp(side * 0.011, -0.06, 0.06)), push = S.fwd.step(dt, clamp(fwd * 0.0022, -0.014, 0.014));
    const R = REST[w.scope ? 'sniper' : hold], n = this.idle, breathe = Math.sin(n * 1.7) * 0.0015 + Math.sin(n * 0.73 + 1) * 0.0008, vago = (Math.sin(n * 0.61) + Math.sin(n * 1.13 + 2)) * 0.0022, T = this.shot, passo = (1 - Math.cos(b * 2)) / 2;

    this.ritmo = Math.max(0.5, (this.C.saca - this.adianta) / 0.55); // arma pesada sobe devagar
    // Qual gesto manda agora. Ao trocar, guarda onde estava e emenda
    const total = f.rec?.t || w.reload, rec = f.reloading && !melee ? clamp(1 - f.reloading / total, 0, 1) : -1, O = OLHA[w.scope ? 'sniper' : hold], bomba = !!info.bomba, ciclo = (w.scope && T < 1.3) || (bomba && T < BOMBEIA.fim), golpe = melee && T < (this.heavy ? 0.82 : 0.54);
    const g = rec >= 0 ? 'troca' : golpe ? 'golpe' + this.side : ciclo ? 'ciclo' : this.look < O.fim ? 'olha' : this.since < 0.65 * this.ritmo ? 'saca' : '';
    const N = this.antes; N.t += dt;
    if (g !== this.gesto) { if (g !== 'saca') { N.off.set(this.off); N.d.set(this.pd); N.e.set(this.pe); N.t = 0; N.dur = T < 0.05 ? 0.13 : 0.3; } this.gesto = g; if (g === 'troca') { this.vazia = f.rec ? f.rec.vazia : f.gun.ammo === 0; this.rec0 = rec; } }
    if (bomba) this.cartuchos(f, rec, total); // qual cartucho está na mão agora
    const alvo = g === 'troca' ? bomba ? this.deitada : TROCA[hold][this.vazia ? 'vazia' : 'cheia'](rec) : g.startsWith('golpe') ? CORTA[this.heavy ? 'forte' : this.side > 0 ? 'leve' : 'volta'](T) : g === 'ciclo' ? (bomba ? BOMBEIA : CICLO).corpo(T) : g === 'olha' ? O.corpo(this.look) : g === 'saca' ? SACA[hold](this.since / this.ritmo) : ZERO, emenda = N.t < N.dur ? mola(N.t / N.dur) : 1, F = this.off, vira = g === 'troca' ? this.C.vira : 1;
    for (let i = 0; i < 6; i++) F[i] = lerp(N.off[i], alvo[i] * vira, emenda);

    const P = this.root.position, A = this.root.rotation;
    P.set(R[0] + Math.cos(b) * 0.0085 * a + sx * 0.32 - side * 0.0012 + F[0], R[1] - passo * 0.0105 * a + breathe + dip * 0.7 + sy * 0.25 - f.crouch * 0.008 - ombro * 0.3 + F[1], R[2] + kick + ombro + push + F[2]);
    A.set(sobe + sy * 0.9 + dip * 0.9 + Math.sin(b * 2) * 0.004 * a + breathe * 1.6 - (melee ? 0.2 : 0) + F[3], (melee ? 0.62 : 0.045) + sx * 0.85 + guina + Math.cos(b) * 0.007 * a + vago + F[4], roll * 0.5 + gira - tilt * 1.5 + sx * 0.7 + (melee ? 0.2 : 0) + Math.cos(b) * 0.012 * a + vago * 1.4 + F[5], 'YXZ');
    if (e > 0 && !melee) { // arma no olho: a mira fica no centro exato da tela
      const M = MIRA[this.id], arco = Math.sin(e * Math.PI), pesa = 1 - e;
      A.set(lerp(A.x, sobe * 0.16 + F[3] * 0.5, e), lerp(A.y, 0, e), lerp(A.z, roll * 0.12 + gira * 0.3 - tilt * 0.35, e) + arco * 0.07 * pesa);
      TMP.set(0, M.y, M.z).applyEuler(A); // a arma empina e tomba em volta da mira, não do punho: o ponto não sai do centro
      P.set(lerp(P.x, Math.cos(b) * 0.0009 * a - TMP.x, e), lerp(P.y, -TMP.y - passo * 0.0012 * a + breathe * 0.18 + F[1] * 0.4 + dip * 0.06, e) - arco * 0.012, lerp(P.z, -M.d - M.z + kick * 0.55 + ombro * 0.5, e));
    }
    { const f = this.cam.aspect < 1 ? 74 : 54; this.cam.fov = lerp(f, MIRA[this.id]?.arma || f, e); } this.cam.updateProjectionMatrix();

    // Peças que se mexem: ferrolho recua a cada tiro e trava aberto com o pente vazio
    let bolt = w.scope || bomba ? 0 : Math.max(0, 1 - T / this.C.ferro) * (T < 0.012 ? T / 0.012 : 1), ergue = 0, mg = null;
    const E = f.gun.etapa, semPente = E === 1 && rec < 0;
    if (pist && (rec >= 0 ? this.vazia && rec < 0.79 : E === 2 || (f.gun.ammo === 0 && !(E === 1 && f.gun.camara)))) bolt = 1;
    if (bomba) { mg = rec >= 0 ? this.cart : null; bolt = Math.max(g === 'ciclo' ? BOMBEIA.telha(T)[0] : 0, this.telha); }
    else if (rec >= 0) {
      mg = TROCA[hold].pente(rec); if (this.vazia && !w.scope) bolt = Math.max(rec < 0.79 && pist ? 1 : 0, PUXA(rec)[0] * (pist ? 1.12 : 1));
      for (const [t, v, r] of [[0.19, -0.16, 0.25], [0.6, 0.42, -0.5], [0.815, -0.12, 0.4]]) if (this.rec0 < t && rec >= t && (t < 0.7 || this.vazia)) { S.dip.v += v; S.roll.v += r; } // o tranco de tirar, encaixar e soltar
      this.rec0 = rec;
    }
    if (g === 'olha' && !melee) { const p = O.puxa(this.look)[0]; if (w.scope) { ergue = seg(this.look, 3.0, 3.2) * (1 - seg(this.look, 3.85, 4.02)); bolt = p * 1.4; } else bolt = Math.max(bolt, p); }
    if (g === 'ciclo' && !bomba) { const k = CICLO.ferrolho(T); ergue = k[0]; bolt = k[1]; }
    if (!melee) {
      U.bolt.position.z = bolt * (bomba ? 0.076 : pist ? 0.034 : w.scope ? 0.075 : 0.042); U.bolt.rotation.z = ergue * 0.95; U.bolt.position.y = 0.066 * (1 - Math.cos(ergue * 0.95)); U.bolt.position.x = 0.066 * Math.sin(ergue * 0.95);
      U.mag.visible = !semPente; if (mg) { U.mag.position.set(mg[0], mg[1], mg[2]); U.mag.rotation.set(mg[3], 0, mg[4]); } else { U.mag.position.set(0, 0, 0); U.mag.rotation.set(0, 0, 0); }
    }
    this.flourish(U, melee, dt);
    this.poeMaos(dt, f, g, rec, emenda, U, O);
    this.flash.visible = this.shot < 0.045 && !w.melee;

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
    this.clarao.position.copy(this.root.position).add(TMP.set(0, 0.06, info.muzzle - 0.05)); this.clarao.intensity = this.shot < 0.06 && !w.melee ? 1.1 * (this.brilho ?? 1) * (1 - this.shot / 0.06) : 0;
    const L = this.map.lampadas; if (L.length) { L.sort((a, b) => a.position.distanceToSquared(camera.position) - b.position.distanceToSquared(camera.position)); this.postes.forEach((p, i) => { p.intensity = L[i].intensity; p.color.copy(L[i].color); p.position.copy(L[i].position).sub(camera.position).applyQuaternion(Q); }); } else for (const p of this.postes) p.intensity = 0;
    this.scene.environmentRotation.setFromQuaternion(Q); // reflexos acompanham para onde se olha
  }
  // As duas mãos: pose no espaço da arma, gesto a gesto, dedos vivos e braço puxado pelo cotovelo
  poeMaos(dt, f, g, rec, emenda, U, O) {
    const P = this.P, { d, e } = this.maos, hold = this.info.hold, melee = hold === 'knife', pist = hold === 'pistol', scope = f.weapon.scope, t = this.look, T = this.shot, n = this.idle, N = this.antes, D = this.pd, E = this.pe, olha = g === 'olha';
    this.root.updateMatrix(); d.g.visible = this.root.visible; e.g.visible = this.root.visible && !melee;
    // ── Direita: no punho; dedo sai do gatilho quando não é hora de atirar
    this.reto = damp(this.reto, !melee && (rec >= 0 || olha || g === 'saca') ? 1 : 0, 11, dt); D.set(P.punho);
    if (!melee && this.reto > 0.001) mistura(P.punho, P.reto, this.reto, D);
    if (scope && P.ferrolho && (g === 'ciclo' || olha)) {
      const [v, z, x] = olha ? [[2.45, 3.0], [4.0, 4.6], t] : [CICLO.vai, CICLO.volta, T], k = vai(x, v) * (1 - vai(x, z)); U.bolt.updateMatrix(); junto(P.ferrolho, U.bolt.matrix, A1); if (k > 0) mistura(P.reto, A1, x < z[0] ? vai(x, v) : 1 - vai(x, z), D, ARCO_D);
    }
    if (!melee) { const ap = Math.max(0, 1 - Math.abs(T - 0.035) / 0.05) * (1 - this.reto); D[8] += ap * 0.07; D[9] += ap * 0.16; } // aperta o gatilho
    if (melee && this.abre > 0.004) for (const [i, k] of [[1, 0.75], [2, 1], [3, 1.05], [0, 0.35], [4, 0.3]]) { const j = 7 + i * 4; D[j + 1] *= 1 - this.abre * 0.55 * k; D[j + 2] *= 1 - this.abre * 0.6 * k; D[j + 3] *= 1 - this.abre * 0.5 * k; } // a faca gira: os dedos deixam passar
    // ── Esquerda: apoio, carregador, ferrolho
    if (!melee) {
      E.set(P.apoio); if (this.info.bomba) E[2] += U.bolt.position.z; // a mão vai junto com a telha
      if (g === 'saca') { this.livre(A1); mistura(A1, P.apoio, vai(this.since / this.ritmo, pist ? [0.06, 0.36] : [0.08, 0.42]), E); }
      if (rec >= 0 && this.info.bomba) {
        const m = this.punhado, r = this.leva; M5.compose(TMP.set(m[0], m[1], m[2]), Q2.setFromEuler(EU.set(m[3], 0, m[4])), UM); junto(P.pente, M5, A1);
        if (r < 1) { A2.set(E); mistura(A2, A1, r, E, ARCO_E); } else E.set(A1);
      } else if (rec >= 0) {
        U.mag.updateMatrix(); junto(P.pente, U.mag.matrix, A1);
        if (rec < 0.15) mistura(P.apoio, A1, vai(rec, [0.015, 0.145]), E, ARCO_E);
        else if (rec < 0.63) { E.set(A1); const s = seg(rec, 0.33, 0.37) * (1 - seg(rec, 0.4, 0.45)); for (let i = 8; i < 27; i++) if ((i - 7) % 4) E[i] *= 1 - s * 0.3; }
        else if (this.vazia && P.ferrolho && !scope) { U.bolt.updateMatrix(); const s = clamp((rec - 0.8) / 0.03, 0, 1); M5.makeTranslation(0, 0, lerp(U.bolt.position.z, (pist ? 0.034 : 0.042) * 1.25, s) - (pist ? 0.034 * (1 - seg(rec, 0.7, 0.76)) * 0.4 : 0)); junto(P.ferrolho, M5, A2); if (rec < 0.83) mistura(A1, A2, vai(rec, [0.63, 0.725]), E, ARCO_S); else mistura(A2, P.apoio, vai(rec, [0.83, 0.975]), E, ARCO_S); }
        else mistura(A1, P.apoio, vai(rec, [0.63, 0.86]), E, ARCO_E);
      }
      if (olha) {
        let de = P.apoio;
        if (O.livre) { this.livre(A1); mistura(P.apoio, A1, vai(t, O.livre), E, ARCO_E); de = A1; }
        if (P.ferrolho && !scope && t > O.vai[0]) { M5.makeTranslation(0, 0, U.bolt.position.z); junto(P.ferrolho, M5, A2); if (t < O.volta[0]) mistura(de, A2, vai(t, O.vai), E, ARCO_S); else mistura(A2, P.apoio, vai(t, O.volta), E, ARCO_S); } else if (O.livre && t > O.vai[0]) mistura(de, P.apoio, vai(t, O.vai), E, ARCO_E);
        if (O.tambor) for (let i = 0; i < 4; i++) { const x = (t - O.tambor - (3 - i) * 0.09) / 0.34, h = x > 0 && x < 2 ? Math.sin(x * Math.PI) ** 2 * (x < 1 ? 1 : 0.7) : 0; E[8 + i * 4] -= h * 0.3; E[9 + i * 4] -= h * 0.22; } // tamborila no guarda-mão
      }
    }
    // Tranco: a arma empina mais que o punho, os dedos apertam e a mão da frente fica um pouco para trás dela
    if (!melee) {
      const S = this.S, C = this.C, k = clamp(S.kick.x / C.tras, -0.4, 1.4), q = S.sobe.x; M5.makeRotationX(-q * (pist ? 0.3 : 0.22)); junto(D, M5, D);
      for (let i = 1; i < 4; i++) { D[12 + (i - 1) * 4] += k * 0.035; D[13 + (i - 1) * 4] += k * 0.05; } D[24] -= k * 0.05;
      if (pist) junto(E, M5, E); else if (rec < 0 && !olha) E[2] -= k * C.tras * 0.3;
      if (rec < 0) for (let i = 0; i < 4; i++) { E[8 + i * 4] += k * 0.03; E[9 + i * 4] += k * 0.045; }
    }
    // Dedos nunca ficam parados: cada um respira no seu ritmo
    for (let i = 0; i < 5; i++) { const o = Math.sin(n * (0.9 + i * 0.17) + i * 1.9) * 0.012, u = Math.sin(n * (1.05 + i * 0.13) + i * 2.3) * 0.016; if (i) D[9 + i * 4] += o; E[8 + i * 4] += u * 0.6; E[9 + i * 4] += u; }
    if (emenda < 1) { A1.set(D); mistura(N.d, A1, emenda, D); if (!melee) { A1.set(E); mistura(N.e, A1, emenda, E); } }
    // Para o espaço da câmera, com o cotovelo quase parado: é o pulso que dobra
    const S = this.S, C = (c, W, p, out) => out.set(c[0] + (W[0] - p[0]) * 0.55 + S.sx.x * 0.5, c[1] + (W[1] - p[1]) * 0.5 + S.sy.x * 0.3 - S.ombro.x * 0.5, c[2] + (W[2] - p[2]) * 0.6 - S.kick.x * 0.55 + S.ombro.x * 0.9), R = REST[hold];
    junto(D, this.root.matrix, A1); d.aplica(A1, C(COTO.d, A1, [R[0] + P.punho[0], R[1] + P.punho[1], R[2] + P.punho[2]], TMP));
    if (!melee) { junto(E, this.root.matrix, A2); e.aplica(A2, C(pist ? COTO.pistol : COTO.e, A2, [R[0] + P.apoio[0], R[1] + P.apoio[1], R[2] + P.apoio[2]], TMP)); }
  }
  /** Recarga da escopeta: onde estão a arma, o cartucho e a mão neste instante */
  cartuchos(f, rec, total) {
    this.telha = 0; if (rec < 0) return; const R = f.rec, t = (rec * total) / (R?.k || 1), n = R?.n || 4, x = (t - BOMBA.entra) / BOMBA.cada, i = clamp(Math.floor(x), 0, n - 1), c = clamp(x - i, 0, 1), sobra = t - BOMBA.entra - n * BOMBA.cada, fim = R?.vazia ? BOMBA.puxa : BOMBA.fim;
    const m = (this.punhado = TUBO.mao(x < 0 ? 0 : c)), volta = R?.vazia ? 0.3 : fim, k = mola(clamp(t / (BOMBA.entra * 0.9), 0, 1)) * (1 - mola(clamp(sobra / fim, 0, 1))), [e, s] = x >= 0 && x < n ? TUBO.tranco(c) : [0, 0];
    this.leva = x < 0 ? clamp(t / BOMBA.entra, 0, 1) : 1 - clamp(sobra / volta, 0, 1);
    // O cartucho fica na ponta dos dedos, com o vermelho para fora, e escorrega para dentro no fim
    const q = x >= 0 && x < n && c < 0.77 ? m : x < 0 ? TUBO.mao(0) : null, a = q ? 0.022 * (1 - clamp((c - 0.6) / 0.16, 0, 1)) : 0; this.cart = q ? [q[0], q[1] + Math.sin(q[3]) * a, q[2] - Math.cos(q[3]) * a, q[3], q[4]] : PARADO;
    if (R?.vazia && sobra > 0.3) this.telha = BOMBEIA.telha(sobra - 0.3 + 0.17)[0];
    this.deitada = TUBO.deita.map((v, j) => v * k + (j === 1 ? e * 0.004 : j === 3 ? e * 0.018 - s * 0.01 : j === 5 ? e * 0.02 : 0) * k);
  }
  livre(out) { return junto(SOLTA, M5.copy(this.root.matrix).invert(), out); }
  // A faca gira na mão ao sacar e ao inspecionar
  flourish(U, melee, dt) {
    const t = this.look, g = U.gun, spin = (n, a, b, x) => n * TAU * (1 - mola(clamp((x - a) / (b - a), 0, 1))), volta = (a, b) => mola(clamp((t - a) / (b - a), 0, 1));
    g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); if (!melee) return;
    let turn = 0, py = -0.042, pz = 0.02, phi = 0, psi = 0; const s = this.since, k = this.knife;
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
      U.bolt.rotation.x = phi; U.bolt.position.copy(a).sub(TMP.copy(a).applyAxisAngle(AX, phi));
      U.mag.rotation.x = psi; U.mag.position.copy(b).sub(a).applyAxisAngle(AX, phi).add(a).sub(TMP.copy(b).applyAxisAngle(AX, psi));
    }
    if (turn) { g.rotation.x = turn; g.position.set(0, py, pz).sub(TMP.set(0, py, pz).applyAxisAngle(AX, turn)); }
    const giro = turn + phi + psi, vel = Math.abs(giro - (this.giro ?? giro)) / Math.max(dt, 1e-3); this.giro = giro; this.abre = damp(this.abre, clamp(vel / 9, 0, 1), 14, dt);
  }
  /** Texturas de lado: mais leituras na placa boa, menos na fraca */
  filtro(r, nivel) {
    const a = nivel > 3 ? 4 : nivel > 1 ? 2 : 1, v = this.root.children[0], F = (this.filtrado ??= []); if (F[0] === a && F[1] === v && F[2] === this.maos) return;
    this.filtrado = [a, v, this.maos]; filtraTudo(r, this.scene, a);
  }
  /** Placa no limite: a sombra da mão na arma sai de cena sem trocar de programa */
  leve(sim) { const s = this.sun.shadow; if (s.autoUpdate !== sim) return; s.autoUpdate = !sim; s.intensity = sim ? 0 : 1; }
  /** Só a profundidade de braços e arma, antes do cenário (ver post.js) */
  marca(r) {
    this.maos.d.g.visible = this.root.visible; this.maos.e.g.visible &&= this.root.visible;
    const sm = r.shadowMap.autoUpdate; troca.length = 0; this.scene.traverseVisible(guardaTroca); r.shadowMap.autoUpdate = false;
    for (const t of troca) if (t.some) t.o.visible = false; else t.o.material = t.o.isSkinnedMesh ? FUNDO_MAO : FUNDO_ARMA;
    r.render(this.scene, this.cam); r.getContext().depthRange(0, 1);
    for (const t of troca) if (t.some) t.o.visible = true; else t.o.material = t.m;
    r.shadowMap.autoUpdate = sm;
  }
  render(r) {
    this.maos.d.g.visible = this.root.visible; this.maos.e.g.visible &&= this.root.visible;
    r.render(this.scene, this.cam);
    r.getContext().depthRange(0, 1);
  }
}
const GUARDA = 0.1, ZERO = new Float64Array(6), mola = (t) => t * t * t * (t * (t * 6 - 15) + 10), A1 = new Float32Array(NP), A2 = new Float32Array(NP), M5 = new THREE.Matrix4(), ARCO_E = [-0.035, -0.02, 0.01], ARCO_S = [-0.05, 0.035, 0.01], ARCO_D = [0.03, 0.012, 0.015];
const PARADO = [0, 0, 0, 0, 0], Q2 = new THREE.Quaternion(), EU = new THREE.Euler(), UM = new THREE.Vector3(1, 1, 1);
// O que `marca` troca por quadro: peça opaca vira só profundidade, peça transparente sai de cena
const troca = [], some1 = (m) => m.transparent || m.depthWrite === false || m.alphaTest > 0 || !m.visible;
const guardaTroca = (o) => { if (o.isMesh || o.isSprite || o.isPoints || o.isLine) troca.push({ o, m: o.material, some: Array.isArray(o.material) ? o.material.some(some1) : some1(o.material) }); };
const TAU = Math.PI * 2, AX = new THREE.Vector3(1, 0, 0);
export const mine = (id) => ({ skin: inv.skin(id), knife: id === 'faca' ? inv.knife : undefined });
const TMP = new THREE.Vector3(), TMP2 = new THREE.Vector3(), ALTO = new THREE.Vector3(-0.75, 0.1, 0.35), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), MED = [0, 0, 0];
