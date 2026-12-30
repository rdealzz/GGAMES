import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { refletir } from '../../rendering/reflexo.js';
import { RUA } from './carModel.js';

// Rodas da oficina: mesmos números que em cars.js
export const RODAS = {
  original: null,
  estrela: { nome: 'Estrela', n: 5, w: 0.036, abre: 0.25, cor: '#8f949a', aro: '#b9bec3', fundo: 0.3 },
  leque: { nome: 'Leque', n: 10, par: 0.13, w: 0.0105, cor: '#1c1e21', aro: '#8d9196', fundo: 0.28, junto: 0.3 },
  seis: { nome: 'Seis forjada', n: 6, w: 0.027, abre: 0.4, cor: '#b98a45', aro: '#b98a45', fundo: 0.2 },
  helice: { nome: 'Hélice', n: 9, w: 0.017, abre: 0.6, torto: 0.5, cor: '#2a2d31', aro: '#c4c8cc', fundo: 0.35 },
  malha: { nome: 'Malha', n: 14, par: 0.21, w: 0.0065, cor: '#c7a14f', aro: '#d5d8db', fundo: 0.32, junto: -0.9 },
  funda: { nome: 'Tala funda', n: 5, par: 0.24, w: 0.017, cor: '#d5d8db', aro: '#e2e4e6', fundo: 0.75, junto: 0.35 },
};

// Pinta a peça inteira com cor, aspereza e metal
export function tone(g, color, rough, metal) {
  g = g.index ? g : g; const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), rm = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); rm.set([rough, metal], i * 2); }
  g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('rm', new THREE.BufferAttribute(rm, 2));
  return g.index ? g.toNonIndexed() : g;
}
const smooth = (g) => g;
export const qualidade = (q) => { leve = q; };
let leve = 1; // 1 = roda cheia; menor = versão para longe
export const lathe = (pts, seg) => { seg = Math.max(14, Math.round(seg * leve)); const g = new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), seg); return g.rotateZ(-Math.PI / 2); }; // eixo da roda = x, fora = +x

// Barra lisa que acompanha uma curva: usada nos raios.
export function bar(path, half, thick, steps = 9, ring = 12) {
  if (leve < 1) { steps = 2; ring = 5; }
  const pos = [], idx = [], P = new THREE.Vector3(), Q = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), N = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; path(t, P); path(Math.min(1, t + 0.02), Q); path(Math.max(0, t - 0.02), T); T.subVectors(Q, T).normalize(); S.crossVectors(X, T).normalize(); N.crossVectors(T, S);
    const w = half(t), h = thick(t);
    for (let k = 0; k < ring; k++) { const a = (k / ring) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.62, u = Math.sign(c) * Math.abs(c) ** e * w, v = Math.sign(s) * Math.abs(s) ** e * h; pos.push(P.x + S.x * u + N.x * v, P.y + S.y * u + N.y * v, P.z + S.z * u + N.z * v); }
  }
  for (let i = 0; i < steps; i++) for (let k = 0; k < ring; k++) { const a = i * ring + k, b = i * ring + ((k + 1) % ring); idx.push(a, a + ring, b, b, a + ring, b + ring); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}

// `est`: { n: raios, par: abertura do par, w: largura, cor, aro, fundo: concavidade, torto }
export function buildWheel(R, W, est, side, qual = 1) {
  leve = qual;
  const ak = est.aroK || 0.755, rim = R * ak, B = rim / 0.755, h = W / 2, spin = [], stat = [];
  const tyre = lathe([[rim - 0.004, -h * 0.72], [rim + 0.012, -h * 0.86], [rim + (R - rim) * 0.43, -h * 1.0], [R * 0.95, -h * 0.96], [R * 0.985, -h * 0.84], [R, -h * 0.6], [R, -h * 0.35], [R - 0.006, -h * 0.33], [R - 0.006, -h * 0.29], [R, -h * 0.27], [R, h * 0.27], [R - 0.006, h * 0.29], [R - 0.006, h * 0.33], [R, h * 0.35], [R, h * 0.6], [R * 0.985, h * 0.84], [R * 0.95, h * 0.96], [rim + (R - rim) * 0.43, h * 1.0], [rim + 0.012, h * 0.86], [rim - 0.004, h * 0.72]], 56);
  spin.push(tone(smooth(tyre), '#242526', 0.86, 0));
  // Pneu de terra: gomos no piso e garras no ombro
  if (est.terra && leve === 1) { const n = 34, g = []; for (let i = 0; i < n; i++) for (const [x, w, d, o, r, t] of [[-0.26, 0.4, 0.62, 0, 1.0, 0.3], [0.26, 0.4, 0.62, 0.5, 1.0, -0.3], [-0.8, 0.34, 0.6, 0.25, 0.985, 0], [0.8, 0.34, 0.6, 0.75, 0.985, 0]]) { const a = ((i + o) / n) * Math.PI * 2, L = (Math.PI * 2 * R) / n; g.push(new THREE.BoxGeometry(w * h, 0.026, d * L).rotateY(t).rotateZ(x < -0.5 ? 0.16 : x > 0.5 ? -0.16 : 0).translate(x * h, R * r + 0.0, 0).rotateX(a)); } spin.push(tone(mergeGeometries(g.map((q) => q.toNonIndexed())), '#0f0f10', 0.9, 0)); }
  const lip = est.aro || est.cor;
  spin.push(tone(lathe([[rim * 0.86, -h * 0.75], [rim * 0.9, h * 0.1], [rim * 0.915, h * 0.62], [rim * 0.94, h * 0.76], [rim * 0.975, h * 0.83], [rim + 0.003, h * 0.83], [rim + 0.008, h * 0.78]], 56), lip, 0.3, 0.85));
  const deep = est.fundo ?? 0.35, hub = R * 0.15;
  const x = (r) => h * (0.74 - deep * (1 - Math.min(1, Math.max(0, (r - hub) / (rim * 0.86 - hub))) ** 1.6));
  for (const E of [est, ...(est.extra ? [{ ...est, ...est.extra }] : [])]) for (let i = 0; i < E.n; i++) for (const s of E.par ? [-1, 1] : [0]) {
    const a0 = ((i + (E.meio || 0)) / E.n) * Math.PI * 2, par = E.par || 0, cl = E.junto ?? 0.25;
    const ang = (t) => a0 + s * par * (cl + (1 - cl) * t) + (est.torto || 0) * t * side;
    spin.push(tone(bar((t, o) => { const r = hub * 0.6 + (rim * 0.93 - hub * 0.6) * t, a = ang(t); return o.set(x(r), Math.cos(a) * r, Math.sin(a) * r); },
      (t) => E.w * (1 + (est.abre ?? 0.1) * t + 0.55 * Math.max(0, t - 0.82) * 5 * 0.4), (t) => 0.014 + 0.007 * (1 - t)), est.cor, est.q ?? 0.32, est.m ?? 0.8));
  }
  spin.push(tone(lathe([[0.0001, h * (0.74 - deep) + 0.022], [hub * 0.42, h * (0.74 - deep) + 0.021], [hub * 0.52, h * (0.74 - deep) + 0.012], [hub, h * (0.74 - deep) + 0.008], [hub * 1.12, h * (0.74 - deep) - 0.012], [hub * 1.1, -h * 0.4]], 32), est.cor, 0.35, 0.8));
  spin.push(tone(new THREE.SphereGeometry(hub * 0.36, 16, 8).scale(0.16, 1, 1).translate(h * (0.74 - deep) + 0.022, 0, 0), est.miolo || '#ffc21a', 0.3, 0.6));
  if (leve === 1) for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.6; spin.push(tone(new THREE.CylinderGeometry(0.008, 0.009, 0.02, 8).rotateZ(Math.PI / 2).translate(h * (0.74 - deep) + 0.012, Math.cos(a) * hub * 0.76, Math.sin(a) * hub * 0.76), '#9aa0a6', 0.3, 1)); }
  // Freio: disco furado e pinça
  stat.push(tone(lathe([[B * 0.2, -0.012], [B * 0.2, 0.016], [B * 0.3, 0.017], [B * 0.32, 0.006], [B * 0.6, 0.006], [B * 0.605, 0.002], [B * 0.605, -0.012]], 40), '#4d5054', 0.42, 0.95));
  const sh = new THREE.Shape(); const a1 = 0.52, r0 = B * 0.42, r1 = B * 0.66; sh.absarc(0, 0, r1, -a1, a1, false); sh.absarc(0, 0, r0, a1 * 0.94, -a1 * 0.94, true); sh.closePath();
  stat.push(tone(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 12 }).rotateY(Math.PI / 2).rotateX(0.35).translate(-0.02, 0, 0), est.pinca || '#c81f1a', 0.35, 0.1));
  const prep = (list) => { const g = mergeGeometries(list); g.translate(0, 0, 0); if (side < 0) { g.scale(-1, 1, 1); const p = g.attributes; for (const k in p) { const a = p[k], s = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let q = 0; q < s; q++) { const u = a.array[(i + 1) * s + q]; a.array[(i + 1) * s + q] = a.array[(i + 2) * s + q]; a.array[(i + 2) * s + q] = u; } } } return g; };
  return { spin: prep(spin), stat: prep(stat) };
}

let mat = null;
export function wheelMaterial() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm;varying vec2 vRm;varying vec3 vW,vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm=rm;vW=position;vWn=normal;');
    // Borracha com frisos na lateral e sulcos na banda, disco de freio riscado e furado, pó de freio no fundo do aro
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vRm;varying vec3 vW,vWn; float gB,gRu; float hw(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float nw(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hw(i),hw(i+vec2(1,0)),f.x),mix(hw(i+vec2(0,1)),hw(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float r=length(vW.yz),a=atan(vW.z,vW.y),pw=max(fwidth(vW.x)+fwidth(r),1e-5),lado=smoothstep(.55,.8,abs(vWn.x)),perto=1.-smoothstep(.0012,.004,pw); gB=0.; gRu=vRm.x;
        if(vRm.x>.8){ // pneu
          float cr=r*430.,ri=sin(cr)*.5*smoothstep(.0,.6,sin(r*57.+1.)); gB+=ri*lado*.0009*perto;
          float s=abs(fract(a*11.+abs(vW.x)*9.)-.5); float su=(1.-smoothstep(.03,.09,s))*(1.-lado)*step(.028,abs(vW.x)); gB-=su*.004; diffuseColor.rgb*=1.-su*.75*(1.-smoothstep(.006,.02,pw));
          float po=nw(vec2(a*7.,r*40.))*.6+nw(vec2(a*31.,vW.x*90.))*.4; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.047,.043),.2*po*mix(1.,.45,lado)); gRu=mix(.92,.74,lado)-.14*po*lado; }
        else if(vRm.y>.94&&vRm.x>.4){ // disco de freio
          float k=nw(vec2(r*2600.,a*2.))*.6+nw(vec2(r*900.,a*5.))*.4; gRu=.26+.3*k; diffuseColor.rgb*=.7+.55*k; vec2 q=vec2(a*24./6.2831853+floor(r*42.)*.5,r*42.); float fu=length((fract(q)-.5)*vec2(r*6.2831853/24.*42.,1.)); diffuseColor.rgb*=mix(1.,smoothstep(.13,.2,fu),smoothstep(.5,.9,abs(vWn.x))*(1.-smoothstep(.002,.006,pw))); }
        else if(vRm.y>.5){ float fu=smoothstep(.03,-.06,abs(vW.x)-.05)*.0+(1.-smoothstep(.1,.24,r))*.12; float po=nw(vec2(a*9.,r*60.)); gRu=clamp(vRm.x+.1*(po-.4)+fu,.05,1.); diffuseColor.rgb*=1.-.22*po*smoothstep(.9,.2,abs(vWn.x)); }
      }`)
      .replace('#include <normal_fragment_maps>', '{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(gB)*r1+dFdy(gB)*r2));}')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRu;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRm.y;');
  };
  mat.customProgramCacheKey = () => 'roda'; refletir(mat, RUA);
  return mat;
}
