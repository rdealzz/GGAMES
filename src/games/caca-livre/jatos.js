import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadMeshes, noBlur } from '../../shared/malha.js';
import { detalhe } from '../../shared/shell.js';
import { FORMAS } from './formas.js';
import { FX, FXG } from './ceu.js';
import { pele } from './pintura.js';

const URLS = import.meta.glob('../../assets/malhas/jato-*.bin', { eager: true, query: '?url', import: 'default' });
/** Ficha dos aviões. vel: m/s no máximo com pós-combustor; giro: graus por segundo puxando; rola: graus por segundo; hp; curto e longo: mísseis */
export const JATOS = [
  { id: 'carcara', nome: 'Carcará', tipo: 'Multimissão naval', texto: 'Dois motores e cauda dupla. Vira bem em qualquer velocidade e perdoa erro.', vel: 560, acel: 1, giro: 34, rola: 190, hp: 110, curto: 44, longo: 16, alvos: 4 },
  { id: 'harpia', nome: 'Harpia', tipo: 'Interceptador de asa que varre', texto: 'Dois lugares. A asa abre para virar e fecha para correr. Leva mais míssil de longo alcance.', vel: 680, acel: 1.15, giro: 29, rola: 160, hp: 125, curto: 36, longo: 24, alvos: 6 },
  { id: 'gaviao', nome: 'Gavião', tipo: 'Delta leve', texto: 'Um motor e canards. O que mais vira no canhão, mas aguenta menos pancada.', vel: 540, acel: 1.05, giro: 40, rola: 240, hp: 90, curto: 40, longo: 12, alvos: 4 },
  { id: 'sombra', nome: 'Sombra', tipo: 'Furtivo', texto: 'O radar inimigo demora a travar em você. Bocais móveis para a manobra da cobra.', vel: 640, acel: 1.2, giro: 38, rola: 200, hp: 100, curto: 36, longo: 20, alvos: 4, furtivo: 1 },
];
export const FICHA = Object.fromEntries(JATOS.map((j) => [j.id, j]));
FICHA.abutre = { id: 'abutre', nome: 'Abutre', vel: 560, acel: 1, giro: 32, rola: 170, hp: 100 };
FICHA.baleia = { id: 'baleia', nome: 'Baleia', vel: 230, acel: 0.3, giro: 5, rola: 22, hp: 270 };

const malhas = {}; let arsenal = null;
const pronta = (g, dobra) => { // atributo mt: material e canto escuro. dobra: soma a metade espelhada
  const n = g.attributes.position.count, k = dobra ? 2 : 1, P = new Float32Array(n * 3 * k), Q = new Float32Array(n * 3 * k), T = new Float32Array(n * 2 * k), p = g.attributes.position, q = g.attributes.normal, { mat, ao } = g.userData, I = g.index.array, ix = new Uint32Array(I.length * k);
  for (let i = 0; i < n; i++) for (let s = 0; s < k; s++) { const o = i + s * n, f = s ? -1 : 1; P[o * 3] = p.getX(i) * f; P[o * 3 + 1] = p.getY(i); P[o * 3 + 2] = p.getZ(i); Q[o * 3] = q.getX(i) * f; Q[o * 3 + 1] = q.getY(i); Q[o * 3 + 2] = q.getZ(i); T[o * 2] = mat[i]; T[o * 2 + 1] = ao[i] / 255; }
  ix.set(I); if (k > 1) for (let i = 0; i < I.length; i += 3) { ix[I.length + i] = I[i] + n; ix[I.length + i + 1] = I[i + 2] + n; ix[I.length + i + 2] = I[i + 1] + n; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); r.setAttribute('mt', new THREE.BufferAttribute(T, 2)); r.setIndex(new THREE.BufferAttribute(ix, 1)); r.computeBoundingSphere(); return r;
};
const espelhada = (g) => { const r = g.clone(), p = r.attributes.position, n = r.attributes.normal, I = r.index.array; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } r.computeBoundingSphere(); return r; };

/** Bocal do motor: pétalas por fora, liso e escuro por dentro */
function bocal(b, fator = 1) {
  const n = 72, P = [], N = [], T = [], ix = [], perfil = b.reto ? [[0, 1], [0.35, 0.96], [1, 0.8], [1, 0.74], [0.4, 0.8], [0.05, 0.84]] : [[0, 1], [0.18, 1.02], [0.5, 0.95], [1, 0.76], [1.0, 0.72], [0.55, 0.86], [0.05, 0.93]]; const meio = b.reto ? 3 : 4;
  perfil.forEach(([z, r], j) => { for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, pet = j < meio ? 1 - 0.022 * Math.pow(Math.abs(Math.sin(a * 8)), 0.35) * (z > 0.1 ? 1 : 0) + 0.012 : 1; let c = Math.cos(a), s = Math.sin(a); if (b.reto) { const e = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.35); c = e(c) * 1.35; s = e(s) * 0.54 * (1 - 0.25 * z); } P.push(b.x * fator + c * r * b.r * pet, b.y + s * r * b.r * pet, b.z + z * b.comp + (b.reto && j < 5 && z === 1 ? -Math.abs(c) * 0.25 : 0)); T.push(j < meio ? 2 : 1, j < meio ? 1 : 0.45); } });
  for (let j = 0; j < perfil.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b2 = a + 1, c = a + n + 1, d = c + 1; ix.push(a, b2, c, b2, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('mt', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

export async function loadJatos(ids = Object.keys(FORMAS)) {
  await Promise.all(ids.filter((i) => !malhas[i]).map(async (id) => {
    const r = await loadMeshes(URLS[`../../assets/malhas/jato-${id}.bin`]), f = FORMAS[id], o = { fixo: null, moveis: {} }, junta = [pronta(r.corpo, true)]; if (r.miolo) o.miolo = pronta(r.miolo, true);
    const bs = f.bocal ? [[f.bocal.x, f.bocal.y, f.bocal.z], ...(f.bocal.mais || [])] : []; o.bocais = bs.flatMap(([x, y, z]) => (x ? [1, -1] : [1]).map((s) => new THREE.Vector3(x * s, y, z + f.bocal.comp)));
    for (const [x, y, z] of bs) for (const s of x ? [1, -1] : [1]) junta.push(bocal({ ...f.bocal, x, y, z }, s)); o.fixo = mergeGeometries(junta.map((g) => { const h = g.clone(); return h; })); o.fixo.computeBoundingSphere();
    for (const m of f.moveis) { const d = pronta(r[m.id], false); o.moveis[m.id] = [d, espelhada(d)]; }
    o.vidro = pronta(r.vidro, true); if (r.trem) o.trem = pronta(r.trem, true); if (r.gancho) o.gancho = pronta(r.gancho, true); o.longe = pronta(r.longe, true); malhas[id] = o;
  }));
  arsenal ??= { curto: missil(2.9, 0.065, 0.3), longo: missil(3.9, 0.09, 0.42) };
}
export function soltarJatos() { for (const id in malhas) { const o = malhas[id]; for (const g of [o.fixo, o.miolo, o.vidro, o.trem, o.gancho, o.longe, ...Object.values(o.moveis).flat()]) g?.dispose(); delete malhas[id]; } for (const k in arsenal || {}) arsenal[k].dispose(); arsenal = null; matMissil?.dispose(); matMissilMeu?.dispose(); matMissil = matMissilMeu = null; }

// ── Mísseis ──
function missil(L, r, asa) {
  const pts = [[0, 0], [0.25, -0.03], [0.6, -0.1], [0.92, -0.24], [1, -0.4], [1, -L * 0.985], [0.86, -L], [0.5, -L], [0.45, -L + 0.05]].map(([x, z]) => new THREE.Vector2(x * r, z)), g = new THREE.LatheGeometry(pts, 28); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0); // ponta em z = 0, corpo para trás
  const n = g.attributes.position, c = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const z = -n.getZ(i); n.setZ(i, z - 0); } g.computeVertexNormals();
  const cor = (g2, f) => { const p = g2.attributes.position, k = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) k.set(f(Math.abs(p.getZ(i))), i * 3); g2.setAttribute('color', new THREE.BufferAttribute(k, 3)); return g2; };
  { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getZ(i))); const I = g.index.array; g.computeVertexNormals(); const q = g.attributes.normal; let s = 0; for (let i = 0; i < p.count; i++) s += p.getX(i) * q.getX(i) + p.getY(i) * q.getY(i); if (s < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.computeVertexNormals(); } }
  cor(g, (z) => (z < 0.12 ? [0.02, 0.02, 0.025] : (z > L * 0.3 && z < L * 0.325) ? [0.55, 0.42, 0.03] : (z > L * 0.56 && z < L * 0.575) ? [0.3, 0.12, 0.05] : z > L - 0.03 ? [0.05, 0.045, 0.04] : [0.6, 0.62, 0.63])); const l = [g.toNonIndexed()];
  const aleta = (z0, z1, z2, z3, h) => { const s = new THREE.Shape([[z0, r * 0.8], [z1, r + h], [z2, r + h], [z3, r * 0.8]].map(([a, b]) => new THREE.Vector2(a, b))), e = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 1 }); e.translate(0, 0, -0.006); e.rotateY(-Math.PI / 2); return e; };
  for (let i = 0; i < 4; i++) for (const f of [aleta(L * 0.16, L * 0.22, L * 0.235, L * 0.24, asa * 0.55), aleta(L * 0.84, L * 0.94, L * 0.985, L * 0.985, asa * 0.75)]) { f.rotateZ(Math.PI / 4 + (i * Math.PI) / 2); cor(f, () => [0.42, 0.44, 0.45]); l.push(f.index ? f.toNonIndexed() : f); }
  for (const q of l) for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(k)) q.deleteAttribute(k); const f = mergeGeometries(l); f.userData.L = L; return f;
}
let matMissil = null, matMissilMeu = null; const novoMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }), mMissil = (meu) => (meu ? (matMissilMeu ??= noBlur(novoMat())) : (matMissil ??= novoMat()));
// Vidro mistura só a cor. O alfa da tela guarda a marca de quem fica fora do desfoque, e não pode mudar
export const vidroLimpo = (m) => Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
export const novoMissil = (tipo, meu = false) => new THREE.Mesh(arsenal[tipo], mMissil(meu));

// ── Fogo do pós-combustor ──
const fogoGeo = (() => { const p = []; for (let i = 0; i <= 28; i++) { const t = i / 28; p.push(new THREE.Vector2((0.9 + 0.12 * Math.sin(t * 3.14)) * Math.pow(1 - t, 0.55) + 0.001, t)); } const g = new THREE.LatheGeometry(p, 40); g.rotateX(Math.PI / 2); return g; })();
const fogoMat = () => new THREE.ShaderMaterial({ uniforms: { ...FX, k: { value: 0 }, fase: { value: Math.random() * 9 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'varying vec3 vN,vV;varying float vZ,vD;uniform float k;void main(){vZ=position.z;vec4 p=modelViewMatrix*vec4(position,1.);vD=-p.z;vV=normalize(-p.xyz);vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}',
  fragmentShader: `varying vec3 vN,vV;varying float vZ,vD;uniform float k,fase;${FXG} void main(){float v=ve(vD,.25);if(v<=0.)discard;float z=vZ,f=pow(abs(dot(normalize(vN),normalize(vV))),1.7)*smoothstep(0.,.07,z);float tr=.88+.12*sin(tempo*71.+fase+z*9.);float an=pow(.5+.5*cos(z*31.-.6),5.)*exp(-z*2.6);
    vec3 c=mix(vec3(.55,.75,2.),vec3(1.9,.62,.13),smoothstep(.0,.34,z))*exp(-z*3.1)*1.15+vec3(2.6,1.7,1.1)*an*f*f*1.3+vec3(1.6,1.1,.8)*exp(-z*11.)*f;gl_FragColor=vec4(c*f*k*tr*v*(1.-smoothstep(.4,1.,z)),0.);}` });
// Vapor que se solta por cima da asa em curva forte, e o cone ao passar da velocidade do som
const vaporMat = (cone) => new THREE.ShaderMaterial({ uniforms: { ...FX, k: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'varying vec2 vU;varying vec3 vN,vV;varying float vD;void main(){vU=uv;vec4 p=modelViewMatrix*vec4(position,1.);vD=-p.z;vV=normalize(-p.xyz);vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}',
  fragmentShader: `varying vec2 vU;varying vec3 vN,vV;varying float vD;uniform float k;${FXG} void main(){float v=ve(vD,1.2);if(v<=0.)discard;vec2 q=vec2(vU.x*.05+tempo*.19,vU.y*${cone ? '.12' : '.035'}-tempo*${cone ? '.0' : '.9'}*.05);float n=texture2D(nuvW,q).b*.6+texture2D(nuvW,q*3.1).b*.4;
    float a=${cone ? 'smoothstep(0.,.5,vU.y)*pow(1.-vU.y,1.3)*.85*(.3+.5*smoothstep(1.,.3,abs(dot(normalize(vN),normalize(vV)))))*smoothstep(0.,.35,abs(dot(normalize(vN),normalize(vV))))' : 'smoothstep(0.,.22,vU.y)*smoothstep(1.,.45,vU.y)*smoothstep(0.,.1,vU.x)*smoothstep(1.,.8,vU.x)'};a*=smoothstep(.62-k*.42,.95-k*.35,n+.1)*min(k*1.3,1.)*.8*v;gl_FragColor=vec4((ambC*.85+solC*.24)*a,a);}` });

const VID = new THREE.Vector3(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), EX = new THREE.Vector3(), Q1 = new THREE.Quaternion();
export class Jato {
  /** `meu`: avião do jogador, sempre no modelo pesado e fora do desfoque de movimento */
  constructor(id, pint, { meu = false, num, abates, cargas = true, fx = null } = {}) {
    const m = malhas[id], f = FORMAS[id]; Object.assign(this, { id, f, m, meu, fx, trem: 0, var: 0, k: 0 }); this.grupo = new THREE.Group(); this.perto = new THREE.Group(); this.grupo.add(this.perto);
    this.mat = pele(id, pint, { num, abates }); if (meu) noBlur(this.mat); this.u = this.mat.userData.u;
    const add = (g, mt = this.mat, p = this.perto) => { const o = new THREE.Mesh(g, mt); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    this.fixo = add(m.fixo); if (!meu) { this.longe = add(m.longe, this.mat, this.grupo); this.longe.castShadow = false; }
    if (m.miolo) this.miolo = add(m.miolo); this.partes = {}; for (const k in m.moveis) this.partes[k] = m.moveis[k].map((g) => { const o = add(g); o.matrixAutoUpdate = false; return o; });
    if (m.trem) { this.tremM = add(m.trem); this.tremM.visible = false; } if (m.gancho) this.ganchoM = add(m.gancho);
    this.vidroMat = new THREE.MeshPhysicalMaterial({ color: id === 'baleia' ? 0x05080a : 0x1a1408, metalness: 0.2, roughness: 0.04, transparent: true, opacity: id === 'baleia' ? 0.96 : 0.3, envMapIntensity: 1.6, side: id === 'baleia' ? THREE.FrontSide : THREE.DoubleSide, depthWrite: id === 'baleia' }); vidroLimpo(this.vidroMat);
    this.vidro = add(m.vidro, this.vidroMat); this.vidro.castShadow = false; this.vidro.renderOrder = 6;
    this.cargas = []; if (cargas) for (const [x, y, z, t] of f.cargas) for (const s of [1, -1]) { const o = novoMissil(t, meu); o.position.set(x * s, y, z - o.geometry.userData.L * 0.55); o.castShadow = true; this.perto.add(o); this.cargas.push(o); }
    // Fogo, vapor: vivem na cena de efeitos, desenhada depois das nuvens
    if (fx) {
      this.fogos = (id === 'baleia' ? [] : m.bocais).map(() => { const o = new THREE.Mesh(fogoGeo, fogoMat()); o.matrixAutoUpdate = false; o.frustumCulled = false; o.visible = false; fx.add(o); return o; });
      if (id !== 'baleia') { this.vapM = vaporMat(false); this.vapores = [1, -1].map((s) => { const o = new THREE.Mesh(this.folhaVapor(s), this.vapM); o.matrixAutoUpdate = false; o.frustumCulled = false; o.visible = false; fx.add(o); return o; });
        this.coneM = vaporMat(true); const p = []; for (let i = 0; i <= 16; i++) { const t = i / 16; p.push(new THREE.Vector2(0.9 + Math.pow(t, 0.72) * 4.6, -1.5 + t * 4.4)); } const g = new THREE.LatheGeometry(p, 56); g.rotateX(Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 8); this.cone = new THREE.Mesh(g, this.coneM); this.cone.matrixAutoUpdate = false; this.cone.frustumCulled = false; this.cone.visible = false; fx.add(this.cone); }
    }
    const asa = f.asas.find((a) => a.id === 'asa') || f.moveis.find((a) => a.id === 'varre'); this.ponta = new THREE.Vector3(asa.x + asa.est.at(-1)[0], asa.y, asa.est.at(-1)[2] - 0.2); this.pose({});
  }
  /** Lâmina curva por cima da asa, onde o vapor aparece. lado: 1 direita, -1 esquerda */
  folhaVapor(lado) {
    const a = this.f.asas.find((q) => q.id === 'asa') || this.f.moveis.find((q) => q.id === 'varre'), r = this.f.asas.find((q) => q.id === 'raiz'), P = [], UV = [], ix = [], n = 14, S1 = a.x + a.est.at(-1)[0], S0 = r ? r.x + 0.25 : 0.8;
    for (let i = 0; i <= n; i++) {
      const x = S0 + ((S1 - S0) * i) / n, E = x < a.x + 0.3 && r ? r : a, s = Math.max(0, x - E.x); let k = 0; while (k < E.est.length - 2 && s > E.est[k + 1][0]) k++;
      const p = E.est[k], q = E.est[k + 1], t = Math.min(1, (s - p[0]) / (q[0] - p[0])), le = p[1] + (q[1] - p[1]) * t, te = p[2] + (q[2] - p[2]) * t;
      for (let j = 0; j <= 8; j++) { const v = j / 8; P.push(x * lado, a.y + 0.16 + Math.sin(v * 2.4) * 0.42, le + (te - le) * v * 1.45); UV.push(i / n, v); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { const q = i * 9 + j; ix.push(q, q + 1, q + 9, q + 1, q + 10, q + 9); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  /** Superfícies de comando. pitch, roll de -1 a 1; varre de 0 (aberta) a 1 (fechada) */
  pose({ pitch = 0, roll = 0, varre = 0 }) {
    const gira = (o, eixo, ang, px, py, pz) => { o.matrix.makeTranslation(px, py, pz).multiply(M1.makeRotationAxis(eixo, ang)).multiply(M2.makeTranslation(-px, -py, -pz)); o.matrixWorldNeedsUpdate = true; };
    for (const m of this.f.moveis) this.partes[m.id].forEach((o, i) => { const l = i ? -1 : 1; if (m.id === 'varre') gira(o, EX.set(0, 1, 0), -varre * 0.82 * l, m.pivo[0] * l, m.y, m.pivo[1]); else gira(o, EX.set(1, 0, 0), (m.id === 'canard' ? 1 : -1) * pitch * 0.3 + roll * l * 0.14, m.x * l, m.y, m.eixo); });
  }
  /** Coloca o avião no mundo. motor: 0 a 1; pos: pós-combustor 0 a 1; g: força da curva; mach: 0 a 1 perto do som */
  poe(pos, q, { pitch, roll, varre, motor = 0.5, queima = 0, vapor = 0, cone = 0 } = {}, cam, dt = 0.016) {
    this.grupo.position.copy(pos); this.grupo.quaternion.copy(q); this.pose({ pitch, roll, varre }); this.k += (queima - this.k) * Math.min(1, dt * 7); this.u.queima.value = this.k * 1.2 + motor * 0.12;
    const d = cam ? cam.position.distanceTo(pos) : 0; if (this.longe) { const p = d < 230 * detalhe.perto * (this.id === 'baleia' ? 3 : 1); this.perto.visible = p; this.longe.visible = !p; }
    if (this.tremM) this.tremM.visible = this.trem > 0; if (!this.fx) return; this.grupo.updateMatrixWorld(true); const w = this.grupo.matrixWorld, ver = this.grupo.visible;
    this.fogos.forEach((o, i) => { const a = this.k, b = this.m.bocais[i], r = this.f.bocal.r; o.visible = ver && (a > 0.02 || motor > 0.3) && d < 9000; if (!o.visible) return; const L = 0.7 + a * 4.6 + motor * 0.6; o.matrix.makeTranslation(b.x, b.y, b.z - 0.35).multiply(M1.makeScale(r * (this.f.bocal.reto ? 1.15 : 0.8), r * (this.f.bocal.reto ? 0.42 : 0.8), L)).premultiply(w); o.matrixWorld.copy(o.matrix); o.material.uniforms.k.value = 0.06 * motor + a * 1.05; });
    if (this.vapores) { this.vapM.uniforms.k.value = vapor; for (const o of this.vapores) { o.visible = ver && vapor > 0.03 && d < 2600; o.matrix.copy(w); o.matrixWorld.copy(w); } this.coneM.uniforms.k.value = cone; this.cone.visible = ver && cone > 0.03 && d < 2600; this.cone.matrix.copy(w); this.cone.matrixWorld.copy(w); }
  }
  /** Ponta da asa no mundo: de onde sai o rastro. lado 1 ou -1 */
  asaFim(lado, o = VID) { return o.set(this.ponta.x * lado, this.ponta.y, this.ponta.z).applyMatrix4(this.grupo.matrixWorld); }
  mostra(v) { this.grupo.visible = v; if (!v && this.fx) for (const o of [...this.fogos, ...(this.vapores || []), this.cone]) if (o) o.visible = false; }
  dispose() { this.grupo.removeFromParent(); for (const o of [...(this.fogos || []), ...(this.vapores || []), this.cone]) if (o) { o.removeFromParent(); if (!this.fogos.includes(o)) o.geometry.dispose(); o.material.dispose(); } this.u.maT.value.dispose(); this.mat.dispose(); this.vidroMat.dispose(); }
}
