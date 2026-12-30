import * as THREE from 'three';
import { LINEAR, passe } from '../../shared/luz.js';
import { RUIDO } from '../../shared/receitas.js';

// Céu, ar e nuvens. As nuvens têm volume de verdade: cada ponto da tela caminha por dentro delas somando quanto tapam
// e quanta luz do sol chega ali. O ar entre a câmera e o que está longe também é calculado aqui, para tudo de uma vez.
const v3 = (...a) => ({ value: new THREE.Vector3(...a) }), v4 = (...a) => ({ value: new THREE.Vector4(...a) });
export const SOL = new THREE.Vector3(0, 1, 0);
/** Valores lidos por céu, nuvens, terreno, mar e efeitos. solC: cor e força do sol; ambC: luz que vem do céu; arK: densidade, altura em que o ar rareia; nuvP: base, topo, cobertura, espessura */
export const U = {
  solD: { value: SOL }, solC: v3(), ambC: v3(), cHor: v3(), cZen: v3(), cBri: v4(), cArr: v4(), cSol: v3(), arK: { value: new THREE.Vector2(5e-5, 1500) }, noite: { value: 0 }, raio: { value: 0 },
  nuvW: { value: null }, ruA: { value: null }, ruB: { value: null }, nuvP: v4(1400, 3900, 0.5, 1), vento: { value: new THREE.Vector2() }, tempo: { value: 0 }, olhoW: v3(),
};
const TILE = 52000; // de quantos em quantos metros o desenho das nuvens se repete

// sol: direção; forca: luz direta; nuvem: [base, topo, cobertura, espessura]; ar: névoa
export const HORAS = {
  manha: { nome: 'Manhã', sol: [0.52, 0.62, -0.58], luz: [1, 0.93, 0.82], forca: 5.2, amb: [0.42, 0.62, 0.95], ambF: 0.9, chao: 0x6f7f86, nuvem: [1500, 3700, 0.46, 1], ar: [4.2e-5, 1500], noite: 0,
    cHor: [0.56, 0.72, 0.86], cZen: [0.035, 0.145, 0.42], cBri: [1, 0.86, 0.66, 0.35], cArr: [0, 0, 0, 0], cSol: [1, 0.9, 0.7], look: { exposure: 0.8, contrast: 1.17, saturation: 1.05, bloom: 0.045, adapt: 0.25, raios: 0.12 }, tint: [1.0, 1, 1] },
  tarde: { nome: 'Fim de tarde', sol: [-0.72, 0.17, -0.66], luz: [1, 0.55, 0.26], forca: 5.4, amb: [0.42, 0.42, 0.72], ambF: 0.62, chao: 0x6a5250, nuvem: [1500, 4100, 0.5, 1], ar: [5.6e-5, 1300], noite: 0,
    cHor: [0.62, 0.42, 0.36], cZen: [0.055, 0.115, 0.31], cBri: [1.7, 0.72, 0.24, 0.62], cArr: [1.55, 0.62, 0.2, 0.92], cSol: [1, 0.55, 0.22], look: { exposure: 0.92, contrast: 1.2, saturation: 1.07, bloom: 0.065, adapt: 0.3, raios: 0.3 }, tint: [1.03, 0.995, 0.965] },
  tempestade: { nome: 'Tempestade', sol: [0.4, 0.5, -0.75], luz: [0.86, 0.92, 1], forca: 1.7, amb: [0.5, 0.58, 0.68], ambF: 0.36, chao: 0x3d464b, nuvem: [1100, 4600, 0.72, 1.3], ar: [9.5e-5, 1700], noite: 0.15, raios: 1,
    cHor: [0.27, 0.315, 0.35], cZen: [0.06, 0.085, 0.12], cBri: [0.5, 0.55, 0.6, 0.3], cArr: [0, 0, 0, 0], cSol: [0.5, 0.55, 0.6], look: { exposure: 1.12, contrast: 1.2, saturation: 0.94, bloom: 0.06, adapt: 0.35, raios: 0 }, tint: [0.98, 1, 1.02] },
  noite: { nome: 'Noite de lua', sol: [-0.5, 0.46, -0.72], luz: [0.6, 0.74, 1], forca: 0.95, amb: [0.16, 0.24, 0.46], ambF: 0.3, chao: 0x0c1220, nuvem: [1300, 3600, 0.44, 1], ar: [4.6e-5, 1400], noite: 1,
    cHor: [0.05, 0.075, 0.13], cZen: [0.006, 0.012, 0.036], cBri: [0.2, 0.26, 0.42, 0.5], cArr: [0, 0, 0, 0], cSol: [0.12, 0.15, 0.23], look: { exposure: 1.3, contrast: 1.16, saturation: 1.02, bloom: 0.09, adapt: 0.25, raios: 0.1 }, tint: [0.99, 1, 1.03] },
};

export const AR = /* glsl */ `
uniform vec3 solD,solC,ambC,cHor,cZen,cSol,olhoW;uniform vec4 cBri,cArr,nuvP;uniform vec2 arK,vento;uniform float noite,tempo,raio;uniform sampler2D nuvW;
vec3 ceu(vec3 v){float y=max(v.y,0.),s=max(dot(v,solD),0.);
  vec3 c=mix(cHor,cZen,pow(smoothstep(0.,.78,y),.5));
  if(cArr.w>0.){float a=.5+.5*dot(normalize(v.xz+1e-5),normalize(solD.xz));c=mix(c,cArr.rgb,cArr.w*exp(-y*(7.5-4.4*a))*(.06+.94*a*a*a*a));}
  c=mix(c,cBri.rgb,pow(s,7.)*cBri.w*(1.-smoothstep(0.,.8,y)*.5));return c;}
// Quanto ar há entre a câmera (altura y0) e um ponto a d metros, dy acima
float arT(float y0,float dy,float d){float a=dy/arK.y;return arK.x*d*exp(-max(y0,0.)/arK.y)*(abs(a)<1e-3?1.:(1.-exp(-a))/a);}
vec3 arCor(vec3 v){return ceu(normalize(vec3(v.x,max(v.y,0.)*.6+.004,v.z)))*mix(1.,.62,smoothstep(0.,-.75,v.y));}
vec3 comAr(vec3 c,vec3 v,float d){vec3 T=exp(-arT(olhoW.y,v.y*d,d)*vec3(.62,.88,1.3));return c*T+arCor(v)*(1.-T);}
vec4 tempoW(vec2 p){return texture2D(nuvW,(p+vento)/${TILE}.);}
float cobre(vec4 w){return clamp((w.r-(1.-nuvP.z))/.34,0.,1.);}
/** Sombra das nuvens no chão, no mar e nos aviões: 1 = sol cheio */
float sombraNuvem(vec3 p){float h=nuvP.x+350.-p.y;if(h<0.)return 1.;vec4 w=tempoW(p.xz+solD.xz/max(solD.y,.12)*h);return 1.-.78*smoothstep(.12,.75,cobre(w))*smoothstep(0.,250.,h);}
`;
const NUVEM = /* glsl */ `
uniform highp sampler3D ruA,ruB;
float rm(float v,float a,float b){return clamp((v-a)/(b-a),0.,1.);}
float nuvem(vec3 p,bool fino){float h=(p.y-nuvP.x)/(nuvP.y-nuvP.x);if(h<=0.||h>=1.)return 0.;
  vec4 w=tempoW(p.xz);float c=cobre(w);if(c<=.01)return 0.;
  float topo=mix(.22,1.,w.g*w.g)*mix(.45,1.,c),pf=smoothstep(0.,.07,h)*smoothstep(topo,topo*.45,h);if(pf<=0.)return 0.;
  vec3 q=vec3(p.x+vento.x,p.y*1.15,p.z+vento.y);float n=texture(ruA,q/3100.).r,d=rm(n,1.-c*pf*1.08,1.)*mix(.55,1.,c);
  if(fino&&d>0.&&d<.75){float e=texture(ruB,q/610.+vec3(0.,-tempo*.004,0.)).r*.68+texture(ruB,q/207.).r*.32;d=rm(d,mix(e,1.-e,clamp(h*5.,0.,1.))*.42*(1.-d*.8),1.);}
  return d*nuvP.w;}
`;

const PERTO = 170; // o que está mais perto que isto (o próprio avião) não corta a conta das nuvens
export class Ar {
  constructor(renderer, luz) {
    this.r = renderer; this.luz = luz; this.passos = 44; this.divide = 2; this.vez = 0; this.fx = new THREE.Scene(); this.fx.matrixWorldAutoUpdate = true; this.antes = new THREE.Matrix4(); this.vp = new THREE.Matrix4();
    this.ruidos();
    const base = { ...luz.base, ...U, inv: { value: new THREE.Matrix4() } }; this.inv = base.inv;
    const mrt = (uni, fs) => { const m = passe(uni, fs); m.glslVersion = THREE.GLSL3; return m; };
    this.anda = mrt({ ...base, passos: { value: 44 }, vez: { value: 0 } }, `
      precision highp sampler3D;layout(location=0) out vec4 A;layout(location=1) out vec4 B;
      varying vec2 u;${LINEAR}${AR}${NUVEM} uniform mat4 inv;uniform int passos;uniform float vez;
      float hg(float m,float g){return (1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
      void main(){
        float b=bruto(u),lim=b<1.?length(ponto(u,b)):1e6;if(lim<${PERTO}.)lim=1e6;
        vec3 D=normalize((inv*vec4(ponto(u,.5),0.)).xyz),O=olhoW;A=vec4(0.);B=vec4(6e4,min(lim,6e4),0.,1.);
        float a=(nuvP.x-O.y)/D.y,c=(nuvP.y-O.y)/D.y,t0=max(min(a,c),0.),t1=max(a,c);if(O.y>nuvP.x&&O.y<nuvP.y)t0=0.;
        t1=min(t1,min(lim,58000.));if(t1<=t0||t0>58000.)return;
        float j=fract(ign(gl_FragCoord.xy)+vez*.61803),t=t0,mu=dot(D,solD),fase=mix(hg(mu,.72),hg(mu,-.18),.48)*.5+.42,T=1.,md=0.,mw=0.,fim=t0;vec3 C=vec3(0.);bool den=false;
        t+=max(90.,t*.055)*j;
        for(int i=0;i<110;i++){if(i>=passos||T<.015||t>t1)break;
          float H=max(${'90.'},t*.055)*(44./float(passos))*1.05;vec3 p=O+D*t;
          if(!den){float d=nuvem(p,false);if(d<=.003){float vazio=cobre(tempoW(p.xz))<.01?1.9:1.;fim=t;t+=H*vazio;continue;}den=true;t=max(t-H*.75,fim)+H*.3*j;p=O+D*t;}
          float d=nuvem(p,true),h=H*.42;if(d<=.002){fim=t;t+=h*1.3;if(nuvem(O+D*t,false)<=.003)den=false;continue;}
          float od=0.,s=0.,l=45.;for(int k=0;k<5;k++){s+=l;od+=nuvem(p+solD*s,k<2)*l*1.3;l*=1.75;if(od>90.)break;}
          float alt=(p.y-nuvP.x)/(nuvP.y-nuvP.x),bz=exp(-od*.021)*.72+exp(-od*.0045)*.28,po=1.-exp(-d*7.-.18);
          vec3 L=solC*bz*fase*po*.62+ambC*(.34+.9*alt)*exp(-d*.5)*1.05+vec3(.8,.9,1.2)*raio*exp(-abs(alt-.35)*4.)*(.25+texture2D(nuvW,p.xz/9000.).r);
          float e=1.-exp(-d*h*.020);C+=T*e*L;md+=t*T*e;mw+=T*e;T*=1.-e;t+=h;}
        float al=1.-T;if(mw>0.)md/=mw;else md=6e4;al*=1.-smoothstep(42000.,57000.,md);C*=1.-smoothstep(42000.,57000.,md);
        vec3 K=exp(-arT(O.y,D.y*md,md)*vec3(.62,.88,1.3));A=vec4(C*K+arCor(D)*(1.-K)*al,al);B=vec4(md,min(lim,6e4),0.,1.);}`);
    // Junta com o quadro anterior, no lugar certo: tira o chuvisco sem borrar
    this.junta = passe({ ...base, a: { value: null }, z: { value: null }, h: { value: null }, pv: { value: this.antes }, novo: { value: 1 } }, `
      varying vec2 u;${LINEAR} uniform sampler2D a,z,h;uniform mat4 inv,pv;uniform vec3 olhoW;uniform float novo;
      void main(){vec4 c=texture2D(a,u);vec3 D=normalize((inv*vec4(ponto(u,.5),0.)).xyz);float d=texture2D(z,u).r;vec4 q=pv*vec4(olhoW+D*min(d,5e4),1.);vec2 e=q.xy/q.w*.5+.5;
        vec4 lo=c,hi=c,m=c;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){if(x==0&&y==0)continue;vec4 v=texture2D(a,u+vec2(x,y)*px);lo=min(lo,v);hi=max(hi,v);m+=v;}m/=9.;
        vec4 g=(hi-lo)*.35+.004;float k=novo;if(q.w<=0.||e.x<0.||e.x>1.||e.y<0.||e.y>1.){k=1.;c=mix(c,m,.6);}
        gl_FragColor=mix(clamp(texture2D(h,e),lo-g,hi+g),c,k);}`);
    this.junta.uniforms.px = { value: new THREE.Vector2() };
    this.poe = passe({ ...base, t: { value: null }, a: { value: null }, z: { value: null }, px2: { value: new THREE.Vector2() } }, `
      precision highp sampler3D;varying vec2 u;varying float aqui;${LINEAR}${AR} uniform sampler2D t,a,z;uniform mat4 inv;uniform vec2 px2;
      void main(){vec4 c=texture2D(t,u);float b=bruto(u);vec3 P=ponto(u,b<1.?b:.5),D=normalize((inv*vec4(P,0.)).xyz);float d=b<1.?length(P):6e4;
        if(b<1.)c.rgb=comAr(c.rgb,D,d);
        if(d<${PERTO}.){float k=1.-exp(-aqui*d*.011);c.rgb=mix(c.rgb,ambC*.8+solC*.16,k);}
        else{vec2 g=u/px2-.5,i=floor(g),r=g-i;vec4 s=vec4(0.);float W=0.,e=min(d,6e4);
          for(int k=0;k<4;k++){vec2 q=vec2(k&1,k>>1),p=(i+q+.5)*px2;vec2 m=mix(1.-r,r,q);float w=(m.x*m.y+.002)*exp(-abs(texture2D(z,p).g-e)/(e*.06+20.))+1e-5;s+=texture2D(a,p)*w;W+=w;}
          s/=W;c.rgb=c.rgb*(1.-s.a)+s.rgb;}
        gl_FragColor=c;}`);
    this.poe.vertexShader = `precision highp sampler3D;${AR}${NUVEM} varying vec2 u;varying float aqui;void main(){u=uv;aqui=nuvem(olhoW,false);gl_Position=vec4(position.xy,0.,1.);}`;
    // Raios de sol: como os de post.js, mas a nuvem também tapa
    this.raios = passe({ d: { value: null }, s: v3(), asp: { value: 1 }, nu: { value: null } }, `
      varying vec2 u;uniform sampler2D d,nu;uniform vec3 s;uniform float asp;float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){vec2 e=(u-s.xy)*vec2(asp,1.);float L=length(e),h=exp(-L*L*1.7)*s.z;if(h<.004){gl_FragColor=vec4(0.);return;}
        vec2 v=(s.xy-u)*min(1.,.62/max(L,1e-4))/24.,q=u+v*ign(gl_FragCoord.xy);float a=0.,w=1.,W=0.;
        for(int i=0;i<24;i++){a+=step(.99999,texture2D(d,q).r)*(1.-texture2D(nu,q).a)*w;W+=w;w*=.955;q+=v;}gl_FragColor=vec4(vec3(a/W*h),1.);}`);
  }
  get liga() { return true; }
  get passes() { return [this.anda, this.junta, this.poe]; }

  // Ruídos em caixa (nuvens grandes e a borda desfiada) e o mapa do tempo, desenhados uma vez pela placa de vídeo
  ruidos() {
    const r = this.r, cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), s = new THREE.Scene(), alvo = r.getRenderTarget(); q.frustumCulled = false; s.add(q);
    const H = `vec3 hh(vec3 c,float n){c=mod(c,n);return vec3(pcg(uvec3(c+.5)))/4294967295.;}
      float gn(vec3 p,float n){vec3 i=floor(p),f=fract(p),w=f*f*f*(f*(f*6.-15.)+10.);float r=0.;for(int k=0;k<8;k++){vec3 o=vec3(k&1,(k>>1)&1,k>>2),g=hh(i+o,n)*2.-1.;vec3 m=mix(1.-w,w,o);r+=dot(g,f-o)*m.x*m.y*m.z;}return r;}
      float wo(vec3 p,float n){vec3 i=floor(p),f=fract(p);float d=1.;for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec3 o=vec3(x,y,z),g=o+hh(i+o,n)-f;d=min(d,dot(g,g));}return 1.-sqrt(d);}`;
    const caixa = (n, frag) => {
      const rt = new THREE.WebGL3DRenderTarget(n, n, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); rt.texture.wrapR = THREE.RepeatWrapping;
      q.material = passe({ k: { value: 0 } }, `varying vec2 u;uniform float k;${RUIDO}${H} void main(){vec3 p=vec3(u,k);${frag}}`); for (let i = 0; i < n; i++) { q.material.uniforms.k.value = (i + 0.5) / n; r.setRenderTarget(rt, i); r.render(s, cam); } q.material.dispose(); return rt;
    };
    this.a = caixa(96, 'float w=wo(p*4.,4.)*.55+wo(p*9.,9.)*.3+wo(p*18.,18.)*.15,g=0.,a=.5;float f=4.;for(int i=0;i<4;i++){g+=gn(p*f,f)*a;f*=2.;a*=.5;}g=clamp(g*1.25+.5,0.,1.);gl_FragColor=vec4(clamp((mix(w,1.,g*.72)-.42)/.52,0.,1.));');
    this.b = caixa(32, 'gl_FragColor=vec4(wo(p*3.,3.)*.55+wo(p*6.,6.)*.3+wo(p*12.,12.)*.15);');
    this.w = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    q.material = passe({}, `varying vec2 u;${RUIDO} void main(){vec2 w=vec2(fb(u,8.,3.,4),fb(u,8.,9.,4))-.5;float g=fb(u,4.,1.,5);vec4 k=cel(u*17.+w*1.6,vec2(17.),5.,1.),m=cel(u*39.+w*2.,vec2(39.),15.,1.);float b=max(1.-k.y*1.35,(1.-m.y*1.5)*.62);
      float c=clamp((g-.5)*1.9+.42+(b-.42)*.62,0.,1.);gl_FragColor=vec4(c,clamp(k.z*.75+(fb(u,11.,21.,3)-.5)*1.1+.12,0.,1.),fb(u,60.,31.,4),fb(u,24.,41.,4));}`);
    r.setRenderTarget(this.w); r.render(s, cam); q.material.dispose(); r.setRenderTarget(alvo); q.geometry.dispose();
    U.ruA.value = this.a.texture; U.ruB.value = this.b.texture; U.nuvW.value = this.w.texture;
    this.mapa = new Uint8Array(1024 * 1024 * 4); r.readRenderTargetPixels(this.w, 0, 0, 1024, 1024, this.mapa);
  }
  /** Quanto sol passa pelas nuvens até o ponto, e se ele está dentro de uma: a mesma conta do shader, no processador */
  cobertura(x, z) { const n = 1024, f = (v) => ((Math.floor((v / TILE) * n) % n) + n) % n, V = U.vento.value, i = (f(z + V.y) * n + f(x + V.x)) * 4, P = U.nuvP.value, c = Math.max(0, Math.min(1, (this.mapa[i] / 255 - (1 - P.z)) / 0.34)); return [c, this.mapa[i + 1] / 255]; }
  dentro(p) { const P = U.nuvP.value, h = (p.y - P.x) / (P.y - P.x); if (h <= 0 || h >= 1) return 0; const [c, g] = this.cobertura(p.x, p.z), topo = (0.22 + 0.78 * g * g) * (0.45 + 0.55 * c); return h < topo * 0.8 ? Math.max(0, c - 0.45) * 1.8 : 0; }
  sombra(p) { const h = U.nuvP.value.x + 350 - p.y; if (h < 0) return 1; const k = h / Math.max(SOL.y, 0.12), [c] = this.cobertura(p.x + SOL.x * k, p.z + SOL.z * k); return 1 - 0.75 * Math.max(0, Math.min(1, (c - 0.12) / 0.63)); }

  tamanho(w, h) {
    const d = this.divide, k = `${w}x${h}/${d}`; if (this.feito === k) return; this.feito = k; this.livra(); const o = { type: THREE.HalfFloatType, depthBuffer: false }, a = Math.ceil(w / d), b = Math.ceil(h / d);
    this.cru = new THREE.WebGLRenderTarget(a, b, { ...o, count: 2 }); this.cru.textures[1].type = THREE.FloatType; this.cru.textures[1].minFilter = this.cru.textures[1].magFilter = THREE.NearestFilter; this.h1 = new THREE.WebGLRenderTarget(a, b, o); this.h2 = new THREE.WebGLRenderTarget(a, b, o); this.saida = new THREE.WebGLRenderTarget(w, h, o);
    this.junta.uniforms.px.value.set(1 / a, 1 / b); this.poe.uniforms.px2.value.set(1 / a, 1 / b); this.novo = true;
  }
  livra() { for (const k of ['cru', 'h1', 'h2', 'saida']) this[k]?.dispose(); }
  /** `corte`: a câmera pulou de lugar, o quadro anterior não serve */
  corte() { this.novo = true; }
  aplica(post, cam, feita) {
    this.tamanho(post.w, post.h); this.luz.le(cam, post.main); this.inv.value.copy(cam.matrixWorld); U.olhoW.value.setFromMatrixPosition(cam.matrixWorld);
    const A = this.anda.uniforms, J = this.junta.uniforms, P = this.poe.uniforms; A.passos.value = this.passos; A.vez.value = this.vez = (this.vez + 1) % 32;
    post.draw(this.anda, this.cru); J.a.value = this.cru.textures[0]; J.z.value = this.cru.textures[1]; J.h.value = this.h1.texture; J.novo.value = this.novo ? 1 : 0.14; post.draw(this.junta, this.h2); [this.h1, this.h2] = [this.h2, this.h1]; this.novo = false;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.antes.copy(this.vp);
    P.t.value = feita.texture; P.a.value = this.h1.texture; P.z.value = this.cru.textures[1]; post.draw(this.poe, this.saida); this.raios.uniforms.nu.value = this.h1.texture;
    // Fumaça, fogo e rastros por cima, conferindo a profundidade ponto a ponto: some macio ao encostar em algo
    FX.zF.value = post.main.depthTexture; FX.nuF.value = this.h1.texture; FX.nzF.value = this.cru.textures[1]; FX.telaF.value.set(post.w, post.h); FX.lenteF.value.copy(this.luz.base.lente.value);
    post.r.autoClear = false; post.r.setRenderTarget(this.saida); post.r.render(this.fx, cam); return this.saida;
  }
  /** Troca a hora do dia */
  hora(id) {
    const H = HORAS[id]; this.H = H; SOL.set(...H.sol).normalize(); for (const k of ['cHor', 'cZen', 'cBri', 'cArr', 'cSol']) U[k].value.set(...H[k]);
    U.solC.value.set(...H.luz).multiplyScalar(H.forca); U.ambC.value.set(...H.amb).multiplyScalar(H.ambF); U.nuvP.value.set(...H.nuvem); U.arK.value.set(...H.ar); U.noite.value = H.noite; U.raio.value = 0; this.novo = true; return H;
  }
  dispose() { this.livra(); for (const m of [...this.passes, this.raios]) m.dispose(); this.a.dispose(); this.b.dispose(); this.w.dispose(); }
}

/** Uniforms e trecho para tudo que é desenhado por cima das nuvens (fogo, fumaça, vapor) */
export const FX = { zF: { value: null }, nuF: { value: null }, nzF: { value: null }, telaF: { value: new THREE.Vector2() }, lenteF: v4(), ...U };
export const FXG = /* glsl */ `${AR} uniform sampler2D zF,nuF,nzF;uniform vec2 telaF;uniform vec4 lenteF;
float ve(float z,float macio){vec2 q=gl_FragCoord.xy/telaF;float b=texture2D(zF,q).r,f=b>=1.?1e6:lenteF.z*lenteF.w/(lenteF.w-b*(lenteF.w-lenteF.z)),k=clamp((f-z)/macio,0.,1.);if(k<=0.)return 0.;float n=texture2D(nuF,q).a;return k*(1.-n*smoothstep(-.12,.12,(z-texture2D(nzF,q).r)/max(z,1.)));}
`;

/** Cúpula do céu: sol, lua, estrelas, nuvens altas e, abaixo do horizonte, o mar que passa do alcance da malha */
export function cupula() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, marF: MARF },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;${AR} uniform vec3 marF;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return v;}
      vec3 estrelas(vec3 v){vec3 a=abs(v);vec2 q=a.x>a.y&&a.x>a.z?v.yz/a.x:a.y>a.z?v.xz/a.y:v.xy/a.z;q*=54.;vec2 i=floor(q),f=fract(q)-.5;float k=h(i+floor(dot(sign(v)*step(max(a.yzx,a.zxy),a),vec3(3.,7.,11.))));vec2 o=vec2(h(i+3.1),h(i+7.7))-.5;vec3 dv=fwidth(v);float r=length(f-o*.7),w=max(dv.x,max(dv.y,dv.z))*54.;
        return mix(vec3(1.,.82,.62),vec3(.72,.84,1.),h(i+1.3))*step(.6,k)*pow(fract(k*37.),6.)*smoothstep(w*1.1+.012,0.,r)*1.4*(.75+.25*sin(tempo*(2.+k*5.)+k*90.));}
      void main(){vec3 v=normalize(d);if(v.y<0.){float t=max(olhoW.y,2.)/max(-v.y,1e-5);vec3 c=mix(marF,ceu(vec3(v.x,-v.y+.02,v.z)),.02+.98*pow(1.-min(-v.y,1.),5.));gl_FragColor=vec4(comAr(c,v,min(t,4e5)),1.);return;}
        vec3 c=ceu(v);float s=max(dot(v,solD),0.);
        if(noite>.5){c+=estrelas(v)*smoothstep(.0,.3,v.y);float vl=fb(v.xz*2.4+v.y*3.)*smoothstep(.45,.0,abs(dot(v,normalize(vec3(.55,.35,.75)))));c+=vec3(.05,.055,.085)*vl*vl*1.5*smoothstep(.05,.4,v.y);}
        if(v.y>.01){vec2 q=v.xz/(v.y+.09)*.55+vento*2e-5;float f=fb(vec2(q.x*.8+fb(q*1.7)*.7,q.y*2.6)),k=smoothstep(.46,.82,f)*smoothstep(.02,.22,v.y)*.5;c=mix(c,ambC*.5+solC*(.10+.5*pow(s,6.)),k*(1.-.35*noite));}
        float lua=0.;if(noite>.5){vec3 X=normalize(cross(solD,vec3(0.,1.,0.))),Y=cross(X,solD);vec2 m=vec2(dot(v,X),dot(v,Y))/.021;float r=length(m);lua=smoothstep(1.03,.97,r)*step(0.,dot(v,solD))*(.62+.5*smoothstep(.35,.62,fb(m*1.4+9.)))*sqrt(max(1.-r*r*.55,0.));}
        c+=cSol*(noite>.5?lua*22.+pow(s,260.)*1.6+pow(s,14.)*.22:pow(s,3000.)*150.+pow(s,140.)*.8+pow(s,12.)*.16)+vec3(.5,.6,.8)*raio*.25;gl_FragColor=vec4(c,1.);}` }));
  m.frustumCulled = false; m.renderOrder = 10; return m;
}
export const MARF = { value: new THREE.Color(0.01, 0.045, 0.07) };

/** O céu que aparece na lataria e no vidro */
export function ambiente(renderer, chao) {
  const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...U, chao: { value: chao } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;${AR} uniform vec3 chao;void main(){vec3 v=normalize(d);vec3 c=ceu(v);float s=max(dot(v,solD),0.);vec4 w=texture2D(nuvW,v.xz/(abs(v.y)+.16)*.13+.3);float k=smoothstep(.5,.78,w.r)*smoothstep(.03,.2,v.y);c=mix(c,ambC*.6+solC*(.16+.3*s),k*.85);
      vec3 b=chao*(ambC*.8+solC*max(solD.y,0.)*.32);b=mix(b,cHor,exp(-max(-v.y,0.)*7.)*.8);k=smoothstep(.55,.8,texture2D(nuvW,v.xz/(abs(v.y)+.16)*.2+.7).r)*smoothstep(-.03,-.2,v.y);b=mix(b,ambC*.4+solC*.12,k*.6);c=mix(b,c,smoothstep(-.015,.015,v.y));c+=cSol*pow(s,500.)*(noite>.5?3.:40.);gl_FragColor=vec4(c,1.);}` });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 48, 32), m)); const t = pm.fromScene(s); m.dispose(); s.children[0].geometry.dispose(); pm.dispose(); return t;
}
