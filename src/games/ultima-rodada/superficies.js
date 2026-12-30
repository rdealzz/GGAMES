import * as THREE from 'three';
import { RECEITA, RUIDO, aqueceReceitas, assa, assaReceita, filtra } from '../../shared/receitas.js';
import { comRebate } from './rebate.js';
import { letra } from './letreiros.js';

// Superfícies do cenário. A textura (shared/receitas.js) é colocada pela posição no mundo, em metros, e por cima vêm as camadas do lugar:
// reboco que descasca até o tijolo, água escorrida, respingo do chão, ferrugem e poça.
const QUAL = { value: 1 }; // menos camadas por ponto em placa fraca: 0 = mínimo, 0,5 = médio, 1 = tudo
export const capricho = (nivel) => {
  QUAL.value = nivel > 2 ? 1 : nivel > 1 ? 0.5 : 0; if (!banco) return;
  const a = nivel > 3 ? 8 : nivel > 1 ? 4 : 2, l = Object.values(banco.R), k = a * 100 + l.length; if (banco.filtro === k) return;
  banco.filtro = k; for (const r of l) for (const t of r.textures) filtra(banco.renderer, t, a);
};
let banco = null; // { renderer, lado, receitas prontas, ruído }
/** Liga o banco de texturas à placa atual. Fazer isso antes de montar o mapa */
export function abreSuperficies(renderer, lado = 1024) {
  if (banco?.renderer === renderer && banco.lado === lado) return;
  soltaSuperficies(); banco = { renderer, lado, R: {}, M: {} };
  banco.ru = assa(renderer, 512, RUIDO + `layout(location=0) out vec4 o;void main(){o=vec4(fb(u,4.,1.,5),fb(u,8.,11.,5),fb(u,16.,21.,5),fb(u,vec2(5.),31.,2));o=clamp((o-.5)*1.55+.5,0.,1.);}`); filtra(renderer, banco.ru.texture, 2); // mancha grande e lisa: não precisa de mais
}
export function soltaSuperficies() { if (!banco) return; banco.ru.dispose(); for (const r of Object.values(banco.R)) r.dispose(); for (const m of Object.values(banco.M)) { m.map?.dispose(); m.dispose(); } banco = null; }
/** Deixa prontos, de uma vez, os shaders das texturas que um mapa usa. Chamar antes de montar o mapa */
const USA = { porto: ['concreto', 'reboco', 'tijolo', 'metal', 'chapa', 'madeira'], vila: ['pedra', 'cantaria', 'reboco', 'tijolo', 'madeira', 'metal', 'telha', 'brita'], estacao: ['concreto', 'brita', 'madeira', 'metal', 'tijolo', 'chapa'], quarentena: ['concreto', 'tijolo', 'chapa', 'metal', 'madeira', 'reboco', 'cantaria'] };
export const aqueceSuperficies = (renderer, lado, mapa) => { const f = (USA[mapa] || []).filter((n) => !banco || banco.renderer !== renderer || banco.lado !== lado || !banco.R[n]); return f.length ? aqueceReceitas(renderer, lado, f) : null; };
const receita = (n) => (banco.R[n] ??= assaReceita(banco.renderer, banco.lado, n));

// ── Camadas do lugar ──
// aux: x = altura do topo da parede, y = semente do prédio, z = 1 deita o desenho, w = força do desgaste
const VERT = '#include <common>\nattribute vec4 aux;varying vec3 vW,vWN;varying vec4 vX;';
const TOPO = /* glsl */ `
varying vec3 vW,vWN;varying vec4 vX;uniform sampler2D ta,tb,ta2,tb2,ru;uniform float esc,esc2,molha,lajeP,qual;float gR,gM,gO;vec3 gN;vec2 gH;
float sm(float a,float b,float x){return smoothstep(a,b,x);}
void duas(sampler2D a,sampler2D b,vec2 q,float k,out vec4 A,out vec4 B){if(qual<.75){A=texture(a,q*k);B=texture(b,q*k);return;}float s=sm(.42,.58,texture(ru,q*.09).a);vec2 p=q*k,r=q*k*.77+vec2(.37,.61);A=mix(texture(a,p),texture(a,r),s);B=mix(texture(b,p),texture(b,r),s);}
// Profundidade de verdade: o olhar desce pela altura da textura até bater, e a junta do tijolo some atrás da quina dele. pr = fundura em metros
vec2 fundo(vec2 q,vec3 N,vec3 T,vec3 Bt,float k,float pr){float D=length(cameraPosition-vW);if(qual<.75||D>13.)return q;vec3 V=(vW-cameraPosition)/D;float vn=-dot(V,N);if(vn<.08)return q;
  vec2 d=vec2(dot(V,T),dot(V,Bt))/max(vn,.22)*pr*sm(13.,6.,D),gx=dFdx(q)*k,gy=dFdy(q)*k;const float n=10.;float a=1.,b=1.,h=0.,h0=0.;vec2 p=q;
  for(int i=0;i<10;i++){h0=h;b=a;h=textureGrad(ta,p*k,gx,gy).a;h=clamp((h-ALT.x)*ALT.y,0.,1.);if(h>=a)break;a-=1./n;p+=d/n;}
  float u=clamp((b-h0)/max((b-h0)+(h-a),1e-4),0.,1.);if(a>=1.)return q;return p-d/n*(1.-u);}
vec3 relevo(vec3 N,float H){vec3 sx=dFdx(vW),sy=dFdy(vW),r1=cross(sy,N),r2=cross(N,sx);float d=dot(sx,r1);vec3 g=sign(d)*(dFdx(H)*r1+dFdy(H)*r2);vec3 r=max(abs(d),1e-9)*N-g;float l=dot(r,r);return l>1e-24&&l<1e30?r/sqrt(l):N;} // de quina a conta pode não ter direção: vale a da parede
`;
const CAMADA = {
  reboco: `duas(ta,tb,q,esc,A,B);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.13+sem),n2=texture(ru,q*.55+sem*2.);float d=n1.r*.52+n2.g*.33+texture(ru,q*2.3).b*.15+(texture(ru,q*7.1).g-.5)*.014,lim=.765-des*(.10+.13*exp(-alt*1.5)+.07*exp(-max(topo,0.)*2.2));
    float wd=min(fwidth(d)*.8,.05),ci=sm(lim-.032-wd,lim-.020+wd,d),m=sm(lim-.002-wd,lim+.012+wd,d);C*=.90+.22*n1.g;C=mix(C,mix(vec3(dot(C,vec3(.33))),C,.72)*1.14,sm(.45,.75,n2.r)*.4);
    if(qual>.25&&abs(d-lim+.01)<.04+wd){const float e=.012;vec2 X=q+vec2(e,0.),Y=q+vec2(0.,e);float dx=texture(ru,X*.13+sem).r*.52+texture(ru,X*.55+sem*2.).g*.33+texture(ru,X*2.3).b*.15-n1.r*.52-n2.g*.33-texture(ru,q*2.3).b*.15,dy=texture(ru,Y*.13+sem).r*.52+texture(ru,Y*.55+sem*2.).g*.33+texture(ru,Y*2.3).b*.15-n1.r*.52-n2.g*.33-texture(ru,q*2.3).b*.15;
      float u1=clamp((d-lim+.032+wd)/(.012+2.*wd),0.,1.),u2=clamp((d-lim+.002+wd)/(.014+2.*wd),0.,1.);gH=-(6.*u1*(1.-u1)/(.012+2.*wd)*.003+6.*u2*(1.-u2)/(.014+2.*wd)*.009)*vec2(dx,dy)/e;gH*=min(1.,1.3/max(length(gH),1e-4));} // degrau da casca pela conta, sem o quadriculado de dFdx
    C=mix(C,vec3(.33,.31,.28)*(.75+.5*n2.b),ci);if(m>0.){vec4 a2=texture(ta2,q*esc2),b2=texture(tb2,q*esc2);C=mix(C,a2.rgb*a2.rgb*.92,m);B=mix(B,b2,m);}`,
  tijolo: `A=texture(ta,q*esc);B=texture(tb,q*esc);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.17+sem),n2=texture(ru,q*.7+sem);C*=.72+.55*n1.r;C=mix(C,vec3(.42,.40,.37),sm(.62,.82,n1.g*.6+n2.r*.4)*.42);C*=1.-.35*sm(1.6,.0,topo)*n1.b;`,
  concreto: `duas(ta,tb,q,esc,A,B);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.10+sem),n2=texture(ru,q*.6+sem);C*=.76+.46*n1.r;`,
  laje: `duas(ta,tb,q,esc,A,B);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.047),n2=texture(ru,q*.31);vec2 g=q/lajeP,id=floor(g),f=(.5-abs(fract(g)-.5))*lajeP;float rnd=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5),jt=min(f.x,f.y)-.006-.010*sm(.55,.8,n2.b)*n2.g;
    C*=(.80+.28*rnd)*(.70+.55*n1.r);float wq=max(fwidth(q.x),fwidth(q.y)),ju=sm(.006+wq*1.2,-wq*.4,jt)*min(1.,.016/(.010+wq));C=mix(C,vec3(.045,.042,.036),ju*.85);C*=1.-.22*sm(.16,.0,jt)*n2.r;H=-ju*.012*sm(.012,.004,wq);
    float ol=sm(.66,.82,texture(ru,q*.19+.4).g*.7+n2.r*.3);C*=1.-.62*ol;B.z-=ol*.22;C=mix(C,C*1.22+.012,sm(.52,.7,n2.g)*.35);`,
  asfalto: `duas(ta,tb,q,esc,A,B);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.043),n2=texture(ru,q*.27);C*=.72+.6*n1.r;C=mix(C,C*1.5+.012,sm(.5,.75,n2.g)*.4);float ol=sm(.70,.82,texture(ru,q*.21+.7).g);C*=1.-.5*ol;B.z-=ol*.2;`,
  pedra: `A=texture(ta,q*esc);B=texture(tb,q*esc);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.061),n2=texture(ru,q*.33);C*=.70+.62*n1.r;C=mix(C,vec3(.20,.165,.12)*(.6+.8*n2.b),sm(.56,.80,n1.g*.6+n2.r*.4+(.5-A.a)*.5)*.6);B.z-=.10*sm(.55,.75,n2.g);`,
  cantaria: `duas(ta,tb,q,esc,A,B);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.23+sem),n2=texture(ru,q*1.1+sem);C*=.78+.4*n1.r;C*=1.-.35*sm(.55,.8,n2.g)*n1.b;`,
  chapa: `A=texture(ta,q*esc);B=texture(tb,q*esc);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.15+sem),n2=texture(ru,vec2(q.x*1.7,q.y*.35)+sem);float d=n1.r*.55+n2.g*.45,fe=sm(.80-des*.12-.15*exp(-alt*2.2)*des-.07*exp(-max(topo,0.)*1.6)*des,.90-des*.12,d);C*=.82+.34*n1.g;C=mix(C,mix(vec3(.085,.034,.018),vec3(.20,.085,.040),n2.b),fe);B.z=mix(B.z,.92,fe);H=-fe*.001;gM=.30*(1.-fe);C=mix(C,C*vec3(.62,.46,.36),sm(.5,.78,n2.r)*exp(-max(topo,0.)*.55)*.55*des);`,
  metal: `duas(ta,tb,q,esc,A,B);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.9+sem),n2=texture(ru,q*3.3+sem);float d=n1.r*.5+n2.g*.5,fe=sm(.80-des*.14,.83-des*.14,d);C=mix(C,mix(vec3(.085,.034,.018),vec3(.19,.08,.038),n2.b),fe);C*=.84+.3*n1.g;B.z=mix(B.z,.9,fe);H=-fe*.0008;gM=.25*(1.-fe);`,
  madeira: `A=texture(ta,q*esc);B=texture(tb,q*esc);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.35+sem),n2=texture(ru,q*1.4+sem);C*=.74+.5*n1.r;C=mix(C,vec3(dot(C,vec3(.33)))*1.15,sm(.5,.8,n1.g)*.55*des);C*=1.-.3*sm(.55,.8,n2.g);`,
  telha: `A=texture(ta,q*esc);B=texture(tb,q*esc);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.12+sem);C*=.65+.7*n1.r;`,
  brita: `duas(ta,tb,q,esc,A,B);C=A.rgb*A.rgb*V;vec4 n1=texture(ru,q*.09);C*=.65+.7*n1.r;`,
};
// Versão leve (shared/leve.js): cor, relevo da textura e uma mancha grande. O que se reconhece de longe fica no mesmo lugar: reboco caído, ferrugem, junta da laje
const CAMADA_LEVE = {
  reboco: `vec4 n1=texture(ru,q*.13+sem),n2=texture(ru,q*.55+sem*2.);float d=n1.r*.52+n2.g*.33+.075,lim=.765-des*(.10+.13*exp(-alt*1.5)),ci=sm(lim-.032,lim-.016,d);C*=.90+.22*n1.g;C=mix(C,vec3(.33,.31,.28)*(.75+.5*n2.b),ci);if(d>lim){vec4 a2=texture(ta2,q*esc2);C=a2.rgb*a2.rgb*.92;}`,
  tijolo: `vec4 n1=texture(ru,q*.17+sem);C*=.72+.55*n1.r;C=mix(C,vec3(.42,.40,.37),sm(.62,.82,n1.g)*.35);`,
  concreto: `C*=.76+.46*texture(ru,q*.10+sem).r;`,
  laje: `vec4 n1=texture(ru,q*.047);vec2 g=q/lajeP,id=floor(g),f=(.5-abs(fract(g)-.5))*lajeP;C*=(.80+.28*fract(sin(dot(id,vec2(12.98,78.23)))*43758.5))*(.70+.55*n1.r);float wq=max(fwidth(q.x),fwidth(q.y));C=mix(C,vec3(.045,.042,.036),.85*sm(.010+wq*1.2,.003-wq*.4,min(f.x,f.y))*min(1.,.016/(.010+wq)));`,
  asfalto: `vec4 n1=texture(ru,q*.043);C*=.72+.6*n1.r;C*=1.-.35*sm(.66,.8,n1.g);`,
  pedra: `vec4 n1=texture(ru,q*.061);C*=.70+.62*n1.r;C=mix(C,vec3(.20,.165,.12)*1.05,sm(.56,.80,n1.g*.8+(.5-A.a)*.5+.1)*.5);`,
  cantaria: `C*=.72+.4*texture(ru,q*.23+sem).r;`,
  chapa: `vec4 n1=texture(ru,q*.15+sem),n2=texture(ru,vec2(q.x*1.7,q.y*.35)+sem);float fe=sm(.80-des*.12-.15*exp(-alt*2.2)*des,.90-des*.12,n1.r*.55+n2.g*.45);C*=.82+.34*n1.g;C=mix(C,mix(vec3(.085,.034,.018),vec3(.20,.085,.040),n2.b),fe);B.z=mix(B.z,.92,fe);gM=.30*(1.-fe);`,
  metal: `vec4 n1=texture(ru,q*.9+sem);float fe=sm(.80-des*.14,.84-des*.14,n1.r*.5+texture(ru,q*3.3+sem).g*.5);C=mix(C,vec3(.14,.057,.028),fe);C*=.84+.3*n1.g;B.z=mix(B.z,.9,fe);gM=.25*(1.-fe);`,
  madeira: `vec4 n1=texture(ru,q*.35+sem);C*=.70+.5*n1.r;C=mix(C,vec3(dot(C,vec3(.33)))*1.15,sm(.5,.8,n1.g)*.55*des);`,
  telha: `C*=.65+.7*texture(ru,q*.12+sem).r;`,
  brita: `C*=.65+.7*texture(ru,q*.09).r;`,
};
// Faixa de altura usada em cada textura (canal A vai de -3 a 3 cm) e fundura desenhada
const FUNDO = { tijolo: [0.30, 4.2, 0.014], pedra: [0.28, 2.7, 0.026], brita: [0.42, 2.2, 0.03] };
const PISO = { laje: 1, asfalto: 1, pedra: 1, brita: 1 }, DE = { laje: 'concreto' };
function superficie(n, { molha = 0, laje = 4 } = {}) {
  const base = DE[n] || n, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), t = receita(base).textures, b = n === 'reboco' ? receita('tijolo').textures : t;
  const U = { ta: { value: t[0] }, tb: { value: t[1] }, ta2: { value: b[0] }, tb2: { value: b[1] }, ru: { value: banco.ru.texture }, esc: { value: 1 / RECEITA[base][0] }, esc2: { value: 1 / RECEITA.tijolo[0] }, molha: { value: molha }, lajeP: { value: laje }, qual: QUAL };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;vX=aux;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + `const vec2 ALT=vec2(${(FUNDO[n] || [0, 1])[0].toFixed(2)},${(FUNDO[n] || [0, 1])[1].toFixed(2)});` + TOPO).replace('#include <color_fragment>', `{
      vec3 N=normalize(vWN),a=abs(N),T,Bt;vec2 q;if(a.y>.62){q=vW.xz;T=vec3(1,0,0);Bt=vec3(0,0,1);}else if(a.x>a.z){q=vW.zy;T=vec3(0,0,1);Bt=vec3(0,1,0);}else{q=vW.xy;T=vec3(1,0,0);Bt=vec3(0,1,0);}
      if(vX.z>.5){q=q.yx;vec3 t=T;T=Bt;Bt=t;} vec4 A,B;vec3 C,V=vColor.rgb;float H=0.,alt=clamp(vW.y,-1.,90.),topo=vX.x-vW.y,sem=vX.y,des=vX.w;gM=0.;gO=1.;gH=vec2(0.);
      #ifdef LEVE
      A=texture(ta,q*esc);B=texture(tb,q*esc);C=A.rgb*A.rgb*V;${CAMADA_LEVE[n]}
      ${PISO[n] ? 'if(molha>0.){float po=texture(ru,vW.xz*.034+.2).g*.62+.19+molha*.16-.62,ag=sm(.0,.05,po);C*=1.-.45*sm(-.16,.0,po);B.xy=mix(B.xy,vec2(.5),ag*.96);B.z=mix(B.z,.06,ag);C*=1.-.35*ag;}' : n === 'telha' ? '' : 'if(a.y<.6)C*=mix(vec3(1.),vec3(.45,.40,.33),clamp(exp(-alt*2.6)*(.45+.4*des),0.,.8));'}
      #else
      ${FUNDO[n] ? `q=fundo(q,N,T,Bt,esc,${FUNDO[n][2].toFixed(3)});` : ''}
      ${CAMADA[n]}
      ${PISO[n] ? `if(molha>0.){float po=texture(ru,vW.xz*.034+.2).g*.62+texture(ru,vW.xz*.15).r*.38+(.5-A.a)*${n === 'pedra' ? '.5' : '.35'}+molha*.16-.62,um=sm(-.16,.0,po);C*=1.-.45*um;B.z=mix(B.z,.42,um*.8);float ag=sm(.0,.035,po);B.xy=mix(B.xy,vec2(.5),ag*.96);B.z=mix(B.z,.045,ag);H*=1.-ag;C*=1.-.35*ag;}` : n === 'telha' ? '' : `
      // Parede: água que escorre do topo, respingo e limo perto do chão
      if(a.y<.6){if(qual>.25){float hz=dot(q,vX.z>.5?vec2(0,1):vec2(1,0));float es=texture(ru,vec2(hz*.55+sem,vW.y*.028)).g*.6+texture(ru,vec2(hz*2.1,vW.y*.05+sem)).b*.4,su=sm(.50,.74,es)*exp(-max(topo,0.)*.42)*des;C*=mix(vec3(1.),vec3(.50,.47,.43),su*.75);
        float rb=texture(ru,q*.8+sem).g,ba=exp(-alt*2.6)*(.35+1.1*rb)*min(1.,des+.35);C=mix(C,C*vec3(.42,.37,.30)+vec3(.012,.010,.007),clamp(ba,0.,.85));C=mix(C,vec3(.045,.060,.022),sm(.55,.8,rb+exp(-alt*5.)*.3)*exp(-alt*4.)*.55*des);B.z=mix(B.z,.95,clamp(ba,0.,1.)*.6);}}
      else if(N.y>.0){float pd=texture(ru,q*.7+sem).g;C=mix(C,vec3(.25,.22,.18)*(.6+.6*pd),sm(.35,.8,pd)*.4*min(1.,des+.2));}`}
      #endif
      vec2 nn=(B.xy-.5)*2.;vec3 W=normalize(N*sqrt(max(1.-dot(nn,nn),.04))+T*(nn.x-gH.x)+Bt*(nn.y-gH.y));gN=H==0.?W:relevo(W,H);gR=clamp(B.z,.04,1.);diffuseColor.rgb=C;}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN*(gl_FrontFacing?1.:-1.),0.)).xyz);\n#ifndef LEVE\n{float e=max(length(dFdx(gN)),length(dFdy(gN)));gR=gR;roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+min(e*e*.25,.18)));}\n#endif\n');
  };
  m.customProgramCacheKey = () => 'sup' + n; return comRebate(m);
}
// Vidro com um cômodo atrás: a conta acha a parede, o teto ou o chão do quarto que o olhar encontraria
function vidro() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.ru = { value: banco.ru.texture };
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;vX=aux;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN;varying vec4 vX;uniform sampler2D ru;vec3 gE;').replace('#include <color_fragment>', `{
      vec3 N=normalize(vWN),T=normalize(vec3(N.z,0.,-N.x)),D=normalize(vW-cameraPosition);vec3 d=vec3(dot(D,T),D.y,-dot(D,N));vec2 o=vec2(dot(vW,T),vW.y);
      vec2 S=vec2(3.2,2.7);float P=2.6;vec2 id=floor(o/S),f=fract(o/S)*S;vec3 t3=vec3(((d.x>0.?S.x:0.)-f.x)/(abs(d.x)<1e-4?(d.x>0.?1e-4:-1e-4):d.x),((d.y>0.?S.y:0.)-f.y)/(abs(d.y)<1e-4?(d.y>0.?1e-4:-1e-4):d.y),P/max(d.z,1e-4));float t=min(t3.x,min(t3.y,t3.z));vec3 p=vec3(f,0.)+d*t;
      float r=fract(sin(dot(id+vX.y,vec2(12.98,78.23)))*43758.5);vec3 pa=mix(vec3(.30,.26,.20),vec3(.17,.20,.21),r);vec3 c=t==t3.y?(d.y>0.?vec3(.34):vec3(.11,.075,.05)):pa*(t==t3.x?.75:1.);
      if(t==t3.z){vec2 g=p.xy-vec2(1.+r,.0);c=mix(c,vec3(.07,.045,.03),step(abs(g.x),.55)*step(g.y,1.05+.6*r));g=p.xy-vec2(1.9-r*.6,1.65);c=mix(c,vec3(.32,.28,.22),step(max(abs(g.x)*.8,abs(g.y)),.26));}
      c*=exp(-p.z*.75);float cx=vX.x,co=cx>.5?step(.12,fract(o.y*24.))*.8:0.; // persiana
      float cu=sm2(.16,.10,min(fract(o.x/1.1),1.-fract(o.x/1.1)));vec3 L=vColor.rgb;float ac=vX.w; // cortina e luz acesa
      gE=c*mix(vec3(.10,.115,.13),vec3(5.2,3.1,1.35),ac)*L*2.;gE=mix(gE,vec3(.30,.27,.22)*(.6+.4*sin(o.x*90.))*mix(.16,3.4,ac)*vec3(1.,mix(1.,.66,ac),mix(1.,.34,ac)),cu*.9);gE=mix(gE,vec3(.36,.34,.30)*mix(.14,2.6,ac),co);
      float su=texture(ru,vW.xy*.9+vW.zz*.9).g*.5+texture(ru,vec2(o.x*2.,o.y*.2)).b*.5;diffuseColor.rgb=vec3(.045)*sm2(.35,.8,su);}`)
      .replace('void main() {', 'float sm2(float a,float b,float x){return smoothstep(a,b,x);}\nvoid main() {')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;');
  };
  m.customProgramCacheKey = () => 'supVidro'; return comRebate(m, 0.55);
}
function folha() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { // luz que atravessa a folha
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.55,.62,.25)*max(reflectedLight.indirectDiffuse,vec3(0.))*.8;');
  };
  m.customProgramCacheKey = () => 'supFolha'; return comRebate(m);
}
// Tinta no chão, gasta pelo uso
function pintura() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    s.uniforms.ru = { value: banco.ru.texture }; s.vertexShader = s.vertexShader.replace('#include <common>', VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;vX=aux;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN;varying vec4 vX;uniform sampler2D ru;').replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor.rgb;{float a=texture(ru,vW.xz*.21).g*.5+texture(ru,vW.xz*1.7).r*.3+texture(ru,vW.xz*5.1).b*.2;diffuseColor.a=smoothstep(.62,.50,a)*.88;diffuseColor.rgb*=.7+.5*texture(ru,vW.xz*.6).r;}');
  };
  m.customProgramCacheKey = () => 'supPintura'; return comRebate(m);
}
// Prédio distante: andares e janelas pela posição; à noite, algumas acesas
function janelas({ noite = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    s.uniforms.ru = { value: banco.ru.texture }; s.uniforms.noite = { value: noite }; s.vertexShader = s.vertexShader.replace('#include <common>', VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;vX=aux;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN;varying vec4 vX;uniform sampler2D ru;uniform float noite;vec3 gE;float gV;').replace('#include <color_fragment>', `gE=vec3(0.);gV=0.;{vec3 N=normalize(vWN);vec3 V=vColor.rgb;V*=.72+.5*texture(ru,vec2(vW.x+vW.z,vW.y)*.05).r;if(abs(N.y)<.5){float tp=fract(sin(floor(dot(vColor.rgb,vec3(917.,313.,571.))))*4375.5);vec2 q=vec2(dot(vW,normalize(vec3(N.z,0.,-N.x))),vW.y)/vec2(mix(1.5,2.6,tp),3.1),id=floor(q),f=fract(q),w=max(fwidth(q),vec2(1e-4));vec2 l0=vec2(mix(.30,.10,tp),.34),l1=vec2(mix(.70,.90,tp),.82);vec2 a=smoothstep(l0-w,l0+w,f)*(1.-smoothstep(l1-w,l1+w,f));a.x*=1.-.8*(1.-smoothstep(.02,.02+w.x,abs(f.x-.5)));gV=a.x*a.y*mix(1.,.45,smoothstep(.2,.6,max(w.x,w.y)));float r=fract(sin(dot(id+floor(vWN.xz*3.),vec2(12.98,78.23)))*43758.5);
      V*=1.-.12*smoothstep(.93,1.,f.y);V=mix(V,vec3(.035,.045,.052)*(.5+r),gV);gE=gV*noite*step(.76,r)*mix(vec3(.85,.44,.17),vec3(.42,.52,.62),step(.95,r))*(.12+.9*fract(r*17.)*fract(r*17.))*(.7+.5*f.y);}diffuseColor.rgb=V;}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.88,.12,gV);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;');
  };
  m.customProgramCacheKey = () => 'supJanelas'; return comRebate(m, 0.3);
}
// Morro: capim, terra e mata pela altura e inclinação
function mato() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.ru = { value: banco.ru.texture }; s.vertexShader = s.vertexShader.replace('#include <common>', VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWN=normal;vX=aux;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN;varying vec4 vX;uniform sampler2D ru;').replace('#include <color_fragment>', '{float a=texture(ru,vW.xz*.021).r,b=texture(ru,vW.xz*.11).g,c=texture(ru,vW.xz*.7).b;vec3 C=mix(vec3(.105,.125,.042),vec3(.21,.185,.075),smoothstep(.35,.7,a*.6+b*.4));C=mix(C,vec3(.045,.075,.022),smoothstep(.5,.62,b*.6+c*.4));C=mix(C,vec3(.26,.155,.085),smoothstep(.62,.72,b*.5+a*.5));diffuseColor.rgb=C*(.6+.8*c);}');
  };
  m.customProgramCacheKey = () => 'supMato'; return comRebate(m, 0.3);
}
// Peça que se mexe (portão, tábua, máquina): a textura vem do uv, em metros / 1,6, e anda junto com ela
const PECA = { chapa: ['chapa', 0.25], liso: ['metal', 0.2], madeira: ['madeira', 0], tijolo: ['tijolo', 0] };
function peca(n) {
  const [r, metalness] = PECA[n], t = receita(r).textures, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { ta: { value: t[0] }, tb: { value: t[1] }, ru: { value: banco.ru.texture }, esc: { value: 1.6 / RECEITA[r][0] } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=uv;\n#ifdef USE_INSTANCING\nvP+=vec2(float((gl_InstanceID*5)%8)*.09375,float(gl_InstanceID)*.37);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;uniform sampler2D ta,tb,ru;uniform float esc;vec4 gB;')
      .replace('#include <color_fragment>', `{vec3 V=vColor.rgb;vec4 A=texture(ta,vP*esc);gB=texture(tb,vP*esc);float n=texture(ru,vP*.31).r*.6+texture(ru,vP*1.3).g*.4;vec3 C=A.rgb*A.rgb*V*${r === 'madeira' ? '1.45' : r === 'tijolo' ? '1.2' : '1.25'};C*=.72+.5*n;${r === 'chapa' || r === 'metal' ? 'float fe=smoothstep(.70,.76,n);C=mix(C,vec3(.12,.05,.026),fe*.85);gB.z=mix(gB.z,.92,fe);' : ''}diffuseColor.rgb=C;}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gB.z;')
      .replace('#include <normal_fragment_maps>', `{vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);vec2 c=dFdx(vP),d=dFdy(vP);vec3 q=cross(b,normal),w=cross(normal,a),T=q*c.x+w*d.x,B=q*c.y+w*d.y;float k=max(dot(T,T),dot(B,B));k=k==0.?0.:inversesqrt(k);vec2 h=(gB.xy-.5)*2.;normal=normalize(normal*sqrt(max(1.-dot(h,h),.04))+T*k*h.x+B*k*h.y);}`);
  };
  m.customProgramCacheKey = () => 'supPeca' + n; return comRebate(m);
}
/** Material das peças que se mexem: chapa, liso, madeira ou tijolo */
export const materialPeca = (n) => (banco.M['peca_' + n] ??= peca(n));
const liso = (o) => () => comRebate(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
const OUTRO = {
  vidro, folha, pintura, janelas, mato, letra, luz: () => new THREE.MeshBasicMaterial({ vertexColors: true }), miolo: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  pano: liso({ roughness: 0.95, side: THREE.DoubleSide }), tijoloLiso: liso({ roughness: 0.9 }), telhaLisa: liso({ roughness: 0.85 }), fruta: liso({ roughness: 0.42 }), trilho: liso({ roughness: 0.28, metalness: 0.85 }),
  agua: liso({ roughness: 0.05, transparent: true, opacity: 0.82 }), jato: liso({ roughness: 0.1, transparent: true, opacity: 0.45, depthWrite: false }),
};
/** Material pelo nome. `op` só vale na primeira vez de cada nome; 'piso_x' é a superfície x com as opções do chão do mapa */
export const material = (n, op) => (banco.M[n + (op?.chave || '')] ??= OUTRO[n] ? OUTRO[n](op) : superficie(n.replace('piso_', ''), op));
