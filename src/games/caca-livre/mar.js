import * as THREE from 'three';
import { RUIDO, assa } from '../../shared/receitas.js';
import { AR, MARF, U } from './ceu.js';
import { LADO } from './terra.js';

// Mar: malha em anéis em volta da câmera, ondas em três tamanhos, reflexo do céu e das nuvens, trilha do sol,
// água clara no raso, espuma na praia e a esteira do porta-aviões.
export const NAVIO = { value: new THREE.Vector4(0, 0, 0, 0) }; // x, z, rumo, 1 se existe
export class Mar {
  constructor(renderer, terra) {
    this.ondas = assa(renderer, 512, `layout(location=0) out vec4 A;${RUIDO} float f(vec2 u){vec2 w=(vec2(fb(u,5.,1.,3),fb(u,5.,6.,3))-.5)*.09;u+=w;float h=0.,a=.5;vec2 n=vec2(6.,9.);for(int i=0;i<5;i++){float v=vn(u*n,n,float(i)*5.+2.);h+=(1.-pow(abs(v*2.-1.),.8))*a;n*=2.;a*=.48;}return h;}
      void main(){float e=1./512.,h=f(u);A=vec4(clamp((f(u+vec2(e,0.))-f(u-vec2(e,0.)))/(2.*e)/60.+.5,0.,1.),clamp((f(u+vec2(0.,e))-f(u-vec2(0.,e)))/(2.*e)/60.+.5,0.,1.),h,fb(u,12.,40.,5));}`);
    const p = [], ix = [], A = 180, R = [0]; let r = 3; while (r < 66000) { R.push(r); r *= 1.085; } R.push(90000);
    R.forEach((q) => { for (let i = 0; i < A; i++) { const a = (i / A) * Math.PI * 2; p.push(Math.cos(a) * q, 0, Math.sin(a) * q); } }); for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + ((i + 1) % A), c = a + A, d = b + A; ix.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.malha = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...terra.V, oT: { value: this.ondas.texture }, marF: MARF, raso: { value: new THREE.Color(0.02, 0.3, 0.3) }, navio: NAVIO, bravo: (this.bravo = { value: 1 }) }, fog: false,
      vertexShader: `uniform sampler2D oT;uniform float tempo,bravo;varying vec3 vP;void main(){vec3 p=position;p.xz+=cameraPosition.xz;float d=length(position.xz),k=smoothstep(2600.,300.,d)*bravo;if(k>0.){float a=textureLod(oT,p.xz/420.+tempo*vec2(.012,.007),1.).b,b=textureLod(oT,p.zx/97.+tempo*vec2(-.02,.025),0.).b;p.y+=((a-.55)*3.2+(b-.55)*.9)*k;}p.y-=smoothstep(30000.,90000.,d)*0.;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 vP;${AR} uniform sampler2D oT,nT,sT;uniform highp sampler2D hT;uniform vec3 marF,raso;uniform vec4 navio;uniform float bravo;
      vec2 o(vec2 u){return texture2D(oT,u).rg*2.-1.;}
      void main(){vec3 E=cameraPosition-vP;float d=length(E);vec3 V=E/d;vec2 p=vP.xz;float t=tempo;
        vec2 a=o(p/420.+t*vec2(.012,.007)),b=o(p.yx/97.+t*vec2(-.02,.025)).yx,c=o(p/23.+t*vec2(.06,-.045)),e=o(p.yx/6.3+t*vec2(-.11,.13)).yx;float w1=1.-smoothstep(6000.,26000.,d),w2=1.-smoothstep(1500.,9000.,d),w3=1.-smoothstep(250.,2200.,d),w4=1.-smoothstep(40.,420.,d);
        vec2 s=(a*.16*w1+b*.24*w2+c*.22*w3+e*.16*w4)*bravo;float am=texture2D(oT,p/3900.+t*.0011).a;s*=.55+1.1*smoothstep(.3,.7,am); // rajadas: manchas de mar mais e menos encrespado
        vec3 N=normalize(vec3(-s.x,1.,-s.y));float nv=max(dot(N,V),.02),F=.02+.98*pow(1.-nv,5.)*mix(1.,.62,smoothstep(500.,9000.,d));
        vec3 R=reflect(-V,N);R.y=abs(R.y)+.02;R=normalize(R);vec3 re=ceu(R);
        if(R.y>.03){float h=nuvP.x+500.-vP.y;vec4 w=tempoW(p+R.xz/max(R.y,.08)*h);re=mix(re,ambC*.72+solC*(.07+.16*pow(max(dot(R,solD),0.),3.)),smoothstep(.15,.7,cobre(w))*smoothstep(.03,.2,R.y)*.85);}
        float sn=sombraNuvem(vP),dentro=step(max(abs(p.x),abs(p.y)),${LADO / 2}.),fundo=-120.;if(dentro>.5){sn*=texture2D(sT,p/${LADO}.+.5).r;ivec2 q=ivec2((p/${LADO}.+.5)*2048.);vec2 f=(p/${LADO}.+.5)*2048.-.5;ivec2 i=clamp(ivec2(floor(f)),ivec2(0),ivec2(2046));f=fract(f);fundo=mix(mix(texelFetch(hT,i,0).r,texelFetch(hT,i+ivec2(1,0),0).r,f.x),mix(texelFetch(hT,i+ivec2(0,1),0).r,texelFetch(hT,i+1,0).r,f.x),f.y);}
        float pr=max(-fundo,0.),luz=(.35+.65*sn);vec3 ag=mix(marF,raso,exp(-pr*.085))*(ambC*.9+solC*.10*max(solD.y,.1))*luz*1.5;ag=mix(ag,vec3(.5,.42,.28)*(ambC*.5+solC*.12)*luz,exp(-pr*.55)*.7);
        ag+=raso*solC*.05*pow(max(dot(-V,solD)*.5+.5,0.),4.)*max(texture2D(oT,p/97.).b-.4,0.)*w2;
        vec3 col=mix(ag,re,F);
        // Trilha do sol: de perto cada onda brilha sozinha; de longe vira uma faixa macia
        float ro=mix(.045,.24,smoothstep(50.,14000.,d))+.03*bravo;vec3 H=normalize(V+solD),Ng=normalize(mix(N,vec3(0.,1.,0.),smoothstep(3000.,20000.,d)*.6));float nh=max(dot(Ng,H),0.),a2=ro*ro*ro*ro*4.+ro*ro*.02,q=nh*nh*(a2-1.)+1.;col+=solC*sn*min(a2/(3.14*q*q),70.)*(.02+.98*pow(1.-max(dot(H,V),0.),5.))*.25/max(max(solD.y,.12)+V.y*.4,.2)*step(0.,solD.y);
        // Espuma
        float ru=texture2D(oT,p/41.+t*.02).a*.6+texture2D(oT,p.yx/13.-t*.03).a*.4,es=0.;
        es+=smoothstep(.58,.76,ru+.10*sin(pr*1.4-t*1.1+am*9.))*smoothstep(7.,.5,pr)*1.1;es+=smoothstep(1.3,0.,pr)*.5;
        es+=smoothstep(.70,.82,texture2D(oT,p/97.+t*vec2(-.02,.025).yx).b*.55+ru*.5)*smoothstep(.42,.62,am)*w1*.75*clamp(bravo-.35,0.,1.5);
        if(navio.w>.5){vec2 q=p-navio.xy;float cs=cos(navio.z),sn2=sin(navio.z);q=vec2(q.x*cs-q.y*sn2,q.x*sn2+q.y*cs); // q.y > 0: atrás do navio
          float at=q.y,la=abs(q.x),me=20.+max(at-150.,0.)*.045;es+=smoothstep(.35,.7,ru+.18)*smoothstep(me,me*.35,la)*smoothstep(120.,170.,at)*exp(-max(at-150.,0.)/1500.)*1.1;float k=la-22.-(at+170.)*.23;es+=smoothstep(.42,.7,ru)*exp(-k*k/(30.+max(at+170.,0.)*.35))*smoothstep(-172.,-140.,at)*exp(-max(at,0.)/520.);es+=smoothstep(26.,20.,la)*smoothstep(-176.,-160.,at)*smoothstep(165.,140.,at)*.6*ru;}
        col=mix(col,(ambC*.75+solC*.27*(.25+.75*sn))*.8,clamp(es,0.,.92));
        gl_FragColor=vec4(col,1.);}` }));
    this.malha.frustumCulled = false; this.malha.renderOrder = 5;
  }
  dispose() { this.malha.geometry.dispose(); this.malha.material.dispose(); this.ondas.dispose(); }
}
