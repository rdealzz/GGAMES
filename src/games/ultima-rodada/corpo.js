import * as THREE from 'three';
import { detalhe } from '../../shared/shell.js';
import { clamp, damp, lerp } from '../../shared/util.js';
import { giro, rq, rv, v3 } from '../../shared/esqueleto.js';
import { Boneco, USO, esfera, materialGente, montar } from '../../shared/boneco.js';
import { colete, coleteLeve, fones, vestir } from './equipa.js';
import { armaLonge, presa, simplifica, soNaSombra, soltaLonge } from './lod.js';
import { buildGun, GUN_INFO } from './models.js';

// Elenco: cada time tem três pessoas, cada uma com a própria roupa. A malha de cada um é montada uma vez só
const BASE = { sexo: 'm', peso: 0, cabelo: 'curto', sobrancelha: 1, estampa: 0, blusa: 'social', manga: 0.36, baixo: 'calca', cargo: true, pes: 'trilha', cano: true, luvas: 'couro', corLuva: '#26221f' };
const MARE = { colete: '#5a6049', fita: '#494f3b', time: '#1f8d86', nome: 'MARÉ', cinto: '#2b2723', joelheira: true, coldre: true, fone: true }, BRASA = { colete: '#8d7a59', fita: '#776646', time: '#d8562a', nome: 'BRASA', cinto: '#4a3220' };
const ELENCO = {
  mare: [
    { look: { tom: 0.46, etnia: [0.6, 0.35, 0.05], idade: 0.22, forte: 0.5, barba: 'cheia', fio: 0.55, corCabelo: '#1a1512', olhos: '#4a3420', tracos: { mandibula: 0.55, serio: 0.35, rosto_quadrado: 0.3 }, corBlusa: '#4b5a57', corBaixo: '#5f5b45', corPes: '#4a3a2a', cabeca: 'bone', corCabeca: '#3f4a44', altura: 1 }, kit: MARE },
    { look: { tom: 0.86, etnia: [0.1, 0.9, 0], idade: 0.3, forte: 0.65, barba: 'nada', fio: 0.4, corCabelo: '#100d0c', olhos: '#3a2416', tracos: { mandibula: 0.35, serio: 0.3 }, corBlusa: '#51604f', corBaixo: '#54533f', corPes: '#2b2825', cabeca: 'balaclava', furos: 1, corCabeca: '#2c332f', altura: 1.02 }, kit: MARE },
    { look: { tom: 0.2, etnia: [0.95, 0.05, 0], idade: 0.42, forte: 0.4, barba: 'cheia', fio: 0.35, corCabelo: '#54371f', olhos: '#4c7186', tracos: { mandibula: 0.45, serio: 0.4, nariz_comprido: 0.3 }, camo: true, corBlusa: '#66705a', corBlusa2: '#39463a', corBaixo: '#6d6a52', corBaixo2: '#3f4a3a', corPes: '#4a3a2a', cabeca: 'boneTras', corCabeca: '#35403f', oculos: true, altura: 0.985 }, kit: MARE },
  ],
  brasa: [
    { look: { tom: 0.4, etnia: [0.65, 0.3, 0.05], idade: 0.25, forte: 0.5, barba: 'rala', fio: 0.7, corCabelo: '#1a1512', olhos: '#5d6b4a', tracos: { mandibula: 0.5, serio: 0.35 }, corBlusa: '#7a2f27', corBlusa2: '#211d1e', estampa: 6, corBaixo: '#4a4639', corPes: '#4b3826', cabeca: 'balaclava', corCabeca: '#222426', altura: 1 }, kit: BRASA },
    { look: { tom: 0.78, etnia: [0.25, 0.75, 0], idade: 0.2, forte: 0.55, barba: 'nada', fio: 0.4, corCabelo: '#100d0c', olhos: '#3a2416', tracos: { serio: 0.3 }, blusa: 'jaqueta', couro: true, manga: 0, corBlusa: '#4a3323', corBlusa2: '#8b8577', corBaixo: '#3f4145', corPes: '#2b2521', bandana: '#8c3420', cabeca: 'boneTras', corCabeca: '#24221f', altura: 1.02 }, kit: { ...BRASA, colete: '#4a453d', fita: '#3a362f', bolsos: 2 } },
    { look: { tom: 0.22, etnia: [0.95, 0.05, 0], idade: 0.4, forte: 0.45, barba: 'nada', fio: 0.4, corCabelo: '#54371f', olhos: '#4c7186', tracos: { mandibula: 0.4, serio: 0.4 }, corBlusa: '#a08a5c', corBlusa2: '#43382a', estampa: 6, corBaixo: '#57503f', corPes: '#5a452f', cabeca: 'balaclava', furos: 1, corCabeca: '#4a3b2c', altura: 0.985 }, kit: { ...BRASA, colete: '#6b5a40', fita: '#584931' } },
  ],
};
const prontos = {};
export function loadBodies() {
  USO.value = 1; if (prontos.mare) return;
  for (const t of ['mare', 'brasa']) prontos[t] = ELENCO[t].map((e) => { const look = { ...BASE, ...e.look }; let c = null; return { look, get corpo() { return (c ??= montar(look)); }, get feito() { return !!c; }, veste: { ...e.kit, calca: look.corBaixo }, kit: null }; });
}
/** Um do elenco que ainda não tem colete, já vestido, ou null. Serve para vestir todos antes da partida, um por vez */
export function proximoCorpo(scene) { for (const t in prontos) { const i = prontos[t].findIndex((p) => !p.kit); if (i >= 0) return new Corpo(t, scene, null, i); } return null; }
export function soltarCorpos() { for (const l of Object.values(prontos)) for (const p of l) if (p.feito) { for (const g of [p.corpo.perto, p.corpo.longe, ...(p.kit || []), ...(p.vulto || [])]) g?.dispose(); p.kit = p.vulto = null; } soltaLonge(); delete prontos.mare; delete prontos.brasa; }

// Do que é cada canto, para o vulto não misturar pele com pano nem fita com placa
const regiao = (g) => { const t = g.attributes.tp, a = t.array, c = g.attributes.cor1.array, w = t.itemSize, k = g.attributes.cor1.itemSize; return (i) => (((a[i * w] & 15) * 4 + (c[i * k] >> 6)) * 4 + (c[i * k + 1] >> 6)) * 4 + (c[i * k + 2] >> 6); }, rosto = (g) => { const p = g.attributes.position; let m = 0; for (let i = 0; i < p.count; i++) m = Math.max(m, p.getY(i)); return (i) => p.getY(i) > m - 0.3; };
const tons = (g) => { const c = g.attributes.color, q = (v) => Math.min(5, Math.floor(Math.sqrt(Math.max(0, v)) * 7)); return c ? (i) => q(c.getX(i)) * 36 + q(c.getY(i)) * 6 + q(c.getZ(i)) : () => 0; };
export const vultoDe = (corpo, colete) => [simplifica(corpo, 0.03, regiao(corpo), rosto(corpo)), colete && simplifica(colete, 0.026, tons(colete))];
/** O colete de 9 a 22 m: cubinhos de 1,1 cm, um pixel nessa distância */
export function enxuga(g) { const s = simplifica(g, 0.011, tons(g)); g.dispose(); return s; }

// Queda: joelhos cedem, tronco tomba e os membros soltam. Vale para qualquer Boneco já posado
export function tombar(b, d, dir) {
  const k = d * d * (3 - 2 * d), kn = Math.sin(Math.min(1, d * 1.6) * Math.PI * 0.5), e = giro;
  const h = b.bones.hips;
  h.position.y = lerp(h.position.y, 0.13, k); h.position.z += dir * 0.35 * k;
  const S = (n, q, w = k) => { b.set(n, rq().copy(b.bones[n].userData.q).slerp(q, w)); };
  S('hips', e(dir * 1.5, 0.25, 0.1)); S('spine', e(dir * 1.53, 0.2, 0.05)); S('chest', e(dir * 1.52, 0.12, -0.04)); S('neck', e(dir * 1.45, 0.3, 0.1)); S('head', e(dir * 1.42, 0.6, 0.15));
  // De bruços as pernas deitam com o peito do pé no chão; de costas um joelho fica dobrado com a sola apoiada
  if (dir > 0) { S('thighL', e(1.46, 0.2, 0.22)); S('shinL', e(1.68, 0.2, 0.1)); S('footL', e(2.5, 0.5, 0.2)); S('thighR', e(1.5, -0.2, -0.16)); S('shinR', e(1.64, -0.2, -0.1)); S('footR', e(2.5, -0.5, -0.2)); }
  else { S('thighL', e(-1.7 - 0.3 * kn, 0.2, 0.22)); S('shinL', e(-0.92, 0.2, 0.1)); S('footL', e(-0.1, 0.3, 0.1)); S('thighR', e(-1.52, -0.2, -0.16)); S('shinR', e(-1.42, -0.2, -0.1)); S('footR', e(-1.2, -0.5, -0.2)); }
  S('upperL', e(dir > 0 ? 1.8 : -1.5, 0, 0.85)); S('foreL', e(dir > 0 ? 1.95 : -1.5, 0.2, 0.35)); S('handL', e(dir > 0 ? 1.72 : -1.4, 0.2, 0.2)); S('upperR', e(dir * 1.5, 0, -0.5)); S('foreR', e(dir * 1.52, 0, -1.15)); S('handR', e(dir * 1.5, 0, -1.1));
  return k;
}

/** A arma `g` numa malha só, para quem está longe, e outra só de sombra. Da pintura fica a cor média */
export const armaDeLonge = (id, L, g) => armaLonge(id + (id === 'faca' ? L?.knife || '' : ''), g, L?.skin && L.skin !== 'original' ? L.skin : '');
const q2 = new THREE.Quaternion(), X = v3(1, 0, 0), PERNAS = [['L', 1, 0], ['R', -1, Math.PI]], ESTADO = {};
export const LONGE = 22; // metros: daqui em diante a pessoa tem uns 60 pixels de altura e usa o terceiro nível

export class Corpo extends Boneco {
  static leve = 1; // nos níveis baixos o modelo leve entra mais perto: ele também é desenhado nos dois mapas de sombra
  constructor(team, scene, looks = null, n = 0) {
    const l = prontos[team], p = l[n % l.length];
    super(p.look, 'dois', p.corpo);
    this.looks = looks;
    if (p.kit) { colete(this, null, p.kit); if (p.kit[2]) fones(this, p.kit[2]); } else { colete(this, p.veste); p.kit = [...this.colete.map((m) => m.geometry), p.veste.fone ? fones(this).geometry : null]; }
    this.colete.push(vestir(this, null, this.colete[0].material, 0, (p.kit[3] ??= enxuga(coleteLeve(this, p.veste)))));
    const V = (p.vulto ??= vultoDe(p.corpo.longe, p.kit[3])); this.fundo = [presa(this, V[0], materialGente(), esfera), presa(this, V[1], this.colete[0].material, esfera)]; for (const m of this.colete) m.boundingSphere = esfera;
    this.capa = this.root.getObjectByProperty('ehFone', true); this.nivel = -1; this.lod(20); this.soSombra = false; this.sobra = 0; this.quadro = Math.floor(Math.random() * 6); soNaSombra(this, this.root);
    this.gun = new THREE.Group();
    this.root.add(this.gun);
    this.phase = 0; this.crouch = 0; this.air = 0; this.lean = 0; this.recoil = 0; this.dead = 0; this.dip = 0; this.hipYaw = 0; this.breath = Math.random() * 6; this.legDir = v3();
    scene.add(this.root);
  }
  setGun(id) {
    if (this.gunId === id) return;
    this.gunId = id;
    this.gun.clear();
    const L = this.looks?.(id), g = (this.pecas = buildGun(id, true, { ...L, longe: true })); this.vulto = armaDeLonge(id, L, g);
    g.traverse((o) => { o.castShadow = false; }); this.gun.add(g, this.vulto.longe, this.vulto.sombra); soNaSombra(this, this.gun); this.nivel = -1;
    if (this.fazSombra === false) { this.fazSombra = true; this.sombra(false); }
  }
  /** s: { speed, vx, vz (no espaço do corpo), crouch, ground, vy, pitch, dead, fallDir, reload (0-1), since } */
  update(dt, s) {
    const e = giro;
    this.crouch = s.crouch;
    this.air = damp(this.air, s.ground ? 0 : 1, 14, dt);
    if (s.ground && !this.wasGround) this.dip = 0.09;
    this.wasGround = s.ground;
    this.dip = damp(this.dip, 0, 9, dt);
    this.breath += dt * 1.5; this.t += dt;
    const run = clamp(s.speed / 5.2, 0, 1), c = this.crouch, d = this.dead = s.dead;
    this.legDir.x = damp(this.legDir.x, s.vx, 12, dt); this.legDir.z = damp(this.legDir.z, s.vz, 12, dt);
    const stride = lerp(0.62, 1.35, run) * (1 - c * 0.3);
    this.phase += (s.speed * dt) / (stride * 1.15);
    const ph = this.phase * Math.PI, mv = Math.min(1, s.speed / 1.2), dl = Math.hypot(this.legDir.x, this.legDir.z) || 1, dx = this.legDir.x / dl, dz = this.legDir.z / dl;
    // Quadril gira para onde anda, o tronco continua mirando
    const want = mv * clamp(Math.atan2(dx, Math.abs(dz) + 0.001) * (dz >= -0.2 ? 1 : -1), -0.75, 0.75);
    this.hipYaw = damp(this.hipYaw, want - 0.3 * (1 - mv * 0.6), 10, dt);
    this.lean = damp(this.lean, dz * run * 0.16, 8, dt);
    const alive = 1 - d, hy = this.q0 + lerp(0.93, 0.56, c) - this.dip - Math.abs(Math.sin(ph)) * 0.035 * run + this.air * 0.02;
    const hips = this.bones.hips;
    hips.position.set(Math.sin(ph) * 0.018 * mv, hy, this.qz - 0.03 - c * 0.07);
    this.set('hips', e(this.lean * 0.6 + c * 0.12, this.hipYaw + Math.sin(ph) * 0.1 * run, Math.sin(ph) * 0.03 * mv));
    const aim = s.pitch, bl = -0.42; // ombro esquerdo à frente, coronha no direito
    this.set('spine', e(this.lean + c * 0.3 - aim * 0.2 + 0.05, this.hipYaw * 0.5 + bl * 0.4, 0));
    this.set('chest', e(this.lean + c * 0.24 - aim * 0.42 + 0.1 + Math.sin(this.breath) * 0.008, bl, -Math.sin(ph) * 0.02 * mv));
    this.set('neck', e(this.lean * 0.4 + 0.1 - aim * 0.6, bl * 0.45, -0.03));
    this.set('head', e(-aim * 0.92 + 0.02, 0.02, -0.07));

    // Pernas: cada pé segue um alvo no chão
    for (const [k, sg, off] of PERNAS) {
      const p = ph + off, sw = Math.cos(p), lift = Math.max(0, Math.sin(p));
      const reach = stride * 0.36 * mv, stanceX = sg * lerp(0.115, 0.15, c), stanceZ = (sg > 0 ? 0.13 : -0.12) * (1 - mv * 0.8) + (c * (sg > 0 ? 0.14 : -0.2)) * (1 - mv * 0.6);
      const f = rv(stanceX + dx * -sw * reach, this.pe0 + lift * lerp(0.05, 0.2, run) * mv, stanceZ - 0.03 + dz * -sw * reach);
      if (this.air > 0.01) f.lerp(rv(sg * 0.12, hy - lerp(0.62, 0.74, sg > 0 ? 0 : 1) + (c * 0.2), sg > 0 ? 0.16 : -0.2), this.air * 0.9);
      this.ik('leg' + k, f, rv(sg * 0.18 + Math.sin(this.hipYaw) * 0.5, 0, 1));
      const push = Math.max(0, -Math.cos(p + 0.7)) * mv * run * lerp(0, 0.75, lift + 0.2) + this.air * 0.5 + (c && sg < 0 ? c * 0.6 * (1 - mv) : 0);
      this.set('foot' + k, e(push, this.hipYaw * 0.7 + sg * 0.16, 0));
    }

    // Arma apoiada no ombro direito; as mãos buscam o punho e o guarda-mão
    const info = GUN_INFO[this.gunId] || GUN_INFO.falcao, pistol = info.hold === 'pistol', knife = info.hold === 'knife';
    this.recoil = s.since < 0.07 ? 1 : damp(this.recoil, 0, 16, dt);
    const head = this.where('head', rv());
    const gp = pistol ? rv(-0.035, -0.115, 0.47) : knife ? rv(-0.16, -0.28, 0.36) : rv(-0.085, -0.145, 0.255);
    gp.z -= this.recoil * 0.035;
    gp.y += Math.sin(ph * 2) * 0.008 * mv;
    gp.applyQuaternion(q2.setFromAxisAngle(X, -aim)).add(head);
    const rl = Math.sin(Math.PI * clamp(s.reload, 0, 1));
    this.gun.position.copy(gp);
    this.gun.quaternion.copy(e(aim - this.recoil * 0.03 + rl * 0.25, Math.PI + rl * 0.25, rl * -0.35 + 0.04));
    const G = (x, y, z) => rv(x, y, z).applyQuaternion(this.gun.quaternion).add(gp);
    const rt = G(0.02, -0.075, 0.085), lt = knife ? rv(0.18, -0.42, 0.24).add(head) : pistol ? G(-0.045, -0.095, 0.055) : G(-0.03, info.front[0] - 0.055, info.front[1] + 0.05);
    if (rl > 0 && !knife) lt.lerp(G(-0.03, -0.2 - rl * 0.12, info.mag + 0.05), Math.min(1, rl * 1.6));
    this.ik('armR', rt, rv(-0.62, -0.8, -0.25));
    this.ik('armL', lt, rv(0.22, -1, -0.05));
    // Mãos fechadas na arma: punho, guarda-mão ou carregador
    const D = (x, y, z) => rv(x, y, z).applyQuaternion(this.gun.quaternion).normalize();
    this.mao('R', D(-0.1, -0.15, -1), D(1, 0.15, 0)); this.dedos('R', 1.2 * alive + 0.3 * d);
    this.mao('L', knife ? rv(-0.2, 0.2, 1).normalize() : pistol ? D(0.25, 0.1, -1) : D(0.45, 0.45, -0.8), knife ? rv(1, 0.3, 0.1).normalize() : pistol ? D(-1, 0.1, 0) : D(-0.5, -0.8, 0.1)); this.dedos('L', knife ? 0.7 : 0.95 * alive + 0.3 * d);
    this.rosto(dt, { sono: d * 1.2 });

    if (d > 0) this.collapse(d, s.fallDir || 1);
    this.gun.visible = true;
  }
  collapse(d, dir) {
    const k = tombar(this, d, dir);
    // Mão que passaria do chão, ou ficaria no ar com o corpo de costas, se apoia nele
    for (const l of ['L', 'R']) { const m = this.where('hand' + l, rv()); if (m.y > 0.055 && (dir > 0 || m.y < 0.09)) continue; const q = rq().copy(this.bones['hand' + l].userData.q); m.y = lerp(m.y, 0.055, k); this.ik('arm' + l, m, rv(l === 'L' ? 0.5 : -0.5, dir > 0 ? 1 : 0.15, 0)); this.set('hand' + l, q); }
    this.gun.position.lerp(rv(-0.55, 0.05, 0.3 + dir * 0.3), k);
    this.gun.quaternion.slerp(giro(0, 2.2, 1.5), k);
  }
  /** Três níveis: a malha cheia, a leve, e daí em diante o vulto feito por lod.js, com a arma numa malha só */
  lod(d, real = d) {
    if (!this.fundo) return super.lod(d); const n = real > LONGE ? 2 : d < 9 * detalhe.perto ? 0 : 1; if (n === this.nivel) return; this.nivel = n;
    this.perto.visible = this.colete[0].visible = this.colete[1].visible = n === 0; this.longe.visible = this.colete[2].visible = n === 1; this.fundo[0].visible = this.fundo[1].visible = n === 2; if (this.capa) this.capa.visible = n < 2;
    if (this.vulto) { this.pecas.visible = this.vulto.sombra.visible = n < 2; this.vulto.longe.visible = n === 2; }
  }
  // Copia o estado do combatente para o corpo
  sombra(v) { if (v === (this.fazSombra ?? true)) return; this.fazSombra = v; this.root.traverse((o) => { if (o.isMesh) { o.userData.sombra ??= o.castShadow; o.castShadow = v && o.userData.sombra; } }); }
  /** `ve`: 0 não aparece nem na sombra, 1 só na sombra, 2 fora do quadro, 3 à vista (ver Vista.gente). Quem não aparece não é posado: o corpo dorme e volta na pose certa */
  follow(f, dt, cam, ve = 3) {
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), v = f.vel;
    if (this.life !== f.lives) { this.life = f.lives; f.fall = 0; this.caido = false; }
    f.fall = f.alive ? 0 : Math.min(1, f.fall + dt * 1.7); this.sobra += dt; const dormia = !this.root.visible || !this.posado; this.root.visible = ve > 0; this.soSombra = ve === 1; if (!ve) return;
    this.root.position.copy(f.pos);
    this.root.rotation.y = f.yaw + Math.PI;
    this.setGun(f.gun.id);
    const longe = cam.distanceTo(f.pos) * Boneco.zoom; this.lod(longe * Corpo.leve, longe); this.sombra(Corpo.leve === 1 || longe < 28);
    if (!dormia && (this.caido || ++this.quadro % (ve < 3 ? 2 : longe > 34 ? 2 : 1))) return; // fora do quadro e bem longe, uma pose a cada dois quadros
    const k = f.alive ? 1 : 0, E = ESTADO; E.speed = k * Math.hypot(v.x, v.z); E.vx = k * (-c * v.x + s * v.z); E.vz = k * (-s * v.x - c * v.z); E.crouch = f.crouch; E.ground = f.ground; E.vy = v.y; E.pitch = f.pitch; E.dead = f.fall; E.fallDir = f.fallDir; E.reload = f.reloading ? 1 - f.reloading / (f.rec?.t || f.weapon.reload) : 0; E.since = f.sinceShot;
    this.update(Math.min(0.25, this.sobra), E); this.sobra = 0; this.posado = true; this.caido = f.fall >= 1;
  }
  dispose() { this.gun.clear(); super.dispose(); }
}
