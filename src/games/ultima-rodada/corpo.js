import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../../shared/util.js';
import { v3 } from '../../shared/esqueleto.js';
import { Boneco, USO, montar } from '../../shared/boneco.js';
import { colete, coleteLeve, fones, vestir } from './equipa.js';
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
export function soltarCorpos() { for (const l of Object.values(prontos)) for (const p of l) if (p.feito) { for (const g of [p.corpo.perto, p.corpo.longe, ...(p.kit || [])]) g?.dispose(); p.kit = null; } delete prontos.mare; delete prontos.brasa; }

// Queda: joelhos cedem, tronco tomba e os membros soltam. Vale para qualquer Boneco já posado
export function tombar(b, d, dir) {
  const k = d * d * (3 - 2 * d), kn = Math.sin(Math.min(1, d * 1.6) * Math.PI * 0.5), e = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  const h = b.bones.hips;
  h.position.y = lerp(h.position.y, 0.13, k); h.position.z += dir * 0.35 * k;
  const S = (n, q, w = k) => { const c = b.bones[n].userData.q.clone().slerp(q, w); b.set(n, c); };
  S('hips', e(dir * 1.5, 0.25, 0.1)); S('spine', e(dir * 1.53, 0.2, 0.05)); S('chest', e(dir * 1.52, 0.12, -0.04)); S('neck', e(dir * 1.45, 0.3, 0.1)); S('head', e(dir * 1.42, 0.6, 0.15));
  // De bruços as pernas deitam com o peito do pé no chão; de costas um joelho fica dobrado com a sola apoiada
  if (dir > 0) { S('thighL', e(1.46, 0.2, 0.22)); S('shinL', e(1.68, 0.2, 0.1)); S('footL', e(2.5, 0.5, 0.2)); S('thighR', e(1.5, -0.2, -0.16)); S('shinR', e(1.64, -0.2, -0.1)); S('footR', e(2.5, -0.5, -0.2)); }
  else { S('thighL', e(-1.7 - 0.3 * kn, 0.2, 0.22)); S('shinL', e(-0.92, 0.2, 0.1)); S('footL', e(-0.1, 0.3, 0.1)); S('thighR', e(-1.52, -0.2, -0.16)); S('shinR', e(-1.42, -0.2, -0.1)); S('footR', e(-1.2, -0.5, -0.2)); }
  S('upperL', e(dir > 0 ? 1.8 : -1.5, 0, 0.85)); S('foreL', e(dir > 0 ? 1.95 : -1.5, 0.2, 0.35)); S('handL', e(dir > 0 ? 1.72 : -1.4, 0.2, 0.2)); S('upperR', e(dir * 1.5, 0, -0.5)); S('foreR', e(dir * 1.52, 0, -1.15)); S('handR', e(dir * 1.5, 0, -1.1));
  return k;
}

const q2 = new THREE.Quaternion(), eu = new THREE.Euler(), X = v3(1, 0, 0), suave = (t) => t * t * (3 - 2 * t);
const e = (x, y, z) => q2.setFromEuler(eu.set(x, y, z, 'YXZ')); // sempre o mesmo quaternion: use na hora
const A = v3(), B = v3(), GP = v3(), HD = v3(), RT = v3(), LT = v3(); // rascunhos do quadro
// Uma passada inteira (dois passos), em metros: curta andando, comprida correndo
const passada = (v, c) => lerp(lerp(0.9, 1.45, clamp(v / 1.7, 0, 1)), lerp(2.45, 3.25, clamp((v - 4.2) / 2.6, 0, 1)), c);
const pe = () => ({ x: 0, z: 0, giro: 0, alt: 0, vira: 0, ar: false, p: -1, x0: 0, z0: 0, g0: 0, a0: 0, lx: 0, lz: 0 });

const LADOS = [['L', 1], ['R', -1]];
export class Corpo extends Boneco {
  static leve = 1; // nos níveis baixos o modelo leve entra mais perto: ele também é desenhado nos dois mapas de sombra
  constructor(team, scene, looks = null, n = 0) {
    const l = prontos[team], p = l[n % l.length];
    super(p.look, 'dois', p.corpo);
    this.looks = looks;
    if (p.kit) { colete(this, null, p.kit); if (p.kit[2]) fones(this, p.kit[2]); } else { colete(this, p.veste); p.kit = [...this.colete.map((m) => m.geometry), p.veste.fone ? fones(this).geometry : null]; }
    this.colete.push(vestir(this, null, this.colete[0].material, 0, (p.kit[3] ??= coleteLeve(this, p.veste)))); this.lod(20);
    this.gun = new THREE.Group();
    this.root.add(this.gun);
    Object.assign(this, { fase: Math.random(), crouch: 0, air: 0, recoil: 0, dead: 0, dip: 0, hipYaw: 0, breath: Math.random() * 6, corr: 0, mexe: 0, andando: false, re: false, tranco: 0, lado: 1, desce: 0, sobra: 0, vez: Math.floor(Math.random() * 3) });
    this.dir = v3(0, 0, 1); this.rumo = v3(0, 0, 1); this.va = v3(); this.ac = v3(); this.pes = { L: pe(), R: pe() };
    scene.add(this.root);
  }
  setGun(id) {
    if (this.gunId === id) return;
    this.gunId = id;
    this.gun.clear();
    this.gun.add(buildGun(id, true, { ...this.looks?.(id), longe: true })); this.aoArmar?.(this.gun);
  }
  // Do corpo para o chão do mapa e de volta. O pé apoiado mora no mapa: o corpo anda e ele fica
  noMapa(s, x, z, out) { const k = this.root.scale.x, C = Math.cos(s.giro), S = Math.sin(s.giro); return out.set(s.x + k * (x * C + z * S), 0, s.z + k * (z * C - x * S)); }
  noCorpo(s, x, z, out) { const k = this.root.scale.x, C = Math.cos(s.giro), S = Math.sin(s.giro), a = (x - s.x) / k, b = (z - s.z) / k; return out.set(a * C - b * S, 0, a * S + b * C); }
  /** Nasceu ou mudou de lugar de repente: pés debaixo do corpo */
  planta(s) { for (const [k, sg] of LADOS) { const f = this.pes[k]; this.noMapa(s, sg * 0.115, sg > 0 ? 0.13 : -0.12, A); Object.assign(f, { x: A.x, z: A.z, giro: s.giro - 0.25 + sg * 0.16, ar: false, p: -1, alt: 0, vira: 0 }); } this.va.set(0, 0, 0); this.ac.set(0, 0, 0); }
  // Passos. Andando, cada pé fica preso onde pisou enquanto o corpo passa por cima e depois vai pelo ar até onde o corpo vai estar.
  // Parado, só troca de lugar quando ficou torto: é assim que o boneco gira no lugar e assenta ao parar
  passos(dt, s, v, c) {
    const anda = this.andando, P = this.pes, d = this.dir, ciclo = passada(v, c) * (1 - this.crouch * 0.28), st = lerp(0.61, 0.37, c) + this.crouch * 0.08, ch = Math.cos(this.hipYaw), sh = Math.sin(this.hipYaw), frente = lerp(0.35, 1, clamp(d.z + 0.6, 0, 1));
    if (anda && !this.andava) this.fase = P.L.lx * d.x + P.L.lz * d.z < P.R.lx * d.x + P.R.lz * d.z ? st : (st + 0.5) % 1; // sai com o pé que ficou para trás
    this.andava = anda; if (anda) this.fase = (this.fase + (v * dt) / ciclo) % 1;
    for (const [k, sg] of LADOS) {
      const f = P[k], o = P[sg > 0 ? 'R' : 'L']; let alt = 0, vira = 0;
      if (anda) {
        const q = (this.fase + (sg > 0 ? 0 : 0.5)) % 1, giro = s.giro + this.hipYaw + sg * 0.08; f.p = -1;
        if (q < st) { const u = q / st; f.ar = false; alt = 0.075 * Math.max(0, (u - 0.62) / 0.38) ** 2; vira = u < 0.16 ? -0.25 * (1 - u / 0.16) * frente : u > 0.6 ? ((u - 0.6) / 0.4) ** 1.5 * lerp(0.62, 0.95, c) : 0; } else {
          if (!f.ar) { f.ar = true; f.x0 = f.x; f.z0 = f.z; f.g0 = f.giro; }
          const u = (q - st) / (1 - st), t = suave(u), falta = ciclo * (st * 0.5 + (1 - u) * (1 - st)), lg = sg * lerp(0.095, 0.075, c) * (1 + this.crouch * 0.5);
          this.noMapa(s, lg * ch + d.x * falta, -lg * sh + d.z * falta, A); f.x = lerp(f.x0, A.x, t); f.z = lerp(f.z0, A.z, t); f.giro = f.g0 + wrapAngle(giro - f.g0) * t;
          alt = 0.075 * (1 - u) + Math.sin(u * Math.PI) * lerp(0.05, 0.27, c) * (1 - 0.3 * u); vira = lerp(lerp(0.62, 1.15, c), -0.25 * frente, t);
        }
      } else {
        const cr = this.crouch, giro = s.giro - 0.25 + sg * 0.16; this.noMapa(s, sg * lerp(0.115, 0.15, cr), (sg > 0 ? 0.13 : -0.12) + cr * (sg > 0 ? 0.14 : -0.2), A);
        if (f.p < 0 && !this.dead && (f.ar || (o.p < 0 && (Math.hypot(A.x - f.x, A.z - f.z) > 0.16 || Math.abs(wrapAngle(giro - f.giro)) > 0.5)))) Object.assign(f, { p: 0, x0: f.x, z0: f.z, g0: f.giro, a0: f.alt, ar: false });
        if (f.p >= 0) { f.p = Math.min(1, f.p + dt / 0.24); const t = suave(f.p); f.x = lerp(f.x0, A.x, t); f.z = lerp(f.z0, A.z, t); f.giro = f.g0 + wrapAngle(giro - f.g0) * t; alt = f.a0 * (1 - t) + Math.sin(f.p * Math.PI) * 0.06; vira = Math.sin(f.p * Math.PI) * 0.3; if (f.p >= 1) f.p = -1; }
      }
      f.alt = damp(f.alt, alt, 38, dt); f.vira = damp(f.vira, vira, 30, dt); this.noCorpo(s, f.x, f.z, B);
      const l = Math.hypot(B.x, B.z), lim = 0.76; if (l > lim) { B.multiplyScalar(lim / l); this.noMapa(s, B.x, B.z, A); f.x = A.x; f.z = A.z; } // mudou de rumo num estalo: o pé cede em vez de esticar a perna
      f.lx = B.x; f.lz = B.z;
    }
  }
  /** s: { x, z, giro (lugar e giro no mapa), speed, vx, vz (no espaço do corpo), crouch, ground, vy, pitch, dead, fallDir, reload (0-1), since, corre, deita, sobe (0-1), dano } */
  update(dt, s) {
    this.crouch = s.crouch; const c0 = this.crouch, d = (this.dead = s.dead), esc = this.root.scale.x, v = s.speed / esc;
    this.air = damp(this.air, s.ground ? 0 : 1, 14, dt);
    if (s.ground && !this.wasGround) this.dip = 0.1;
    this.wasGround = s.ground;
    this.dip = damp(this.dip, 0, 9, dt); this.breath += dt * 1.5; this.t += dt;
    if (s.dano) { this.tranco = 1; this.lado = Math.random() < 0.5 ? -1 : 1; } this.tranco = damp(this.tranco, 0, 8, dt);
    this.andando = !d && s.ground && !s.deita && (this.andando ? v > 0.3 : v > 0.55);
    const c = (this.corr = damp(this.corr, clamp((v - 2.2) / 2.4, 0, 1), 8, dt)), mv = (this.mexe = damp(this.mexe, this.andando ? Math.min(1, v / 1.2) : 0, 11, dt)), corre = s.corre || 0, deita = suave(clamp(s.deita || 0, 0, 1)), sobe = s.sobe || 0, pas = s.passa ? suave(clamp(Math.min(sobe / 0.36, (1 - sobe) / 0.34), 0, 1)) : 0, tr = this.tranco;
    // Peso: o corpo inclina para onde acelera e se segura quando freia
    this.ac.x = damp(this.ac.x, clamp((s.vx - this.va.x) / Math.max(dt, 1e-3), -26, 26), 9, dt); this.ac.z = damp(this.ac.z, clamp((s.vz - this.va.z) / Math.max(dt, 1e-3), -26, 26), 9, dt); this.va.set(s.vx, 0, s.vz);
    const sp = Math.hypot(s.vx, s.vz); if (sp > 0.3) { const R = this.rumo; R.x = damp(R.x, s.vx / sp, 16, dt); R.z = damp(R.z, s.vz / sp, 16, dt); const n = Math.hypot(R.x, R.z); if (n > 0.05) this.dir.copy(R).multiplyScalar(1 / n); else this.dir.set(s.vx / sp, 0, s.vz / sp); }
    const inc = clamp(this.ac.z * 0.011, -0.15, 0.17) * (1 - d) + this.dir.z * mv * lerp(0.03, 0.12, c) + corre * 0.12 + pas * 0.16, rol = -clamp(this.ac.x * 0.011, -0.13, 0.13) * (1 - d) - pas * 0.36;
    // Quadril aponta para onde anda (de costas, para o lado oposto); parado, segue os pés. O tronco continua mirando
    const th = Math.atan2(this.dir.x, this.dir.z); this.re = Math.abs(th) > (this.re ? 1.45 : 1.95);
    const rumo = this.re ? wrapAngle(th + Math.PI) : th, torto = clamp((wrapAngle(this.pes.L.giro - s.giro) + wrapAngle(this.pes.R.giro - s.giro)) / 2, -0.85, 0.85);
    this.hipYaw = damp(this.hipYaw, this.andando ? clamp(rumo, -1.15, 1.15) * 0.78 - 0.08 : torto, 11, dt);
    this.passos(dt, s, v, c);
    const w = this.fase * Math.PI * 2, bal = Math.sin(w + 0.4) * lerp(0.022, 0.012, c) * mv, tq = Math.cos(w) * lerp(0.08, 0.15, c) * mv;
    let hy = this.q0 + lerp(0.935, 0.56, c0) - this.dip + this.air * 0.02 + Math.cos(w * 2) * lerp(-0.014, 0.034, c) * mv - c * 0.035 - tr * 0.02;
    // A perna de apoio não estica além do que tem: o quadril desce o quanto for preciso
    let falta = 0; const L = this.chain.legL, perna = (L.l1 + L.l2) * 0.985; for (const [k] of LADOS) { const f = this.pes[k]; if (f.ar || this.air > 0.3) continue; const h = Math.hypot(f.lx, f.lz) - 0.06; falta = Math.max(falta, hy - 0.03 - (this.pe0 + f.alt + Math.sqrt(Math.max(0.05, perna * perna - h * h)))); }
    this.desce = damp(this.desce, Math.min(0.22, falta), 24, dt); hy -= this.desce; hy = lerp(lerp(hy, 0.52, pas), 0.15, deita);
    this.bones.hips.position.set(bal, hy, this.qz - 0.03 - c0 * 0.07 * (1 - deita) + inc * 0.1);
    this.set('hips', e(lerp(inc * 0.5 + c0 * 0.12, -0.62, deita), lerp(this.hipYaw, -0.35, deita) + tq, Math.sin(w) * 0.035 * mv + rol * 0.6));
    const aim = s.pitch * (1 - corre * 0.65), bl = lerp(-0.42, -0.2, corre) - tq * corre * 1.1; // ombro esquerdo à frente, coronha no direito
    this.set('spine', e(lerp(inc * 0.9 + c0 * 0.3, -0.42, deita) - aim * 0.2 + 0.05 - tr * 0.06, (this.hipYaw * 0.5 + bl * 0.4) * (1 - deita * 0.5), rol * 0.9));
    this.set('chest', e(lerp(inc + c0 * 0.24, -0.12, deita) - aim * 0.42 + 0.1 + Math.sin(this.breath) * 0.008 - tr * 0.13, bl + tr * 0.24 * this.lado, rol - Math.sin(w) * 0.02 * mv));
    this.set('neck', e(inc * 0.4 + 0.1 - aim * 0.6 - tr * 0.1, bl * 0.45, -0.03 + rol * 0.4));
    this.set('head', e(-aim * 0.92 + 0.02 - tr * 0.08, 0.02 + tr * 0.1 * this.lado, -0.07));

    // Pernas
    for (const [k, sg] of LADOS) {
      const f = this.pes[k], a = wrapAngle(f.giro - s.giro); A.set(f.lx, this.pe0 + f.alt, f.lz); let vira = f.vira, giro = a;
      if (this.air > 0.01) { // no ar encolhe subindo e procura o chão caindo; escalando, os joelhos vêm ao peito
        const cai = clamp(-s.vy / 6, 0, 1) * (1 - sobe), j = Math.sin(sobe * Math.PI) * 0.2; A.lerp(B.set(sg * 0.12, hy - (sg > 0 ? 0.6 : 0.72) - cai * 0.08 + c0 * 0.2 + j, (sg > 0 ? 0.18 : -0.2) + j * 1.2), this.air * 0.92); vira = lerp(vira, sg > 0 ? 0.25 : 0.75, this.air); giro = lerp(giro, sg * 0.08, this.air);
      }
      if (pas > 0.01) { A.lerp(B.set(sg > 0 ? -0.46 : -0.72, hy - (sg > 0 ? 0.24 : 0.02), (sg > 0 ? 0.2 : 0.02) + (0.5 - sobe) * 0.3), pas); vira = lerp(vira, 0.5, pas); giro = lerp(giro, -0.7, pas); } // passando por cima: pernas juntas para o lado, mão esquerda no apoio
      if (deita > 0.01) { A.lerp(B.set(sg > 0 ? 0.1 : 0.02, this.pe0 + (sg > 0 ? 0.05 : 0.07), sg > 0 ? 0.82 : 0.3), deita); vira = lerp(vira, sg > 0 ? -0.45 : 0.8, deita); giro = lerp(giro, sg > 0 ? 0.12 : 0.9, deita); }
      if (this.air > 0.4 || deita > 0.4) { this.noMapa(s, A.x, A.z, B); f.x = B.x; f.z = B.z; f.giro = s.giro + giro; f.ar = true; f.p = -1; f.x0 = f.x; f.z0 = f.z; f.g0 = f.giro; f.alt = Math.max(0, A.y - this.pe0) * (1 - this.air * 0.5); } // ao tocar o chão, o passo continua de onde a perna está
      A.x += bal * 0.2 * mv; this.ik('leg' + k, A, sg > 0 ? B.set(Math.sin(giro) + 0.14, deita * 0.9, Math.cos(giro)) : B.set(lerp(Math.sin(giro) - 0.14, -1, deita), deita * 0.45, Math.cos(giro) * (1 - deita * 0.6)));
      this.set('foot' + k, e(vira, giro, 0));
    }

    // Arma apoiada no ombro direito; as mãos buscam o punho e o guarda-mão. Correndo ela vem para o peito e balança com o passo
    const info = GUN_INFO[this.gunId] || GUN_INFO.falcao, pistol = info.hold === 'pistol', knife = info.hold === 'knife', G = this.gun, bra = Math.cos(w);
    this.recoil = s.since < 0.07 ? 1 : damp(this.recoil, 0, 16, dt);
    const head = this.where('head', HD), gp = pistol ? GP.set(-0.035, -0.115, 0.47) : knife ? GP.set(-0.16, -0.28, 0.36) : GP.set(-0.085, -0.145, 0.255);
    gp.z -= this.recoil * 0.035; gp.y += Math.sin(w * 2) * 0.008 * mv;
    gp.applyQuaternion(q2.setFromAxisAngle(X, -aim)).add(head);
    if (corre > 0.01) gp.lerp((pistol ? B.set(-0.06 - bra * 0.02, -0.3, 0.27 + bra * 0.05) : knife ? B.set(-0.2, -0.36 + bra * 0.05, 0.16 + bra * 0.2) : B.set(-0.14 - bra * 0.025, -0.36 + Math.sin(w * 2) * 0.012, 0.2 + bra * 0.03)).add(head), suave(corre));
    const rl = Math.sin(Math.PI * clamp(s.reload, 0, 1)), k = suave(corre) * (1 - rl);
    G.position.copy(gp);
    G.quaternion.setFromEuler(eu.set(aim - this.recoil * 0.03 + rl * 0.25 + k * (pistol ? 0.55 : knife ? 0.3 : -0.42), Math.PI + rl * 0.25 + k * (knife ? 0.15 : pistol ? 0.3 : 0.95 + bra * 0.06), rl * -0.35 + 0.04 + k * (pistol || knife ? 0 : 0.22) + deita * 0.12, 'YXZ'));
    const na = (o, x, y, z) => o.set(x, y, z).applyQuaternion(G.quaternion).add(gp);
    na(RT, 0.02, -0.075, 0.085); if (knife) LT.set(0.18, -0.42 - bra * 0.05 * k, 0.24 - bra * 0.2 * k).add(head); else if (pistol) na(LT, -0.045, -0.095, 0.055); else na(LT, -0.03, info.front[0] - 0.055, info.front[1] + 0.05);
    if (rl > 0 && !knife) LT.lerp(na(B, -0.03, -0.2 - rl * 0.12, info.mag + 0.05), Math.min(1, rl * 1.6));
    const mao = Math.sin(clamp(sobe * 1.25, 0, 1) * Math.PI); if (mao > 0) LT.lerp(s.passa ? B.set(0.5, 0.07, 0.5 - sobe * 0.8) : B.set(0.24, -0.5, 0.42).add(head), mao); // a mão livre empurra a beirada
    this.ik('armR', RT, B.set(-0.62, -0.8, -0.25));
    this.ik('armL', LT, B.set(0.22 + mao * 0.5, -1, -0.05));
    // Mãos fechadas na arma: punho, guarda-mão ou carregador
    const D = (o, x, y, z) => o.set(x, y, z).applyQuaternion(G.quaternion).normalize();
    this.mao('R', D(A, -0.1, -0.15, -1), D(B, 1, 0.15, 0)); this.dedos('R', 1.2 - 0.9 * d);
    if (mao > 0.35) { this.mao('L', A.set(-0.1, 0.1, 1).normalize(), B.set(0, 1, 0)); this.dedos('L', 0.25); }
    else { this.mao('L', knife ? A.set(-0.2, 0.2, 1).normalize() : pistol ? D(A, 0.25, 0.1, -1) : D(A, 0.45, 0.45, -0.8), knife ? B.set(1, 0.3, 0.1).normalize() : pistol ? D(B, -1, 0.1, 0) : D(B, -0.5, -0.8, 0.1)); this.dedos('L', knife ? 0.7 : 0.95 - 0.65 * d); }
    if (this.perto.visible) this.rosto(dt, { sono: d * 1.2 }); // de longe ninguém vê piscar

    if (d > 0) this.collapse(d, s.fallDir || 1);
  }
  collapse(d, dir) {
    const k = tombar(this, d, dir);
    // Mão que passaria do chão, ou ficaria no ar com o corpo de costas, se apoia nele
    for (const l of ['L', 'R']) { const m = this.where('hand' + l, v3()); if (m.y > 0.055 && (dir > 0 || m.y < 0.09)) continue; const q = this.bones['hand' + l].userData.q.clone(); m.y = lerp(m.y, 0.055, k); this.ik('arm' + l, m, v3(l === 'L' ? 0.5 : -0.5, dir > 0 ? 1 : 0.15, 0)); this.set('hand' + l, q); }
    this.gun.position.lerp(v3(-0.55, 0.05, 0.3 + dir * 0.3), k);
    this.gun.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 2.2, 1.5, 'YXZ')), k);
  }
  lod(d) { super.lod(d); if (this.colete?.[2]) { this.colete[0].visible = this.colete[1].visible = this.perto.visible; this.colete[2].visible = this.longe.visible; } }
  // Copia o estado do combatente para o corpo
  sombra(v) { if (v === (this.fazSombra ?? true)) return; this.fazSombra = v; this.root.traverse((o) => { if (o.isMesh) o.castShadow = v && (o.userData.sombra ??= o.castShadow); }); }
  /** `visto`: aparece na tela? Quem está atrás de parede ou fora do quadro só serve de sombra: vai no modelo leve e, longe, se mexe um quadro a cada três */
  follow(f, dt, cam, visto = true) {
    const P = this.root.position; let salto = Math.hypot(f.pos.x - P.x, f.pos.z - P.z) > 1.5;
    P.copy(f.pos); this.root.rotation.y = f.yaw + Math.PI;
    if (this.life !== f.lives) { this.life = f.lives; f.fall = 0; this.vida = f.hp; this.quieto = false; salto = true; }
    f.fall = f.alive ? 0 : Math.min(1, f.fall + dt * 1.7);
    const perto = cam.distanceTo(f.pos), longe = perto * Boneco.zoom; this.lod(visto ? longe * Corpo.leve : 99); this.sombra(Corpo.leve === 1 || longe < 28);
    this.sobra += dt; if (this.quieto || (!visto && perto > 10 && !salto && (this.vez = (this.vez + 1) % 3))) return; // já caiu e assentou: nada mais muda
    dt = Math.min(0.1, this.sobra); this.sobra = 0;
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), v = f.vel, k = f.alive ? 1 : 0, S = (this.S ??= {});
    this.setGun(f.gun.id);
    S.x = f.pos.x; S.z = f.pos.z; S.giro = f.yaw + Math.PI; S.speed = k * Math.hypot(v.x, v.z); S.vx = k * (-c * v.x + s * v.z); S.vz = k * (-s * v.x - c * v.z);
    S.crouch = f.crouch; S.ground = f.ground; S.vy = v.y; S.pitch = f.pitch; S.dead = f.fall; S.fallDir = f.fallDir; S.reload = f.reloading ? 1 - f.reloading / (f.rec?.t || f.weapon.reload) : 0; S.since = f.sinceShot;
    S.corre = k * f.corre; S.deita = k * f.deita; S.sobe = f.escala ? f.escala.t : 0; S.passa = !!f.escala?.passa; S.dano = k && f.hp < this.vida; this.vida = f.hp;
    if (salto) this.planta(S);
    this.update(dt, S); this.quieto = f.fall >= 1 && f.ground;
  }
  dispose() { this.gun.clear(); super.dispose(); }
}
