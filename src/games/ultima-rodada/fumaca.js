import * as THREE from 'three';
import { LINEAR, passe } from '../../shared/luz.js';

// Fumaça da granada, com volume de verdade: para cada ponto da tela, a conta caminha por dentro da nuvem somando quanto
// ela tapa e quanta luz chega ali. Por isso ela encosta na parede sem corte reto, tem lado claro e lado escuro, se mexe por dentro
// e a bala abre um túnel que fecha em seguida. É feita em meia resolução e volta à cheia respeitando a borda dos objetos.
const MAX = 4, TUNEIS = 8, RAIO = 3.35; // o raio que esconde alguém é 3,1 (game.js, smoked)
let ruido = null;
function ruido3() { // nuvenzinhas que se repetem sem emenda, 32 x 32 x 32
  const n = 32, d = new Uint8Array(n * n * n), cru = new Float32Array(n * n * n), g = (N, s) => { const r = new Float32Array(N * N * N); let k = s; for (let i = 0; i < r.length; i++) { k = (k * 16807) % 2147483647; r[i] = (k % 10007) / 10007; } return r; };
  let soma = 0, quad = 0; const oit = [[4, g(4, 71), 0.5], [8, g(8, 913), 0.3], [16, g(16, 4177), 0.2]], s = (t) => t * t * (3 - 2 * t);
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0; for (const [N, r, p] of oit) { const k = N / n, X = x * k, Y = y * k, Z = z * k, i = X | 0, j = Y | 0, l = Z | 0, a = s(X - i), b = s(Y - j), c = s(Z - l), q = (e, f, h) => r[((l + h) % N) * N * N + ((j + f) % N) * N + ((i + e) % N)]; let m = 0; for (let h = 0; h < 2; h++) for (let f = 0; f < 2; f++) for (let e = 0; e < 2; e++) m += q(e, f, h) * (e ? a : 1 - a) * (f ? b : 1 - b) * (h ? c : 1 - c); v += (1 - Math.abs(m * 2 - 1)) * p; }
    cru[z * n * n + y * n + x] = v; soma += v; quad += v * v;
  }
  const N3 = cru.length, media = soma / N3, desvio = Math.sqrt(quad / N3 - media * media); for (let i = 0; i < N3; i++) d[i] = Math.min(255, Math.max(0, ((cru[i] - media) / (desvio * 4.4) + 0.5) * 255)); // espalha pela faixa toda: média no meio
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
/** O mesmo ruído serve às baforadas pequenas de efeitos.js */
export const ruidoVolume = () => (ruido ??= ruido3());
const v3 = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) }), v4 = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });

export class Fumaca {
  constructor(luz) {
    ruidoVolume(); this.lista = []; this.tuneis = []; this.t = 0;
    const base = luz.base;
    this.U = { ...base, ru: { value: ruido }, inv: { value: new THREE.Matrix4() }, olho: { value: new THREE.Vector3() }, n: { value: 0 }, bola: v4(MAX), est: v4(MAX), amb: v3(MAX), chao: v3(MAX), sol: { value: new THREE.Vector3() }, solCor: v3(MAX), nt: { value: 0 }, ta: v4(TUNEIS), tb: v3(TUNEIS), passos: { value: 26 }, tempo: { value: 0 }, qual: { value: 1 } };
    // bola: centro e raio. est: densidade, idade, semente
    this.anda = passe(this.U, `
      precision highp sampler3D;varying vec2 u;${LINEAR}
      uniform sampler3D ru;uniform mat4 inv;uniform vec3 olho,sol;uniform int n,nt,passos;uniform vec4 bola[${MAX}],est[${MAX}],ta[${TUNEIS}];uniform vec3 amb[${MAX}],chao[${MAX}],solCor[${MAX}],tb[${TUNEIS}];uniform float tempo,qual;
      float dens(vec3 p,int k){vec4 b=bola[k],e=est[k];vec3 q=(p-b.xyz)/b.w;q.y*=q.y<0.?.92:1.12;float r=length(q);if(r>1.25)return 0.;
        vec3 w=p*.105+vec3(e.z,e.y*.012-e.z,e.z*2.)+vec3(0.,-tempo*.010,0.);float v=texture(ru,w).r,f=.5;if(qual>.5)f=texture(ru,p*.33+vec3(tempo*.012,-tempo*.03,e.z)).r;
        v=(v-.5)*1.15+(f-.5)*.55; // gomos grandes, e os pequenos por cima
        float d=smoothstep(1.,.88,r+.07-v*.42)*(.9+.4*v);
        return max(d,0.)*b.w/${RAIO.toFixed(2)};}
      void main(){
        float bz=bruto(u);vec3 Pv=ponto(u,bz<1.?bz:.5);float lim=bz<1.?length(Pv):1e4;vec3 D=normalize((inv*vec4(ponto(u,.5),0.)).xyz);
        float t0=1e5,t1=0.;for(int k=0;k<${MAX};k++){if(k>=n)break;vec3 o=olho-bola[k].xyz;float R=bola[k].w*1.25,b=dot(o,D),h=b*b-dot(o,o)+R*R;if(h<=0.)continue;h=sqrt(h);if(-b+h<=0.)continue;t0=min(t0,max(-b-h,0.));t1=max(t1,-b+h);}
        t1=min(t1,lim);if(t1<=t0){gl_FragColor=vec4(0.);return;}
        // Passo largo até achar a nuvem; daí volta um pouco e anda miúdo, porque é a casca que dá o desenho
        float mu=dot(D,sol),fase=.62+.75*pow(max(mu,0.),5.)+.16*mu,h=(t1-t0)/float(passos)*1.5,hh=h,t=t0+h*ign(gl_FragCoord.xy),T=1.,saiu=t0;vec3 C=vec3(0.);bool den=false;
        for(int i=0;i<64;i++){if(i>=passos*2||T<.012||t>t1)break;vec3 p=olho+D*t;if(p.y<-.05)break;
          float ds[${MAX}],tot=0.;for(int k=0;k<${MAX};k++){ds[k]=k<n?dens(p,k)*est[k].x:0.;tot+=ds[k];}
          if(tot<.004){if(den){den=false;hh=h;saiu=t;}t+=hh;continue;}
          if(!den){den=true;hh=h*.34;t=max(t-h*.72,saiu)+hh*.5*ign(gl_FragCoord.yx+17.);continue;}
          float furo=1.;for(int j=0;j<${TUNEIS};j++){if(j>=nt)break;vec3 a=p-ta[j].xyz,e=tb[j];float l=dot(a,e)/dot(e,e);float q=length(a-e*clamp(l,0.,1.));furo*=mix(1.,smoothstep(.07,.34,q),ta[j].w);}
          for(int k=0;k<${MAX};k++){if(k>=n)break;float d=ds[k]*furo;if(d<.004)continue;
            vec3 q=(p-bola[k].xyz);float R=bola[k].w,b=dot(q,sol),c=dot(q,q)-R*R,s=-b+sqrt(max(b*b-c,0.));float viz=dens(p+sol*.42,k)*est[k].x; // caminho até o sol, com o relevo do vizinho
            float cl=exp(-s*.34)*.55+exp(-s*.10)*.45;cl*=exp(-viz*1.3);float alt=clamp(q.y/R*.5+.5,0.,1.),cima=dens(p+vec3(0.,.5,0.),k)*est[k].x; // o céu também não chega no vão entre dois gomos
            vec3 L=solCor[k]*cl*fase*1.25+mix(chao[k],amb[k],alt)*(.50+.64*exp(-cima*1.25))*(.7+.3*exp(-viz*.9));
            float a=1.-exp(-d*hh*3.1);C+=T*a*L*.86;T*=1.-a;}
          t+=hh;}
        gl_FragColor=vec4(C,1.-T);}`);
    this.poe = passe({ ...base, o: { value: null } }, `
      varying vec2 u;${LINEAR} uniform sampler2D o;
      void main(){vec2 g=u/px-.5,i=floor(g),r=g-i;vec4 a=texture2D(o,(i+.5)*px),b=texture2D(o,(i+vec2(1.5,.5))*px),c=texture2D(o,(i+vec2(.5,1.5))*px),e=texture2D(o,(i+1.5)*px);if(a.a+b.a+c.a+e.a<.002)discard;
        float z=min(metros(bruto(u)),4000.);vec4 s=vec4(0.);float W=0.;
        for(int k=0;k<4;k++){vec2 q=vec2(k&1,k>>1),p=(i+q+.5)*px;vec2 m=mix(1.-r,r,q);float zq=min(metros(bruto(p)),4000.),w=(m.x*m.y+.003)*exp(-abs(zq-z)/(z*.05+.03))+1e-5;s+=(k==0?a:k==1?b:k==2?c:e)*w;W+=w;}
        gl_FragColor=s/W;}`);
    Object.assign(this.poe, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.copia = passe({ t: { value: null } }, 'varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,u);}');
  }
  get passes() { return [this.anda, this.poe, this.copia]; }
  get liga() { return this.U.n.value > 0; }
  nova(pos, L) { this.lista.push({ c: pos.clone(), s: Math.random(), ...L }); if (this.lista.length > MAX) this.lista.shift(); return this.lista[this.lista.length - 1]; }
  /** A bala que cruza a nuvem abre um túnel por um instante */
  tiro(a, b) { if (!this.lista.length) return; for (const f of this.lista) { const d = b.clone().sub(a), k = THREE.MathUtils.clamp(f.c.clone().sub(a).dot(d) / d.lengthSq(), 0, 1); if (f.c.distanceTo(d.multiplyScalar(k).add(a)) < RAIO) { this.tuneis.push({ a: a.clone(), d: b.clone().sub(a), t: 0.7 }); if (this.tuneis.length > TUNEIS) this.tuneis.shift(); return; } } }
  limpa() { this.lista.length = this.tuneis.length = 0; this.U.n.value = 0; }
  /** Segue a idade que o jogo conta: cresce rápido, dura e se desfaz */
  passo(dt, vivas, nivel) {
    this.t += dt; const U = this.U; U.tempo.value = this.t; U.passos.value = [12, 14, 18, 22, 26, 30, 34][nivel] ?? 26; U.qual.value = nivel > 1 ? 1 : 0;
    this.lista = this.lista.filter((f) => vivas.includes(f.de)); U.n.value = this.lista.length;
    this.lista.forEach((f, i) => { const a = f.de.age, g = 1 - Math.exp(-a * 2.4), some = THREE.MathUtils.clamp((16 - a) / 2.4, 0, 1); U.bola.value[i].set(f.c.x, f.c.y + (1 - some) * 0.5, f.c.z, RAIO * (0.12 + 0.88 * g) * (1 + (1 - some) * 0.12)); U.est.value[i].set(some * some * (2.2 - 1.2 * g), a, f.s, 0); U.amb.value[i].copy(f.amb); U.chao.value[i].copy(f.chao); U.solCor.value[i].copy(f.sol); });
    this.tuneis = this.tuneis.filter((q) => (q.t -= dt) > 0); U.nt.value = this.lista.length ? this.tuneis.length : 0; this.tuneis.forEach((q, i) => { U.ta.value[i].set(q.a.x, q.a.y, q.a.z, Math.min(1, q.t / 0.45)); U.tb.value[i].copy(q.d); });
  }
  aplica(post, cam, feita) {
    const l = post.luz, U = this.U; l.le(cam, post.main); U.inv.value.copy(cam.matrixWorld); U.olho.value.setFromMatrixPosition(cam.matrixWorld);
    post.draw(this.anda, l.a); let alvo = feita; if (feita === post.main) { alvo = l.comp; this.copia.uniforms.t.value = feita.texture; post.draw(this.copia, alvo); }
    this.poe.uniforms.o.value = l.a.texture; post.r.autoClear = false; post.draw(this.poe, alvo); return alvo;
  }
  dispose() { for (const m of this.passes) m.dispose(); }
}
