import * as THREE from 'three';
import { noBlur } from '../../assets/malha.js';
import { FORMAS } from './formas.js';

// ─────────────────────────────────────────────────────────────
//  RETROVISORES: moldura e vidro lisos por cima da carcaça, e o reflexo de verdade em primeira pessoa.
//  A rua atrás é desenhada uma vez, em imagem pequena, e cada vidro mostra a parte dela que reflete.
// ─────────────────────────────────────────────────────────────
const { cos, sin, abs, sign, PI, max, min } = Math, sst = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Motos: mesmos números de tools/motos_formas.mjs. e = centro, h = meia largura, altura e fundo
const MOTO = {
  arraia: { e: [0.315, 1.09, 0.56] }, ferrao: { e: [0.335, 1.075, 0.56], h: [0.078, 0.04, 0.024] }, lagosta: { e: [0.33, 1.1, 0.55], h: [0.085, 0.032, 0.022] },
  moreia: { e: [0.32, 1.1, 0.53], h: [0.08, 0.034, 0.022] }, costeira: { e: [0.31, 1.29, 0.22], h: [0.062, 0.05, 0.02], giro: [0, 0.1, 0.35], frente: true },
};
const uR = { tR: { value: null }, uVP: { value: new THREE.Matrix4() } };
let mVidro = null, vivos = {}, mAro = null, alvo = null; const feitos = new Map(); // vidros já feitos, por medida
const cam = new THREE.PerspectiveCamera(42, 3.2, 0.3, 260), O = new THREE.Vector3(), I = new THREE.Vector3(), Q = new THREE.Vector3(), M4 = new THREE.Matrix4();

// Vidro comum: só reflete o céu e o entorno
const comum = () => (mVidro ||= noBlur(new THREE.MeshStandardMaterial({ color: 0xccd4d8, roughness: 0.04, metalness: 1 })));
// Vidro de quem joga: um material por lado, porque cada um aponta para um canto
function vivo(lado) {
  if (vivos[lado]) return vivos[lado]; const m = (vivos[lado] = noBlur(new THREE.MeshStandardMaterial({ color: 0xccd4d8, roughness: 0.04, metalness: 1 }))), u = (m.userData.u = { ...uR, uN: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uLiga: { value: 0 } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D tR;uniform mat4 uVP;uniform vec3 uN,uC;uniform float uLiga;')
      .replace('#include <opaque_fragment>', `if(uLiga>.5){ vec3 n=normalize(uN+(vW-uC)*1.4),r=reflect(normalize(vW-cameraPosition),n); vec4 q=uVP*vec4(r,0.); if(q.w>0.){ vec2 p=clamp(q.xy/q.w*.5+.5,.003,.997); outgoingLight=texture2D(tR,p).rgb*vec3(.84,.88,.9); } }
      #include <opaque_fragment>`);
  }; return m;
}
const aro = () => (mAro ||= noBlur(new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.08 })));

/** Contorno f(ângulo) → [x, y] vira vidro plano (olhando para −z) e um friso redondo em volta */
function par(f, bisel, n = 56) {
  const m = 8, gp = [], gi = [], vp = [0, 0, 0], vi = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2, [x, y] = f(a), [x1, y1] = f(a + 0.02), l = Math.hypot(x1 - x, y1 - y) || 1, nx = (y1 - y) / l, ny = -(x1 - x) / l; vp.push(x - nx * bisel * 0.4, y - ny * bisel * 0.4, 0); vi.push(0, 1 + i, 1 + ((i + 1) % n));
    for (let j = 0; j < m; j++) { const b = (j / m) * PI * 2, c = cos(b) * bisel, d = sin(b) * bisel; gp.push(x + nx * c, y + ny * c, d); const p = i * m + j, q = ((i + 1) % n) * m + j, r = i * m + ((j + 1) % m), s = ((i + 1) % n) * m + ((j + 1) % m); gi.push(p, r, q, q, r, s); }
  }
  // a ordem dos cantos muda com o lado: quem manda é a normal
  const faz = (P, X, fora) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(X); g.computeVertexNormals(); if (!fora(g)) { for (let i = 0; i < X.length; i += 3) [X[i], X[i + 1]] = [X[i + 1], X[i]]; g.setIndex(X); g.computeVertexNormals(); } return g; };
  return [faz(vp, vi, (g) => g.attributes.normal.getZ(0) < 0), faz(gp, gi, (g) => { const N = g.attributes.normal; return N.getZ(2) * gp[8] > 0; })];
}
const sup = (hw, hh, e) => (a) => [sign(cos(a)) * abs(cos(a)) ** e * hw, sign(sin(a)) * abs(sin(a)) ** e * (typeof hh === 'function' ? hh(cos(a)) : hh)];

export class Espelhos {
  /** pai: peça do veículo onde os vidros ficam presos */
  constructor(id, pai, { interno } = {}) {
    this.raiz = new THREE.Group(); pai.add(this.raiz); this.vidros = []; this._l = false; const D = interno || MOTO[id], c = FORMAS[id];
    if (interno) return void this.poe(sup(D.w, D.h, 0.32), 0.0035, D.p, D.giro, 0);
    if (D) { const [w, h, d] = D.h || [0.082, 0.036, 0.022], g = D.giro || [-0.1, 0.22, 0.14]; for (const s of [1, -1]) this.poe(sup(w * 0.955, h * 0.93, 0.62), 0.0042, [s * D.e[0], D.e[1], D.e[2]], [g[0], s * g[1], s * g[2]], s, -d - 0.004); return; }
    if (!c) return; const [z, y, x] = c.esp || [0.62, 1.02, 0.93], redondo = c.espTipo === 'redondo', T = c.espTipo === 'picape' && c.espT;
    for (const s of [1, -1]) if (T) this.poe(sup(T[0] - 0.004, T[1] - 0.004, 0.3), 0.008, [s * x, y, z - 0.052], [0, 0, 0], s); else if (redondo) this.poe(sup(0.111, 0.0625, 1), 0.007, [s * x, y, z - 0.047], [0, 0, 0], s); else this.poe(sup(0.133, (k) => 0.0535 * (1 - 0.32 * sst(-0.2, 1, k * s)), 0.8), 0.0072, [s * x, y + 0.002, z - 0.053], [0, s * Math.atan(0.02 / 0.13), 0], s);
  }
  // Liga o reflexo de verdade (só no veículo de quem joga, em primeira pessoa)
  get liga() { return this._l; }
  set liga(v) { if (this._l === v) return; this._l = v; for (const [m, lado] of this.vidros) m.material = v ? vivo(lado) : comum(); }
  poe(f, bisel, p, giro, lado, fundo = 0) {
    const chave = [f(0.4), f(1.2), f(2), bisel].join(); if (!feitos.has(chave)) feitos.set(chave, par(f, bisel)); const [v, a] = feitos.get(chave), G = new THREE.Group(), m = new THREE.Mesh(v, comum()), b = new THREE.Mesh(a, aro()); G.position.set(...p); G.rotation.set(...giro); m.position.z = b.position.z = fundo; m.position.z -= 0.001; G.add(m, b); this.raiz.add(G); b.receiveShadow = true; this.vidros.push([m, lado]);
    // Cada vidro é regulado para quem dirige: o centro dele aponta para a rua atrás
    m.onBeforeRender = (r, s, c, g, mat) => { const u = mat.userData.u; if (!u) return; const liga = this.liga && c.isPerspectiveCamera && uR.tR.value ? 1 : 0; u.uLiga.value = liga; if (liga) { m.getWorldPosition(O); I.copy(O).sub(c.position).normalize(); Q.set(lado * 0.13, lado ? -0.07 : -0.03, -1).normalize().transformDirection(this.base); u.uN.value.copy(Q).sub(I).normalize(); u.uC.value.copy(O); } };
  }
  dispose() { this.raiz.removeFromParent(); }
}

/** Desenha a vista de trás. `base` é o veículo; `some` são os objetos que não aparecem no espelho */
export function verAtras(r, cena, base, alto, some) {
  if (!alvo) { alvo = new THREE.WebGLRenderTarget(640, 200, { type: THREE.HalfFloatType, samples: 2 }); uR.tR.value = alvo.texture; }
  cam.position.set(0, alto, -0.9).applyMatrix4(base.matrixWorld); M4.extractRotation(base.matrixWorld); O.set(0, -0.05, -1).applyMatrix4(M4).add(cam.position); cam.up.set(0, 1, 0).applyMatrix4(M4); cam.lookAt(O); cam.updateMatrixWorld(); uR.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const S = r.shadowMap, a = S.autoUpdate, n = S.needsUpdate, t = r.getRenderTarget(), c = r.autoClear, v = some.map((o) => o.visible); S.autoUpdate = S.needsUpdate = false; r.autoClear = true; some.forEach((o) => (o.visible = false));
  try { r.setRenderTarget(alvo); r.render(cena, cam); } finally { some.forEach((o, i) => (o.visible = v[i])); S.autoUpdate = a; S.needsUpdate = n; r.setRenderTarget(t); r.autoClear = c; }
}
export function soltarEspelhos() { for (const q of feitos.values()) for (const g of q) g.dispose(); feitos.clear(); for (const k in vivos) vivos[k].dispose(); vivos = {}; mVidro?.dispose(); mAro?.dispose(); alvo?.dispose(); mVidro = mAro = alvo = uR.tR.value = null; }
