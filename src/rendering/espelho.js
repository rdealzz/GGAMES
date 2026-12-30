import * as THREE from 'three';
import { LINEAR, passe } from './luz.js';

// Reflexo do que está na tela no chão molhado: o raio sai do chão, caminha pela profundidade e traz a cor de onde bateu.
// O alfa da imagem entre 1 e 1,45 diz quanto cada ponto é espelho (ver obra.js); 2 é peça nítida e fica de fora.
export class Espelho {
  constructor(luz, { passos = 26, alcance = 95 } = {}) {
    Object.assign(this, { luz, liga: false, alcance });
    const M = 'float molhada(vec2 p){float a=texture2D(t,p).a;return a>1.6?0.:clamp((a-1.)/.45,0.,1.);}';
    this.marcha = passe({ ...luz.base, t: { value: null }, cima: { value: new THREE.Vector3() }, fim: { value: alcance } }, `
      varying vec2 u;${LINEAR} uniform sampler2D t;uniform vec3 cima;uniform float fim;${M}
      vec2 tela(vec3 q){return q.xy/(-q.z*lente.xy)*.5+.5;}
      void main(){float m=molhada(u),b=bruto(u);if(m<.04||b>=1.||daArma(b)){gl_FragColor=vec4(0.,0.,0.,-1.);return;}
        vec3 P=ponto(u,b);float z=-P.z;if(z>150.){gl_FragColor=vec4(0.);return;}
        vec2 X=vec2(px.x*2.,0.),Y=vec2(0.,px.y*2.);vec3 l=P-ponto(u-X,bruto(u-X)),r=ponto(u+X,bruto(u+X))-P,s=P-ponto(u-Y,bruto(u-Y)),w=ponto(u+Y,bruto(u+Y))-P;
        vec3 N=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(s.z)<abs(w.z)?s:w));if(dot(N,cima)<.8)N=cima;N=normalize(mix(N,cima,smoothstep(6.,45.,z))); // longe a profundidade é grossa demais para dar a inclinação
        vec3 V=normalize(P),R=reflect(V,N);float F=.04+.96*pow(1.-max(dot(-V,N),0.),4.),j=ign(gl_FragCoord.xy),k=pow(fim/.35,1./float(${passos})),d=.35*mix(1.,k,j),ant=0.;
        vec3 cor=vec3(0.);float w2=0.;P+=N*(.02+z*.002);
        for(int i=0;i<${passos};i++){vec3 q=P+R*d;if(q.z>-.15)break;vec2 e=tela(q);if(e.x<0.||e.x>1.||e.y<0.||e.y>1.)break;
          float bq=bruto(e);if(!(daArma(bq)||bq>=1.)){float dz=-q.z-metros(bq);
            if(dz>0.&&dz<(d-ant)*1.6+.35+z*.01){float A=ant,B=d;for(int n=0;n<5;n++){float C=(A+B)*.5;vec3 g=P+R*C;if(-g.z>metros(bruto(tela(g))))B=C;else A=C;}
              vec2 h=tela(P+R*B);float mh=molhada(h);if(mh>.3&&B<z*.25)break;vec2 g=min(h,1.-h);w2=smoothstep(0.,.07,g.x)*smoothstep(0.,.05,g.y)*smoothstep(1.,.75,d/fim);cor=min(texture2D(t,h).rgb,vec3(9.));break;}}
          ant=d;d*=k;}
        w2*=F*smoothstep(150.,90.,z);gl_FragColor=vec4(cor*w2,w2);}`);
    // Água fina espalha o reflexo para cima e para baixo: é o que faz a luz virar um risco comprido no asfalto
    this.espalha = passe({ t: { value: null }, o: { value: null }, dir: { value: new THREE.Vector2() }, largo: { value: 1 } }, `
      varying vec2 u;uniform sampler2D t,o;uniform vec2 dir;uniform float largo;${M}
      void main(){vec4 c=texture2D(o,u);if(c.a<0.){gl_FragColor=c;return;}float r=mix(largo,largo*.12,smoothstep(.55,1.,molhada(u))),W=.22;vec4 s=c*W;
        for(int i=1;i<7;i++)for(int k=-1;k<2;k+=2){vec4 q=texture2D(o,u+dir*float(i*k)*r);float w=(.20-.027*float(i))*step(0.,q.a);s+=q*w;W+=w;}
        gl_FragColor=s/W;}`);
    this.poe = passe({ t: { value: null }, o: { value: null }, px: { value: new THREE.Vector2() } }, `
      varying vec2 u;uniform sampler2D t,o;uniform vec2 px;${M}
      void main(){float m=molhada(u);if(m<.04)discard;vec2 g=u/px-.5,i=floor(g),r=g-i;vec4 s=vec4(0.);float W=1e-4;
        for(int k=0;k<4;k++){vec2 q=vec2(k&1,k>>1);vec4 v=texture2D(o,(i+q+.5)*px);vec2 e=mix(1.-r,r,q);float w=e.x*e.y*step(0.,v.a);s+=v*w;W+=w;}
        gl_FragColor=s/W*smoothstep(.04,.3,m)*mix(.82,1.,m);}`);
    Object.assign(this.poe, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  }
  get passes() { return [this.marcha, this.espalha, this.poe]; }
  aplica(post, cam, feita) {
    if (feita === post.main) return feita; const { a, b } = this.luz, m = this.marcha.uniforms, e = this.espalha.uniforms, p = this.poe.uniforms; // só com luz.js ligado: usa os alvos de meia resolução dele, que já cumpriram o papel neste quadro
    m.t.value = e.t.value = p.t.value = post.main.texture; m.cima.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); post.draw(this.marcha, a);
    const passa = (de, para, x, y, largo) => { e.o.value = de.texture; e.dir.value.set(x, y); e.largo.value = largo; post.draw(this.espalha, para); };
    passa(a, b, 0, 1 / a.height, a.height / 420); passa(b, a, 1 / a.width, 0, 0.35); passa(a, b, 0, 1 / a.height, a.height / 210); // de pouco em pouco: um passo só, largo, deixaria listras
    p.o.value = b.texture; p.px.value.set(1 / a.width, 1 / a.height); post.draw(this.poe, feita); return feita;
  }
  dispose() { this.passes.forEach((m) => m.dispose()); }
}
