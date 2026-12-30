import * as THREE from 'three';
import { opt } from './opcoes.js';
import { Luz } from './luz.js';

// Imagem final: cena em HDR (16 bits por canal) → cantos, contato e luz no ar (luz.js) → raios de sol → desfoque de
// movimento → brilho → adaptação de luz → curva de filme → contraste, cor e nitidez.
// Alfa 2 no alvo marca peça nítida (arma, carro do jogador): o desfoque de movimento pula
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fs, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
// Profundidade gravada → metros à frente da câmera. Abaixo de .02 é a arma em primeira pessoa (ver ultima-rodada/viewmodel/desenho.js)
const FUNDO = 'uniform vec2 nf;float lin(float z){return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}';
const RUIDO = 'float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';

// Curva de filme e acerto de cor: iguais na passada final cheia e na leve
const COR = `      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 film(vec3 x){ // curva ACES (Stephen Hill)
        x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x;
        vec3 a=x*(x+.0245786)-.000090537,c=x*(.983729*x+.432951)+.238081;x=a/c;
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}`;
const FIM = `        c=film(c*ex*k_tint*1.6);
        float g=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(g),c,k_saturation+(1.-g)*.06);
        c=mix(c,c*c*(3.-2.*c),clamp((k_contrast-1.)*2.2,0.,1.));
        c+=k_shadow*(1.-g)*(1.-g);
        vec2 z=(u-.5)*vec2(asp,1.)/max(asp,1.)*1.9;c*=1.-k_vignette*smoothstep(.35,1.35,length(z));
        c=clamp(c,0.,1.);
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
        c+=(h(gl_FragCoord.xy+fract(time*7.))-.5)*.010;`;
// Fumaça e poeira não gravam profundidade: sem aviso, a sombra de contato do que está atrás apareceria por cima delas,
// desenhando até quem se esconde. O alfa da imagem cai de 1 até TAPA conforme a fumaça cobre, e a sombra some junto.
export const TAPA = 0.55;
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
    this.leve = false; this.onze = !!renderer.getContext().getExtension('EXT_color_buffer_float'); // versão leve (shared/leve.js): quem liga é o jogo, com `poeLeve`
    this.bloomOn = true;
    this.raiosOn = true;
    this.sol = null; // direção do sol no mundo, para os raios
    // raios: força dos raios de sol; nitidez: quanto a imagem é afiada no fim
    this.look = { exposure: 1, contrast: 1.12, saturation: 1.06, bloom: 0.05, vignette: 0.28, adapt: 0.3, raios: 0, nitidez: 0.35, tint: new THREE.Color(1, 1, 1), shadow: new THREE.Color(0.0, 0.0, 0.0) };
    this.luz = new Luz(this);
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
    // Raios de sol: caminha de cada ponto até o sol contando quanto céu aparece
    this.raios = pass({ d: { value: null }, s: { value: new THREE.Vector3() }, asp: { value: 1 } }, `
      varying vec2 u;uniform sampler2D d;uniform vec3 s;uniform float asp;${RUIDO}
      void main(){vec2 e=(u-s.xy)*vec2(asp,1.);float L=length(e),h=exp(-L*L*1.7)*s.z;if(h<.004){gl_FragColor=vec4(0.);return;}
        vec2 v=(s.xy-u)*min(1.,.62/max(L,1e-4))/24.,q=u+v*ign(gl_FragCoord.xy);float a=0.,w=1.,W=0.;
        for(int i=0;i<24;i++){a+=step(.99999,texture2D(d,q).r)*w;W+=w;w*=.955;q+=v;}
        gl_FragColor=vec4(vec3(a/W*h),1.);}`);
    const U = { t: { value: null }, d: { value: null }, b: { value: null }, tiny: { value: null }, ra: { value: null }, re: { value: new THREE.Matrix4() }, amt: { value: 0 }, asp: { value: 1 }, bloom: { value: 0 }, time: { value: 0 }, SAMP: { value: 9 }, px: { value: new THREE.Vector2() }, rpx: { value: new THREE.Vector2() }, nf: { value: this.nf }, fx: { value: 0 }, solCor: { value: new THREE.Color(1, 0.86, 0.66) } };
    for (const k in this.look) U['k_' + k] = { value: this.look[k] };
    this.final = pass(U, `
      varying vec2 u;uniform sampler2D t,d,b,tiny,ra;uniform mat4 re;uniform float amt,asp,bloom,time,fx;uniform int SAMP;uniform vec2 px,rpx;uniform vec3 solCor;
      uniform float k_exposure,k_contrast,k_saturation,k_bloom,k_vignette,k_adapt,k_raios,k_nitidez;uniform vec3 k_tint,k_shadow;${FUNDO}
${COR}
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
      void main(){
        vec4 c0=texture2D(t,u);float zb=texture2D(d,u).r;vec3 c=limpa(u,k_nitidez);
        if(amt>0.&&c0.a<1.5){
          vec4 q=re*vec4(vec3(u,zb)*2.-1.,1.);
          vec2 v=(u-(q.xy/q.w*.5+.5))*amt;v.x*=asp;float l=length(v);v*=min(1.,.055/max(l,1e-5));v.x/=asp;
          if(l>.0012){float j=h(gl_FragCoord.xy+fract(time)*61.)-.5,W=1.;
            for(int i=0;i<13;i++){if(i>=SAMP)break;float f=(float(i)+.5+j)/float(SAMP)-.5;vec4 s=texture2D(t,u+v*f);float w=step(s.a,1.5);c+=s.rgb*w;W+=w;}c/=W;}
        }
        if(k_raios>0.){ // o ar na frente do que está perto é pouco: o raio aparece mais ao longe
          vec2 e=rpx*.75;float r=(texture2D(ra,u+e).r+texture2D(ra,u-e).r+texture2D(ra,u+vec2(e.x,-e.y)).r+texture2D(ra,u+vec2(-e.x,e.y)).r)*.25;c+=solCor*r*k_raios*(zb>.99999?.45:1.-.88*exp(-lin(max(zb,.02))*.022));}
        if(bloom>0.)c=mix(c,texture2D(b,u).rgb,k_bloom);
        float ex=k_exposure;
        if(bloom>0.){vec3 m=(texture2D(tiny,vec2(.5)).rgb*2.+texture2D(tiny,vec2(.25,.4)).rgb+texture2D(tiny,vec2(.75,.4)).rgb)*.25;ex*=mix(1.,clamp(.42/max(dot(m,vec3(.2126,.7152,.0722)),.02),.45,2.4),k_adapt);}
${FIM}        gl_FragColor=vec4(c,1.);}`, { defines: {} });
    // Placa fraca: cinco leituras por ponto em vez de treze (mais quatro só em borda), sem desfoque de movimento e sem raios
    this.finalLeve = pass(U, `
      varying vec2 u;uniform sampler2D t,b,tiny;uniform float asp,bloom,time;uniform vec2 px;
      uniform float k_exposure,k_contrast,k_saturation,k_bloom,k_vignette,k_adapt,k_nitidez;uniform vec3 k_tint,k_shadow;
${COR}
      vec3 T(vec2 q){vec3 c=max(texture2D(t,q).rgb,0.);return c/(1.+max(c.r,max(c.g,c.b)));}
      float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
      void main(){
        vec3 m=T(u),A=T(u+vec2(-px.x,px.y)),B=T(u+px),C=T(u-px),E=T(u+vec2(px.x,-px.y)),r=m;float a=lu(A),d=lu(B),e=lu(C),f=lu(E),M=lu(m),lo=min(M,min(min(a,d),min(e,f))),hi=max(M,max(max(a,d),max(e,f)));
        if(hi-lo>max(.03,hi*.11)){vec2 v=vec2(-((a+d)-(e+f)),(a+e)-(d+f));v=clamp(v/(min(abs(v.x),abs(v.y))+max((a+d+e+f)*.03125,.0078)),-8.,8.)*px;
          vec3 x=.5*(T(u-v*.16667)+T(u+v*.16667)),y=x*.5+.25*(T(u-v*.5)+T(u+v*.5));float k=lu(y);r=k<lo||k>hi?x:y;}
        r=clamp(r+clamp((m-(A+B+C+E)*.25)*k_nitidez*.8,-.1,.1),0.,.9985);vec3 c=r/(1.-max(r.r,max(r.g,r.b)));float ex=k_exposure;
        if(bloom>0.){c=mix(c,texture2D(b,u).rgb,k_bloom);ex*=mix(1.,clamp(.42/max(dot(texture2D(tiny,vec2(.5)).rgb,vec3(.2126,.7152,.0722)),.02),.45,2.4),k_adapt);}
${FIM}
        gl_FragColor=vec4(c,1.);}`);
  }
  poeLeve(v) { if (this.leve === v) return; this.leve = v; if (this.w) this.resize(this.w, this.h); this.cutBlur(); }
  resize(w, h) { // tamanho real em pixels
    const leve = !!this.leve && this.onze; if (this.w === w && this.h === h && this.made === this.samples && this.feitaLeve === leve) return;
    Object.assign(this, { w, h, made: this.samples, feitaLeve: leve });
    this.free();
    const f = leve ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType }; // sem alfa, metade da memória por ponto: na placa integrada é o que mais pesa
    this.main = new THREE.WebGLRenderTarget(w, h, { ...f, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.luz.tamanho(w, h);
    this.mips = [];
    let a = w, b = h;
    for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...f, depthBuffer: false })); }
    this.ra = new THREE.WebGLRenderTarget(Math.max(2, Math.ceil(w / 4)), Math.max(2, Math.ceil(h / 4)), { type: THREE.HalfFloatType, depthBuffer: false });
  }
  free() { this.main?.depthTexture.dispose(); this.main?.dispose(); this.luz.livra(); for (const m of [...(this.mips || []), this.ra]) m?.dispose(); }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  cutBlur() { this.skip = true; }
  /** Compila todos os passes de tela de uma vez. Antes, cada um travava o quadro em que aparecia pela primeira vez */
  aquece() { for (const m of [...this.luz.passes, ...(this.volume?.passes || []), this.raios, this.down, this.up, this.leve ? this.finalLeve : this.final]) { this.quad.material = m; this.r.compile(this.scene, this.cam); } }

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
  // `after` desenha por cima na mesma imagem HDR (braços e arma). `antes` grava só a profundidade do que `after` vai desenhar:
  // o cenário tapado pela arma, até um quarto da tela, não chega a ser pintado
  render(scene, camera, dt, time, after, antes) {
    if (import.meta.env.DEV && window.__cego) return;
    const r = this.r;
    r.autoClear = true;
    r.setRenderTarget(this.main);
    this.segura = !!after;
    if (antes) { antes(r); this.main.samples = this.samples; r.setRenderTarget(this.main); r.autoClearDepth = false; }
    r.render(scene, camera); r.autoClearDepth = true; this.segura = false; this.main.samples = this.samples;
    if (after) { r.autoClear = false; after(r); }
    r.autoClear = false;
    const nv = scene.fog, N = this.luz.nevoa; if (nv?.isFog) N.set(nv.near, nv.far, 0); else N.set(1e8, 1e9, nv?.density || 0);
    let feita = this.luz.liga ? this.luz.aplica(camera, this.main) : this.main;
    if (this.volume?.liga) feita = this.volume.aplica(this, camera, feita); // fumaça com volume: entra depois dos cantos escuros, para eles não aparecerem por cima
    const F = this.final.uniforms;
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    F.re.value.copy(this.vp).invert().premultiply(this.prev);
    this.prev.copy(this.vp); this.nf.set(camera.near, camera.far);
    // Obturador de meio quadro a 60 FPS, igual em qualquer taxa
    F.amt.value = this.skip ? 0 : opt.blur * 0.9 * Math.min(1.5, 1 / 60 / Math.max(dt, 1e-3));
    this.skip = false;
    const raios = this.luzes(camera);
    if (this.bloomOn) {
      const D = this.down.uniforms, U = this.up.uniforms;
      let src = feita;
      this.mips.forEach((m, i) => { D.t.value = src.texture; D.p.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      F.tiny.value = this.mips.at(-1).texture;
      for (let i = this.mips.length - 2; i > 1; i--) { U.t.value = this.mips[i].texture; U.p.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.draw(this.up, this.mips[i - 1]); }
      F.b.value = this.mips[1].texture; // um quarto da tela basta: o brilho é só um borrão somado por cima
    }
    F.bloom.value = this.bloomOn ? 1 : 0;
    for (const k in this.look) F['k_' + k].value = this.look[k];
    F.k_raios.value = raios; F.fx.value = this.samples ? 0 : 1; F.ra.value = this.ra.texture; F.px.value.set(1 / this.w, 1 / this.h); F.rpx.value.set(1 / this.ra.width, 1 / this.ra.height);
    F.t.value = feita.texture; F.d.value = this.main.depthTexture; F.asp.value = this.w / this.h; F.time.value = time % 100;
    this.draw(this.leve ? this.finalLeve : this.final, null);
    r.autoClear = true;
  }
}
