import * as THREE from 'three';
import { opt } from './opcoes.js';

// Imagem final: cena em HDR (16 bits por canal) → sombra de contato e raios de sol → desfoque de
// movimento → brilho → adaptação de luz → curva de filme → contraste, cor e nitidez.
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fs, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
// Profundidade gravada → metros à frente da câmera. Abaixo de .02 é a arma em primeira pessoa (ver visao.js)
const FUNDO = 'uniform vec2 nf;float lin(float z){return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}';
const RUIDO = 'float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';

// Fumaça e poeira não gravam profundidade: sem aviso, a sombra de contato do que está atrás apareceria por cima delas,
// desenhando até quem se esconde. O alfa da imagem cai de 1 até TAPA conforme a fumaça cobre, e a sombra some junto.
const TAPA = 0.55;
export const tapaSombra = (m) => Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, blendAlpha: TAPA });

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.samples = 4;
    this.bloomOn = true;
    this.aoN = 8; // amostras da sombra de contato (0 desliga)
    this.raiosOn = true;
    this.sol = null; // direção do sol no mundo, para os raios
    // ao: força da sombra de contato; alcance: raio dela em metros; longe: até onde ela vai; raios: força dos raios de sol
    this.look = { exposure: 1, contrast: 1.12, saturation: 1.06, bloom: 0.05, vignette: 0.28, adapt: 0.3, ao: 1, raios: 0, nitidez: 0.35, tint: new THREE.Color(1, 1, 1), shadow: new THREE.Color(0.0, 0.0, 0.0) };
    this.aoRaio = 1; this.aoLonge = 90;
    this.prev = new THREE.Matrix4();
    this.vp = new THREE.Matrix4();
    this.nf = new THREE.Vector2(0.1, 1000);
    this.down = pass({ t: { value: null }, p: { value: new THREE.Vector2() }, first: { value: 0 } }, `
      varying vec2 u;uniform sampler2D t;uniform vec2 p;uniform float first;
      vec3 s(vec2 o){vec3 c=texture2D(t,u+o*p).rgb;return first>.5?min(c,vec3(24.)):c;}
      float w(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b))*first);}
      void main(){vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0));
        float A=w(a),B=w(b),C=w(c),D=w(d),E=w(e)*2.;gl_FragColor=vec4((a*A+b*B+c*C+d*D+e*E)/(A+B+C+D+E),1.);}`);
    this.up = pass({ t: { value: null }, p: { value: new THREE.Vector2() } }, `
      varying vec2 u;uniform sampler2D t;uniform vec2 p;
      void main(){vec3 c=texture2D(t,u).rgb*4.;
        vec2 a=vec2(p.x*1.4,0.),b=vec2(0.,p.y*1.4),e=vec2(p.x,-p.y);
        c+=(texture2D(t,u+a).rgb+texture2D(t,u-a).rgb+texture2D(t,u+b).rgb+texture2D(t,u-b).rgb)*2.+texture2D(t,u+p).rgb+texture2D(t,u-p).rgb+texture2D(t,u+e).rgb+texture2D(t,u-e).rgb;
        gl_FragColor=vec4(c/16.*.62,1.);}`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    // Sombra de contato em meia resolução: quanto do espaço em volta do ponto está tapado
    this.ao = pass({ d: { value: null }, nf: { value: this.nf }, tg: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, raio: { value: 1 }, longe: { value: 90 }, N: { value: 8 } }, `
      varying vec2 u;uniform sampler2D d;uniform vec2 tg,px;uniform float raio,longe;uniform int N;${FUNDO}${RUIDO}
      // O centro do ponto de meia resolução cai na quina entre quatro pixels: escolhe sempre o mesmo, senão a profundidade não bate com a posição
      vec2 cen(vec2 q){return clamp((floor(q/px+.01)+.5)*px,px*.5,1.-px*.5);}
      vec3 pos(vec2 q){q=cen(q);float l=lin(texture2D(d,q).r);return vec3((q*2.-1.)*tg*l,-l);}
      void main(){float z=texture2D(d,cen(u)).r;vec3 p=pos(u);float D=-p.z;
        if(z<.02||D>longe){gl_FragColor=vec4(1.,D,0.,1.);return;}
        vec3 l=p-pos(u-vec2(px.x,0.)),r=pos(u+vec2(px.x,0.))-p,b=p-pos(u-vec2(0.,px.y)),t=pos(u+vec2(0.,px.y))-p;
        vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
        float R=raio*(1.+D*.012),R2=R*R,k=min(R/(D*tg.y)*.5,.16),f=ign(gl_FragCoord.xy)*6.2832,s=0.,asp=tg.y/tg.x;
        for(int i=0;i<16;i++){if(i>=N)break;float a=(float(i)+.5)/float(N),g=a*17.6+f;vec2 q=u+vec2(cos(g)*asp,sin(g))*k*a;
          if(texture2D(d,cen(q)).r<.02)continue;vec3 v=pos(q)-p;float vv=dot(v,v),vn=dot(v,n)-.012-D*.0016,w=max(R2-vv,0.)/R2;s+=w*w*w*max(vn/(sqrt(vv)*.6+.03*R+vv/R),0.);}
        gl_FragColor=vec4(mix(clamp(1.-s*1.55/float(N),0.,1.),1.,smoothstep(longe*.55,longe,D)),D,0.,1.);}`);
    this.aoLimpa = pass({ t: { value: null }, p: { value: new THREE.Vector2() } }, `
      varying vec2 u;uniform sampler2D t;uniform vec2 p;
      void main(){vec2 c=texture2D(t,u).rg;float s=c.r,w=1.;
        for(int i=-3;i<=3;i++){if(i==0)continue;vec2 q=texture2D(t,u+p*float(i)).rg;float k=exp(-float(i*i)*.12)*max(0.,1.-abs(q.g-c.g)/(.03*c.g+.05));s+=q.r*k;w+=k;}
        gl_FragColor=vec4(s/w,c.g,0.,1.);}`);
    // Raios de sol: caminha de cada ponto até o sol contando quanto céu aparece
    this.raios = pass({ d: { value: null }, s: { value: new THREE.Vector3() }, asp: { value: 1 } }, `
      varying vec2 u;uniform sampler2D d;uniform vec3 s;uniform float asp;${RUIDO}
      void main(){vec2 e=(u-s.xy)*vec2(asp,1.);float L=length(e),h=exp(-L*L*1.7)*s.z;if(h<.004){gl_FragColor=vec4(0.);return;}
        vec2 v=(s.xy-u)*min(1.,.62/max(L,1e-4))/24.,q=u+v*ign(gl_FragCoord.xy);float a=0.,w=1.,W=0.;
        for(int i=0;i<24;i++){a+=step(.99999,texture2D(d,q).r)*w;W+=w;w*=.955;q+=v;}
        gl_FragColor=vec4(vec3(a/W*h),1.);}`);
    const U = { t: { value: null }, d: { value: null }, b: { value: null }, tiny: { value: null }, oc: { value: null }, ra: { value: null }, re: { value: new THREE.Matrix4() }, amt: { value: 0 }, asp: { value: 1 }, bloom: { value: 0 }, time: { value: 0 }, SAMP: { value: 9 }, px: { value: new THREE.Vector2() }, opx: { value: new THREE.Vector2() }, rpx: { value: new THREE.Vector2() }, nf: { value: this.nf }, nev: { value: new THREE.Vector3() }, fx: { value: 0 }, solCor: { value: new THREE.Color(1, 0.86, 0.66) } };
    for (const k in this.look) U['k_' + k] = { value: this.look[k] };
    this.final = pass(U, `
      varying vec2 u;uniform sampler2D t,d,b,tiny,oc,ra;uniform mat4 re;uniform float amt,asp,bloom,time,fx;uniform int SAMP;uniform vec2 px,opx,rpx;uniform vec3 solCor,nev;
      uniform float k_exposure,k_contrast,k_saturation,k_bloom,k_vignette,k_adapt,k_ao,k_raios,k_nitidez;uniform vec3 k_tint,k_shadow;${FUNDO}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 film(vec3 x){ // curva ACES (Stephen Hill)
        x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x;
        vec3 a=x*(x+.0245786)-.000090537,c=x*(.983729*x+.432951)+.238081;x=a/c;
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
      // Vizinhos lidos já comprimidos: uma luz forte não estoura a média
      vec3 T(vec2 q){vec3 c=max(texture2D(t,q).rgb,0.);return c/(1.+max(c.r,max(c.g,c.b)));}
      vec3 iT(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-4);}
      float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
      // Serrilhado (FXAA) e nitidez numa passada só
      vec3 limpa(vec2 q,float nit){
        vec3 m=T(q),n=T(q+vec2(0.,px.y)),s=T(q-vec2(0.,px.y)),l=T(q+vec2(px.x,0.)),o=T(q-vec2(px.x,0.)),mi=min(m,min(min(n,s),min(l,o))),ma=max(m,max(max(n,s),max(l,o))),r=m;
        if(fx>.5){
          float a=lu(T(q+vec2(-px.x,px.y))),b=lu(T(q+px)),c=lu(T(q-px)),e=lu(T(q+vec2(px.x,-px.y))),M=lu(m),lo=min(M,min(min(a,b),min(c,e))),hi=max(M,max(max(a,b),max(c,e)));
          if(hi-lo>max(.02,hi*.09)){vec2 v=vec2(-((a+b)-(c+e)),(a+c)-(b+e));float k=max((a+b+c+e)*.03125,.0078);v=clamp(v/(min(abs(v.x),abs(v.y))+k),-8.,8.)*px;
            vec3 A=.5*(T(q-v*.16667)+T(q+v*.16667)),B=A*.5+.25*(T(q-v*.5)+T(q+v*.5));float y=lu(B);r=y<lo||y>hi?A:B;}
        }
        vec3 z=(n+s+l+o)*.25;r+=clamp((m-z)*nit,-.12,.12);return iT(clamp(r,mi*.92,min(ma*1.04+.002,vec3(.9985))));}
      // Traz a sombra de contato para a resolução cheia sem vazar de um objeto para outro
      float contato(float z){vec2 q=u/opx-.5,i=floor(q),f=q-i;float s=0.,w=0.;
        for(int k=0;k<4;k++){vec2 o=vec2(k&1,k>>1),r=texture2D(oc,(i+o+.5)*opx).rg,g=mix(1.-f,f,o);float e=(g.x*g.y+.01)/(.004+abs(r.g-z)/max(z,.01));s+=r.r*e;w+=e;}return s/w;}
      void main(){
        vec4 c0=texture2D(t,u);float zb=texture2D(d,u).r;vec3 c=limpa(u,k_nitidez);
        if(k_ao>0.&&zb>.02&&zb<.99999){float m=lin(zb),n=m*nev.z,a=contato(m); // some na névoa e atrás de fumaça
          a=mix(1.,a,(1.-smoothstep(nev.x,nev.y,m))*exp(-n*n)*(c0.a<.25?1.:clamp((c0.a-${TAPA})/${(1 - TAPA).toFixed(2)},0.,1.)));float y=dot(c,vec3(.2126,.7152,.0722))*k_exposure;c*=mix(vec3(1.),mix(vec3(a),vec3(1.),.10*vec3(1.2,1.,.8)*(1.-a)),k_ao*(1.-.45*smoothstep(.35,1.6,y)));}
        if(amt>0.&&c0.a>.5){
          vec4 q=re*vec4(vec3(u,zb)*2.-1.,1.);
          vec2 v=(u-(q.xy/q.w*.5+.5))*amt;v.x*=asp;float l=length(v);v*=min(1.,.055/max(l,1e-5));v.x/=asp;
          if(l>.0012){float j=h(gl_FragCoord.xy+fract(time)*61.)-.5,W=1.;
            for(int i=0;i<13;i++){if(i>=SAMP)break;float f=(float(i)+.5+j)/float(SAMP)-.5;vec4 s=texture2D(t,u+v*f);float w=step(.5,s.a);c+=s.rgb*w;W+=w;}c/=W;}
        }
        if(k_raios>0.){ // o ar na frente do que está perto é pouco: o raio aparece mais ao longe
          vec2 e=rpx*.75;float r=(texture2D(ra,u+e).r+texture2D(ra,u-e).r+texture2D(ra,u+vec2(e.x,-e.y)).r+texture2D(ra,u+vec2(-e.x,e.y)).r)*.25;c+=solCor*r*k_raios*(zb>.99999?.45:1.-.88*exp(-lin(max(zb,.02))*.022));}
        if(bloom>0.)c=mix(c,texture2D(b,u).rgb,k_bloom);
        float ex=k_exposure;
        if(bloom>0.){vec3 m=(texture2D(tiny,vec2(.5)).rgb*2.+texture2D(tiny,vec2(.25,.4)).rgb+texture2D(tiny,vec2(.75,.4)).rgb)*.25;ex*=mix(1.,clamp(.42/max(dot(m,vec3(.2126,.7152,.0722)),.02),.45,2.4),k_adapt);}
        c=film(c*ex*k_tint*1.6);
        float g=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(g),c,k_saturation+(1.-g)*.06);
        c=mix(c,c*c*(3.-2.*c),clamp((k_contrast-1.)*2.2,0.,1.));
        c+=k_shadow*(1.-g)*(1.-g);
        vec2 z=(u-.5)*vec2(asp,1.)/max(asp,1.)*1.9;c*=1.-k_vignette*smoothstep(.35,1.35,length(z));
        c=clamp(c,0.,1.);
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
        c+=(h(gl_FragCoord.xy+fract(time*7.))-.5)*.010;
        gl_FragColor=vec4(c,1.);}`, { defines: {} });
  }
  resize(w, h) { // tamanho real em pixels
    if (this.w === w && this.h === h && this.made === this.samples) return;
    Object.assign(this, { w, h, made: this.samples });
    this.free();
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.mips = [];
    let a = w, b = h;
    for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); }
    const alvo = (d, o) => new THREE.WebGLRenderTarget(Math.max(2, Math.ceil(w / d)), Math.max(2, Math.ceil(h / d)), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.oc = [0, 1].map(() => alvo(2, { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.ra = alvo(4);
  }
  free() { this.main?.depthTexture.dispose(); this.main?.dispose(); for (const m of [...(this.mips || []), ...(this.oc || []), this.ra]) m?.dispose(); }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  cutBlur() { this.skip = true; }

  contato(camera) {
    const A = this.ao.uniforms, L = this.aoLimpa.uniforms, [a, b] = this.oc, e = camera.projectionMatrix.elements;
    A.d.value = this.main.depthTexture; A.tg.value.set(1 / e[0], 1 / e[5]); A.px.value.set(1 / this.w, 1 / this.h); A.raio.value = this.aoRaio; A.longe.value = this.aoLonge; A.N.value = this.aoN; this.draw(this.ao, a);
    L.t.value = a.texture; L.p.value.set(1 / a.width, 0); this.draw(this.aoLimpa, b); L.t.value = b.texture; L.p.value.set(0, 1 / a.height); this.draw(this.aoLimpa, a);
  }
  /** Devolve a força dos raios neste quadro: some quando o sol fica fora do campo de visão */
  luzes(camera) {
    if (!this.raiosOn || !this.sol || !(this.look.raios > 0)) return 0;
    const e = camera.matrixWorldInverse.elements, { x, y, z } = this.sol, vz = -(e[2] * x + e[6] * y + e[10] * z); if (vz < 0.12) return 0;
    const p = camera.projectionMatrix.elements, S = this.raios.uniforms, vx = e[0] * x + e[4] * y + e[8] * z, vy = e[1] * x + e[5] * y + e[9] * z;
    S.s.value.set((p[0] * vx) / vz * 0.5 + 0.5, (p[5] * vy) / vz * 0.5 + 0.5, Math.min(1, (vz - 0.12) * 2.2)); S.d.value = this.main.depthTexture; S.asp.value = this.w / this.h; this.draw(this.raios, this.ra); return this.look.raios;
  }

  // Com MSAA, o three junta as amostras no fim de cada render e joga fora as originais. Quando ainda falta desenhar
  // a arma por cima, isso custava uma junção a mais por quadro e deixava o fundo dela por conta da placa de vídeo.
  // Sem amostras no alvo, ele pula essa etapa; quem escolhe o alvo já passou (ver o constructor de Shell)
  depoisDaSombra() { if (this.segura) this.main.samples = 0; }
  // `after` desenha por cima na mesma imagem HDR (braços e arma)
  render(scene, camera, dt, time, after) {
    if (import.meta.env.DEV && window.__cego) return;
    const r = this.r;
    r.autoClear = true;
    r.setRenderTarget(this.main);
    this.segura = !!after; r.render(scene, camera); this.segura = false; this.main.samples = this.samples;
    if (after) { r.autoClear = false; after(r); }
    r.autoClear = false;
    const F = this.final.uniforms;
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    F.re.value.copy(this.vp).invert().premultiply(this.prev);
    this.prev.copy(this.vp); this.nf.set(camera.near, camera.far);
    // Obturador de meio quadro a 60 FPS, igual em qualquer taxa
    F.amt.value = this.skip ? 0 : opt.blur * 0.9 * Math.min(1.5, 1 / 60 / Math.max(dt, 1e-3));
    this.skip = false;
    const ao = this.aoN > 0 && this.look.ao > 0; if (ao) this.contato(camera);
    const raios = this.luzes(camera);
    if (this.bloomOn) {
      const D = this.down.uniforms, U = this.up.uniforms;
      let src = this.main;
      this.mips.forEach((m, i) => { D.t.value = src.texture; D.p.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      F.tiny.value = this.mips.at(-1).texture;
      for (let i = this.mips.length - 2; i > 1; i--) { U.t.value = this.mips[i].texture; U.p.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.draw(this.up, this.mips[i - 1]); }
      F.b.value = this.mips[1].texture; // um quarto da tela basta: o brilho é só um borrão somado por cima
    }
    F.bloom.value = this.bloomOn ? 1 : 0;
    for (const k in this.look) F['k_' + k].value = this.look[k];
    const nv = scene.fog; if (nv?.isFog) F.nev.value.set(nv.near, nv.far, 0); else F.nev.value.set(1e8, 1e9, nv?.density || 0);
    if (!ao) F.k_ao.value = 0; F.k_raios.value = raios; F.fx.value = this.samples ? 0 : 1;
    F.oc.value = this.oc[0].texture; F.ra.value = this.ra.texture; F.px.value.set(1 / this.w, 1 / this.h); F.opx.value.set(1 / this.oc[0].width, 1 / this.oc[0].height); F.rpx.value.set(1 / this.ra.width, 1 / this.ra.height);
    F.t.value = this.main.texture; F.d.value = this.main.depthTexture; F.asp.value = this.w / this.h; F.time.value = time % 100;
    this.draw(this.final, null);
    r.autoClear = true;
  }
}
