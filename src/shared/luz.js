import * as THREE from 'three';

// Luz que o motor não faz sozinho, calculada sobre a imagem pronta: oclusão nos cantos, sombra de contato,
// raios de sol no ar e fundo desfocado. Tudo em meia resolução, e a composição respeita a borda dos objetos.
const FULL = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const passe = (uniforms, fs) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false });
const NADA = 0.0201; // a arma em primeira pessoa usa os primeiros 2% da profundidade
export const LINEAR = `
uniform sampler2D d;uniform vec4 lente,lenteA;uniform vec2 px;
// lente: tangente x e y, near, far. lenteA é a da arma
float bruto(vec2 p){return texture2D(d,p).r;}
bool daArma(float b){return b<${NADA}&&lenteA.x>0.;}
float metros(float b){vec4 l=daArma(b)?lenteA:lente;if(daArma(b))b/=.02;return l.z*l.w/(l.w-b*(l.w-l.z));}
vec3 ponto(vec2 p,float b){vec4 l=daArma(b)?lenteA:lente;return vec3((p*2.-1.)*l.xy,-1.)*metros(b);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;

export class Luz {
  constructor(post) {
    this.p = post; this.sol = null; this.arma = null;
    this.som = { ao: 1, contato: 1, ar: 0.5, raio: 0.9 }; // força de cada efeito; cada jogo ajusta
    this.nevoa = new THREE.Vector3(1e8, 1e9, 0); // onde ela começa e fecha, ou a densidade: canto escuro some junto
    this.amostras = 8; this.passos = 10;
    this.foco = { d: 8, f: 0 }; // fundo desfocado: distância em foco e abertura (0 = desligado)
    const base = { d: { value: null }, lente: { value: new THREE.Vector4() }, lenteA: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() } };
    this.base = base;
    this.oclui = passe({ ...base, na: { value: 8 }, np: { value: 10 }, raio: { value: 0.9 }, quer: { value: new THREE.Vector3() }, L: { value: new THREE.Vector3() }, M: { value: new THREE.Matrix4() }, MF: { value: new THREE.Vector4() }, sombra: { value: null }, temSol: { value: 0 }, cv: { value: new THREE.Matrix4() } }, `
      varying vec2 u;${LINEAR}
      uniform int na,np;uniform float raio,temSol;uniform vec3 quer,L;uniform mat4 M,cv;uniform vec4 MF;uniform sampler2DShadow sombra;
      float sol(vec3 v){vec3 q=(M*vec4(v,1.)).xyz;if(min(q.x,q.y)<.003||q.x>.497||q.y>.997||q.z>1.)return 1.;return texture(sombra,vec3(q.xy,q.z-MF.y));}
      void main(){
        float b=bruto(u);vec3 P=ponto(u,b);float z=-P.z;bool A=daArma(b);float j=ign(gl_FragCoord.xy);
        float ao=1.,ct=1.;
        if(b<1.&&quer.x>0.){
          // Normal pela vizinhança mais próxima: não inventa quina na borda dos objetos
          vec2 X=vec2(px.x,0.),Y=vec2(0.,px.y);vec3 l=P-ponto(u-X,bruto(u-X)),r=ponto(u+X,bruto(u+X))-P,s=P-ponto(u-Y,bruto(u-Y)),t=ponto(u+Y,bruto(u+Y))-P;
          vec3 N=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(s.z)<abs(t.z)?s:t));
          float R=A?.045:raio*(1.+z*.012),R2=R*R,tela=min(R/(z*(A?lenteA.y:lente.y))*.5,.16),soma=0.;float asp=px.y/px.x;
          if(z<220.)for(int i=0;i<16;i++){if(i>=na)break;float k=(float(i)+j)/float(na),g=(float(i)*7.+j)*6.2831853/ (float(na)*1.)+j*6.283;
            vec2 q=u+vec2(cos(g)/asp,sin(g))*tela*(k*k*.85+.015*k+.004);if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)continue;
            float bq=bruto(q);if(daArma(bq)!=A||bq>=1.)continue;vec3 v=ponto(q,bq)-P;float vv=dot(v,v),vn=dot(v,N),f=max(1.-vv/R2,0.);
            soma+=f*f*max(vn-(A?.0006:.006+z*.0012),0.)/(sqrt(vv)*R*.35+vv+1e-6)*R*1.0/max(sqrt(vv),R*.12)*sqrt(vv);}
          ao=clamp(1.-soma*2.1/float(na),0.,1.);ao=mix(ao,1.,smoothstep(90.,220.,z));
          // Contato: caminha um palmo na direção do sol; se algo na frente tapa, escurece
          if(quer.y>0.&&temSol>.5&&!A&&z<70.&&dot(N,L)>.02){float T=.18+z*.02,p0=.02+z*.0025;
            for(int i=0;i<9;i++){vec3 q=P+N*p0*.6+L*T*((float(i)+j)/9.+.03);vec2 s2=q.xy/(-q.z*lente.xy)*.5+.5;if(s2.x<0.||s2.x>1.||s2.y<0.||s2.y>1.)break;float bq=bruto(s2);if(bq<${NADA}&&lenteA.x>0.)continue;float dz=-q.z-metros(bq);if(dz>p0*.5&&dz<T*1.2+p0*3.){ct=float(i)/9.*.5;break;}}
            if(ct<1.)ct=mix(1.,ct,smoothstep(70.,40.,z)*sol(P+N*.05));}
        }
        // Luz no ar: quanto do caminho até ali está no sol
        float ar=0.;if(quer.z>0.&&temSol>.5){vec3 D=normalize(ponto(u,.5));float fim=min(b<1.&&!A?length(P):MF.z,MF.z),h=fim/float(np),e=0.;
          for(int i=0;i<24;i++){if(i>=np)break;float t=(float(i)+j)*h;ar+=sol(D*t)*exp(-t*MF.w)*h;}
          ar*=MF.w;}
        gl_FragColor=vec4(ao,ct,ar,min(z,4000.));}`);
    this.borra = passe({ t: { value: null }, dir: { value: new THREE.Vector2() } }, `
      varying vec2 u;uniform sampler2D t;uniform vec2 dir;
      void main(){vec4 c=texture2D(t,u);vec3 s=c.rgb*.2;float W=.2;
        for(int i=1;i<5;i++)for(int k=-1;k<2;k+=2){vec4 q=texture2D(t,u+dir*float(i*k));float w=(.22-.035*float(i))*exp(-abs(q.a-c.a)/(c.a*.018+.004));s+=q.rgb*w;W+=w;}
        gl_FragColor=vec4(s/W,c.a);}`);
    this.junta = passe({ ...base, nev: { value: this.nevoa }, t: { value: null }, o: { value: null }, f: { value: null }, quer: { value: new THREE.Vector3() }, cor: { value: new THREE.Vector3() }, L: { value: new THREE.Vector3() }, foco: { value: new THREE.Vector4() }, nl: { value: 0 }, lp: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, lc: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } }, `
      varying vec2 u;${LINEAR}
      uniform sampler2D t,o,f;uniform vec3 quer,cor,L,nev;uniform vec4 foco;uniform int nl;uniform vec3 lp[6],lc[6];
      void main(){vec4 c=texture2D(t,u);float b=bruto(u),z=min(metros(b),4000.);
        // Sobe para a resolução cheia escolhendo os vizinhos da mesma superfície
        vec2 g=u/px-.5,i=floor(g),r=g-i;vec4 s=vec4(0.);float W=0.;
        for(int k=0;k<4;k++){vec2 q=vec2(k&1,k>>1);vec4 v=texture2D(o,(i+q+.5)*px);vec2 e=mix(1.-r,r,q);float w=(e.x*e.y+.004)*exp(-abs(v.a-z)/(z*.03+.004))+1e-5;s+=v*w;W+=w;}s/=W;
        float zn=z*nev.z,a=clamp((c.a-.55)/.45,0.,1.)*(1.-smoothstep(nev.x,nev.y,z))*exp(-zn*zn),m=dot(c.rgb,vec3(.2126,.7152,.0722)); // fumaça na frente baixa o alfa: o canto atrás dela não aparece
        float ao=pow(clamp(mix(1.,s.r,quer.x),0.,1.),1.4);ao=mix(ao,1.,smoothstep(.9,3.5,m)*.6);
        vec3 k=clamp(c.rgb*.9,0.,.85);vec3 cl=vec3(ao);vec3 A=max(cl,((cl*(2.0404*k-.3324)+(-4.7951*k+.6417))*cl+(2.7552*k+.6903))*cl); // luz rebatida: canto de parede laranja escurece para laranja, não para cinza
        c.rgb*=mix(vec3(1.),A*mix(1.,.35+.65*s.g,quer.y),a);
        vec3 D=normalize(vec3((u*2.-1.)*lente.xy,-1.));float mu=dot(D,L);float fase=.12+.88*pow(max(.5+.5*mu,0.),7.)*1.5;
        c.rgb+=cor*s.b*quer.z*fase;
        float lim=daArma(b)?1.5:length(D/-D.z)*z;
        for(int n=0;n<6;n++){if(n>=nl)break;float h=dot(lp[n],D),q=sqrt(max(dot(lp[n],lp[n])-h*h,.0025));float x=(atan((min(lim,120.)-h)/q)+atan(h/q))/q;c.rgb+=lc[n]*x;} // halo dos postes, pela conta exata da luz no ar
        if(foco.w>0.){vec4 q=texture2D(f,u);float cc=clamp(abs(1.-foco.x/z)*foco.y,0.,1.),solta=daArma(b)?0.:1.-smoothstep(1.5,1.9,c.a);c.rgb=mix(c.rgb,q.rgb,solta*max(smoothstep(.06,.3,cc),smoothstep(.25,.7,q.a)*step(foco.x*.9,z)));}
        gl_FragColor=c;}`);
    // Fundo desfocado como lente: cada pixel junta os vizinhos que se espalham até ele
    this.lenteDesce = passe({ ...base, t: { value: null }, foco: { value: new THREE.Vector4() } }, `
      varying vec2 u;${LINEAR} uniform sampler2D t;uniform vec4 foco;
      void main(){float z=min(metros(bruto(u)),4000.);vec4 c4=texture2D(t,u);vec3 c=min(c4.rgb,vec3(18.));float k=daArma(bruto(u))||c4.a>1.5?0.:clamp((1.-foco.x/z)*foco.y,-.6,1.);gl_FragColor=vec4(c,k);}`);
    this.lenteAbre = passe({ t: { value: null }, r: { value: new THREE.Vector2() } }, `
      varying vec2 u;uniform sampler2D t;uniform vec2 r;
      void main(){vec4 c=texture2D(t,u);float m=abs(c.a);vec3 s=c.rgb*(.05+m);float W=.05+m,M=m;
        for(int i=0;i<36;i++){float k=sqrt((float(i)+.5)/36.),a=float(i)*2.39996;vec4 q=texture2D(t,u+vec2(cos(a),sin(a))*k*r);float e=q.a>c.a?min(abs(q.a),max(m,.02)*1.6):abs(q.a);float w=smoothstep(k-.12,k+.06,e)*(1.+.6*smoothstep(1.,5.,max(q.r,q.g)));s+=q.rgb*w;W+=w;}
        gl_FragColor=vec4(s/W,M);}`);
  }
  tamanho(w, h) {
    const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1), o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.livra(); this.a = new THREE.WebGLRenderTarget(a, b, o); this.b = new THREE.WebGLRenderTarget(a, b, o); this.f = new THREE.WebGLRenderTarget(a, b, o); this.g = new THREE.WebGLRenderTarget(a, b, o); this.comp = new THREE.WebGLRenderTarget(w, h, o);
    this.base.px.value.set(1 / a, 1 / b);
  }
  livra() { for (const k of ['a', 'b', 'f', 'g', 'comp']) this[k]?.dispose(); }
  get liga() { return this.amostras > 0; }
  /** Diz às contas de tela onde está a profundidade e qual lente fez a imagem */
  le(cam, main) {
    const B = this.base, L4 = (v, c) => v.set(c.projectionMatrixInverse.elements[0], c.projectionMatrixInverse.elements[5], c.near, c.far);
    B.d.value = main.depthTexture; L4(B.lente.value, cam); this.arma ? L4(B.lenteA.value, this.arma) : B.lenteA.value.set(0, 0, 0, 0);
  }
  get passes() { return [this.oclui, this.borra, this.junta, this.lenteDesce, this.lenteAbre]; }
  /** Recebe a imagem pronta e devolve o alvo com a luz somada */
  aplica(cam, main) {
    const P = this.p, o = this.oclui.uniforms, j = this.junta.uniforms; this.le(cam, main);
    const mapa = this.sol?.isSunLight && this.sol.shadow.map?.depthTexture, S = this.som, n = this.amostras > 0;
    o.temSol.value = mapa ? 1 : 0; o.sombra.value = mapa || null; o.na.value = this.amostras; o.np.value = this.passos; o.raio.value = S.raio; o.quer.value.set(n ? S.ao : 0, S.contato, n && mapa ? S.ar : 0); j.quer.value.copy(o.quer.value); if (!mapa) j.quer.value.y = 0;
    if (mapa) {
      const s = this.sol, C = s.shadow._cascadeData[0]; o.M.value.multiplyMatrices(s.shadow._mats[0], cam.matrixWorld); o.MF.value.set(0, C.y, S.longe || 75, S.nevoa || 0.012);
      o.L.value.setFromMatrixPosition(s.matrixWorld).normalize().transformDirection(cam.matrixWorldInverse); j.L.value.copy(o.L.value); j.cor.value.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity * 0.1);
    }
    if (n) {
      P.draw(this.oclui, this.a); const b = this.borra.uniforms;
      b.t.value = this.a.texture; b.dir.value.set(1 / this.a.width, 0); P.draw(this.borra, this.b); b.t.value = this.b.texture; b.dir.value.set(0, 1 / this.a.height); P.draw(this.borra, this.a);
    }
    j.o.value = n ? this.a.texture : null; j.t.value = main.texture;
    const F = this.foco, liga = n && (F.f > 0.02 || !this.pronta); this.pronta ||= n; /* a lente roda uma vez no começo, para não engasgar quando abrir */ j.foco.value.set(F.d, F.f, 0, liga ? 1 : 0);
    if (liga) { const l = this.lenteDesce.uniforms, h = this.lenteAbre.uniforms; l.t.value = main.texture; l.foco.value.copy(j.foco.value); P.draw(this.lenteDesce, this.f); h.t.value = this.f.texture; h.r.value.set((0.017 * this.f.height) / this.f.width, 0.017); P.draw(this.lenteAbre, this.g); j.f.value = this.g.texture; }
    P.draw(this.junta, this.comp);
    return this.comp;
  }
  /** Postes acesos: posição no mundo e cor. Só os seis mais perto da câmera */
  postes(cam, lista) {
    const j = this.junta.uniforms, V = new THREE.Vector3(); let n = 0;
    for (const l of [...lista].sort((a, b) => a.p.distanceToSquared(cam.position) - b.p.distanceToSquared(cam.position)).slice(0, 6)) { V.copy(l.p).applyMatrix4(cam.matrixWorldInverse); j.lp.value[n].copy(V); j.lc.value[n].set(l.c.r, l.c.g, l.c.b).multiplyScalar(l.k); n++; }
    j.nl.value = n;
  }
}
