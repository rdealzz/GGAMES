import * as THREE from 'three';
import { RUIDO } from '../../shared/receitas.js';
import { AR, SOL, U } from './ceu.js';

// Terreno de 49 km de lado. A altura nasce numa conta de placa de vídeo (montanha com sulco de chuva, cânion com camadas,
// morro de pedra), volta para o processador para a colisão, e a malha fica mais fina perto da câmera sem emenda à vista.
export const LADO = 49152;
const N = 2048, D = 512, TD = 1536, M = 32, FOLHA = 384, K = 2.3;

// Leito do cânion e do fiorde: x em função de z. A mesma conta no shader e aqui, porque a missão rasante segue por ele
export const leito = (z) => 2600 * Math.sin(z / 5200) + 1100 * Math.sin(z / 2300 + 1.3) + 420 * Math.sin(z / 1050 + 0.4);
const LEITO = 'float leito(float z){return 2600.*sin(z/5200.)+1100.*sin(z/2300.+1.3)+420.*sin(z/1050.+.4);}';

const BASE = /* glsl */ `
precision highp float;precision highp int;
vec2 h2(vec2 c){uvec3 q=uvec3(ivec3(int(c.x)+90000,int(c.y)+90000,7));q=q*1664525u+1013904223u;q.x+=q.y*q.z;q.y+=q.z*q.x;q.z+=q.x*q.y;q^=q>>16u;q.x+=q.y*q.z;q.y+=q.z*q.x;return vec2(q.xy)/4294967295.;}
vec3 nd(vec2 p){vec2 i=floor(p),f=p-i,w=f*f*f*(f*(f*6.-15.)+10.),e=30.*f*f*(f*(f-2.)+1.);float a=h2(i).x,b=h2(i+vec2(1,0)).x,c=h2(i+vec2(0,1)).x,d=h2(i+1.).x;return vec3(a+(b-a)*w.x+(c-a)*w.y+(a-b-c+d)*w.x*w.y,e*(vec2(b-a,c-a)+(a-b-c+d)*w.yx));}
const mat2 R=mat2(.8,.6,-.6,.8);
float fb(vec2 p,int o){float v=0.,a=.5,t=0.;for(int i=0;i<o;i++){v+=a*nd(p).x;t+=a;a*=.5;p=R*p*2.03+7.3;}return v/t;}
// Montanha: as camadas finas somem onde já é íngreme, como em rocha gasta
vec3 serra(vec2 p,int o){float v=0.,a=.5;vec2 d=vec2(0.);mat2 m=mat2(1.,0.,0.,1.);vec2 g=vec2(0.);for(int i=0;i<o;i++){vec3 n=nd(p);vec2 e=n.yz*m;d+=n.yz;v+=a*n.x/(1.+dot(d,d)*.9);g+=a*e;a*=.5;p=R*p*2.02+3.1;}return vec3(v,g);}
// Sulcos que descem a encosta
vec3 sulco(vec2 p,vec2 dir){vec2 ip=floor(p),fp=fract(p);vec3 v=vec3(0.);float w=0.;for(int y=-1;y<3;y++)for(int x=-1;x<3;x++){vec2 o=vec2(x,y),hh=h2(ip+o)*.6,pp=fp-o-hh+.3;float q=exp(-dot(pp,pp)*2.),g=dot(pp,dir)*6.2832;v+=vec3(cos(g),-sin(g)*dir)*q;w+=q;}return v/w;}
float chuva(vec2 p,vec2 g,float forca){vec3 h=vec3(0.);float a=.5,f=1.;for(int i=0;i<5;i++){vec2 d=(g+h.yz*.6);d=vec2(-d.y,d.x)*1.35;vec3 e=sulco(p*f,d);h+=e*a*vec3(1.,f,f);a*=.46;f*=2.;}return h.x*forca;}
${LEITO}
float ilha(vec2 p){vec2 b=abs(p)/${(LADO / 2).toFixed(1)};return smoothstep(1.,.82,max(b.x,b.y));}
`;
const ALTURA = {
  // Arquipélago verde, com morros de pedra lisa saindo do mar
  costa: `vec2 w=(vec2(fb(p/3800.,5),fb(p/3800.+40.,5))-.5)*3600.,q=p+w;float s=-1.;
    s=max(s,1.-length((q-vec2(-4500.,-8200.))/vec2(10500.,7600.)));s=max(s,1.-length((q-vec2(11800.,-2500.))/vec2(5200.,7200.)));s=max(s,.8-length((q-vec2(-14500.,7500.))/5200.));s=max(s,.7-length((q-vec2(5200.,17500.))/4300.));s=max(s,.62-length((q-vec2(-3500.,4800.))/3600.));s=max(s,.55-length((q-vec2(16500.,13500.))/4200.));
    s+=(fb(p/2600.+9.,6)-.5)*.55;s-=smoothstep(4200.,1500.,length(p-vec2(1500.,12200.)))*.9;s=mix(-1.,s,ilha(p));float t=smoothstep(.02,.95,s);
    vec3 m=serra(p/5200.+3.,9);float r=m.x*1.7*t;h=mix(-120.,9.,smoothstep(-.32,.035,s))+smoothstep(.03,.16,s)*22.+r*1500.*smoothstep(.08,.55,s);h+=chuva(p/900.,m.yz*1.6,1.)*85.*smoothstep(.12,.5,s);amp=2.+24.*smoothstep(.1,.45,s);
    for(int k=0;k<2;k++){vec2 c=p/(k==0?2700.:1750.)+float(k)*31.7,i=floor(c);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=i+vec2(x,y),a=h2(o+float(k)*57.),b=h2(o+91.);if(b.x>.42)continue;vec2 e=(c-o-.2-a*.6)*(k==0?2700.:1750.);e+=(vec2(fb(p/330.,4),fb(p/330.+9.,4))-.5)*230.;float an=b.y*3.1;e=mat2(cos(an),sin(an),-sin(an),cos(an))*e*vec2(1.,1.35);
      float R2=(k==0?330.:210.)*(.7+a.y*.6),H=(k==0?430.:240.)*(.55+a.x*.7),g=1.-dot(e,e)/(R2*R2);if(g>0.&&s>-.5&&length(p-vec2(1500.,12200.))>3600.){float v=H*pow(g,.38+.3*b.y)*(.82+.4*fb(p/150.,4))*(1.+.25*dot(e,vec2(cos(an*3.),sin(an*3.)))/R2)-30.;if(v>h){amp=mix(amp,7.,smoothstep(0.,40.,v-h));h=v;}}}}`,
  // Planalto de rocha vermelha cortado por um cânion fundo
  canion: `vec2 w=vec2(fb(p/1500.,5),fb(p/1500.+20.,5))-.5;float bo=ilha(p),pl=1120.+(fb(p/5200.,5)-.5)*420.+(fb(p/700.,5)-.5)*70.;
    float me=fb(p/2300.+5.,5);pl+=smoothstep(.53,.57,me)*190.+smoothstep(.62,.655,me)*170.; // mesas
    float d=abs(p.x+w.x*620.-leito(p.y)),L=235.+90.*sin(p.y/1750.+2.);float t=(d-L)/640.;
    float ri=abs(fb(p/4100.+2.,6)-.5)*2.,la=(ri-.035)/.17+smoothstep(2200.,5200.,d)*.35;t=min(t,la); // cânions menores que caem no principal
    t=clamp(t+(fb(p/210.,4)-.5)*.12,0.,1.);float n=4.,k=t*n,f=fract(k),e=(floor(k)+smoothstep(.30,.92,f)*.82+f*.18)/n; // camadas: parede, degrau, parede
    float fundo=395.+(fb(p/420.,4)-.5)*26.+smoothstep(0.,L,d)*22.;h=mix(fundo,pl,e);amp=3.+17.*smoothstep(.02,.12,t)*smoothstep(1.,.8,t)+4.*smoothstep(.5,.7,me);
    vec3 m=serra(p/6100.+8.,9);float lo=smoothstep(9000.,17000.,abs(p.x-leito(p.y)*.3)+(fb(p/3000.,4)-.5)*5000.);h+=lo*(m.x*1900.+chuva(p/1000.,m.yz*1.5,1.)*80.-250.);amp+=lo*18.;h=mix(-120.,h,smoothstep(0.,.45,bo+(fb(p/2000.,5)-.5)*.3*step(bo,.98)));`,
  // Fiorde entre montanhas de neve
  serra: `vec2 w=vec2(fb(p/2600.,5),fb(p/2600.+20.,5))-.5;vec3 m=serra(p/7200.+w*.16+1.7,10);float d=abs(p.x+w.x*1500.-leito(p.y)*1.15),L=640.+260.*sin(p.y/3100.);
    float v=smoothstep(L,L+4300.,d),r=pow(clamp(m.x*1.75,0.,1.4),1.18);h=-90.+smoothstep(L-260.,L+240.,d)*105.+v*r*3500.+smoothstep(L,L+900.,d)*190.*(.4+m.x);h+=chuva(p/1250.,m.yz*1.8,1.)*175.*smoothstep(.02,.5,v);
    float la=smoothstep(.6,.72,fb(p/6000.+31.,4))*smoothstep(1500.,3500.,d);h=mix(h,h*.35+30.,la*.75);amp=3.+36.*smoothstep(.02,.35,v);h=mix(-130.,h,smoothstep(0.,.5,ilha(p)));`,
};

const COR = {
  costa: `float mt=smoothstep(.62,.86,N0.y+(n2-.5)*.22)*smoothstep(3.,14.,H+n3*6.);
    vec3 pe=mix(vec3(.105,.098,.092),vec3(.235,.215,.19),n3*.7+n2*.3)*(.75+.5*n1);pe=mix(pe,vec3(.05,.052,.045),smoothstep(.52,.72,tx(p*vec2(1.,.12)/170.+n2).a)*.55);
    vec3 ve=mix(vec3(.018,.042,.011),vec3(.062,.098,.022),clamp(n2*.8+cop.a*.5-.15,0.,1.));ve=mix(ve,vec3(.105,.115,.035),smoothstep(.56,.72,n1)*.6);al=mix(pe,ve*(.55+.75*cop.b),mt);copa=mt;
    float ar=smoothstep(7.5,3.5,H+(n2-.5)*4.)*smoothstep(.8,.95,N0.y);al=mix(al,mix(vec3(.56,.46,.31),vec3(.66,.57,.42),n3),ar);copa*=1.-ar;al*=mix(1.,.5,smoothstep(1.6,.2,H));ru=mix(.95,.55,smoothstep(1.6,.2,H));`,
  canion: `float y=H+(n2-.5)*34.+(n3-.5)*9.,b=tx(vec2(y/310.,.37)).a,b2=tx(vec2(y/71.,.71)).a;
    vec3 pe=mix(vec3(.30,.105,.05),vec3(.52,.25,.125),smoothstep(.36,.64,b));pe=mix(pe,vec3(.60,.42,.27),smoothstep(.58,.70,b2)*.65);pe=mix(pe,vec3(.17,.065,.04),smoothstep(.42,.32,b2)*.5);pe*=.72+.5*n3;pe=mix(pe,pe*vec3(.55,.5,.5),smoothstep(.55,.75,tx(p*vec2(1.,1.)/90.+vec2(0.,H/900.)).a)*.5);
    vec3 areia=mix(vec3(.40,.235,.135),vec3(.52,.36,.225),n2)*(.85+.3*n3);float pl=smoothstep(.72,.93,N0.y+(n3-.5)*.12);al=mix(pe,areia,pl);
    float mo=pl*smoothstep(.5,.66,cop.a*.6+n2*.4)*smoothstep(.35,.7,cop.b);al=mix(al,vec3(.085,.095,.045),mo*.75);copa=mo*.4;
    float ri=smoothstep(62.,30.,abs(p.x-leito(p.y))+(n2-.5)*60.)*smoothstep(460.,405.,H);al=mix(al,vec3(.10,.115,.05),ri*.8);`,
  serra: `float mt=smoothstep(.66,.84,N0.y+(n2-.5)*.2)*smoothstep(860.,560.,H+(n2-.5)*420.)*smoothstep(3.,16.,H);
    vec3 pe=mix(vec3(.085,.088,.095),vec3(.24,.235,.23),n3*.6+n2*.4)*(.7+.6*n1);pe=mix(pe,vec3(.15,.125,.09),smoothstep(.55,.7,n2)*.35);
    vec3 ve=mix(vec3(.012,.027,.016),vec3(.036,.056,.026),n2)*(.5+.85*cop.b);vec3 ca=mix(vec3(.09,.095,.04),vec3(.15,.125,.055),n2);al=mix(pe,mix(ca,ve,smoothstep(.34,.5,n1+cop.a*.2)),mt);copa=mt;
    float ne=smoothstep(560.,1050.,H+(n1-.5)*600.+(n3-.5)*160.+N0.y*220.)*smoothstep(.50,.72,N0.y+(n3-.5)*.22+smoothstep(1400.,2600.,H)*.12);al=mix(al,vec3(.80,.84,.90)*(.93+.07*n3),ne);copa*=1.-ne;ru=mix(.95,.55,ne);neve=ne;al*=mix(1.,.55,smoothstep(2.5,.3,H));`,
};

const VS2 = 'out vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Terra {
  constructor(renderer) {
    this.r = renderer; this.grupo = new THREE.Group(); this.nome = null; this.fator = 1;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.cena = new THREE.Scene(); this.cena.add(this.quad);
    this.V = { hT: { value: null }, nT: { value: null }, sT: { value: null }, dT: { value: null }, cT: { value: null } };
    // Relevo miúdo que se repete: altura, inclinação e um ruído solto
    const R1 = `layout(location=0) out vec4 A;in vec2 u;${RUIDO}`, o = { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 8 };
    this.det = new THREE.WebGLRenderTarget(D, D, o);
    this.pinta(this.det, `${R1} float f(vec2 u){vec2 w=vec2(fb(u,8.,3.,3),fb(u,8.,8.,3))-.5;u+=w*.03;float a=0.,s=.5;vec2 n=vec2(7.);for(int i=0;i<5;i++){float r=1.-abs(vn(u*n,n,float(i)*3.+1.)*2.-1.);a+=r*r*s;n*=2.;s*=.5;}vec4 k=cel(u*vec2(26.),vec2(26.),4.,1.);return (a-.5)*1.5+(k.z-.5)*.35*smoothstep(0.,.12,k.x);}
      void main(){float e=1./${D}.,h=f(u);A=vec4(h,(f(u+vec2(e,0.))-f(u-vec2(e,0.)))/(2.*e),(f(u+vec2(0.,e))-f(u-vec2(0.,e)))/(2.*e),fb(u,6.,33.,7));}`);
    const px = new Uint16Array(D * D * 4); renderer.readRenderTargetPixels(this.det, 0, 0, D, D, px); this.dH = new Float32Array(D * D); for (let i = 0; i < D * D; i++) this.dH[i] = THREE.DataUtils.fromHalfFloat(px[i * 4]);
    // Copas de árvore vistas de cima: inclinação, altura e tom de cada uma
    this.copas = new THREE.WebGLRenderTarget(512, 512, o);
    this.pinta(this.copas, `${R1} vec3 f(vec2 u){float h=0.;vec3 b=vec3(0.);for(int k=0;k<2;k++){vec2 n=vec2(k==0?17.:29.),p=u*n;vec2 i=floor(p);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=i+vec2(x,y);vec3 a=h3(g,n,float(k)*9.+3.);vec2 d=p-g-a.xy;float r=(k==0?.78:.62)*(.65+.5*a.z),an=atan(d.y,d.x);float l=length(d)/r*(1.+.10*sin(an*5.+a.x*9.)+.07*sin(an*9.+a.y*20.));float v=sqrt(max(1.-l*l,0.))*(.6+.4*a.z)*(k==0?1.:.72);if(v>h){h=v;b=vec3(a.x,a.y,0.);}}}return vec3(h+(fb(u,90.,5.,3)-.5)*.32*step(.01,h),b.xy);}
      void main(){float e=1./512.;vec3 h=f(u);A=vec4((f(u+vec2(e,0.)).x-f(u-vec2(e,0.)).x)/(2.*e),(f(u+vec2(0.,e)).x-f(u-vec2(0.,e)).x)/(2.*e),h.x,h.y);}`);
    this.V.dT.value = this.det.texture; this.V.cT.value = this.copas.texture;
    // Malha de um pedaço, desenhada muitas vezes com tamanhos diferentes
    const g = (this.geo = new THREE.InstancedBufferGeometry()), p = [], ix = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) p.push(i / M, 0, j / M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + 1, c = a + M + 1, d = c + 1; (i + j) % 2 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); this.nos = new THREE.InstancedBufferAttribute(new Float32Array(700 * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('no', this.nos); g.instanceCount = 0;
    this.fr = new THREE.Frustum(); this.mx = new THREE.Matrix4(); this.bx = new THREE.Box3();
  }
  pinta(rt, frag, uni = {}) {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS2, fragmentShader: 'precision highp float;precision highp int;precision highp sampler2D;' + frag, uniforms: uni, depthTest: false, depthWrite: false, toneMapped: false }), a = this.r.getRenderTarget();
    this.quad.material = m; this.r.setRenderTarget(rt); this.r.render(this.cena, this.cam); this.r.setRenderTarget(a); m.dispose();
  }
  /** Monta o cenário. `planos`: lugares a aplainar, [x, z, raio, altura] */
  monta(nome) {
    if (this.nome === nome) return; this.nome = nome; this.solta();
    const rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.pinta(rt, `layout(location=0) out vec4 A;in vec2 u;${BASE} void main(){vec2 p=(u-.5)*${LADO}.;float h=0.,amp=0.;${ALTURA[nome]} A=vec4(h,amp,0.,1.);}`);
    const px = new Float32Array(N * N * 4), h = (this.H = new Float32Array(N * N * 2)); this.r.readRenderTargetPixels(rt, 0, 0, N, N, px); rt.dispose(); for (let i = 0; i < N * N; i++) { h[i * 2] = px[i * 4]; h[i * 2 + 1] = px[i * 4 + 1]; }
    const t = (this.V.hT.value = new THREE.DataTexture(h, N, N, THREE.RGFormat, THREE.FloatType)); t.needsUpdate = true;
    this.nor = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, anisotropy: 8 });
    this.pinta(this.nor, `layout(location=0) out vec4 A;in vec2 u;uniform highp sampler2D hT;float a(ivec2 q){return texelFetch(hT,clamp(q,ivec2(0),ivec2(${N - 1})),0).r;}
      void main(){ivec2 q=ivec2(gl_FragCoord.xy);float e=${LADO / N}.,h=a(q);vec2 s=vec2(a(q+ivec2(1,0))-a(q-ivec2(1,0)),a(q+ivec2(0,1))-a(q-ivec2(0,1)))/(2.*e);float o=0.;for(int i=0;i<24;i++){float g=float(i)*2.4,r=2.+float(i)*1.1;vec2 d=vec2(cos(g),sin(g))*r;o+=clamp((a(q+ivec2(d))-h)/(r*e)*1.1,0.,1.);}
      A=vec4(s,clamp(1.-o/24.*1.5,.12,1.),texelFetch(hT,q,0).g);}`, { hT: this.V.hT }); this.V.nT.value = this.nor.texture;
    // Altura mínima e máxima de cada quadrado, para saber o que está na tela
    let n = LADO / FOLHA; const k = N / n; let lo = new Float32Array(n * n).fill(1e9), hi = new Float32Array(n * n).fill(-1e9);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = h[(j * N + i) * 2], a = h[(j * N + i) * 2 + 1] * 1.1, x = Math.floor(i / k), y = Math.floor(j / k), q = y * n + x; if (v - a < lo[q]) lo[q] = v - a; if (v + a > hi[q]) hi[q] = v + a; for (const [dx, dy] of [[i % k === 0 ? -1 : 0, 0], [0, j % k === 0 ? -1 : 0]]) if ((dx || dy) && x + dx >= 0 && y + dy >= 0) { const w = q + dx + dy * n; if (v - a < lo[w]) lo[w] = v - a; if (v + a > hi[w]) hi[w] = v + a; } }
    this.piram = [[n, lo, hi]]; while (n > 1) { const m = n / 2, a = new Float32Array(m * m), b = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const q = [0, 1].flatMap((y) => [0, 1].map((x) => (j * 2 + y) * n + i * 2 + x)); a[j * m + i] = Math.min(...q.map((s) => lo[s])); b[j * m + i] = Math.max(...q.map((s) => hi[s])); } n = m; lo = a; hi = b; this.piram.push([n, lo, hi]); }
    this.malha?.removeFromParent(); this.malha?.material.dispose(); this.malha = new THREE.Mesh(this.geo, this.material(nome)); this.malha.frustumCulled = false; this.malha.matrixAutoUpdate = false; this.grupo.add(this.malha); this.sombra();
  }
  /** Sombra das montanhas para a posição atual do sol. Fica pronta numa imagem: em jogo é só uma leitura */
  sombra() {
    if (!this.nome) return; const L = 1024; this.som ??= new THREE.WebGLRenderTarget(L, L, { depthBuffer: false, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.V.sT.value = this.som.texture;
    this.pinta(this.som, `layout(location=0) out vec4 A;in vec2 u;uniform highp sampler2D hT;uniform vec3 s;float a(vec2 p){vec2 g=(p/${LADO}.+.5)*${N}.-.5;ivec2 i=ivec2(floor(g));vec2 f=fract(g);ivec2 m=ivec2(${N - 1}),z=ivec2(0);return mix(mix(texelFetch(hT,clamp(i,z,m),0).r,texelFetch(hT,clamp(i+ivec2(1,0),z,m),0).r,f.x),mix(texelFetch(hT,clamp(i+ivec2(0,1),z,m),0).r,texelFetch(hT,clamp(i+1,z,m),0).r,f.x),f.y);}
      void main(){vec2 p=(u-.5)*${LADO}.;float h=max(a(p),0.)+4.,t=30.,k=1.;for(int i=0;i<90;i++){vec3 q=vec3(p.x,h,p.y)+s*t;if(q.y>3800.)break;float d=q.y-a(q.xz);k=min(k,.5+d/(t*.05));if(k<=0.)break;t+=max(24.,d*.55)+t*.012;}A=vec4(smoothstep(0.,1.,k));}`, { hT: this.V.hT, s: { value: SOL } });
  }
  material(nome) {
    return new THREE.ShaderMaterial({ uniforms: { ...U, ...this.V, fatorK: { value: 1 } }, fog: false, vertexShader: `
      attribute vec3 no;uniform highp sampler2D hT;uniform sampler2D dT;uniform float fatorK;varying vec3 vP;varying float vH;
      vec2 alt(vec2 p){vec2 g=(p/${LADO}.+.5)*${N}.-.5;ivec2 i=ivec2(floor(g)),m=ivec2(${N - 1}),z=ivec2(0);vec2 f=fract(g);return mix(mix(texelFetch(hT,clamp(i,z,m),0).rg,texelFetch(hT,clamp(i+ivec2(1,0),z,m),0).rg,f.x),mix(texelFetch(hT,clamp(i+ivec2(0,1),z,m),0).rg,texelFetch(hT,clamp(i+1,z,m),0).rg,f.x),f.y);}
      float y0(vec2 p,float l){vec2 a=alt(p);return a.x+textureLod(dT,p/${TD}.,l).r*a.y;}
      void main(){vec2 g=position.xz,p=no.xy+g*no.z;float l=log2(no.z/${M}./3.),y=y0(p,max(l,0.)),d=distance(vec3(p.x,y,p.y),cameraPosition),r=no.z*2.*${K.toFixed(1)}*fatorK,m=smoothstep(.88,1.,d/r);
        if(m>0.){p-=fract(g*${M / 2}.)*2./${M}.*no.z*m;y=mix(y0(p,max(l,0.)),y0(p,max(l+1.,0.)),m);}
        vP=vec3(p.x,y,p.y);vH=y;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      fragmentShader: `varying vec3 vP;varying float vH;uniform sampler2D nT,sT,dT,cT;${AR}${LEITO}
      vec4 tx(vec2 u){return texture2D(dT,u);}
      void main(){vec2 p=vP.xz;float H=vH,dist=distance(vP,cameraPosition);if(H<-70.)discard;vec4 m=texture2D(nT,p/${LADO}.+.5);vec4 d1=tx(p/${TD}.),d2=tx(p.yx/163.+.3),d3=tx(p/29.+.6);
        vec2 s=m.xy+d1.yz*m.a/${TD}.;vec3 N0=normalize(vec3(-s.x,1.,-s.y));float ig=1.-N0.y,n1=tx(p/6100.+.13).a,n2=tx(p/830.+.4).a,n3=d2.a*.6+d3.a*.4;vec4 cop=texture2D(cT,p/210.);
        n1=clamp((n1-.5)*1.9+.5,0.,1.);n2=clamp((n2-.5)*1.9+.5,0.,1.);n3=clamp((n3-.5)*1.9+.5,0.,1.);
        vec3 al=vec3(.3);float copa=0.,ru=.95,neve=0.;${COR[nome]}
        s+=(d2.zy*vec2(1.,1.)*.055+d3.yz*.0085)*(.25+ig*2.4)*(1.-copa)*(1.-neve*.6)+cop.xy*copa*.030;vec3 N=normalize(vec3(-s.x,1.,-s.y)),V=(cameraPosition-vP)/dist;
        float so=texture2D(sT,p/${LADO}.+.5).r*sombraNuvem(vP),nl=max(dot(N,solD),0.);nl=mix(nl,clamp(dot(N,solD)*.75+.25,0.,1.),copa*.6);
        vec3 c=al*(solC*.3183*nl*so+(ambC*.42*(.55+.45*N.y)+solC*.018*max(solD.y,.15)*(.5+.5*n1))*m.b*(1.-copa*(1.-cop.b)*.5));
        vec3 h=normalize(V+solD);c+=solC*so*nl*pow(max(dot(N,h),0.),mix(12.,90.,1.-ru))*(1.-ru)*.22;c+=al*solC*copa*so*pow(max(dot(-V,solD),0.),4.)*.12;
        gl_FragColor=vec4(c,1.);}` });
  }
  /** Altura do chão. Abaixo de zero é mar */
  chao(x, z) {
    const g = (x / LADO + 0.5) * N - 0.5, k = (z / LADO + 0.5) * N - 0.5; if (!this.H || g < 0 || k < 0 || g >= N - 1 || k >= N - 1) return -100; const i = g | 0, j = k | 0, a = g - i, b = k - j, q = (j * N + i) * 2, H = this.H, m = (o) => (H[q + o] * (1 - a) + H[q + 2 + o] * a) * (1 - b) + (H[q + N * 2 + o] * (1 - a) + H[q + N * 2 + 2 + o] * a) * b;
    const u = ((x / TD) * D - 0.5) , v = (z / TD) * D - 0.5, ui = Math.floor(u), vi = Math.floor(v), c = u - ui, d = v - vi, T = this.dH, w = (e, f) => T[(((f % D) + D) % D) * D + (((e % D) + D) % D)]; return m(0) + ((w(ui, vi) * (1 - c) + w(ui + 1, vi) * c) * (1 - d) + (w(ui, vi + 1) * (1 - c) + w(ui + 1, vi + 1) * c) * d) * m(1);
  }
  /** Escolhe os pedaços: finos perto, largos longe, só o que está na tela */
  update(cam) {
    if (!this.piram) return; const f = this.fr.setFromProjectionMatrix(this.mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), A = this.nos.array, C = cam.position, kf = K * this.fator; let n = 0; this.malha.material.uniforms.fatorK.value = this.fator;
    const vai = (l, i, j) => {
      const [m, lo, hi] = this.piram[l], a = lo[j * m + i], b = hi[j * m + i]; if (b < -40) return; const T = LADO / m, x = i * T - LADO / 2, z = j * T - LADO / 2; this.bx.min.set(x, a, z); this.bx.max.set(x + T, b, z + T); if (!f.intersectsBox(this.bx)) return;
      if (l > 0 && (T > 6200 || this.bx.distanceToPoint(C) < kf * T)) { for (let q = 0; q < 4; q++) vai(l - 1, i * 2 + (q & 1), j * 2 + (q >> 1)); return; }
      if (n < 700) { A[n * 3] = x; A[n * 3 + 1] = z; A[n * 3 + 2] = T; n++; }
    };
    vai(this.piram.length - 1, 0, 0); this.geo.instanceCount = n; this.nos.clearUpdateRanges(); this.nos.addUpdateRange(0, n * 3); this.nos.needsUpdate = true; this.pedacos = n;
  }
  solta() { this.V.hT.value?.dispose(); this.nor?.dispose(); }
  dispose() { this.solta(); this.som?.dispose(); this.det.dispose(); this.copas.dispose(); this.malha?.material.dispose(); this.geo.dispose(); this.quad.geometry.dispose(); }
}
