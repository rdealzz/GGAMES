import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { largura, letras } from '../../shared/letras.js';
import { canvasTexture, speckle } from '../../shared/textures.js';
import { SOMBRA_REPETIDA } from '../../shared/shell.js';
import { damp, lerp, rng, smoothstep } from '../../shared/util.js';
import { materialPeca as material } from './superficies.js';
import { buildGun } from './models.js';
import { BEBIDAS, PINTURA_FORJA, Z } from './zumbis.js';
import { WEAPONS } from './weapons.js';

// Cenário vivo do modo zumbis: tábuas, portões, máquinas, caixa, itens e luzes. Só desenha e toca som:
// as regras estão em zumbis.js e chegam aqui por `evento`.
const cor3 = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
const FONTE = 'Archivo Variable, Arial Black, sans-serif';

// Junta caixas e cilindros por material; cada conjunto vira uma malha só
class Molde {
  constructor() { this.p = {}; }
  por(m, g, c, esc = 1.6) {
    g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, k = new THREE.Color(c), a = new Float32Array(n * 3), P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { k.toArray(a, i * 3); const x = Math.abs(N.getX(i)), y = Math.abs(N.getY(i)), z = Math.abs(N.getZ(i)); uv[i * 2] = (x > y && x > z ? P.getZ(i) : P.getX(i)) / esc; uv[i * 2 + 1] = (y > x && y > z ? P.getZ(i) : P.getY(i)) / esc; }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', P); o.setAttribute('normal', N); o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); (this.p[m] ??= []).push(o); return this;
  }
  cx(m, w, h, d, x, y, z, c, r = 0.015, rx = 0, ry = 0, rz = 0) { r = Math.min(r, w / 2.1, h / 2.1, d / 2.1); return this.por(m, new RoundedBoxGeometry(w, h, d, 2, r).rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z), c); }
  cl(m, r0, r1, l, x, y, z, c, eixo = 'y', seg = 20) { const g = new THREE.CylinderGeometry(r1, r0, l, seg); if (eixo === 'z') g.rotateX(Math.PI / 2); if (eixo === 'x') g.rotateZ(Math.PI / 2); return this.por(m, g.translate(x, y, z), c); }
  fecha(pai, mats = {}, sombra = true) { const out = {}; for (const [m, l] of Object.entries(this.p)) { const o = (out[m] = new THREE.Mesh(mergeGeometries(l), mats[m] || material(m))); o.castShadow = sombra && !mats[m]; o.receiveShadow = !mats[m]; pai.add(o); } return out; }
}

const halo = () => canvasTexture(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 63); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }, false);
const ajusta = (x, t, max, k, peso = 900) => { do { x.font = `${peso} ${k}px ${FONTE}`; k -= 2; } while (x.measureText(t).width > max && k > 10); };
const reais = (n) => '$ ' + n.toLocaleString('pt-BR');

export class Palco {
  /** t: { map, audio, at, puff, addFx, jogador, muzzle, clarao } */
  constructor(t) {
    Object.assign(this, t, { t: 0, anima: [], luzK: 0, falha: 0 }); this.g = new THREE.Group(); this.map.scene.add(this.g); this.halo = halo();
    this.brilho = (c, op = 1) => { const m = new THREE.SpriteMaterial({ map: this.halo, color: cor3(c, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: op, fog: false }); return new THREE.Sprite(m); };
    this.fog0 = [this.map.scene.fog.near, this.map.scene.fog.far, this.map.scene.fog.color.clone()]; this.nevoa = 0; this.lamp0 = this.map.luzes.map(([l, m]) => [l.intensity, m.color.clone()]);
    this.itens = new Map(); this.orbes = [];
    this.tabuas(); for (const P of Object.values(this.map.portas)) this.portao(P);
    this.maquinas = []; for (const it of this.map.itens) this[it.tipo]?.(it, this.lugar(it));
    this.bau();
  }
  lugar(it) { const g = new THREE.Group(); g.position.copy(it.parede); g.rotation.y = it.giro; this.g.add(g); it.grupo = g; return g; }
  tela(w, h, px, desenha, brilho = 0) { // placa com desenho; `brilho` acende sozinha
    const t = canvasTexture(px, Math.round((px * h) / w), desenha, false), m = brilho ? new THREE.MeshBasicMaterial({ map: t, color: cor3('#fff', brilho), transparent: true }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, transparent: true }); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  }

  // ── Janelas ──
  tabuas() {
    const J = this.map.janelas, N = Z.tabuas, R = rng(77), M = new Molde(); M.cx('madeira', 1, 1, 1, 0, 0, 0, '#a08a70', 0.02); { const g = M.p.madeira[0], P = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < P.count; i++) u.setXY(i, 0.006 + (P.getY(i) + 0.5) * 0.08, P.getX(i) * 1.3 + P.getZ(i) * 0.02); } // veio ao longo da tábua
    this.inst = new THREE.InstancedMesh(mergeGeometries(M.p.madeira), material('madeira', '-repetida'), J.length * N); this.inst.customDepthMaterial = SOMBRA_REPETIDA; this.inst.castShadow = this.inst.receiveShadow = true; this.inst.frustumCulled = false; this.g.add(this.inst); this.tb = [];
    J.forEach((j, a) => { j.k = a; for (let i = 0; i < N; i++) { const lado = R() - 0.5; this.tb.push({ j, i, k: 1, quer: 1, y: 1.08 + i * 0.245 + (R() - 0.5) * 0.05, rz: (R() - 0.5) * 0.24 + (i === 3 ? 0.42 : 0), l: 2 + R() * 0.2, h: 0.17 + R() * 0.04, dx: lado * 0.12, gx: (R() - 0.5) * 5, gz: (R() - 0.5) * 3, prof: 1.03 + (i % 2) * 0.035 }); } });
    this.tb.forEach((b, n) => this.poeTabua(b, n)); this.ordem = [0, 5, 2, 4, 1, 3];
  }
  poeTabua(b, n) { // k: 1 pregada, 0 fora do lugar
    const { j } = b, k = b.k, s = 1 - k; Q.setFromEuler(EU.set(b.gx * s * (b.quer ? 0.3 : 1), Math.atan2(j.n.x, j.n.z), b.rz + b.gz * s, 'YXZ'));
    const tx = j.n.z * b.dx, tz = -j.n.x * b.dx, d = b.prof + s * (b.quer ? 0.5 : -1.1), y = b.y - (b.quer ? s * 0.5 : s * s * 1.1); P3.set(j.c.x + j.n.x * d + tx, Math.max(0.06, y), j.c.z + j.n.z * d + tz);
    const e = k <= 0.001 ? 0 : b.quer ? Math.min(1, k * 2) : Math.min(1, k * 3); this.inst.setMatrixAt(n, M4.compose(P3, Q, S3.set(b.l * e, b.h * e, 0.035 * e))); this.inst.instanceMatrix.needsUpdate = true;
  }

  // ── Portões de enrolar ──
  portao(P) {
    const b = P.caixa, ex = P.eixo === 'x', larg = ex ? b.max.z - b.min.z : b.max.x - b.min.x, fundo = ex ? b.max.x - b.min.x : b.max.z - b.min.z, H = 3, g = new THREE.Group(); g.position.copy(P.pos).setY(0); g.rotation.y = ex ? Math.PI / 2 : 0; this.g.add(g); P.folhas = [];
    const M = new Molde(); M.cx('chapa', larg + 0.1, 0.55, fundo + 0.24, 0, H + 0.25, 0, '#59615f', 0.03); for (const s of [-1, 1]) for (const e of [-1, 1]) M.cx('liso', 0.16, H, 0.2, s * (larg / 2 - 0.06), H / 2, e * (fundo / 2 - 0.02), '#b8902e', 0.02); M.fecha(g);
    for (const e of [-1, 1]) {
      const f = new THREE.Group(); f.position.set(0, H, e * (fundo / 2 - 0.05)); f.rotation.y = e > 0 ? 0 : Math.PI; g.add(f); const m = new Molde(); for (let y = 0; y < H - 0.02; y += 0.2) m.cx('chapa', larg - 0.12, 0.185, 0.07, 0, -y - 0.1, 0, ['#8a3a26', '#94402a'][Math.round(y / 0.2) % 2], 0.03); m.cx('liso', larg - 0.12, 0.09, 0.11, 0, -H + 0.05, 0, '#2b2f2f'); m.fecha(f);
      const p = this.tela(1.5, 0.62, 512, (x, w, h) => { x.fillStyle = '#d9a62b'; x.fillRect(0, 0, w, h); x.save(); x.beginPath(); x.rect(0, 0, w, 34); x.rect(0, h - 34, w, 34); x.clip(); x.fillStyle = '#1b1a18'; for (let i = -2; i < 16; i++) { x.beginPath(); x.moveTo(i * 44, 0); x.lineTo(i * 44 + 22, 0); x.lineTo(i * 44 + 22 - 212, h); x.lineTo(i * 44 - 212, h); x.fill(); } x.restore(); x.fillStyle = '#1b1a18'; x.textAlign = 'center'; x.textBaseline = 'middle'; ajusta(x, reais(P.preco), w - 60, 118); x.fillText(reais(P.preco), w / 2, h / 2 + 6); speckle(x, w, h, 5000, 0.25, 4, 3); });
      p.position.set(0, -1.35, 0.045); f.add(p); P.folhas.push(f);
    }
  }

  // ── Compras de parede ──
  arma(it, g) {
    const gun = buildGun(it.id, true), b = gun.userData.box, c = b.getCenter(new THREE.Vector3()), l = b.max.z - b.min.z, e = Math.min(1.45 / l, 1.75), r = new THREE.Group(), longe = buildGun(it.id, true, { longe: true }); gun.position.copy(c).negate(); longe.position.copy(gun.position); r.add(gun, longe); (this.expostas ??= []).push([it.parede, gun, longe]); r.rotation.y = -Math.PI / 2; r.scale.setScalar(e); r.position.set(0, 1.56, 0.1); g.add(r);
    this.cartaz(g, WEAPONS[it.id].name, reais(it.preco), (l * e) / 2);
    for (const s of [-1, 1]) { const M = new Molde(); M.cx('liso', 0.03, 0.03, 0.1, s * l * e * 0.24, 1.5, 0.05, '#20201f', 0.004); M.fecha(g); }
  }
  granada(it, g) {
    const M = new Molde(); M.cx('madeira', 1.3, 0.5, 0.06, 0, 1.55, 0.04, '#6d553a'); for (const x of [-0.45, -0.15, 0.15, 0.45]) { M.por('liso', new THREE.SphereGeometry(0.075, 18, 14).scale(1, 1.25, 1).translate(x, 1.5, 0.14), '#46552f'); M.cl('liso', 0.028, 0.03, 0.05, x, 1.61, 0.14, '#8b8f90'); M.cx('liso', 0.018, 0.12, 0.012, x + 0.035, 1.57, 0.2, '#8b8f90', 0.004, -0.2); M.cx('liso', 0.17, 0.025, 0.1, x, 1.43, 0.1, '#2c2a27'); } M.fecha(g);
    this.cartaz(g, 'Granadas', reais(it.preco), 0.6);
  }
  cartaz(g, nome, preco, meia) { // riscado de giz na parede
    const p = this.tela(2, 1.3, 1024, (x, w, h) => {
      x.strokeStyle = 'rgba(238,236,224,.8)'; x.lineJoin = 'round'; const r = rng(nome.length * 7 + 3), m = Math.min(0.94, (meia + 0.14)) * 512; x.fillStyle = 'rgba(236,226,200,.42)'; x.fillRect(512 - m, 60, m * 2, 330); for (let k = 0; k < 4; k++) { x.lineWidth = 3 + r() * 3; x.beginPath(); const j = () => (r() - 0.5) * 12; x.moveTo(512 - m + j(), 60 + j()); x.lineTo(512 + m + j(), 60 + j()); x.lineTo(512 + m + j(), 390 + j()); x.lineTo(512 - m + j(), 390 + j()); x.closePath(); x.stroke(); }
      x.fillStyle = 'rgba(240,238,228,.92)'; x.textAlign = 'center'; x.textBaseline = 'middle'; ajusta(x, nome, 700, 92, 800); x.fillText(nome, 512, 468); ajusta(x, preco, 500, 104); x.fillText(preco, 512, 580); x.globalCompositeOperation = 'destination-out'; speckle(x, w, h, 9000, 0.7, 5, 5);
    }); p.material.polygonOffset = true; p.material.polygonOffsetFactor = -2; p.material.emissive = new THREE.Color('#ffffff'); p.material.emissiveMap = p.material.map; p.material.emissiveIntensity = 0.3; p.position.set(0, 1.35, 0.025); g.add(p);
  }

  // ── Máquinas ── acesas só depois do gerador (menos o coco)
  luzDe(c, ligada = false) { const m = new THREE.MeshBasicMaterial({ vertexColors: true, color: ligada ? 0xffffff : 0x050505 }); if (!ligada) this.maquinas.push([m, c]); return m; }
  letreiro(g, t, tam, x, y, z, c, ligada) { const l = largura(t, tam), m = new THREE.MeshBasicMaterial({ color: cor3(c, ligada ? 2.4 : 0.06) }); if (!ligada) this.maquinas.push([m, cor3(c, 2.4)]); const o = new THREE.Mesh(letras(t, { tam, prof: 0.03, chanfro: 0.003, alinha: 'c' }), m); o.position.set(x, y, z); g.add(o); return l; }
  gerador(it, g) {
    const M = new Molde(), A = '#a8812a'; M.cx('liso', 2.2, 0.16, 1, 0, 0.08, 0.55, '#25282a', 0.02); M.cx('chapa', 1.35, 0.95, 0.86, -0.36, 0.66, 0.55, A, 0.05); for (let i = 0; i < 9; i++) M.cx('liso', 0.045, 0.52, 0.02, -0.86 + i * 0.1, 0.7, 0.985, '#17191a', 0.004); M.cl('liso', 0.32, 0.32, 0.5, 0.62, 0.62, 0.55, '#434a4c', 'x', 28); M.cx('liso', 0.46, 0.2, 0.7, 0.62, 0.24, 0.55, '#30363a'); M.cl('liso', 0.06, 0.06, 1.3, -0.8, 1.7, 0.3, '#3a3231'); M.cl('liso', 0.09, 0.09, 0.4, -0.8, 1.6, 0.3, '#2a2423'); M.cx('chapa', 0.5, 0.62, 0.2, 0.7, 1.22, 0.16, '#5c6668', 0.02); M.cl('liso', 0.03, 0.03, 0.9, 0.7, 1.95, 0.08, '#161616'); for (const x of [0.58, 0.82]) M.cl('liso', 0.065, 0.065, 0.02, x, 1.38, 0.265, '#d9d4c4', 'z'); M.fecha(g);
    this.volante = new THREE.Group(); this.volante.position.set(0.92, 0.62, 0.55); g.add(this.volante); const V = new Molde(); V.cl('liso', 0.27, 0.27, 0.05, 0, 0, 0, '#6e2f22', 'x', 28); for (let i = 0; i < 4; i++) { const a = i * 0.785; V.cx('liso', 0.06, 0.46, 0.05, 0.012, 0, 0, '#c9ccc9', 0.01, a); } V.fecha(this.volante);
    this.alavanca = new THREE.Group(); this.alavanca.position.set(0.7, 1.12, 0.27); this.alavanca.rotation.x = -0.75; g.add(this.alavanca); const L = new Molde(); L.cl('liso', 0.018, 0.018, 0.32, 0, 0.16, 0, '#c8c8c4'); L.por('liso', new THREE.SphereGeometry(0.045, 16, 12).translate(0, 0.33, 0), '#c4261a'); L.fecha(this.alavanca);
    this.lampada = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: cor3('#ff2a12', 5) })); this.lampada.position.set(0.7, 1.6, 0.2); g.add(this.lampada); this.hl = this.brilho('#ff3a1a', 0.8); this.hl.scale.setScalar(1.1); this.hl.position.copy(this.lampada.position).setZ(0.35); g.add(this.hl);
    const p = this.tela(0.9, 0.3, 512, (x, w, h) => { x.fillStyle = '#16181a'; x.fillRect(0, 0, w, h); x.fillStyle = '#f0c13a'; x.textAlign = 'center'; x.textBaseline = 'middle'; ajusta(x, 'GERADOR', w - 40, 110); x.fillText('GERADOR', w / 2, h / 2 + 4); speckle(x, w, h, 3000, 0.25, 3, 3); }); p.position.set(-0.36, 1.03, 0.983); g.add(p); this.gera = it;
  }
  forja(it, g) {
    const M = new Molde(), C = '#3d4347'; M.cx('liso', 2.4, 0.14, 1.15, 0, 0.07, 0.6, '#1d2022', 0.02); for (const s of [-1, 1]) { M.cx('chapa', 0.62, 1.9, 0.82, s * 0.86, 1.05, 0.44, '#7c2d1c', 0.05); M.cx('liso', 0.09, 1.9, 0.09, s * 1.14, 1.05, 0.86, '#c49a35', 0.02); M.cl('liso', 0.1, 0.1, 1.3, s * 0.86, 2.6, 0.32, '#2c2e30'); for (let i = 0; i < 5; i++) M.cx('liso', 0.4, 0.05, 0.02, s * 0.86, 0.5 + i * 0.12, 0.86, '#191a1b', 0.004); }
    M.cx('liso', 1.14, 0.75, 0.8, 0, 0.5, 0.42, C, 0.03); M.cx('liso', 1.2, 0.5, 0.78, 0, 1.85, 0.42, C, 0.05); M.cx('liso', 1.1, 0.9, 0.2, 0, 1.3, 0.12, '#1a1412'); M.cx('liso', 1.02, 0.06, 0.56, 0, 0.93, 0.82, '#7d8488', 0.02); M.cl('liso', 0.13, 0.17, 0.32, 0, 1.6, 0.5, '#8d9498', 'y', 24); M.fecha(g);
    const F = new Molde(); F.cx('fogo', 0.98, 0.52, 0.03, 0, 1.26, 0.235, cor3('#ff5a14', 3)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) F.cx('fogo', 0.07, 0.07, 0.03, s * (0.72 + 0.14 * i), 1.62, 0.86, cor3(['#ff3a14', '#ffb02a', '#ffe28a'][i], 3)); this.fogo = this.luzDe('#fff'); F.fecha(g, { fogo: this.fogo }); this.letreiro(g, 'Forja', 0.3, 0, 2.18, 0.72, '#ff8a2a');
    const S = new Molde(); S.cx('liso', 1.2, 0.05, 0.06, 0, 2.14, 0.7, '#24282a'); S.fecha(g); this.prato = new THREE.Group(); this.prato.position.set(0, 1.12, 0.86); g.add(this.prato); this.hf = this.brilho('#ff7a24', 0); this.hf.scale.setScalar(2.6); this.hf.position.set(0, 1.25, 0.7); g.add(this.hf); this.martelo = new THREE.Group(); this.martelo.position.set(0, 1.44, 0.72); g.add(this.martelo); const H = new Molde(); H.cl('liso', 0.15, 0.11, 0.16, 0, 0, 0, '#aeb4b6', 'y', 24); H.cl('liso', 0.045, 0.045, 0.36, 0, 0.24, 0, '#6a7074'); H.fecha(this.martelo); this.forj = it;
  }
  bebida(it, g) {
    const B = BEBIDAS[it.id], M = new Molde(), sempre = !!B.semLuz, esc = `#${new THREE.Color(B.cor).multiplyScalar(0.5).getHexString()}`; M.cx('liso', 1.08, 2.05, 0.74, 0, 1.06, 0.39, B.cor, 0.07); M.cx('liso', 1.12, 0.12, 0.78, 0, 0.06, 0.4, '#1b1c1e', 0.02); M.cx('liso', 0.92, 0.26, 0.05, 0, 0.36, 0.75, '#121314', 0.02); M.cx('liso', 0.13, 0.34, 0.04, 0.42, 1.02, 0.77, '#c9ccc9', 0.01); M.cx('liso', 0.012, 0.07, 0.01, 0.42, 1.1, 0.795, '#101010', 0.002); for (const s of [-1, 1]) M.cx('liso', 0.045, 1.9, 0.05, s * 0.52, 1.1, 0.765, '#d5d8d6', 0.015); M.fecha(g);
    const p = this.tela(0.8, 1.32, 512, (x, w, h) => {
      const G = x.createLinearGradient(0, 0, 0, h); G.addColorStop(0, B.cor); G.addColorStop(1, esc); x.fillStyle = G; x.fillRect(0, 0, w, h); x.save(); x.translate(w / 2, h * 0.62); x.fillStyle = 'rgba(255,255,255,.13)'; for (let i = 0; i < 18; i++) { x.rotate(0.349); x.beginPath(); x.moveTo(0, 0); x.lineTo(-46, -900); x.lineTo(46, -900); x.fill(); } x.restore();
      DESENHO[it.id](x, w, h); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.55)'; B.nome.replace(' ', '\n').split('\n').forEach((q, i) => { ajusta(x, q.toUpperCase(), w - 50, 104); x.lineWidth = 16; const y = 86 + i * 92; x.strokeText(q.toUpperCase(), w / 2, y); x.fillText(q.toUpperCase(), w / 2, y); });
      x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, h - 78, w, 78); x.fillStyle = '#fff'; x.font = `800 50px ${FONTE}`; x.fillText(reais(B.preco), w / 2, h - 36);
    }, sempre ? 0.62 : 0.1); p.position.set(-0.05, 1.24, 0.772); g.add(p); if (!sempre) this.maquinas.push([p.material, cor3('#fff', 0.62)]);
    const h = this.brilho(B.cor, sempre ? 0.2 : 0); h.scale.set(3.4, 4, 1); h.position.set(0, 1.25, 0.1); g.add(h); (this.haloB ??= []).push([h, sempre]);
  }

  // ── Caixa Surpresa ── uma por vez; nos outros pontos fica um engradado coberto
  caixa(it, g) {
    const M = new Molde(); M.cx('madeira', 1.7, 0.12, 0.82, 0, 0.06, 0.41, '#7a6244'); M.fecha(g); const L = (it.lona = new THREE.Group()); g.add(L); const K = new Molde(); K.cx('madeira', 1.4, 0.58, 0.64, 0, 0.42, 0.4, '#6b5236'); K.cx('liso', 1.5, 0.2, 0.74, 0, 0.72, 0.4, '#4d5348', 0.07, 0.03, 0, 0.02); K.fecha(L);
  }
  bau() {
    const g = (this.cx = new THREE.Group()), M = new Molde(), T = (a, b) => ['#8a6236', '#93693b'][(a + b) % 2]; this.g.add(g); for (let j = 0; j < 3; j++) { M.cx('madeira', 1.6, 0.2, 0.05, 0, 0.23 + j * 0.205, 0.755, T(j, 0), 0.01); M.cx('madeira', 1.6, 0.2, 0.05, 0, 0.23 + j * 0.205, 0.045, T(j, 1), 0.01); for (const s of [-1, 1]) M.cx('madeira', 0.05, 0.2, 0.7, s * 0.78, 0.23 + j * 0.205, 0.4, T(j, 1), 0.01); } M.cx('liso', 1.5, 0.03, 0.66, 0, 0.16, 0.4, '#0b1418'); for (const x of [-0.79, 0, 0.79]) M.cx('liso', 0.07, 0.62, 0.03, x, 0.44, 0.79, '#b98f35', 0.008); M.fecha(g);
    const q = this.tela(1.35, 0.5, 512, (x, w, h) => { x.fillStyle = '#7fe6ff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 180px ${FONTE}`; for (const a of [0.17, 0.5, 0.83]) x.fillText('?', w * a, h / 2 + 8); }, 1.7); q.position.set(0, 0.44, 0.784); g.add(q);
    this.tampa = new THREE.Group(); this.tampa.position.set(0, 0.76, 0.04); g.add(this.tampa); const L = new Molde(); L.cx('madeira', 1.68, 0.09, 0.76, 0, 0.045, 0.38, '#9a7040', 0.02); for (const x of [-0.79, 0, 0.79]) L.cx('liso', 0.075, 0.1, 0.78, x, 0.05, 0.38, '#b98f35', 0.01); L.fecha(this.tampa);
    this.hc = this.brilho('#58d8ff', 0); this.hc.scale.set(2.8, 2, 1); this.hc.position.set(0, 0.95, 0.06); g.add(this.hc);
    const cg = new THREE.CylinderGeometry(0.42, 0.3, 26, 20, 1, true).translate(0, 13, 0), cc = new Float32Array(cg.attributes.position.count * 3); for (let i = 0; i < cc.length / 3; i++) cc.fill(cg.attributes.position.getY(i) > 13 ? 0 : 0.42, i * 3, i * 3 + 3); cg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); this.feixe = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, color: cor3('#3fb8ff', 0.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: 2, forceSinglePass: true, fog: false })); // luz somada não tem frente nem fundo: numa passada só, o three não troca de programa duas vezes por quadro
     this.feixe.position.set(0, 0.8, 0.4); g.add(this.feixe);
    this.mostra = new THREE.Group(); this.mostra.position.set(0, 1.0, 0.42); g.add(this.mostra); this.modelos = {}; for (const id of ['trovao', 'brisa', 'falcao', 'marreta', 'arpao', 'boca', 'raio', 'vento', 'cochicho', 'marimbondo', 'sombra', 'lince', 'agulha', 'tranco', 'muralha']) this.modelos[id] = this.expoe(id, this.mostra, 0.95);
    // O patinho: quando aparece, devolve o dinheiro e leva a caixa embora
    const D = new Molde(), Y = '#ffd21f'; D.por('liso', new THREE.SphereGeometry(0.17, 24, 18).scale(1.25, 0.82, 1).translate(0, 0.14, 0), Y); D.por('liso', new THREE.SphereGeometry(0.115, 22, 16).translate(0.13, 0.33, 0), Y); D.por('liso', new THREE.ConeGeometry(0.07, 0.13, 14).rotateZ(1.35).translate(-0.235, 0.21, 0), Y); D.por('liso', new THREE.SphereGeometry(0.05, 14, 10).scale(1.3, 0.42, 1).translate(0.25, 0.315, 0), '#ff7a1c'); for (const s of [-1, 1]) { D.por('liso', new THREE.SphereGeometry(0.019, 10, 8).translate(0.205, 0.365, s * 0.055), '#101010'); D.por('liso', new THREE.SphereGeometry(0.1, 14, 10).scale(1.1, 0.7, 0.4).translate(-0.02, 0.17, s * 0.155), '#f2bd10'); } this.pato = new THREE.Group(); D.fecha(this.pato); this.pato.rotation.y = -Math.PI / 2; this.pato.scale.setScalar(1.5); this.pato.visible = false; const pg = (this.patoG = new THREE.Group()); pg.position.set(0, 0.9, 0.42); pg.add(this.pato); g.add(pg);
  }
  expoe(id, pai, tam, look) { const k = buildGun(id, false, look), b = k.userData.box, c = b.getCenter(new THREE.Vector3()), r = new THREE.Group(); k.position.copy(c).negate(); r.add(k); r.rotation.y = -Math.PI / 2; r.scale.setScalar(Math.min(1.7, tam / (b.max.z - b.min.z))); r.visible = false; pai.add(r); return r; }
  poeCaixa(local) { if (this.localCx === local) return; if (this.localCx) this.localCx.lona.visible = true; this.localCx = local; local.lona.visible = false; this.cx.position.copy(local.parede); this.cx.rotation.y = local.giro; }

  // ── Itens que caem ──
  item(it) {
    const g = new THREE.Group(), m = (this.matItem ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, emissive: 0x3c4a08, emissiveIntensity: 0.55 })), M = new Molde(), A = '#ffe14a', B = '#c9f04b'; const L = (t, k) => { for (const v of [0, Math.PI]) M.por('i', letras(t, { tam: k, prof: 0.05, chanfro: 0.01, alinha: 'c' }).clone().translate(0, -k / 2, 0).rotateY(v), B); }; // lê-se dos dois lados
    if (it.tipo === 'dobro') L('2X', 0.36);
    if (it.tipo === 'municao') { M.cx('i', 0.46, 0.27, 0.24, 0, -0.06, 0, '#6d8a24'); for (let i = 0; i < 5; i++) { M.cl('i', 0.032, 0.032, 0.2, -0.16 + i * 0.08, 0.13, 0, A); M.cl('i', 0.032, 0.006, 0.09, -0.16 + i * 0.08, 0.27, 0, '#ff9a3a'); } }
    if (it.tipo === 'subita') { M.por('i', new THREE.SphereGeometry(0.2, 22, 16).scale(0.92, 1, 1).translate(0, 0.07, 0), '#fff2c0'); M.cx('i', 0.2, 0.14, 0.2, 0, -0.13, 0.04, '#fff2c0', 0.03); for (const s of [-1, 1]) M.por('i', new THREE.SphereGeometry(0.058, 14, 10).translate(s * 0.078, 0.05, 0.165), '#1a1c05'); for (let i = -1; i < 2; i++) M.cx('i', 0.012, 0.09, 0.02, i * 0.05, -0.16, 0.14, '#1a1c05', 0.002); }
    if (it.tipo === 'bomba') { M.por('i', new THREE.SphereGeometry(0.16, 22, 16).scale(1, 1.5, 1), '#8fae2a'); for (let i = 0; i < 4; i++) M.cx('i', 0.02, 0.2, 0.17, Math.sin(i * 1.571) * 0.1, 0.27, Math.cos(i * 1.571) * 0.1, A, 0.004, 0, i * 1.571); M.cl('i', 0.05, 0.05, 0.12, 0, 0.24, 0, B); }
    if (it.tipo === 'carpinteiro') { M.cx('i', 0.055, 0.52, 0.055, 0, -0.05, 0, '#d99b4a', 0.015, 0, 0, 0.5); M.cx('i', 0.3, 0.12, 0.12, -0.12, 0.2, 0, '#e8f0d0', 0.02, 0, 0, 0.5); }
    M.fecha(g, { i: m }); const h = this.brilho('#a8ff2a', 0.3); h.scale.setScalar(1.7); h.position.y = 0.05; const r = new THREE.Group(); r.position.copy(it.pos).setY(0.95); r.add(g, h); r.userData = { g, h }; this.g.add(r); this.itens.set(it, r);
  }

  // ── Sons ──
  toca(p, f, alcance = 30) { const s = p ? this.at(p, alcance) : { gain: 1, pan: 0 }; f(s.gain, s.pan); }
  compra() { const a = this.audio; a.burst({ freq: 3200, type: 'bandpass', q: 6, gain: 0.25, dur: 0.05 }); a.tone({ freq: 1320, dur: 0.09, gain: 0.18, type: 'triangle' }); a.tone({ freq: 1980, dur: 0.22, gain: 0.2, type: 'triangle', delay: 0.08 }); }

  evento(tipo, ...a) {
    const A = this.audio;
    if (tipo === 'z-tabua') { const [J, d, quieto] = a, n = J.tabuas - (d > 0 ? 1 : 0), i = this.ordem[n], k = J.k * Z.tabuas + i, b = this.tb[k]; b.quer = d > 0 ? 1 : 0; b.k = d > 0 ? 0.001 : 1; b.mexe = true; if (!quieto) this.toca(J.c, (g, p) => { if (d > 0) for (const t of [0, 0.12]) { A.burst({ freq: 900, type: 'bandpass', q: 2, gain: 0.7 * g, dur: 0.07, pan: p, delay: t + 0.1 }); A.tone({ freq: 210, to: 130, dur: 0.07, gain: 0.4 * g, pan: p, delay: t + 0.1 }); } else { A.burst({ freq: 1500, type: 'bandpass', q: 1.2, gain: 0.9 * g, dur: 0.16, pan: p }); A.burst({ freq: 420, gain: 0.7 * g, dur: 0.2, pan: p, delay: 0.03 }); A.burst({ freq: 700, gain: 0.35 * g, dur: 0.1, pan: p, delay: 0.42 }); } }, 34); if (d < 0) this.puff(V.copy(J.c).addScaledVector(J.n, 1).setY(b.y), 0xb79a6c, 0.7, 0.6, 0.3, 0.5); }
    if (tipo === 'z-porta') { const [P] = a; this.compra(); this.anima.push([1.5, (k) => { for (const f of P.folhas) { f.scale.y = Math.max(0.03, 1 - smoothstep(0, 1, k) * 0.98); f.children.at(-1).visible = k < 0.1; } }]); for (let i = 0; i < 16; i++) A.burst({ freq: 1900 + Math.random() * 700, type: 'bandpass', q: 3, gain: 0.32, dur: 0.05, delay: 0.1 + i * 0.075 }); A.burst({ freq: 260, gain: 0.8, dur: 0.4, delay: 1.35 }); }
    if (tipo === 'z-compra') { this.compra(); A.burst({ freq: 1500, type: 'bandpass', q: 2.5, gain: 0.3, dur: 0.06, delay: 0.2 }); }
    if (tipo === 'z-nega') { A.tone({ freq: 210, to: 160, dur: 0.16, gain: 0.25, type: 'square' }); }
    if (tipo === 'z-luz') { this.ligou = 0.001; this.anima.push([0.35, (k) => { this.alavanca.rotation.x = lerp(-0.75, 0.75, k); }]); this.lampada.material.color.copy(cor3('#3aff5a', 4)); this.hl.material.color.copy(cor3('#3aff5a', 1.6)); A.burst({ freq: 700, gain: 0.8, dur: 0.12, delay: 0.25 }); for (let i = 0; i < 9; i++) A.tone({ freq: 48 + i * 4, to: 40 + i * 5, dur: 0.22, gain: 0.5, type: 'sawtooth', delay: 0.45 + i * (0.26 - i * 0.014) }); for (const [f, t] of [[2100, 1.5], [1700, 1.9], [2600, 2.05]]) A.burst({ freq: f, type: 'bandpass', q: 9, gain: 0.35, dur: 0.12, delay: t }); if (A.ctx) { this.zumbido = A.loop(120); this.pausa(false); } }
    if (tipo === 'z-bebida') { const B = [[0, 1800, 0.05], [0.28, 3600, 0.35]]; this.compra(); for (const [t, f, d] of B) A.burst({ freq: f, type: 'bandpass', q: 1.5, gain: 0.4, dur: d, delay: 0.25 + t }); for (let i = 0; i < 4; i++) A.tone({ freq: 260 + i * 30, to: 170, dur: 0.1, gain: 0.3, delay: 0.75 + i * 0.17 }); [523, 659, 784, 1047].forEach((f, i) => A.tone({ freq: f, dur: 0.22, gain: 0.13, type: 'triangle', delay: 1.4 + i * 0.09 })); }
    if (tipo === 'z-caixa') { const [q] = a; if (q === 'abre') { this.compra(); this.sorteio = 0; [392, 494, 587, 784, 698, 587, 698, 880, 988, 1175].forEach((f, i) => A.tone({ freq: f, dur: 0.24, gain: 0.13, type: 'triangle', delay: 0.15 + i * 0.3 })); } if (q === 'pronta') { [784, 988, 1175].forEach((f, i) => A.tone({ freq: f, dur: 0.4, gain: 0.15, type: 'triangle', delay: i * 0.06 })); } if (q === 'pato') { for (const [t, f] of [[0, 760], [0.32, 720], [0.64, 800]]) { A.tone({ freq: f, to: f * 0.62, dur: 0.17, gain: 0.3, type: 'sawtooth', delay: t }); A.tone({ freq: f * 2.1, to: f * 1.3, dur: 0.15, gain: 0.1, type: 'square', delay: t }); } } if (q === 'mudou') this.toca(this.cx.position, (g, p) => A.tone({ freq: 300, to: 1400, dur: 0.8, gain: 0.3 * g, pan: p, type: 'triangle' }), 60); if (q === 'fecha') this.toca(this.cx.position, (g, p) => A.burst({ freq: 380, gain: 0.7 * g, dur: 0.14, pan: p })); }
    if (tipo === 'z-forja') { const [q] = a; if (q === 'entra') { this.compra(); for (let i = 0; i < 7; i++) { A.tone({ freq: 1150 + (i % 2) * 90, to: 900, dur: 0.35, gain: 0.26, type: 'triangle', delay: 0.6 + i * 0.4 }); A.burst({ freq: 2400, type: 'bandpass', q: 2, gain: 0.4, dur: 0.06, delay: 0.6 + i * 0.4 }); } } if (q === 'pronta') { A.burst({ freq: 5200, type: 'highpass', gain: 0.35, dur: 0.9 }); [523, 784, 1047, 1568].forEach((f, i) => A.tone({ freq: f, dur: 0.5, gain: 0.14, type: 'triangle', delay: 0.1 + i * 0.09 })); } if (q === 'sai') this.compra(); }
    if (tipo === 'z-item') { this.item(a[0]); this.toca(a[0].pos, (g, p) => [880, 1320, 1760].forEach((f, i) => A.tone({ freq: f, dur: 0.3, gain: 0.16 * g, pan: p, type: 'triangle', delay: i * 0.07 })), 45); }
    if (tipo === 'z-pega') { [660, 880, 1320, 1760].forEach((f, i) => A.tone({ freq: f, dur: 0.26, gain: 0.18, type: 'triangle', delay: i * 0.06 })); if (a[0] === 'bomba') { this.clarao?.(); A.burst({ freq: 500, gain: 1.1, dur: 1.6, delay: 0.1 }); A.tone({ freq: 90, to: 24, dur: 1.4, gain: 0.9, delay: 0.1 }); } if (a[0] === 'carpinteiro') for (let i = 0; i < 6; i++) A.burst({ freq: 900, type: 'bandpass', q: 2, gain: 0.4, dur: 0.07, delay: 0.3 + i * 0.13 }); }
    if (tipo === 'z-orbe') { const s = this.at(a[0], 70); A.tone({ freq: 900, to: 120, dur: 0.35, gain: 0.5 * s.gain, pan: s.pan, type: 'triangle' }); A.burst({ freq: 1600, gain: 0.7 * s.gain, dur: 0.3, pan: s.pan }); this.muzzle.position.copy(a[0]); this.muzzle.intensity = 30; const h = this.brilho('#c4ff4a', 1); h.position.copy(a[0]); this.addFx(h, 0.32, (k) => { h.scale.setScalar(1 + (1 - k) * 4.6); h.material.opacity = k * k; }); for (let i = 0; i < 9; i++) this.puff(V.copy(a[0]).add(V2.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.6)), i % 2 ? 0xc9f04b : 0x6fae2a, 0.9, 0.35 + Math.random() * 0.4, 1.2, 0.5); }
  }
  // O chiado do gerador para junto com o jogo
  pausa(p) { if (this.zumbido) this.zumbido.gain.value = p ? 0 : 0.0001; this.parado = p; }

  update(dt, j, alfa = 1) {
    this.t += dt; const t = this.t;
    this.anima = this.anima.filter((a) => { a[2] = (a[2] || 0) + dt; const k = Math.min(1, a[2] / a[0]); a[1](k); return k < 1; });
    this.tb.forEach((b, n) => { if (!b.mexe) return; b.k = b.quer ? Math.min(1, b.k + dt * 3.4) : Math.max(0, b.k - dt * 1.9); if (b.k === (b.quer ? 1 : 0)) b.mexe = false; this.poeTabua(b, n); });
    // Luz: antes do gerador, os postes ficam fracos e um deles falha
    if (this.ligou) this.ligou += dt; const L = this.ligou || 0, liga = !L ? 0 : L < 1.2 ? 0 : L < 2.4 ? (Math.sin(L * 47) > 0.1 ? 0.7 : 0.1) : 1; if (this.luzK !== liga) { this.luzK = liga; for (const [m, c] of this.maquinas) c.isColor ? m.color.copy(c).multiplyScalar(liga < 0.05 ? 0.04 : liga) : m.color.setScalar(liga || 0.02); for (const [h, s] of this.haloB || []) h.material.opacity = s ? 0.2 : liga * 0.2; this.hf.material.opacity = liga * 0.55; }
    this.map.luzes.forEach(([l, m], i) => { const f = i % 3 === 1 && !liga && Math.sin(t * 13 + i) * Math.sin(t * 3.1 + i * 2) > 0.55 ? 0.15 : 1, k = lerp(0.34, 1, liga) * f; l.intensity = this.lamp0[i][0] * k; m.color.copy(this.lamp0[i][1]).multiplyScalar(k); });
    if (this.volante) this.volante.rotation.x += dt * 26 * liga; if (this.zumbido && !this.parado) { const s = this.at(this.gera.pos, 22); this.zumbido.gain.value = 0.22 * s.gain * (0.8 + 0.2 * Math.sin(t * 60)); }
    // Névoa
    this.nevoa = damp(this.nevoa, j.nevoa ? 1 : 0, 0.8, dt); const F = this.map.scene.fog, N = this.nevoa; F.near = lerp(this.fog0[0], 3, N); F.far = lerp(this.fog0[1], 30, N); F.color.copy(this.fog0[2]).lerp(VERDE, N * 0.8);
    // Caixa
    const c = j.caixa; this.poeCaixa(c.local); const ab = c.estado === 'fechada' ? 0 : 1; this.abre = damp(this.abre || 0, ab, 7, dt); this.tampa.rotation.x = -this.abre * 1.85; this.hc.material.opacity = this.abre * 0.4; this.feixe.material.opacity = 0.75 + Math.sin(t * 2) * 0.15; this.feixe.visible = c.estado !== 'pato';
    let id = null; if (c.estado === 'girando') { const l = Object.keys(this.modelos), v = c.t * (9 - c.t * 1.9); id = l[Math.floor(v * 1.4) % l.length]; const n = Math.floor(v * 1.4); if (n !== this.nCx) { this.nCx = n; this.audio.burst({ freq: 2600, type: 'bandpass', q: 8, gain: 0.12, dur: 0.03 }); } } else if (c.estado === 'pronta') id = c.premio;
    for (const [k, m] of Object.entries(this.modelos)) m.visible = k === id; this.mostra.position.y = c.estado === 'girando' ? 0.8 + smoothstep(0, 2.6, c.t) * 0.55 : 1.35 - (c.estado === 'pronta' ? smoothstep(4, 10, c.t) * 0.6 : 0) + Math.sin(t * 2.4) * 0.02; this.mostra.rotation.y = Math.sin(t * 1.2) * 0.12;
    this.pato.visible = c.estado === 'pato'; if (this.pato.visible) { this.patoG.position.y = 1.05 + smoothstep(0, 0.6, c.t) * 0.45 + smoothstep(1.7, 3.2, c.t) * 9; this.patoG.rotation.y = Math.sin(c.t * 9) * 0.35 + smoothstep(1.6, 3.2, c.t) * 14; }
    // Forja
    const Fj = j.forja, fk = Fj.arma ? `${Fj.arma.id}|${Fj.estado === 'pronta' ? Fj.arma.nivel : Fj.arma.nivel - 1}` : ''; if (this.fk !== fk) { this.fk = fk; this.prato.clear(); if (fk) { const [i, n] = fk.split('|'); this.expoe(i, this.prato, 0.95, { skin: PINTURA_FORJA[+n] || 'original' }).visible = true; } }
    const bat = Fj.estado === 'forjando' && Fj.t > 0.5 ? ((Fj.t - 0.5) * 2.5) % 1 : 1; this.martelo.position.y = 1.44 + (bat < 0.16 ? 0.12 - bat * 1.9 : lerp(-0.18, 0.12, smoothstep(0.16, 0.9, bat))) - 0.02; if (bat < 0.16 && !this.bateu) { this.bateu = true; for (let i = 0; i < 5; i++) this.puff(V.set((Math.random() - 0.5) * 0.7, 1.12, 0.9).applyAxisAngle(Y1, this.forj.giro).add(this.forj.parede), i % 2 ? 0xffb24a : 0xff6a1c, 0.22, 0.4, 1.8, 0.9); } if (bat > 0.4) this.bateu = false;
    for (const [o, a, b] of this.expostas || []) { a.visible = o.distanceToSquared(j.player.pos) < 30; b.visible = !a.visible; } // a mais de 5 m basta a arma simplificada
    this.prato.position.y = Fj.estado === 'pronta' ? 1.24 + Math.sin(t * 2.2) * 0.03 : 1.08; if (this.fogo) this.fogo.color.setScalar((this.luzK || 0.02) * (0.85 + 0.15 * Math.sin(t * 9) + (Fj.estado === 'forjando' ? 0.5 : 0)));
    // Itens no chão e bolas de energia
    for (const [it, r] of this.itens) { if (it.fim || it.t <= 0) { this.g.remove(r); r.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); r.userData.h.material.dispose(); this.itens.delete(it); continue; } r.userData.g.rotation.y = t * 2.2; r.position.y = 0.95 + Math.sin(t * 2.6) * 0.06; r.visible = it.t > 7 || Math.sin(it.t * (it.t > 3 ? 9 : 18)) > -0.2; r.userData.h.material.opacity = 0.26 + Math.sin(t * 5) * 0.08; }
    const O = j.orbes; while (this.orbes.length < O.n) { const s = this.orbes[0]?.clone() || this.brilho('#c9f04b', 1); if (!this.orbes.length) { s.scale.setScalar(0.55); const n = this.brilho('#ffffff', 1); n.scale.setScalar(0.5); s.add(n); } this.g.add(s); this.orbes.push(s); } // as cópias dividem o material
    for (let i = 0; i < this.orbes.length; i++) { const s = this.orbes[i], b = O.l[i]; s.visible = i < O.n; if (!s.visible) continue; s.position.lerpVectors(b.antes, b.pos, alfa); if (Math.random() < dt * 60) this.puff(s.position, 0x9fdc3a, 0.3, 0.25, 0.2, 0.6); }
  }
  dispose() {
    this.zumbido?.para(); const F = this.map.scene.fog; F.near = this.fog0[0]; F.far = this.fog0[1]; F.color.copy(this.fog0[2]); this.map.luzes.forEach(([l, m], i) => { l.intensity = this.lamp0[i][0]; m.color.copy(this.lamp0[i][1]); });
    // Solta o que foi feito para esta partida; armas e materiais do cenário são de todos
    const deTodos = new Set(['chapa', 'liso', 'madeira', 'tijolo'].map(material)), solta = (o) => { if (o.userData.box) return; if (o.isMesh) o.geometry.dispose(); if (o.material && !deTodos.has(o.material)) { if (o.material.map !== this.halo) o.material.map?.dispose(); o.material.dispose(); } o.children.forEach(solta); };
    solta(this.g); for (const it of this.map.itens) it.grupo = null; this.halo.dispose(); this.inst.dispose(); this.g.removeFromParent();
  }
}
const Q = new THREE.Quaternion(), EU = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), M4 = new THREE.Matrix4(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), Y1 = new THREE.Vector3(0, 1, 0), VERDE = new THREE.Color('#31463a');

// Desenhos das bebidas
const copo = (x, w, h, liq, por) => { const c = w / 2, y0 = h * 0.38, y1 = h * 0.84; x.beginPath(); x.moveTo(c - 92, y0); x.lineTo(c + 92, y0); x.lineTo(c + 70, y1); x.lineTo(c - 70, y1); x.closePath(); x.fillStyle = 'rgba(255,255,255,.28)'; x.fill(); x.save(); x.clip(); x.fillStyle = liq; x.fillRect(0, lerp(y1, y0, por), w, h); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(c - 70, y0, 22, h); x.restore(); x.lineWidth = 9; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke(); return [c, y0, y1]; };
const DESENHO = {
  ferro(x, w, h) { const c = w / 2, y0 = h * 0.38, y1 = h * 0.85; x.fillStyle = '#b9c0c4'; x.beginPath(); x.roundRect(c - 88, y0, 176, y1 - y0, 26); x.fill(); x.fillStyle = '#7c1d10'; x.fillRect(c - 88, y0 + 48, 176, y1 - y0 - 96); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(c - 66, y0 + 8, 22, y1 - y0 - 16); x.fillStyle = '#fff'; x.beginPath(); const m = (y0 + y1) / 2; x.moveTo(c, m - 78); x.lineTo(c + 56, m - 54); x.lineTo(c + 50, m + 24); x.lineTo(c, m + 78); x.lineTo(c - 50, m + 24); x.lineTo(c - 56, m - 54); x.fill(); x.fillStyle = '#d8391f'; x.beginPath(); x.arc(c, m - 6, 30, 0, 7); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.arc(c, m - 6, 13, 0, 7); x.fill(); },
  mate(x, w, h) { const [c, y0] = copo(x, w, h, '#8a4a12', 0.86); x.fillStyle = 'rgba(255,255,255,.75)'; for (const [a, b, r] of [[-30, 60, 0.3], [24, 90, -0.4], [-6, 150, 0.7]]) { x.save(); x.translate(c + a, y0 + b); x.rotate(r); x.fillRect(-24, -24, 48, 48); x.restore(); } x.fillStyle = '#ffe36a'; x.beginPath(); x.arc(c + 88, y0 + 6, 48, 0, 7); x.fill(); x.lineWidth = 6; x.strokeStyle = '#fff'; x.stroke(); for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(c + 88, y0 + 6); x.lineTo(c + 88 + Math.cos(i * 1.047) * 42, y0 + 6 + Math.sin(i * 1.047) * 42); x.stroke(); } },
  cafe(x, w, h) { const c = w / 2, m = h * 0.66; for (const s of [-1, 1]) { x.save(); x.translate(c + s * 78, m + s * 14); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-74, -56); x.lineTo(74, -56); x.quadraticCurveTo(70, 66, 0, 70); x.quadraticCurveTo(-70, 66, -74, -56); x.fill(); x.fillStyle = '#3b1d0c'; x.beginPath(); x.ellipse(0, -56, 74, 20, 0, 0, 7); x.fill(); x.lineWidth = 8; x.strokeStyle = '#fff'; x.stroke(); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 10; for (const q of [-24, 22]) { x.beginPath(); x.moveTo(q, -92); x.bezierCurveTo(q - 30, -130, q + 30, -160, q, -200); x.stroke(); } x.restore(); } },
  caldo(x, w, h) { const [c, y0] = copo(x, w, h, '#a8c42a', 0.9); x.save(); x.translate(c + 40, y0 - 10); x.rotate(0.25); for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#7f9a26' : '#95b233'; x.fillRect(-20, -90 + i * 62, 40, 58); } x.restore(); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 10; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(24, h * (0.5 + i * 0.09)); x.lineTo(112 - i * 14, h * (0.5 + i * 0.09)); x.stroke(); } },
  coco(x, w, h) { const c = w / 2, m = h * 0.65; x.fillStyle = '#4b8a34'; x.beginPath(); x.ellipse(c, m, 118, 130, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.ellipse(c - 44, m - 6, 24, 84, 0.2, 0, 7); x.fill(); x.fillStyle = '#f4efe0'; x.beginPath(); x.ellipse(c, m - 108, 72, 26, 0, 0, 7); x.fill(); x.fillStyle = '#d5e6ea'; x.beginPath(); x.ellipse(c, m - 106, 46, 15, 0, 0, 7); x.fill(); x.strokeStyle = '#ff5f4a'; x.lineWidth = 18; x.beginPath(); x.moveTo(c + 8, m - 104); x.lineTo(c + 58, m - 218); x.lineTo(c + 100, m - 230); x.stroke(); },
};
