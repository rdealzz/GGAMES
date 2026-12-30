import * as THREE from 'three';
import { RELEVO } from '../../rendering/atmosfera.js';
import { PROFUNDIDADE } from '../../engine/shell.js';
import { noise, rng } from '../../core/util.js';
import { RUIDO, assa, assaReceita, filtra } from '../../rendering/receitas.js';

// Um material só para o bairro inteiro. Cada face diz o que é (parede, janela, telha, asfalto…)
// e o desenho é calculado em metros: não borra de perto e gasta uma chamada por pedaço do mapa.
export const T = { liso: 0, predio: 1, varanda: 2, vidro: 3, casa: 4, loja: 5, telha: 6, tijolo: 7, madeira: 8, calcada: 9, ondas: 10, letreiro: 11, portao: 12, rua: 13, orla: 14, br: 15, serra: 16, asfalto: 17, faixa: 18, xadrez: 19, palha: 20, parede: 21, grama: 22, zinco: 23 };

let ruidoTex = null, inclTex = null;
export function ruido() { // ruído que se repete sem emenda, com 4 escalas diferentes
  if (ruidoTex) return ruidoTex;
  const n = 256, d = new Uint8Array(n * n * 4), r = rng(5), g = (x, y, f, o) => { const a = x / n, b = y / n, m = (u, v) => noise(u * f + o, v * f + o), w = (t) => t * t * (3 - 2 * t); return m(a, b) * (1 - w(a)) * (1 - w(b)) + m(a - 1, b) * w(a) * (1 - w(b)) + m(a, b - 1) * (1 - w(a)) * w(b) + m(a - 1, b - 1) * w(a) * w(b); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4; d[k] = (g(i, j, 6, 40) * 0.5 + g(i, j, 13, 90) * 0.3 + g(i, j, 29, 70) * 0.2) * 255; d[k + 1] = (g(i, j, 34, 60) * 0.6 + g(i, j, 71, 20) * 0.4) * 255; d[k + 2] = r() * 255; d[k + 3] = (g(i, j, 90, 30) * 0.5 + r() * 0.5) * 255; }
  const t = (ruidoTex = new THREE.DataTexture(d, n, n)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true;
  return t;
}
/** Inclinação do ruído de cima, pronta: xy do canal G (grumos), zw do canal B (grão). De -1 a 1 depois de `*2.-1.` */
export function inclinacao() {
  if (inclTex) return inclTex;
  const { data: s, width: n } = ruido().image, d = new Uint8Array(n * n * 4), H = (i, j, c) => s[(((j + n) % n) * n + ((i + n) % n)) * 4 + c] / 255, poe = (v) => Math.max(0, Math.min(255, (v * 0.5 + 0.5) * 255));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4; for (const [c, o, f] of [[1, 0, 4], [2, 2, 1]]) { d[k + o] = poe((H(i + 1, j, c) - H(i - 1, j, c)) * f); d[k + o + 1] = poe((H(i, j + 1, c) - H(i, j - 1, c)) * f); } }
  const t = (inclTex = new THREE.DataTexture(d, n, n)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Piso da rua: grão do asfalto, com relevo e brilho, e as marcas do tempo (piche nas trincas, rede de rachaduras, poças, poeira)
export const PISO = { asA: { value: null }, asB: { value: null }, asM: { value: null }, grA: { value: null }, grB: { value: null }, rbA: { value: null }, rbB: { value: null } }; let pisos = null;
export function assarRua(renderer, lado = 1024) {
  pisos?.forEach((r) => r.dispose()); const a = assaReceita(renderer, lado, 'asfalto'), m = assa(renderer, lado, RUIDO + `layout(location=0) out vec4 o;void main(){
    vec2 w=(vec2(fb(u,9.,3.,5),fb(u,9.,9.,5))-.5)*1.5;vec4 g=cel(u*4.+w,vec2(4.),8.,1.),r=cel(u*34.+w*2.6,vec2(34.),21.,1.);float on=sm(.50,.56,fb(u,3.,5.,3)),t=1./${lado}.;
    float pi=sm(.011,.007,g.x*(.8+.5*fb(u,40.,2.,2)))*on,tr=sm(.075,.02,r.x)*sm(.60,.70,fb(u,4.,33.,4));
    o=vec4(pi,tr,fb(u,5.,41.,5),fb(u,vec2(9.),51.,5));o.zw=clamp((o.zw-.5)*1.7+.5,0.,1.);}`);
  const v = assaReceita(renderer, lado, 'grama'); PISO.grA.value = v.textures[0]; PISO.grB.value = v.textures[1];
  const p = assaReceita(renderer, lado, 'reboco'); PISO.rbA.value = p.textures[0]; PISO.rbB.value = p.textures[1];
  pisos = [a, m, v, p]; PISO.asA.value = a.textures[0]; PISO.asB.value = a.textures[1]; PISO.asM.value = m.texture;
}
/** Leituras por ponto no chão visto de longe: menos na placa fraca */
export const filtroRua = (renderer, vezes) => pisos?.forEach((r) => r.textures.forEach((t) => filtra(renderer, t, vezes)));

const PLACAS = ['PADARIA PÃO QUENTE', 'FARMÁCIA DA ORLA', 'AÇAÍ DO PORTO', 'MERCADINHO MARÉ', 'BOTECO DO SIRI', 'SURF SHOP', 'PASTEL & CALDO', 'BARBEARIA', 'LOTÉRICA', 'SORVETERIA', 'POUSADA FAROL', 'CHAVEIRO', 'PEIXARIA', 'BIKE & CIA', 'PET SHOP', 'PAPELARIA', 'OFICINA MARÉ ALTA', 'POSTO MARÉ', 'LARGADA', 'CHEGADA', 'QUIOSQUE 1', 'QUIOSQUE 2', 'QUIOSQUE 3', 'VENDE-SE', 'BR-101  NORTE', 'PRAIA  2 km', 'SERRA  MIRANTE', 'CENTRO', 'IMOBILIÁRIA', 'AUTO CENTER', 'CORRIDA HOJE', 'GGAMES RACING',
  'ESCOLA MUNICIPAL', 'HOSPITAL DA ILHA', 'PRONTO-SOCORRO', 'SUPERMERCADO MARÉ', 'GINÁSIO DA ILHA', 'PARQUE DO LAGO', 'BOMBEIROS', 'HOTEL ATLÂNTICO', 'POSTO DA ESTRADA', 'RESTAURANTE', 'TRANSPORTES MARÉ', 'CERÂMICA MARÉ', 'DEPÓSITO', 'FÁBRICA DE GELO', 'FAZENDA SANTA LUZ', 'MADEIREIRA', 'USINA SOLAR'];
const CORES2 = [['#1d3f63', '#ffffff'], ['#1f7f8f', '#ffffff'], ['#d42a22', '#ffffff'], ['#0f7a4a', '#ffffff'], ['#d9d4c7', '#8c3a22'], ['#3f3a34', '#f1e6c8'], ['#f1ede2', '#b01e18'], ['#4a1f16', '#ffe2b0'], ['#c8321f', '#ffffff'], ['#6b2a1c', '#ffe9c4'], ['#0f4fa0', '#ffffff'], ['#8c4a35', '#fff0dc'], ['#2f6f4a', '#ffffff'], ['#1b6f9c', '#ffffff'], ['#6e4527', '#ffeccb'], ['#6e4527', '#ffeccb'], ['#1b4f78', '#ffffff']];
const CORES = [['#7a2f1c', '#ffe9c4'], ['#0c6b3c', '#ffffff'], ['#4b1568', '#ffd84d'], ['#c8321f', '#fff3d6'], ['#f0b323', '#3b1a08'], ['#0f5f7a', '#ffffff'], ['#f4efe2', '#a02216'], ['#1a1d22', '#f0b323'], ['#0f4fa0', '#ffffff'], ['#f7a8c4', '#5a1030'], ['#f4efe2', '#12505a'], ['#e0a21a', '#1a1d22'], ['#1b6f9c', '#ffffff'], ['#23262b', '#7be36a'], ['#e2572b', '#ffffff'], ['#2b7fd0', '#fff6cf']];
let letras = null;
function placas() { // atlas dos letreiros: 2 colunas x 32 linhas
  if (letras) return letras;
  const c = document.createElement('canvas'); c.width = 1536; c.height = 3072; const g = c.getContext('2d'); g.scale(1.5, 1.5); g.textAlign = 'center'; g.textBaseline = 'middle';
  PLACAS.forEach((t, i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 64, [f, l] = i >= 32 ? CORES2[i - 32] : i >= 24 && i < 28 ? ['#0b6b45', '#ffffff'] : i === 23 ? ['#ffd21f', '#1a1d22'] : i === 18 || i === 19 || i >= 30 ? ['#101316', '#ffffff'] : i === 16 ? ['#ef4b2f', '#ffffff'] : CORES[i % 16]; g.fillStyle = f; g.fillRect(x, y, 512, 64); g.fillStyle = l; g.font = "850 43px 'Archivo Variable', sans-serif"; g.fillText(t, x + 256, y + 35, 480); });
  letras = new THREE.CanvasTexture(c); letras.colorSpace = THREE.SRGBColorSpace; letras.anisotropy = 16;
  return letras;
}
// Lâminas do gramado assado: `cor` multiplica a cor de cada lugar (média 1, de longe some) e `inc` é a inclinação. Duas cópias, uma girada, para a repetição não aparecer
export const GRAMADO = /* glsl */ `
uniform sampler2D grA,grB;
void gramado(vec2 w,float mancha,out vec3 cor,out vec2 inc){
  vec2 u=w*.5,v=vec2(.8*w.x-.6*w.y,.6*w.x+.8*w.y)*.43+.37;float k=smoothstep(.42,.58,mancha);vec4 A=mix(texture2D(grA,u),texture2D(grA,v),k);vec3 m=textureLod(grA,vec2(.5),12.).rgb;
  cor=A.rgb*A.rgb/(m*m)*.92;vec2 a=texture2D(grB,u).xy*2.-1.,b=texture2D(grB,v).xy*2.-1.;inc=-mix(a,vec2(.8*b.x+.6*b.y,-.6*b.x+.8*b.y),k);}
`;
// Folha e capim: o sol atravessa. Já vem com a sombra descontada, então o miolo da copa não acende
export const LUZ_FOLHA = /* glsl */ `
#include <lights_physical_pars_fragment>
void RE_Direct_Folha(const in IncidentLight l,const in vec3 p,const in vec3 n,const in vec3 v,const in vec3 c,const in PhysicalMaterial m,inout ReflectedLight r){
  RE_Direct_Physical(l,p,n,v,c,m,r);r.directDiffuse+=l.color*m.diffuseColor*vec3(.42,.43,.16)*(.10+.55*max(-dot(n,l.direction),0.)+1.5*pow(max(dot(-v,l.direction),0.),5.));}
#undef RE_Direct
#define RE_Direct RE_Direct_Folha
`;
export const placaUV = (n) => { const i = typeof n === 'number' ? n : PLACAS.indexOf(n); return [(i % 2) * 0.5 + 0.004, 1 - Math.floor(i / 2) / 32 - 1 / 32 + 0.001, 0.492, 1 / 32 - 0.002]; };

export function soltarObra() { ruidoTex?.dispose(); inclTex?.dispose(); letras?.dispose(); ruidoTex = inclTex = letras = null; pisos?.forEach((r) => r.dispose()); pisos = null; }

const FRAG = /* glsl */ `
varying vec3 oP,oN;varying vec2 oU;varying vec4 oM;uniform sampler2D ruido,incl,letras,asA,asB,asM,rbA,rbB;uniform vec3 olho;
#define AGUA agS
vec3 GP;vec2 gT;float gVar,F9,ESP,agS;${RELEVO}${GRAMADO}
float rd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float cx(vec2 p,vec2 c,vec2 h){vec2 d=abs(p-c)-h;return max(d.x,d.y);}
float ch(float d,float w){return 1.-smoothstep(-w,w,d);}
vec3 rz(vec2 p){return texture2D(ruido,p).rgb;}
// Quarto de mentira atrás do vidro: paredes, teto e chão em perspectiva
vec3 quarto(vec2 p,vec2 s,vec3 d,float k){
  d.xy=mix(d.xy,vec2(d.x<0.?-.004:.004,d.y<0.?-.004:.004),1.-step(.004,abs(d.xy))); // olhar reto na altura dos olhos não pode dividir por zero
  float tz=(2.6+k*2.5)/max(d.z,.05),tx=(d.x>0.?s.x-p.x:-p.x)/d.x,ty=(d.y>0.?s.y-p.y:-p.y)/d.y,t=min(tz,min(tx,ty));
  vec3 q=vec3(p,0.)+d*t,pa=mix(vec3(.62,.55,.45),vec3(.42,.52,.55),step(.5,fract(k*7.3)));
  vec3 c=t==ty?(d.y>0.?vec3(.7):vec3(.26,.16,.09)):pa;
  if(t==tz){float m=step(q.y,.9)*step(.25*s.x,q.x)*step(q.x,.8*s.x);c=mix(c,vec3(.25,.12,.1)*(.5+fract(k*13.)),m);}
  return c*exp(-q.z*.55)*.34;}
// Loja vista pela vitrine: prateleiras cheias, balcão, piso de cerâmica e luz no teto. nit some com os produtos antes de cintilarem
vec3 interior(vec2 p,vec2 s,vec3 d,float k,float nit){
  d.xy=mix(d.xy,vec2(d.x<0.?-.004:.004,d.y<0.?-.004:.004),1.-step(.004,abs(d.xy)));
  float tz=(3.+k*2.4)/max(d.z,.05),tx=(d.x>0.?s.x-p.x:-p.x)/d.x,ty=(d.y>0.?s.y-p.y:-p.y)/d.y,t=min(tz,min(tx,ty)),luz=1.;vec3 q=vec3(p,0.)+d*t,c;
  if(t==ty&&d.y>0.)c=mix(vec3(.5),vec3(4.4,4.2,3.7),step(abs(fract(q.z/1.4)-.5),.10)*step(abs(q.x/s.x-.5),.30));
  else if(t==ty){vec2 g=abs(fract(q.xz/.45)-.5);c=mix(vec3(.40,.38,.34),vec3(.24,.22,.20),step(.47,max(g.x,g.y))*nit);}
  else{float a=t==tz?q.x:q.z+9.;vec2 v=vec2(a/(.13+.10*fract(k*3.7)),(q.y-.10)/.40),i=floor(v),f=fract(v);float h=rd(i+floor(k*97.));vec3 pr=.5+.5*cos(6.2832*(h*.8+vec3(.02,.35,.62)));pr=mix(vec3(dot(pr,vec3(.33))),pr,.6)*(.22+.6*rd(i+3.));
    c=f.y<.08?vec3(.42,.40,.36):f.y<.42+.45*rd(i+7.)&&abs(f.x-.5)<.45?pr:vec3(.09,.08,.07);c=mix(vec3(.24,.21,.18),c,nit);c=mix(mix(vec3(.66,.62,.54),vec3(.45,.55,.56),step(.5,fract(k*7.3))),c,step(q.y,2.15));}
  float tb=1.5/max(d.z,.05);vec3 b=vec3(p,0.)+d*tb;if(tb<t&&b.y<1.06&&b.x>s.x*(.08+.3*fract(k*5.))&&b.x<s.x*(.58+.34*fract(k*9.))){c=b.y>.99?vec3(.62):mix(vec3(.30,.17,.09),vec3(.42,.45,.46),step(.5,fract(k*17.)));q=b;}
  return c*(.24+.42*exp(-q.z*.28));}
`;
const CORPO = /* glsl */ `
gT=vec2(0.);gVar=0.;F9=1.;ESP=0.;agS=1.;float MO=nU[0].z;GP=vec3(0.);float tp=floor(oM.x+.5);vec2 U=oU;float px=max(length(vec2(dFdx(U.x),dFdy(U.x))),length(vec2(dFdx(U.y),dFdy(U.y))))*.75+1e-4;
vec3 C=diffuseColor.rgb;float R=.85,ME=0.,AL=0.;vec3 EM=vec3(0.);vec2 GR=vec2(0.);
vec3 n1=rz(oP.xz*.031+oP.y*.05),n2=rz((abs(oN.y)>.5?oP.xz:vec2(oP.x+oP.z,oP.y))*.33);
float longe=smoothstep(.12,.7,px);
if(tp<.5){R=oM.y;ME=oM.z;EM=C*(oM.w<0.?-oM.w*nU[0].x:oM.w);C*=.93+.14*n2.r;}
else if(tp<5.5||tp>20.5&&tp<21.5){
  // ── Fachadas ──
  float sd=floor(oM.y*4.+.5)*.25,W=oM.z,H=oM.w,fh=tp>2.5&&tp<3.5?3.5:3.,cw=tp<1.5?2.9:tp<2.5?4.1:tp<3.5?1.55:tp<4.5?3.3:4.2;
  float nc=max(1.,floor(W/cw)),nf=max(1.,floor(H/fh+.25));cw=W/nc;fh=H/nf;vec2 id=floor(U/vec2(cw,fh));vec2 q=U-id*vec2(cw,fh);float k=rd(id+sd*17.),kc=rd(vec2(id.x,sd*31.));
  float chuva=rz(vec2(oP.x*.21+oP.z*.21,oP.y*.02)).g;
  C*=.62+.2*n2.r+.1*n1.r;C*=mix(1.,.72+.4*chuva,.6*smoothstep(2.5,0.,H-U.y)+.35*smoothstep(1.2,0.,U.y));
  vec2 ur=U/2.6+sd*.37;vec4 rA=texture2D(rbA,ur),rB=texture2D(rbB,ur);C*=rA.rgb*rA.rgb*1.55;vec3 Tw=normalize(cross(vec3(0.,1.,0.),oN)+vec3(1e-5,0.,0.));vec3 gRe=-(Tw*(rB.x*2.-1.)+vec3(0.,rB.y*2.-1.,0.))*.9;R=rB.b;
  C=mix(C,C*vec3(.50,.47,.42),smoothstep(.50,.72,rz(vec2(U.x*.55+sd,U.y*.035)).r*.65+n1.r*.35)*.38*smoothstep(0.,2.,U.y)); // escorrido de chuva
  vec2 hs,ce;float jan=1.;
  if(tp<1.5){hs=kc<.24?vec2(.34,.34):vec2(.78,.62);ce=vec2(cw*.5,kc<.24?1.85:1.6);}
  else if(tp<2.5){hs=vec2(cw*.5-.42,1.12);ce=vec2(cw*.5,1.16);}
  else if(tp<3.5){hs=vec2(cw*.5-.035,fh*.5-.24);ce=vec2(cw*.5,fh*.5+.1);}
  else if(tp<4.5){hs=vec2(.66,.58);ce=vec2(cw*.5,1.62);jan=step(.12,kc);}
  else if(tp<5.5){hs=vec2(cw*.5-.22,1.22);ce=vec2(cw*.5,1.42);}
  else jan=0.;
  if(tp>20.5)jan=0.;
  if(tp>4.5&&tp<5.5&&nc>2.5&&rd(id+sd*5.+9.)<.24){ // loja fechada: porta de enrolar
    jan=0.;float po=ch(cx(q,ce,hs),px),f=fract(q.y/.11),nit=1.-smoothstep(.02,.06,px);vec3 a=mix(vec3(.34,.35,.35),mix(vec3(.10,.17,.24),vec3(.28,.10,.07),step(.5,k)),step(.45,fract(k*7.)));
    a*=mix(.8,.55+.5*smoothstep(0.,.35,f)*smoothstep(1.,.8,f),nit)*(.8+.3*n2.r);a=mix(a,vec3(.16,.09,.05),smoothstep(.62,.8,n2.g*.6+n1.r*.4)*.6*smoothstep(1.2,0.,q.y));C=mix(C,a,po);R=mix(R,.5,po);ME=mix(ME,.45,po);AL=po*(sin(f*6.2832)*.006*nit-.05);gRe*=1.-po;
  }
  if(jan>.5){
    float d=cx(q,ce,hs),vid=ch(d+.05,px),mar=ch(d,px)-vid,cor=abs(q.x-ce.x)-.022;
    if(hs.x>.5&&tp<4.6)mar=max(mar,vid*ch(cor,px));
    if(tp>4.5)mar=max(mar,vid*max(ch(abs(abs(q.x-ce.x)-hs.x*.34)-.024,px),max(ch(abs(q.y-2.12)-.022,px),ch(q.y-.30,px)*.8))); // montantes e bandeira da vitrine
    vec3 V=normalize(oP-olho),Tg=normalize(cross(vec3(0.,1.,0.),oN));vec3 dd=vec3(dot(V,Tg),V.y,max(-dot(V,oN),.02));
    vec3 g=tp>4.5?interior(q,vec2(cw,fh),dd,k,1.-smoothstep(.02,.07,px)):quarto(q,vec2(cw,fh),dd,k);
    float co=k<.45?step(abs(q.x-ce.x),hs.x)*step(hs.x*(.25+k),abs(q.x-ce.x)):k<.62?step(ce.y+hs.y*(1.-k*2.),q.y):0.;
    if(tp>2.5&&tp<3.5||tp>4.5)co=0.;
    vec3 pano=mix(vec3(.62,.58,.5),vec3(.5,.36,.28),step(.5,fract(k*9.)))*(.42+.12*sin(q.x*42.));
    g=mix(g,pano,co*.85);
    if(nU[1].w>.01){ // luz acesa lá dentro: parte das casas, e toda loja aberta. Cortina acende por igual
      float ka=rd(id*1.31+sd*41.+3.),ac=tp>4.5?1.:step(ka,(tp>2.5&&tp<3.5?.34:.50)*nU[1].w);vec3 lu=tp>2.5&&tp<3.5?vec3(4.6,5.2,5.6):ka<.05?vec3(1.6,2.6,5.):mix(vec3(7.,4.6,2.3),vec3(6.,5.2,3.9),fract(ka*17.));
      EM=(tp>4.5?g*vec3(1.25,1.08,.82)*(.4+.6*nU[1].w):mix(g*lu,pano*lu*.62,co*.9)*(.55+.6*fract(ka*31.)))*ac*vid*smoothstep(0.,.5,nU[1].w);}
    vec3 fr=tp<2.6?mix(vec3(.62),vec3(.07),step(.5,fract(sd*5.))):tp<3.6?vec3(.05):tp<4.6?mix(vec3(.75),vec3(.16,.08,.04),step(.45,fract(sd*3.))):vec3(.05);
    float peit=tp<1.6||tp>3.6&&tp<4.6?ch(cx(q,ce-vec2(0.,hs.y+.05),vec2(hs.x+.1,.045)),px):0.;
    if(tp>3.6&&tp<4.6){float vz=max(ch(cx(q,ce-vec2(hs.x+.34,0.),vec2(.31,hs.y)),px),ch(cx(q,ce+vec2(hs.x+.34,0.),vec2(.31,hs.y)),px));vec3 vc=mix(vec3(.05,.16,.12),vec3(.2,.09,.04),step(.5,fract(sd*11.)));vc=mix(vc,vec3(.5),step(.8,fract(sd*23.)));C=mix(C,vc*(.65+.45*smoothstep(.2,.6,fract(q.y*14.))),vz);AL+=vz*.012;R=mix(R,.55,vz);}
    // sombra do recuo da janela
    float som=vid*max(smoothstep(.22,0.,ce.y+hs.y-q.y),smoothstep(.13,0.,hs.x-abs(q.x-ce.x))*.7);
    C*=1.-.35*ch(d-.05,.05)*(1.-vid);
    C=mix(C,C*.42,ch(cx(q,ce-vec2(0.,hs.y+.62),vec2(hs.x*.95,.56)),.2)*smoothstep(.35,.75,rz(vec2(U.x*1.7+sd,U.y*.05)).g)*.42*(tp<2.6?1.:.6));
    C=mix(C,fr,mar);C=mix(C,vec3(.6),peit);C=mix(C,g*(1.-som*.6),vid);
    R=mix(R,mix(.055,.7,co*.6),vid);R=mix(R,.45,mar);gRe*=1.-max(vid,mar);AL+=peit*.05-vid*.07+mar*.0;ME=mix(ME,.0,vid);
    C=mix(C,mix(C,g,.0),longe);
  }
  if(tp<2.6)C*=1.-.22*ch(abs(q.y-.02)-.035,px); // junta entre andares
  if(tp>3.6&&tp<4.6)C=mix(C,C*.5,ch(U.y-.45,px)*.55);
  GP=gRe;
}
else if(tp<6.5){ // telha de barro
  vec2 q=vec2(U.x/.23,U.y/.36);vec2 id=floor(q);vec2 f=fract(q);float on=abs(sin(q.x*3.14159)),k=rd(id),nit=1.-smoothstep(.03,.10,px);k=mix(.5,k,nit);
  C*=mix(.56+.24*k,.68,smoothstep(.03,.12,px));C=mix(C,vec3(.10,.085,.06),smoothstep(.45,.8,n1.r+n2.r*.35)*.75);C*=mix(1.,.45+.62*on*(.55+.45*smoothstep(0.,.3,f.y)),nit*(1.-longe));AL=(on*.05+f.y*.02)*nit*(1.-longe);R=.8;}
else if(tp<7.5){vec2 q=vec2(U.x/.4,U.y/.2);q.x+=step(1.,mod(floor(q.y),2.))*.5;vec2 f=abs(fract(q)-.5),id=floor(q);float m=max(smoothstep(.455,.485,f.x),smoothstep(.41,.47,f.y));C*=mix(.52+.4*rd(id),.72,longe);C*=1.-.18*step(.5,fract(U.y/.04))*(1.-smoothstep(.004,.02,px));C=mix(C,vec3(.27,.245,.21)*(.7+.5*n2.g),m*(1.-longe*.6));C*=.75+.4*n2.r;C=mix(C,vec3(.24,.21,.18),smoothstep(.55,.75,n1.r+n2.g*.2)*.5);AL=-m*.008*(1.-longe);R=.92;}
else if(tp<8.5){float t=U.y/.16,f=abs(fract(t)-.5);float k=rd(vec2(floor(t),floor(oM.y*4.+.5)));C*=.7+.45*k;C*=.8+.35*rz(vec2(U.x*.05,U.y*.7+k)).g;C*=1.-.75*smoothstep(.43,.49,f)*(1.-longe);AL=-smoothstep(.42,.49,f)*.01;R=.72;}
else if(tp<9.5){vec2 q=U/oM.z;vec2 f=abs(fract(q)-.5);float j=smoothstep(.5-px/oM.z-.012,.5-.004,max(f.x,f.y))*(1.-longe);C*=.5+.3*n1.r+.2*n2.r+.1*(rd(floor(q))-.5);C*=1.-.4*j;C*=1.-.18*smoothstep(.62,.8,n2.g);AL=-j*.01;GR=(texture2D(incl,oP.xz*.9).zw*2.-1.)*.12;R=.9;}
else if(tp<10.5){ // calçadão de ondas em pedra portuguesa
  float o=sin(U.x*.62+sin(U.y*1.05)*1.15);vec2 pd=U/.075;pd+=(rz(U*.4).rg-.5)*1.3;vec2 f=abs(fract(pd)-.5);float j=smoothstep(.36,.5,max(f.x,f.y))*(1.-smoothstep(.02,.08,px));
  float cl=smoothstep(-px*.9,px*.9,o*.8);C=mix(vec3(.05,.05,.054),vec3(.43,.405,.36),cl)*(.72+.42*rd(floor(pd))*(1.-longe)+.21*longe+.16*n1.r);C*=1.-.22*smoothstep(.45,.75,n1.g*.6+n2.r*.4);C*=1.-.45*j;C*=.85+.25*n1.g;AL=-j*.006;R=.72;F9=.5;}
else if(tp<11.5){C=texture2D(letras,U).rgb;R=.42;EM=C*(oM.y+nU[1].w*.85);}
else if(tp<12.5){float v=oM.y>.5?U.x/.12:U.y/.22;float f=abs(fract(v)-.5),nit=1.-smoothstep(.1,.3,fwidth(oM.y>.5?U.x/.12:U.y/.22));C*=1.-.55*smoothstep(.38,.5,f)*(1.-longe)*nit-.08*(1.-nit);AL=-smoothstep(.36,.5,f)*.02*nit;R=.5;ME=.35;C*=.88+.2*n2.r;}
else if(tp<19.5){ // ── Asfalto e pintura ──
  vec2 w=oP.xz;float h=oM.w,hk=floor(h*4.+.5)*.25,a=abs(U.x);/* hk: largura arredondada para os sorteios; a interpolada treme na última casa e viraria uma trama de pontos */vec3 g1=rz(w*.8),g2=rz(w*.0115),g3=rz(w*.07);
  // Duas cópias do grão, uma girada, trocadas por mancha: a repetição não aparece
  float tq=smoothstep(.44,.56,rz(w*.027+.6).g);vec2 w2=vec2(.8*w.x-.6*w.y,.6*w.x+.8*w.y)*.56+.31;vec4 A=mix(texture2D(asA,w*.62),texture2D(asA,w2),tq),B1=texture2D(asB,w*.62),B2=texture2D(asB,w2);
  vec2 t1=B1.xy*2.-1.,t2=B2.xy*2.-1.;t2=vec2(.8*t2.x+.6*t2.y,-.6*t2.x+.8*t2.y);gT=mix(t1,t2,tq);gVar=max(mix(B1.a,B2.a,tq)-dot(gT,gT),0.);R=mix(B1.b,B2.b,tq);
  vec4 M=texture2D(asM,w*.071);float alto=A.a;
  C=A.rgb*A.rgb*mix(vec3(1.02,1.,.97),vec3(.93,.98,1.06),g2.g);C*=.76+.66*g2.r+.42*(g3.r-.5)+.24*(g1.r-.5);
  C*=.88+.26*rz(vec2(U.x*.21,U.y*.009)).r; // riscos no sentido da rua
  // Remendo retangular da concessionária: asfalto mais novo, com borda de piche
  float ir=floor(U.y/19.),kr=rd(vec2(ir,hk*7.)),br=0.;if(tp<16.5&&kr>.52){vec2 s=vec2(.55+kr*.7,1.2+4.5*rd(vec2(ir,3.)));float d=cx(vec2(U.x,U.y-ir*19.),vec2((rd(vec2(ir,9.))-.5)*h*1.1,9.5),s)+(g1.g-.5)*.05;float n=ch(d,px);C=mix(C,C*.55,n);R=mix(R,R-.05,n);br=ch(abs(d)-.035,px)*.9;AL+=n*.004*(1.-longe);}
  // Trinca selada com piche e rede de rachaduras
  float pi=max(M.x*step(.5,fract(g2.b+g2.g*3.)+.35),br);C=mix(C,vec3(.013,.013,.014),pi*.88);R=mix(R,.52,pi*.8);gT*=1.-.75*pi;gVar*=1.-.8*pi;AL+=pi*.003*(1.-longe);
  float rac=M.y*smoothstep(.45,.62,g3.g);C*=1.-.62*rac;AL-=rac*.004*(1.-longe);
  float gas=smoothstep(.30,.46,alto*.55+g1.g*.42+M.w*.22-.10),B=0.,Y=0.;
  if(tp<16.5){float pista=tp<13.5?h*.5:tp<14.5?2.2:tp<15.5?2.:2.6;float ab=min(abs(a-pista),abs(a-pista*3.1)),tr=smoothstep(.42,.05,abs(ab-.82)); // trilho dos pneus, polido
    C*=1.-.17*tr;R-=.17*tr;gT*=1.-.35*tr;float oleo=smoothstep(.55,.1,ab)*smoothstep(.35,.75,M.w);C*=1.-.34*oleo;R-=.08*oleo;
    float dup=ch(abs(a-.16)-.055,px),l=.06;
    if(tp<13.5)Y=h>6.?dup:ch(a-.055,px)*step(fract(U.y/6.),.5);
    else if(tp<14.5){Y=dup;B=ch(abs(a-4.2)-l,px)*step(fract(U.y/8.),.5);B=max(B,ch(abs(a-h+.35)-l,px));}
    else if(tp<15.5){Y=dup;B=max(ch(abs(a-3.7)-l,px)*step(fract(U.y/12.),.36),ch(abs(a-7.3)-.075,px));float ol=ch(length(vec2(a-7.3,mod(U.y,12.)-6.))-.09,px);EM+=vec3(1.,.6,.1)*ol*.25;}
    else{Y=ch(abs(a-.13)-.05,px);B=ch(abs(a-h+.42)-l,px);}
    gas*=1.-.45*tr;
  }else if(tp<17.5){}
  else if(tp<18.5){B=step(fract(U.x/.95),.5)*ch(abs(U.y)-1.5,px);gas*=.82+.3*g1.r;}
  else{B=step(.5,fract((floor(U.x/.9)+floor(U.y/.9))*.5+.25))*1.;}
  float ti=max(B,Y)*gas;vec3 tc=mix(vec3(.56,.55,.51),vec3(.62,.35,.045),step(B,Y))*(.74+.36*g1.r)*(1.-.35*M.w);
  C=mix(C,tc,ti*.94);R=mix(R,.50,ti);gT*=1.-.45*ti;gVar*=1.-.4*ti;AL+=ti*.0018*(1.-longe);
  if(tp<16.5){float bo=h-a; // da borda para dentro
    if(tp<14.5&&h<50.){ // sarjeta de cimento, tampa de ferro e boca de lobo
      float sa=ch(bo-.36,px);vec3 cs=vec3(.27,.255,.23)*(.62+.5*g3.r+.3*(g1.r-.5));cs*=1.-.55*smoothstep(.016+px,.004,abs(fract(U.y/1.2)-.5)*1.2)*(1.-longe);C=mix(C,cs,sa);R=mix(R,.86,sa);AL-=smoothstep(.36,.12,bo)*.012*(1.-longe);
      float ib=floor(U.y/37.);vec2 q=vec2(bo-.19,U.y-ib*37.-18.);float gr=ch(cx(q,vec2(0.),vec2(.16,.48)),px)*step(.35,rd(vec2(ib,hk+sign(U.x))));C=mix(C,mix(vec3(.004),vec3(.085,.07,.06),step(.42,fract(q.y/.075))),gr);ME=mix(ME,.4,gr);R=mix(R,.6,gr);
      float it=floor(U.y/43.);vec2 z=vec2(U.x-(rd(vec2(it,2.))-.5)*h*.9,U.y-it*43.-21.);float rt=length(z),fe=ch(rt-.31,px)*step(.3,rd(vec2(it,hk)));vec2 o=abs(fract(z/.055)-.5);float xa=smoothstep(.2,.3,max(o.x,o.y))*(1.-longe);
      C=mix(C,C*.5,ch(rt-.42,.02)*step(.3,rd(vec2(it,hk)))*(1.-fe));C=mix(C,mix(vec3(.12,.105,.095),vec3(.05,.042,.036),xa)*(.7+.6*g1.g),fe);C=mix(C,vec3(.01),fe*ch(abs(rt-.285)-.006,px));ME=mix(ME,.75,fe);R=mix(R,.40+.2*xa,fe);gT*=1.-fe;gVar*=1.-fe;AL=mix(AL,-xa*.004,fe);}
    // Areia e poeira que o vento junta na beira
    float mo=smoothstep(1.5+g3.g*2.2,.0,bo)*smoothstep(.40,.72,M.w*.55+g1.r*.3+alto*-.25+.22+g3.r*.12);vec3 ar=tp>13.5&&tp<14.5?vec3(.42,.35,.25):vec3(.27,.225,.165);C=mix(C,ar*(.7+.5*g1.b),mo*.72);R=mix(R,.97,mo);gT*=1.-.4*mo;
  }
  // Baixada que guardou água: escurece em volta e no fundo vira espelho
  float po=M.z*.62+g3.r*.38+(tp<16.5&&tp<14.5?smoothstep(1.3,.2,h-a)*.10:0.)-(alto-.5)*.16-.79+MO*.15,um=smoothstep(-.11,.0,po),fp=fwidth(po)*.7+1e-4,ag=smoothstep(-fp,fp,po);
  C*=1.-.52*um;R=mix(R,.60,um*.8);gT*=step(ag,.5);gVar*=step(ag,.5);C*=1.-.45*ag;R=ag>.5?.045:R;if(MO>.5){float fi=1.-ag;C*=1.-.40*fi*(1.-um*.6);R=mix(R,.21+.16*smoothstep(.45,.75,alto)+.10*g3.r,fi*.92);gT*=1.-.62*fi;gVar*=1.-.85*fi;ESP=max(ag,.50*fi*(1.-ME));}agS=1.-ag*mix(.94,.5,nU[2].x);/* brilho no meio do caminho pegaria o sol inteiro e viraria um fio branco */ME*=1.-ag;AL*=1.-um;
  gT+=(rz(w*.052).rg-.5)*.035*(1.-ag); // a pista nunca é um plano perfeito
  R=clamp(sqrt(R*R+min(gVar*.7,.16)),.04,1.);
}
else if(tp<20.5){float f=rz(vec2(U.x*1.9,U.y*.10)).b*.6+rz(vec2(U.x*.7,U.y*.06)).g*.6;C*=.45+.95*f;C*=.62+.38*fract(U.y/.55);AL=f*.03;R=.95;}
else if(tp<22.5){float g=rz(oP.xz*2.1).b,h=rz(oP.xz*.5).g;C*=.42+.45*n1.r+(.45*g+.3*h)*(1.-longe)+.12*n2.g;C=mix(C,vec3(.23,.15,.08)*(.7+.5*h),smoothstep(.56,.7,n1.r*.7+n2.r*.35)*.75);R=.9;F9=.25;vec3 gc;vec2 gi;gramado(oP.xz,n1.g*.5+n2.g*.5,gc,gi);C*=gc*1.15;GR=gi*.75;}
else{float nit=1.-smoothstep(.012,.045,px),f=sin(U.x*42.),ip=floor(U.x/1.05),il=floor(U.y/3.1),em=ch(abs(fract(U.x/1.05)-.5)*-1.05+.505,px)+ch(fract(U.y/3.1)*3.1-.03,px);C*=.8+.2*f*nit;C*=(.80+.20*n2.g)*(.90+.14*rd(vec2(ip,il)));C*=1.-.35*clamp(em,0.,1.);
  float fe=smoothstep(.55,.85,rz(vec2(U.x*.8,U.y*.03)).g*.62+n1.r*.38)*smoothstep(2.6,.0,3.1-fract(U.y/3.1)*3.1);C=mix(C,vec3(.23,.115,.06),fe*.5);AL=f*.012*nit;R=.58+.2*fe;ME=.25*(1.-fe);} // zinco: a onda some antes de cintilar
if(MO>.5&&oN.y>.7&&ESP==0.&&tp>8.5&&tp<10.5){C*=.66;AL*=.45;R=min(R,.40+.22*n2.g);F9=1.;ESP=.34;} // calçada molhada
diffuseColor.rgb=C;
`;

export function materialObra(extra = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...extra });
  const u = (m.userData.u = { ruido: { value: ruido() }, incl: { value: inclinacao() }, letras: { value: placas() }, olho: { value: new THREE.Vector3() } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, PISO);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mt;attribute vec2 um;varying vec3 oP,oN;varying vec2 oU;varying vec4 oM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n oU=um;oM=mt;oP=(modelMatrix*vec4(position,1.)).xyz;oN=normalize(mat3(modelMatrix)*normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + CORPO)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(R,.04,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=ME;')
      .replace('#include <normal_fragment_maps>', `{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float de=dot(sx,r1);vec2 hh=vec2(dFdx(AL),dFdy(AL));vec3 gr=sign(de)*(hh.x*r1+hh.y*r2);normal=normalize((abs(de)+1e-7)*normal-gr*clamp(1.2-longe,0.,1.));normal=normalize(normal+(viewMatrix*vec4(gT.x,0.,gT.y,0.)).xyz);normal=relevo(normal,vec3(GR.x,0.,GR.y)+GP);}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90=F9;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=EM;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=1.+.45*ESP;'); // o alfa diz a molhado.js onde há espelho d\'água
  };
  m.customProgramCacheKey = () => 'obra';
  return m;
}

// Monta peças simples e junta tudo por pedaço do mapa
const cor = new THREE.Color();
// Põe no fim as faces finas demais para serem vistas de longe (menos de um pixel): world.update corta por distância
function porTamanho(a) {
  const G = [[], [], []], p = a.p, q = (i, j) => Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]);
  for (let k = 0; k < a.i.length; k += 3) { const [x, y, z] = [a.i[k], a.i[k + 1], a.i[k + 2]], A = q(x, y), B = q(y, z), C = q(z, x), s = (A + B + C) / 2, fina = (2 * Math.sqrt(Math.max(0, s * (s - A) * (s - B) * (s - C)))) / Math.max(A, B, C, 1e-6); G[fina > 0.4 ? 0 : fina > 0.13 ? 1 : 2].push(x, y, z); }
  return { i: G[0].concat(G[1], G[2]), n: [G[0].length, G[0].length + G[1].length, a.i.length] };
}
// Caixas grandes e maciças, para saber o que fica escondido atrás delas (ver optimization/tapado.js): centro, meias medidas, giro, base e topo
export const MACICOS = [];
export class Obra {
  constructor(celula = 170) { this.celula = celula; this.partes = new Map(); this.base(0, 0, 0, 0); }
  base(x, y, z, ry = 0) { this.ry = ry; this.b = [x, y, z, Math.sin(ry), Math.cos(ry)]; const k = Math.floor(x / this.celula) * 1000 + Math.floor(z / this.celula); let p = this.partes.get(k); if (!p) this.partes.set(k, (p = { p: [], n: [], c: [], m: [], u: [], i: [] })); this.a = p; return this; }
  mundo(x, z) { const [bx, , bz, s, c] = this.b; return [bx + x * c + z * s, bz - x * s + z * c]; }
  // Face com 3 ou 4 cantos em sentido anti-horário
  face(pts, uvs, c, mt) {
    const a = this.a, [bx, by, bz, s, co] = this.b, [p, q, r] = pts, e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], f = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = a.p.length / 3; cor.set(c);
    pts.forEach((v, i) => { a.p.push(bx + v[0] * co + v[2] * s, by + v[1], bz - v[0] * s + v[2] * co); a.n.push(nx * co + nz * s, ny, -nx * s + nz * co); a.c.push(cor.r, cor.g, cor.b); a.m.push(...mt); a.u.push(...uvs[i]); });
    a.i.push(k, k + 1, k + 2); if (pts.length === 4) a.i.push(k, k + 2, k + 3);
  }
  // Caixa apoiada em y. `lado` = tipo das laterais, `cima` = tipo do topo
  caixa(x, y, z, w, h, d, { cor: c = '#fff', lado = T.liso, cima = T.liso, corCima = c, r = 0.8, m = 0, e = 0, seed = 1, fundo = false, frente, faces = 'fbedt', ry = 0, piso = 1 } = {}) {
    if (Math.max(w, d) >= 6 && h >= 2.2 && 'fbed'.split('').every((f) => faces.includes(f))) { const [mx, mz] = this.mundo(x, z), g = this.ry + ry; MACICOS.push({ x: mx, z: mz, hw: w / 2, hd: d / 2, s: Math.sin(g), c: Math.cos(g), y0: this.b[1] + y, y1: this.b[1] + y + h }); }
    const X = w / 2, Z = d / 2, s = Math.sin(ry), co = Math.cos(ry), P = (a, b, g) => [x + a * co + g * s, y + b, z - a * s + g * co];
    const par = (t, a, b) => (t === T.liso ? [0, r, m, e] : t === T.calcada ? [t, seed, piso, 0] : t === T.portao ? [t, seed, 0, 0] : [t, seed, a, b]);
    const L = (k, a, b, g, i, la) => { if (!faces.includes(k)) return; const t = k === 'f' && frente !== undefined ? frente : lado; this.face([a, b, g, i], [[0, 0], [la, 0], [la, h], [0, h]], c, par(t, la, h)); };
    L('f', P(-X, 0, Z), P(X, 0, Z), P(X, h, Z), P(-X, h, Z), w); L('b', P(X, 0, -Z), P(-X, 0, -Z), P(-X, h, -Z), P(X, h, -Z), w);
    L('d', P(X, 0, Z), P(X, 0, -Z), P(X, h, -Z), P(X, h, Z), d); L('e', P(-X, 0, -Z), P(-X, 0, Z), P(-X, h, Z), P(-X, h, -Z), d);
    if (faces.includes('t')) this.face([P(-X, h, Z), P(X, h, Z), P(X, h, -Z), P(-X, h, -Z)], [[0, 0], [w, 0], [w, d], [0, d]], corCima, par(cima, w, d));
    if (fundo) this.face([P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z)], [[0, 0], [w, 0], [w, d], [0, d]], c, par(T.liso, w, d));
  }
  // Tubo ou cone de seção redonda; `eixo` y
  tubo(x, y, z, r0, r1, h, { cor: c = '#888', n = 8, tipo = T.liso, r = 0.6, m = 0, e = 0, tampa = true, seed = 1 } = {}) {
    const a = this.a, [bx, by, bz, s, co] = this.b, k = a.p.length / 3, inc = (r0 - r1) / (h || 1), l = Math.hypot(1, inc); cor.set(c); const mt = tipo === T.liso ? [0, r, m, e] : [tipo, seed, 1, 1];
    const v = (px, py, pz, nx, ny, nz, u, w) => { a.p.push(bx + px * co + pz * s, by + py, bz - px * s + pz * co); a.n.push(nx * co + nz * s, ny, -nx * s + nz * co); a.c.push(cor.r, cor.g, cor.b); a.m.push(...mt); a.u.push(u, w); };
    for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, sx = Math.sin(t), cz = Math.cos(t); v(x + sx * r0, y, z + cz * r0, sx / l, inc / l, cz / l, t * Math.max(r0, r1), 0); v(x + sx * r1, y + h, z + cz * r1, sx / l, inc / l, cz / l, t * Math.max(r0, r1), Math.hypot(h, r0 - r1)); }
    for (let i = 0; i < n; i++) { const q = k + i * 2; a.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    if (tampa && r1 > 0) { const q = a.p.length / 3; v(x, y + h, z, 0, 1, 0, 0, 0); for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2; v(x + Math.sin(t) * r1, y + h, z + Math.cos(t) * r1, 0, 1, 0, 0, 0); } for (let i = 0; i < n; i++) a.i.push(q, q + 1 + i, q + 2 + i); }
  }
  letreiro(x, y, z, w, h, nome, luz = 0.05, ry = 0) { const [u, v, a, b] = placaUV(nome), s = Math.sin(ry), c = Math.cos(ry), P = (px, py) => [x + px * c, py + y, z - px * s]; this.face([P(-w / 2, 0), P(w / 2, 0), P(w / 2, h), P(-w / 2, h)], [[u, v], [u + a, v], [u + a, v + b], [u, v + b]], '#fff', [T.letreiro, luz, 0, 0]); }
  // Telhado de quatro águas (ou duas, com oitao) com beiral
  telhado(x, y, z, w, d, h, { beiral = 0.6, oitao = false, cor: c = '#b4532f', parede = '#eee' } = {}) {
    const giro = d > w, W = (giro ? d : w) / 2, D = (giro ? w : d) / 2, X = W + beiral, Z = D + beiral, topo = h * (Z / D), cu = oitao ? X : Math.max(0.1, X - Z), y0 = y - h * (beiral / D), P = (a, b, g) => (giro ? [x + g, b, z - a] : [x + a, b, z + g]), sl = Math.hypot(Z, topo), mt = [T.telha, 1, 0, 0], f = 0.09;
    for (const s of [1, -1]) { this.face([P(-X * s, y0, Z * s), P(X * s, y0, Z * s), P(cu * s, y0 + topo, 0), P(-cu * s, y0 + topo, 0)], [[-X, 0], [X, 0], [cu, sl], [-cu, sl]], c, mt); this.face([P(X * s, y0 - f, Z * s), P(X * s, y0, Z * s), P(-X * s, y0, Z * s), P(-X * s, y0 - f, Z * s)].reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], '#6b4a34', [0, 0.8, 0, 0]);
      if (!oitao) this.face([P(X * s, y0, Z * s), P(X * s, y0, -Z * s), P(cu * s, y0 + topo, 0)], [[-Z, 0], [Z, 0], [0, sl]], c, mt);
      else this.face([P(W * s, y, D * s), P(W * s, y, -D * s), P(W * s, y + h, 0)], [[0, 0], [D * 2, 0], [D, h]], parede, [T.parede, 1, D * 2, 30]); }
    this.face([P(-X, y0 - f, -Z), P(X, y0 - f, -Z), P(X, y0 - f, Z), P(-X, y0 - f, Z)], [[0, 0], [1, 0], [1, 1], [0, 1]], '#d8cfc0', [0, 0.9, 0, 0]);
    this.tuboEntre(P(-cu, y0 + topo + 0.02, 0), P(cu, y0 + topo + 0.02, 0), 0.09, { cor: '#8f4024', n: 6 });
  }
  tuboEntre(a, b, r, { cor: c = '#555', n = 6, r1 = r, rg = 0.6, m = 0 } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, w = d.map((v) => v / L), up = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], u0 = cr(up, w), l = Math.hypot(...u0), u = u0.map((v) => v / l), v = cr(w, u), A = this.a, [bx, by, bz, s, co] = this.b, k = A.p.length / 3; cor.set(c);
    for (let i = 0; i <= n; i++) { const t = (i / n) * 6.28319, ct = Math.cos(t), st = Math.sin(t), nn = [0, 1, 2].map((j) => u[j] * ct + v[j] * st); for (const [o, rr] of [[a, r], [b, r1]]) { const px = o[0] + nn[0] * rr, py = o[1] + nn[1] * rr, pz = o[2] + nn[2] * rr; A.p.push(bx + px * co + pz * s, by + py, bz - px * s + pz * co); A.n.push(nn[0] * co + nn[2] * s, nn[1], -nn[0] * s + nn[2] * co); A.c.push(cor.r, cor.g, cor.b); A.m.push(0, rg, m, 0); A.u.push(0, 0); } }
    for (let i = 0; i < n; i++) { const q = k + i * 2; A.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  malhas(mat, { sombra = true, ordem = 0, pre = false, corta = null } = {}) {
    const out = [];
    for (const a of this.partes.values()) {
      if (!a.i.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(a.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(a.c, 3)); g.setAttribute('mt', new THREE.Float32BufferAttribute(a.m, 4)); g.setAttribute('um', new THREE.Float32BufferAttribute(a.u, 2)); if (corta) { const t = porTamanho(a); g.setIndex(t.i); corta.push({ g, n: t.n }); } else g.setIndex(a.i);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = sombra; m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = ordem; m.onBeforeRender = (r, s, cam) => mat.userData.u.olho.value.setFromMatrixPosition(cam.matrixWorld); out.push(m);
      if (pre) { const q = new THREE.Mesh(g, PROFUNDIDADE); q.matrixAutoUpdate = false; q.renderOrder = -10; out.push(q); }
    }
    return out;
  }
}
