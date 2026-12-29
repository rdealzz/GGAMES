import * as THREE from 'three';
import { largura, letras } from '../../shared/letras.js';
import { canvasTexture, speckle } from '../../shared/textures.js';
import { clamp, damp, lerp } from '../../shared/util.js';
import { LEVELS } from './bot.js';
import { Operador } from './equipa.js';
import { MODES } from './game.js';
import { MAPS } from './maps.js';
import { TILT, buildGun, luva } from './models.js';
import { GLOVES, KNIVES, SKINS, art, inv } from './skins.js';
import { WEAPONS } from './weapons.js';

// ─────────────────────────────────────────────────────────────
//  LOBBY: um estúdio claro, sem cantos, com três paradas (base, partida e inventário) e uma peça em destaque em cada.
//  Embaixo fica sempre a mesma bandeja de alumínio com teclas. Cada tecla é 3D; por cima dela há um <button> de verdade,
//  invisível, para mouse, toque, teclado e leitor de tela.
// ─────────────────────────────────────────────────────────────
const TINTA = 0x1d1d1f, AZUL = 0x0071e3, FOV = 26, TECLA_AZUL = new THREE.Color(0, 0.04, 0.35);
const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const linear = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

// Placa de cantos contínuos com borda arredondada. A curva do canto é uma superelipse; com n = 2 e r = metade, vira disco.
function placa(w, h, p, r, b = 0.005, n = 2.5) {
  r = Math.min(r, w / 2, h / 2); b = Math.min(b, r * 0.9, p); const Q = 14, C = [], P = [], N = [], U = [], I = [];
  for (let q = 0; q < 4; q++) for (let i = 0; i <= Q; i++) {
    const t = (i / Q) * Math.PI / 2, a = Math.cos(t), s = Math.sin(t), x = a ** (2 / n), y = s ** (2 / n), l = Math.hypot(a ** (2 - 2 / n), s ** (2 - 2 / n)) || 1, m = [a ** (2 - 2 / n) / l, s ** (2 - 2 / n) / l], R = ([u, v]) => [[u, v], [-v, u], [-u, -v], [v, -u]][q], c = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q], d = R([x * r, y * r]);
    C.push([c[0] * (w / 2 - r) + d[0], c[1] * (h / 2 - r) + d[1], ...R(m)]);
  }
  const L = C.length, camadas = [[0, 0, 0], ...Array.from({ length: 6 }, (_, i) => { const f = (i / 5) * Math.PI / 2; return [b * (1 - Math.cos(f)), p - b + b * Math.sin(f), f]; })];
  for (const [d, z, f] of camadas) for (const [x, y, nx, ny] of C) { P.push(x - nx * d, y - ny * d, z); N.push(nx * Math.cos(f), ny * Math.cos(f), Math.sin(f)); }
  for (let k = 0; k < camadas.length - 1; k++) for (let i = 0; i < L; i++) { const a = k * L + i, c = k * L + ((i + 1) % L); I.push(a, c, a + L, c, c + L, a + L); }
  const topo = P.length / 3; P.push(0, 0, p); N.push(0, 0, 1); for (const [x, y, nx, ny] of C) { P.push(x - nx * b, y - ny * b, p); N.push(0, 0, 1); } for (let i = 0; i < L; i++) I.push(topo, topo + 1 + i, topo + 1 + ((i + 1) % L));
  for (let i = 0; i < P.length; i += 3) U.push(P[i] / w + 0.5, P[i + 1] / h + 0.5);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// Sombra macia de contato, desenhada uma vez e esticada em 9 partes
let M = null;
const mats = () => (M ??= (() => {
  const jato = canvasTexture(256, 256, (x) => { x.fillStyle = '#00a800'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 26000; i++) { x.fillStyle = `rgba(0,${Math.random() < 0.5 ? 120 : 230},0,.22)`; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); } }); jato.colorSpace = THREE.NoColorSpace; jato.repeat.set(3, 1);
  const sombra = canvasTexture(128, 128, (x) => { x.clearRect(0, 0, 128, 128); x.shadowColor = '#000'; x.shadowBlur = 26; x.shadowOffsetX = 300; x.fillStyle = '#000'; x.beginPath(); x.roundRect(28 - 300, 28, 72, 72, 16); x.fill(); }); sombra.wrapS = sombra.wrapT = THREE.ClampToEdgeWrapping;
  return {
    aluminio: new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.42, roughnessMap: jato }),
    poco: new THREE.MeshStandardMaterial({ color: 0xa9adb4, metalness: 0.6, roughness: 0.6 }),
    letra: [new THREE.MeshPhysicalMaterial({ color: 0xd4d7dc, metalness: 0.92, roughness: 0.3 }), new THREE.MeshStandardMaterial({ color: 0x8d9299, metalness: 0.95, roughness: 0.28 })],
    haste: new THREE.MeshStandardMaterial({ color: 0xb9bdc3, metalness: 1, roughness: 0.3 }),
    sombra: (a) => new THREE.MeshBasicMaterial({ map: sombra, transparent: true, opacity: a, depthWrite: false }),
  };
})());
function nove(w, h, m) { // retângulo com borda de largura fixa para a textura de sombra
  const g = new THREE.PlaneGeometry(1, 1, 3, 3), p = g.attributes.position, u = g.attributes.uv, k = [0, 0.375, 0.625, 1], X = [-w / 2 - m, -w / 2 + m, w / 2 - m, w / 2 + m], Y = [h / 2 + m, h / 2 - m, -h / 2 + m, -h / 2 - m];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { p.setXY(j * 4 + i, X[i], Y[j]); u.setXY(j * 4 + i, k[i], 1 - k[j]); } return g;
}

// ── Tecla ── sobe quando recebe foco, afunda no clique. Em grupo (`seg`), a escolhida fica alta e branca e as outras, rentes.
class Tecla {
  constructor(o) {
    Object.assign(this, { h: 0.15, tam: 0.043 }, o, { foco: 0, aperta: 0, liga: 0, ix: 0, iy: 0 }); const m = mats(); this.g = new THREE.Group(); this.tampa = new THREE.Group(); this.g.add(this.tampa);
    this.mat = new THREE.MeshPhysicalMaterial({ color: this.azul ? TECLA_AZUL : 0xf4f5f7, roughness: o.arte ? 0.24 : 0.46, clearcoat: o.arte ? 1 : 0, clearcoatRoughness: 0.1, map: o.arte || null, emissive: this.azul ? new THREE.Color(-0.03, 0.07, 0.42) : 0x000000, specularIntensity: this.azul ? 0.2 : 1 }); if (o.arte) this.mat.color.set(0xffffff);
    this.corpo = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.som = new THREE.Mesh(new THREE.BufferGeometry(), m.sombra(0.4)); this.som.position.z = 0.0012; this.g.add(this.som);
    this.corTxt = new THREE.MeshBasicMaterial({ color: this.azul ? linear(0xffffff, 1.5) : TINTA }); this.t1 = new THREE.Mesh(new THREE.BufferGeometry(), this.corTxt); this.t2 = new THREE.Mesh(new THREE.BufferGeometry(), this.azul ? new THREE.MeshBasicMaterial({ color: linear(0xcfe5ff, 1.2) }) : this.corTxt); this.tampa.add(this.corpo, this.t1, this.t2);
    if (this.disco) { this.anel = new THREE.Mesh(placa(this.w + 0.024, this.w + 0.024, 0.002, 1, 0.001, 2), new THREE.MeshBasicMaterial({ color: linear(AZUL, 1.3) })); this.anel2 = new THREE.Mesh(placa(this.w + 0.012, this.w + 0.012, 0.003, 1, 0.001, 2), new THREE.MeshBasicMaterial({ color: linear(0xffffff, 1.4) })); this.g.add(this.anel, this.anel2); }
    this.forma(this.w, this.h); this.escreve(o.texto, o.sub);
  }
  forma(w, h) { if (this.fw === w && this.fh === h) return; this.fw = this.w = w; this.fh = this.h = h; this.corpo.geometry.dispose(); this.corpo.geometry = this.disco ? placa(w, h, 0.02, w / 2, 0.006, 2) : placa(w, h, 0.02, Math.min(0.042, h * 0.3), 0.0055); this.som.geometry.dispose(); this.som.geometry = nove(w, h, this.disco ? 0.03 : 0.026); this.escreve(this.texto, this.sub); }
  escreve(t, sub) {
    this.texto = t; this.sub = sub; if (!t) return; const cabe = (s, k) => Math.min(k, (k * (this.w - 0.05)) / largura(s, k)), a = cabe(t, this.tam), b = sub ? cabe(sub, this.tam * 0.56) : 0, op = { prof: 0.0014, chanfro: 0, alinha: 'c' };
    this.t1.geometry = letras(t, { tam: a, ...op }); this.t2.visible = !!sub; if (sub) this.t2.geometry = letras(sub, { tam: b, ...op, esp: 0.02 }); const v = sub ? 0.024 : 0; this.t1.position.set(0, sub ? (b + v - a) / 2 + 0.004 : -a / 2, 0.02); this.t2.position.set(0, -(a + v + b) / 2 + 0.002, 0.02);
  }
  atualiza(dt) {
    const f = this.aceso && !this.inerte ? 1 : 0; this.foco = damp(this.foco, f, 16, dt); this.liga = damp(this.liga, this.escolhida ? 1 : 0, 13, dt); this.aperta = damp(this.aperta, this.baixo ? 1 : 0, 34, dt); this.ix = damp(this.ix, f * (this.px || 0), 12, dt); this.iy = damp(this.iy, f * (this.py || 0), 12, dt);
    const base = this.seg ? lerp(-0.017, 0, this.liga) : 0, z = base + this.foco * 0.009 * (this.seg ? 1 - this.liga : 1) - this.aperta * 0.011; this.tampa.position.z = z; this.tampa.rotation.set(-this.iy * 0.07, this.ix * 0.05, 0); this.som.material.opacity = clamp(0.16 + (z + 0.017) * 16, 0, 0.62) * (this.seg ? Math.max(this.liga, this.foco * 0.5) : 1);
    if (this.seg) this.mat.color.setHex(0xa9adb4).lerp(CLARO, Math.max(this.liga, this.foco * 0.45)); if (this.azul) this.mat.color.copy(TECLA_AZUL).multiplyScalar(1 + this.foco * 0.3); if (this.inerte !== undefined) this.corTxt.color.setHex(this.inerte ? 0x86868b : TINTA);
    if (this.anel) { const s = 0.9 + 0.1 * this.liga; this.anel.visible = this.anel2.visible = this.liga > 0.02; this.anel.scale.setScalar(s); this.anel2.scale.setScalar(s); }
  }
}
const CLARO = new THREE.Color(0xf4f5f7);

// Bandeja de alumínio com uma ou mais fileiras de teclas
class Bandeja {
  constructor(fundo = 'aluminio') { this.g = new THREE.Group(); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mats()[fundo]); this.som = new THREE.Mesh(new THREE.BufferGeometry(), mats().sombra(0.34)); this.som.position.set(0, -0.02, -0.034); this.g.add(this.som, this.mesh); this.seg = fundo === 'poco'; }
  arruma(filas) { // [[tecla, …], …], de cima para baixo
    const pad = this.seg ? 0.014 : 0.026, gap = this.seg ? 0.012 : 0.02, W = filas.map((f) => f.reduce((s, k) => s + k.w, 0) + gap * (f.length - 1)), larg = Math.max(...W), alt = filas.reduce((s, f) => s + f[0].h, 0) + gap * (filas.length - 1); let y = alt / 2;
    filas.forEach((f, j) => { let x = -W[j] / 2; for (const k of f) { k.g.position.set(x + k.w / 2, y - f[0].h / 2, 0); if (k.g.parent !== this.g) this.g.add(k.g); x += k.w + gap; } y -= f[0].h + gap; });
    this.w = larg + pad * 2; this.h = alt + pad * 2; const c = `${this.w.toFixed(3)}|${this.h.toFixed(3)}`; if (c !== this.chave) { this.chave = c; this.mesh.geometry.dispose(); this.mesh.geometry = placa(this.w, this.h, 0.03, Math.min(0.042, filas[0][0].h * 0.3) + pad, 0.006); this.mesh.position.z = -0.03; this.som.geometry.dispose(); this.som.geometry = nove(this.w, this.h, 0.09); } return this;
  }
}

const PECAS = ['falcao', 'marreta', 'arpao', 'brisa', 'vento', 'trovao', 'faca', 'luvas'];
const nome = (id) => ({ faca: 'Faca', luvas: 'Luvas' })[id] || WEAPONS[id].name;
const pintura = (id) => (id === 'luvas' ? GLOVES[inv.glove].name : SKINS[inv.skin(id)].name);
const X = { base: 0, partida: 12, arsenal: -12 };

const TOM = { telha: '#c98a6c', tijolo: '#b57760', brita: '#a39c92' }; // cor das superfícies que só têm cor na textura
export class Lobby {
  constructor(renderer) {
    this.cena = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60); this.teclas = []; this.parada = 'base'; this.olho = new THREE.Vector3(); this.alvo = new THREE.Vector3(); this.mouse = [0, 0]; this.suave = [0, 0]; this.t = 0; this.slot = 'falcao'; this.P = {};
    this.look = { exposure: 1, contrast: 1.02, saturation: 1.04, bloom: 0.03, vignette: 0, adapt: 0 };
    this.estudio(renderer); this.montaBase(); this.montaPartida(); this.montaArsenal();
    this.op = new Operador(); this.vitrine = inv.vitrine; this.op.empunha(this.vitrine); this.cena.add(this.op.root);
  }
  estudio(renderer) {
    const c = this.cena;
    // Fundo infinito: claro no centro, cinza-azulado nas bordas
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { asp: (this.asp = { value: 1 }) }, vertexShader: 'varying vec2 u;void main(){u=position.xy;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: 'varying vec2 u;uniform float asp;void main(){vec2 p=vec2(u.x*min(asp,1.6)*.62,u.y-.12);float d=dot(p,p);vec3 c=mix(vec3(1.5),vec3(.62,.65,.7),smoothstep(0.,1.5,d));c*=mix(.86,1.,smoothstep(-1.,-.1,u.y));gl_FragColor=vec4(c,1.);}' })); f.frustumCulled = false; f.renderOrder = -10; c.add(f);
    // Reflexos: caixa de luz no teto, duas faixas nas laterais e bandeiras escuras que desenham a borda do metal
    const s = new THREE.Scene(), p = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: linear(0xffffff, k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(12, 24, 16), new THREE.MeshBasicMaterial({ color: linear(0xeef1f6, 0.62), side: 1 }))); p(7, 4, 0, 7, 2, 4.2); p(1.4, 6, -7, 1.5, 2.5, 4.6); p(1.2, 6, 7, 2, -1, 3.4); p(2.4, 7, -6, 0, -4, 0.05); p(2.4, 7, 6.4, 0, 4, 0.08); p(9, 3, 0, -6, 0, 0.75);
    const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(s, 0.025); c.environment = this.env.texture; c.environmentIntensity = 0.8; pm.dispose();
    const L = (this.sol = new THREE.DirectionalLight(0xfff6ea, 2.5)); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -2.1, right: 2.1, top: 2.1, bottom: -2.1, near: 0.5, far: 14 }); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.012; L.shadow.radius = 9; c.add(L, L.target);
    this.contra = new THREE.DirectionalLight(0xdfeaff, 1.6); c.add(this.contra, this.contra.target);
    const chao = (this.chao = new THREE.Mesh(new THREE.PlaneGeometry(60, 20).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 }))); chao.receiveShadow = true; c.add(chao); this.parede = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.22 })); this.parede.position.set(X.arsenal, 1.4, -0.11); this.parede.receiveShadow = true; c.add(this.parede);
    this.contato = new THREE.Mesh(nove(0.5, 0.36, 0.3).rotateX(-Math.PI / 2), mats().sombra(0.5)); this.contato.position.y = 0.004; c.add(this.contato);
  }
  tecla(parada, o, faz) { const k = new Tecla(o); k.parada = parada; k.faz = faz; this.teclas.push(k); return k; }
  grande(t) { const m = new THREE.Mesh(new THREE.BufferGeometry(), mats().letra); m.userData.diz = (s) => { if (m.userData.s === s) return; m.userData.s = s; m.geometry = letras(s, { tam: 1, prof: 0.16, chanfro: 0.014, alinha: 'c', curva: 10, esp: -0.012, linha: 1.3 }); m.userData.l = largura(s, 1, -0.012); this.w && this.ajeita(); }; if (t) m.userData.diz(t); this.cena.add(m); return m; }

  montaBase() {
    this.tit = [this.grande('Última'), this.grande('Rodada')]; const T = (o, f) => this.tecla('base', o, f);
    this.kJogar = T({ w: 0.62, texto: 'Jogar', sub: ' ', azul: true, tam: 0.047 }, () => this.on.jogar()); this.kPartida = T({ w: 0.34, texto: 'Partida' }, () => this.vai('partida')); this.kInv = T({ w: 0.42, texto: 'Inventário' }, () => this.vai('arsenal')); this.kAj = T({ w: 0.34, texto: 'Ajustes' }, () => this.on.ajustes()); this.kSair = T({ w: 0.24, texto: 'Sair', rotulo: 'Sair para a biblioteca' }, () => this.on.sair());
    this.bBase = new Bandeja(); this.cena.add(this.bBase.g);
  }
  montaPartida() {
    this.maquete = new THREE.Group(); this.maquete.position.set(X.partida, 0.03, 0); this.cena.add(this.maquete); this.nomeMapa = this.grande(); this.nomeMapa.castShadow = true;
    const G = (obj, w, rot, f) => { const b = new Bandeja('poco'); this.cena.add(b.g); const L = Object.entries(obj).map(([id, q]) => Object.assign(this.tecla('partida', { w, h: 0.12, tam: 0.036, seg: true, texto: q.name, rotulo: rot + q.name }, () => f(id)), { id })); b.arruma([L]); return [b, L]; };
    [this.bModo, this.kModo] = G(MODES, 0.3, 'Modo ', (k) => this.on.modo(k)); [this.bMapa, this.kMapa] = G(MAPS, 0.25, 'Mapa ', (k) => this.on.mapa(k)); [this.bNivel, this.kNivel] = G(LEVELS, 0.23, 'Bots: ', (k) => this.on.nivel(k));
    this.bAcao = new Bandeja(); this.cena.add(this.bAcao.g); this.kVolta1 = this.tecla('partida', { w: 0.32, texto: 'Voltar' }, () => this.vai('base')); this.kJogar2 = this.tecla('partida', { w: 0.62, texto: 'Jogar', azul: true, tam: 0.052 }, () => this.on.jogar()); this.bAcao.arruma([[this.kVolta1, this.kJogar2]]);
  }
  // A maquete usa a geometria do próprio mapa, reduzida, com cara de modelo de arquiteto
  poeMapa(map) {
    const G = this.maquete; G.clear(); this.sobe = 0; const m = (this.matMaq ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })), k = (this.kMaq = Math.min(2.3 / (map.w2 * 2 + 3), 1.5 / (map.d2 * 2 + 3)));
    map.scene.updateMatrixWorld(true); const s = new THREE.Vector3(); map.scene.traverse((o) => { if (!o.isMesh || o.userData.fundo || !o.geometry.attributes.color || o.material.transparent || o.material.isMeshBasicMaterial || o.material.isShaderMaterial) return; o.geometry.computeBoundingBox(); if (o.geometry.boundingBox.getSize(s).x > map.w2 * 4) return; const tom = TOM[o.name] || (o.name.startsWith('piso_') ? '#d3cdc2' : ''), q = new THREE.Mesh(o.geometry, tom ? ((this.matTom ??= {})[tom] ??= new THREE.MeshStandardMaterial({ color: tom, vertexColors: true, roughness: 0.8 })) : m); q.matrixAutoUpdate = false; q.matrix.copy(o.matrixWorld); q.castShadow = q.receiveShadow = true; G.add(q); });
    const p = new THREE.Mesh(placa(map.w2 * 2 + 3, map.d2 * 2 + 3, 1, 3.4, 0.4).rotateX(-Math.PI / 2).translate(0, -1.02, 0), (this.matBase ??= new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.55 }))); p.receiveShadow = p.castShadow = true; G.add(p); G.scale.setScalar(k);
    this.matAB ??= new THREE.MeshBasicMaterial({ color: linear(AZUL, 1.2) }); for (const t in map.sites) { const l = new THREE.Mesh(letras(t, { tam: 4.4, prof: 0.9, chanfro: 0.08, alinha: 'c' }), this.matAB); l.position.set(map.sites[t].x, 5.6, map.sites[t].z + 0.5); l.rotation.x = -0.3; l.castShadow = true; G.add(l); }
  }
  montaArsenal() {
    this.peg = PECAS.map((id) => { const p = { id, p: new THREE.Group(), o: 0 }; this.cena.add(p.p); return p; }); for (const p of this.peg) this.pendura(p);
    this.vit = new THREE.Group(); this.cena.add(this.vit); this.nomeArma = this.grande(nome(this.slot));
    const T = (o, f) => this.tecla('arsenal', o, f); this.kVolta = T({ w: 0.32, texto: 'Voltar' }, () => (this.aberta ? this.fecha() : this.vai('base'))); this.kLeva = T({ w: 0.52, texto: 'Levar para o lobby', tam: 0.038 }, () => { if (this.kLeva.inerte) return; inv.set('vitrine', this.slot); this.vitrine = this.slot; this.op.empunha(this.slot); this.marca(); this.on.som('troca'); });
    this.bInv = new Bandeja(); this.bCor = new Bandeja(); this.bFaca = new Bandeja('poco'); this.cena.add(this.bInv.g, this.bCor.g, this.bFaca.g);
    this.kFaca = Object.entries(KNIVES).map(([k, s]) => Object.assign(T({ w: 0.26, h: 0.12, tam: 0.036, seg: true, texto: s.name, rotulo: 'Modelo ' + s.name }, () => this.pinta('knife', k)), { modelo: k })); this.bFaca.arruma([this.kFaca]);
    this.kCor = []; for (const p of this.peg) this.teclas.push((p.k = { parada: 'arsenal', peg: p, faz: () => this.abre(p.id) }));
  }
  // Peça centrada, de perfil, com o cano para a direita
  exposta(id) {
    const g = new THREE.Group();
    if (id === 'luvas') {
      const { geo, mat } = luva(), P = geo.attributes.position, d = new THREE.Vector3(), q = new THREE.Vector3(); let n = 0; for (let i = 0; i < P.count; i += 3) { q.fromBufferAttribute(P, i); if (q.length() > 0.2) { d.add(q.normalize()); n++; } } d.normalize();
      const I = geo.index?.array, fim = 0.185, J = []; const longe = (i) => q.fromBufferAttribute(P, i).dot(d) > fim; for (let i = 0; i < (I ? I.length : P.count); i += 3) { const a = I ? [I[i], I[i + 1], I[i + 2]] : [i, i + 1, i + 2]; if (!a.some(longe)) J.push(...a); } const corte = (geo.userData.corte ??= geo.clone()); corte.setIndex(J); corte.clearGroups();
      for (const s of [-1, 1]) { const h = new THREE.Group(), m = new THREE.Mesh(corte, mat); m.castShadow = true; m.quaternion.setFromUnitVectors(d, new THREE.Vector3(0, -1, 0)); h.add(m); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.05, 32).translate(0, -fim - 0.012, 0), mats().haste); st.castShadow = true; h.add(st); h.scale.x = s; h.position.set(s * 0.085, 0.07, 0); h.rotation.y = s * 0.5; g.add(h); }
      return { g, w: 0.34, a: 0.54 };
    }
    const o = buildGun(id, true, { skin: inv.skin(id), knife: inv.knife }), b = o.userData.box, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); o.position.copy(c).negate(); if (id !== 'faca') { g.add(o); return { g, w: s.z, a: s.y }; }
    const q = new THREE.Group(); q.add(o); q.rotation.x = -TILT + Math.PI / 2 - 0.02; g.add(q); return { g, w: 0.3, a: 0.09 };
  }
  pendura(p) { p.p.clear(); const e = this.exposta(p.id); p.h = e.g; p.h.rotation.y = p.id === 'luvas' ? 0 : -Math.PI / 2; p.w = e.w; p.a = e.a; p.p.add(p.h); }
  marca() { const l = this.vitrine === this.slot; this.kLeva.inerte = l; this.kLeva.escreve(l ? 'Está no lobby' : 'Levar para o lobby'); this.kLeva.rotulo = this.kLeva.texto; for (const p of this.peg) p.k.rotulo = `${nome(p.id)}, pintura ${pintura(p.id)}`; }
  abre(id) { this.slot = id; this.aberta = true; this.ry = 0.35; this.rx = 0.08; this.zoom = 1; this.pop = 1; this.ocioso = 9; this.montaCores(); this.refaz(); this.marca(); this.ajeita(); this.on.som('anda'); this.on.mudou(true); }
  fecha() { this.aberta = false; this.limpaCores(); this.vit.clear(); this.pendura(this.peg.find((p) => p.id === this.slot)); this.marca(); this.ajeita(); this.on.mudou(true); }
  refaz() { this.vit.clear(); const e = this.exposta(this.slot); this.tamV = Math.max(e.w, e.a * 1.7); this.vit.add(e.g); this.nomeArma.userData.diz(this.slot === 'faca' ? KNIVES[inv.knife].name : nome(this.slot)); }
  limpaCores() { for (const k of this.kCor) { k.g.removeFromParent(); k.el?.remove(); this.teclas.splice(this.teclas.indexOf(k), 1); } this.kCor = []; }
  montaCores() { this.limpaCores(); const luvas = this.slot === 'luvas'; this.kCor = Object.entries(luvas ? GLOVES : SKINS).map(([k, s]) => Object.assign(this.tecla('arsenal', { w: 0.125, h: 0.125, disco: true, arte: luvas ? luvaTex(k) : miniatura(k), rotulo: 'Pintura ' + s.name }, () => this.pinta(luvas ? 'glove' : this.slot, k)), { cor: k })); this.escolhas(); }
  pinta(campo, k) { inv.set(campo, k); this.pop = 1; this.refaz(); this.escolhas(); this.on.pintou(); if (this.vitrine === this.slot || campo === 'glove') this.op.empunha(this.vitrine); }
  escolhas() { const a = this.slot === 'luvas' ? inv.glove : inv.skin(this.slot); for (const k of this.kCor) k.escolhida = k.cor === a; for (const k of this.kFaca) k.escolhida = k.modelo === inv.knife; this.on?.mudou(); }
  get resumo() { if (!this.aberta) return null; const w = WEAPONS[this.slot]; return [pintura(this.slot), this.slot === 'luvas' ? 'Aparecem nas suas mãos durante a partida' : this.slot === 'faca' ? `${w.dmg} de dano por golpe` : `${w.dmg} de dano, ${w.mag} tiros no pente`]; }

  vai(p) { if (this.aberta) { this.aberta = false; this.limpaCores(); this.vit.clear(); for (const q of this.peg) this.pendura(q); } this.parada = p; this.ajeita(); this.on.mudou(true); this.on.som('anda'); }
  estado({ mapa, modo, nivel }) {
    // Cada modo só mostra os mapas que servem para ele
    const M = this.kMapa.filter((k) => { k.fora = !!MAPS[k.id].horda !== (modo === 'zumbis'); k.g.visible = !k.fora; return !k.fora; }); this.bMapa.arruma([M]); if (this.w) this.ajeita();
    for (const [L, v] of [[this.kMapa, mapa], [this.kModo, modo], [this.kNivel, nivel]]) for (const k of L) k.escolhida = k.id === v; this.nomeMapa.userData.diz(MAPS[mapa].name);
    const s = `${MODES[modo].name} em ${MAPS[mapa].name}`; if (this.kJogar.sub !== s) this.kJogar.escreve('Jogar', s); this.kJogar.rotulo = `Jogar: ${s}, ${modo === 'zumbis' ? 'dificuldade' : 'bots no'} ${LEVELS[nivel].name.toLowerCase()}`;
  }

  // ── Botões de verdade em cima das teclas ──
  liga(caixa, on, acoes) { this.on = acoes; this.caixa = caixa; this.ouvir = on; this.marca(); on(window, 'pointermove', (e) => { if (e.pointerType !== 'touch') this.mouse = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1]; }); }
  botao(k) {
    const b = (k.el = document.createElement('button')), on = this.ouvir; b.className = 'l-tecla' + (k.peg ? ' l-peca' : k.disco ? ' l-disco' : ''); b.type = 'button'; if (k.peg) b.innerHTML = '<b></b><span></span>'; const acende = (v) => { if (v && !k.aceso) this.on.som('passa'); k.aceso = v; };
    on(b, 'pointerenter', (e) => { if (e.pointerType !== 'touch') acende(true); }); on(b, 'pointerleave', () => { k.aceso = document.activeElement === b && b.matches(':focus-visible'); k.baixo = false; }); on(b, 'focus', () => { if (b.matches(':focus-visible')) acende(true); }); on(b, 'blur', () => { k.aceso = k.baixo = false; });
    on(b, 'pointermove', (e) => { const r = b.getBoundingClientRect(); k.px = ((e.clientX - r.left) / r.width) * 2 - 1; k.py = 1 - ((e.clientY - r.top) / r.height) * 2; }); on(b, 'pointerdown', () => { k.baixo = true; }); on(b, 'pointerup', () => { k.baixo = false; });
    on(b, 'click', () => { k.baixo = true; setTimeout(() => (k.baixo = false), 90); this.on.som('clique'); k.faz(); }); this.caixa.append(b); return b;
  }
  mostra(k) { if (this.travado || k.fora || k.parada !== this.parada) return false; if (k.peg) return !this.aberta; if (k === this.kLeva) return !!this.aberta && this.slot !== 'luvas'; if (k.modelo) return !!this.aberta && this.slot === 'faca'; return true; }
  projeta(w, h) {
    for (const k of this.teclas) {
      if (!this.mostra(k)) { if (k.el && !k.el.hidden) { k.el.hidden = true; k.aceso = k.baixo = false; } continue; }
      const el = k.el || this.botao(k), R = k.rotulo || k.texto; el.hidden = false; if (el.ariaLabel !== R) { el.ariaLabel = R; if (k.peg) { el.children[0].textContent = nome(k.peg.id); el.children[1].textContent = pintura(k.peg.id); } } if (k.escolhida !== undefined) el.ariaPressed = !!k.escolhida; if (k.inerte !== undefined) el.ariaDisabled = !!k.inerte;
      const a = k.peg ? [this.cel[0] / 2, this.cel[1] / 2] : [k.w / 2, k.h / 2], m = k.peg ? k.peg.lugar : k.g.matrixWorld; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { v.set(x * a[0], y * a[1], k.peg ? 0 : 0.015).applyMatrix4(m).project(this.cam); const p = (v.x * 0.5 + 0.5) * w, q = (0.5 - v.y * 0.5) * h; x0 = Math.min(x0, p); x1 = Math.max(x1, p); y0 = Math.min(y0, q); y1 = Math.max(y1, q); }
      Object.assign(el.style, { transform: `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px)`, width: (x1 - x0).toFixed(1) + 'px', height: (y1 - y0).toFixed(1) + 'px' });
    }
  }
  gira(dx, dy) { this.ry += dx * 0.009; this.rx = clamp(this.rx + dy * 0.007, -1.1, 1.1); this.ocioso = 0; }

  // ── Enquadramento ── tudo é colocado em relação à tela, então vale para qualquer proporção
  frente(par, nx, ny, d, o, { larg = 1, alt = 1, tomba = 0.34 } = {}) { // põe a bandeja `o` no ponto (nx, ny) da tela, a `d` metros da câmera
    const c = this.guia; c.position.set(...par[0]); c.lookAt(par[1][0], par[1][1], par[1][2]); const H = Math.tan((FOV * Math.PI) / 360) * d, s = Math.min((larg * 2 * H * this.a) / o.w, (alt * 2 * H) / o.h); v.set(nx * H * this.a, ny * H, -d); o.g.position.copy(c.localToWorld(v)); o.g.quaternion.copy(c.quaternion).multiply(q0.setFromAxisAngle(EIXO, -tomba)); o.g.scale.setScalar(s); return o;
  }
  ajeita(w = this.w || 1280, h = this.h || 720) {
    this.w = w; this.h = h; const a = (this.a = w / h), em = (this.empe = a < 0.95), P = this.P, tg = Math.tan((FOV * Math.PI) / 360); this.asp.value = a; this.guia ??= new THREE.PerspectiveCamera(); this.guia.updateMatrixWorld();
    // Base: o operador no centro, o nome atrás
    const d = em ? 5.6 : clamp(6.5 / a, 3.62, 4.9); P.base = em ? [[0, 1.42, d], [0, 1.2, 0]] : [[0, 1.4, d], [0, 1.23, 0]]; this.op?.root.position.set(0, 0, 0); const fundo = d + 1.5, meia = tg * fundo * a;
    if (em) this.tit.forEach((t, i) => { const s = Math.min(0.62, (meia * 1.62) / t.userData.l); t.scale.setScalar(s); t.position.set(0, 2.3 - i * 0.74 * (s / 0.62), -1.5); }); else { const L = Math.max(...this.tit.map((t) => t.userData.l)), s = Math.min(0.8, (meia * 0.93 - 0.31) / L); this.tit.forEach((t, i) => { t.scale.setScalar(s); t.position.set((i ? 1 : -1) * (0.31 + (L * s) / 2), 1.36, -1.5); }); }
    this.kJogar.forma(em ? 0.8 : 0.62, em ? 0.17 : 0.15); for (const [k, l, p] of [[this.kPartida, 0.34, 0.39], [this.kInv, 0.42, 0.39], [this.kAj, 0.34, 0.39], [this.kSair, 0.24, 0.39]]) k.forma(em ? p : l, 0.15);
    this.bBase.arruma(em ? [[this.kJogar], [this.kPartida, this.kInv], [this.kAj, this.kSair]] : [[this.kSair, this.kPartida, this.kJogar, this.kInv, this.kAj]]); this.frente(P.base, 0, em ? -0.68 : -0.8, 2, this.bBase, { larg: em ? 0.86 : 0.7, alt: em ? 0.3 : 0.175 });
    // Partida: a maquete como produto
    const dm = em ? clamp(5 / a, 5.6, 12) : clamp(8 / a, 4.4, 6.4), par = (P.partida = [[X.partida, dm * 0.62, dm * 0.86], [X.partida, 0, em ? 0.115 * dm : 0.09]]); { const l = this.nomeMapa.userData.l || 3, s = Math.min(0.5, 2.3 / l); this.nomeMapa.scale.setScalar(s); this.nomeMapa.position.set(X.partida, 0, -1.12); }
    if (em) { [this.bModo, this.bMapa, this.bNivel].forEach((b, i) => this.frente(par, 0, -0.24 - i * 0.15, 2, b, { larg: 0.88, alt: 0.066, tomba: 0.1 })); this.frente(par, 0, -0.76, 2, this.bAcao, { larg: 0.86, alt: 0.1 }); } else { const B = [this.bModo, this.bMapa, this.bNivel], vao = 0.05, W = B.reduce((s, b) => s + b.w, 0) + vao * 2, H = tg * 2, s = Math.min((0.74 * 2 * H * a) / W, (0.095 * 2 * H) / B[0].h); let x = -W / 2; for (const b of B) { this.frente(par, ((x + b.w / 2) * s) / (H * a), -0.54, 2, b, { tomba: 0.2 }); b.g.scale.setScalar(s); x += b.w + vao; } this.frente(par, 0, -0.8, 2, this.bAcao, { larg: 0.6, alt: 0.15 }); }
    // Inventário: linha de produtos na parede; aberta, a peça vem para a frente
    const col = em ? 2 : 4, lin = 8 / col, cw = 0.76, ch = em ? 0.62 : 0.62, da = Math.max((col * cw) / (2 * tg * a * 0.92), (lin * ch) / (2 * tg * (em ? 0.74 : 0.72))), Y = 1.4; P.lista = [[X.arsenal, Y - (em ? 0.18 : 0.14) * da * tg * 1.0, da], [X.arsenal, Y - (em ? 0.18 : 0.14) * da * tg, 0]]; P.peca = [[X.arsenal, 1.5, em ? 4.6 : 3.7], [X.arsenal, em ? 1.3 : 1.26, 0]]; P.arsenal = this.aberta ? P.peca : P.lista; this.cel = [cw * 0.94, ch * 0.96];
    this.peg.forEach((p, i) => { p.p.position.set(X.arsenal + ((i % col) - (col - 1) / 2) * cw, Y + ((lin - 1) / 2 - Math.floor(i / col)) * ch + 0.07, 0); p.e = Math.min((cw * 0.84) / p.w, (ch * 0.52) / p.a, 1.5); p.lugar = new THREE.Matrix4().makeTranslation(p.p.position.x, p.p.position.y - 0.07, 0); });
    if (this.aberta) { const m = tg * (P.peca[0][2] + 1.1) * a, l = this.nomeArma.userData.l, s = Math.min(0.58, (m * 1.8) / l); this.nomeArma.scale.setScalar(s); this.nomeArma.position.set(X.arsenal, em ? 1.98 : 1.56, -1.1); this.vit.position.set(X.arsenal, em ? 1.62 : 1.45, 0); const faca = this.slot === 'faca'; this.bInv.arruma([this.slot === 'luvas' ? [this.kVolta] : [this.kVolta, this.kLeva]]); this.frente(P.peca, 0, em ? -0.865 : -0.81, 2, this.bInv, { larg: em ? 0.86 : 0.6, alt: em ? 0.085 : 0.13 }); const n = this.kCor.length, m2 = em && n > 7 ? 6 : n; this.bCor.arruma(Array.from({ length: Math.ceil(n / m2) }, (_, i) => this.kCor.slice(i * m2, i * m2 + m2))); this.frente(P.peca, 0, em ? -0.63 : -0.54, 2, this.bCor, { larg: em ? 0.9 : 0.76, alt: em ? 0.17 : 0.125, tomba: 0.2 }); this.frente(P.peca, 0, em ? -0.42 : -0.335, 2, this.bFaca, { larg: em ? 0.9 : 0.6, alt: em ? 0.085 : 0.068, tomba: 0.15 }); this.fichaY = em ? (faca ? 0.33 : 0.3) : faca ? 0.39 : 0.35; } else { this.bInv.arruma([[this.kVolta]]); this.frente(P.lista, 0, em ? -0.88 : -0.82, 2, this.bInv, { larg: 0.5, alt: em ? 0.08 : 0.125 }); }
    this.bCor.g.visible = !!this.aberta; this.bFaca.g.visible = !!this.aberta && this.slot === 'faca'; this.kLeva.g.visible = !!this.aberta && this.slot !== 'luvas'; this.caixa?.parentElement.style.setProperty('--ficha', `${(this.fichaY || 0.3) * 100}%`); if (calmo.matches) this.corte = true;
  }
  update(dt, w, h) {
    this.t += dt; if (w !== this.w || h !== this.h) { this.ajeita(w, h); this.corte = true; } const [E, A] = this.P[this.parada], k = this.corte ? 1 : 1 - Math.exp(-4.2 * dt), q = calmo.matches ? 0 : 1; this.corte = false;
    this.suave[0] = damp(this.suave[0], this.mouse[0], 4, dt); this.suave[1] = damp(this.suave[1], this.mouse[1], 4, dt); this.olho.lerp(v.set(...E), k); this.alvo.lerp(v.set(...A), k); this.cam.position.set(this.olho.x + this.suave[0] * 0.09 * q, this.olho.y - this.suave[1] * 0.05 * q, this.olho.z); this.cam.lookAt(this.alvo); if (this.cam.aspect !== w / h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); } this.cam.updateMatrixWorld();
    const x = X[this.parada], y = this.parada === 'arsenal' ? 1.35 : this.parada === 'base' ? 0.95 : 0; this.sol.position.set(x - 2.6, y + (this.parada === 'base' ? 2.5 : 4.4), 4.2); this.sol.target.position.set(x, y, 0); this.contra.position.set(x + 3.4, y + 2.6, -3.2); this.contra.target.position.set(x, y, 0);
    const o = this.op.root; o.visible = Math.abs(this.olho.x) < 5; this.contato.visible = o.visible; if (o.visible) { o.rotation.y = -0.12; this.op.posa(dt, [this.suave[0] * 0.55 + 0.06, this.suave[1] * 0.16 - 0.03]); }
    for (const p of this.peg) { p.o = damp(p.o, p.k.aceso && !this.aberta ? 1 : 0, 9, dt); p.s = damp(p.s ?? 1, this.aberta ? 0 : 1, 10, dt); p.p.visible = p.s > 0.02; p.p.position.z = p.o * 0.12; p.p.scale.setScalar(p.e * Math.max(0.01, p.s) * (1 + p.o * 0.06)); p.p.rotation.set(p.o * -0.06 + this.suave[1] * 0.05 * q, this.suave[0] * 0.12 * q - p.o * 0.22, 0); }
    this.nomeArma.visible = this.vit.visible = !!this.aberta; this.parede.visible = !this.aberta; this.chao.visible = this.parada !== 'arsenal';
    if (this.aberta) { this.ocioso += dt; if (!this.arrasta && this.ocioso > 2.5) { this.ry = damp(this.ry, 0.16 + Math.sin(this.t * 0.5) * 0.4 * q, 1.5, dt); this.rx = damp(this.rx, 0.1, 2, dt); } this.pop = damp(this.pop, 0, 7, dt); this.vit.rotation.set(this.rx, (this.slot === 'luvas' ? 0 : -Math.PI / 2) + this.ry + this.pop * 0.9 * q, 0); this.vit.scale.setScalar(Math.min(((this.empe ? 1.62 : 1.7) * Math.min(1, this.a * (this.empe ? 1.25 : 1))) / this.tamV, 2.6) * this.zoom * (1 - this.pop * 0.14)); }
    if (this.sobe !== undefined) { this.sobe = damp(this.sobe, 1, 5, dt); this.maquete.scale.set(this.kMaq, this.kMaq * Math.max(0.02, this.sobe), this.kMaq); }
    for (const t of this.teclas) if (t.g) t.atualiza(dt); this.cena.updateMatrixWorld(); this.projeta(w, h);
  }
  dispose() { this.env.dispose(); this.op.dispose(); }
}
const v = new THREE.Vector3(), q0 = new THREE.Quaternion(), EIXO = new THREE.Vector3(1, 0, 0), mini = {};
function miniatura(id) { return (mini[id] ??= canvasTexture(160, 160, (x) => { if (id !== 'original') { x.drawImage(art(id), 600, 180, 640, 640, 0, 0, 160, 160); return; } const g = x.createLinearGradient(0, 0, 160, 160); g.addColorStop(0, '#74787d'); g.addColorStop(1, '#2b2e32'); x.fillStyle = g; x.fillRect(0, 0, 160, 160); speckle(x, 160, 160, 1500, 0.08, 2, 2); }, false)); }
function luvaTex(k) { const c = GLOVES[k].c; return (mini['l' + k] ??= canvasTexture(160, 160, (x) => { x.fillStyle = c[0]; x.fillRect(0, 0, 160, 160); x.fillStyle = c[1]; x.beginPath(); x.moveTo(160, 0); x.lineTo(160, 160); x.lineTo(0, 160); x.fill(); }, false)); }
