import * as THREE from 'three';

// Receitas de superfície dos dois jogos. Cada uma é uma conta (altura, cor, rugosidade) que a placa de vídeo desenha uma vez
// numa textura que se repete sem emenda. O relevo sai da altura, então a luz bate de lado nos grãos de verdade.
export const RUIDO = /* glsl */ `
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(vec2 c,vec2 n,float s){c=mod(c,n);return vec3(pcg(uvec3(uint(c.x+.5),uint(c.y+.5),uint(s+.5))))/4294967295.;}
float vn(vec2 p,vec2 n,float s){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h3(i,n,s).x,h3(i+vec2(1,0),n,s).x,f.x),mix(h3(i+vec2(0,1),n,s).x,h3(i+vec2(1,1),n,s).x,f.x),f.y);}
float fb(vec2 u,vec2 f,float s,int o){float v=0.,a=.5,t=0.;for(int i=0;i<o;i++){v+=a*vn(u*f,f,s+float(i));t+=a;f*=2.;a*=.5;}return v/t;}
float fb(vec2 u,float f,float s,int o){return fb(u,vec2(f),s,o);}
// Células irregulares: x = distância até a borda, y = distância até o centro, zw = identidade
vec4 cel(vec2 p,vec2 n,float s,float j){vec2 i=floor(p),f=fract(p),mr=vec2(0),mg=vec2(0);float d=9.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),r=g+.5+(h3(i+g,n,s).xy-.5)*j-f;float q=dot(r,r);if(q<d){d=q;mr=r;mg=g;}}
  float b=9.;for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){vec2 g=mg+vec2(x,y),r=g+.5+(h3(i+g,n,s).xy-.5)*j-f;if(dot(mr-r,mr-r)>1e-5)b=min(b,dot(.5*(mr+r),normalize(r-mr)));}
  return vec4(b,sqrt(d),h3(i+mg,n,s+7.).xy);}
float sm(float a,float b,float x){return smoothstep(a,b,x);}
float fenda(vec2 u,float n,float s,float larg){vec2 w=vec2(fb(u,n*2.,s+3.,4),fb(u,n*2.,s+9.,4))-.5;return sm(larg,larg*.25,cel(u*n+w*.9,vec2(n),s,1.).x)*sm(.5,.62,fb(u,3.,s+5.,3));}
`;
// Cada receita recebe u (0 a 1 na peça) e devolve altura em metros, cor linear e rugosidade. `m` é o tamanho da peça em metros
export const RECEITA = {
  reboco: [2.6, `float a=fb(u,5.,1.,4),b=fb(u,vec2(14.,22.),5.,3),g=fb(u,220.,9.,2),k=fenda(u,3.,20.,.006);float p=sm(.80,.90,vn(u*230.,vec2(230.),31.));
    h=(a-.5)*.010+(b-.5)*.0032+(g-.5)*.0022-p*.0005-k*.003;c=vec3(.80)*(.90+.14*a+.10*(g-.5))*(1.-.45*k)*(1.-.07*p);r=.86+.1*(g-.5);`],
  tijolo: [2., `vec2 n=vec2(8.,24.),w=(vec2(fb(u,40.,2.,2),fb(u,40.,4.,2))-.5)*.09;vec2 p=u*n+w*vec2(.35,1.);float l=floor(p.y);p.x+=.5*mod(l,2.);vec2 id=floor(p),f=fract(p);vec3 q=h3(id,n,3.);
    vec2 t=(.5-abs(f-.5))*vec2(.25,.0833);float d=min(t.x,t.y)-.0052-.0022*(fb(u,60.,6.,3)-.5)*2.;float e=sm(0.,.0045,d),g=fb(u,260.,11.,2),z=fb(u,46.,14.,3);float qb=sm(.68,.8,vn(u*30.,vec2(30.),17.))*e;
    h=mix(-.010+(g-.5)*.004,(q.y-.5)*.004+(z-.5)*.004+(g-.5)*.0014-qb*.004,e);
    vec3 ti=mix(vec3(.30,.105,.062),vec3(.46,.195,.115),q.x);ti=mix(ti,vec3(.17,.075,.058),sm(.78,.95,q.z));ti=mix(ti,vec3(.50,.27,.17),sm(.86,.97,q.y));ti*=.78+.42*z;ti=mix(ti,ti*1.35+.02,qb);
    c=mix(vec3(.36,.335,.30)*(.8+.35*g),ti,e);r=mix(.95,.84+.1*(z-.5),e);`],
  concreto: [4., `float a=fb(u,3.,1.,5),b=fb(u,24.,7.,4),g=fb(u,420.,9.,2),k=fenda(u,2.,40.,.0042),p=sm(.80,.88,vn(u*330.,vec2(330.),31.))*sm(.45,.7,vn(u*20.,vec2(20.),32.));vec4 s=cel(u*300.,vec2(300.),4.,1.);
    h=(a-.5)*.006+(b-.5)*.0026+(g-.5)*.0016-p*.0014-k*.006;c=vec3(.40,.385,.36)*(.74+.34*a+.22*b)*(.90+.2*s.z)*(1.-.22*p)*(1.-.6*k);r=.84+.14*(b-.5)-.05*a;`],
  asfalto: [2., `vec4 s=cel(u*150.,vec2(150.),2.,1.);float a=fb(u,4.,1.,4),g=fb(u,300.,5.,2),k=fenda(u,2.,60.,.007),ex=sm(.35,.7,s.z);float pe=sm(.02,.22,s.x);
    h=pe*.0030*(.5+ex)+(a-.5)*.005-k*.008;c=mix(vec3(.040,.040,.043),mix(vec3(.10,.10,.105),vec3(.21,.195,.175),s.w),pe*ex*.75)*(.8+.4*a)*(1.-.6*k);r=.90-.12*pe*ex;`],
  pedra: [3.6, `vec2 w=(vec2(fb(u,7.,2.,2),fb(u,7.,5.,2))-.5)*.7;vec4 s=cel(u*vec2(26.,30.)+w,vec2(26.,30.),8.,.66);float g=fb(u,240.,3.,2),z=fb(u,60.,6.,3),y=vn(u*30.,vec2(30.),44.);
    float d=s.x-.055-.05*(z-.5),e=sm(0.,.075,d),dm=1.-pow(1.-clamp(d/.36,0.,1.),2.4);h=mix(-.010+(g-.5)*.005,-.004+dm*.024+(s.z-.5)*.010+(z-.5)*.006+(g-.5)*.0016,e);
    vec3 a=mix(vec3(.19,.18,.17),vec3(.36,.335,.30),s.z);a=mix(a,vec3(.33,.25,.18),sm(.7,.9,s.w)*.7);a=mix(a,vec3(.115,.115,.12),sm(.22,.05,s.w)*.75);a*=.76+.42*z;
    vec3 t=mix(vec3(.175,.145,.105),vec3(.065,.085,.030),sm(.45,.62,y))*(.7+.6*g);c=mix(t,a,e);r=mix(.97,.66+.18*(1.-dm)+.12*(z-.5),e);`],
  cantaria: [1.6, `float a=fb(u,vec2(3.,9.),1.,4),b=fb(u,40.,5.,3),g=fb(u,190.,7.,2),p=sm(.80,.90,vn(u*170.,vec2(170.),9.));h=(a-.5)*.004+(b-.5)*.002+(g-.5)*.0008-p*.0009;c=vec3(.66,.62,.54)*(.84+.22*a+.12*b)*(1.-.13*p);r=.80+.12*(b-.5);`],
  chapa: [2., `float x=fract(u.x*10.),t=sm(.10,.22,x)*sm(.62,.50,x),a=fb(u,5.,1.,4),g=fb(u,90.,3.,3);vec2 q=vec2(fract(u.x*10.)-.36,fract(u.y*4.)-.12)*vec2(.2,.5);float pf=sm(.0075,.0060,length(q)),em=sm(.004,.0015,abs(fract(u.y)-.03)*2.);
    h=t*.030+(a-.5)*.008+pf*.005-em*.003;c=vec3(.74)*(.86+.2*a+.1*(g-.5))*(1.-.35*em)*(1.-.25*pf)*(.86+.14*t);r=.50+.18*(g-.5)+.08*a;`],
  madeira: [1.2, `float n=8.,x=u.x*n,i=floor(x),f=fract(x);vec3 q=h3(vec2(i,0.),vec2(n,1.),3.);vec2 v=vec2(u.x,u.y+q.x);float w=fb(v,vec2(8.,3.),5.,3),no=cel(v*vec2(8.,3.),vec2(8.,3.),21.,1.).y;no=sm(.16,.02,no)*step(.55,q.z);
    float vf=fb(vec2(v.x+(w-.5)*.03+no*.02,v.y),vec2(220.,4.),9.,3),an=.5+.5*sin((v.x*60.+w*10.+no*9.)*6.2831853);an=mix(an,.5,.35);float d=min(f,1.-f)*.15,e=sm(.0018,.0050,d);
    h=e*.006+(vf-.5)*.0022*e+(q.y-.5)*.0016-no*.001;c=mix(vec3(.30,.215,.145),vec3(.52,.40,.285),vf*.6+an*.25)*(.72+.5*q.y);c=mix(c,vec3(.10,.055,.03),no*.8);c*=mix(.16,1.,e);r=.82+.14*(vf-.5);`],
  // Gramado visto de cima: nove camadas de lâminas tortas sobre terra escura; ganha a que estiver mais alta
  grama: [2., `float g=fb(u,70.,3.,3);h=(g-.5)*.004;c=vec3(.060,.052,.026)*(.6+.8*g);r=.97;
    for(int l=0;l<9;l++){vec2 n=vec2(20.+float(l%3)*4.),p=u*n,i=floor(p);float s=float(l)*11.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 q=i+vec2(x,y);vec3 a=h3(q,n,50.+s),b=h3(q,n,55.+s);
      float an=a.z*6.2832;vec2 e=vec2(cos(an),sin(an)),d=p-q-a.xy;float L=.55+.6*b.x,t=dot(d,e)/L+.5;if(t<0.||t>1.)continue;float v=dot(d,vec2(-e.y,e.x))+(b.y-.5)*.8*(t*t-.25),w=.036*(1.-t*t*t)*(.65+.7*b.z),k=abs(v)/w;if(k>1.)continue;
      float z=.004+.012*b.z+.014*t*(1.3-t)+.003*(1.-k);if(z>h){h=z;c=mix(vec3(.050,.105,.018),vec3(.150,.235,.045),a.x)*(.42+.85*t)*(.82+.3*(1.-k));c=mix(c,vec3(.27,.235,.10)*(.6+.5*t),step(.88,b.y));r=.78;}}}`],
  metal: [1., `float a=fb(u,4.,1.,4),g=fb(u,150.,3.,2);h=(a-.5)*.0014+(g-.5)*.00035;c=vec3(.80)*(.88+.18*a);r=.46+.22*(a-.5)+.16*(g-.5);`],
  telha: [2.64, `vec2 n=vec2(12.,7.),p=u*n;vec2 id=floor(p),f=fract(p);vec3 q=h3(id,n,3.);float x=f.x-.5,ar=sqrt(max(0.,1.-pow(x/.5,2.)));float a=fb(u,30.,5.,4),g=fb(u,200.,8.,2),lb=sm(.0,.05,f.y);
    h=ar*.012+(1.-f.y)*.020*lb+(a-.5)*.004+(g-.5)*.0012;vec3 t=mix(vec3(.33,.125,.065),vec3(.52,.24,.13),q.x);t=mix(t,vec3(.20,.10,.07),sm(.75,.95,q.y));t*=.7+.6*a;t=mix(t,vec3(.16,.155,.11),sm(.56,.74,fb(u,9.,31.,4))*.75);c=t*mix(.25,1.,lb)*(.55+.45*ar);r=.90;`],
  brita: [1.6, `vec4 s=cel(u*vec2(38.),vec2(38.),2.,1.);vec4 z=cel(u*vec2(80.),vec2(80.),12.,1.);float g=fb(u,200.,3.,2);float e=sm(.02,.12,s.x);h=e*(.012+.022*s.z)*(1.-.5*s.y)+(1.-e)*sm(.03,.2,z.x)*.006+(g-.5)*.003;
    c=mix(vec3(.085,.075,.065),mix(vec3(.15,.145,.14),vec3(.33,.31,.285),s.w)*(.75+.5*g),max(e,.25*sm(.03,.2,z.x)));c=mix(c,vec3(.20,.10,.05)*(.6+.8*g),sm(.55,.75,fb(u,5.,40.,3))*.35);r=.93;`],
};

const CAM = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), prontas = new Map();
function chapa(frag) {
  const cena = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'precision highp float;in vec2 u;' + frag, depthTest: false, depthWrite: false, toneMapped: false }));
  m.frustumCulled = false; cena.add(m); return cena;
}
export function assa(renderer, lado, frag, n = 1) {
  const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 8, count: n };
  const rt = new THREE.WebGLRenderTarget(lado, lado, o), cena = prontas.get(frag) || chapa(frag), m = cena.children[0]; prontas.delete(frag);
  const antes = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(cena, CAM); renderer.setRenderTarget(antes); m.geometry.dispose(); m.material.dispose(); return rt;
}
/** Quantas leituras a placa pode fazer numa textura vista de lado. Custa caro em placa fraca, e dá para mudar com a textura já pronta */
export function filtra(renderer, t, vezes) {
  const gl = renderer.getContext(), x = renderer.extensions.get('EXT_texture_filter_anisotropic'), w = renderer.properties.get(t).__webglTexture; if (!x || !w) return;
  renderer.state.bindTexture(gl.TEXTURE_2D, w); gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(vezes, renderer.capabilities.getMaxAnisotropy())); renderer.state.unbindTexture();
}
/** O mesmo para tudo que está pendurado em `raiz` e já foi desenhado uma vez */
export function filtraTudo(renderer, raiz, vezes) {
  const l = new Set(); raiz.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const u of Object.values(renderer.properties.get(m).uniforms || {})) if (u?.value?.isTexture && !u.value.isDataArrayTexture && u.value.anisotropy > 1) l.add(u.value); });
  for (const t of l) filtra(renderer, t, Math.min(vezes, t.anisotropy));
}
/** Duas texturas por receita. A: raiz da cor, altura. B: inclinação em x e y, rugosidade, inclinação ao quadrado (de longe ela diz quanto de grão a média escondeu) */
const fragDe = (lado, n) => RUIDO + `
  layout(location=0) out vec4 A;layout(location=1) out vec4 B;
  float rec(vec2 u,out vec3 c,out float r){float h=0.;c=vec3(.5);r=.9;${RECEITA[n][1]}return h;}
  void main(){vec3 c,k;float r,q;float e=1./${lado}.,h=rec(u,c,r),x=rec(u+vec2(e,0.),k,q)-rec(u-vec2(e,0.),k,q),y=rec(u+vec2(0.,e),k,q)-rec(u-vec2(0.,e),k,q);
    vec3 N=normalize(vec3(-vec2(x,y)/(2.*e*${RECEITA[n][0].toFixed(2)}),1.));A=vec4(sqrt(clamp(c,0.,1.)),clamp(h/.06+.5,0.,1.));B=vec4(N.xy*.5+.5,clamp(r,0.,1.),dot(N.xy,N.xy));}`;
export const assaReceita = (renderer, lado, n) => assa(renderer, lado, fragDe(lado, n), 2);
/** Compila várias receitas ao mesmo tempo. Quem assar depois encontra o shader pronto */
export async function aqueceReceitas(renderer, lado, nomes) {
  try { await Promise.race([Promise.all(nomes.map((n) => { const f = fragDe(lado, n), c = chapa(f); prontas.set(f, c); return renderer.compileAsync(c, CAM); })), new Promise((ok) => setTimeout(ok, 15000))]); } catch { /* compila na hora de usar */ }
}
