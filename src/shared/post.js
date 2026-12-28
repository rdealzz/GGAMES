import * as THREE from 'three';
import { opt } from './opcoes.js';
import { Luz } from './luz.js';

// Imagem final: cena em HDR (16 bits por canal) → oclusão, contato e luz no ar (luz.js) → desfoque de
// movimento → brilho → adaptação de luz → curva de filme → contraste e cor.
// Alfa 2 no alvo marca peça nítida (arma, carro do jogador): o desfoque de movimento pula
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fs, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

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
    this.look = { exposure: 1, contrast: 1.12, saturation: 1.06, bloom: 0.05, vignette: 0.28, adapt: 0.3, tint: new THREE.Color(1, 1, 1), shadow: new THREE.Color(0.0, 0.0, 0.0) };
    this.luz = new Luz(this);
    this.prev = new THREE.Matrix4();
    this.vp = new THREE.Matrix4();
    this.down = pass({ t: { value: null }, p: { value: new THREE.Vector2() }, first: { value: 0 } }, `
      varying vec2 u;uniform sampler2D t;uniform vec2 p;uniform float first;
      vec3 s(vec2 o){vec3 c=texture2D(t,u+o*p).rgb;return first>.5?min(c,vec3(24.)):c;}
      float w(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b))*first);}
      void main(){vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0));
        float A=w(a),B=w(b),C=w(c),D=w(d),E=w(e)*2.;gl_FragColor=vec4((a*A+b*B+c*C+d*D+e*E)/(A+B+C+D+E),1.);}`);
    this.up = pass({ t: { value: null }, p: { value: new THREE.Vector2() } }, `
      varying vec2 u;uniform sampler2D t;uniform vec2 p;
      void main(){vec3 c=texture2D(t,u).rgb*4.;
        for(int i=0;i<4;i++){float a=float(i)*1.5708;vec2 q=vec2(cos(a),sin(a));c+=texture2D(t,u+q*p*1.4).rgb*2.;c+=texture2D(t,u+vec2(q.x-q.y,q.x+q.y)*p).rgb;}
        gl_FragColor=vec4(c/16.*.62,1.);}`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    const U = { t: { value: null }, d: { value: null }, b: { value: null }, tiny: { value: null }, re: { value: new THREE.Matrix4() }, amt: { value: 0 }, asp: { value: 1 }, bloom: { value: 0 }, time: { value: 0 }, SAMP: { value: 9 } };
    for (const k in this.look) U['k_' + k] = { value: this.look[k] };
    this.final = pass(U, `
      varying vec2 u;uniform sampler2D t,d,b,tiny;uniform mat4 re;uniform float amt,asp,bloom,time;uniform int SAMP;
      uniform float k_exposure,k_contrast,k_saturation,k_bloom,k_vignette,k_adapt;uniform vec3 k_tint,k_shadow;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 film(vec3 x){ // curva ACES (Stephen Hill)
        x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x;
        vec3 a=x*(x+.0245786)-.000090537,c=x*(.983729*x+.432951)+.238081;x=a/c;
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
      void main(){
        vec4 c0=texture2D(t,u);vec3 c=c0.rgb;
        if(amt>0.&&c0.a<1.5){
          vec4 q=re*vec4(vec3(u,texture2D(d,u).r)*2.-1.,1.);
          vec2 v=(u-(q.xy/q.w*.5+.5))*amt;v.x*=asp;float l=length(v);v*=min(1.,.055/max(l,1e-5));v.x/=asp;
          if(l>.0012){float j=h(gl_FragCoord.xy+fract(time)*61.)-.5,W=1.;
            for(int i=0;i<13;i++){if(i>=SAMP)break;float f=(float(i)+.5+j)/float(SAMP)-.5;vec4 s=texture2D(t,u+v*f);float w=step(s.a,1.5);c+=s.rgb*w;W+=w;}c/=W;}
        }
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
        c+=(h(gl_FragCoord.xy+fract(time*7.))-.5)*.014;
        gl_FragColor=vec4(c,1.);}`, { defines: {} });
  }
  resize(w, h) { // tamanho real em pixels
    if (this.w === w && this.h === h && this.made === this.samples) return;
    Object.assign(this, { w, h, made: this.samples });
    this.free();
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.luz.tamanho(w, h);
    this.mips = [];
    let a = w, b = h;
    for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); }
  }
  free() { this.main?.depthTexture.dispose(); this.main?.dispose(); this.luz.livra(); this.mips?.forEach((m) => m.dispose()); }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  cutBlur() { this.skip = true; }

  // `after` desenha por cima na mesma imagem HDR (braços e arma)
  render(scene, camera, dt, time, after) {
    if (import.meta.env.DEV && window.__cego) return;
    const r = this.r;
    r.autoClear = true;
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    if (after) { r.autoClear = false; after(r); }
    r.autoClear = false;
    const feita = this.luz.liga ? this.luz.aplica(camera, this.main) : this.main;
    const F = this.final.uniforms;
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    F.re.value.copy(this.vp).invert().premultiply(this.prev);
    this.prev.copy(this.vp);
    // Obturador de meio quadro a 60 FPS, igual em qualquer taxa
    F.amt.value = this.skip ? 0 : opt.blur * 0.9 * Math.min(1.5, 1 / 60 / Math.max(dt, 1e-3));
    this.skip = false;
    if (this.bloomOn) {
      const D = this.down.uniforms, U = this.up.uniforms;
      let src = feita;
      this.mips.forEach((m, i) => { D.t.value = src.texture; D.p.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      F.tiny.value = this.mips.at(-1).texture;
      for (let i = this.mips.length - 2; i > 0; i--) { U.t.value = this.mips[i].texture; U.p.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.draw(this.up, this.mips[i - 1]); }
      F.b.value = this.mips[0].texture;
    }
    F.bloom.value = this.bloomOn ? 1 : 0;
    for (const k in this.look) F['k_' + k].value = this.look[k];
    F.t.value = feita.texture; F.d.value = this.main.depthTexture; F.asp.value = this.w / this.h; F.time.value = time % 100;
    this.draw(this.final, null);
    r.autoClear = true;
  }
}
