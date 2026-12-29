import * as THREE from 'three';
import { rng } from '../../shared/util.js';

// Mão em primeira pessoa: couro com grão e costura, palma de camurça, pele com poros, pelos e veias, manga de pano.
// Todo o relevo nasce da pose de montagem, então acompanha o dedo quando ele dobra.

// Relevo que se repete sem emenda. RG = inclinação, B = altura, A = segunda altura (poro, trama)
function relevo(n, altura) {
  const H = new Float32Array(n * n), H2 = new Float32Array(n * n), D = new Uint8Array(n * n * 4);
  altura(H, H2, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, a = H[j * n + ((i + 1) % n)] - H[j * n + ((i + n - 1) % n)], b = H[((j + 1) % n) * n + i] - H[((j + n - 1) % n) * n + i];
    D[k * 4] = Math.max(0, Math.min(255, 128 + a * 300)); D[k * 4 + 1] = Math.max(0, Math.min(255, 128 + b * 300)); D[k * 4 + 2] = Math.max(0, Math.min(255, H[k] * 255)); D[k * 4 + 3] = Math.max(0, Math.min(255, H2[k] * 255));
  }
  const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// Células irregulares: a distância entre as duas sementes mais perto desenha a rachadura do couro e as linhas da pele
function celulas(n, q, semente, estica = 1) {
  const r = rng(semente), S = new Float32Array(q * q * 3), o = new Float32Array(n * n * 2); for (let i = 0; i < S.length; i++) S[i] = r();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / n) * q, y = (j / n) * q, cx = Math.floor(x), cy = Math.floor(y); let a = 9, b = 9, id = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const k = (((cy + v + q) % q) * q + ((cx + u + q) % q)) * 3, dx = cx + u + S[k] - x, dy = (cy + v + S[k + 1] - y) * estica, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; id = S[k + 2]; } else if (d < b) b = d; }
    o[(j * n + i) * 2] = b - a; o[(j * n + i) * 2 + 1] = id;
  }
  return o;
}
const passo = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let T = null;
function texturas() {
  if (T) return T;
  const couro = relevo(512, (H, H2, n) => { const A = celulas(n, 23, 5), B = celulas(n, 47, 9), C = celulas(n, 7, 3, 1.6); for (let k = 0; k < H.length; k++) { const a = passo(0.02, 0.34, A[k * 2]), b = passo(0, 0.4, B[k * 2]), c = passo(0, 0.07, C[k * 2]); H[k] = (a * (0.62 + 0.3 * A[k * 2 + 1]) + b * 0.16) * (0.72 + 0.28 * c); H2[k] = B[k * 2 + 1]; } });
  const pele = relevo(512, (H, H2, n) => { const A = celulas(n, 31, 11, 1.25), B = celulas(n, 64, 17), r = rng(4); for (let k = 0; k < H.length; k++) H[k] = passo(0, 0.42, A[k * 2]) * 0.5 + passo(0, 0.5, B[k * 2]) * 0.28 + 0.1 * A[k * 2 + 1];
    for (let q = 0; q < 420; q++) { const x = r() * n, y = r() * n, R = 2.2 + r() * 1.8; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const d = Math.hypot(i, j) / R; if (d < 1) { const k = ((((y + j) | 0) + n) % n) * n + ((((x + i) | 0) + n) % n); H[k] -= (1 - d * d) * 0.3; H2[k] = Math.max(H2[k], 1 - d); } } } });
  const pano = relevo(256, (H, H2, n) => { const f = 16, r = rng(8), fio = Array.from({ length: 64 }, () => 0.75 + 0.5 * r()); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i / n) * f, v = (j / n) * f, a = Math.floor(u), b = Math.floor(v), cima = (a + b) % 4 < 2, w = cima ? Math.sin((u - a) * Math.PI) * fio[a] : Math.sin((v - b) * Math.PI) * fio[b + 16]; H[j * n + i] = 0.25 + 0.45 * w; H2[j * n + i] = cima ? fio[a] - 0.5 : fio[b + 16] - 0.5; } });
  // Pelos do braço e a tatuagem, desenhados no braço aberto
  const cv = (w, h, f, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); f(x, w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const pelos = cv(1024, 1024, (x, n) => { x.fillStyle = '#000'; x.fillRect(0, 0, n, n); const r = rng(21); x.lineCap = 'round'; for (let i = 0; i < 230; i++) { const a = r() * n, b = r() * n, l = 70 + r() * 130, s = -0.35 + (r() - 0.5) * 0.7, c = (r() - 0.5) * 60; for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { if (a + dx < -220 || a + dx > n + 220 || b + dy < -220 || b + dy > n + 220) continue; for (let k = 0; k < 6; k++) { const t0 = k / 6, t1 = (k + 1) / 6, P = (t) => [a + dx + Math.sin(s) * l * t + c * t * t, b + dy - Math.cos(s) * l * t]; x.strokeStyle = `rgba(255,255,255,${(0.95 - t0 * 0.75) * (0.55 + 0.45 * ((i * 37) % 10) / 10)})`; x.lineWidth = 2.6 * (1 - t0 * 0.75); x.beginPath(); x.moveTo(...P(t0)); x.lineTo(...P(t1)); x.stroke(); } } } }, true);
  const tinta = cv(2048, 1024, (x, w, h) => { const c = document.createElement('canvas'); c.width = c.height = h; desenho(c.getContext('2d'), h); x.drawImage(c, 0, 0); x.drawImage(c, h, 0); }, true);
  return (T = { couro, pele, pano, pelos, tinta });
}
// Tatuagem: ondas, farol e corda em volta do braço. Preto = tinta
function desenho(x, n) {
  x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.strokeStyle = x.fillStyle = '#000'; x.lineCap = x.lineJoin = 'round';
  const faixa = (y, h) => { x.fillRect(0, y, n, h); }; faixa(70, 12); faixa(96, 34); faixa(144, 8); faixa(880, 8); faixa(902, 34); faixa(950, 12);
  x.save(); x.fillStyle = '#fff'; for (let i = 0; i < 32; i++) for (const y of [113, 919]) { x.beginPath(); x.moveTo(i * 32 + 2, y); x.lineTo(i * 32 + 16, y - 11); x.lineTo(i * 32 + 30, y); x.lineTo(i * 32 + 16, y + 11); x.fill(); } x.restore();
  const crista = (cx, cy, s, e) => { x.lineWidth = e; for (let k = 0; k < 4; k++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, a = -0.4 + t * 5.4, r = s * (1 - t * 0.86) * (1 - k * 0.17); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92); } x.stroke(); } };
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) crista(i * 205 + (j % 2) * 100 + 60, 560 + j * 118, 92, 9 - j);
  for (let j = 0; j < 5; j++) { x.lineWidth = 7; x.beginPath(); for (let i = 0; i <= n; i += 8) x.lineTo(i, 470 - j * 13 + Math.sin(i / 34 + j) * 9); x.stroke(); }
  // Sol nascendo atrás da onda
  x.save(); x.beginPath(); x.rect(0, 160, n, 258); x.clip(); x.translate(512, 420); for (let i = 0; i < 25; i++) { x.save(); x.rotate(-Math.PI / 2 + ((i - 12) / 12) * 1.5); x.beginPath(); x.moveTo(118, -6); x.lineTo(i % 2 ? 190 : 246, 0); x.lineTo(118, 6); x.fill(); x.restore(); } x.lineWidth = 11; x.beginPath(); x.arc(0, 0, 98, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 74, 0, 7); x.fill(); x.restore();
}

/** Prepara a malha da mão: cor por vértice e o tipo de superfície de cada parte.
 *  tipo: 0 couro, 1 palma, 2 fita, 3 peça dura, 5 pele, 7 pano */
const TIPO = { 0: 7, 2: 0, 7: 3, 8: 5, 13: 2, 14: 1 };
export const PALMA = { value: new THREE.Color() };
export function vesteMao(g, { couro, palma, pele, manga }) {
  PALMA.value.set(palma);
  const { mat, ao } = g.userData, n = mat.length, cor = new Float32Array(n * 3), tp = new Float32Array(n * 2), C = [couro, palma, '#1c1c1e', '#131416', '#000', pele, '#000', manga].map((c) => new THREE.Color(c)), o = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { const t = TIPO[mat[i]] ?? 0; C[t === 1 ? 0 : t].toArray(cor, i * 3); tp[i * 2] = t; tp[i * 2 + 1] = ao[i] / 255; }
  for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); o.setAttribute('color', new THREE.BufferAttribute(cor, 3)); o.setAttribute('tipo', new THREE.BufferAttribute(tp, 2)); return o;
}

const RUIDO = `
float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
// Textura pelos três lados: devolve a inclinação no espaço da peça e guarda a altura
float gH,gB;vec3 tres(sampler2D t,vec3 p,vec3 w,float k){vec4 a=texture2D(t,p.zy*k),b=texture2D(t,p.xz*k),c=texture2D(t,p.xy*k);gH=a.b*w.x+b.b*w.y+c.b*w.z;gB=a.a*w.x+b.a*w.y+c.a*w.z;a.rg=a.rg*2.-1.;b.rg=b.rg*2.-1.;c.rg=c.rg*2.-1.;return vec3(0.,a.g,a.r)*w.x+vec3(b.r,0.,b.g)*w.y+vec3(c.r,c.g,0.)*w.z;}
`;
export function materialMao(lado = 1) {
  const t = texturas(), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tCouro: { value: t.couro }, tPele: { value: t.pele }, tPano: { value: t.pano }, tPelos: { value: t.pelos }, tTinta: { value: t.tinta }, lado: { value: lado }, palma: PALMA });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tipo;attribute vec4 extra;varying vec2 vT;varying vec3 vR,vN,vJ0,vJ1,vJ2;varying vec4 vE;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vT=tipo;vR=position;vN=normal;vE=extra; mat3 J=mat3(modelViewMatrix);
      #ifdef USE_SKINNING
      J=J*mat3(skinMatrix);
      #endif
      vJ0=J[0];vJ1=J[1];vJ2=J[2];`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vT;varying vec3 vR,vN,vJ0,vJ1,vJ2;varying vec4 vE;uniform sampler2D tCouro,tPele,tPano,tPelos,tTinta;uniform float lado;uniform vec3 palma;${RUIDO}
      float R,M,gA,PE;vec3 gG;
      float linha(float d,float l){return exp(-d*d/(l*l));}`)
      .replace('#include <color_fragment>', `{ vec3 n0=normalize(vN),w=pow(abs(n0),vec3(4.));w/=w.x+w.y+w.z; vec3 p=vR,q=vec3(vR.x*lado,vR.yz);float tp=vT.x,ao=vT.y; vec3 C=vColor.rgb; gG=vec3(0.);gA=0.;M=0.;PE=0.;
        float px=length(fwidth(p)),fino=1.-smoothstep(.00025,.0011,px);
        if(tp<1.5){ // ---- couro e camurça
          float lim=-.2-(vE.y*2.-1.),cam=smoothstep(-.05,.05,lim)*smoothstep(.0055,.0035,q.z),div=linha(lim,.13)*smoothstep(.0065,.0025,q.z);C=mix(C,palma,cam); vec3 g=tres(tCouro,p,w,46.);float h=gH,id=gB; vec3 g2=tres(tCouro,p.zxy+.013,w.zxy,17.).yzx;
          float s1=nn(p*38.),s2=nn(p*120.);
          float cur=vE.w*2.-1.,gasto=smoothstep(.15,.95,cur)*(.45+.55*s2),fundo=smoothstep(-.05,-.75,cur);
          C*=.80+.42*s1; C*=.80+.34*h; C=mix(C,C*1.75+vec3(.020,.017,.013),gasto*.62*(1.-cam*.6)); C*=1.-.42*fundo;
          R=mix(.62-.10*h+.16*s1,.95,cam); R=mix(R,.50,gasto*.5*(1.-cam));C*=1.-.30*div;gA-=div*.00030; gG=g*mix(.34,.12,cam)+g2*.16;
          C*=mix(vec3(1.),vec3(1.10,1.05,.97)*(.86+.3*nn(p*900.)),cam);
          // vincos finos nas juntas, do lado das costas
          float c=vE.y*2.-1.,mm=(vE.x*255.-128.)/6.,ded=step(.012,vE.z)*step(.004,vE.x);
          float jn=ded*exp(-mm*mm/22.)*smoothstep(-.1,.6,c); gA+=jn*.00022*(sin(mm*2.6+1.9*nn(p*210.))+.5*sin(mm*5.3+2.6*nn(p*330.)))*fino; C*=1.-.16*jn;
          // costura dos lados do dedo
          float d=c*.0098,S=vE.z*.12; float sulco=ded*linha(d,.00055),pt=ded*linha(abs(d)-.0013,.00033)*smoothstep(-.2,.35,sin(S*2420.));
          gA+=(-sulco*.00042+pt*.00026); C*=1.-.55*sulco; C=mix(C,vec3(.085,.080,.072),pt*.75*fino);
          // três pences levantadas nas costas da mão, com ponto atravessado
          float kx=min(min(abs(q.x+.0170+(q.z+.052)*.10),abs(q.x-.0045)),abs(q.x-.0245+(q.z+.052)*.14)),cz=abs(q.z+.049)-.0235,cos0=smoothstep(.25,.6,n0.y)*step(-.095,q.z)*(1.-ded);
          float pen=cos0*smoothstep(.0025,-.002,cz),cr=linha(kx,.0010),ba=linha(abs(kx)-.0019,.0006),ptx=smoothstep(.55,.85,sin(q.z*2600.))*smoothstep(.0015,.0010,kx);
          gA+=pen*(cr*.00075-ba*.00028+ptx*.00030); C*=1.-pen*ba*.45; C=mix(C,vec3(.075,.070,.063),pen*ptx*.6*fino); R=mix(R,.62,pen*ptx);
          // bainha do punho com pesponto
          float bh=smoothstep(.0535,.0545,q.z)*step(q.z,.0575),bp=linha(q.z-.0556,.0004)*smoothstep(-.1,.4,sin(atan(q.y,q.x)*150.)); gA+=bp*.0003-linha(q.z-.0556,.0009)*.0002; C=mix(C,vec3(.09,.084,.075),bp*.75*fino); }
        else if(tp<2.6){ vec3 g=tres(tPano,p,w,190.);gG=g*.30;C*=.62+.8*gH;R=.86;float bo=linha(abs(abs(q.z-.031)-.0068),.0004)*smoothstep(0.,.4,sin(q.x*2400.));C+=bo*.05*fino; }
        else if(tp<4.){ float s=nn(p*140.);C*=.8+.4*s;R=.40+.14*nn(p*900.)+.1*s;C=mix(C,C*2.4+.01,smoothstep(.35,.9,vE.w*2.-1.)*.5); }
        else if(tp<6.){ // ---- pele
          float an=atan(q.y,q.x),dor=smoothstep(-.35,.55,n0.y); vec3 g=tres(tPele,p,w,34.);float h=gH,poro=gB;
          float s1=nn(p*26.),s2=nn(p*75.),s3=nn(p*9.+4.);
          C*=mix(vec3(.98,.89,.84),vec3(.80,.74,.70),dor*.8); // por baixo o braço é mais claro
          C*=mix(vec3(1.06,1.02,1.),vec3(.86,.78,.74),smoothstep(.25,.75,nn(p*vec3(14.,14.,9.)+2.))); C=mix(C,C*vec3(1.02,.84,.80),smoothstep(.45,.95,nn(p*48.+7.))*.5);
          C*=.86+.26*s1; C=mix(C,C*vec3(1.14,.86,.80),smoothstep(.45,.8,s2*.6+s3*.4)*.42); {float sa=smoothstep(.70,.78,nn(p*170.))*smoothstep(.35,.7,nn(p*21.+3.));C=mix(C,C*vec3(.70,.57,.52),min(1.,sa)*.4*fino);} // sardas e pintas
          C*=.90+.14*h; C*=1.-.22*poro*fino;
          float v=0.;for(int i=0;i<3;i++){vec4 k=i==0?vec4(1.15,1.6,34.,0.):i==1?vec4(2.2,-1.1,41.,3.):vec4(-2.5,1.3,37.,5.);float cc=k.x+(q.z-.14)*k.y+.16*sin(q.z*k.z+k.w)+.05*sin(q.z*97.+k.w),d=atan(sin(an-cc),cos(an-cc))*.036;v=max(v,linha(d,.0026));}
          C=mix(C,C*vec3(.70,.86,.90),v*.55);
          vec2 u=vec2(an*.036,q.z); float pl=texture2D(tPelos,u*vec2(19.,-19.)).r*mix(.12,1.,dor)*smoothstep(.062,.09,q.z)*(.5+.6*s1); gA+=pl*.00010*fino;
          #ifdef TINTA
          {vec2 tu=vec2(an/6.2832+.22,1.-(q.z-.112)/.104);float ti=1.-textureGrad(tTinta,tu,vec2(dFdx(q.x)+dFdx(q.y),dFdx(q.z)*9.6),vec2(dFdy(q.x)+dFdy(q.y),dFdy(q.z)*9.6)).r;ti*=step(0.,tu.y)*step(tu.y,1.);C=mix(C,C*vec3(.06,.085,.105)+.003,ti*(.84+.12*s2));}
          #endif
          C=mix(C,vec3(.022,.014,.010),clamp(pl,0.,1.)*.62); R=.50-.10*h+.18*s1; R=mix(R,.38,smoothstep(.6,.9,s2)*.35); gG=g*.20; PE=1.; }
        else { vec3 g=tres(tPano,p,w,115.);float h=gH,f=gB;C*=.62+.55*h+.25*f;C*=.86+.28*nn(p*31.);R=.93;gG=g*.42;gA=nn(p*vec3(70.,70.,40.))*.0006; }
        C*=mix(.30,1.,smoothstep(.05,.75,ao)); diffuseColor.rgb=C; gG*=fino; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(R,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=M;')
      .replace('#include <normal_fragment_maps>', `{ vec3 g=vJ0*gG.x+vJ1*gG.y+vJ2*gG.z; g/=max(length(vJ0),1e-5); g-=normal*dot(g,normal); normal=normalize(normal-g);
        vec3 q=-vViewPosition,dx=dFdx(q),dy=dFdy(q),r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); normal=normalize(abs(det)*normal-sign(det)*(dFdx(gA)*r1+dFdy(gA)*r2)); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        if(PE>.5){float k=dot(normal,directionalLights[0].direction);reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*vec3(.085,.026,.014)*smoothstep(-.45,.1,k)*smoothstep(.6,.0,k);} // a luz entra na pele e sai avermelhada
        #endif`)
      .replace('#include <aomap_fragment>', '{float o=smoothstep(.0,.9,vT.y);reflectedLight.indirectDiffuse*=mix(o,1.,PE*.25)*1.15;reflectedLight.indirectSpecular*=o*o*mix(1.,.7,PE);}')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=2.;');
    if (lado < 0) s.fragmentShader = '#define TINTA\n' + s.fragmentShader;
  };
  m.customProgramCacheKey = () => 'mao' + lado;
  return m;
}

// Mostrador do relógio: a hora de verdade
let hora = null;
export function mostrador() {
  if (hora) return hora;
  const c = document.createElement('canvas'); c.width = 256; c.height = 216; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; let antes = '';
  const o = new THREE.Mesh(new THREE.PlaneGeometry(0.0244, 0.0204), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.12, metalness: 0 }));
  o.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=2.;'); }; o.material.customProgramCacheKey = () => 'hora';
  o.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'YXZ'); o.position.set(0, 0.0327, 0.0865);
  o.acerta = () => { const d = new Date(), s = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); if (s === antes) return; antes = s; x.fillStyle = '#8f9a86'; x.fillRect(0, 0, 256, 216); x.fillStyle = '#10140f'; x.fillRect(0, 0, 256, 34); x.fillStyle = '#b9c4ae'; x.font = "700 22px Arial"; x.textAlign = 'center'; x.fillText('MARÉ · 200 M', 128, 25); x.fillStyle = '#151a13'; x.font = "italic 800 88px 'Archivo Variable', Arial"; x.fillText(s, 128, 134); x.font = "700 30px Arial"; x.fillText(['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][d.getDay()] + '  ' + d.getDate() + '/' + (d.getMonth() + 1), 128, 188); t.needsUpdate = true; };
  o.acerta(); return (hora = o);
}
