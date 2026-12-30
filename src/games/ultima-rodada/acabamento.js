import * as THREE from 'three';
import { caixaRuido, ruido3 } from '../../shared/ruido.js';

// Superfície das armas: grão do metal fosfatizado, textura do polímero, aço escovado, veio da madeira e verniz das pinturas.
// Tudo nasce da posição na peça, em metros, então o desgaste tem o mesmo tamanho em qualquer arma.
const RUIDO = `
varying vec3 vO;varying float vG,vA;float gH;
${ruido3('nq')}
float risco(vec3 p,float a){vec2 q=vec2(p.z*cos(a)+p.y*sin(a),p.y*cos(a)-p.z*sin(a));float n=nq(vec3(q.x*26.,q.y*620.,p.x*30.+a));return smoothstep(.86,.95,n)*smoothstep(.45,.7,nq(vec3(q*34.,a*9.)));}
`;
// c: cor, r: rugosidade, m: metal, gH: relevo em metros. vG vale 1 nos chanfros, onde a mão e o coldre gastam primeiro
const TIPO = {
  metal: `float f=nq(vO*820.)*.55+nq(vO*1700.)*.45,s=nq(vO*24.)*.6+nq(vO*70.)*.4;float g=smoothstep(.66,.95,vG*(.3+.72*nq(vO*70.)+.3*nq(vO*330.))),k=max(risco(vO,.3),risco(vO,-.7))*.55;
    c*=(.82+.3*s)*(.9+.2*f*fino);r=clamp(r+(f-.5)*.2*fino+(s-.5)*.26,.12,1.);gH=(f*.00005)*fino;float b=max(g*.7,k*.4);c=mix(c,vec3(.36,.355,.345),b);r=mix(r,.32,b);m=mix(m,1.,b);`,
  poli: `float f=nq(vO*1500.)*.6+nq(vO*2900.)*.4,s=nq(vO*19.)*.6+nq(vO*58.)*.4;float g=vG*smoothstep(.3,.75,nq(vO*80.)*.7+nq(vO*280.)*.3),k=max(risco(vO,.15),risco(vO,1.1));
    c*=.86+.26*s;c+=c*(g*.55+k*.35);r=clamp(r+(f-.5)*.16*fino-(s-.42)*.34-g*.14,.2,1.);gH=smoothstep(.25,.75,f)*.000035*fino;`,
  aco: `float s=nq(vec3(vO.x*1500.,vO.y*1500.,vO.z*26.)),p=nq(vO*21.)*.6+nq(vO*66.)*.4;c*=.86+.2*s+.12*p;r=clamp(r-.06+(s-.5)*.26*fino+(p-.5)*.24,.08,1.);float k=risco(vO,.5);r=mix(r,.5,k*.5);`,
  pau: `vec3 q=vO+.006*vec3(nq(vO*vec3(30.,30.,9.)),nq(vO*vec3(30.,30.,9.)+7.),0.);float w=q.y+q.x*.55+.020*nq(vec3(q.xy*22.,q.z*5.));float a=.5+.5*sin(w*430.+4.5*nq(vec3(q.xy*70.,q.z*9.))),fi=nq(vec3(q.xy*900.,q.z*16.))*.6+nq(vec3(q.xy*2100.,q.z*40.))*.4,p=nq(vec3(vO.xy*1300.,vO.z*60.)),s=nq(vO*15.);a=smoothstep(.1,.95,a);
    c=mix(vec3(.085,.026,.010),vec3(.27,.098,.036),a*.24+fi*.46+s*.3);float po=smoothstep(.70,.88,p)*fino;c*=1.-.55*po;c=mix(c,vec3(.24,.15,.085),.7*vG*smoothstep(.45,.75,nq(vO*60.)*.6+nq(vO*240.)*.4));r=.40+.2*s-.08*a+.12*po;gH=-po*.00005-(1.-a)*.00002;`,
  tinta: `float f=nq(vO*820.),s=nq(vO*24.)*.6+nq(vO*70.)*.4;float g=smoothstep(.8,.88,vG*(.3+.72*nq(vO*70.)+.3*nq(vO*330.))),k=max(risco(vO,.3),risco(vO,-.7))*step(.5,nq(vO*13.));
    lasca=max(g,k*.8);c*=.9+.16*s;c=mix(c,vec3(.34,.335,.325),lasca);r=mix(r+(s-.5)*.12,.38,lasca);m=mix(m,.95,lasca);gH=-lasca*.00008;`,
};
// Versão leve (shared/leve.js): a mancha grande, o gasto das quinas e, na madeira, o veio. Sem grão nem risco
const SO_LEVE = {
  metal: `float s=nq(vO*24.),b=smoothstep(.66,.95,vG*(.5+.6*nq(vO*70.)))*.7;c*=.84+.3*s;r=clamp(r+(s-.5)*.2,.2,1.);c=mix(c,vec3(.36,.355,.345),b);r=mix(r,.32,b);m=mix(m,1.,b);`,
  poli: `float s=nq(vO*40.),g=vG*smoothstep(.3,.75,nq(vO*110.));c*=.88+.22*s;c+=c*g*.55;r=clamp(r-(s-.42)*.25-g*.14,.25,1.);`,
  aco: `float s=nq(vec3(vO.x*1500.,vO.y*1500.,vO.z*26.));c*=.92+.2*s;r=clamp(r-.03,.15,1.);`,
  pau: `vec3 q=vO;float w=q.y+q.x*.55+.020*nq(vec3(q.xy*22.,q.z*5.)),a=smoothstep(.1,.95,.5+.5*sin(w*430.+2.2)),fi=nq(vec3(q.xy*900.,q.z*16.));c=mix(vec3(.085,.026,.010),vec3(.27,.098,.036),a*.24+fi*.46+.15);c=mix(c,vec3(.24,.15,.085),.35*vG);r=.46-.08*a;`,
  tinta: `float s=nq(vO*24.);lasca=smoothstep(.8,.88,vG*(.45+.8*nq(vO*70.)));c*=.9+.16*s;c=mix(c,vec3(.34,.335,.325),lasca);r=mix(r,.38,lasca);m=mix(m,.95,lasca);`,
};
/** Dá a um material a superfície `tipo`. `cor` é um trecho opcional que troca a cor de base (pinturas) */
export function acabar(mat, tipo, cor = '', extra = null, chave = '') {
  mat.onBeforeCompile = (s) => {
    extra?.(s); s.uniforms.caixaR = caixaRuido;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 gasto;varying vec3 vO;varying float vG,vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vG=gasto.x;vA=gasto.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nfloat gR,gM,lasca;' + RUIDO)
      .replace('#include <map_fragment>', '').replace('#include <color_fragment>', `{ float px=length(fwidth(vO)),fino=1.-smoothstep(.0006,.0022,px); vec3 c=diffuseColor.rgb; float r=roughness,m=metalness; gH=0.; lasca=0.; ${cor}
#ifdef LEVE
${SO_LEVE[tipo]} float sj=(1.-smoothstep(.3,.85,vA))*.78;
#ifdef LEVE_VERNIZ
r*=.6;
#endif
#else
${TIPO[tipo]} float sj=(1.-smoothstep(.3,.85,vA))*(.55+.45*nq(vO*160.));
#endif
 c=mix(c,c*.35+vec3(.016,.013,.010),sj*.75); r=mix(r,.92,sj*.6); m*=1.-sj*.6; diffuseColor.rgb=c; gR=r; gM=m; }`) // canto fundo junta pó e óleo seco
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', '\n#ifndef LEVE\n{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 g=sign(dt)*(dFdx(gH)*r1+dFdy(gH)*r2);normal=normalize(abs(dt)*normal-g);}\n#endif\n')
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal=normalize(nonPerturbedNormal+sin(vO.yzx*640.+sin(vO.zxy*910.))*.012);\n#endif')
      .replace('#include <aomap_fragment>', '{float o=smoothstep(.0,.95,vA);reflectedLight.indirectDiffuse*=o;reflectedLight.indirectSpecular*=o*o;}')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-lasca;\n#endif');
  };
  mat.customProgramCacheKey = () => 'arma' + tipo + chave;
  return mat;
}

// Normais de peça usinada: a face grande manda na quina, e o chanfro vira uma curva lisa que pega luz
export function alisar(g, corte = 0.72) {
  const p = g.attributes.position, n = p.count, M = new Map(), prox = new Int32Array(n).fill(-1), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), out = new Float32Array(n * 3);
  const nx = new Float32Array(n / 3), ny = new Float32Array(n / 3), nz = new Float32Array(n / 3), ar = new Float32Array(n / 3);
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); const l = b.length() || 1e-12, f = i / 3; nx[f] = b.x / l; ny[f] = b.y / l; nz[f] = b.z / l; ar[f] = l;
    for (let k = 0; k < 3; k++) { const j = i + k, q = Math.round(p.getX(j) * 4e4) * 73856093 ^ Math.round(p.getY(j) * 4e4) * 19349663 ^ Math.round(p.getZ(j) * 4e4) * 83492791; prox[j] = M.has(q) ? M.get(q) : -1; M.set(q, j); }
  }
  for (const j0 of M.values()) {
    const l = []; for (let j = j0; j >= 0; j = prox[j]) l.push(j);
    for (const j of l) { const f = (j / 3) | 0; let x = 0, y = 0, z = 0; for (const k of l) { const e = (k / 3) | 0; if (nx[e] * nx[f] + ny[e] * ny[f] + nz[e] * nz[f] > corte) { x += nx[e] * ar[e]; y += ny[e] * ar[e]; z += nz[e] * ar[e]; } } const q = Math.hypot(x, y, z) || 1; out[j * 3] = x / q; out[j * 3 + 1] = y / q; out[j * 3 + 2] = z / q; }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}

// Marcações gravadas: número de série, calibre e seletor. Um só desenho para todas as armas
let grav = null;
const LINHAS = { vento: ['GLOCK-18', 'GG ARMAS · 9 mm · Nº 041772'], trovao: ['DESERT EAGLE', 'GG ARMAS · .50 · Nº 008316'], brisa: ['UMP-45', 'CAL. .45 · Nº 220518'], falcao: ['M4A4', 'CAL. 5,56 mm · Nº 117204'], marreta: ['AK-47', 'CAL. 7,62 mm · Nº 063951'], arpao: ['AWP', 'CAL. .338 · Nº 000427'],
  cochicho: ['USP-S', 'GG ARMAS · .45 · Nº 058130'], marimbondo: ['MP7', 'CAL. 4,6 mm · Nº 330917'], sombra: ['M4A1-S', 'CAL. 5,56 mm · Nº 102286'], lince: ['AUG A2', 'CAL. 5,56 mm · Nº 081445'], agulha: ['SSG 08', 'CAL. 7,62 mm · Nº 007763'], tranco: ['NOVA', 'CAL. 12 · Nº 049301'], muralha: ['M249', 'CAL. 5,56 mm · Nº 011058'] };
const ONDE = { vento: [0.052, 0.0605, -0.1, 0.01345], trovao: [0.062, 0.0565, -0.165, 0.01555], brisa: [0.056, 0.033, 0.026, 0.0182], falcao: [0.066, 0.0555, -0.005, 0.0192], marreta: [0.05, 0.031, 0.052, 0.0159], arpao: [0.062, 0.0585, -0.115, 0.0172],
  cochicho: [0.046, 0.0565, -0.115, 0.01385], marimbondo: [0.052, 0.0395, -0.057, 0.0183], sombra: [0.066, 0.0555, -0.005, 0.0192], lince: [0.06, 0.05, -0.03, 0.0212], agulha: [0.05, 0.061, -0.122, 0.0171], tranco: [0.056, 0.049, 0.052, 0.0183], muralha: [0.06, 0.034, -0.158, 0.0213] }; // largura, y, z, meia espessura
export function gravura(id) {
  if (!LINHAS[id]) return null;
  if (!grav) {
    const c = document.createElement('canvas'); c.width = 1024; const k = Object.keys(LINHAS); c.height = k.length * 170; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.textBaseline = 'middle';
    k.forEach((q, i) => { const y = i * 170; x.font = "800 78px 'Archivo Variable', Arial, sans-serif"; x.fillText(LINHAS[q][0], 10, y + 52); x.font = "600 41px 'Archivo Variable', Arial, sans-serif"; x.fillText(LINHAS[q][1], 12, y + 122); });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; grav = { k, m: new THREE.MeshStandardMaterial({ color: 0xc9c7c0, roughness: 0.55, metalness: 0.1, alphaMap: t, transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
  }
  const [w, y, z, e] = ONDE[id], i = grav.k.indexOf(id), h = w * (170 / 760), l = [];
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(w, h).toNonIndexed(), uv = g.attributes.uv; for (let n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) * (760 / 1024), 1 - (i + 1 - uv.getY(n)) / grav.k.length); g.rotateY((s * Math.PI) / 2).translate(s * e, y, z); l.push(g); }
  return { l, m: grav.m };
}
