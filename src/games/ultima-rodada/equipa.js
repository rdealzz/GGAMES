import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Boneco } from '../../shared/boneco.js';
import { letras } from '../../shared/letras.js';
import { clamp, damp, lerp, smoothstep } from '../../shared/util.js';
import { v3 } from '../../shared/esqueleto.js';
import { GUN_INFO, buildGun } from './models.js';
import { inv } from './skins.js';

// Operador do lobby: uma pessoa de verdade com colete, coldre e fone moldados no próprio corpo.
let mats = null;
// Tecido do colete. cx = [x, y, meia largura, meia altura] em metros dentro da peça; tc = 0 cordura, 1 fita, 2 couro, 3 plástico
function tecido() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cx;attribute float tc;varying vec4 vX;varying float vK;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvX=cx;vK=tc;vP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vX;varying float vK;varying vec3 vP;float AL,RU;
      float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `{vec3 C=vColor.rgb;vec2 q=vX.xy;float px=length(fwidth(vP)),fz=1.-smoothstep(.0004,.0017,px),fm=1.-smoothstep(.0012,.0045,px),k=floor(vK+.5);AL=0.;RU=.92;
        vec2 dl=vec2(vX.z-abs(q.x),vX.w-abs(q.y));float ed=vX.z>0.?min(dl.x,dl.y):.05,al=dl.x<dl.y?q.y:q.x;float s1=nn(vP*26.),s2=nn(vP*90.);
        if(k<.5){vec2 w=q/.00125;float c=mod(floor(w.x)+floor(w.y),2.),h=c>.5?sin(fract(w.x)*3.1416):sin(fract(w.y)*3.1416);C*=mix(1.,.66+.5*h,fz);AL+=h*.00022*fz;
          float bi=smoothstep(.0072,.0066,ed);C*=mix(1.,.74+.2*step(.5,fract(al/.0016))*fz,bi);AL+=bi*.0009;
          float st=exp(-pow((ed-.0105)/.0006,2.))*smoothstep(.25,.4,fract(al/.0034));C=mix(C,C*1.55+.014,st*fm*.8);AL-=exp(-pow((ed-.0105)/.0012,2.))*.0004*fm;}
        else if(k<1.5){float r=.5+.5*sin(q.y*6.2832/.0014);C*=mix(1.,.78+.3*r,fz);AL+=r*.00018*fz;float t=fract(q.x/.038+.5)-.5,tk=smoothstep(.045,.03,abs(t))*step(.001,vX.z);C*=1.-.38*tk*fm;AL+=(1.-4.*t*t)*.0016*step(.001,vX.z);C=mix(C,C*1.5+.012,tk*step(.45,fract(q.y/.0016))*fz*.6);C*=mix(.72,1.,smoothstep(.0,.0022,ed));}
        else if(k<2.5){float g=nn(vP*700.),v=nn(vP*vec3(60.));C*=.7+.5*v;C*=1.-.25*smoothstep(.35,0.,abs(g-.5)*2.)*fz;AL+=abs(g-.5)*.0003*fz;RU=.46+.2*s1;float st=exp(-pow((ed-.004)/.0005,2.))*smoothstep(.3,.45,fract(al/.004));C=mix(C,C*2.+.02,st*fm*.7);C=mix(C,C*1.8+.01,smoothstep(.003,.0,ed)*.5);}
        else{RU=.5+.15*s2;C*=.85+.3*s1;C=mix(C,C*1.8+.012,smoothstep(.0016,.0,ed)*.55);AL+=nn(vP*1400.)*.00006*fz;}
        // sol, poeira e quina gasta
        C*=.84+.30*s1;C=mix(C,C*1.28+vec3(.012,.010,.007),smoothstep(.55,.85,s2)*.28*(1.-step(2.5,k)));diffuseColor.rgb=C;}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(RU,.05,1.);')
      .replace('#include <normal_fragment_maps>', '{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float de=dot(sx,r1);normal=normalize((abs(de)+1e-9)*normal-sign(de)*(dFdx(AL)*r1+dFdy(AL)*r2));}');
  };
  m.customProgramCacheKey = () => 'tecidoColete'; return m;
}
const materiais = () => (mats ??= {
  cordura: tecido(),
  polimero: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.05 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.85 }),
});
const pinta = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const plana = (g) => {
  const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count; if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!q.attributes.cx) q.setAttribute('cx', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); if (!q.attributes.tc) q.setAttribute('tc', new THREE.BufferAttribute(new Float32Array(n), 1)); return q;
};
const feito = (g, tc, osso) => { if (tc !== undefined) g.attributes.tc.array.fill(tc); if (osso) g.userData.osso = osso; return g; }; // tipo de material e osso que carrega a peça

// Superfície do tronco: raio em função do ângulo (0 = frente) e da altura, já suavizada
const FA = 24, FY = 12, perto = (d) => (d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d); // fatias do tronco; diferença de ângulo pelo lado mais curto
const SEIS = ['hips', 'spine', 'chest', 'neck', 'upperL', 'upperR'];
class Tronco {
  constructor(b) {
    const g = b.perto.geometry, P = g.attributes.position.array, I = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, nomes = b.skel.bones.map((o) => Object.keys(b.bones).find((k) => b.bones[k] === o)), tr = new Set(['hips', 'spine', 'chest', 'neck'].map((n) => nomes.indexOf(n)));
    const J = b.J; this.y0 = J.hips[2] + 0.02; this.y1 = J.neck[2] + 0.05; this.cz = J.chest[3] - 0.01; this.nt = 72; this.ny = 36;
    const R = (this.R = new Float32Array(this.nt * this.ny)), pts = (this.pts = []);
    for (let i = 0; i < P.length / 3; i++) {
      const y = P[i * 3 + 1]; if (y < this.y0 - 0.04 || y > this.y1 + 0.02) continue; let w = 0; const s = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 4; k++) { const q = SEIS.indexOf(nomes[I[i * 4 + k]]); if (q >= 0) s[q] += W[i * 4 + k]; if (tr.has(I[i * 4 + k]) || (y < J.hips[2] + 0.09 && /^thigh/.test(nomes[I[i * 4 + k]]))) w += W[i * 4 + k]; }
      if (w < 150) continue; const x = P[i * 3], z = P[i * 3 + 2] - this.cz; pts.push([Math.atan2(x, z), y, Math.hypot(x, z), s]);
    }
    // Cada ponto do corpo marca só as células perto dele; refazer isto célula por célula custava segundos por boneco
    const pa = 6.2832 / this.nt, py = (this.y1 - this.y0) / (this.ny - 1);
    for (const p of pts) for (let j = Math.max(0, Math.ceil((p[1] - 0.026 - this.y0) / py)); j < this.ny && Math.abs(this.y0 + j * py - p[1]) < 0.026; j++) { const c = Math.round(p[0] / pa); for (let k = c - 2; k <= c + 2; k++) { const i = ((k % this.nt) + this.nt) % this.nt, da = Math.abs(perto(p[0] - i * pa)), q = j * this.nt + i; if (da < 0.13) R[q] = Math.max(R[q], p[2] * (1 - da * 0.25)); } }
    // Pontos guardados por fatia de ângulo e de altura, para achar os vizinhos sem passar por todos
    this.fat = Array.from({ length: FA * FY }, () => []); for (const p of pts) this.fat[Math.min(FA - 1, ((p[0] + Math.PI) / 6.28319 * FA) | 0) + FA * clamp(((p[1] - this.y0 + 0.05) / 0.08) | 0, 0, FY - 1)].push(p[0], p[1], ...p[3]);
    for (let k = 0; k < 40; k++) for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nt; i++) if (!R[j * this.nt + i]) { const q = [R[j * this.nt + ((i + 1) % this.nt)], R[j * this.nt + ((i + this.nt - 1) % this.nt)], j ? R[(j - 1) * this.nt + i] : 0, j < this.ny - 1 ? R[(j + 1) * this.nt + i] : 0].filter(Boolean); if (q.length) R[j * this.nt + i] = q.reduce((s, v) => s + v, 0) / q.length; }
    for (let k = 0; k < 3; k++) { const S = R.slice(); for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nt; i++) { let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = S[clamp(j + dj, 0, this.ny - 1) * this.nt + ((i + di + this.nt) % this.nt)]; s += q; n++; } R[j * this.nt + i] = Math.max(s / n, S[j * this.nt + i] * 0.985); } }
    // Na lateral a manga não conta: o painel desce reto da axila
    for (let j = 1; j < this.ny; j++) for (let i = 0; i < this.nt; i++) { const l = Math.abs(Math.sin((i / this.nt) * 6.2832)); if (l > 0.6) R[j * this.nt + i] = Math.min(R[j * this.nt + i], lerp(1, 1.012, (1 - l) / 0.4) * R[(j - 1) * this.nt + i] + 0.0012); }
    this.nomes = nomes; this.P = P; this.IX = g.index.array; this.usa = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (tr.has(I[i * 4 + k])) w += W[i * 4 + k]; return w > 120; };
  }
  raio(a, y) { const u = ((((a / 6.2832) % 1) + 1) % 1) * this.nt, v = clamp((y - this.y0) / (this.y1 - this.y0), 0, 0.9999) * (this.ny - 1), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, g = (a2, b2) => this.R[Math.min(this.ny - 1, b2) * this.nt + (a2 % this.nt)]; return lerp(lerp(g(i, j), g(i + 1, j), fu), lerp(g(i, j + 1), g(i + 1, j + 1), fu), fv); }
  ponto(a, y, fora) { const r = this.raio(a, y) + fora; return [Math.sin(a) * r, y, this.cz + Math.cos(a) * r]; }
  topo(x, z) { // altura do ombro num ponto visto de cima
    const { P, IX } = this; let m = -1; for (let i = 0; i < IX.length; i += 3) { const a = IX[i] * 3, b = IX[i + 1] * 3, c = IX[i + 2] * 3; if (P[a + 1] < this.y0 + 0.2 || P[a + 1] > this.y1 + 0.03) continue; const d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(d) < 1e-9) continue; const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / d, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / d; if (u < 0 || v < 0 || u + v > 1 || !this.usa(IX[i])) continue; m = Math.max(m, u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1]); }
    return m;
  }
  pesos(x, y, z, ombro) { // mesmos ossos da pele ao lado
    const a = Math.atan2(x, z - this.cz), s = [0, 0, 0, 0, 0, 0], nk = ombro ? 6 : 4, ca = ((a + Math.PI) / 6.28319 * FA) | 0, cy = Math.floor((y - this.y0 + 0.05) / 0.08); let t = 0;
    for (let j = clamp(cy - 1, 0, FY - 1); j <= clamp(cy + 1, 0, FY - 1); j++) for (let i = ca - 2; i <= ca + 2; i++) { const l = this.fat[((i % FA) + FA) % FA + FA * j]; for (let q = 0; q < l.length; q += 8) { const da = perto(l[q] - a) * 0.16, dy = l[q + 1] - y, d = da * da + dy * dy; if (d > 0.0064) continue; const w = 1 / (d + 0.0002); t += w; for (let k = 0; k < nk; k++) s[k] += l[q + 2 + k] * w; } }
    if (!t) return [[2, 1]]; const m = s.map((v, k) => [k, v]).sort((a2, b2) => b2[1] - a2[1]).slice(0, 4), q = m.reduce((c, v) => c + v[1], 0); return m.map(([k, v]) => [k, v / q]);
  }
}
/** Placa almofadada que acompanha o corpo. meia(t) = meia largura em metros na altura t (0 a 1) */
let DET = 1; // menor = versão leve, para longe
// Ângulo a que se chega andando `s` metros pela superfície, a partir de `a`
function arco(T, a, y) {
  const N = 56, D = 0.052, L = [0, 0].map(() => [0]); [1, -1].forEach((sg, k) => { let p = T.ponto(a, y, 0.01); for (let i = 1; i <= N; i++) { const q = T.ponto(a + sg * i * D, y, 0.01); L[k].push(L[k][i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])); p = q; } });
  return (s) => { const l = L[s < 0 ? 1 : 0], v = Math.abs(s); let i = 1; while (i < N && l[i] < v) i++; return a + Math.sign(s) * D * (i - 1 + (v - l[i - 1]) / Math.max(1e-6, l[i] - l[i - 1])); };
}
const volta = (T, y) => { let p = T.ponto(0, y, 0.01), s = 0; for (let i = 1; i <= 72; i++) { const q = T.ponto((i / 72) * 6.28318, y, 0.01); s += Math.hypot(q[0] - p[0], q[2] - p[2]); p = q; } return s; };
function placa(T, { a = 0, meia, y0, y1, base = 0.006, esp = 0.022, nu = 22, nv = 22, cor, borda = 0.16, topo = 1, tc = 0 }) {
  if (DET < 1) { nu = Math.max(5, Math.round(nu * DET)); nv = Math.max(2, Math.round(nv * DET)); }
  const P = [], U = [], I = [], X = [], hh = (y1 - y0) / 2, sup = (s) => (1 - Math.abs(s) ** (2 / borda)) ** borda;
  let linha = -1, ang = null;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const su = Math.sin(((i / nu) * 2 - 1) * 1.5708), tv = Math.sin(((j / nv) * 2 - 1) * 1.5708), t = tv * 0.5 + 0.5, y = lerp(y0, y1, t), an = (linha === j ? ang : ((linha = j), (ang = arco(T, a, y))))(su * meia(t)), e = base + esp * sup(su) * sup(tv) * lerp(1, topo, t);
    P.push(...T.ponto(an, y, e)); U.push((su * meia(t)) * 9, y * 9); X.push(su * meia(t), tv * hh, meia(t), hh);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; I.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('cx', new THREE.Float32BufferAttribute(X, 4)); g.setIndex(I); g.computeVertexNormals(); return feito(pinta(plana(g), cor), tc);
}
// Peça rígida encostada no corpo, virada para fora
function encosta(T, g, a, y, fora, giro = 0) { const [x, yy, z] = T.ponto(a, y, fora), d = 0.03, q = T.ponto(a, y + d, fora), w = T.ponto(a, y - d, fora), inc = Math.atan2(Math.hypot(w[0], w[2] - T.cz) - Math.hypot(q[0], q[2] - T.cz), 2 * d); return plana(g).rotateZ(giro).rotateX(-inc).rotateY(a).translate(x, yy, z); }
const caixa = (w, h, d, r = 0.004, c = '#2a2c2b', tc = 0) => {
  const g = plana(new RoundedBoxGeometry(w, h, d, DET < 1 ? 1 : 2, r)), P = g.attributes.position.array, X = g.attributes.cx.array; // cada face sabe a distância até a própria borda
  for (let i = 0; i < P.length; i += 9) { const e1 = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]], e2 = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]].map(Math.abs), k = n[2] >= n[0] && n[2] >= n[1] ? 0 : n[1] > n[0] ? 1 : 2; for (let t = 0; t < 3; t++) { const a = i + t * 3, b = (a / 3) * 4; X.set(k === 0 ? [P[a], P[a + 1], w / 2, h / 2] : k === 1 ? [P[a], P[a + 2], w / 2, d / 2] : [P[a + 2], P[a + 1], d / 2, h / 2], b); } }
  return feito(pinta(g, c), tc);
};

export function vestir(b, T, m, lista, pronto = null) {
  return cose(b, m, pronto || costura(T, lista));
}
function costura(T, lista) { // junta e prende nos ossos
  const fixo = lista.map((q) => [q.userData.osso, q.attributes.position.count]), g = mergeGeometries(lista), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), P = g.attributes.position.array, id = SEIS.map((k) => T.nomes.indexOf(k)), memo = new Map();
  let fi = 0, fc = 0;
  for (let i = 0; i < n; i++) { while (i >= fc + fixo[fi][1]) fc += fixo[fi++][1]; const om = fixo[fi][0] === 'ombro'; if (typeof fixo[fi][0] === 'function') { fixo[fi][0](P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).forEach(([q, v], c) => { si[i * 4 + c] = q; sw[i * 4 + c] = v; }); continue; } if (fixo[fi][0] && !om) { si[i * 4] = T.nomes.indexOf(fixo[fi][0]); sw[i * 4] = 1; continue; } const k = P.slice(i * 3, i * 3 + 3).map((v) => Math.round(v * 200)).join() + om; let w = memo.get(k); if (!w) memo.set(k, (w = T.pesos(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], om))); w.forEach(([q, v], c) => { si[i * 4 + c] = id[q]; sw[i * 4 + c] = v; }); }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}
function cose(b, m, g) {
  const o = new THREE.SkinnedMesh(g, m); o.bind(b.skel, new THREE.Matrix4()); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; b.root.add(o); return o;
}

// Perna: raio da calça em função do ângulo (0 = frente) e da altura
function perna(b, l) {
  const g = b.perto.geometry, P = g.attributes.position.array, I = g.index.array, tp = g.attributes.tp.array, SI = g.attributes.skinIndex.array, SW = g.attributes.skinWeight.array, c = [b.J['thigh' + l], b.J['shin' + l]], sg = l === 'L' ? 1 : -1, nt = 72, ny = 84, y0 = 0.32, y1 = c[0][2];
  const eixo = (y) => { const t = clamp((c[0][2] - y) / (c[0][2] - c[1][2]), 0, 1.4); return [lerp(c[0][1], c[1][1], t), lerp(c[0][3], c[1][3], t)]; }, R = new Float32Array(nt * ny), W = new Float32Array(nt * ny * 3), ids = ['hips', 'thigh' + l, 'shin' + l].map((n) => b.skel.bones.indexOf(b.bones[n]));
  const V = (i) => { const [x, z] = eixo(P[i * 3 + 1]), a = P[i * 3] - x, d = P[i * 3 + 2] - z, w = [0, 0, 0]; for (let k = 0; k < 4; k++) { const q = ids.indexOf(SI[i * 4 + k]); if (q >= 0) w[q] += SW[i * 4 + k]; } return [(Math.atan2(a, d) / 6.28318) * nt, ((P[i * 3 + 1] - y0) / (y1 - y0)) * (ny - 1), Math.hypot(a, d), ...w]; };
  // Rasteriza a calça num mapa ângulo × altura: raio exato e os mesmos pesos do pano
  for (let i = 0; i < I.length; i += 3) {
    const t = [I[i], I[i + 1], I[i + 2]]; if (t.some((q) => tp[q * 4] !== 4 || tp[q * 4 + 3] !== 7 || P[q * 3] * sg < 0.004 || P[q * 3 + 1] < y0 - 0.03)) continue; const [A, B, C] = t.map(V); for (const q of [B, C]) q[0] += Math.round((A[0] - q[0]) / nt) * nt;
    const de = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (Math.abs(de) < 1e-9) continue; for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))); y <= Math.min(ny - 1, Math.max(A[1], B[1], C[1])); y++) for (let x = Math.ceil(Math.min(A[0], B[0], C[0])); x <= Math.max(A[0], B[0], C[0]); x++) { const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / de, v = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / de, w = 1 - u - v; if (u < -0.01 || v < -0.01 || w < -0.01) continue; const k = y * nt + ((x % nt) + nt) % nt, r = u * A[2] + v * B[2] + w * C[2]; if (r > R[k]) { R[k] = r; for (let q = 0; q < 3; q++) W[k * 3 + q] = u * A[3 + q] + v * B[3 + q] + w * C[3 + q]; } }
  }
  const viz = (k) => { const j = (k / nt) | 0, i = k % nt; return [j * nt + ((i + 1) % nt), j * nt + ((i + nt - 1) % nt), Math.max(0, j - 1) * nt + i, Math.min(ny - 1, j + 1) * nt + i]; };
  for (let t = 0; t < 40; t++) { let falta = 0; for (let k = 0; k < R.length; k++) if (!R[k]) { const q = viz(k).find((n) => R[n]); if (q === undefined) falta++; else { R[k] = R[q]; for (let e = 0; e < 3; e++) W[k * 3 + e] = W[q * 3 + e]; } } if (!falta) break; }
  let G = R; for (let t = 0; t < 2; t++) G = G.map((r, k) => { const v = viz(k); return Math.max(r * 0.985, (2 * r + G[v[0]] + G[v[1]] + G[v[2]] + G[v[3]]) / 6); });
  const cel = (a, y) => [((((a / 6.28318) % 1) + 1) % 1) * nt, clamp((y - y0) / (y1 - y0), 0, 0.999) * (ny - 1)], raio = (a, y) => { const [u, v] = cel(a, y), i = u | 0, j = v | 0, g2 = (p, q) => G[q * nt + (p % nt)]; return lerp(lerp(g2(i, j), g2(i + 1, j), u - i), lerp(g2(i, j + 1), g2(i + 1, j + 1), u - i), v - j); };
  const pesos = (x, y, z) => { const [ex, ez] = eixo(y), [u, v] = cel(Math.atan2(x - ex, z - ez), y), k = Math.round(v) * nt + (Math.round(u) % nt), w = [0, 1, 2].map((q) => [ids[q], W[k * 3 + q]]).filter((q) => q[1] > 0), s = w.reduce((m, q) => m + q[1], 0); return s ? w.map(([q, e]) => [q, e / s]) : [[ids[1], 1]]; };
  return { raio, placa(o) { return feito(placa(this, o), undefined, pesos); }, ponto(a, y, f) { const r = raio(a, y) + f, [x, z] = eixo(y); return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; }, poe(q, a, y, f) { const [x, yy, z] = this.ponto(a, y, f), r1 = raio(a, y + 0.05), r2 = raio(a, y - 0.05); return feito(q.rotateX(Math.atan2(r1 - r2, 0.1) * -1).rotateY(a).translate(x, yy, z), undefined, pesos); } };
}
export function colete(b, look, pronto = null) {
  if (pronto) return (b.colete = [vestir(b, null, materiais().cordura, 0, pronto[0]), vestir(b, null, materiais().polimero, 0, pronto[1])]);
  const T = b.tronco || new Tronco(b), J = b.J, M = materiais(), cor = look.colete, esc = look.fita, yb = J.spine[2] + 0.005, yt = J.neck[2] - 0.045, F = [], K = [], Y = (t) => lerp(yb, yt, t), preto = '#1a1b1c';
  const corte = (larg, t0 = 0.7) => (t) => larg * (1 - 0.40 * smoothstep(t0, 0.96, t)); // cantos chanfrados em cima
  // Placas: a capa e, por trás dela, a borda mais escura
  F.push(placa(T, { a: 0, meia: corte(0.130, 0.56), y0: Y(0.0), y1: Y(0.93), base: 0.002, esp: 0.024, cor: esc, borda: 0.1 }), placa(T, { a: 0, meia: corte(0.122, 0.56), y0: Y(0.025), y1: Y(0.905), base: 0.012, esp: 0.0225, cor, borda: 0.11 }));
  F.push(placa(T, { a: Math.PI, meia: corte(0.132, 0.54), y0: Y(0.0), y1: Y(0.98), base: 0.002, esp: 0.026, cor: esc, borda: 0.1 }), placa(T, { a: Math.PI, meia: corte(0.124, 0.54), y0: Y(0.025), y1: Y(0.955), base: 0.012, esp: 0.024, cor, borda: 0.11 }));
  // Faixa que abraça a cintura, com fivela
  const lado = volta(T, Y(0.17)) / 4 - 0.075; for (const s of [-1, 1]) { F.push(placa(T, { a: s * 1.5708, meia: () => lado, y0: Y(0.05), y1: Y(0.29), base: 0.004, esp: 0.009, cor: esc, nu: 26, borda: 0.1 })); for (let i = 0; i < 2; i++) F.push(placa(T, { a: s * 1.5708, meia: () => lado - 0.006, y0: Y(0.075 + i * 0.105), y1: Y(0.075 + i * 0.105) + 0.024, base: 0.0125, esp: 0.0028, nu: 20, nv: 3, cor, borda: 0.2, tc: 1 })); }
  // Fitas para prender os bolsos
  for (const [a, larg, t0, n] of [[0, 0.104, 0.47, 3], [Math.PI, 0.104, 0.1, 7]]) for (let i = 0; i < n; i++) F.push(placa(T, { a, meia: () => larg, y0: Y(t0 + i * 0.079), y1: Y(t0 + i * 0.079) + 0.0245, base: 0.0335, esp: 0.0034, nu: 18, nv: 4, cor: esc, borda: 0.2, tc: 1 }));
  // Bolsos dos carregadores: abertos em cima, com elástico e o carregador à mostra
  const J2 = (T.raio(0, Y(0.2)) || 0.13) + 0.05, jaq = look.bolsos === 2;
  for (const s of jaq ? [-0.5, 0.5] : [-1, 0, 1]) {
    const a = (s * 0.084) / J2, y = Y(0.2), pn = (g, dy, f, inc = 0) => encosta(T, inc ? g.rotateX(inc) : g, a, y + dy, f);
    F.push(pn(caixa(0.077, 0.128, 0.031, 0.009, cor), -0.012, 0.05), pn(caixa(0.0785, 0.02, 0.0335, 0.004, esc, 1), 0.043, 0.0502), pn(caixa(0.079, 0.012, 0.033, 0.004, esc, 1), -0.064, 0.0502));
    K.push(pn(caixa(0.061, 0.072, 0.023, 0.005, preto), 0.068, 0.049, -0.05), pn(caixa(0.064, 0.009, 0.026, 0.0025, '#2b2c2d'), 0.103, 0.0475, -0.05)); for (const q of [-0.012, 0.012]) K.push(pn(caixa(0.004, 0.03, 0.002, 0.0008, '#2e3032').translate(q, 0.076, 0.0118), 0, 0.049, 0));
    F.push(pn(caixa(0.019, 0.085, 0.0035, 0.0012, esc, 1), 0.012, 0.0672)); K.push(pn(caixa(0.024, 0.014, 0.007, 0.002, '#151617'), 0.0, 0.0695));
  }
  // Bolso administrativo, emblema e plaqueta
  F.push(encosta(T, caixa(0.176, 0.082, 0.017, 0.006, cor), 0, Y(0.735), 0.042), encosta(T, caixa(0.178, 0.026, 0.020, 0.005, esc), 0, Y(0.735) + 0.031, 0.0425)); F.push(encosta(T, caixa(0.122, 0.038, 0.004, 0.0015, look.time), 0, Y(0.72), 0.0525));
  { const l = letras(look.nome || 'MARÉ', { tam: 0.0165, prof: 0.0011, chanfro: 0.0003, alinha: 'c', esp: 0.06 }).clone().translate(0, -0.0082, 0); K.push(encosta(T, pinta(plana(l), '#efe6cf'), 0, Y(0.72), 0.0546)); }
  // Caneta, torniquete e rádio com antena
  K.push(encosta(T, pinta(plana(new THREE.CylinderGeometry(0.0042, 0.0042, 0.05, 10)), '#101112').translate(-0.066, 0.028, 0), 0, Y(0.735), 0.0525)); F.push(encosta(T, caixa(0.026, 0.092, 0.024, 0.008, '#24262a', 1), -0.62, Y(0.42), 0.034)); K.push(encosta(T, pinta(plana(new THREE.CylinderGeometry(0.0045, 0.0045, 0.085, 10)), '#4a4b48'), -0.62, Y(0.42), 0.05));
  F.push(encosta(T, caixa(0.062, 0.125, 0.04, 0.008, esc), 2.25, Y(0.36), 0.05)); K.push(encosta(T, caixa(0.052, 0.1, 0.032, 0.005, preto), 2.25, Y(0.36) + 0.045, 0.05)); { const [x, y, z] = T.ponto(2.25, Y(0.36) + 0.095, 0.05); K.push(pinta(plana(new THREE.CylinderGeometry(0.0028, 0.0042, 0.17, 8).translate(x + 0.012, y + 0.08, z)), '#131415'), pinta(plana(new THREE.CylinderGeometry(0.0068, 0.0072, 0.014, 12).translate(x - 0.012, y + 0.004, z)), '#202224')); }
  // Costas: mochilinha de assalto com zíper e fitas
  F.push(encosta(T, caixa(0.2, 0.25, 0.07, 0.026, cor), Math.PI, Y(0.44), 0.072), encosta(T, caixa(0.15, 0.12, 0.038, 0.014, cor), Math.PI, Y(0.33), 0.12)); for (const y of [0.52, 0.6]) F.push(encosta(T, caixa(0.17, 0.024, 0.005, 0.0015, esc, 1), Math.PI, Y(y), 0.1085)); for (const s of [-1, 1]) F.push(encosta(T, caixa(0.022, 0.255, 0.075, 0.006, esc, 1).translate(s * 0.078, 0, 0), Math.PI, Y(0.44), 0.072)); K.push(encosta(T, caixa(0.13, 0.005, 0.004, 0.0015, '#101112'), Math.PI, Y(0.33) + 0.03, 0.14));
  // Alças: uma faixa de cada lado, por cima do ombro
  for (const s of [-1, 1]) {
    const f = v3(...T.ponto(s * 0.7, Y(0.84), 0.022)), t = v3(...T.ponto(Math.PI - s * 0.68, Y(0.89), 0.022)), sx = s * 0.092, meio = []; f.x = lerp(f.x, sx, 0.5); t.x = lerp(t.x, sx, 0.5);
    for (let i = 0; i <= 10; i++) { const z = lerp(f.z - 0.026, t.z + 0.026, i / 10), y = T.topo(sx, z); if (y > 0) meio.push(v3(sx, y + 0.005, z)); }
    const c = new THREE.CatmullRomCurve3([f.clone().add(v3(0, -0.03, 0)), f, ...meio.filter((q) => q.y > f.y + 0.02), t, t.clone().add(v3(0, -0.03, 0))], false, 'centripetal');
    for (const [w, h0, h, tom, tc] of [[0.031, 0, 0.0085, cor, 0], [0.0135, 0.008, 0.0112, esc, 1]]) {
      const P = [], U = [], I = [], X = [], n = 34, comp = c.getLength(); for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), tg = c.getTangent(i / n), nor = v3().crossVectors(tg, v3(1, 0, 0)).normalize().multiplyScalar(-1); if (nor.y < 0 && i > 4 && i < n - 4) nor.negate(); for (const [u, v] of [[-w, h0], [-w * 0.95, h - 0.001], [-w * 0.8, h], [w * 0.8, h], [w * 0.95, h - 0.001], [w, h0]]) { P.push(p.x + u, p.y + nor.y * v, p.z + nor.z * v); U.push(0, 0); X.push(...(tc ? [(i / n) * comp, u, 9, w] : [u, (i / n) * comp, w, 9])); } }
      for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const q = i * 6 + k; I.push(q, q + 1, q + 6, q + 1, q + 7, q + 6); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('cx', new THREE.Float32BufferAttribute(X, 4)); g.setIndex(I); g.computeVertexNormals(); F.push(feito(pinta(plana(g), tom), tc, 'ombro'));
    }
    const af = s * Math.asin(clamp(0.088 / (T.raio(0.55, Y(0.82)) + 0.03), 0, 1)); K.push(encosta(T, caixa(0.044, 0.024, 0.009, 0.003, '#151617'), af, Y(0.83), 0.036), encosta(T, caixa(0.029, 0.006, 0.012, 0.002, '#2b2d2e'), af, Y(0.83) + 0.004, 0.037));
  }
  // Cinto de couro com fivela de metal, passador e bolsinhas
  const cy = J.hips[2] + 0.042, couro = look.cinto || '#4a3220'; const vc = volta(T, cy) / 4 + 0.004; for (const [a, w] of [[0, vc], [Math.PI, vc]]) F.push(placa(T, { a, meia: () => w, y0: cy - 0.021, y1: cy + 0.021, base: 0.0085, esp: 0.0045, nu: 44, nv: 5, cor: couro, borda: 0.08, tc: 2 }));
  { const A = new THREE.Shape(), r = (o, w, h, q) => { o.moveTo(-w + q, -h); o.lineTo(w - q, -h); o.quadraticCurveTo(w, -h, w, -h + q); o.lineTo(w, h - q); o.quadraticCurveTo(w, h, w - q, h); o.lineTo(-w + q, h); o.quadraticCurveTo(-w, h, -w, h - q); o.lineTo(-w, -h + q); o.quadraticCurveTo(-w, -h, -w + q, -h); }; r(A, 0.025, 0.0235, 0.006); const B = new THREE.Path(); r(B, 0.0185, 0.017, 0.004); A.holes.push(B); const f = new THREE.ExtrudeGeometry(A, { depth: 0.0028, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 5 }); f.clearGroups(); K.push(encosta(T, pinta(plana(f), '#a89668'), 0, cy, 0.0145), encosta(T, pinta(plana(new THREE.CylinderGeometry(0.0016, 0.0016, 0.03, 8).rotateZ(Math.PI / 2)), '#b9a878').translate(0.006, 0, 0), 0, cy, 0.0185)); }
  F.push(encosta(T, caixa(0.009, 0.05, 0.006, 0.002, couro, 2), 0.33, cy, 0.0135), encosta(T, caixa(0.009, 0.05, 0.006, 0.002, couro, 2), -0.62, cy, 0.0135));
  for (const [a, w] of [[1.25, 0.05], [2.35, 0.09], [-2.4, 0.09]]) { F.push(encosta(T, caixa(w, 0.085, 0.036, 0.008, cor), a, cy - 0.012, 0.03), encosta(T, caixa(w + 0.003, 0.034, 0.039, 0.007, esc), a, cy + 0.016, 0.0305)); K.push(encosta(T, pinta(plana(new THREE.CylinderGeometry(0.0055, 0.006, 0.004, 14).rotateX(Math.PI / 2)), '#26282a'), a, cy + 0.006, 0.052)); }
  // Calça: bolsos cargo, coldre na coxa e joelheiras
  const PL = perna(b, 'L'), PR = perna(b, 'R'), calca = look.calca, faixa = (p, a, w, y, h, base, cor2 = esc, osso) => p.placa({ a, meia: () => w, y0: y - h / 2, y1: y + h / 2, base, esp: 0.003, nu: 16, nv: 3, cor: cor2, borda: 0.2, tc: 1 }, osso);
  for (const [p, s] of [[PL, 1], ...(look.coldre ? [] : [[PR, -1]])]) { const y = J.thighL[2] - 0.24, a = s * 1.45; F.push(p.placa({ a, meia: () => 0.066, y0: y - 0.078, y1: y + 0.072, base: -0.002, esp: 0.013, nu: 16, nv: 14, cor: calca, borda: 0.09 }), p.placa({ a, meia: () => 0.069, y0: y + 0.032, y1: y + 0.082, base: 0.0075, esp: 0.0055, nu: 16, nv: 6, cor: calca, borda: 0.1 })); for (const q of [-0.5, 0.5]) K.push(p.poe(pinta(plana(new THREE.CylinderGeometry(0.0052, 0.0055, 0.003, 14).rotateX(Math.PI / 2)), '#2b2822'), a + q, y + 0.044, 0.0135)); }
  if (look.coldre) { const y = J.thighR[2] - 0.18; F.push(PR.placa({ a: -1.5, meia: () => 0.056, y0: y - 0.1, y1: y + 0.085, base: 0.004, esp: 0.006, nu: 16, nv: 12, cor: esc, borda: 0.1 })); K.push(PR.poe(caixa(0.074, 0.15, 0.036, 0.012, '#1b1d1c'), -1.5, y, 0.026), PR.poe(caixa(0.031, 0.075, 0.028, 0.009, '#26282a').rotateZ(0.22), -1.68, y + 0.098, 0.027), PR.poe(caixa(0.062, 0.026, 0.041, 0.006, '#101112'), -1.5, y + 0.062, 0.026)); for (const dy of [0.04, -0.06]) for (const a of [0, 1.5708, 3.1416]) F.push(faixa(PR, a, 0.075, y + dy, 0.027, 0.003)); F.push(PR.poe(caixa(0.034, 0.17, 0.005, 0.0015, esc, 1), -1.42, y + 0.15, 0.01)); }
  if (look.joelheira) for (const [p, l] of [[PL, 'L'], [PR, 'R']]) { const y = J['shin' + l][2] + 0.005; F.push(p.placa({ a: 0, meia: (t) => 0.062 + 0.012 * t, y0: y - 0.085, y1: y + 0.085, base: 0.002, esp: 0.016, nu: 18, nv: 16, cor: esc, borda: 0.13 }, 'shin')); K.push(p.placa({ a: 0, meia: (t) => 0.043 + 0.012 * t, y0: y - 0.062, y1: y + 0.062, base: 0.012, esp: 0.017, nu: 18, nv: 16, cor: '#242625', borda: 0.2 }, 'shin'), p.placa({ a: 0, meia: () => 0.03, y0: y - 0.03, y1: y + 0.03, base: 0.0255, esp: 0.006, nu: 12, nv: 10, cor: '#2f3130', borda: 0.25 }, 'shin')); for (const dy of [0.055, -0.055]) for (const a of [1.5708, 3.1416, -1.5708]) F.push(faixa(p, a, 0.075, y + dy, 0.024, 0.002, esc, 'shin')); }
  if (DET < 1) return costura(T, [...F, ...K]);
  b.colete = [vestir(b, T, M.cordura, F), vestir(b, T, M.polimero, K)]; b.tronco = T;
}

export function coleteLeve(b, look) { DET = 0.3; try { return colete(b, look); } finally { DET = 1; } }

// Peça rígida presa num osso; posições no corpo em repouso
function prende(b, osso, m, lista) { const [, x, y, z] = b.J[osso], novo = Array.isArray(lista), o = new THREE.Mesh(novo ? mergeGeometries(lista) : lista, m); if (novo) o.geometry.translate(-x, -y, -z); o.castShadow = o.receiveShadow = true; b.bones[osso].add(o); return o; }

export function fones(b, pronto = null) {
  if (pronto) return prende(b, 'head', materiais().polimero, pronto);
  const g = b.perto.geometry, P = g.attributes.position.array, tp = g.attributes.tp.array, ey = b.J.palpebra?.[2] ?? b.J.head[2] + 0.09, M = materiais(); let mx = 0, mz = 0; for (let i = 0; i < P.length / 3; i++) if ((tp[i * 4] === 0 || tp[i * 4] === 7) && Math.abs(P[i * 3 + 1] - ey + 0.02) < 0.03 && P[i * 3] > mx) { mx = P[i * 3]; mz = P[i * 3 + 2]; }
  const L = [], y = ey - 0.022, x = mx - 0.004; for (const s of [-1, 1]) {
    const casca = new THREE.LatheGeometry([[0.0001, 0.031], [0.022, 0.03], [0.031, 0.024], [0.035, 0.012], [0.036, 0.002], [0.036, -0.004]].map(([r, h]) => new THREE.Vector2(r, h)), 32).scale(1, 1, 1.28).rotateZ(-s * Math.PI / 2).translate(s * x, y, mz); L.push(pinta(plana(casca), '#3b4238'));
    L.push(pinta(plana(new THREE.TorusGeometry(0.033, 0.0085, 10, 32).scale(1, 1.25, 1).rotateY(Math.PI / 2).translate(s * (x - 0.004), y, mz)), '#131415'), pinta(plana(new RoundedBoxGeometry(0.008, 0.05, 0.02, 2, 0.003).translate(s * (x + 0.026), y + 0.014, mz)), '#17181a'), pinta(plana(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 14).rotateZ(Math.PI / 2).translate(s * (x + 0.031), y - 0.016, mz + 0.008)), '#0f1011'));
  }
  // O arco encosta no que estiver na cabeça: cabelo, boné ou tricô
  const cy = ey + 0.025, raio = new Float32Array(25); for (let i = 0; i < P.length / 3; i++) { if (tp[i * 4] === 2 || P[i * 3 + 1] < ey - 0.02 || Math.abs(P[i * 3 + 2] - mz) > 0.022) continue; const a = Math.atan2(P[i * 3 + 1] - cy, P[i * 3]), r = Math.hypot(P[i * 3], P[i * 3 + 1] - cy); for (let k = 0; k < 25; k++) if (Math.abs((k / 24) * Math.PI - a) < 0.14) raio[k] = Math.max(raio[k], r); }
  const pt = [v3(x + 0.014, y + 0.03, mz)]; for (let k = 2; k <= 22; k += 2) { const a = (k / 24) * Math.PI, r = (raio[k - 1] + raio[k] + raio[k + 1]) / 3 + 0.0085; pt.push(v3(Math.cos(a) * r, cy + Math.sin(a) * r, mz)); } pt.push(v3(-x - 0.014, y + 0.03, mz));
  const band = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt), 48, 0.0046, 8); band.translate(0, 0, -mz).scale(1, 1, 2.2).translate(0, 0, mz); L.push(pinta(plana(band), '#1a1b1c'));
  const hm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v3(x + 0.014, y - 0.02, mz + 0.02), v3(x + 0.008, y - 0.055, mz + 0.05), v3(x * 0.72, y - 0.075, mz + 0.098)]), 20, 0.0022, 6); L.push(pinta(plana(hm), '#101112'), pinta(plana(new THREE.SphereGeometry(0.0085, 14, 10).scale(1.3, 0.8, 0.9).translate(x * 0.7, y - 0.075, mz + 0.1)), '#0c0d0e'));
  return prende(b, 'head', M.polimero, L);
}

export const OPERADOR = { sexo: 'm', tom: 0.4, etnia: [0.65, 0.3, 0.05], idade: 0.25, forte: 0.5, peso: -0.05, tracos: { mandibula: 0.5, serio: 0.3, rosto_quadrado: 0.3 }, cabelo: 'curto', corCabelo: '#1a1512', barba: 'rala', fio: 0.7, olhos: '#5d6b4a', sobrancelha: 1, blusa: 'social', corBlusa: '#6d2c26', corBlusa2: '#201d1e', estampa: 6, manga: 0.38, baixo: 'calca', cargo: true, corBaixo: '#4d4938', pes: 'trilha', cano: true, corPes: '#4b3826', cabeca: 'balaclava', corCabeca: '#232527', luvas: 'couro', corLuva: '#1f1c1a', altura: 1.0 };
const COLETE_OPERADOR = { colete: '#8f7d5d', fita: '#7a694b', time: '#1f8d86', nome: 'MARÉ', cinto: '#4a3220', calca: '#4d4938' };

export class Operador extends Boneco {
  constructor() {
    super(OPERADOR, 'perto'); colete(this, COLETE_OPERADOR);
    this.arma = new THREE.Group(); this.root.add(this.arma); this.coldre = null; this.s = 0; this.atraso = 0; this.tique = 0;
  }
  empunha(id) {
    this.id = id; this.arma.clear(); this.arma.add(buildGun(id, true, { skin: inv.skin(id), knife: inv.knife }));
    // Reserva no coldre da coxa: a pistola escolhida também aparece
    if (this.coldre) for (const o of this.coldre) o.removeFromParent();
    const J = this.J, M = materiais(), x = J.thighR[1] - 0.105, y = J.thighR[2] - 0.17, z = J.thighR[3] + 0.0, L = [caixa(0.05, 0.17, 0.082, 0.014, '#1d1f1e').translate(x, y - 0.03, z), caixa(0.012, 0.024, 0.19, 0.004, '#2c2f2a').translate(x + 0.03, y + 0.03, z), caixa(0.012, 0.024, 0.19, 0.004, '#2c2f2a').translate(x + 0.03, y - 0.05, z)];
    const p = prende(this, 'thighR', M.polimero, L), pist = id === 'vento' ? 'trovao' : 'vento', g = buildGun(pist, true, { skin: inv.skin(pist) }); g.rotation.set(-Math.PI / 2, 0, 0); g.position.set(x - J.thighR[1], y + 0.05 - J.thighR[2], z - J.thighR[3] - 0.045); this.bones.thighR.add(g); this.coldre = [p, g];
  }
  /** olha: [guinada, inclinação] para onde o ponteiro está */
  posa(dt, olha = [0, 0]) {
    this.t += dt; this.s = (this.s || 0) + dt; const t = this.t, r = Math.sin(t * 1.35), b = Math.sin(t * 0.43), E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), info = GUN_INFO[this.id], pist = info.hold === 'pistol', faca = info.hold === 'knife';
    this.oy = damp(this.oy || 0, clamp(olha[0], -0.7, 0.7), 3.5, dt); this.op = damp(this.op || 0, clamp(olha[1], -0.3, 0.3), 3.5, dt); this.rosto(dt, { olho: [clamp(olha[0] - this.oy, -0.4, 0.4) + this.olhar[0] * 0.3, clamp(olha[1] - this.op, -0.2, 0.2) + this.olhar[1] * 0.3] });
    const h = this.bones.hips; h.position.set(0.014 + b * 0.012, 0.93 + this.q0 + r * 0.0015, this.qz); this.set('hips', E(0.01, 0.16, -0.025 - b * 0.012)); this.set('spine', E(0.02, 0.08, 0.012)); this.set('chest', E(-0.02 + r * 0.012, -0.02 + this.oy * 0.12, 0.012 + b * 0.006)); this.set('neck', E(0.1 + this.op * 0.4, this.oy * 0.45, 0)); this.set('head', E(0.05 + this.op, this.oy, b * 0.02));
    for (const [k, sg] of [['L', 1], ['R', -1]]) { this.ik('leg' + k, v3(sg * 0.15 + 0.01, this.pe0, sg > 0 ? 0.09 : -0.06), v3(sg * 0.2, 0, 1)); this.set('foot' + k, E(0, sg * 0.3 + 0.05, 0)); }
    // Arma cruzada na frente do peito, cano para baixo
    const peito = this.where('chest', v3()), B = pist ? v3(0.05, -0.06, 0.36) : faca ? v3(-0.16, -0.09, 0.33) : v3(-0.13, -0.085, 0.35), g = this.arma; B.y += r * 0.006; g.position.copy(peito).add(B);
    const cano = pist ? v3(0.5, -0.42, 0.75) : faca ? v3(0.62, 0.42, 0.45) : v3(0.86, -0.36 - b * 0.012, 0.3), cima = pist ? v3(0.1, 1, 0.1) : faca ? v3(-0.4, 0.8, 0) : v3(0.18, 0.9, 0.42); cano.normalize(); const X = v3().crossVectors(cano.clone().negate(), cima).negate().normalize(), Y = v3().crossVectors(cano.clone().negate(), X).normalize(); if (Y.dot(cima) < 0) { Y.negate(); X.negate(); } g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X.crossVectors(Y, cano.clone().negate()).normalize(), Y, cano.clone().negate()));
    const G = (x, y, z) => v3(x, y, z).applyQuaternion(g.quaternion).add(g.position), D = (x, y, z) => v3(x, y, z).applyQuaternion(g.quaternion);
    // Mão direita no punho, esquerda no guarda-mão
    this.ik('armR', G(0.022, -0.075, 0.07), v3(-0.9, -0.55, -0.15)); this.mao('R', D(-0.1, -0.05, -1).normalize(), D(1, 0.15, 0).normalize()); this.dedos('R', 1.25);
    if (faca) { this.ik('armL', peito.clone().add(v3(0.27, -0.36, 0.12)), v3(0.8, -0.2, -0.7)); this.mao('L', v3(0.05, -0.8, 0.5).normalize(), v3(1, 0.2, 0.1)); this.dedos('L', 0.6); } else { const f = pist ? G(-0.03, -0.075, 0.055) : G(-0.012, info.front[0] - 0.062, info.front[1] + 0.06); this.ik('armL', f, v3(1.7, -0.3, 0.3)); this.mao('L', (pist ? D(0.25, 0.1, -1) : D(0.62, 0.42, -0.66)).normalize(), (pist ? D(-1, 0.1, 0) : D(-0.45, -0.85, 0.1)).normalize()); this.dedos('L', pist ? 1.1 : 0.85); }
  }
}
