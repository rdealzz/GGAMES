import { detalhe } from './shell.js';
import * as THREE from 'three';
import { compacta } from './compacta.js';
import url from '../assets/malhas/gente.bin?url';
import { Esqueleto, basis, giro, rq, rv, v3 } from './esqueleto.js';
import { opt } from './opcoes.js';
import { caixaRuido, ruido3 } from './ruido.js';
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
export const ESTAMPAS = [['0', 'Lisa'], ['1', 'Listrada'], ['2', 'Florida'], ['3', 'Onda no peito'], ['4', 'Duas cores'], ['5', 'Estonada'], ['6', 'Xadrez'], ['7', 'Camuflada']];
export const CORES_ROUPA = ['#ece8df', '#202327', '#80868b', '#9c3228', '#cf7230', '#d5ab42', '#3f7350', '#23766f', '#2f6a9c', '#283759', '#65487a', '#c0708a'];
export const OLHOS = ['#3a2416', '#5d3b20', '#5a6338', '#4c7186', '#6c767a'];
export const TRACOS = [['nariz_largo', 'Largura do nariz'], ['nariz_comprido', 'Tamanho do nariz'], ['nariz_ponta', 'Ponta do nariz'], ['nariz_adunco', 'Osso do nariz'], ['labio', 'Lábios'], ['boca_larga', 'Largura da boca'], ['olho_grande', 'Tamanho dos olhos'], ['olho_puxado', 'Canto dos olhos'], ['olho_afastado', 'Distância dos olhos'], ['sobrancelha', 'Ângulo da sobrancelha'], ['maca', 'Maçã do rosto'], ['bochecha', 'Bochecha'], ['mandibula', 'Mandíbula'], ['queixo_largo', 'Largura do queixo'], ['queixo_projetado', 'Projeção do queixo'], ['rosto_gordo', 'Rosto cheio'], ['orelha', 'Orelhas']];
export const LOOK = { sexo: 'm', tom: 0.42, etnia: [0.55, 0.4, 0.05], idade: 0, forte: 0.25, peso: 0, tracos: { mandibula: 0.4, sorriso: 0.2 }, cabelo: 'curto', corCabelo: '#1a1512', barba: 'cheia', fio: 0.6, olhos: '#3a2416', sobrancelha: 0, blusa: 'camiseta', corBlusa: '#ece8df', corBlusa2: '#23766f', estampa: 3, baixo: 'bermuda', corBaixo: '#283759', pes: 'tenis', corPes: '#ece8df', cabeca: 'nada', corCabeca: '#202327', oculos: false, corrente: false, altura: 1 };

let D = null, TX = null;
export const loadGente = () => (D && TX ? Promise.resolve(D) : (loadGente.p ??= Promise.all([D || dados(), texturas()]).then(([d, t]) => { TX = t; loadGente.p = null; return (D = d); })));
/** Manda as fotos para a placa já comprimidas. Cabelo fica de fora: o recorte dos fios não aguenta a troca */
export const compactaGente = (renderer) => compacta(renderer, [TX.rosto, TX.corpo, TX.pano, TX.pelo]);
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
  const lista = async (n, base, w, h, cs, faz, px = 4) => { const d = new Uint8Array(w * h * px * n), im = await Promise.all(Array.from({ length: n }, (_, i) => pega(base + i))); im.forEach((b, i) => { faz(b, i, d.subarray(i * w * h * px, (i + 1) * w * h * px), w, h); b.close(); }); const t = new THREE.DataArrayTexture(d, w, h, n); t.format = px === 2 ? THREE.RGFormat : THREE.RGBAFormat; t.colorSpace = cs ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = leve ? 2 : 8; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; }; return t; }; // já na placa, a cópia do navegador (96 MB no total) não serve para mais nada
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
${ruido3('nn')}
float bl(float a,float b,float v){return smoothstep(a,b,v);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
uniform float uso; // 0 = roupa de loja, 1 = roupa de quem está em campo: poeira, suor e sol
// Eixo do braço no corpo em repouso: os vincos da manga dão a volta nele, os pelos correm ao longo
const vec3 BR=vec3(.735,-.678,0.);
float noBraco(vec3 p){return smoothstep(.20,.27,abs(p.x))*step(.72,p.y);}
// Vincos do pano: cristas finas e tortas, deitadas em volta do braço e da perna. Devolve de 0 (fundo) a 1 (crista)
float vinca(vec3 q,vec3 w,float t){float a=1.-abs(nn(vec3((q.x+w.x)*15.,(t+w.y*1.6+q.x*.35)*46.,(q.z+w.z)*15.))-.5)*2.,b=1.-abs(nn(vec3((q.x+w.z)*30.+9.,(t+w.x*2.-q.z*.5)*88.,(q.z+w.y)*30.))-.5)*2.;return a*a*a*.68+b*b*b*.32;}
float vinco(vec3 p,float br){vec3 q=vec3(abs(p.x),p.yz),w=.022*vec3(nn(p*11.),nn(p*11.+7.),nn(p*11.+3.));float t=dot(q,BR);return mix(br<1.?vinca(q,w,q.y):0.,br>0.?vinca(q-BR*t,w,t):0.,br);}
// Fios desenhados no espaço do rosto: camada 0 fios, 1 contornos da barba, 2 e 3 sobrancelhas
vec3 pelos(vec2 u,float l){vec2 q=vec2((u.x-.75)/.25,(1.-u.y-.325)/.375);return texture(tPelo,vec3(q,l)).rgb*step(0.,q.x)*step(0.,q.y)*step(q.y,1.);}
float contorno(vec2 u,float e){vec3 c=pelos(u,1.);float m=e<2.5?c.r:e<3.5?c.g:c.b;return clamp(m-max(0.,nn(vec3(u*vec2(700.,1500.),3.))-.22)*1.15*(1.-m*m),0.,1.);}
vec3 pele(vec2 u,float l){vec2 q=vec2(u.x,1.-u.y),f=vec2((q.x-.625)/.375,(q.y-.165)/.7);vec3 a=texture(tCorpo,vec3(q,l)).rgb,b=texture(tRosto,vec3(f,l)).rgb;return mix(a,b,step(.002,f.x)*step(.002,f.y)*step(f.y,.998));}
`;
const CORPO = /* glsl */ `
int tp=int(vT.x*255.+.5);vec3 C=lin(vC1.rgb),c2=lin(vC2.rgb);float RU=.8,ME=0.,AL=0.,PL=0.,FI=0.,PF=0.;vec3 NT=vec3(0,0,1);vec3 p=vR;float ax=abs(p.x);float fz=1./(1.+dot(fwidth(p),vec3(900.)));
if(tp==0){ // pele: mistura de duas fotos no tom escolhido
  float lbs=floor(vT.w*255.+.5),sob=floor(lbs/8.);vec3 a=pele(vU,floor(vT.y*255.+.5)),b=pele(vU,mod(lbs,8.));vec3 S=exp(mix(log(a+.004),log(b+.004),vC1.a))*C*2.;float lum=dot(S,vec3(.3,.6,.1));S=mix(vec3(lum),S,.80)*.95;
  // rosto: o sangue aparece no nariz, nas maçãs e nas orelhas; em volta dos olhos a pele é mais fina e escura
  vec2 fq=vec2((vU.x-.625)/.375,(.835-vU.y)/.7),fr=vec2((fq.x)*.375,abs(fq.y-.504)*.7);float rosto=step(.08,fq.x)*step(0.,fq.y)*step(fq.y,1.);
  float rub=rosto*(bl(.026,.004,length(fr-vec2(.247,.0)))*.7+bl(.050,.008,length(fr-vec2(.250,.056)))*.75+bl(.03,.01,length(fr-vec2(.225,.166)))*.6+bl(.03,.0,length(fr-vec2(.33,.0)))*.25);
  float fund=rosto*bl(.034,.012,length((fr-vec2(.216,.034))*vec2(1.,.8)));S*=mix(vec3(1.),vec3(1.04,.88,.85),rub*(.50+.5*nn(p*70.)));S*=mix(vec3(1.),vec3(.80,.74,.76),fund*.55);
  // A pele nunca é de uma cor só: sangue em manchas por baixo, melanina em sardas, veia no antebraço, pelo fino ao longo do braço
  float br=noBraco(p),m1=nn(p*19.),m2=nn(p*47.+3.),m3=nn(p*120.+8.),gm=1./(1.+dot(fwidth(p),vec3(260.)));
  S*=mix(vec3(1.02,1.02,1.),vec3(1.,.90,.86),bl(.30,.78,m1*.55+m2*.45));S*=mix(1.,.90+.20*m3,gm);
  {vec3 g=p*150.,i=floor(g);float h=hh(i),r=length(fract(g)-.5-(vec3(hh(i+3.),hh(i+5.),hh(i+9.))-.5)*.5);S*=mix(vec3(1.),vec3(.74,.60,.50),bl(.36,.16,r)*step(.86,h)*gm*(.35+.65*bl(.45,.75,m1)));
   g=p*19.;i=floor(g);r=length(fract(g)-.5-(vec3(hh(i+2.),hh(i+4.),hh(i+6.))-.5)*.6);S*=mix(vec3(1.),vec3(.34,.24,.20),bl(.040,.026,r)*step(.80,hh(i+1.)));}
  float al1=dot(vec3(ax,p.yz),BR),veia=0.;if(br>.01){vec3 rr=vec3(ax,p.yz)-BR*al1;float w=nn(vec3(al1*16.,rr.z*34.,rr.x*34.));veia=bl(.055,.012,abs(w-.5))*br*bl(.30,.40,ax)*bl(.25,.6,nn(p*8.+2.));S*=mix(vec3(1.),vec3(.86,.94,.93),veia*.8);
   float pl=nn(vec3(al1*120.+rr.z*80.,rr.z*1900.,rr.x*1900.)),dn=br*bl(.27,.36,ax)*(1.-vM.w)*bl(.2,.6,nn(p*14.+5.));S*=1.-dn*(.07+.30*bl(.58,.80,pl)*clamp(fz*1.6,0.,1.));}
  float po=nn(vec3(vU*vec2(2600.,2600.),1.)),n=nn(p*46.),li=abs(nn(p*vec3(330.,250.,330.))-.5)*2.;AL=lum*.0013+(po*.00020+li*.00026+(fz>.22?nn(p*520.):.5)*.00030)*fz+(m3*.00055+veia*.0009)*gm;PL=1.;
  RU=.66-.13*bl(.42,.72,nn(p*30.+4.))+.12*(m3-.5)-rosto*(.07*bl(.05,.0,abs(fr.y))+.04*rub);S=mix(S,S*vec3(.66,.52,.46),bl(.80,.90,nn(p*95.+7.))*.30*fz);
  // lábio
  S=mix(S,S*mix(vec3(1.),vec3(1.05,.70,.68),vM.w),vM.y);RU=mix(RU,.36,vM.y);
  // cabelo raspado ou raiz, com a borda desfiada
  float f1=nn(vec3(vU*vec2(420.,2600.),2.)),f2=nn(vec3(vU*vec2(160.,900.),5.));float co=bl(.34,.80,vM.x+(f2-.5)*.42+(f1-.5)*.42);S=mix(S,c2*.7,co*(.58+.38*f1));RU=mix(RU,.8,co*.7);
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
  vec3 bc=vec3(.62,.575,.545);float ve=bl(.47,.5,nn(vec3(e*9.+nn(vec3(e*16.,1.)),4.)))*bl(.53,.5,nn(vec3(e*9.+nn(vec3(e*16.,1.)),4.)));bc*=mix(.42,.92,clamp(fz*1.7,0.,1.));bc=mix(bc,vec3(.55,.2,.16),ve*bl(.55,.95,r)*.4+bl(.72,1.05,abs(e.x))*.35);
  C=mix(bc,iris,bl(.505,.465,r));C*=1.-.62*bl(.42,.475,r)*bl(.55,.495,r);C=mix(C,vec3(.003),bl(.185,.16,r));C*=mix(1.,.38,bl(.12,.52,e.y))*mix(1.,.72,bl(-.3,-.62,e.y));RU=.045;AL=0.;
}
else if(tp==3||tp==5){ // fios em placas com transparência
  vec2 t=texture(tCabelo,vec3(vU.x,1.-vU.y,floor(vT.y*255.+.5))).rg;float al=clamp((t.g-(tp==3?.38:.5))/max(fwidth(t.g)*1.3,.02)+.5,0.,1.);if(al<.25)discard;diffuseColor.a=al;
  if(tp==3){float lc=dot(C,vec3(.3,.6,.1));float fi=nn(vec3(vU.x*620.,vU.y*11.,1.))*.6+nn(vec3(vU.x*230.,vU.y*5.,7.))*.4;C=mix(vec3(lc),C,.86)*(.24+1.5*t.r*t.r)*mix(1.,.45+1.1*fi,clamp(fz*1.4,0.,1.));RU=.66;FI=1.;AL=t.r*.0012;}else{C*=.6;RU=.8;}
}
else if(tp==4){ // tecido
  float br=noBraco(p),vi=0.;PF=1.;
  float cam=floor(vT.y*255.+.5),fl=floor(vT.w*255.+.5);vec3 k=vec3(.85,.5,.5);if(cam<200.)k=texture(tPano,vec3(vU.x,1.-vU.y,cam)).rgb;vec2 nxy=(k.yz-.5)*2.;nxy*=1.25;NT=normalize(vec3(nxy,1.));float g=k.x;
  float pt=floor(vC2.a*8.+.5),wv=sin(p.x*2300.)*sin(p.y*2300.)*fz;RU=.88;
  if(fl==1.){float w=bl(.5,.95,g);C=mix(C*(.30+.85*g),mix(C,vec3(.62,.70,.80),.72),w*.55);float de=nn(vec3(vU*vec2(900.,150.),1.));C*=.84+.32*de;RU=.94;{float bd=vM.x*.05;C=mix(C,vec3(.42,.20,.06),bl(.0012,.0004,abs(bd-.014))*step(.4,fract((p.x+p.y)*170.))*.8*fz);C*=mix(.6,1.,bl(0.,.004,bd));}} // jeans
  else if(fl==7.){float de=nn(vec3(vU*vec2(1300.,1300.),1.));C*=.30+.98*bl(.12,.95,g);C*=.90+.16*de;C=mix(C,C*1.22+.012,bl(.70,.98,g)*.35);RU=.93;AL=(sin((p.x+p.y)*2600.)*.5+.5)*.00006*fz;} // brim de calça cargo
  else if(fl==4.){vec3 sh=vec3(.72);C=mix(C*(.5+g*2.6),mix(c2*(g*1.3),sh*g,bl(.62,.8,g)),bl(.24,.4,g));RU=.72;} // terno
  else if(fl==5.){C=mix(c2*.9,C,bl(.35,.8,g));C*=.8+.25*g;}                                        // vestido estampado
  else if(fl==6.){C*=.18+g*1.05;RU=.55-.2*g;}                                                       // calçado
  else{
    float sg=cam<200.?mix(1.,g/.84,fl==2.?0.:1.):1.;sg=clamp(sg,.35,1.15);
    if(pt==1.)C=fl==3.?mix(C,c2,bl(.52,.72,g)):mix(C,c2,step(.5,fract(p.y*15.)));
    else if(pt==2.){float at=0.;vec3 K=C;for(int i=0;i<2;i++){float es=i==0?9.:15.;vec3 q=vec3(p.xy*es+float(i)*3.7,p.z>.0?1.:9.);vec2 id=floor(q.xy),f=fract(q.xy)-.5+(vec2(hh(vec3(id,q.z)),hh(vec3(id,q.z+5.)))-.5)*.45;float an=atan(f.y,f.x)+hh(vec3(id,3.))*6.,r=length(f);float pe=.29+.13*cos(an*5.),fo=bl(.0,.06,.44*abs(cos(an*1.5+1.))-r);vec3 cf=mix(c2,mix(c2,vec3(.85,.62,.2),.6),step(.6,hh(vec3(id,11.))));K=mix(K,mix(c2,vec3(.05,.20,.09),.75)*(.7+.5*r),fo*step(.35,hh(vec3(id,21.))));float fl2=bl(0.,.05,pe-r)*step(.22,hh(vec3(id,7.)));K=mix(K,cf*(.55+1.5*r+.18*cos(an*5.)),fl2);K=mix(K,vec3(.75,.42,.08),bl(.085,.055,r)*fl2);}C=K;}
    else if(pt==3.&&p.z>.02){vec2 q=(p.xy-vec2(0.,1.30))/.066;float r=length(q);float w1=abs(q.y-.28*sin(q.x*3.4+.6)-.2)-.085,w2=abs(q.y-.28*sin(q.x*3.4+1.2)+.28)-.085;float lg=max(bl(.02,-.02,abs(r-1.)-.07),max(bl(.02,-.02,w1),bl(.02,-.02,w2))*bl(.9,.86,r));C=mix(C,c2,lg*(.86+.14*nn(p*400.)));}
    else if(pt==4.)C=mix(C,c2,bl(1.252,1.248,p.y));
    else if(pt==6.){vec2 q=vec2(p.x+(p.z>.0?0.:.012),p.y)/.062,f=abs(fract(q)-.5),L=smoothstep(.27,.255,f),n2=smoothstep(.022,.014,abs(fract(q+.5)-.5)),n3=smoothstep(.45,.462,f);float tw=mix(.5,step(.5,fract((p.x+p.y)*520.)),fz);vec3 cl=vec3(.55,.50,.40);C=mix(C,c2,L.x*mix(.5,tw,.6));C=mix(C,c2,L.y*mix(.5,1.-tw,.6));C=mix(C,c2*.5,L.x*L.y*.55);C=mix(C,cl,max(n2.x,n2.y)*.55);C=mix(C,c2*.6,max(n3.x,n3.y)*.35);} // xadrez de flanela
    else if(pt==5.){float m=nn(p*9.)+.5*nn(p*21.)+.25*nn(p*47.);C=mix(C*.75,mix(C,vec3(.7),.45),bl(.62,1.15,m));}
    else if(pt==7.){vec3 q=p*vec3(1.,1.25,1.);q+=.05*vec3(nn(q*14.),nn(q*14.+9.),nn(q*14.+4.));float a1=nn(q*13.),a2=nn(q*17.+20.),a3=nn(q*21.+40.);vec3 K=C;C=mix(C,c2,bl(.52,.545,a1));C=mix(C,K*.42,bl(.60,.625,a2));C=mix(C,mix(K,c2,.5)*1.55,bl(.66,.685,a3));}
    C*=sg*mix(1.,.80,bl(.45,.95,dot(C,vec3(.333))));C*=.9+.12*nn(p*38.)+wv*.05;AL=wv*.00008;
    if(fl==8.){float an=atan(p.x,p.z-.005)/DOIS_PI*6.,gm=abs(fract(an)-.5)*.62;float ab=step(.034,vM.x*.05);float co=bl(.0016,.0004,gm)*ab;float pp=bl(.0011,.0004,abs(gm-.006))*step(.5,fract(p.y*170.))*ab;float be=vM.x*.05,li=(1.-ab)*bl(.0011,.0004,abs(fract(be/.0062)*.0062-.003))*step(.5,fract((p.x+p.z)*120.));C*=(1.-.5*co*fz)*(1.+.35*max(pp,li)*fz);AL-=co*.0012;{float gg=1.-abs(fract(an)-.5)*2.;ab=bl(.030,.046,vM.x*.05);AL+=ab*(1.-gg*gg*gg*gg*gg*gg)*.0020;C*=mix(.86,1.08,nn(p*31.))*mix(1.,.80,bl(.8,1.,gg)*ab);C=mix(C,C*1.5+.01,bl(.012,.002,vM.x*.05)*.35*uso);}AL+=sin((p.x+p.y)*2100.)*.00006*fz;RU=.9;}
    // acabamento: gola canelada, costura dupla e a beirada com espessura
    else if(cam<200.){float bd=vM.x*.05;if(bd<.045){float go=vM.y>.5?bl(1.33,1.36,p.y)*bl(.17,.14,ax):0.;float lg=go>.5?.020:.017,dt=step(.45,fract((atan(p.x,p.z)*.16+p.y)*150.));float l1=bl(.0013,.0004,abs(bd-lg)),l2=bl(.0013,.0004,abs(bd-lg+.005))*(1.-go);C*=1.-.34*(l1+l2)*(go>.5?1.:dt)*fz;if(go>.5&&bd<lg){float cn=sin(atan(p.x,p.z+.02)*150.);C*=1.+.09*cn*fz;AL+=cn*.0005*fz;}AL+=bl(lg+.001,lg-.001,bd)*.0007;C*=mix(.76,1.,bl(.0,.004,bd));}}
    if(cam>200.){AL+=nn(vec3(p.x*30.,p.y*9.,p.z*30.))*.0025;}
  }
  // Acabamento de todo pano: vinco que escurece no fundo e gasta na crista, fio irregular, sol, poeira e suor
  if(fl!=6.&&cam<200.){float gm=1./(1.+dot(fwidth(p),vec3(200.))),cor=dot(C,vec3(.3,.6,.1)),onde=mix(mix(.55,1.,bl(.30,.16,abs(p.y-.50))+bl(.16,.04,p.y)),1.,br);if(fl==8.)onde=0.;if(p.y>.95&&br<.5)onde=.75;
    vi=vinco(p,br);float vv=(vi-.30)*onde;AL+=vv*(fl==9.?.0030:.0042);C*=1.+clamp(vv,-.4,.5)*.62;C=mix(C,vec3(cor)*vec3(1.05,1.,.93)+.004,bl(.55,.95,vi)*onde*.13);
    vec3 nr=abs(normalize(cross(dFdx(p),dFdy(p))+1e-9));vec2 q=nr.z>nr.x?p.xy:p.zy;
    float f1=nn(vec3(q.x*110.,q.y*1300.,1.)),f2=nn(vec3(q.x*1300.,q.y*110.,5.));C*=mix(1.,.80+.40*(f1*.5+f2*.5),clamp(fz*2.,0.,1.));
    C*=.86+.26*nn(p*vec3(260.,260.,260.))*gm+.14*(1.-gm);
    if(uso>.0&&fl!=9.&&fl!=1.&&fl!=8.){vec2 g=abs(fract(q/.0068)-.5)*.0068;float gr=max(bl(.00075,.0002,g.x),bl(.00075,.0002,g.y))*gm;C*=1.+gr*.26;AL+=gr*.00028;} // ripstop
    if(fl==9.){float g1=nn(p*430.),g2=nn(p*950.);AL+=(abs(g1-.5)*.00042+g2*.00010)*fz;RU=.40+.26*nn(p*37.)+.12*(1.-vi);C=mix(C,C*1.6+.008,bl(.50,1.,vi)*.26+bl(.60,.82,nn(p*52.+3.))*.16);PF=.15;} // couro vivido
    float s1=nn(p*5.5+2.),s2=nn(p*23.),baixo=bl(.62,.04,p.y);
    C=mix(C,vec3(.33,.275,.20)*(.55+.5*s2),uso*clamp((bl(.42,.85,s1*.6+s2*.4)*.22+baixo*(.16+.34*s2)+bl(.13,.02,abs(p.y-.50))*step(0.,p.z)*.28*s2),0.,.55));
    C=mix(C,C*1.12+.003,uso*bl(1.33,1.47,p.y)*.55*(.6+.6*s2)); // sol no ombro
    float su=max(bl(.085,.02,length(vec2(ax-.185,(p.y-1.31)*.8)))*.9,bl(1.345,1.41,p.y)*bl(.13,.07,ax)*.75);su=bl(.30,.62,su*(.55+.8*s2))*uso*step(.95,p.y)*step(fl,8.5);C*=1.-.40*su;RU=mix(RU,.62,su*.5);
  }
}
else if(tp==6){C=vT.w>.002?c2*.5:C;C*=.75+.3*nn(p*260.);RU=.82;}
else if(tp==7){ // tricô da balaclava e pano da bandana; vM.x = distância até a abertura
  float f=(vM.x*60.-20.)*.001,pn=vM.y,cz=vC2.a*.2-.1,an=atan(p.x,p.z-cz),lp=length(fwidth(p));if(f<0.)discard;
  if(pn<.5){float u=an/DOIS_PI*112.,fr=1.-bl(.0016,.0052,lp),fv=1.-bl(.0006,.0019,lp),rb=.5+.5*cos(u*DOIS_PI),v=fract(p.y/.0031+abs(fract(u*2.)-.5)*1.1),pto=sin(v*3.1416),h=mix(.5,rb,fr)*mix(.68,.45+.55*pto,fv);
    float bo=bl(.0095,.0075,f);if(bo>0.){float b2=.5+.5*cos(f*DOIS_PI/.0031),v2=.5+.5*sin((an*.1+p.y)*2100.);h=mix(h,mix(.6,b2*(.6+.4*v2),fr),bo);AL+=bo*sin(clamp(f/.0095,0.,1.)*3.1416)*.0016;}
    C*=.40+.86*h;C*=.84+.3*nn(p*42.);C+=C*.55*bl(.62,.95,nn(p*vec3(1500.,700.,1500.)))*fv;AL+=h*.0011*fr;RU=.96;C*=mix(.55,1.,bl(0.,.002,f));}
  else{vec2 q=vec2(an*.095,p.y)/.021;q.x+=.5*mod(floor(q.y),2.);vec2 id=fract(q)-.5;float r=length(id),a2=atan(id.y,id.x),fl2=bl(.03,-.03,r-.22-.09*cos(a2*5.)),mi=bl(.03,0.,abs(r-.40)-.025);C=mix(C,vec3(.60,.56,.48),(max(fl2*step(.09,r),mi*step(.0,sin(a2*14.))))*.62);
    float bh=bl(.0075,.0070,f);C*=mix(1.,.72+.2*sin(an*900.)*fz,bh);AL=nn(vec3(p.x*24.,p.y*60.,p.z*24.))*.0022+sin(p.x*2300.)*sin(p.y*2300.)*fz*.00005+bh*.0005;C*=.82+.3*nn(vec3(p.x*24.,p.y*60.,p.z*24.));RU=.86;}
}
else if(tp==9){ // couro: luva e coturno. vM = lado, comprimento e costas da mão
  float g1=nn(p*620.),g2=nn(p*1500.),v=nn(p*vec3(38.,38.,90.)),gr=abs(g1-.5)*2.;C*=.74+.5*nn(p*30.);C*=1.-.28*(1.-bl(0.,.35,gr))*fz;AL=(bl(0.,.4,gr)*.00016+g2*.00005)*fz+abs(v-.5)*.0016;RU=.50+.22*nn(p*55.);C=mix(C,C*1.7+.012,bl(.60,.80,v)*.35);
  if(vT.w<.002){float ds=bl(.50,.60,vM.z),co=bl(.08,.18,vM.y),k=min(min(abs(vM.x-.28),abs(vM.x-.52)),abs(vM.x-.76)),sp=bl(.05,.015,k)*bl(.52,.60,vM.y);
    vec3 pal=vec3(.115,.078,.044)*(.7+.6*nn(p*70.));C=mix(pal,lin(vC1.rgb)*1.5*(.66+.55*nn(p*60.))*(1.+.35*sin((p.x+p.y)*2400.)*sin((p.y-p.z)*2400.)*fz),ds);RU=mix(.86,.92,ds);PF=.5;AL=(gr*.0003+g2*.0001)*fz+abs(v-.5)*.0022;
    float jt=bl(.022,.004,min(abs(vM.y-.70),abs(vM.y-.85)))*(1.-ds*.4);C*=1.-.45*jt;AL-=jt*.0012;C*=1.-.6*sp;AL-=sp*.0011;
    float no=ds*bl(.40,.43,vM.y)*bl(.555,.525,vM.y)*bl(.06,.11,k);C=mix(C,vec3(.030,.031,.032),no);RU=mix(RU,.42+.15*nn(p*90.),no);AL+=no*.0030*(1.-pow(abs(vM.y-.478)/.075,2.));
    float fa=ds*bl(.012,.004,abs(vM.y-.30))*step(.4,fract(vM.x*22.))+ds*bl(.010,.003,abs(vM.y-.385))*step(.4,fract(vM.x*22.));C=mix(C,vec3(.12,.10,.07),fa*fz*.8);C=mix(C,C*1.7+.012,bl(.62,.86,v)*.4);}
  else if(vT.w<.3){C=lin(vC1.rgb)*(.55+.9*(.5+.5*sin((p.x*1.+p.y*1.3)*2600.)*fz));RU=.9;AL=0.;} // cadarço
  else if(vT.w<.7){float S=vM.x*.3-.08,Y=vM.y*.25-.02,go=bl(.0062,.0045,Y)*bl(.30,.22,abs(fract(S/.0135)-.5));C=lin(vC1.rgb)*(.75+.4*nn(p*70.));C*=1.-.72*go*(1.-bl(.0,.012,length(fwidth(p))*3.));float fi=bl(.0011,.0004,abs(Y-.0078));C*=1.-.5*fi;C=mix(C,vec3(.12,.10,.075),bl(.45,.8,nn(p*33.))*bl(.012,-.012,Y)*.45);RU=.86;AL=go*-.0012+nn(p*900.)*.00008*fz;} // sola
  else{float S=vM.x*.3-.08,Y=vM.y*.25-.02,tt=abs(vM.z-.5)*.12,fr=S-.02;
    float bi=S-(.150-9.*tt*tt),pai=min(tt-.027,min(Y-(.050+.35*max(0.,.02-S)),.112-S)),gu=.0125-tt; // biqueira, lona lateral, língua
    float na=bl(.0,.0012,pai)*bl(.03,.045,Y);float wv=sin(p.y*2100.)*sin((p.x+p.z)*2100.);C=mix(C,lin(vC1.rgb)*(.52+.16*wv*fz)*(.8+.35*nn(p*26.)),na);RU=mix(RU,.93,na);
    float li=gu>0.&&S>.03&&Y>.055?1.:0.;C*=1.-.35*li;AL-=li*.0012;C*=1.-.55*bl(.0016,.0,abs(gu))*step(.03,S)*step(.055,Y);
    float cs=min(abs(bi)-.0012,abs(pai+.0022)-.0002),pp=bl(.0009,.0003,min(min(abs(bi-.0035),abs(bi-.0062)),min(abs(pai+.003),abs(pai+.0056))+(Y<.03?1.:0.)));C*=1.-.5*bl(.0012,.0,abs(bi));AL+=bl(-.001,.001,bi)*.0008;AL-=na*.0009;C=mix(C,C*2.1+.018,pp*step(.38,fract((S+Y)/.0032))*fz);
    vec2 il=vec2(tt-.0175,(fract((Y-.064)/.0145+.5)-.5)*.0145);float ir=length(il);if(Y>.058&&S>.02){C=mix(C,vec3(.03),bl(.0034,.0028,ir));ME=bl(.0034,.0030,ir)*bl(.0014,.0019,ir)*.8;RU=mix(RU,.35,ME);C=mix(C,vec3(.16,.14,.11),ME);}
    C=mix(C,C*1.5+vec3(.016,.013,.009),bl(.5,.85,nn(p*48.))*(bl(.06,.0,Y)*.45+.12));} // cabedal
}
else if(tp==8){float lk=sin(vU.x*DOIS_PI*70.);C=C*1.2;ME=1.;RU=.24;AL=lk*.0008;}
else if(tp==10){int g=int(vT.w*255.+.5);if(g==1){C=vec3(.010,.011,.014);RU=.05;ME=.3;}else if(g==2){C=vec3(.02);RU=.55;}else{RU=.16;C*=.95+.05*nn(p*900.);}}
C*=mix(1.,vT.z,tp==0?.3:tp==3?.55:.62);diffuseColor.rgb=C;
`;
let MAT = null, PROF = null;
/** Quanto a roupa mostra o uso: o jogo de tiro liga, a cidade deixa limpa */
export const USO = { value: 0 };
// A luz entra na pele e volta espalhada: a virada da sombra fica quente e larga, com dois brilhos por cima. No pano, as fibras soltas acendem na beirada
const LUZ = `#include <lights_physical_pars_fragment>
  vec3 gN;float gP,gF;
  float brG(vec3 N,vec3 V,vec3 L,float r,float f0){float a=r*r;vec3 H=normalize(V+L);return D_GGX(a,saturate(dot(N,H)))*V_GGX_SmithCorrelated(a,saturate(dot(N,L)),saturate(dot(N,V)))*(f0+(1.-f0)*pow(1.-saturate(dot(V,H)),5.));}
  void RE_Gente(const in IncidentLight dl,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 cc,const in PhysicalMaterial m,inout ReflectedLight r){
    vec3 L=dl.direction;
    if(gP<.5){RE_Direct_Physical(dl,P,N,V,cc,m,r);if(gF>0.)r.directDiffuse+=dl.color*m.diffuseContribution*RECIPROCAL_PI*gF*pow(1.-saturate(dot(N,V)),3.)*saturate((dot(gN,L)+.3)/1.3);return;}
    vec3 W=vec3(.13,.065,.035),k=mix(vec3(dot(gN,L)),vec3(dot(N,L)),vec3(.55,.85,1.)),f=pow(clamp((k+W)/(1.+W),0.,1.),1.+W)*(2.+W)/(2.+2.*W);
    r.directDiffuse+=dl.color*f*m.diffuseContribution*RECIPROCAL_PI;
    r.directSpecular+=dl.color*saturate(dot(N,L))*(brG(N,V,L,m.roughness,.028)*.80+brG(normalize(mix(gN,N,.8)),V,L,m.roughness*.62,.028)*.20);}
  #undef RE_Direct
  #define RE_Direct RE_Gente`;

export function materialGente() {
  if (MAT) return MAT;
  const un = { tRosto: { value: TX.rosto }, tCorpo: { value: TX.corpo }, tPano: { value: TX.pano }, tCabelo: { value: TX.cabelo }, tPelo: { value: TX.pelo }, uso: USO, caixaR: caixaRuido };
  const vs = (s, r) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tp,cor1,cor2,msk;varying vec3 vR;varying vec2 vU;varying vec4 vT,vC1,vC2,vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;vU=uv;vT=tp;vC1=cor1;vC2=cor2;vM=msk;'); Object.assign(s.uniforms, un); void r; };
  const m = (MAT = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.85, side: THREE.DoubleSide, alphaToCoverage: true }));
  m.onBeforeCompile = (s) => {
    vs(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMUM).replace('#include <color_fragment>', '#include <color_fragment>\n' + CORPO)
      .replace('#include <lights_physical_pars_fragment>', LUZ).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\ngP=PL;gF=PF;material.specularColor*=1.-.65*step(.3,PF);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(RU,.04,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=ME;')
      .replace('#include <normal_fragment_maps>', `vec3 TF=vec3(0.);gN=normal;{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);vec2 d1=dFdx(vU),d2=dFdy(vU);vec3 T=r1*d1.x+r2*d2.x,B=r1*d1.y+r2*d2.y;float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));TF=normalize(B*iv+vec3(1e-6));
        if(tp==4)normal=normalize(T*iv*NT.x+B*iv*NT.y+normal*NT.z);float de=dot(sx,r1);normal=normalize((abs(de)+1e-7)*normal-sign(de)*(dFdx(AL)*r1+dFdy(AL)*r2));}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0 || NUM_SUN_LIGHTS > 0
        #if NUM_SUN_LIGHTS > 0
        #define SOL sunLights[0]
        #else
        #define SOL directionalLights[0]
        #endif
        {vec3 Ld=SOL.direction;float w=dot(normal,Ld);vec3 lc=SOL.color;
         reflectedLight.directDiffuse+=PL*diffuseColor.rgb*lc*vec3(.055,.019,.012)*smoothstep(-.5,.1,w)*smoothstep(.55,.0,w);
         if(FI>.0){vec3 H=normalize(Ld+normalize(vViewPosition));vec3 dn=(viewMatrix*vec4(0.,-1.,0.,0.)).xyz,Tg=dn-normal*dot(dn,normal);Tg=normalize(Tg+TF*.0+vec3(1e-4));float jt=(nn(vec3(vU*vec2(260.,7.),3.))-.5)*.22;float a=dot(normalize(Tg+normal*(.12+jt)),H),b=dot(normalize(Tg-normal*(.10+jt)),H);float so=smoothstep(-.2,.35,w);reflectedLight.directSpecular+=lc*so*(vec3(.016)*FI*pow(sqrt(max(0.,1.-a*a)),110.)+diffuseColor.rgb*.36*FI*pow(sqrt(max(0.,1.-b*b)),22.));}}
        #endif`)
      .replace('#include <aomap_fragment>', '{float nv=1.-saturate(dot(normal,normalize(vViewPosition)));reflectedLight.indirectDiffuse*=mix(vec3(vT.z),pow(vec3(vT.z),vec3(.45,.85,1.)),PL)*1.25*(1.+PF*.9*nv*nv*nv);reflectedLight.indirectSpecular*=1.-.6*step(.3,PF);}reflectedLight.indirectSpecular*=vT.z*vT.z*(FI>.5?.45:1.);');
  };
  m.customProgramCacheKey = () => 'gente';
  PROF = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  PROF.onBeforeCompile = (s) => { vs(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMUM).replace('#include <alphatest_fragment>', 'if(vT.x>.002&&vT.x<.006)discard;if(vT.x>.0098&&vT.x<.0216&&vT.x*255.>2.5&&vT.x*255.<5.5&&(vT.x*255.<3.5||vT.x*255.>4.5)&&texture(tCabelo,vec3(vU.x,1.-vU.y,floor(vT.y*255.+.5))).g<.5)discard;'); };
  PROF.customProgramCacheKey = () => 'genteProf';
  return m;
}

/** Larga a placa de vídeo ao sair do jogo. Os dados continuam prontos para a próxima abertura */
export function soltarGente() { USO.value = 0; for (const t of Object.values(TX || {})) t?.dispose?.(); MAT?.dispose(); PROF?.dispose(); MAT = PROF = TX = null; }

const cc = new THREE.Color(), RGB = (h) => { cc.set(h).convertLinearToSRGB(); return [cc.r * 255, cc.g * 255, cc.b * 255]; };
const PANO = { m_jeans: 1, m_calca: 1, f_jeans: 1, f_short: 1, m_terno: 4, m_calcaSocial: 4, f_vestido: 5, f_vestidoCurto: 5, f_vestidoFesta: 5, s_tenis: 6, s_trilha: 6, s_bota: 6, m_bermuda: 2, m_listrada: 3, f_listrada: 3, a_bone: 8, a_boneTras: 8 };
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
// Quão perto cada ponto está de um conjunto: 1 encostado, 0 a `r` metros ou mais. Serve para sombra de contato e raiz do cabelo
function encosto(Q, quais, R, r) {
  const G = new Map(), ch = (x, y, z) => (Math.floor(x / r) + 512) * 1048576 + (Math.floor(y / r) + 512) * 1024 + Math.floor(z / r) + 512, S = new Float32Array(Q.length / 3);
  for (let i = 0; i < R.length; i += 3) { const k = ch(R[i], R[i + 1], R[i + 2]), l = G.get(k); if (l) l.push(i); else G.set(k, [i]); }
  for (let i = 0; i < S.length; i++) { if (!quais(i)) continue; const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2]; let m = r * r; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const l = G.get(ch(x + a * r, y + b * r, z + c * r)); if (l) for (const j of l) { const d = (R[j] - x) ** 2 + (R[j + 1] - y) ** 2 + (R[j + 2] - z) ** 2; if (d < m) m = d; } } S[i] = 1 - Math.sqrt(m) / r; }
  return S;
}
// Distância de cada ponto da roupa até a beirada (gola, manga, barra), de 0 a 5 cm. A costura é igual em todo mundo: calcula uma vez por peça
function beirada(c, Q, v, T) {
  if (c.bd) return c.bd; const n = Q.length / 3, E = new Map(), d = new Float32Array(n).fill(9);
  for (let i = 0; i < T.length; i += 3) for (const [a, b] of [[v[T[i]], v[T[i + 1]]], [v[T[i + 1]], v[T[i + 2]]], [v[T[i + 2]], v[T[i]]]]) if (a !== b) { const k = a < b ? a * 65536 + b : b * 65536 + a; E.set(k, (E.get(k) || 0) + 1); }
  const L = []; for (const [k, q] of E) { const a = Math.floor(k / 65536), b = k % 65536; if (q === 1) d[a] = d[b] = 0; L.push(a, b, Math.hypot(Q[a * 3] - Q[b * 3], Q[a * 3 + 1] - Q[b * 3 + 1], Q[a * 3 + 2] - Q[b * 3 + 2])); }
  for (let p = 0; p < 9; p++) for (let i = 0; i < L.length; i += 3) { const a = L[i], b = L[i + 1], w = L[i + 2]; if (d[a] + w < d[b]) d[b] = d[a] + w; if (d[b] + w < d[a]) d[a] = d[b] + w; }
  return (c.bd = Uint8Array.from(d, (x) => Math.min(255, (x / 0.05) * 255)));
}
// Caimento: a blusa solta do corpo na barriga e na manga e faz dobras, em vez de colar na pele
const FOLGA = { m_camiseta: [0.016, 1], m_regata: [0.013, 1], m_listrada: [0.012, 0.7], m_social: [0.006, 0.5], f_camiseta: [0.009, 0.8], f_regata: [0.006, 0.6], f_listrada: [0.006, 0.5] };
function cai(n, Q, c, JN, forca, sem) {
  const F = FOLGA[n]; if (!F || !forca) return; const si = D.le(c.si), sw = D.le(c.sw), nomes = D.ossos, cz = JN.chest[3] - 0.01, yc = JN.chest[2] + 0.06, yh = JN.hips[2], am = F[0] * forca, do_ = F[1] * forca;
  const lado = nomes.map((o) => (/^(upper|fore|hand|dedos|pontas|polegar)/.test(o) ? (o.endsWith('L') ? 1 : -1) : 0));
  for (let i = 0; i < Q.length / 3; i++) {
    let b = 0, sg = 0; for (let k = 0; k < 4; k++) { const l = lado[si[i * 4 + k]]; if (l) { b += sw[i * 4 + k] / 255; sg = l; } }
    const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2];
    { const t = clamp((yc - y) / (yc - yh), 0, 1.15), w = t * (2 - t) * (1 - clamp(b * 2.5, 0, 1)), a = Math.atan2(x, z - cz), l = Math.hypot(x, z - cz) || 1, dob = Math.sin(a * 5 + y * 7 + sem) * 0.45 + Math.sin(a * 9 - y * 13 + sem * 2.3) * 0.3 + Math.sin(y * 46 + Math.sin(a * 3 + sem) * 1.7) * 0.34 * clamp((yh + 0.24 - y) / 0.14, 0, 1), e = w * (am * (0.75 + 0.25 * Math.cos(a * 2)) + 0.0062 * do_ * dob); Q[i * 3] += (x / l) * e; Q[i * 3 + 2] += ((z - cz) / l) * e; }
    if (b > 0.5) { // manga: folga em volta do braço, com anéis de pano
      const s = sg > 0 ? 'L' : 'R', A = JN['upper' + s], B = JN['fore' + s], ex = B[1] - A[1], ey = B[2] - A[2], ez = B[3] - A[3], L = Math.hypot(ex, ey, ez), u = ((x - A[1]) * ex + (y - A[2]) * ey + (z - A[3]) * ez) / (L * L), px = x - A[1] - ex * u, py = y - A[2] - ey * u, pz = z - A[3] - ez * u, r = Math.hypot(px, py, pz) || 1, k = clamp((u - 0.12) / 0.4, 0, 1) * clamp((b - 0.5) * 3, 0, 1);
      const e = k * (0.0052 * do_ + 0.0026 * do_ * Math.sin(u * 21 + Math.atan2(pz, py) * 2 + sem)) * (u > 1.5 ? 0.6 : 1); Q[i * 3] += (px / r) * e; Q[i * 3 + 1] += (py / r) * e; Q[i * 3 + 2] += (pz / r) * e;
    }
  }
}
// Dedos juntos em repouso: na origem a mão é modelada bem aberta
function juntaDedos(Q, si, sw, JN) {
  for (const l of ['L', 'R']) {
    const j = (n) => JN[n + l].slice(1), K = j('dedos'), F = j('pontas'), a = [0, 1, 2].map((k) => F[k] - K[k]), la = Math.hypot(...a), A = a.map((v) => v / la), b = [0, 1, 2].map((k) => j('indicador')[k] - j('mindinho')[k]), ab = b[0] * A[0] + b[1] * A[1] + b[2] * A[2], B = b.map((v, k) => v - A[k] * ab), lb = Math.hypot(...B), id = [D.ossos.indexOf('dedos' + l), D.ossos.indexOf('pontas' + l)]; for (let k = 0; k < 3; k++) B[k] /= lb;
    const V = [];
    for (let i = 0; i < D.nb; i++) { let w = 0; for (let k = 0; k < 4; k++) if (id.includes(si[i * 4 + k])) w += sw[i * 4 + k] / 255; if (w < 0.02) continue; const x = Q[i * 3] - K[0], y = Q[i * 3 + 1] - K[1], z = Q[i * 3 + 2] - K[2], t = clamp((x * A[0] + y * A[1] + z * A[2]) / (la * 2.3), 0, 1.2), u = x * B[0] + y * B[1] + z * B[2]; V.push(i, t, u, w); }
    // Mindinho, anelar, médio e indicador: onde cada um começa, quanto abre até a ponta e quanto volta (medido na malha, em mm)
    const m = lb / 72.3, DD = [[-48, -16, 25], [-24, -10, 13], [1, 0, 0], [30, 17, -22]];
    for (let q = 0; q < V.length; q += 4) { const i = V[q], t = V[q + 1], u = V[q + 2] / m; let d = DD[0], n = 99; for (const x of DD) { const y = Math.abs(u - x[0] - x[1] * t); if (y < n) { n = y; d = x; } } const e = d[2] * t * m * Math.min(1, V[q + 3] * 1.5); for (let k = 0; k < 3; k++) Q[i * 3 + k] += B[k] * e; }
  }
}
// Veste e devolve as duas versões da malha
export function montar(look, quais = [true, true]) {
  const L = { ...LOOK, ...look }, s = L.sexo, P = molda(L), JT = juntas(P), { k, y0, z0 } = JT, cap = L.cabeca === 'capacete', mal = L.cabeca === 'balaclava', vest = L.blusa.startsWith('vestido'), usa = [], tem = (n) => D.pecas[n];
  const por = (n, extra = {}) => { if (tem(n)) usa.push([n, extra]); };
  por(`${s}_${L.blusa}`); if (!vest) por(`${s}_${L.baixo}`); else por('f_biquini'); if (L.pes !== 'nu' && !L.cano) por('s_' + L.pes);
  if (L.cabelo !== 'raspado' && !mal) por('c_' + L.cabelo); por(s === 'f' ? 'l_1' : 'l_0'); por('olhos'); if (L.cabeca !== 'nada') por('a_' + L.cabeca); if (L.oculos && !cap) por('a_oculos'); if (L.corrente) por('a_corrente');
  const esc = new Uint8Array(D.nb), solto = new Uint8Array(D.nb); for (const [n] of usa) { const c = tem(n).cob, d = tem(n).solto; if (c) for (let i = 0; i < D.nb; i++) { esc[i] |= c[i]; solto[i] |= d[i]; } }
  // Manga dobrada: o antebraço volta a aparecer depois da dobra
  const eixoB = {}, noBraco = (Q, i, l) => { const e = eixoB[l]; return ((Q[i * 3] - e.a[0]) * e.d[0] + (Q[i * 3 + 1] - e.a[1]) * e.d[1] + (Q[i * 3 + 2] - e.a[2]) * e.d[2]) / e.c; };
  for (const l of ['L', 'R']) { const a = JT.N['fore' + l].slice(1), b = JT.N['hand' + l].slice(1), d = b.map((v, i) => v - a[i]), c = Math.hypot(...d); eixoB[l] = { a, d: d.map((v) => v / c), c }; }
  // ---- cada peça vira { pos, normal, atributos }
  let corpoQ, corpoAO, corpoRaiz; const pedacos = [], B = D.corpo, sem = (parseInt((L.corBlusa || '#888').slice(1), 16) % 97) / 9, conv = (Q) => { for (let i = 0; i < Q.length; i += 3) { Q[i] *= k; Q[i + 1] = (Q[i + 1] - y0) * k; Q[i + 2] = (Q[i + 2] - z0) * k; } return Q; };
  const normais = (Q, v, T) => { const N = new Float32Array(Q.length); for (let i = 0; i < T.length; i += 3) { const a = v[T[i]] * 3, b = v[T[i + 1]] * 3, c = v[T[i + 2]] * 3, x1 = Q[b] - Q[a], y1 = Q[b + 1] - Q[a + 1], z1 = Q[b + 2] - Q[a + 2], x2 = Q[c] - Q[a], y2 = Q[c + 1] - Q[a + 1], z2 = Q[c + 2] - Q[a + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } for (let i = 0; i < N.length; i += 3) { const l = 127 / (Math.hypot(N[i], N[i + 1], N[i + 2]) || 1); N[i] *= l; N[i + 1] *= l; N[i + 2] *= l; } return N; };
  const pele = { t: 0, c1: [...RGB(L.tinta || '#bcbcbc'), clamp(L.tom, 0, 1) * 255], c2: [...RGB(L.corCabelo), 0] }, la = (s === 'f' ? 4 : 0) + (L.idade > 0.55 ? 3 : L.etnia[2] > 0.45 ? 1 : 0), lb = (s === 'f' ? 4 : 0) + 2 + 8 * ((s === 'f' ? 3 : 0) + (L.sobrancelha % 3)), estilo = s === 'm' ? Math.max(0, BARBAS.findIndex((x) => x[0] === L.barba)) : 0, luva = L.luvas;
  { const v = D.le(B.v), T = D.le(B.T), Q = conv(new Float32Array(P.subarray(0, D.nb * 3))), si = D.le(B.si), couro = D.le(B.couro), labio = D.le(B.labio), ao = Uint8Array.from(D.le(B.ao)), raiz = new Uint8Array(D.nb), rasp = L.cabelo === 'raspado' || mal ? 1 : 0.92, bq = L.fio * 255, cor9 = RGB(L.corLuva || '#26221f'), dorso = {}; corpoQ = Q; corpoAO = ao; corpoRaiz = raiz; juntaDedos(Q, si, D.le(B.sw), JT.N);
    if (L.manga) for (let i = 0; i < D.nb; i++) { const l = Q[i * 3] > 0 ? 'L' : 'R'; if (esc[i] && Math.abs(Q[i * 3]) > 0.2 && noBraco(Q, i, l) > L.manga - 0.1) esc[i] = solto[i] = 0; }
    if (L.cano) for (let i = 0; i < D.nb; i++) if (Q[i * 3 + 1] < 0.3) esc[i] = solto[i] = 1;
    if (luva === 'couro') for (const l of ['L', 'R']) { const j = (q) => JT.N[q + l].slice(1), h = j('hand'), a = j('dedos').map((x, t) => x - h[t]), b = j('indicador').map((x, t) => x - j('mindinho')[t]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], q = (n[1] + n[0] * (l === 'L' ? 1 : -1) < 0 ? -1 : 1) / Math.hypot(...n); dorso[l] = { h, a, b, m: j('mindinho'), n: n.map((x) => x * q), a2: a.reduce((s2, x) => s2 + x * x, 0), b2: b.reduce((s2, x) => s2 + x * x, 0) }; }
    const couroMao = (b, o) => { const l = Q[b * 3] > 0 ? 'L' : 'R', e = dorso[l], x = [0, 1, 2].map((t) => Q[b * 3 + t]), N = pedacos[0].N; o.t = [9, 0, ao[b], 0]; o.a = [...cor9, 0]; o.b = [0, 0, 0, 0]; o.m = [clamp(x.reduce((s2, v2, t) => s2 + (v2 - e.m[t]) * e.b[t], 0) / e.b2 * 0.5 + 0.27, 0, 1) * 255, clamp(x.reduce((s2, v2, t) => s2 + (v2 - e.h[t]) * e.a[t], 0) / e.a2, 0, 1) * 255, clamp((N[b * 3] * e.n[0] + N[b * 3 + 1] * e.n[1] + N[b * 3 + 2] * e.n[2]) / 127, 0, 1) * 255, 0]; };
    pedacos.push({ v, T, L: D.le(B.L), Q, N: normais(Q, v, T), uv: D.le(B.uv), si, couroMao: luva === 'couro' ? couroMao : null, sw: D.le(B.sw), some: esc, some2: solto, at: (i, o) => { const b = v[i], mao = luva && (OSM[si[b * 4]] === 1); if (mao && luva !== 'couro') { o.t = [4, 255, ao[b], 0]; o.a = [18, 19, 22, 0]; o.b = [40, 40, 44, 0]; o.m = [255, 0, 0, 0]; } else { o.t = [0, la, ao[b], lb]; o.a = pele.c1; o.b = [pele.c2[0], pele.c2[1], pele.c2[2], bq]; o.m = [Math.max(couro[i] * rasp, raiz[b]), labio[i], (estilo / 8) * 255, s === 'f' ? 255 * (L.batom ?? 0.6) : 60]; } } }); }
  if (luva === 'couro') { // a mão vira peça separada: nenhum triângulo mistura couro com pele
    const q = pedacos[0], eMao = (i) => OSM[q.si[q.v[i] * 4]] === 1, sep = (T, m) => { const a = [], b = []; for (let i = 0; i < T.length; i += 3) (eMao(T[i]) + eMao(T[i + 1]) + eMao(T[i + 2]) > m ? a : b).push(T[i], T[i + 1], T[i + 2]); return [a, b]; }, [t1, t0] = sep(q.T, 1), [l1, l0] = sep(q.L, 2);
    q.T = t0; q.L = l0; pedacos.push({ ...q, T: t1, L: l1, at: (i, o) => q.couroMao(q.v[i], o) });
  }
  if (mal || L.bandana) pano();
  if (estilo > 1 && !cap && !mal && !L.bandana) { // barba com volume: a pele do rosto repetida para fora, só com os fios
    const v = D.le(B.v), vol = D.le(B.barba), corta = (T) => { const o = []; for (let i = 0; i < T.length; i += 3) if (vol[T[i]] + vol[T[i + 1]] + vol[T[i + 2]] > 24) o.push(T[i], T[i + 1], T[i + 2]); return o; }, T = (D.bT ??= corta(D.le(B.T))), Lg = (D.bL ??= corta(D.le(B.L))), base = pedacos[0], K = 7, usa1 = (D.bU ??= new Set([...T, ...Lg])), ao = D.le(B.ao);
    for (let c = 1; c <= K; c++) { const h = c / K, Q = new Float32Array(base.Q); for (const i of usa1) { const b = v[i] * 3, e = (vol[i] / 255) * h * (0.003 + 0.0065 * L.fio), n = base.N; Q[b] = base.Q[b] + (n[b] / 127) * e; Q[b + 1] = base.Q[b + 1] + (n[b + 1] / 127) * e - e * 0.3; Q[b + 2] = base.Q[b + 2] + (n[b + 2] / 127) * e; }
      pedacos.push({ v, T, L: c === 3 ? Lg : [], Q, N: base.N, uv: base.uv, si: base.si, sw: base.sw, at: (i, o) => { o.t = [1, h * 255, ao[v[i]], 0]; o.a = [0, 0, 0, 0]; o.b = pele.c2; o.m = [0, 0, (estilo / 8) * 255, 0]; } }); }
  }
  // Anel que segue a grossura do membro. perfil: [altura no eixo (m), folga (m)]; ruga: função de (ângulo, linha)
  function anel(src, A, d, perfil, os, at, ruga, M = 36) {
    const e = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], u = unit(cruz(e, d)), w = cruz(d, u), pts = [], n = perfil.length, H = 0.011;
    for (let i = 0; i < src.length; i += 3) { const x = src[i] - A[0], y = src[i + 1] - A[1], z = src[i + 2] - A[2], t = x * d[0] + y * d[1] + z * d[2]; if (t < perfil[0][0] - 0.1 || t > 0.6) continue; const p2 = x * u[0] + y * u[1] + z * u[2], q = x * w[0] + y * w[1] + z * w[2], r = Math.hypot(p2, q); if (r < 0.13) pts.push([t, Math.atan2(q, p2), r]); }
    const R = perfil.map(([t]) => { let b = new Float32Array(M); for (const p of pts) if (Math.abs(p[0] - t) < H) { const j = (Math.round((p[1] / 6.28318) * M) + M) % M; b[j] = Math.max(b[j], p[2]); } for (let k2 = 0; k2 < M; k2++) for (let j = 0; j < M; j++) if (!b[j]) b[j] = Math.max(b[(j + 1) % M], b[(j + M - 1) % M]) * 0.999; for (let k2 = 0; k2 < 3; k2++) b = b.map((v, j) => Math.max(v * 0.985, (b[(j + 1) % M] + 2 * v + b[(j + M - 1) % M]) / 4)); return b; });
    const Q = new Float32Array(n * M * 3), T = [], Lg = [], v = new Uint32Array(n * M).map((_, i) => i), uv = new Float32Array(n * M * 2), si = new Uint8Array(n * M * 4), sw = new Uint8Array(n * M * 4), [os2, os3 = 0] = [os].flat().map((n) => D.ossos.indexOf(n));
    for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const a = (j / M) * 6.28318, r = (R[i][j] || 0.04) + perfil[i][1] + (ruga ? ruga(a, i) : 0), c = Math.cos(a) * r, z = Math.sin(a) * r, o = i * M + j; for (let t = 0; t < 3; t++) Q[o * 3 + t] = A[t] + d[t] * perfil[i][0] + u[t] * c + w[t] * z; uv[o * 2] = Math.abs(a - 3.14159) * 3000; uv[o * 2 + 1] = i * 900; si[o * 4] = os2; si[o * 4 + 1] = os3; sw[o * 4] = os3 ? 110 : 255; sw[o * 4 + 1] = os3 ? 145 : 0; }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M); T.push(a, b, a + M, b, b + M, a + M); if (j % 4 === 0) { const c = i * M + ((j + 4) % M); Lg.push(a, c, a + M, c, c + M, a + M); } }
    const N = normais(Q, v, T); let s2 = 0; for (let i = 0; i < Q.length; i += 3) s2 += (Q[i] - A[0]) * N[i] + (Q[i + 1] - A[1]) * N[i + 1] + (Q[i + 2] - A[2]) * N[i + 2]; void s2;
    pedacos.push({ v, T, L: Lg, Q, N, uv, si, sw, at });
  }
  function dobra(l, Q, c1, c2, est) { // três voltas de pano no meio do antebraço
    const e = eixoB[l], t = L.manga * e.c, P2 = [[-0.052, 0.0015], [-0.05, 0.0075], [-0.036, 0.0092], [-0.026, 0.0095], [-0.024, 0.0062], [-0.0225, 0.0108], [-0.01, 0.0122], [0.001, 0.0118], [0.0035, 0.0075], [0.002, 0.002], [-0.006, -0.0015]].map(([a, r]) => [t + a, r]), f = l === 'L' ? 1 : 2;
    anel(Q, e.a, e.d, P2, 'fore' + l, (i, o) => { const li = (i / 36) | 0; o.t = [4, 255, [150, 235, 245, 225, 120, 200, 245, 235, 160, 70, 40][li], 0]; o.a = [...c1, 0]; o.b = [...c2, (est / 8) * 255]; o.m = [255, 0, 0, 0]; }, (a, i) => (Math.sin(a * 3 + f + i * 0.5) * 0.0014 + Math.sin(a * 7 + i * 1.3 + f) * 0.0011 + Math.sin(a * 11 - i) * 0.0006) * (i && i < 9 ? 1 : 0.3));
  }
  // Coturno: fatias horizontais de uma forma de sapato. y, calcanhar, bico, largura, quina
  const FORMA = [[-0.013, 0.05, 0.08, 0.02, 2], [-0.0135, -0.064, 0.2, 0.95, 2.7], [-0.0095, -0.071, 0.211, 1.04, 2.7], [0.004, -0.073, 0.214, 1.07, 2.7], [0.0095, -0.073, 0.214, 1.07, 2.7], [0.0115, -0.0715, 0.2115, 1.04, 2.7], [0.0118, -0.067, 0.205, 0.97, 2.6], [0.02, -0.068, 0.207, 0.99, 2.6], [0.035, -0.068, 0.2045, 0.98, 2.5], [0.047, -0.067, 0.196, 0.95, 2.45], [0.056, -0.0655, 0.181, 0.92, 2.4], [0.064, -0.064, 0.16, 0.9, 2.35], [0.073, -0.0625, 0.136, 0.89, 2.3], [0.084, -0.061, 0.112, 0.9, 2.25], [0.097, -0.0585, 0.088, 0.92, 2.2], [0.112, -0.0565, 0.068, 0.95, 2.15], [0.13, -0.055, 0.053, 0.97, 2.1], [0.15, -0.053, 0.045, 0.96, 2.1], [0.17, -0.052, 0.041, 0.96, 2.1], [0.185, -0.052, 0.04, 0.96, 2.1], [0.19, -0.05, 0.038, 0.93, 2.1], [0.186, -0.047, 0.035, 0.88, 2.1]];
  function coturno(l) {
    const f = JT.N['foot' + l].slice(1), p2 = JT.N['shin' + l].slice(1), base = pedacos[0].Q, sg = l === 'L' ? 1 : -1, M = 44, n = FORMA.length, cb = RGB(L.corPes), id = [D.ossos.indexOf('foot' + l), D.ossos.indexOf('shin' + l)];
    let bico = [0, -9]; for (let i = 0; i < base.length; i += 3) if (base[i] * sg > 0.05 && base[i + 1] < 0.06 && base[i + 2] > bico[1]) bico = [base[i], base[i + 2]]; const g = Math.atan2(bico[0] - f[0], bico[1] - f[2]) * 0.8, sn = Math.sin(g), cs = Math.cos(g), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const ponto = ([y, s0, s1, w, e], a) => { const c = Math.cos(a), q = Math.sin(a), u = Math.sign(c) * Math.abs(c) ** (2 / e), S = lerp(s0, s1, (u + 1) / 2), t = Math.sign(q) * Math.abs(q) ** (2 / e) * (0.0345 + 0.0165 * sm(0.0, 0.125, S) - 0.004 * sm(0.16, 0.21, S)) * w - 0.004 * sg * sm(0.09, 0.2, S), sub = Math.max(0, y - 0.072), yy = y + 0.011 * sm(0.125, 0.215, S) ** 1.5 * sm(0.09, 0.02, y) + (y < -0.005 ? 0.0075 * sm(-0.012, 0.004, S) * sm(0.062, 0.035, S) : 0); return { p: [f[0] + S * sn + t * cs + ((p2[0] - f[0]) / (p2[1] - f[1])) * sub, yy, f[2] + S * cs - t * sn + ((p2[2] - f[2]) / (p2[1] - f[1])) * sub], S, t, y }; };
    const poe = (pts, T, Lg, tipo) => { const m = pts.length, Q = new Float32Array(m * 3), si = new Uint8Array(m * 4), sw = new Uint8Array(m * 4), v = new Uint32Array(m).map((_, i) => i); pts.forEach((q, i) => { Q.set(q.p, i * 3); const w = Math.round(sm(0.07, 0.125, q.y) * 255); si[i * 4] = id[0]; si[i * 4 + 1] = id[1]; sw[i * 4] = 255 - w; sw[i * 4 + 1] = w; }); pedacos.push({ v, T, L: Lg, Q, N: normais(Q, v, T), uv: new Float32Array(m * 2), si, sw, at: (i, o) => { const q = pts[i], k2 = tipo ?? (q.li < 6 ? 128 : 255); o.t = [9, 0, q.li > 20 ? 50 : q.li === 6 ? 120 : 235, k2]; o.a = k2 === 128 ? [44, 41, 38, 0] : k2 === 40 ? [...cb.map((x) => x * 0.42), 0] : [...cb, 0]; o.b = [0, 0, 0, 0]; o.m = [clamp((q.S + 0.08) / 0.3, 0, 1) * 255, clamp((q.y + 0.02) / 0.25, 0, 1) * 255, clamp(q.t / 0.12 + 0.5, 0, 1) * 255, 0]; } }); };
    const pts = [], T = [], Lg = []; for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) pts.push({ ...ponto(FORMA[i], (j / M) * 6.28318), li: i });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M); if (sg) T.push(a, b, a + M, b, b + M, a + M); if (j % 4 === 0) { const c = i * M + ((j + 4) % M); Lg.push(a, c, a + M, c, c + M, a + M); } }
    poe(pts, T, Lg);
    // Cadarço cruzado: cordões que acompanham o peito do pé
    const em = (y, t) => { let i = 6; while (i < n - 4 && FORMA[i + 1][0] < y) i++; const A = FORMA[i], B = FORMA[i + 1], q = clamp((y - A[0]) / (B[0] - A[0]), 0, 1), F = A.map((x, k2) => lerp(x, B[k2], q)); let a = 0; while (a < 1.5 && Math.abs(ponto(F, a).t - ponto(F, 0).t) < Math.abs(t)) a += 0.03; return ponto(F, a * Math.sign(t || 1)); };
    const LP = [], LT = []; const cordao = (cam) => { const o0 = LP.length; cam.forEach((q, i) => { const a = cam[Math.max(0, i - 1)].p, b = cam[Math.min(cam.length - 1, i + 1)].p, d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), up = unit([sn, 0.75, cs]), u = unit(cruz(d, up)), w = cruz(u, d), alto = 0.0012 + 0.0022 * Math.sin((i / (cam.length - 1)) * 3.1416) ** 0.5; for (let k2 = 0; k2 < 6; k2++) { const an = (k2 / 6) * 6.28318, c = Math.cos(an) * 0.0025, h = Math.sin(an) * 0.0016 + alto; LP.push({ ...q, p: [0, 1, 2].map((x) => q.p[x] + u[x] * c - w[x] * h * (w[2] * cs + w[1] > 0 ? -1 : 1)) }); } }); for (let i = 0; i < cam.length - 1; i++) for (let k2 = 0; k2 < 6; k2++) { const a = o0 + i * 6 + k2, b = o0 + i * 6 + ((k2 + 1) % 6); LT.push(a, a + 6, b, b, a + 6, b + 6); } };
    for (let r = 0; r < 7; r++) for (const d of [-1, 1]) cordao(Array.from({ length: 7 }, (_, i) => em(0.064 + (r + i / 6) * 0.0145, d * lerp(-0.0165, 0.0165, i / 6)))); cordao(Array.from({ length: 7 }, (_, i) => em(0.064, lerp(-0.0165, 0.0165, i / 6)))); poe(LP, LT, [], 40);
  }
  // Raio da perna por ângulo e altura, para a barra afinar sem rasgar
  const eixoP = (l) => { const p2 = JT.N['shin' + l].slice(1), f = JT.N['foot' + l].slice(1); return { A: [f[0], 0, f[2]], d: unit([p2[0] - f[0], p2[1], p2[2] - f[2]]) }; };
  function afina(Q, l) {
    const { A, d } = eixoP(l), base = pedacos[0].Q, sg = l === 'L' ? 1 : -1, NA = 20, NY = 9, G = new Float32Array(NA * NY), em = (y) => [A[0] + (d[0] / d[1]) * y, A[2] + (d[2] / d[1]) * y], ang = (x, z) => ((Math.atan2(x, z) / 6.28318) * NA + NA) % NA;
    for (let i = 0; i < base.length; i += 3) { const y = base[i + 1]; if (base[i] * sg < 0.03 || y < 0.12 || y > 0.42) continue; const [x, z] = em(y), a = base[i] - x, b = base[i + 2] - z, r = Math.hypot(a, b), j = Math.round(((y - 0.14) / 0.24) * (NY - 1)), k2 = Math.round(ang(a, b)) % NA; for (let q = -1; q <= 1; q++) if (j + q >= 0 && j + q < NY && r < 0.12) G[(j + q) * NA + k2] = Math.max(G[(j + q) * NA + k2], r); }
    for (let t = 0; t < NA; t++) for (let j = 0; j < NY; j++) for (let k2 = 0; k2 < NA; k2++) if (!G[j * NA + k2]) G[j * NA + k2] = Math.max(G[j * NA + ((k2 + 1) % NA)], G[j * NA + ((k2 + NA - 1) % NA)]);
    for (let i = 0; i < Q.length; i += 3) { const y = Q[i + 1]; if (Q[i] * sg < 0.02 || y > 0.4) continue; const [x, z] = em(y), a = Q[i] - x, b = Q[i + 2] - z, r = Math.hypot(a, b), u = ang(a, b), v2 = clamp((y - 0.14) / 0.24, 0, 0.999) * (NY - 1), i0 = u | 0, j0 = v2 | 0, g2 = (p2, q) => G[Math.min(NY - 1, q) * NA + (p2 % NA)], rp = lerp(lerp(g2(i0, j0), g2(i0 + 1, j0), u - i0), lerp(g2(i0, j0 + 1), g2(i0 + 1, j0 + 1), u - i0), v2 - j0), t = clamp((y - 0.25) / 0.14, 0, 1), lim = rp + 0.0125 + 0.07 * t * t; if (r > lim) { Q[i] = x + (a / r) * lim; Q[i + 2] = z + (b / r) * lim; } }
  }
  function canela(l, cor) { // coturno e a barra da calça franzida por cima
    const { A, d } = eixoP(l), pe = l === 'L' ? 1 : 3; coturno(l);
    const g = [[0.172, 0.015], [0.158, 0.0205], [0.157, 0.0245], [0.164, 0.0272], [0.175, 0.0275], [0.189, 0.0262], [0.204, 0.0225], [0.215, 0.0215], [0.228, 0.0225], [0.243, 0.0205], [0.262, 0.0165], [0.285, 0.0095]];
    anel(pedacos[0].Q, A, d, g, 'shin' + l, (i, o) => { const li = (i / 48) | 0; o.t = [4, 255, [60, 90, 170, 220, 240, 235, 205, 200, 230, 238, 235, 235][li], 7]; o.a = [...cor, 0]; o.b = [0, 0, 0, 0]; o.m = [255, 0, 0, 0]; }, (a, i) => (Math.sin(a * 9 + pe + Math.sin(a * 2) * 2) * 0.0022 + Math.sin(a * 5 + pe * 2 + i * 0.45) * 0.0022) * Math.max(0.1, 1 - Math.abs(i - 5) / 6), 48);
  }
  function punhoLuva(l) {
    const e = eixoB[l], base = pedacos[0].Q0 || pedacos[0].Q, c = RGB(L.corLuva || '#26221f');
    anel(base, e.a, e.d, [[0.905, 0.0006], [0.9, 0.0036], [0.908, 0.0052], [0.918, 0.0042], [0.94, 0.0035], [0.945, 0.0062], [0.972, 0.0066], [0.977, 0.0035], [1.01, 0.0022], [1.03, 0.0005]].map(([t, r]) => [t * e.c, r]), ['fore' + l, 'hand' + l], (i, o) => { const li = (i / 36) | 0; o.t = [9, 0, li < 1 ? 60 : 225, 0]; o.a = (li > 4 && li < 7 ? c.map((x) => x * 0.6) : c).concat(0); o.b = [0, 0, 0, 0]; o.m = [0, 0, 0, 0]; }, (a, i) => Math.sin(a * 4 + i) * 0.0005);
  }
  // Balaclava e bandana: a própria cabeça, alisada e afastada da pele, com o furo recortado no pixel
  function pano() {
    const b0 = pedacos[0], v = b0.v, T = D.le(B.T), ao = D.le(B.ao), si = b0.si, J = JT.N, ey = J.palpebra[2], ex = Math.abs(J.olhoL[1]), ez = J.olhoL[3], Q = new Float32Array(b0.Q), NB = D.nb, lab = D.le(B.labio), cz = J.head[3] + 0.012, camp = new Float32Array(NB).fill(-1), dentro = new Uint8Array(NB), band = !mal;
    let by = 0, bn = 0; for (let i = 0; i < v.length; i++) if (lab[i] > 60) { by += Q[v[i] * 3 + 1]; bn++; } by /= bn || 1;
    const cab = new Set(['neck', 'head', 'palpebra', 'queixo', 'olhoL', 'olhoR'].map((n) => D.ossos.indexOf(n))), y0b = J.neck[2] - 0.05, elipse = (x, y, a, b2) => { const q = Math.hypot(x / a, y / b2), g = Math.hypot(x / (a * a), y / (b2 * b2)) || 1e-6; return (q * (q - 1)) / g; };
    for (let i = 0; i < NB; i++) {
      const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2]; if (Math.abs(x) > 0.105 || y < y0b || !(cab.has(si[i * 4]) || Math.abs(x) < 0.085)) continue; let f = 0.04;
      if (band) f = Math.min(0.04, ey - 0.021 - Math.max(0, 0.03 - Math.abs(x)) * 0.12 + (z < ez - 0.03 ? Math.min(0.022, (ez - 0.03 - z) * 0.18) : 0) - y);
      else if (z > ez - 0.045) { const ax = Math.abs(x); f = L.furos === 1 ? elipse(Math.max(0, ax - 0.026), y - ey - 0.002, 0.0265, 0.0205) : Math.min(elipse(ax - ex - 0.001, y - ey - 0.0015, 0.0262, 0.0178), elipse(ax, y - by, 0.0335, 0.0165)); }
      camp[i] = Math.min(0.04, f); dentro[i] = 1;
    }
    // Alisa: nariz e orelhas viram só um volume por baixo do pano
    const viz = Array.from({ length: NB }, () => null), liga = (a, c) => { if (dentro[a] && dentro[c]) (viz[a] ??= new Set()).add(c); }; for (let i = 0; i < T.length; i += 3) { const a = v[T[i]], c = v[T[i + 1]], d = v[T[i + 2]]; liga(a, c); liga(c, a); liga(c, d); liga(d, c); liga(a, d); liga(d, a); }
    const orelha = (i) => Math.abs(Q[i * 3]) > 0.056 && Math.abs(Q[i * 3 + 1] - ey + 0.012) < 0.05 && Q[i * 3 + 2] < ez - 0.045;
    for (let it = 0; it < 44; it++) { const S = Q.slice(); for (let i = 0; i < NB; i++) { if (!viz[i] || (it >= (band ? 16 : 7) && !orelha(i))) continue; const w2 = clamp((camp[i] - 0.002) / 0.008, 0, 1) * 0.6; if (!w2) continue; for (let t = 0; t < 3; t++) { let m = 0; for (const c of viz[i]) m += S[c * 3 + t]; Q[i * 3 + t] = S[i * 3 + t] + (m / viz[i].size - S[i * 3 + t]) * w2; } } }
    const Tf = (T0) => { const o = []; for (let i = 0; i < T0.length; i += 3) { const a = v[T0[i]], c = v[T0[i + 1]], d = v[T0[i + 2]]; if (dentro[a] && dentro[c] && dentro[d] && Math.max(camp[a], camp[c], camp[d]) > 0) o.push(T0[i], T0[i + 1], T0[i + 2]); } return o; }, t1 = Tf(T), N = normais(Q, v, t1);
    for (let i = 0; i < NB; i++) if (dentro[i]) { const y = Q[i * 3 + 1], z = Q[i * 3 + 2], pes = clamp((by - 0.045 - y) / 0.05, 0, 1), a = Math.atan2(Q[i * 3], z - cz), fr = clamp((Q[i * 3 + 2] - cz) / 0.06, 0, 1), e = 0.0036 + 0.0016 * clamp(camp[i] / 0.01, 0, 1) + pes * (0.004 + 0.0028 * Math.sin(y * 210 + Math.sin(a * 2) * 1.6) + 0.0015 * Math.sin(y * 330 + a * 3)) + (band ? 0.002 + clamp((by - 0.03 - y) / 0.06, 0, 1) * fr * 0.02 : 0); for (let t = 0; t < 3; t++) Q[i * 3 + t] += (N[i * 3 + t] / 127) * e; }
    for (let i = 0; i < NB; i++) if (dentro[i] && camp[i] > 0.0065 && Q[i * 3 + 1] > y0b + 0.035) esc[i] = solto[i] = 1; // a pele de baixo some
    const cor = RGB(band ? L.bandana : L.corCabeca); pedacos.push({ v, T: t1, L: t1, Q, N: normais(Q, v, t1), uv: b0.uv, si, sw: b0.sw, at: (i, o) => { const j = v[i]; o.t = [7, 0, Math.max(150, ao[j]), 0]; o.a = [...cor, 0]; o.b = [0, 0, 0, clamp((cz + 0.1) / 0.2, 0, 1) * 255]; o.m = [clamp((camp[j] * 1000 + 20) / 60, 0, 1) * 255, band ? 255 : 0, 0, 0]; } });
  }
  const V3 = [0, 0, 0];
  for (const [n] of usa) {
    const c = tem(n), r = D.le(c.r), w = D.le(c.w), o = D.le(c.o), np = r.length / 3, Q = new Float32Array(np * 3); c.e.forEach(([a, b, d], j) => (V3[j] = Math.abs(P[a * 3 + j] - P[b * 3 + j]) / d / 2000));
    for (let i = 0; i < np; i++) for (let j = 0; j < 3; j++) Q[i * 3 + j] = o[i * 3 + j] * V3[j] + (P[r[i * 3] * 3 + j] * w[i * 3] + P[r[i * 3 + 1] * 3 + j] * w[i * 3 + 1] + P[r[i * 3 + 2] * 3 + j] * w[i * 3 + 2]) / 4096;
    const v = D.le(c.v); let T = D.le(c.T), Lg = D.le(c.L), some = null; const gr = D.le(c.g);
    if (F0(n) === 's' && gr && (LONGAS[L.baixo] && !vest)) { some = new Uint8Array(np); for (let i = 0; i < v.length; i++) if (gr[i]) some[v[i]] = 1; }
    const corte = L.manga && n === `${s}_${L.blusa}`, barra = L.cano && n === `${s}_${L.baixo}`, cint = L.cargo ? JT.N.hips[2] + 0.042 : 0, dentroC = cint && n === `${s}_${L.blusa}` && L.blusa !== 'jaqueta';
    if (c.t === 3 && L.cabeca !== 'nada') { some = new Uint8Array(np); const oy = JT.olhoY, oz = JT.olhoZ; for (let i = 0; i < np; i++) some[i] = cap ? Q[i * 3 + 1] > oy - 1.15 : Q[i * 3 + 1] > oy + (L.cabeca === 'chapeu' ? 0.34 : 0.3) + (Q[i * 3 + 2] - oz + 1.2) * 0.17 ? 1 : 0; }
    conv(Q); if (barra) for (const l of ['L', 'R']) afina(Q, l); if (corte || barra || dentroC) { some = new Uint8Array(np); for (let i = 0; i < np; i++) some[i] = (corte && Math.abs(Q[i * 3]) > 0.2 && noBraco(Q, i, Q[i * 3] > 0 ? 'L' : 'R') > L.manga - 0.14) || (dentroC && Math.abs(Q[i * 3]) < 0.22 && Q[i * 3 + 1] < cint - 0.004) || (barra && (Q[i * 3 + 1] < 0.2 || Q[i * 3 + 1] > cint - 0.009)) ? 1 : 0; }
    cai(n, Q, c, JT.N, L.folga ?? 1, sem); if (n === 'a_bone' || n === 'a_boneTras') { let y0b = 9, y1b = 0; for (let i = 1; i < Q.length; i += 3) { y0b = Math.min(y0b, Q[i]); y1b = Math.max(y1b, Q[i]); } for (let i = 0; i < np; i++) { const t = clamp((Q[i * 3 + 1] - y0b) / (y1b - y0b) - 0.25, 0, 1) / 0.75; Q[i * 3 + 1] += 0.016 * t * (2 - t); } } // copa do boné mais alta que a cabeça
    if (c.t === 3 || c.t === 4) { const esco = c.t === 3 && L.cabeca === 'nada', yo = (JT.olhoY - y0) * k, E1 = encosto(corpoQ, (i) => !esc[i] && (c.t === 4 || corpoQ[i * 3 + 1] > yo - 0.1), Q, c.t === 3 ? 0.015 : 0.028); for (let i = 0; i < E1.length; i++) if (E1[i]) { corpoAO[i] *= 1 - (c.t === 3 ? 0.3 : 0.42) * E1[i] * E1[i]; if (esco) corpoRaiz[i] = Math.max(corpoRaiz[i], 175 * Math.sqrt(E1[i]) * clamp((corpoQ[i * 3 + 1] - yo - 0.02) / 0.03, 0, 1)); } }
    const bd = c.t === 4 ? beirada(c, Q, v, T) : null, gola = /camiseta|regata|cropped/.test(n) ? 255 : 0, N = normais(Q, v, T); if (c.t === 3) { const cy = (JT.olhoY + 0.35 - y0) * k, cz = (JT.olhoZ - 0.95 - z0) * k; for (let i = 0; i < N.length; i += 3) { let x = Q[i], y = Math.max(-0.02, Q[i + 1] - cy), z = Q[i + 2] - cz; const l = 127 / (Math.hypot(x, y, z) || 1), s2 = N[i] * x + N[i + 1] * y + N[i + 2] * z < 0 ? -1 : 1; x = x * l * 1.6 + s2 * N[i]; y = y * l * 1.6 + s2 * N[i + 1]; z = z * l * 1.6 + s2 * N[i + 2]; const g = 127 / (Math.hypot(x, y, z) || 1); N[i] = x * g; N[i + 1] = y * g; N[i + 2] = z * g; } } const ao = D.le(c.ao), g = gr, camo = L.camo && c.t === 4 && n[0] !== 's' && n[0] !== 'a', pan = camo ? 0 : n === 'm_jaqueta' && L.couro ? 9 : PANO[n] || 0, F = n[0], baixo = n.slice(2) in BX, c1 = F === 'c' || F === 'l' ? RGB(F === 'l' ? '#15100d' : L.corCabelo) : F === 'o' ? RGB(L.olhos) : F === 's' ? RGB(L.corPes) : n === 'a_corrente' ? RGB('#e0b35a') : n === 'a_oculos' ? RGB('#15161a') : F === 'a' ? RGB(n === 'a_chapeu' && L.corCabeca === LOOK.corCabeca ? '#d9c79b' : L.corCabeca) : RGB(baixo && !vest ? L.corBaixo : L.corBlusa);
    const est = camo ? 7 : !baixo && F !== 'a' && !(ESTAMPA_EM[L.blusa] || '01234567').includes(L.estampa) ? 0 : baixo || F === 'a' ? (n === 'm_bermuda' || n === 'm_sunga' || n === 'f_biquini' ? L.estampaBaixo || 0 : 0) : +L.estampa || 0, c2 = RGB(F === 's' ? '#8a8f94' : baixo ? L.corBaixo2 || '#ece8df' : L.corBlusa2);
    pedacos.push({ v, T, L: Lg, Q, N, uv: D.le(c.uv), si: D.le(c.si), sw: D.le(c.sw), some, at: (i, o2) => { const gg = g ? g[i] : 0; o2.t = [c.t, c.c < 0 ? 255 : c.c, ao ? ao[v[i]] : 235, c.t === 4 ? pan : F === 'l' ? 255 : gg]; o2.a = F === 's' && gg && c.t === 4 ? (L.cano ? [58, 52, 46, 0] : [225, 224, 218, 0]) : [c1[0], c1[1], c1[2], 0]; o2.b = [c2[0], c2[1], c2[2], (est / 8) * 255]; o2.m = [bd ? bd[v[i]] : 0, gola, 0, 0]; if (n === 'm_jaqueta' && gg) { o2.a = [c2[0], c2[1], c2[2], 0]; } if (L.cargo && n === 'm_calca') o2.t[3] = 7; } });
    if (corte) for (const l of ['L', 'R']) dobra(l, Q, c1, c2, est); if (barra) for (const l of ['L', 'R']) canela(l, c1);
  }
  if (luva === 'couro') for (const l of ['L', 'R']) punhoLuva(l);
  const faz = (longe) => {
    // Pele embaixo da roupa entra um pouco, para não furar o tecido quando a pessoa anda
    { const q = pedacos[0], e = (longe ? 0.016 : 0.005) / 127, Q = (q.Q0 ??= q.Q); q.Q = new Float32Array(Q); for (let i = 0; i < D.nb; i++) if (solto[i]) for (let t = 0; t < 3; t++) q.Q[i * 3 + t] -= q.N[i * 3 + t] * e; }
    let nv = 0, nt = 0; const M = pedacos.map((q) => { const T = longe ? q.L : q.T, S = (longe && q.some2) || q.some, m = new Int32Array(q.v.length).fill(-1), I = []; let c = 0; for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], d = T[i + 2]; if (S && S[q.v[a]] && S[q.v[b]] && S[q.v[d]]) continue; for (const x of [a, b, d]) { if (m[x] < 0) m[x] = nv + c++; I.push(m[x]); } } nv += c; nt += I.length; return [m, I]; });
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), tp = new Uint8Array(nv * 4), c1 = new Uint8Array(nv * 4), c2 = new Uint8Array(nv * 4), mk = new Uint8Array(nv * 4), ix = new (nv > 65535 ? Uint32Array : Uint16Array)(nt), o = {}; let e = 0;
    pedacos.forEach((q, z) => { const [m, I] = M[z]; ix.set(I, e); e += I.length; for (let i = 0; i < m.length; i++) { const j = m[i]; if (j < 0) continue; const b = q.v[i]; for (let t = 0; t < 3; t++) { pos[j * 3 + t] = q.Q[b * 3 + t]; nor[j * 4 + t] = q.N[b * 3 + t]; } uv[j * 2] = q.uv[i * 2] / 32000; uv[j * 2 + 1] = q.uv[i * 2 + 1] / 32000; for (let t = 0; t < 4; t++) { si[j * 4 + t] = q.si[b * 4 + t]; sw[j * 4 + t] = q.sw[b * 4 + t]; } q.at(i, o); tp.set(o.t, j * 4); c1.set(o.a, j * 4); c2.set(o.b, j * 4); mk.set(o.m, j * 4); } });
    const G = new THREE.BufferGeometry(), at = (n, a, s2, nz) => G.setAttribute(n, new THREE.BufferAttribute(a, s2, nz)); at('position', pos, 3); at('normal', nor, 4, true); at('uv', uv, 2); at('skinIndex', si, 4); at('skinWeight', sw, 4, true); at('tp', tp, 4, true); at('cor1', c1, 4, true); at('cor2', c2, 4, true); at('msk', mk, 4, true); G.setIndex(new THREE.BufferAttribute(ix, 1)); return G;
  };
  // Medidas do tronco: dizem onde as mãos encostam (cintura, bolso, braços cruzados) em cada físico
  const med = { peito: 0, barriga: 0, quadril: 0, cintura: 0 }, { hips, chest } = JT.N; for (let i = 0; i < D.nb; i++) { const x = Math.abs(corpoQ[i * 3]), y = corpoQ[i * 3 + 1], z = corpoQ[i * 3 + 2]; if (x > 0.32) continue; if (Math.abs(y - chest[2] - 0.05) < 0.04 && x < 0.14) med.peito = Math.max(med.peito, z); if (Math.abs(y - hips[2] - 0.05) < 0.05 && x < 0.1) med.barriga = Math.max(med.barriga, z); if (Math.abs(y - hips[2]) < 0.03) med.quadril = Math.max(med.quadril, x); if (Math.abs(y - hips[2] - 0.12) < 0.03) med.cintura = Math.max(med.cintura, x); }
  return { med, J: JT.N, k: k * 10, perto: quais[0] ? faz(false) : null, longe: quais[1] ? faz(true) : null };
}
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ESTAMPA_EM = { top: '01256', jaqueta: '06', terno: '0', social: '01256', listrada: '01256', vestido: '0', vestidoCurto: '0', vestidoFesta: '0' }, F0 = (n) => n[0], LONGAS = { jeans: 1, calca: 1, calcaSocial: 1, legging: 1 };
const BX = { bermuda: 1, jeans: 1, calca: 1, calcaSocial: 1, sunga: 1, short: 1, legging: 1, saia: 1, biquini: 1 }, OSM = Array(27).fill(0); for (const i of [7, 13, 17, 18, 19, 20, 21, 22]) OSM[i] = 1;

// Sorteia alguém para a rua. `praia` deixa a roupa mais leve
export function sortear(R, praia = false) {
  const p = (a) => a[Math.floor(R() * a.length)], sexo = R() < 0.5 ? 'm' : 'f', f = sexo === 'f', a = R(), etnia = [1 - a, a, R() < 0.12 ? 1.4 : R() * 0.15], v = () => (R() + R() + R() - 1.5) * 1.1, tracos = {}; for (const [k] of TRACOS) tracos[k] = v() * 0.75; tracos['rosto_' + p(['quadrado', 'redondo', 'oval', 'longo', 'triangular', 'diamante'])] = R() * 0.7; if (R() < 0.35) tracos.sorriso = R() * 0.35; const idade = R() < 0.18 ? 0.6 + R() * 0.4 : R() * 0.4;
  const L = { sexo, etnia, tom: clamp(a * 0.85 + v() * 0.15, 0, 1), idade, forte: v() * 0.8 + (f ? -0.1 : 0.15), peso: v() + (idade > 0.6 ? 0.3 : 0), busto: v() * 0.5, tracos, cabelo: p(CABELOS[sexo])[0], corCabelo: idade > 0.6 && R() < 0.6 ? '#a29b92' : p(COR_CABELO.slice(0, a > 0.45 ? 2 : R() < 0.6 ? 3 : 7)), barba: p(['nada', 'nada', 'rala', 'rala', 'cheia', 'cheia', 'cavanhaque', 'bigode']), fio: 0.3 + R() * 0.7, olhos: p(OLHOS.slice(0, a > 0.5 ? 2 : 5)), sobrancelha: Math.floor(R() * 3), batom: R(),
    blusa: praia ? p(f ? ['top', 'top', 'regata', 'cropped', 'vestidoCurto'] : ['nu', 'nu', 'regata', 'listrada']) : p(f ? ['camiseta', 'regata', 'cropped', 'listrada', 'vestido', 'vestidoCurto', 'vestidoFesta'] : ['camiseta', 'camiseta', 'camiseta', 'regata', 'regata', 'social', 'listrada', 'listrada', 'jaqueta']), corBlusa: p(CORES_ROUPA), corBlusa2: p(CORES_ROUPA), estampa: p([0, 0, 1, 2, 3, 4, 5]), estampaBaixo: p([0, 0, 1, 2]), corBaixo2: p(CORES_ROUPA),
    baixo: praia ? p(f ? ['biquini', 'biquini', 'short', 'saia'] : ['sunga', 'bermuda', 'bermuda']) : p(f ? ['short', 'jeans', 'legging', 'saia'] : ['bermuda', 'jeans', 'jeans', 'calca']), corBaixo: p(['#283759', '#2b4a78', '#202327', '#5b4a38', '#6f7a80', '#23766f']), pes: praia ? p(['chinelo', 'nu']) : p(['chinelo', 'tenis', 'tenis', 'trilha', 'bota']), corPes: R() < 0.8 ? p(['#ece8df', '#ece8df', '#202327', '#202327', '#80868b', '#6b4a30', '#8a6a48']) : p(CORES_ROUPA), cabeca: R() < 0.12 ? 'bone' : R() < 0.05 ? 'boneTras' : praia && R() < 0.2 ? 'chapeu' : 'nada', corCabeca: R() < 0.6 ? '#202327' : p(CORES_ROUPA), oculos: R() < (praia ? 0.4 : 0.15), corrente: R() < 0.15, altura: 0.96 + R() * 0.08 }; if (L.blusa === 'jaqueta' || L.blusa === 'social') { L.baixo = 'jeans'; if (L.pes === 'chinelo') L.pes = 'tenis'; } if (L.cabeca === 'chapeu') L.corCabeca = LOOK.corCabeca; return L;
}

const E = giro;
export const esfera = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.4);
const tmpA = v3(0, 0, 0), X1 = v3(1, 0, 0), Y1 = v3(0, 1, 0), ORD = () => D.ossos;
export class Boneco extends Esqueleto {
  static zoom = 1; // luneta aproxima: quem está longe precisa da versão detalhada
  /** detalhe: 'perto' (jogador), 'longe' (pedestre) ou 'dois' (troca pela distância) */
  constructor(look, detalhe = 'dois', pronto = null) { // `pronto`: resultado de montar(), para repetir a mesma pessoa sem refazer a malha
    const g = pronto || montar(look, [detalhe !== 'longe', detalhe !== 'perto']); super(g.J, ORD()); this.dividida = !!pronto;
    this.fase = Math.random(); this.t = Math.random() * 20; this.corr = 0; this.ar = 0; this.gira = 0; this.detalhe = detalhe; this.fecha = { L: 0.3, R: 0.3 }; this.piscar = Math.random() * 4; this.olhar = [0, 0]; this.look = { ...LOOK, ...look }; this.poe(g);
  }
  poe(g) {
    // Mão de repouso: direção dos dedos, dorso e eixo em que eles dobram
    this.H = {}; for (const l of ['L', 'R']) { const j = (n) => v3(...g.J[n + l].slice(1)), dir = j('dedos').sub(j('hand')).normalize(), lado = j('indicador').sub(j('mindinho')), dorso = v3().crossVectors(dir, lado).normalize(); if (dorso.y + dorso.x * (l === 'L' ? 1 : -1) < 0) dorso.negate(); const eixo = v3().crossVectors(dir, dorso).normalize(); this.H[l] = { inv: basis(dir, dorso, new THREE.Quaternion()).clone().invert(), eixo: eixo.negate(), dir, dorso }; }
    const faz = (geo) => { if (!geo) return null; const m = new THREE.SkinnedMesh(geo, materialGente()); m.customDepthMaterial = PROF; m.bind(this.skel, new THREE.Matrix4()); m.boundingSphere = esfera; m.receiveShadow = m.castShadow = true; this.root.add(m); return m; };
    this.perto = faz(g.perto); this.longe = faz(g.longe); if (this.perto && this.longe) this.lod(9); this.k = g.k; this.root.scale.setScalar(this.look.altura / g.k); const J = this.J; this.q0 = J.hips[2] - 0.96; this.qz = J.hips[3]; this.pe0 = J.footL[2]; this.br = (this.chain.armL.l1 + this.chain.armL.l2) / 0.541; this.med = g.med; this.ombro ??= { L: this.bones.upperL.position.clone(), R: this.bones.upperR.position.clone() };
    // Cada um tem seu jeito: perna de apoio, balanço do braço e as poses que usa parado
    const a = Math.random, f = this.look.sexo === 'f', bolso = ['jeans', 'calca', 'calcaSocial', 'bermuda', 'short'].includes(this.look.baixo) && !this.look.blusa.startsWith('vestido'); this.jeito ??= { apoio: a() < 0.5 ? 1 : -1, ap: 0, tap: 3 + a() * 6, pose: null, k: 0, tp: a() * 5, balanco: 0.8 + a() * 0.45, abre: a() * 0.02, lado: a() < 0.5 ? 1 : -1, olha: 0, tol: 2 }; this.jeito.poses = ['solto', 'cruzado', f ? 'cintura' : 'solto', 'umcintura', bolso ? 'bolso' : 'frente', bolso ? 'umbolso' : 'frente', f ? 'frente' : 'solto'];
  }
  /** Troca o visual. O corpo pode mudar de proporção, então o esqueleto é refeito */
  vestir(look) { const pai = this.root.parent, novo = new Boneco({ ...this.look, ...look }, this.detalhe), { position, quaternion } = this.root; novo.root.position.copy(position); novo.root.quaternion.copy(quaternion); for (const k of ['fase', 't', 'corr', 'ar', 'gira', 'fecha']) novo[k] = this[k]; this.dispose(); if (pai) pai.add(novo.root); return Object.assign(this, novo); }
  limpa() { for (const m of [this.perto, this.longe]) if (m) { this.root.remove(m); if (!this.dividida) m.geometry.dispose(); } }
  lod(d) { if (this.perto && this.longe) { const p = d < 9 * detalhe.perto; this.perto.visible = p; this.longe.visible = !p; } }
  dispose() { this.limpa(); this.root.removeFromParent(); this.skel.dispose(); }
  // Mão apontando numa direção, com o dorso para outro lado
  mao(l, dir, dorso) { this.set('hand' + l, basis(dir, dorso, rq()).multiply(this.H[l].inv)); }
  dedos(l, a) { const { eixo, dorso } = this.H[l], b = this.bones; b['dedos' + l].quaternion.setFromAxisAngle(eixo, a * 0.95); b['pontas' + l].quaternion.setFromAxisAngle(eixo, a * 1.15); b['polegar' + l].quaternion.setFromAxisAngle(dorso, (l === 'L' ? 1 : -1) * a * 0.32); }
  // Olhos: piscam sozinhos e procuram pontos em volta
  rosto(dt, s) {
    this.piscar -= dt; if (this.piscar < -0.16) this.piscar = 1.6 + Math.random() * 4; if (Math.random() < dt * 0.5) this.alvoO = [(Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.14]; const a = this.alvoO || [0, 0]; for (const i of [0, 1]) this.olhar[i] = damp(this.olhar[i], a[i], 26, dt);
    const f = this.piscar < 0 ? Math.sin(((-this.piscar) / 0.16) * Math.PI) : 0, [y, p] = s.olho || this.olhar, b = this.bones; b.palpebra.quaternion.setFromAxisAngle(X1, clamp(0.09 + f * 0.86 + p * 0.5 + (s.sono || 0), 0, 0.95)); for (const l of ['L', 'R']) b['olho' + l].quaternion.copy(E(p, y, 0)); b.queixo.quaternion.setFromAxisAngle(X1, s.fala ? Math.max(0, Math.sin(this.t * 13) * Math.sin(this.t * 4.3)) * 0.07 : 0);
  }

  /** s: { modo, vel, chao, olhar (rad), curva, … } */
  // Ponto no espaço do corpo em repouso → levado junto com um osso
  junto(n, v) { const j = this.J[n], q = this.bones[n].userData.q; return v.sub(tmpA.set(j[1], j[2], j[3])).applyQuaternion(q).add(this.where(n, tmpA)); }
  // Parado: alterna perna de apoio, cruza os braços, põe a mão no bolso ou na cintura e volta a soltar
  parado(dt, k, livre) {
    const j = this.jeito; if ((j.tap -= dt) < 0) { j.tap = 6 + Math.random() * 9; j.apoio *= -1; } j.ap = damp(j.ap, j.apoio, 2.6, dt);
    if ((j.tol -= dt) < 0) { j.tol = 2.5 + Math.random() * 5; j.vira = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 1.1; } j.olha = damp(j.olha, k > 0.9 ? j.vira || 0 : 0, 2.2, dt);
    const quer = livre && k > 0.95; if ((j.tp -= dt) < 0 && quer) { j.tp = 8 + Math.random() * 10; j.prox = j.poses[Math.floor(Math.random() * j.poses.length)]; if (Math.random() < 0.3) j.lado *= -1; }
    if (j.prox && j.prox !== j.pose) { j.k = damp(j.k, 0, 5, dt); if (j.k < 0.03) { j.pose = j.prox; j.prox = null; j.k = 0; } } else j.k = damp(j.k, quer && j.pose && j.pose !== 'solto' ? 1 : 0, quer ? 3.2 : 8, dt);
    return j.k * j.k * (3 - 2 * j.k);
  }
  // Alvo do pulso, direção dos dedos, dorso, cotovelo e quanto a mão fecha, para cada pose parada
  gesto(sg) {
    const { pose, lado } = this.jeito, M = this.med, J = this.J, h = J.hips[2], p = J.chest[2], z0 = J.hips[3], um = sg === lado;
    if (pose === 'cintura' || (pose === 'umcintura' && um)) return { p: this.junto('hips', rv(sg * (M.cintura + 0.055), h + 0.075, z0 - 0.005)), d: rv(-sg * 0.42, -0.5, 0.76), o: rv(sg * 0.85, 0.35, 0.5), c: rv(sg, 0.1, -0.35), f: 0.55 };
    if (pose === 'bolso' || (pose === 'umbolso' && um)) return { p: this.junto('hips', rv(sg * (M.quadril + 0.012), h - 0.005, z0 + 0.045)), d: rv(-sg * 0.34, -0.92, 0.12), o: rv(sg * 0.9, -0.25, 0.35), c: rv(sg * 0.75, 0, -1), f: 0.35 };
    if (pose === 'frente') return { p: this.junto('hips', rv(sg * 0.062, h - 0.03 + (sg > 0 ? 0.012 : 0), M.barriga + 0.055 + (sg > 0 ? 0.03 : 0))), d: rv(-sg * 0.72, -0.62, 0.1), o: rv(sg * 0.25, 0.1, 1), c: rv(sg * 0.9, -0.2, -0.45), f: sg > 0 ? 0.8 : 1.15 };
    if (pose === 'cruzado') { const cima = um; return { p: this.junto('chest', rv(-sg * (cima ? 0.075 : 0.05), p - 0.035 + (cima ? 0.028 : -0.02), M.peito + (cima ? 0.095 : 0.05))), d: rv(-sg * 0.95, cima ? 0.16 : 0.1, cima ? -0.32 : -0.2), o: rv(-sg * 0.25, cima ? 0.3 : 0.2, 1), c: rv(sg * 0.62, -1, 0.12), f: cima ? 0.85 : 1.1 }; }
    return null;
  }
  update(dt, s) {
    this.t += dt; const m = s.modo || 'pe'; for (const [l, sg] of [['L', 1], ['R', -1]]) this.bones['upper' + l].position.copy(this.ombro[l]).add(tmpA.set(-sg * 0.011, -0.014, 0.004)); // ombro solto, não encolhido this.rosto(dt, s); const alvo = s.dedos ?? (m === 'pilota' || m === 'dirige' ? 1.25 : 0.42 + this.corr * 0.7); for (const l of ['L', 'R']) this.dedos(l, (this.fecha[l] = damp(this.fecha[l], s.fone && l === 'R' ? 0.95 : m === 'pe' && this.jeito.k > 0.3 ? this.jeito['f' + l] : alvo, 10, dt)));
    if (m === 'pe') this.locomover(dt, s); else this[m](s, dt);
  }
  locomover(dt, s) {
    const v = s.vel, fem = this.look.sexo === 'f', anda = clamp(v / 0.9, 0, 1); this.corr = damp(this.corr, clamp((v - 2.2) / 2.4, 0, 1), 8, dt); this.ar = damp(this.ar, s.chao === false ? 1 : 0, 12, dt); this.gira = damp(this.gira, clamp(s.curva || 0, -1, 1), 6, dt);
    const c = this.corr, ciclo = lerp(lerp(0.9, 1.42, clamp(v / 1.6, 0, 1)), 2.75, c), st = lerp(0.61, 0.36, c), tau = Math.PI * 2; this.fase = (this.fase + (v * dt) / ciclo) % 1;
    const h0 = this.pe0, f = this.fase, r = Math.sin(this.t * 1.7), bal = Math.sin(this.t * 0.55), par = 1 - anda, w = f * tau;
    const passo = (q) => { q = ((q % 1) + 1) % 1; const L = ciclo * st; if (q < st) { const u = q / st; return [L * (0.5 - u), h0 + 0.075 * Math.max(0, (u - 0.62) / 0.38) ** 2, u < 0.18 ? -0.3 * (1 - u / 0.18) : u > 0.6 ? ((u - 0.6) / 0.4) ** 1.5 * lerp(0.62, 0.9, c) : 0]; } const u = (q - st) / (1 - st), e = u * u * (3 - 2 * u); return [L * (-0.5 + e), (h0 + 0.075) * (1 - u) + h0 * u + Math.sin(u * Math.PI) * lerp(0.05, 0.3, c) * (1 - 0.3 * u), lerp(lerp(0.62, 1.15, c), -0.3, e)]; };
    const jt = this.jeito, gk = this.parado(dt, par * (1 - this.ar), !s.braco && !s.fone && s.chao !== false && !s.fala), pa = jt.ap * par * (1 - this.ar), PL = passo(f), PR = passo(f + 0.5), quica = Math.cos(w * 2) * lerp(-0.018, 0.035, c) * anda;
    const hy = 0.935 + this.q0 - anda * 0.02 - c * 0.035 + quica + r * 0.0025 * par + this.ar * 0.02 - Math.abs(pa) * 0.012, lx = Math.sin(w + 0.4) * lerp(0.022, 0.008, c) * anda + bal * 0.008 * par + pa * (fem ? 0.05 : 0.04), inc = c * 0.2 + anda * 0.035;
    this.bones.hips.position.set(lx, hy, this.qz - 0.01 + c * 0.03);
    const tq = Math.cos(w) * lerp(0.13, 0.2, c) * anda;
    this.set('hips', E(inc * 0.5, tq * 0.75, Math.sin(w) * (fem ? 0.075 : 0.045) * anda - bal * 0.012 * par + pa * (fem ? 0.1 : 0.07) - this.gira * c * 0.12));
    this.set('spine', E(inc * 0.85 + 0.02 - par * 0.03, tq * 0.1, -Math.sin(w) * 0.02 * anda + bal * 0.01 * par - pa * 0.02 - this.gira * c * 0.1));
    this.set('chest', E(inc - 0.02 + r * 0.008 + par * 0.03, -tq * 0.85 + pa * 0.05, -Math.sin(w) * 0.03 * anda + bal * 0.008 * par - pa * (fem ? 0.065 : 0.05)));
    const ol = clamp((s.olhar || 0) + (s.olhar || s.fone ? 0 : jt.olha * par), -1.1, 1.1), oy = s.olharY || 0; this.set('neck', E(inc * 0.5 + 0.08 - oy * 0.4, ol * 0.45 - tq * 0.3, 0)); this.set('head', E(inc * 0.1 - oy * 0.9 + 0.01 * r, ol, bal * 0.02 * par + pa * 0.045));
    for (const [k, sg, P] of [['L', 1, PL], ['R', -1, PR]]) {
      const solta = clamp(0.5 - pa * sg * 0.5, 0, 1) * par, troca = 4 * solta * (1 - solta) * par * (1 - Math.abs(pa)); // perna de descanso: à frente, aberta e com o joelho mole
      const alvo = rv(sg * (lerp(0.088, 0.07, anda) + solta * 0.045) + lx * 0.2 * anda, lerp(h0, P[1], anda) + troca * 0.02, lerp(-0.015 + solta * 0.075, P[0] + 0.0 - 0.02, anda));
      if (this.ar > 0.01) alvo.lerp(rv(sg * 0.1, 0.935 - (sg > 0 ? 0.62 : 0.74), sg > 0 ? 0.24 : -0.22), this.ar * 0.92);
      this.ik('leg' + k, alvo, rv(sg * 0.12, 0, 1)); this.set('foot' + k, E(lerp(0, P[2], anda) * (1 - this.ar) + this.ar * 0.5, sg * (lerp(0.13, 0.05, anda) + solta * 0.24), 0));
      // braço contrário à perna; cotovelo fecha correndo
      const o = this.where('upper' + k, rv()), b = -Math.cos(w + (sg > 0 ? 0 : Math.PI)) * anda * jt.balanco, h = rv(sg * (lerp(0.05, 0.03, c) + jt.abre), lerp(-0.478, -0.3, c) + Math.abs(b) * lerp(0.02, 0.07, c), lerp(0.062 + b * -0.19, 0.17 + b * -0.24, c));
      if (this.ar > 0.01) h.lerp(rv(sg * 0.32, -0.2, 0.16), this.ar * 0.8);
      h.multiplyScalar(this.br); const m = s.braco?.[k]; if (m) h.lerp(m.p, m.k);
      h.applyQuaternion(E(0, -tq * 0.5, 0)); const G = gk > 0.01 ? this.gesto(sg) : null; jt['f' + k] = G ? G.f : 0.42; const cot = rv(sg * 0.22, -0.15, -1), al = o.clone().add(h); if (G) { al.lerp(G.p, gk); al.addScaledVector(rv(sg * 0.3, 0, 1), Math.sin(gk * Math.PI) * 0.07); cot.normalize().lerp(G.c.normalize(), gk); } this.ik('arm' + k, al, cot);
      const fd = rv().copy(h).normalize().lerp(rv(-sg * 0.1, -0.35, 0.9), 0.18 + c * 0.5); if (m?.d) fd.lerp(m.d, m.k); if (G) fd.lerp(G.d, gk); this.mao(k, fd.normalize(), m?.o || (G ? rv(sg, 0.1, 0).lerp(G.o, gk) : rv(sg, 0.1, 0.12)));
    }
  }
  base(hx, hy, hz, inc, giro = 0) { this.bones.hips.position.set(hx, hy, hz + this.qz); this.set('hips', E(inc[0], giro, 0)); this.set('spine', E(inc[1], giro * 0.8, 0)); this.set('chest', E(inc[2] + Math.sin(this.t * 1.7) * 0.006, giro * 0.6, 0)); }
  // Sentado: s.assento (altura), s.reclina
  senta(s) {
    const a = s.assento ?? 0.45, k = s.reclina ?? 0.12, b = Math.sin(this.t * 0.6); this.base(0, a + 0.09, 0, [-0.25 - k, -k, -k * 0.6]); this.set('neck', E(0.1, (s.olhar || 0) * 0.5, 0)); this.set('head', E(0.05 + b * 0.05, (s.olhar || 0) + b * 0.16, 0));
    for (const [l, sg] of [['L', 1], ['R', -1]]) { this.ik('leg' + l, rv(sg * 0.13, 0.09, 0.44 + (sg > 0 ? 0.05 : 0)), rv(sg * 0.12, 1, 0.5)); this.set('foot' + l, E(0, sg * 0.15, 0)); const kn = this.where('shin' + l, rv()); if (s.fone && sg < 0) { this.ik('armR', rv(-0.07, a + 0.42, 0.27), rv(-0.6, -0.8, -0.2)); this.mao('R', rv(0.3, 0.55, 0.75), rv(-0.9, 0.1, 0.4)); } else { this.ik('arm' + l, kn.add(rv(-sg * 0.01, 0.095, -0.07)), rv(sg * 0.7, -0.3, -0.6)); this.mao(l, rv(-sg * 0.12, -0.25, 1).normalize(), rv(0, 1, 0.1)); } }
    if (s.fone) this.set('head', E(0.42, -0.08, 0));
  }
  // Deitado na toalha, de costas
  deita() {
    this.base(0, 0.13, 0, [-1.52, -1.5, -1.47]); this.set('neck', E(-1.35, 0, 0)); this.set('head', E(-1.25 + Math.sin(this.t * 0.3) * 0.03, 0.12, 0));
    for (const [l, sg] of [['L', 1], ['R', -1]]) { this.ik('leg' + l, rv(sg * 0.12, sg > 0 ? 0.08 : 0.06, sg > 0 ? 0.55 : 0.85), rv(0, 1, 0.02)); this.set('foot' + l, E(sg > 0 ? 0 : -1.15, sg * 0.3, 0)); if (sg > 0) { this.ik('armL', rv(0.13, 0.12, -0.72), rv(1, 0, -0.4)); this.mao('L', rv(-1, 0, -0.1), rv(0, -1, 0)); } else { this.ik('armR', rv(-0.36, 0.05, -0.02), rv(-1, 0.1, 0)); this.mao('R', rv(0.05, 0, 1), rv(0, 1, 0)); } }
  }
  // Dirigindo: s.volante = {x,y,z,r} no espaço do corpo, s.dir = ângulo
  dirige(s) {
    const a = s.assento, V = s.volante, g = s.dir || 0; this.base(0, a + 0.09, 0, [-0.42, -0.3, -0.2]); this.set('neck', E(0.02, g * 0.12, 0)); this.set('head', E(0.03, g * 0.35 + (s.olhar || 0), 0));
    for (const [l, sg] of [['L', 1], ['R', -1]]) { this.ik('leg' + l, rv(sg * 0.13, a - 0.1, 0.72), rv(sg * 0.25, 1, 0.2)); this.set('foot' + l, E(-0.75, sg * 0.1, 0)); const an = g * 1.6 + (sg > 0 ? 0.15 : Math.PI - 0.15); this.ik('arm' + l, rv(V.x + Math.cos(an) * (V.r + 0.035), V.y + Math.sin(an) * V.r * 0.92 - 0.01, V.z - 0.068 + Math.sin(an) * V.r * 0.4), rv(sg * 0.7, -0.8, -0.1)); this.mao(l, rv(-sg * 0.3 + Math.sin(an) * -0.25, 0.16 + Math.cos(an) * sg * 0.05, 0.95).normalize(), rv(sg * 0.8 * Math.abs(Math.cos(an)) + 0.001, 0.55 + 0.4 * Math.sin(an), -0.1)); }
  }
  // Pilotando moto: s.moto = { banco:[y,z], guidao:[x,y,z], pedal:[x,y,z], inc } no espaço da moto
  pilota(s) {
    const M = s.moto, i = M.inc + (s.abaixa || 0), d = s.pende || 0; this.base(d * 0.09, M.banco[0] + 0.1, M.banco[1], [i * 0.62, i * 0.95, i * 1.08], 0); this.set('neck', E(i * 0.55, d * 0.1, -d * 0.12)); this.set('head', E(i * 0.12, d * 0.4 + (s.olhar || 0), -d * 0.22));
    for (const [l, sg] of [['L', 1], ['R', -1]]) { const pe = s.parado && sg > 0 ? rv(0.33, 0.09 - (s.chao || 0), M.pedal[2] + 0.22) : rv(sg * M.pedal[0], M.pedal[1] + 0.07, M.pedal[2] - 0.03); this.ik('leg' + l, pe, rv(sg * (0.42 + Math.max(0, -d * sg) * 1.2), 0.25, 1)); this.set('foot' + l, E(s.parado && sg > 0 ? 0 : 0.22, sg * 0.12, 0)); const g = M.guidao, st = (s.dir || 0) * sg; this.ik('arm' + l, rv(sg * (g[0] - 0.045), g[1] + 0.045, g[2] - 0.075 - st * 0.08), rv(sg * 0.85, -0.25 - i * 0.3, -0.35)); this.mao(l, rv(-sg * 0.22, -0.28, 0.93).normalize(), rv(sg * 0.12, 0.95, 0.3)); }
  }
}
