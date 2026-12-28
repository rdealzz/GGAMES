import * as THREE from 'three';
import { loadMeshes, noBlur } from '../../shared/malha.js';
import { dorme } from '../../shared/shell.js';
import { MEDIDAS } from './motos.js';
import { FOLHA, limparMotos, pintarMoto } from './motoPintura.js';
import { Espelhos } from './espelhos.js';
import { rodaMoto } from './rodasMoto.js';
import { wheelMaterial } from './rodas.js';
const URLS = import.meta.glob('../../assets/malhas/moto-*.bin', { eager: true, query: '?url', import: 'default' });

const corpos = {}, rodas = new Map();
// Metade espelhada vira a peça inteira; `mat` e `ao` seguem num atributo só
function pronta(g, espelha) {
  const { position: P, normal: N } = g.attributes, n = P.count, I = g.index.array, { mat, ao } = g.userData, map = new Uint32Array(n); let e = 0; for (let i = 0; i < n; i++) map[i] = !espelha || Math.abs(P.getX(i)) < 1e-4 ? i : n + e++;
  const t = n + e, pos = new Float32Array(t * 3), nor = new Int16Array(t * 4), sf = new Uint8Array(t * 4), idx = new (t > 65535 ? Uint32Array : Uint16Array)(I.length * (espelha ? 2 : 1)), S = N.itemSize;
  for (let i = 0; i < n; i++) for (const [k, s] of espelha && map[i] !== i ? [[i, 1], [map[i], -1]] : [[i, 1]]) { pos.set([P.array[i * 3] * s, P.array[i * 3 + 1], P.array[i * 3 + 2]], k * 3); nor.set([N.array[i * S] * s, N.array[i * S + 1], N.array[i * S + 2], 0], k * 4); sf.set([mat[i], ao[i], 0, 0], k * 4); }
  idx.set(I); if (espelha) for (let i = 0; i < I.length; i += 3) idx.set([map[I[i]], map[I[i + 2]], map[I[i + 1]]], I.length + i);
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); o.setAttribute('sf', new THREE.BufferAttribute(sf, 4)); o.setIndex(new THREE.BufferAttribute(idx, 1)); o.computeBoundingSphere(); g.dispose(); return o;
}
export async function loadMotos(ids = [...Object.keys(MEDIDAS), 'capacete']) {
  await Promise.all(ids.filter((id) => !corpos[id] && URLS[`../../assets/malhas/moto-${id}.bin`]).map(async (id) => { const r = await loadMeshes(URLS[`../../assets/malhas/moto-${id}.bin`]), o = {}; for (const k in r) o[k] = pronta(r[k], !k.startsWith('lados')); corpos[id] = o; }));
}
export const malhaMoto = (id) => corpos[id];
export function soltarMotos() { mancha?.dispose(); mancha = null; for (const b of Object.values(corpos)) for (const g of Object.values(b)) g.dispose(); for (const r of rodas.values()) for (const g of r) g.dispose(); rodas.clear(); for (const g of cil.values()) g.dispose(); limparMotos(); }

// [cor, aspereza, metal, verniz] na ordem de `M` em tools/motos.mjs. 'tinta' e 'tinta2' vêm da moto
const PALETA = [['tinta', 0.35, 0, 1], ['#08090a', 0.16, 0, 1], ['#17181a', 0.56, 0, 0.12], ['#b9bdc2', 0.32, 0.95, 0], ['#8b867f', 0.34, 0.95, 0], ['#c08a2e', 0.26, 0.9, 0.3], ['#2b2d31', 0.5, 0.55, 0], ['#141517', 0.78, 0, 0], ['#0b0c0d', 0.32, 0.2, 1], ['#eef4ff', 0.1, 0, 1], ['#5a0508', 0.15, 0, 1], ['#e0690f', 0.2, 0, 1], ['tinta2', 0.38, 0.2, 0.7], ['#c3c7cc', 0.3, 0.75, 0.4], ['#e9ebed', 0.42, 0, 0.5], ['#0c0d0f', 0.6, 0.5, 0], ['#0d0d0e', 0.9, 0, 0], ['#b8141a', 0.38, 0.1, 0.6], ['#dfe6ea', 0.03, 1, 0], ['#000000', 0.25, 0, 0.6]];
const TINTA = { solido: [0, 0.4, 1], metalica: [0.7, 0.34, 1], perolada: [0.35, 0.3, 1], cromada: [1, 0.12, 0.6], fosca: [0.1, 0.62, 0] };
function material(id, D) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, clearcoat: 1, clearcoatRoughness: 0.04 }), t = D.tela;
  const u = (m.userData.u = { tL: { value: null }, tP: { value: null }, uC: { value: PALETA.map(() => new THREE.Vector4()) }, uK: { value: PALETA.map(([, , a, b]) => new THREE.Vector2(a, b)) }, uFreio: { value: 0 }, uFarol: { value: 1 }, uPerola: { value: 0 }, uTela: { value: new THREE.Vector4(t[0], t[1], Math.sin(t[2] + 0.12), Math.cos(t[2] + 0.12)) } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 sf;varying vec3 vP;varying vec3 vO;varying float vAo;flat varying int vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vO=normal;vAo=sf.y/255.;vM=int(sf.x+.5);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP;varying vec3 vO;varying float vAo;flat varying int vM;uniform sampler2D tL,tP;uniform vec4 uC[${PALETA.length}];uniform vec2 uK[${PALETA.length}];uniform float uFreio,uFarol,uPerola;uniform vec4 uTela;float gR,gM,gK;vec3 gE;`)
      .replace('#include <color_fragment>', `{ vec4 c=uC[vM];vec2 k=uK[vM];vec3 N=normalize(vO);gR=c.a;gM=k.x;gK=k.y;gE=vec3(0.);vec3 C=c.rgb;
        if(vM==0){ if(uPerola>.5){float f=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));C=mix(C,C.brg*1.25+.03,f*f*.9);} vec2 q=vec2((vP.z-(${FOLHA.z0.toFixed(3)}))/${FOLHA.w.toFixed(3)},1.-vP.y/${FOLHA.h.toFixed(3)}); q.y=clamp(q.y,.002,.998)*.5+(vP.x>0.?0.:.5); vec4 a=texture2D(tL,q)*smoothstep(.12,.3,abs(N.x)); C=C*(1.-a.a)+a.rgb; gM*=1.-a.a; }
        else if(vM==15){ vec2 q=vec2(vP.x*160.,vP.y*220.); float w=clamp(1.3-length(fwidth(q))*1.2,0.,1.); C=mix(vec3(.02),vec3(.004)+vec3(.09)*step(.35,fract(q.y))*(.5+.5*step(.18,fract(q.x+floor(q.y)*.5))),w); }
        else if(vM==8){ vec3 w=abs(N);vec2 q=(w.y>w.x&&w.y>w.z?vP.xz:w.x>w.z?vP.zy:vP.xy)*150.; vec2 i=floor(q); float t=mod(i.x+i.y,2.),fd=clamp(1.4-length(fwidth(q))*1.6,0.,1.); C=mix(vec3(.013),mix(vec3(.006),vec3(.03),t),fd); }
        else if(vM==9){ float r=length(fract(vec2(abs(vP.x)*38.,vP.y*38.))-.5);gE=vec3(.86,.94,1.)*uFarol*mix(3.6,.35,smoothstep(.2,.46,r)); } else if(vM==10){ gE=vec3(1.,.03,.015)*(.7+uFreio*7.); }
        else if(vM==19){ vec3 d=vP-vec3(0.,uTela.x,uTela.y); vec2 q=vec2(-d.x/${(0.156 * (D.telaK || 1)).toFixed(4)}+.5,.5-(d.y*uTela.w+d.z*uTela.z)/${(0.092 * (D.telaK || 1)).toFixed(4)}); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)gE=texture2D(tP,q).rgb*1.5; }
        diffuseColor.rgb=C; }`)
      .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal=normal;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat=gK;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vAo;reflectedLight.indirectSpecular*=mix(vAo*vAo,1.,.15);clearcoatSpecularIndirect*=smoothstep(.12,.75,vAo);');
  };
  m.customProgramCacheKey = () => 'moto' + (D.telaK || ''); return noBlur(m);
}
// Painel digital: velocidade, marcha e conta-giros
export class Painel {
  constructor(carro = false) { this.carro = carro; const c = (this.c = document.createElement('canvas')); c.width = 512; c.height = 302; this.g = c.getContext('2d'); this.t = new THREE.CanvasTexture(c); this.t.flipY = false; this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4; this.k = ''; this.mostra(0, 1, 0); }
  mostra(v, marcha, giro) {
    const n = Math.round(Math.abs(v) * 3.6), b = Math.round(giro * 32), k = `${n},${marcha},${b}`; if (k === this.k) return; this.k = k; const g = this.g; g.fillStyle = '#04070a'; g.fillRect(0, 0, 512, 302);
    for (let i = 0; i < 32; i++) { g.fillStyle = i < b ? (i > 26 ? '#ff3b2e' : i > 21 ? '#ffc21a' : '#e9f2f5') : '#18222a'; const h = 26 + i * 1.1; g.fillRect(22 + i * 14.7, 84 - h, 11, h); }
    if (this.carro) { // a parte de cima é a que aparece entre o aro e o miolo do volante
      g.fillStyle = '#04070a'; g.fillRect(0, 0, 512, 302); for (let i = 0; i < 32; i++) { g.fillStyle = i < b ? (i > 26 ? '#ff3b2e' : i > 21 ? '#ffc21a' : '#e9f2f5') : '#18222a'; g.fillRect(28 + i * 14.3, 14, 10.5, 20); }
      g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = "800 124px 'Archivo Variable'"; g.fillText(n, 256, 146); g.font = "600 28px 'Archivo Variable'"; g.fillStyle = '#8fa3ad'; g.fillText('km/h', 90, 142); g.fillStyle = '#ffc21a'; g.font = "800 76px 'Archivo Variable'"; g.fillText(marcha, 430, 142); g.fillStyle = '#17323a'; g.fillRect(28, 172, 456, 3); this.t.needsUpdate = true; return;
    }
    g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = 'right'; g.font = "800 150px 'Archivo Variable'"; g.fillText(n, 330, 236); g.font = "600 34px 'Archivo Variable'"; g.fillStyle = '#8fa3ad'; g.fillText('km/h', 330, 280); g.textAlign = 'center'; g.fillStyle = '#17323a'; g.beginPath(); g.roundRect(370, 116, 112, 130, 18); g.fill(); g.fillStyle = '#ffc21a'; g.font = "800 112px 'Archivo Variable'"; g.fillText(marcha, 426, 221); this.t.needsUpdate = true;
  }
}
const vidroMat = () => { const m = new THREE.MeshPhysicalMaterial({ color: 0x1b242b, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }); return m; };
const SO_SOMBRA = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), cil = new Map();
const cilindro = (R, W) => { const k = R + '/' + W; if (!cil.has(k)) cil.set(k, new THREE.CylinderGeometry(R, R, W * 0.8, 20).rotateZ(Math.PI / 2)); return cil.get(k); };
let mancha = null;
function contato() { if (!mancha) { const c = document.createElement('canvas'); c.width = 48; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 48, 128); g.filter = 'blur(6px)'; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(24, 64, 9, 48, 0, 0, 7); g.fill(); mancha = new THREE.CanvasTexture(c); } return new THREE.MeshBasicMaterial({ color: 0, alphaMap: mancha, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }); }

export const visualMoto = (spec) => ({ cor: spec.color, acabamento: 'fabrica', kit: 'original', asa: 'nenhum', roda: 'original', corRoda: null, pinca: null, altura: 0, cambagem: 0 });

/** Mesma interface de buildCar. `inclina` deita a moto, `direcao` vira a frente. */
export function buildMoto(spec, look = {}, { perto = 22, px = 1024 } = {}) {
  const D = MEDIDAS[spec.id], B = corpos[spec.id], mat = material(spec.id, D), u = mat.userData.u, vm = vidroMat(), painel = new Painel(); u.tP.value = painel.t;
  const group = dorme(new THREE.Group()), inclina = new THREE.Group(), shell = new THREE.Group(), garfo = new THREE.Group(), direcao = new THREE.Group(), frente = new THREE.Group(); group.add(inclina); inclina.add(shell); shell.add(garfo); garfo.add(direcao); direcao.add(frente);
  const eixo = new THREE.Vector3(0, D.R, D.wb / 2 - 0.06); garfo.position.copy(eixo); garfo.rotation.x = -D.rake; frente.rotation.x = D.rake; frente.position.copy(eixo).negate().applyAxisAngle(new THREE.Vector3(1, 0, 0), D.rake);
  const peca = (g, pai, sombra) => { if (!g) return null; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = !!sombra; pai.add(m); return m; };
  const vulto = (g, pai) => { const q = new THREE.BufferGeometry(); q.index = g.index; q.attributes = g.attributes; q.boundingSphere = g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere); q.setDrawRange(0, 0); const m = new THREE.Mesh(q, SO_SOMBRA); m.castShadow = true; m.onBeforeShadow = () => q.setDrawRange(0, Infinity); m.onAfterShadow = () => q.setDrawRange(0, 0); pai.add(m); };
  const cheias = [peca(B.corpo, shell), peca(B.lados, shell), peca(B.frente, frente)], leves = [peca(B.corpoL, shell), peca(B.ladosL, shell), peca(B.frenteL, frente)]; vulto(B.corpoL, shell); vulto(B.frenteL, frente);
  const vidro = B.bolha && new THREE.Mesh(B.bolha, vm); if (vidro) { vidro.renderOrder = 3; shell.add(vidro); }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.5).rotateX(-Math.PI / 2), contato()); blob.position.y = 0.012; blob.renderOrder = 1; group.add(blob);
  const wm = noBlur(wheelMaterial()), borrao = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.5, metalness: 0.5, transparent: true, opacity: 0, depthWrite: false }), wheels = [true, false].map((front) => {
    const R = front ? D.R : D.Rt, W = front ? D.tw : D.twt, pivot = new THREE.Group(), spin = new THREE.Group(), a = new THREE.Mesh(undefined, wm); a.receiveShadow = true; pivot.position.set(0, R, front ? D.wb / 2 : -D.wb / 2); spin.add(a); pivot.add(spin); vulto(cilindro(R, W), pivot); (front ? frente : inclina).add(pivot);
    const disc = new THREE.Mesh(new THREE.RingGeometry(R * 0.2, R * 0.7, 36).rotateY(Math.PI / 2), borrao); disc.material.side = THREE.DoubleSide; disc.visible = false; pivot.add(disc); return { front, R, W, pivot, spin, a, disc, y0: R };
  });
  const espelhos = new Espelhos(spec.id, spec.id === 'costeira' ? frente : shell);
  const troca = (l) => { api.nivel = l; espelhos.raiz.visible = !l; for (const m of cheias) if (m) m.visible = !l; for (const m of leves) if (m) m.visible = !!l; for (const w of wheels) if (w.q) w.a.geometry = w.q[l]; };
  const olho = new THREE.Vector3(), meu = new THREE.Vector3(), lod = new THREE.LOD(); lod.userData.versao = (l) => { for (const w of wheels) if (w.q) w.a.geometry = w.q[l ?? api.nivel]; }; lod.update = (cam) => { const d = olho.setFromMatrixPosition(cam.matrixWorld).distanceTo(meu.setFromMatrixPosition(group.matrixWorld)) / (cam.zoom || 1), l = d > perto * (api.nivel ? 0.92 : 1) ? 1 : 0; if (l !== api.nivel) troca(l); }; shell.add(lod);
  const api = {
    moto: true, medidas: D, group, inclina, shell, direcao, frente, wheels, blob, lod, painel, espelhos, vidro, paint: mat, nivel: 1, look: null, altura: 0,
    setLook(novo) {
      const l = (api.look = { ...visualMoto(spec), ...novo }), t = TINTA[l.acabamento] || [spec.metal ?? 0, spec.asp ?? 0.35, spec.verniz ?? 1], c = new THREE.Color(), T = { ...spec.pecas, ...(spec.porCor?.[l.cor] || {}) };
      PALETA.forEach(([k, r], i) => { const v = T[i] ?? k, h = v === 'tinta' ? l.cor : v === 'tinta2' ? l.pinca || spec.cor2 || '#c08a2e' : v; c.set(h); u.uC.value[i].set(c.r, c.g, c.b, i ? r : t[1]); }); u.uK.value[0].set(t[0], t[2]); if (l.pinca) u.uC.value[12].w = 0.35; u.uPerola.value = l.acabamento === 'perolada' ? 1 : 0; u.tL.value = pintarMoto(spec.id, l.cor, px > 300 ? 1400 : 900);
      const est = { ...spec.roda, ...(spec.porCor?.[l.cor]?.roda || {}) }; if (l.corRoda) est.cor = est.aro = l.corRoda;
      for (const w of wheels) { const e = { ...est, ...(w.front ? {} : est.tras) }, k = [w.R, w.W, w.front, JSON.stringify(e)].join(); if (!rodas.has(k)) rodas.set(k, [rodaMoto(w.R, w.W, e, w.front), rodaMoto(w.R, w.W, e, w.front, 0.4)]); w.q = rodas.get(k); }
      troca(api.nivel ? 1 : 0); api.altura = l.altura || 0;
    },
    setColor(k) { api.setLook({ ...api.look, cor: k }); }, detail() {}, brake(v) { u.uFreio.value += (v - u.uFreio.value) * 0.35; },
    blurWheels(v) { const o = Math.min(0.75, Math.max(0, (Math.abs(v) - 9) / 26)); borrao.opacity = o; for (const w of wheels) w.disc.visible = o > 0.01; },
    dispose() { if (api.piloto && !api.piloto.perto) api.piloto.dispose(); mat.dispose(); vm.dispose(); borrao.dispose(); painel.t.dispose(); blob.material.dispose(); blob.geometry.dispose(); for (const w of wheels) w.disc.geometry.dispose(); },
  };
  api.nivel = 0; api.setLook(typeof look === 'string' ? { cor: look } : look); return api;
}
