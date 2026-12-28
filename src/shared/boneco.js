import * as THREE from 'three';
import url from '../assets/malhas/gente.bin?url';
import { Esqueleto, basis, v3 } from './esqueleto.js';
import { opt } from './opcoes.js';
import { clamp, damp, lerBytes, lerp } from './util.js';

// Pessoas: rosto, corpo, cabelo e roupa montados na hora. Os dados vêm do MakeHuman (CC0), preparados por tools/gente.mjs e tools/gente_texturas.py
const IMAGENS = import.meta.glob('../assets/gente/*.webp', { eager: true, query: '?url', import: 'default' });
export const CABELOS = { m: [['curto', 'Curto'], ['franja', 'Franja'], ['ondulado', 'Ondulado'], ['penteado', 'Para trás'], ['black', 'Black power'], ['liso', 'Comprido'], ['raspado', 'Raspado']], f: [['longo', 'Longo'], ['liso', 'Liso'], ['rabo', 'Rabo de cavalo'], ['coque', 'Coque'], ['tranca', 'Trança'], ['chanel', 'Chanel'], ['franjinha', 'Franjinha'], ['black', 'Black power'], ['raspado', 'Raspado']] };
export const BARBAS = [['nada', 'Sem barba'], ['rala', 'Por fazer'], ['cheia', 'Cheia desenhada'], ['cavanhaque', 'Cavanhaque'], ['bigode', 'Bigode']];
export const COR_CABELO = ['#1a1512', '#33231a', '#54371f', '#7d5531', '#b48a54', '#d9bd86', '#6b3520', '#a29b92', '#2b6fc0', '#b8447f'];
export const BLUSAS = { m: [['camiseta', 'Camiseta'], ['regata', 'Regata'], ['social', 'Camisa social'], ['listrada', 'Camisa solta'], ['jaqueta', 'Jaqueta'], ['terno', 'Terno'], ['nu', 'Sem camisa']], f: [['camiseta', 'Camiseta'], ['regata', 'Regata'], ['cropped', 'Cropped'], ['listrada', 'Camisa'], ['vestido', 'Vestido longo'], ['vestidoCurto', 'Vestido curto'], ['vestidoFesta', 'Vestido de babado'], ['top', 'Biquíni']] };
export const BAIXOS = { m: [['bermuda', 'Bermuda'], ['jeans', 'Calça jeans'], ['calca', 'Calça com cinto'], ['calcaSocial', 'Calça social'], ['sunga', 'Sunga']], f: [['short', 'Short jeans'], ['jeans', 'Calça jeans'], ['legging', 'Legging'], ['saia', 'Saia'], ['biquini', 'Biquíni']] };
export const PES = [['tenis', 'Tênis'], ['trilha', 'Tênis de trilha'], ['bota', 'Sapato'], ['chinelo', 'Chinelo'], ['nu', 'Descalço']];
export const CABECAS = [['nada', 'Nada'], ['bone', 'Boné'], ['boneTras', 'Boné para trás'], ['chapeu', 'Chapéu panamá'], ['capacete', 'Capacete']];
export const ESTAMPAS = [['0', 'Lisa'], ['1', 'Listrada'], ['2', 'Florida'], ['3', 'Onda no peito'], ['4', 'Duas cores'], ['5', 'Estonada']];
export const CORES_ROUPA = ['#ece8df', '#202327', '#80868b', '#9c3228', '#cf7230', '#d5ab42', '#3f7350', '#23766f', '#2f6a9c', '#283759', '#65487a', '#c0708a'];
export const OLHOS = ['#3a2416', '#5d3b20', '#5a6338', '#4c7186', '#6c767a'];
export const TRACOS = [['nariz_largo', 'Largura do nariz'], ['nariz_comprido', 'Tamanho do nariz'], ['nariz_ponta', 'Ponta do nariz'], ['nariz_adunco', 'Osso do nariz'], ['labio', 'Lábios'], ['boca_larga', 'Largura da boca'], ['olho_grande', 'Tamanho dos olhos'], ['olho_puxado', 'Canto dos olhos'], ['olho_afastado', 'Distância dos olhos'], ['sobrancelha', 'Ângulo da sobrancelha'], ['maca', 'Maçã do rosto'], ['bochecha', 'Bochecha'], ['mandibula', 'Mandíbula'], ['queixo_largo', 'Largura do queixo'], ['queixo_projetado', 'Projeção do queixo'], ['rosto_gordo', 'Rosto cheio'], ['orelha', 'Orelhas']];
export const LOOK = { sexo: 'm', tom: 0.42, etnia: [0.55, 0.4, 0.05], idade: 0, forte: 0.25, peso: 0, tracos: { mandibula: 0.4, sorriso: 0.2 }, cabelo: 'curto', corCabelo: '#1a1512', barba: 'cheia', fio: 0.6, olhos: '#3a2416', sobrancelha: 0, blusa: 'camiseta', corBlusa: '#ece8df', corBlusa2: '#23766f', estampa: 3, baixo: 'bermuda', corBaixo: '#283759', pes: 'tenis', corPes: '#ece8df', cabeca: 'nada', corCabeca: '#202327', oculos: false, corrente: false, altura: 1 };

let D = null, TX = null;
export const loadGente = () => (D ? Promise.resolve(D) : (loadGente.p ??= Promise.all([dados(), texturas()]).then(([d, t]) => { TX = t; return (D = d); })));
async function dados() {
  const b = new Uint8Array(await new Response(new Blob([await lerBytes(url)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)));
  let o = 4 + n; const onde = h.blocos.map(([t, q]) => { const k = o; o += q * (t === 'u8' ? 1 : 2); return k; }), feito = [];
  // Números guardados como diferenças, com os bytes separados: comprime melhor
  h.le = (i) => { if (i < 0) return null; if (feito[i]) return feito[i]; const [t, q, p] = h.blocos[i], k = onde[i], u8 = t === 'u8', r = u8 ? new Uint8Array(q) : t === 'u16' ? new Uint16Array(q) : new Int16Array(q), pp = Math.max(1, p), col = Math.ceil(q / pp); for (let j = 0; j < q; j++) { const z = pp > 1 ? (j % pp) * col + ((j / pp) | 0) : j; let v = b[k + z]; if (!u8) { v |= b[k + q + z] << 8; v = (v >>> 1) ^ -(v & 1); } r[j] = p && j >= p ? r[j - p] + v : v; } return (feito[i] = r); };
  const Q = 2000; h.pos = {}; for (const s of ['m', 'f']) h.pos[s] = Float32Array.from(h.le(h.base[s]), (v) => v / Q);
  for (const c of Object.values(h.pecas)) if (c.h !== undefined) for (const [k, n] of [['h', 'cob'], ['H', 'solto']]) { const r = h.le(c[k]), m = (c[n] = new Uint8Array(h.nb)); let i = 0, v = 0; for (const x of r) { m.fill(v, i, i + x); i += x; v ^= 1; } m.fill(v, i); }
  return h;
}
async function texturas() {
  const leve = opt.quality === 'baixa', m = leve ? 0.5 : 1, F = (s) => Object.entries(IMAGENS).find(([k]) => k.endsWith(`/${s}.webp`))[1];
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), pega = async (s) => createImageBitmap(new Blob([await lerBytes(F(s))], { type: 'image/webp' }));
  const lista = async (n, base, w, h, cs, faz, px = 4) => { const d = new Uint8Array(w * h * px * n), im = await Promise.all(Array.from({ length: n }, (_, i) => pega(base + i))); im.forEach((b, i) => { faz(b, i, d.subarray(i * w * h * px, (i + 1) * w * h * px), w, h); b.close(); }); const t = new THREE.DataArrayTexture(d, w, h, n); t.format = px === 2 ? THREE.RGFormat : THREE.RGBAFormat; t.colorSpace = cs ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = leve ? 2 : 8; t.needsUpdate = true; return t; };
  const des = (b, w, h, sx = 0, sw = b.width) => { cv.width = w; cv.height = h; g.clearRect(0, 0, w, h); g.drawImage(b, sx, 0, sw, b.height, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  const cor = (b, i, d, w, h) => d.set(des(b, w, h));
  const [rosto, corpo, pano, cabelo, pelo] = await Promise.all([
    lista(8, 'rosto', 640 * m, 1200 * m, 1, cor), lista(8, 'corpo', 768 * m, 768 * m, 1, cor),
    lista(16, 'pano', 768 * m, 768 * m, 0, (b, i, d, w, h) => { for (let k = 0; k < 3; k++) { const a = des(b, w, h, (k * b.width) / 3, b.width / 3); for (let j = 0; j < w * h; j++) d[j * 4 + k] = a[j * 4]; } }),
    lista(13, 'cabelo', 512 * m, 512 * m, 0, (b, i, d, w, h) => { const a = des(b, w, h); for (let j = 0; j < w * h; j++) { d[j * 2] = a[j * 4 + 3] > 10 ? a[j * 4] : 110; d[j * 2 + 1] = a[j * 4 + 3]; } }, 2),
    lista(4, 'pelo', 768 * m, 1152 * m, 0, cor),
  ]);
  return { rosto, corpo, pano, cabelo, pelo };
}

const COMUM = /* glsl */ `
#define DOIS_PI 6.2831853
varying vec3 vR;varying vec2 vU;varying vec4 vT,vC1,vC2,vM;
uniform mediump sampler2DArray tRosto,tCorpo,tPano,tCabelo,tPelo;
float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float bl(float a,float b,float v){return smoothstep(a,b,v);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
// Fios desenhados no espaço do rosto: camada 0 fios, 1 contornos da barba, 2 e 3 sobrancelhas
vec3 pelos(vec2 u,float l){vec2 q=vec2((u.x-.75)/.25,(1.-u.y-.325)/.375);return texture(tPelo,vec3(q,l)).rgb*step(0.,q.x)*step(0.,q.y)*step(q.y,1.);}
float contorno(vec2 u,float e){vec3 c=pelos(u,1.);return e<2.5?c.r:e<3.5?c.g:c.b;}
vec3 pele(vec2 u,float l){vec2 q=vec2(u.x,1.-u.y),f=vec2((q.x-.625)/.375,(q.y-.165)/.7);vec3 a=texture(tCorpo,vec3(q,l)).rgb,b=texture(tRosto,vec3(f,l)).rgb;return mix(a,b,step(.002,f.x)*step(.002,f.y)*step(f.y,.998));}
`;
const CORPO = /* glsl */ `
int tp=int(vT.x*255.+.5);vec3 C=lin(vC1.rgb),c2=lin(vC2.rgb);float RU=.8,ME=0.,AL=0.,PL=0.,FI=0.;vec3 NT=vec3(0,0,1);vec3 p=vR;float ax=abs(p.x);float fz=1./(1.+dot(fwidth(p),vec3(900.)));
if(tp==0){ // pele: mistura de duas fotos no tom escolhido
  float lbs=floor(vT.w*255.+.5),sob=floor(lbs/8.);vec3 a=pele(vU,floor(vT.y*255.+.5)),b=pele(vU,mod(lbs,8.));vec3 S=exp(mix(log(a+.004),log(b+.004),vC1.a))*C*2.;float lum=dot(S,vec3(.3,.6,.1));
  float po=nn(vec3(vU*vec2(2600.,2600.),1.)),n=nn(p*46.);AL=lum*.0011+po*.00006*fz;PL=1.;RU=.47+.16*n;
  S*=.93+.14*nn(p*17.);S=mix(S,S*vec3(1.05,.9,.84),bl(.5,.85,nn(p*11.+3.))*.3);
  // lábio
  S=mix(S,S*mix(vec3(1.),vec3(1.05,.70,.68),vM.w),vM.y);RU=mix(RU,.36,vM.y);
  // cabelo raspado ou raiz, com a borda desfiada
  float f1=nn(vec3(vU*vec2(1700.,1700.),2.)),f2=nn(vec3(vU*600.,5.));float co=bl(.38,.72,vM.x+(f2-.5)*.35+(f1-.5)*.2);S=mix(S,c2*.75,co*(.62+.34*f1));RU=mix(RU,.8,co*.7);
  // barba: por baixo a sombra dos fios, por cima os fios; a borda termina em fios soltos
  float es=floor(vM.z*8.+.5),bq=vC2.a;if(es>.5){vec3 F=pelos(vU,0.);if(es<1.5){float m=F.b;float d=m*(.20+.25*bq)+m*F.g*(.35+.45*bq);S=mix(S,mix(S*S*1.2,c2*.8,.65),min(d,.9));RU=mix(RU,.7,d);}
    else{float m=contorno(vU,es);float d=clamp(m*m*(.55+.35*bq)+F.r*bl(.02,.5,m)*.85,0.,.97);S=mix(S,mix(S*S*.5,c2*(.45+.55*F.r),.55+.45*d),d);RU=mix(RU,.72,d);AL+=F.r*m*.0004*fz;PL*=1.-d;}}
  // sobrancelha
  {vec3 F=pelos(vU,sob<2.5?2.:3.);float k=mod(sob,3.),f=k<.5?F.r:k<1.5?F.g:F.b;f=min(1.,f*1.9);S=mix(S,mix(S*S*.6,c2*.6,.75),f*.95);RU=mix(RU,.75,f);PL*=1.-f;}
  C=S;
}
else if(tp==1){ // camadas de fio que dão volume à barba
  float h=vT.y,m=contorno(vU,floor(vM.z*8.+.5)),F=pelos(vU,0.).r;float al=clamp((F-(.2+.42*h))/max(fwidth(F)*1.2,.05)+.5,0.,1.)*clamp((m-(.1+.62*h))/.12+.5,0.,1.);if(al<.25)discard;diffuseColor.a=al;C=c2*(.45+.8*h)*(.6+.8*F);RU=.62;FI=.35;
}
else if(tp==2){ // olho
  vec2 e=(vU-.5)*2.;float r=length(e),g=atan(e.y,e.x);vec3 iris=C*(.4+.85*nn(vec3(g*7.,r*26.,2.)))*(1.+.7*bl(.2,.38,r));iris=mix(iris,C*vec3(1.6,1.1,.6),bl(.26,.18,r)*.4);
  vec3 bc=vec3(.62,.575,.545);float ve=bl(.47,.5,nn(vec3(e*9.+nn(vec3(e*16.,1.)),4.)))*bl(.53,.5,nn(vec3(e*9.+nn(vec3(e*16.,1.)),4.)));bc=mix(bc,vec3(.55,.2,.16),ve*bl(.55,.95,r)*.4+bl(.72,1.05,abs(e.x))*.35);
  C=mix(bc,iris,bl(.505,.465,r));C*=1.-.62*bl(.42,.475,r)*bl(.55,.495,r);C=mix(C,vec3(.003),bl(.185,.16,r));C*=mix(1.,.38,bl(.12,.52,e.y))*mix(1.,.72,bl(-.3,-.62,e.y));RU=.045;AL=0.;
}
else if(tp==3||tp==5){ // fios em placas com transparência
  vec2 t=texture(tCabelo,vec3(vU.x,1.-vU.y,floor(vT.y*255.+.5))).rg;float al=clamp((t.g-(tp==3?.38:.5))/max(fwidth(t.g)*1.3,.02)+.5,0.,1.);if(al<.25)discard;diffuseColor.a=al;
  if(tp==3){float lc=dot(C,vec3(.3,.6,.1));float fi=nn(vec3(vU.x*620.,vU.y*11.,1.))*.6+nn(vec3(vU.x*230.,vU.y*5.,7.))*.4;C=mix(vec3(lc),C,.86)*(.24+1.5*t.r*t.r)*mix(1.,.45+1.1*fi,clamp(fz*1.4,0.,1.));RU=.66;FI=1.;AL=t.r*.0012;}else{C*=.6;RU=.8;}
}
else if(tp==4){ // tecido
  float cam=floor(vT.y*255.+.5),fl=floor(vT.w*255.+.5);vec3 k=vec3(.85,.5,.5);if(cam<200.)k=texture(tPano,vec3(vU.x,1.-vU.y,cam)).rgb;vec2 nxy=(k.yz-.5)*2.;nxy*=1.25;NT=normalize(vec3(nxy,1.));float g=k.x;
  float pt=floor(vC2.a*8.+.5),wv=sin(p.x*2300.)*sin(p.y*2300.)*fz;RU=.88;
  if(fl==1.){float w=bl(.5,.95,g);C=mix(C*(.30+.85*g),mix(C,vec3(.62,.70,.80),.72),w*.55);float de=nn(vec3(vU*vec2(900.,150.),1.));C*=.84+.32*de;RU=.94;} // jeans
  else if(fl==4.){vec3 sh=vec3(.72);C=mix(C*(.5+g*2.6),mix(c2*(g*1.3),sh*g,bl(.62,.8,g)),bl(.24,.4,g));RU=.72;} // terno
  else if(fl==5.){C=mix(c2*.9,C,bl(.35,.8,g));C*=.8+.25*g;}                                        // vestido estampado
  else if(fl==6.){C*=.18+g*1.05;RU=.55-.2*g;}                                                       // calçado
  else{
    float sg=cam<200.?mix(1.,g/.84,fl==2.?0.:1.):1.;sg=clamp(sg,.35,1.15);
    if(pt==1.)C=fl==3.?mix(C,c2,bl(.52,.72,g)):mix(C,c2,step(.5,fract(p.y*15.)));
    else if(pt==2.){float at=0.;vec3 K=C;for(int i=0;i<2;i++){float es=i==0?9.:15.;vec3 q=vec3(p.xy*es+float(i)*3.7,p.z>.0?1.:9.);vec2 id=floor(q.xy),f=fract(q.xy)-.5+(vec2(hh(vec3(id,q.z)),hh(vec3(id,q.z+5.)))-.5)*.45;float an=atan(f.y,f.x)+hh(vec3(id,3.))*6.,r=length(f);float pe=.29+.13*cos(an*5.),fo=bl(.0,.06,.44*abs(cos(an*1.5+1.))-r);vec3 cf=mix(c2,mix(c2,vec3(.85,.62,.2),.6),step(.6,hh(vec3(id,11.))));K=mix(K,mix(c2,vec3(.05,.20,.09),.75)*(.7+.5*r),fo*step(.35,hh(vec3(id,21.))));float fl2=bl(0.,.05,pe-r)*step(.22,hh(vec3(id,7.)));K=mix(K,cf*(.55+1.5*r+.18*cos(an*5.)),fl2);K=mix(K,vec3(.75,.42,.08),bl(.085,.055,r)*fl2);}C=K;}
    else if(pt==3.&&p.z>.02){vec2 q=(p.xy-vec2(0.,1.30))/.066;float r=length(q);float w1=abs(q.y-.28*sin(q.x*3.4+.6)-.2)-.085,w2=abs(q.y-.28*sin(q.x*3.4+1.2)+.28)-.085;float lg=max(bl(.02,-.02,abs(r-1.)-.07),max(bl(.02,-.02,w1),bl(.02,-.02,w2))*bl(.9,.86,r));C=mix(C,c2,lg*(.86+.14*nn(p*400.)));}
    else if(pt==4.)C=mix(C,c2,bl(1.252,1.248,p.y));
    else if(pt==5.){float m=nn(p*9.)+.5*nn(p*21.)+.25*nn(p*47.);C=mix(C*.75,mix(C,vec3(.7),.45),bl(.62,1.15,m));}
    C*=sg;C*=.9+.12*nn(p*38.)+wv*.05;AL=wv*.00008;
    if(cam>200.){AL+=nn(vec3(p.x*30.,p.y*9.,p.z*30.))*.0025;}
  }
}
else if(tp==6){C=vT.w>.002?c2*.5:C;C*=.75+.3*nn(p*260.);RU=.82;}
else if(tp==8){float lk=sin(vU.x*DOIS_PI*70.);C=C*1.2;ME=1.;RU=.24;AL=lk*.0008;}
else if(tp==10){int g=int(vT.w*255.+.5);if(g==1){C=vec3(.010,.011,.014);RU=.05;ME=.3;}else if(g==2){C=vec3(.02);RU=.55;}else{RU=.16;C*=.95+.05*nn(p*900.);}}
C*=mix(1.,vT.z,tp==0?.3:tp==3?.55:.5);diffuseColor.rgb=C;
`;
let MAT = null, PROF = null;
export function materialGente() {
  if (MAT) return MAT;
  const un = { tRosto: { value: TX.rosto }, tCorpo: { value: TX.corpo }, tPano: { value: TX.pano }, tCabelo: { value: TX.cabelo }, tPelo: { value: TX.pelo } };
  const vs = (s, r) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tp,cor1,cor2,msk;varying vec3 vR;varying vec2 vU;varying vec4 vT,vC1,vC2,vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;vU=uv;vT=tp;vC1=cor1;vC2=cor2;vM=msk;'); Object.assign(s.uniforms, un); void r; };
  const m = (MAT = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.85, side: THREE.DoubleSide, alphaToCoverage: true }));
  m.onBeforeCompile = (s) => {
    vs(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMUM).replace('#include <color_fragment>', '#include <color_fragment>\n' + CORPO)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(RU,.04,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=ME;')
      .replace('#include <normal_fragment_maps>', `vec3 TF=vec3(0.);{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);vec2 d1=dFdx(vU),d2=dFdy(vU);vec3 T=r1*d1.x+r2*d2.x,B=r1*d1.y+r2*d2.y;float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));TF=normalize(B*iv+vec3(1e-6));
        if(tp==4)normal=normalize(T*iv*NT.x+B*iv*NT.y+normal*NT.z);float de=dot(sx,r1);normal=normalize((abs(de)+1e-7)*normal-sign(de)*(dFdx(AL)*r1+dFdy(AL)*r2));}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0 || NUM_SUN_LIGHTS > 0
        #if NUM_SUN_LIGHTS > 0
        #define SOL sunLights[0]
        #else
        #define SOL directionalLights[0]
        #endif
        {vec3 Ld=SOL.direction;float w=dot(normal,Ld);vec3 lc=SOL.color;
         reflectedLight.directDiffuse+=PL*diffuseColor.rgb*lc*vec3(.075,.021,.012)*smoothstep(-.5,.1,w)*smoothstep(.55,.0,w);
         if(FI>.0){vec3 H=normalize(Ld+normalize(vViewPosition));vec3 dn=(viewMatrix*vec4(0.,-1.,0.,0.)).xyz,Tg=dn-normal*dot(dn,normal);Tg=normalize(Tg+TF*.0+vec3(1e-4));float jt=(nn(vec3(vU*vec2(260.,7.),3.))-.5)*.22;float a=dot(normalize(Tg+normal*(.12+jt)),H),b=dot(normalize(Tg-normal*(.10+jt)),H);float so=smoothstep(-.2,.35,w);reflectedLight.directSpecular+=lc*so*(vec3(.016)*FI*pow(sqrt(max(0.,1.-a*a)),110.)+diffuseColor.rgb*.36*FI*pow(sqrt(max(0.,1.-b*b)),22.));}}
        #endif`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(vT.z,1.,PL*.35)*1.25;reflectedLight.indirectSpecular*=vT.z*vT.z*(FI>.5?.45:1.);');
  };
  m.customProgramCacheKey = () => 'gente';
  PROF = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  PROF.onBeforeCompile = (s) => { vs(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMUM).replace('#include <alphatest_fragment>', 'if(vT.x>.002&&vT.x<.006)discard;if(vT.x>.0098&&vT.x<.0216&&vT.x*255.>2.5&&vT.x*255.<5.5&&(vT.x*255.<3.5||vT.x*255.>4.5)&&texture(tCabelo,vec3(vU.x,1.-vU.y,floor(vT.y*255.+.5))).g<.5)discard;'); };
  PROF.customProgramCacheKey = () => 'genteProf';
  return m;
}

/** Larga a placa de vídeo ao sair do jogo. Os dados continuam prontos para a próxima abertura */
export function soltarGente() { for (const t of Object.values(TX || {})) t?.dispose?.(); MAT?.dispose(); PROF?.dispose(); MAT = PROF = null; }

const cc = new THREE.Color(), RGB = (h) => { cc.set(h).convertLinearToSRGB(); return [cc.r * 255, cc.g * 255, cc.b * 255]; };
const PANO = { m_jeans: 1, m_calca: 1, f_jeans: 1, f_short: 1, m_terno: 4, m_calcaSocial: 4, f_vestido: 5, f_vestidoCurto: 5, f_vestidoFesta: 5, s_tenis: 6, s_trilha: 6, s_bota: 6, m_bermuda: 2, m_listrada: 3, f_listrada: 3 };
/** Quais formas um visual usa, com o peso de cada uma */
export function formasDe(L) {
  const s = L.sexo, F = [], por = (n, v, neg) => { if (v > 0.001) F.push([n, v]); else if (v < -0.001 && D.formas[neg || n + '-']) F.push([neg || n + '-', -v]); }, [e, a, o] = L.etnia, t = e + a + o || 1;
  por(s + '_eu', e / t); por(s + '_af', a / t); por(s + '_as', o / t); por(s + '_forte', L.forte, s + '_fraco'); por(s + '_gordo', L.peso, s + '_magro'); if (L.peso > 0.5 && s === 'm') por('barriga', (L.peso - 0.5) * 0.35); if (s === 'f') por('f_busto', L.busto || 0); por('idade', L.idade * 0.9);
  for (const [k, v] of Object.entries(L.tracos || {})) por(k, v); return F;
}
// Calcula o corpo e as juntas (em decímetros, como na origem)
function molda(L) {
  const P = new Float32Array(D.pos[L.sexo]);
  for (const [n, w] of formasDe(L)) { const f = D.formas[n], ix = D.le(f[0]), d = D.le(f[1]), q = f[2] * w; for (let i = 0; i < ix.length; i++) { const k = ix[i] * 3; P[k] += d[i * 3] * q; P[k + 1] += d[i * 3 + 1] * q; P[k + 2] += d[i * 3 + 2] * q; } }
  return P;
}
const PAI = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', olhoL: 'head', olhoR: 'head', palpebra: 'head', queixo: 'head' }; for (const s of ['L', 'R']) Object.assign(PAI, { ['upper' + s]: 'chest', ['fore' + s]: 'upper' + s, ['hand' + s]: 'fore' + s, ['thigh' + s]: 'hips', ['shin' + s]: 'thigh' + s, ['foot' + s]: 'shin' + s, ['dedos' + s]: 'hand' + s, ['pontas' + s]: 'dedos' + s, ['polegar' + s]: 'hand' + s });
function juntas(P) {
  const C = {}; for (const [n, ids] of Object.entries(D.juntas)) { const c = (C[n] = [0, 0, 0]); for (const i of ids) for (let k = 0; k < 3; k++) c[k] += P[i * 3 + k] / ids.length; }
  C.palpebra = [0, (C.olhoL[1] + C.olhoR[1]) / 2, (C.olhoL[2] + C.olhoR[2]) / 2]; let y0 = 1e9; for (let i = 1; i < D.nb * 3; i += 3) y0 = Math.min(y0, P[i]);
  const k = 0.93 / ((C.thighL[1] + C.thighR[1]) / 2 - y0), z0 = C.thighL[2], N = {}; for (const [n, c] of Object.entries(C)) N[n] = [PAI[n] || null, c[0] * k, (c[1] - y0) * k, (c[2] - z0) * k]; return { N, k, y0, z0, olhoY: C.palpebra[1], olhoZ: C.palpebra[2] };
}
// Veste e devolve as duas versões da malha
export function montar(look, quais = [true, true]) {
  const L = { ...LOOK, ...look }, s = L.sexo, P = molda(L), JT = juntas(P), { k, y0, z0 } = JT, cap = L.cabeca === 'capacete', vest = L.blusa.startsWith('vestido'), usa = [], tem = (n) => D.pecas[n];
  const por = (n, extra = {}) => { if (tem(n)) usa.push([n, extra]); };
  por(`${s}_${L.blusa}`); if (!vest) por(`${s}_${L.baixo}`); else por('f_biquini'); if (L.pes !== 'nu') por('s_' + L.pes);
  if (L.cabelo !== 'raspado') por('c_' + L.cabelo); por(s === 'f' ? 'l_1' : 'l_0'); por('olhos'); if (L.cabeca !== 'nada') por('a_' + L.cabeca); if (L.oculos && !cap) por('a_oculos'); if (L.corrente) por('a_corrente');
  const esc = new Uint8Array(D.nb), solto = new Uint8Array(D.nb); for (const [n] of usa) { const c = tem(n).cob, d = tem(n).solto; if (c) for (let i = 0; i < D.nb; i++) { esc[i] |= c[i]; solto[i] |= d[i]; } }
  // ---- cada peça vira { pos, normal, atributos }
  const pedacos = [], B = D.corpo, conv = (Q) => { for (let i = 0; i < Q.length; i += 3) { Q[i] *= k; Q[i + 1] = (Q[i + 1] - y0) * k; Q[i + 2] = (Q[i + 2] - z0) * k; } return Q; };
  const normais = (Q, v, T) => { const N = new Float32Array(Q.length); for (let i = 0; i < T.length; i += 3) { const a = v[T[i]] * 3, b = v[T[i + 1]] * 3, c = v[T[i + 2]] * 3, x1 = Q[b] - Q[a], y1 = Q[b + 1] - Q[a + 1], z1 = Q[b + 2] - Q[a + 2], x2 = Q[c] - Q[a], y2 = Q[c + 1] - Q[a + 1], z2 = Q[c + 2] - Q[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } for (let i = 0; i < N.length; i += 3) { const l = 127 / (Math.hypot(N[i], N[i + 1], N[i + 2]) || 1); N[i] *= l; N[i + 1] *= l; N[i + 2] *= l; } return N; };
  const pele = { t: 0, c1: [...RGB(L.tinta || '#bcbcbc'), clamp(L.tom, 0, 1) * 255], c2: [...RGB(L.corCabelo), 0] }, la = (s === 'f' ? 4 : 0) + (L.idade > 0.55 ? 3 : L.etnia[2] > 0.45 ? 1 : 0), lb = (s === 'f' ? 4 : 0) + 2 + 8 * ((s === 'f' ? 3 : 0) + (L.sobrancelha % 3)), estilo = s === 'm' ? Math.max(0, BARBAS.findIndex((x) => x[0] === L.barba)) : 0, luva = L.luvas;
  { const v = D.le(B.v), T = D.le(B.T), Q = conv(new Float32Array(P.subarray(0, D.nb * 3))), si = D.le(B.si), couro = D.le(B.couro), labio = D.le(B.labio), ao = D.le(B.ao), rasp = L.cabelo === 'raspado' ? 1 : 0.92, bq = L.fio * 255;
    pedacos.push({ v, T, L: D.le(B.L), Q, N: normais(Q, v, T), uv: D.le(B.uv), si, sw: D.le(B.sw), some: esc, some2: solto, at: (i, o) => { const b = v[i], mao = luva && (OSM[si[b * 4]] === 1); if (mao) { o.t = [4, 255, ao[b], 0]; o.a = [18, 19, 22, 0]; o.b = [40, 40, 44, 0]; o.m = [0, 0, 0, 0]; } else { o.t = [0, la, ao[b], lb]; o.a = pele.c1; o.b = [pele.c2[0], pele.c2[1], pele.c2[2], bq]; o.m = [couro[i] * rasp, labio[i], (estilo / 8) * 255, s === 'f' ? 255 * (L.batom ?? 0.6) : 60]; } } }); }
  if (estilo > 1 && !cap) { // barba com volume: a pele do rosto repetida para fora, só com os fios
    const v = D.le(B.v), vol = D.le(B.barba), corta = (T) => { const o = []; for (let i = 0; i < T.length; i += 3) if (vol[T[i]] + vol[T[i + 1]] + vol[T[i + 2]] > 24) o.push(T[i], T[i + 1], T[i + 2]); return o; }, T = (D.bT ??= corta(D.le(B.T))), Lg = (D.bL ??= corta(D.le(B.L))), base = pedacos[0], K = 7, usa1 = (D.bU ??= new Set([...T, ...Lg])), ao = D.le(B.ao);
    for (let c = 1; c <= K; c++) { const h = c / K, Q = new Float32Array(base.Q); for (const i of usa1) { const b = v[i] * 3, e = (vol[i] / 255) * h * (0.003 + 0.0065 * L.fio), n = base.N; Q[b] = base.Q[b] + (n[b] / 127) * e; Q[b + 1] = base.Q[b + 1] + (n[b + 1] / 127) * e - e * 0.3; Q[b + 2] = base.Q[b + 2] + (n[b + 2] / 127) * e; }
      pedacos.push({ v, T, L: c === 3 ? Lg : [], Q, N: base.N, uv: base.uv, si: base.si, sw: base.sw, at: (i, o) => { o.t = [1, h * 255, ao[v[i]], 0]; o.a = [0, 0, 0, 0]; o.b = pele.c2; o.m = [0, 0, (estilo / 8) * 255, 0]; } }); }
  }
  const V3 = [0, 0, 0];
  for (const [n] of usa) {
    const c = tem(n), r = D.le(c.r), w = D.le(c.w), o = D.le(c.o), np = r.length / 3, Q = new Float32Array(np * 3); c.e.forEach(([a, b, d], j) => (V3[j] = Math.abs(P[a * 3 + j] - P[b * 3 + j]) / d / 2000));
    for (let i = 0; i < np; i++) for (let j = 0; j < 3; j++) Q[i * 3 + j] = o[i * 3 + j] * V3[j] + (P[r[i * 3] * 3 + j] * w[i * 3] + P[r[i * 3 + 1] * 3 + j] * w[i * 3 + 1] + P[r[i * 3 + 2] * 3 + j] * w[i * 3 + 2]) / 4096;
    const v = D.le(c.v); let T = D.le(c.T), Lg = D.le(c.L), some = null; const gr = D.le(c.g);
    if (F0(n) === 's' && gr && (LONGAS[L.baixo] && !vest)) { some = new Uint8Array(np); for (let i = 0; i < v.length; i++) if (gr[i]) some[v[i]] = 1; }
    if (c.t === 3 && L.cabeca !== 'nada') { some = new Uint8Array(np); const oy = JT.olhoY, oz = JT.olhoZ; for (let i = 0; i < np; i++) some[i] = cap ? Q[i * 3 + 1] > oy - 1.15 : Q[i * 3 + 1] > oy + (L.cabeca === 'chapeu' ? 0.34 : 0.3) + (Q[i * 3 + 2] - oz + 1.2) * 0.17 ? 1 : 0; }
    conv(Q); const N = normais(Q, v, T); if (c.t === 3) { const cy = (JT.olhoY + 0.35 - y0) * k, cz = (JT.olhoZ - 0.95 - z0) * k; for (let i = 0; i < N.length; i += 3) { let x = Q[i], y = Math.max(-0.02, Q[i + 1] - cy), z = Q[i + 2] - cz; const l = 127 / (Math.hypot(x, y, z) || 1), s2 = N[i] * x + N[i + 1] * y + N[i + 2] * z < 0 ? -1 : 1; x = x * l * 1.6 + s2 * N[i]; y = y * l * 1.6 + s2 * N[i + 1]; z = z * l * 1.6 + s2 * N[i + 2]; const g = 127 / (Math.hypot(x, y, z) || 1); N[i] = x * g; N[i + 1] = y * g; N[i + 2] = z * g; } } const ao = D.le(c.ao), g = gr, pan = PANO[n] || 0, F = n[0], baixo = n.slice(2) in BX, c1 = F === 'c' || F === 'l' ? RGB(F === 'l' ? '#15100d' : L.corCabelo) : F === 'o' ? RGB(L.olhos) : F === 's' ? RGB(L.corPes) : n === 'a_corrente' ? RGB('#e0b35a') : n === 'a_oculos' ? RGB('#15161a') : F === 'a' ? RGB(n === 'a_chapeu' && L.corCabeca === LOOK.corCabeca ? '#d9c79b' : L.corCabeca) : RGB(baixo && !vest ? L.corBaixo : L.corBlusa);
    const est = !baixo && F !== 'a' && !(ESTAMPA_EM[L.blusa] || '012345').includes(L.estampa) ? 0 : baixo || F === 'a' ? (n === 'm_bermuda' || n === 'm_sunga' || n === 'f_biquini' ? L.estampaBaixo || 0 : 0) : +L.estampa || 0, c2 = RGB(F === 's' ? '#8a8f94' : baixo ? L.corBaixo2 || '#ece8df' : L.corBlusa2);
    pedacos.push({ v, T, L: Lg, Q, N, uv: D.le(c.uv), si: D.le(c.si), sw: D.le(c.sw), some, at: (i, o2) => { const gg = g ? g[i] : 0; o2.t = [c.t, c.c < 0 ? 255 : c.c, ao ? ao[v[i]] : 235, c.t === 4 ? pan : F === 'l' ? 255 : gg]; o2.a = F === 's' && gg && c.t === 4 ? [225, 224, 218, 0] : [c1[0], c1[1], c1[2], 0]; o2.b = [c2[0], c2[1], c2[2], (est / 8) * 255]; o2.m = [0, 0, 0, 0]; if (n === 'm_jaqueta' && gg) { o2.a = [c2[0], c2[1], c2[2], 0]; } } });
  }
  const faz = (longe) => {
    // Pele embaixo da roupa entra um pouco, para não furar o tecido quando a pessoa anda
    { const q = pedacos[0], e = (longe ? 0.016 : 0.005) / 127, Q = (q.Q0 ??= q.Q); q.Q = new Float32Array(Q); for (let i = 0; i < D.nb; i++) if (solto[i]) for (let t = 0; t < 3; t++) q.Q[i * 3 + t] -= q.N[i * 3 + t] * e; }
    let nv = 0, nt = 0; const M = pedacos.map((q) => { const T = longe ? q.L : q.T, S = (longe && q.some2) || q.some, m = new Int32Array(q.v.length).fill(-1), I = []; let c = 0; for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], d = T[i + 2]; if (S && S[q.v[a]] && S[q.v[b]] && S[q.v[d]]) continue; for (const x of [a, b, d]) { if (m[x] < 0) m[x] = nv + c++; I.push(m[x]); } } nv += c; nt += I.length; return [m, I]; });
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), tp = new Uint8Array(nv * 4), c1 = new Uint8Array(nv * 4), c2 = new Uint8Array(nv * 4), mk = new Uint8Array(nv * 4), ix = new (nv > 65535 ? Uint32Array : Uint16Array)(nt), o = {}; let e = 0;
    pedacos.forEach((q, z) => { const [m, I] = M[z]; ix.set(I, e); e += I.length; for (let i = 0; i < m.length; i++) { const j = m[i]; if (j < 0) continue; const b = q.v[i]; for (let t = 0; t < 3; t++) { pos[j * 3 + t] = q.Q[b * 3 + t]; nor[j * 4 + t] = q.N[b * 3 + t]; } uv[j * 2] = q.uv[i * 2] / 32000; uv[j * 2 + 1] = q.uv[i * 2 + 1] / 32000; for (let t = 0; t < 4; t++) { si[j * 4 + t] = q.si[b * 4 + t]; sw[j * 4 + t] = q.sw[b * 4 + t]; } q.at(i, o); tp.set(o.t, j * 4); c1.set(o.a, j * 4); c2.set(o.b, j * 4); mk.set(o.m, j * 4); } });
    const G = new THREE.BufferGeometry(), at = (n, a, s2, nz) => G.setAttribute(n, new THREE.BufferAttribute(a, s2, nz)); at('position', pos, 3); at('normal', nor, 4, true); at('uv', uv, 2); at('skinIndex', si, 4); at('skinWeight', sw, 4, true); at('tp', tp, 4, true); at('cor1', c1, 4, true); at('cor2', c2, 4, true); at('msk', mk, 4, true); G.setIndex(new THREE.BufferAttribute(ix, 1)); return G;
  };
  return { J: JT.N, k: k * 10, perto: quais[0] ? faz(false) : null, longe: quais[1] ? faz(true) : null };
}
const ESTAMPA_EM = { top: '0125', jaqueta: '0', terno: '0', social: '0125', listrada: '0125', vestido: '0', vestidoCurto: '0', vestidoFesta: '0' }, F0 = (n) => n[0], LONGAS = { jeans: 1, calca: 1, calcaSocial: 1, legging: 1 };
const BX = { bermuda: 1, jeans: 1, calca: 1, calcaSocial: 1, sunga: 1, short: 1, legging: 1, saia: 1, biquini: 1 }, OSM = Array(27).fill(0); for (const i of [7, 13, 17, 18, 19, 20, 21, 22]) OSM[i] = 1;

// Sorteia alguém para a rua. `praia` deixa a roupa mais leve
export function sortear(R, praia = false) {
  const p = (a) => a[Math.floor(R() * a.length)], sexo = R() < 0.5 ? 'm' : 'f', f = sexo === 'f', a = R(), etnia = [1 - a, a, R() < 0.12 ? 1.4 : R() * 0.15], v = () => (R() + R() + R() - 1.5) * 1.1, tracos = {}; for (const [k] of TRACOS) tracos[k] = v() * 0.75; tracos['rosto_' + p(['quadrado', 'redondo', 'oval', 'longo', 'triangular', 'diamante'])] = R() * 0.7; if (R() < 0.35) tracos.sorriso = R() * 0.35; const idade = R() < 0.18 ? 0.6 + R() * 0.4 : R() * 0.4;
  const L = { sexo, etnia, tom: clamp(a * 0.85 + v() * 0.15, 0, 1), idade, forte: v() * 0.8 + (f ? -0.1 : 0.15), peso: v() + (idade > 0.6 ? 0.3 : 0), busto: v() * 0.5, tracos, cabelo: p(CABELOS[sexo])[0], corCabelo: idade > 0.6 && R() < 0.6 ? '#a29b92' : p(COR_CABELO.slice(0, a > 0.45 ? 2 : R() < 0.6 ? 3 : 7)), barba: p(['nada', 'nada', 'rala', 'rala', 'cheia', 'cheia', 'cavanhaque', 'bigode']), fio: 0.3 + R() * 0.7, olhos: p(OLHOS.slice(0, a > 0.5 ? 2 : 5)), sobrancelha: Math.floor(R() * 3), batom: R(),
    blusa: praia ? p(f ? ['top', 'top', 'regata', 'cropped', 'vestidoCurto'] : ['nu', 'nu', 'regata', 'listrada']) : p(f ? ['camiseta', 'regata', 'cropped', 'listrada', 'vestido', 'vestidoCurto', 'vestidoFesta'] : ['camiseta', 'camiseta', 'camiseta', 'regata', 'regata', 'social', 'listrada', 'listrada', 'jaqueta']), corBlusa: p(CORES_ROUPA), corBlusa2: p(CORES_ROUPA), estampa: p([0, 0, 1, 2, 3, 4, 5]), estampaBaixo: p([0, 0, 1, 2]), corBaixo2: p(CORES_ROUPA),
    baixo: praia ? p(f ? ['biquini', 'biquini', 'short', 'saia'] : ['sunga', 'bermuda', 'bermuda']) : p(f ? ['short', 'jeans', 'legging', 'saia'] : ['bermuda', 'jeans', 'jeans', 'calca']), corBaixo: p(['#283759', '#2b4a78', '#202327', '#5b4a38', '#6f7a80', '#23766f']), pes: praia ? p(['chinelo', 'nu']) : p(['chinelo', 'tenis', 'tenis', 'trilha', 'bota']), corPes: R() < 0.8 ? p(['#ece8df', '#ece8df', '#202327', '#202327', '#80868b', '#6b4a30', '#8a6a48']) : p(CORES_ROUPA), cabeca: R() < 0.12 ? 'bone' : R() < 0.05 ? 'boneTras' : praia && R() < 0.2 ? 'chapeu' : 'nada', corCabeca: R() < 0.6 ? '#202327' : p(CORES_ROUPA), oculos: R() < (praia ? 0.4 : 0.15), corrente: R() < 0.15, altura: 0.96 + R() * 0.08 }; if (L.blusa === 'jaqueta' || L.blusa === 'social') { L.baixo = 'jeans'; if (L.pes === 'chinelo') L.pes = 'tenis'; } if (L.cabeca === 'chapeu') L.corCabeca = LOOK.corCabeca; return L;
}

const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const esfera = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.4);
const X1 = v3(1, 0, 0), Y1 = v3(0, 1, 0), ORD = () => D.ossos;
export class Boneco extends Esqueleto {
  /** detalhe: 'perto' (jogador), 'longe' (pedestre) ou 'dois' (troca pela distância) */
  constructor(look, detalhe = 'dois', pronto = null) { // `pronto`: resultado de montar(), para repetir a mesma pessoa sem refazer a malha
    const g = pronto || montar(look, [detalhe !== 'longe', detalhe !== 'perto']); super(g.J, ORD()); this.dividida = !!pronto;
    this.fase = Math.random(); this.t = Math.random() * 20; this.corr = 0; this.ar = 0; this.gira = 0; this.detalhe = detalhe; this.fecha = { L: 0.3, R: 0.3 }; this.piscar = Math.random() * 4; this.olhar = [0, 0]; this.look = { ...LOOK, ...look }; this.poe(g);
  }
  poe(g) {
    // Mão de repouso: direção dos dedos, dorso e eixo em que eles dobram
    this.H = {}; for (const l of ['L', 'R']) { const j = (n) => v3(...g.J[n + l].slice(1)), dir = j('dedos').sub(j('hand')).normalize(), lado = j('indicador').sub(j('mindinho')), dorso = v3().crossVectors(dir, lado).normalize(); if (dorso.y + dorso.x * (l === 'L' ? 1 : -1) < 0) dorso.negate(); const eixo = v3().crossVectors(dir, dorso).normalize(); this.H[l] = { inv: basis(dir, dorso, new THREE.Quaternion()).clone().invert(), eixo: eixo.negate(), dir, dorso }; }
    const faz = (geo) => { if (!geo) return null; const m = new THREE.SkinnedMesh(geo, materialGente()); m.customDepthMaterial = PROF; m.bind(this.skel, new THREE.Matrix4()); m.boundingSphere = esfera; m.receiveShadow = m.castShadow = true; this.root.add(m); return m; };
    this.perto = faz(g.perto); this.longe = faz(g.longe); if (this.perto && this.longe) this.lod(9); this.k = g.k; this.root.scale.setScalar(this.look.altura / g.k); const J = this.J; this.q0 = J.hips[2] - 0.96; this.qz = J.hips[3]; this.pe0 = J.footL[2]; this.br = (this.chain.armL.l1 + this.chain.armL.l2) / 0.541;
  }
  /** Troca o visual. O corpo pode mudar de proporção, então o esqueleto é refeito */
  vestir(look) { const pai = this.root.parent, novo = new Boneco({ ...this.look, ...look }, this.detalhe), { position, quaternion } = this.root; novo.root.position.copy(position); novo.root.quaternion.copy(quaternion); for (const k of ['fase', 't', 'corr', 'ar', 'gira', 'fecha']) novo[k] = this[k]; this.dispose(); if (pai) pai.add(novo.root); return Object.assign(this, novo); }
  limpa() { for (const m of [this.perto, this.longe]) if (m) { this.root.remove(m); if (!this.dividida) m.geometry.dispose(); } }
  lod(d) { if (this.perto && this.longe) { this.perto.visible = d < 9; this.longe.visible = d >= 9; } }
  dispose() { this.limpa(); this.root.removeFromParent(); this.skel.dispose(); }
  // Mão apontando numa direção, com o dorso para outro lado
  mao(l, dir, dorso) { this.set('hand' + l, basis(dir, dorso, new THREE.Quaternion()).clone().multiply(this.H[l].inv)); }
  dedos(l, a) { const { eixo, dorso } = this.H[l], b = this.bones; b['dedos' + l].quaternion.setFromAxisAngle(eixo, a * 0.95); b['pontas' + l].quaternion.setFromAxisAngle(eixo, a * 1.15); b['polegar' + l].quaternion.setFromAxisAngle(dorso, (l === 'L' ? 1 : -1) * a * 0.32); }
  // Olhos: piscam sozinhos e procuram pontos em volta
  rosto(dt, s) {
    this.piscar -= dt; if (this.piscar < -0.16) this.piscar = 1.6 + Math.random() * 4; if (Math.random() < dt * 0.5) this.alvoO = [(Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.14]; const a = this.alvoO || [0, 0]; for (const i of [0, 1]) this.olhar[i] = damp(this.olhar[i], a[i], 26, dt);
    const f = this.piscar < 0 ? Math.sin(((-this.piscar) / 0.16) * Math.PI) : 0, [y, p] = s.olho || this.olhar, b = this.bones; b.palpebra.quaternion.setFromAxisAngle(X1, clamp(f * 0.95 + p * 0.5 + (s.sono || 0), 0, 0.95)); for (const l of ['L', 'R']) b['olho' + l].quaternion.setFromEuler(new THREE.Euler(p, y, 0, 'YXZ')); b.queixo.quaternion.setFromAxisAngle(X1, s.fala ? Math.max(0, Math.sin(this.t * 13) * Math.sin(this.t * 4.3)) * 0.07 : 0);
  }

  /** s: { modo, vel, chao, olhar (rad), curva, … } */
  update(dt, s) {
    this.t += dt; const m = s.modo || 'pe'; this.rosto(dt, s); const alvo = s.dedos ?? (m === 'pilota' || m === 'dirige' ? 1.25 : 0.3 + this.corr * 0.75); for (const l of ['L', 'R']) this.dedos(l, (this.fecha[l] = damp(this.fecha[l], s.fone && l === 'R' ? 0.95 : alvo, 10, dt)));
    if (m === 'pe') this.locomover(dt, s); else this[m](s, dt);
  }
  locomover(dt, s) {
    const v = s.vel, fem = this.look.sexo === 'f', anda = clamp(v / 0.9, 0, 1); this.corr = damp(this.corr, clamp((v - 2.2) / 2.4, 0, 1), 8, dt); this.ar = damp(this.ar, s.chao === false ? 1 : 0, 12, dt); this.gira = damp(this.gira, clamp(s.curva || 0, -1, 1), 6, dt);
    const c = this.corr, ciclo = lerp(lerp(0.9, 1.42, clamp(v / 1.6, 0, 1)), 2.75, c), st = lerp(0.61, 0.36, c), tau = Math.PI * 2; this.fase = (this.fase + (v * dt) / ciclo) % 1;
    const h0 = this.pe0, f = this.fase, r = Math.sin(this.t * 1.7), bal = Math.sin(this.t * 0.55), par = 1 - anda, w = f * tau;
    const passo = (q) => { q = ((q % 1) + 1) % 1; const L = ciclo * st; if (q < st) { const u = q / st; return [L * (0.5 - u), h0 + 0.075 * Math.max(0, (u - 0.62) / 0.38) ** 2, u < 0.18 ? -0.3 * (1 - u / 0.18) : u > 0.6 ? ((u - 0.6) / 0.4) ** 1.5 * lerp(0.62, 0.9, c) : 0]; } const u = (q - st) / (1 - st), e = u * u * (3 - 2 * u); return [L * (-0.5 + e), (h0 + 0.075) * (1 - u) + h0 * u + Math.sin(u * Math.PI) * lerp(0.05, 0.3, c) * (1 - 0.3 * u), lerp(lerp(0.62, 1.15, c), -0.3, e)]; };
    const PL = passo(f), PR = passo(f + 0.5), quica = Math.cos(w * 2) * lerp(-0.018, 0.035, c) * anda;
    const hy = 0.935 + this.q0 - anda * 0.02 - c * 0.035 + quica + r * 0.0025 * par + this.ar * 0.02, lx = Math.sin(w + 0.4) * lerp(0.022, 0.008, c) * anda + bal * 0.018 * par, inc = c * 0.2 + anda * 0.035;
    this.bones.hips.position.set(lx, hy, this.qz - 0.01 + c * 0.03);
    const tq = Math.cos(w) * lerp(0.13, 0.2, c) * anda;
    this.set('hips', E(inc * 0.5, tq * 0.75, Math.sin(w) * (fem ? 0.075 : 0.045) * anda - bal * 0.03 * par - this.gira * c * 0.12));
    this.set('spine', E(inc * 0.85 + 0.02, tq * 0.1, -Math.sin(w) * 0.02 * anda + bal * 0.02 * par - this.gira * c * 0.1));
    this.set('chest', E(inc - 0.02 + r * 0.008, -tq * 0.85, -Math.sin(w) * 0.03 * anda + bal * 0.012 * par));
    const ol = clamp(s.olhar || 0, -1.1, 1.1), oy = s.olharY || 0; this.set('neck', E(inc * 0.5 + 0.08 - oy * 0.4, ol * 0.45 - tq * 0.3, 0)); this.set('head', E(inc * 0.1 - oy * 0.9 + 0.01 * r, ol, bal * 0.02 * par));
    for (const [k, sg, P] of [['L', 1, PL], ['R', -1, PR]]) {
      const alvo = v3(sg * lerp(0.095, 0.07, anda) + lx * 0.2 * anda, lerp(h0, P[1], anda), lerp(sg > 0 ? 0.035 : -0.045, P[0] + 0.0 - 0.02, anda));
      if (this.ar > 0.01) alvo.lerp(v3(sg * 0.1, 0.935 - (sg > 0 ? 0.62 : 0.74), sg > 0 ? 0.24 : -0.22), this.ar * 0.92);
      this.ik('leg' + k, alvo, v3(sg * 0.12, 0, 1)); this.set('foot' + k, E(lerp(0, P[2], anda) * (1 - this.ar) + this.ar * 0.5, sg * lerp(0.17, 0.05, anda), 0));
      // braço contrário à perna; cotovelo fecha correndo
      const o = this.where('upper' + k, v3()), b = -Math.cos(w + (sg > 0 ? 0 : Math.PI)) * anda, h = v3(sg * lerp(0.052, 0.03, c), lerp(-0.485, -0.3, c) + Math.abs(b) * lerp(0.02, 0.07, c), lerp(0.03 + b * -0.19, 0.17 + b * -0.24, c));
      if (this.ar > 0.01) h.lerp(v3(sg * 0.32, -0.2, 0.16), this.ar * 0.8);
      h.multiplyScalar(this.br); const m = s.braco?.[k]; if (m) h.lerp(m.p, m.k);
      h.applyQuaternion(E(0, -tq * 0.5, 0)); this.ik('arm' + k, o.clone().add(h), v3(sg * 0.16, -0.15, -1));
      const fd = v3().copy(h).normalize().lerp(v3(-sg * 0.1, -0.35, 0.9), 0.18 + c * 0.5); if (m?.d) fd.lerp(m.d, m.k); this.mao(k, fd.normalize(), m?.o || v3(sg, 0.1, 0.0));
    }
  }
  base(hx, hy, hz, inc, giro = 0) { this.bones.hips.position.set(hx, hy, hz + this.qz); this.set('hips', E(inc[0], giro, 0)); this.set('spine', E(inc[1], giro * 0.8, 0)); this.set('chest', E(inc[2] + Math.sin(this.t * 1.7) * 0.006, giro * 0.6, 0)); }
  // Sentado: s.assento (altura), s.reclina
  senta(s) {
    const a = s.assento ?? 0.45, k = s.reclina ?? 0.12, b = Math.sin(this.t * 0.6); this.base(0, a + 0.09, 0, [-0.25 - k, -k, -k * 0.6]); this.set('neck', E(0.1, (s.olhar || 0) * 0.5, 0)); this.set('head', E(0.05 + b * 0.05, (s.olhar || 0) + b * 0.16, 0));
    for (const [l, sg] of [['L', 1], ['R', -1]]) { this.ik('leg' + l, v3(sg * 0.13, 0.09, 0.44 + (sg > 0 ? 0.05 : 0)), v3(sg * 0.12, 1, 0.5)); this.set('foot' + l, E(0, sg * 0.15, 0)); const kn = this.where('shin' + l, v3()); if (s.fone && sg < 0) { this.ik('armR', v3(-0.07, a + 0.42, 0.27), v3(-0.6, -0.8, -0.2)); this.mao('R', v3(0.3, 0.55, 0.75), v3(-0.9, 0.1, 0.4)); } else { this.ik('arm' + l, kn.add(v3(-sg * 0.01, 0.095, -0.07)), v3(sg * 0.7, -0.3, -0.6)); this.mao(l, v3(-sg * 0.12, -0.25, 1).normalize(), v3(0, 1, 0.1)); } }
    if (s.fone) this.set('head', E(0.42, -0.08, 0));
  }
  // Deitado na toalha, de costas
  deita() {
    this.base(0, 0.13, 0, [-1.52, -1.5, -1.47]); this.set('neck', E(-1.35, 0, 0)); this.set('head', E(-1.25 + Math.sin(this.t * 0.3) * 0.03, 0.12, 0));
    for (const [l, sg] of [['L', 1], ['R', -1]]) { this.ik('leg' + l, v3(sg * 0.12, sg > 0 ? 0.08 : 0.06, sg > 0 ? 0.55 : 0.85), v3(0, 1, 0.02)); this.set('foot' + l, E(sg > 0 ? 0 : -1.15, sg * 0.3, 0)); if (sg > 0) { this.ik('armL', v3(0.13, 0.12, -0.72), v3(1, 0, -0.4)); this.mao('L', v3(-1, 0, -0.1), v3(0, -1, 0)); } else { this.ik('armR', v3(-0.36, 0.05, -0.02), v3(-1, 0.1, 0)); this.mao('R', v3(0.05, 0, 1), v3(0, 1, 0)); } }
  }
  // Dirigindo: s.volante = {x,y,z,r} no espaço do corpo, s.dir = ângulo
  dirige(s) {
    const a = s.assento, V = s.volante, g = s.dir || 0; this.base(0, a + 0.09, 0, [-0.42, -0.3, -0.2]); this.set('neck', E(0.02, g * 0.12, 0)); this.set('head', E(0.03, g * 0.35 + (s.olhar || 0), 0));
    for (const [l, sg] of [['L', 1], ['R', -1]]) { this.ik('leg' + l, v3(sg * 0.13, a - 0.1, 0.72), v3(sg * 0.25, 1, 0.2)); this.set('foot' + l, E(-0.75, sg * 0.1, 0)); const an = g * 1.6 + (sg > 0 ? 0.15 : Math.PI - 0.15); this.ik('arm' + l, v3(V.x + Math.cos(an) * V.r, V.y + Math.sin(an) * V.r * 0.9 - 0.02, V.z - 0.05 - Math.sin(an) * V.r * 0.35), v3(sg * 0.7, -0.8, -0.1)); this.mao(l, v3(-sg * 0.35, 0.45, 0.8).normalize(), v3(sg * 0.7, 0.6, -0.2)); }
  }
  // Pilotando moto: s.moto = { banco:[y,z], guidao:[x,y,z], pedal:[x,y,z], inc } no espaço da moto
  pilota(s) {
    const M = s.moto, i = M.inc + (s.abaixa || 0), d = s.pende || 0; this.base(d * 0.09, M.banco[0] + 0.1, M.banco[1], [i * 0.62, i * 0.95, i * 1.08], 0); this.set('neck', E(i * 0.55, d * 0.1, -d * 0.12)); this.set('head', E(i * 0.12, d * 0.4 + (s.olhar || 0), -d * 0.22));
    for (const [l, sg] of [['L', 1], ['R', -1]]) { const pe = s.parado && sg > 0 ? v3(0.33, 0.09 - (s.chao || 0), M.pedal[2] + 0.22) : v3(sg * M.pedal[0], M.pedal[1] + 0.07, M.pedal[2] - 0.03); this.ik('leg' + l, pe, v3(sg * (0.42 + Math.max(0, -d * sg) * 1.2), 0.25, 1)); this.set('foot' + l, E(s.parado && sg > 0 ? 0 : 0.22, sg * 0.12, 0)); const g = M.guidao, st = (s.dir || 0) * sg; this.ik('arm' + l, v3(sg * (g[0] - 0.045), g[1] + 0.045, g[2] - 0.075 - st * 0.08), v3(sg * 0.85, -0.25 - i * 0.3, -0.35)); this.mao(l, v3(-sg * 0.22, -0.28, 0.93).normalize(), v3(sg * 0.12, 0.95, 0.3)); }
  }
}
