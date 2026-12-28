import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { lerBytes } from './util.js';

// Lê as malhas compactadas que `npm run esculpir` gera.
export async function loadMeshes(url) {
  let buf = (await lerBytes(url)).buffer;
  // Arquivos menores: vêm em gzip e o navegador abre
  if (new Uint8Array(buf, 0, 2)[0] === 0x1f) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl;
  const out = {};
  await MeshoptDecoder.ready;
  for (const [k, m] of Object.entries(head)) {
    if (m.v2) { out[k] = aberta(m, buf, base); continue; }
    const g = new THREE.BufferGeometry(), q = new Int16Array(buf, base + m.pos, m.n * 3), pos = new Float32Array(m.n * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = (q[i] / (m.fino ? 32764 : 32767)) * m.R;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.fino ? new Int16Array(buf, base + m.nrm, m.n * 3) : new Int8Array(buf, base + m.nrm, m.n * 3), 3, true));
    g.setIndex(new THREE.BufferAttribute(m.n > 65535 ? new Uint32Array(buf, base + m.idx, m.tri) : new Uint16Array(buf, base + m.idx, m.tri), 1));
    if (m.si !== undefined) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, base + m.si, m.n * 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, base + m.sw, m.n * 4), 4, true));
    }
    g.userData = { mat: new Uint8Array(buf, base + m.mat, m.n), ao: new Uint8Array(buf, base + m.ao, m.n) };
    out[k] = g;
  }
  return out;
}

// Formato comprimido de tools/compacta.mjs
function aberta(m, buf, base) {
  const V = ([o, l], s) => { const t = new Uint8Array(m.n * s); MeshoptDecoder.decodeVertexBuffer(t, m.n, s, new Uint8Array(buf, base + o, l)); return t; };
  const A = V(m.a, 8), a16 = new Int16Array(A.buffer), pos = new Float32Array(m.n * 3), mat = new Uint8Array(m.n), ao = new Uint8Array(m.n), k = m.R / 32767, ix = new Uint32Array(m.tri);
  for (let i = 0; i < m.n; i++) { pos[i * 3] = a16[i * 4] * k; pos[i * 3 + 1] = a16[i * 4 + 1] * k; pos[i * 3 + 2] = a16[i * 4 + 2] * k; mat[i] = A[i * 8 + 6]; ao[i] = A[i * 8 + 7]; }
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ix.buffer), m.tri, 4, new Uint8Array(buf, base + m.i[0], m.i[1]));
  const g = new THREE.BufferGeometry(), nb = V(m.b, m.fino ? 8 : 4);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.fino ? new Int16Array(nb.buffer) : new Int8Array(nb.buffer), 4, true));
  if (m.c) {
    const w = V(m.d, 4); // os pesos vêm arredondados: a soma volta a dar exatamente 1
    for (let i = 0; i < w.length; i += 4) { const t = w[i] + w[i + 1] + w[i + 2] + w[i + 3] || 1; let r = 255; for (let k = 1; k < 4; k++) r -= w[i + k] = Math.round((w[i + k] * 255) / t); w[i] = r; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(V(m.c, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true));
  }
  if (m.e) g.setAttribute('extra', new THREE.BufferAttribute(V(m.e, 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(m.n > 65535 ? ix : new Uint16Array(ix), 1));
  g.userData = { mat, ao };
  return g;
}

// [cor, rugosidade, metal, tecido] na mesma ordem de `M` em tools/esculpir.mjs
const PAL = [['#4b4d47', 0.92, 0, 1], ['#3f413d', 0.93, 0, 1], ['#2b2a28', 0.8, 0, 0.7], ['#3a3128', 0.72, 0, 0.35], ['team', 0.9, 0, 0.9], ['pouch', 0.9, 0, 0.9], ['helmet', 0.7, 0, 0.45], ['#1a1b1d', 0.5, 0.15, 0.1], ['#a9795a', 0.6, 0, 0], ['#232426', 0.95, 0, 0.9], ['#0b1216', 0.08, 0.3, 0], ['band', 0.75, 0, 0.6], ['#141413', 0.9, 0, 0.2], ['#26251f', 0.85, 0, 0.8], ['#1c1c1d', 0.7, 0, 0.2]];
export const TEAM_CLOTH = {
  mare: { team: '#2a5350', pouch: '#3f5049', helmet: '#335e5a', band: '#4fe0d2', '#4b4d47': '#58625e', '#3f413d': '#454b49' },
  brasa: { team: '#7d4426', pouch: '#5d4735', helmet: '#8d4d2a', band: '#ff8a3d', '#4b4d47': '#5f5348', '#3f413d': '#483f37' },
};
export function dress(geo, team, over = {}) {
  const { mat, ao } = geo.userData, n = mat.length, col = new Float32Array(n * 3), sf = new Uint8Array(n * 4), c = new THREE.Color(), T = TEAM_CLOTH[team];
  const cols = PAL.map(([k], i) => new THREE.Color(over[i] || T[k] || k));
  for (let i = 0; i < n; i++) {
    const p = PAL[mat[i]], a = Math.pow(ao[i] / 255, 1.25);
    c.copy(cols[mat[i]]);
    col.set([c.r * a, c.g * a, c.b * a], i * 3);
    sf.set([p[1] * 255, p[2] * 255, p[3] * 255, ao[i]], i * 4);
  }
  const g = new THREE.BufferGeometry();
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(geo.index);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('surf', new THREE.BufferAttribute(sf, 4, true));
  return g;
}

// Tecido tramado e manchado, projetado na pose de montagem para não escorregar quando o corpo dobra.
// `still` é a mão em primeira pessoa: ganha relevo de trama, pregas finas e costuras. `lado` -1 = esquerda.
export function clothMaterial(scale = 1, still = false, lado = 1) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf;varying vec4 vS;varying vec3 vR;varying vec3 vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=surf;vR=position;vRN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vS;varying vec3 vR;varying vec3 vRN;
      float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float weave(vec2 p){return sin(p.x)*sin(p.y);}
      float gWv,gFade;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 w=abs(vRN);w/=w.x+w.y+w.z; vec3 q=vR*${(1500 * scale).toFixed(1)};
        gFade=1./(1.+dot(fwidth(q),vec3(.45))*dot(fwidth(q),vec3(.45)));
        gWv=(weave(q.yz)*w.x+weave(q.xz)*w.y+weave(q.xy)*w.z)*gFade*vS.z;
        float cam=nn(vR*vec3(17.,21.,17.)*${scale.toFixed(2)}+3.)*.65+nn(vR*47.*${scale.toFixed(2)})*.35;
        diffuseColor.rgb*=mix(1.,mix(.62,1.32,smoothstep(.36,.62,cam)),vS.z*.8);
        diffuseColor.rgb*=1.+gWv*.3; diffuseColor.rgb*=.86+.28*nn(vR*230.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vS.x+gWv*.12+(nn(vR*90.)-.5)*.16,.04,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vS.y;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vS.w*1.7;reflectedLight.indirectSpecular*=vS.w*vS.w;');
    if (still) {
      s.uniforms.lado = { value: lado };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float lado;float gAlt,gCos;')
        .replace('smoothstep(.36,.62,cam)),vS.z*.8)', 'smoothstep(.36,.62,cam)),vS.z*mix(.8,.16,step(vR.z,.03)))')
        .replace('diffuseColor.rgb*=1.+gWv*.3;', `float mao=step(vR.z,.03),x=vR.x*lado; vec2 k=vec2(min(min(abs(x+.0165+(vR.z+.07)*.12),abs(x-.0052)),abs(x-.0255+(vR.z+.07)*.1)),abs(vR.z+.052)-.024);
        float sul=mao*smoothstep(.2,.6,vRN.y)*smoothstep(.002,-.002,k.y),ponto=smoothstep(.0003,.0001,abs(k.x-.0014))*smoothstep(-.1,.35,sin(vR.z*2300.));
        gCos=sul*ponto; float cou=1.-smoothstep(.3,.6,vS.z);
        gAlt=gWv*.00009-sul*exp(-k.x*k.x/4e-7)*.0006+gCos*.00025+(nn(vR*150.)*.6+nn(vR*330.)*.3)*mix(.0007,.0011,cou)*mao+(nn(vR*vec3(60.,60.,110.))+nn(vR*170.)*.4)*.0011*(1.-mao);
        diffuseColor.rgb*=1.-.45*sul*exp(-k.x*k.x/9e-7); diffuseColor.rgb+=gCos*vec3(.09,.085,.075); diffuseColor.rgb*=1.+gWv*.3;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q=-vViewPosition,dx=dFdx(q),dy=dFdy(q),r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); normal=normalize(abs(det)*normal-sign(det)*(dFdx(gAlt)*r1+dFdy(gAlt)*r2)); }`)
        .replace('reflectedLight.indirectDiffuse*=vS.w*1.7;', 'reflectedLight.indirectDiffuse*=vS.w*1.8*(1.+1.1*vS.z*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.));');
      maskOut(s);
    }
  };
  m.customProgramCacheKey = () => 'pano' + scale + still;
  return m;
}
// Alfa 2 avisa o desfoque de movimento para deixar esta peça nítida.
const maskOut = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=2.;'); };
export function noBlur(m) {
  if (m.userData.still) return m;
  m.userData.still = true;
  const old = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => { old?.call(m, s, r); maskOut(s); };
  m.customProgramCacheKey = () => 'nitido' + key();
  return m;
}
