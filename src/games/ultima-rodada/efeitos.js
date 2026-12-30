import * as THREE from 'three';
import { tapaSombra } from '../../shared/post.js';
import { clamp } from '../../shared/util.js';
import { RUIDO } from '../../shared/receitas.js';
import { comRebate } from './rebate.js';
import { ruidoVolume } from './fumaca.js';
import { Clarao } from './clarao.js';
import { FURO, material } from './materiais.js';

// Tudo que nasce e some na partida: fumaça do cano, poeira, lascas, faíscas, sangue, furos de bala, cápsulas e riscos de tiro.
// Cada tipo é uma malha só (um pedido de desenho) e mora numa lista de números com tamanho fixo: um tiroteio não cria nem apaga objeto nenhum,
// não deixa lixo na memória, e só sobe para a placa o pedaço que está em uso.
const N = { poeira: 260, lascas: 220, faiscas: 160, furos: 160, latao: 36, cartuchos: 10, riscos: 48 };
const QUANTO = [0.35, 0.5, 0.65, 0.85, 1, 1, 1.2], PASSOS = [2, 2, 3, 4, 4, 5, 6]; // por degrau de qualidade: partículas por tiro e camadas de cada baforada
const VEL_RISCO = 420; // m/s: mais devagar que a bala de verdade, senão o olho não pega
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), P2 = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3(), COR = new THREE.Color(), COR2 = new THREE.Color();
const CIMA = new THREE.Vector3(0, 1, 0), BAIXO = new THREE.Vector3(0, -1, 0), Z = new THREE.Vector3(0, 0, 1);
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

/** Lista de tamanho fixo: cada item ocupa `campos` números seguidos. Cheia, a nova entra no lugar de uma antiga; quem morre dá o lugar para a última */
class Lista {
  constructor(max, campos) { this.max = max; this.c = campos; this.d = new Float32Array(max * campos); this.n = this.roda = 0; }
  nova() { const i = this.n < this.max ? this.n++ : (this.roda = (this.roda + 1) % this.max); return i * this.c; }
  tira(i) { const k = --this.n; if (k !== i) this.d.copyWithin(i * this.c, k * this.c, (k + 1) * this.c); }
}
const sobe = (n, ...l) => { for (const a of l) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } };
// Matriz de um giro de `a` em torno de (x, y, z), já com escala e lugar, direto na lista da malha
function giro(m, i, px, py, pz, x, y, z, a, sx, sy, sz) {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c, e = m.array, k = i * 16;
  e[k] = (t * x * x + c) * sx; e[k + 1] = (t * x * y + s * z) * sx; e[k + 2] = (t * x * z - s * y) * sx; e[k + 3] = 0;
  e[k + 4] = (t * x * y - s * z) * sy; e[k + 5] = (t * y * y + c) * sy; e[k + 6] = (t * y * z + s * x) * sy; e[k + 7] = 0;
  e[k + 8] = (t * x * z + s * y) * sz; e[k + 9] = (t * y * z - s * x) * sz; e[k + 10] = (t * z * z + c) * sz; e[k + 11] = 0;
  e[k + 12] = px; e[k + 13] = py; e[k + 14] = pz; e[k + 15] = 1;
}

export class Efeitos {
  constructor(latao) {
    this.g = new THREE.Group(); this.g.name = 'efeitos'; this.furo = 0; this.nivel = 4; this.comSangue = true; this.calor = 0; this.fio = 0; this.luz = [0.5, 0.5, 0.5]; this.aoCair = null;
    const malha = (geo, mat, n, cor) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (cor) { m.setColorAt(0, COR.set('#ffffff')); m.instanceColor.setUsage(THREE.DynamicDrawUsage); } this.g.add(m); return m; };

    // ── Baforadas: poeira, fumaça do cano e névoa de sangue ──
    // Cada uma é uma bolinha de fumaça com volume: a conta entra nela em poucas camadas, soma o que tapa e vê quanto sol chega em cada uma
    this.poeira = new Lista(N.poeira, 16); // x y z, vx vy vz, r g b, tam, op, t, max, semente, peso, distância
    const q = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(2, 2), at = (n) => new THREE.InstancedBufferAttribute(new Float32Array(N.poeira * n), n).setUsage(THREE.DynamicDrawUsage); q.index = pl.index; q.setAttribute('position', pl.attributes.position); q.instanceCount = 0;
    q.setAttribute('pA', (this.pA = at(4))); q.setAttribute('pB', (this.pB = at(4))); q.setAttribute('pC', (this.pC = at(2)));
    this.poeiraMat = tapaSombra(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { ru: { value: null }, sol: { value: new THREE.Vector3(0, 1, 0) }, passos: { value: 4 }, fogoP: { value: new THREE.Vector3() }, fogoC: { value: new THREE.Vector3() } }]),
      vertexShader: '#include <fog_pars_vertex>\nattribute vec4 pA,pB;attribute vec2 pC;uniform vec3 fogoP,fogoC;varying vec2 g,s;varying vec4 c;void main(){g=position.xy;s=pC;c=pB;vec3 q=pA.xyz-fogoP;c.rgb+=c.rgb/(max(c.r,max(c.g,c.b))+1e-4)*fogoC*.12/(dot(q,q)+2.);vec4 mvPosition=viewMatrix*vec4(pA.xyz,1.);mvPosition.xy+=g*pA.w*.5;mvPosition.z+=pA.w*.18;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `#include <common>
        #include <fog_pars_fragment>
        precision highp sampler3D;varying vec2 g,s;varying vec4 c;uniform sampler3D ru;uniform vec3 sol;uniform int passos; // s: semente, idade
        float dens(vec3 p){float v=texture(ru,p*.27+s.x*vec3(3.1,1.7,2.3)+vec3(0.,-s.y*.10,s.y*.05)).r;return smoothstep(0.,.62,1.-length(p)+(v-.5)*(1.05+.7*s.y)-.06-.22*s.y);}
        void main(){float r=dot(g,g);if(r>1.)discard;float z=sqrt(1.-r),h=2.*z/float(passos),T=1.,L=0.;vec3 p=vec3(g,z-h*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))));
          for(int i=0;i<6;i++){if(i>=passos)break;float d=dens(p);if(d>.01){float a=1.-exp(-d*h*2.6),l=passos>2?exp(-dens(p+sol*.42)*1.9):clamp(.5+.5*dot(normalize(p+1e-4),sol),0.,1.);L+=T*a*l;T*=1.-a;}p.z-=h;}
          float a=1.-T;if(a*c.a<.004)discard;gl_FragColor=vec4(c.rgb*(.52+.72*L/a),a*c.a);
          #include <fog_fragment>
        }` }));
    this.poeiraMat.uniforms.ru.value = ruidoVolume(); this.mPoeira = new THREE.Mesh(q, this.poeiraMat); this.mPoeira.frustumCulled = false; this.g.add(this.mPoeira); this.ordem = [];

    // ── Lascas (e gotas) ──
    this.lascas = new Lista(N.lascas, 19); // x y z, vx vy vz, eixo, ângulo, giro, tam, fino, r g b, t, chão, solta
    const lg = new THREE.IcosahedronGeometry(1, 0), a = lg.attributes.position; for (let i = 0; i < a.count; i++) { const h = Math.sin(a.getX(i) * 12.9 + a.getY(i) * 78.2 + a.getZ(i) * 37.7) * 0.28 + 0.85; a.setXYZ(i, a.getX(i) * h, a.getY(i) * h * 0.55, a.getZ(i) * h * 0.8); } lg.computeVertexNormals(); lg.deleteAttribute('uv');
    this.mLascas = malha(lg, comRebate(new THREE.MeshStandardMaterial({ roughness: 0.9 })), N.lascas, true); this.mLascas.receiveShadow = true;
    // ── Faíscas e riscos de tiro: varetas que brilham ──
    const vara = new THREE.CylinderGeometry(1, 0.4, 1, 5).rotateX(Math.PI / 2), luz = () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.faiscas = new Lista(N.faiscas, 10); // x y z, vx vy vz, t, max, chão, brilho
    this.mFaiscas = malha(vara, luz(), N.faiscas, true); this.riscos = new Lista(N.riscos, 12); /* x y z, direção, comprimento, rastro, andou, r g b */ this.mRiscos = malha(vara, luz(), N.riscos, true); this.mFaiscas.renderOrder = this.mRiscos.renderOrder = 3;
    // ── Clarão do tiro dos outros e estalo de luz no metal ──
    this.fogo = new Clarao(10); this.g.add(this.fogo.mesh);

    // ── Cápsulas: latão para bala, plástico vermelho com base de latão para escopeta ──
    const torno = (l) => new THREE.LatheGeometry(l.map(([x, y]) => new THREE.Vector2(x, y - 0.013)), 10);
    this.latao = new Lista(N.latao, 17); this.cartuchos = new Lista(N.cartuchos, 17); // x y z, vx vy vz, eixo, ângulo, giro, t, raio, altura, quicadas, tipo, parada
    this.mLatao = malha(torno([[0, 0], [0.0046, 0], [0.0046, 0.0012], [0.0038, 0.0018], [0.0038, 0.0026], [0.0048, 0.0032], [0.0048, 0.019], [0.0034, 0.022], [0.0034, 0.0265], [0.0026, 0.0265], [0.0026, 0.012], [0, 0.012]]), latao, N.latao);
    const cg = torno([[0, 0], [0.0108, 0], [0.0108, 0.0014], [0.0098, 0.002], [0.0098, 0.0125], [0.0099, 0.0126], [0.0099, 0.058], [0.0088, 0.059], [0.0088, 0.02], [0, 0.02]]), cy = cg.attributes.position, cc = new Float32Array(cy.count * 3); for (let i = 0; i < cy.count; i++) (cy.getY(i) + 0.013 < 0.01255 ? COR.set('#b98d3f') : COR.set('#a3231a')).toArray(cc, i * 3); cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    this.mCartuchos = malha(cg, comRebate(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 })), N.cartuchos); this.mLatao.castShadow = this.mCartuchos.castShadow = true;

    // ── Marcas ──
    const fg = new THREE.PlaneGeometry(1, 1); this.fA = new THREE.InstancedBufferAttribute(new Float32Array(N.furos * 4), 4); this.fB = new THREE.InstancedBufferAttribute(new Float32Array(N.furos * 4), 4); fg.setAttribute('fA', this.fA); fg.setAttribute('fB', this.fB);
    const fm = comRebate(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 1 })), chave = fm.customProgramCacheKey, antes = fm.onBeforeCompile;
    fm.onBeforeCompile = function (s, r) { antes.call(this, s, r); // fA: semente, tipo (FURO), metal, tamanho. fB: cor de dentro, idade do calor
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fA,fB;varying vec4 vA,vB;varying vec2 vU;varying vec3 fT,fU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=fA;vB=fB;vU=uv-.5;fT=normalize((modelViewMatrix*instanceMatrix*vec4(1.,0.,0.,0.)).xyz);fU=normalize((modelViewMatrix*instanceMatrix*vec4(0.,1.,0.,0.)).xyz);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vA,vB;varying vec2 vU;varying vec3 fT,fU;float fR,fM;vec2 fN;${RUIDO}
        // Altura do estrago (em frações do adesivo) e, de carona, cor e cobertura
        float estrago(vec2 p,out vec3 c,out float a){float s=vA.x,r=length(p),an=atan(p.y,p.x);vec2 q=p*9.+s*13.;float n=fb(q/64.+.5,64.,floor(s*50.),3),n2=vn(q*3.+40.,vec2(256.),7.),an2=an*1.2732+s*9.;float d=vn(vec2(an2*1.5+20.,2.),vec2(256.),floor(s*90.));vec3 I=vB.rgb;
          if(vA.y>6.5){float f=sm(.040,.026,r),ra=sm(.030,.0,abs(fract(an2*.9+(n-.5)*.22)-.5)*r*4.)*sm(.48,.08,r)*step(.25,d),an3=sm(.010,.0,abs(r-.13-.07*d))*step(.4,n2),g=sm(.15,.03,r)*(.35+.6*n2);c=mix(vec3(.60,.68,.68),vec3(.012),f);a=max(f,max(max(ra*.85,an3*.6),g));return -f*.10-ra*.02;} // vidro: buraco, trincas em raio e um anel
          if(vA.y>5.5){float w=.17*sm(-.48,-.12,p.x)*sm(.48,.02,p.x),y=abs(p.y+(n-.5)*.07),b=sm(w+.04,w-.03,y)*step(.004,w),g=sm(.10,.0,abs(fract(p.y*17.+n)-.5)*.6);c=mix(I*(.8+.4*n2),vec3(.02),b*sm(w*.7,0.,y)*(1.-vA.z)*.7);a=max(b,sm(.34,.05,length(p*vec2(1.,2.2)))*.22*n);return -b*(.05+.03*g);} // bala de raspão: um sulco
          if(vA.y>4.5){float R=.13+.17*d+.09*(n-.5),k=sm(R+.025,R-.03,r),g=sm(.70,.80,vn(p*30.+s*60.,vec2(256.),5.))*sm(.50,.10,r),ra=sm(.40,.0,abs(fract(an2*1.7)-.5)*r*9.)*step(.52,d)*sm(.47,.10,r);a=max(k,max(g,ra))*.94;c=mix(vec3(.115,.005,.004),vec3(.030,.002,.002),k*(.35+.65*n2));return a*.012;} // sangue
          if(vA.y<.5){float R=.13+.09*d+.07*(n-.5),b=sm(R+.035,R-.02,r),f=sm(.050,.030,r),pe=sm(.30+.16*n,.10,r);c=mix(I*(.72+.5*n2),vec3(.012),f);c=mix(I*.85,c,max(b,.0));float ra=sm(.020,.0,abs(fract(an2*.62+(n-.5)*.35)-.5)*r*2.1)*sm(.42,.12,r)*step(.36,d);a=max(max(b,f),max(ra*.75,pe*.34*n));c=mix(c,vec3(.03),ra*(1.-b));return -(b*.10+f*.16)*(.75+.5*n2)-ra*.02;}
          if(vA.y<1.5){float f=sm(.062,.044,r),l=sm(.12,.085,r)*sm(.040,.075,r),q2=sm(.34,.07,r);c=mix(vec3(.10,.095,.09),I,l);c=mix(c,vec3(.006),f);float ri=sm(.03,.0,abs(fract(an2*1.9)-.5)*r*3.)*sm(.26,.08,r)*d;c=mix(c,I*.9,ri*(1.-f));a=max(max(f,l),max(q2*.42*(.5+n),ri*.8));return l*.05-f*.12-sm(.24,.06,r)*.05;}
          if(vA.y<2.5){vec2 e=p*vec2(1.,.34);float x=length(e+vec2((n2-.5)*.022,0.)),f=sm(.034,.022,length(p)),b=sm(.075+.035*d,.045,x)*sm(.44,.30,abs(p.y));c=mix(I*(.7+.6*n2),vec3(.02,.012,.008),f);a=max(b,f);return -(b*.05+f*.14)*(.6+.8*n2);}
          if(vA.y<3.5){float f=sm(.055,.040,r+.01*n2);c=vec3(.015);a=f;return -f*.05;}
          float k=sm(.50,.06,r+.22*(n-.5)+.08*(d-.5));c=mix(vec3(.030,.026,.022),vec3(.012),k)*(.6+.8*n2);a=k*.90;return -k*.004*n2;}`)
        .replace('#include <color_fragment>', `{vec3 c,k;float a,b,H=estrago(vU,c,a);if(a<.01)discard;const float e=.006;float x=estrago(vU+vec2(e,0.),k,b)-H,y=estrago(vU+vec2(0.,e),k,b)-H;fN=clamp(vec2(x,y)/e,-2.4,2.4);diffuseColor=vec4(c,a);fR=vA.y>6.5?.22:vA.y>5.5?mix(.95,.40,vA.z):vA.y>4.5?.34:vA.y>.5&&vA.y<1.5?.42:.97;fM=vA.z*sm(.02,.2,dot(c,vec3(.33)));}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=fM;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal-fT*fN.x-fU*fN.y);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(2.6,.55,.08)*vB.w*sm(.11,.03,length(vU));');
    };
    fm.customProgramCacheKey = function () { return 'furo' + chave.call(this); };
    this.mFuros = new THREE.InstancedMesh(fg, fm, N.furos); this.mFuros.frustumCulled = false; this.mFuros.count = 0; this.mFuros.receiveShadow = true; this.mFuros.renderOrder = -1; this.g.add(this.mFuros); this.quente = [];
  }

  usa(map) { this.limpa(); this.map = map; map.scene.add(this.g); this.solCor = map.sun.color.clone().multiplyScalar(map.sun.intensity / Math.PI); this.solDir = map.sun.position.clone().normalize(); }
  set qualidade(n) { this.nivel = clamp(n, 0, 6); this.poeiraMat.uniforms.passos.value = PASSOS[this.nivel]; }
  /** Luz do lugar: o mapa diz quanto chega ali, para a poeira do beco não brilhar como a do sol */
  claridade(p, k = 1) { const m = this.map, L = this.luz; if (!m?.rebate) return L.fill(0.8); m.rebate.media(p, L); const s = m.ray(V.copy(p).addScaledVector(this.solDir, 0.08), this.solDir, 60).dist >= 60 ? 0.62 : 0; L[0] = (L[0] / Math.PI + this.solCor.r * s) * k; L[1] = (L[1] / Math.PI + this.solCor.g * s) * k; L[2] = (L[2] / Math.PI + this.solCor.b * s) * k; return L; }
  limpa() { for (const l of [this.poeira, this.lascas, this.faiscas, this.riscos, this.latao, this.cartuchos]) l.n = 0; this.limpaFuros(); this.calor = 0; this.mPoeira.geometry.instanceCount = 0; for (const m of [this.mLascas, this.mFaiscas, this.mRiscos, this.mLatao, this.mCartuchos]) m.count = 0; this.fogo.apaga(); }
  limpaFuros() { this.furo = 0; this.mFuros.count = 0; this.quente.length = 0; }
  chaoSob(p) { return this.map ? p.y - this.map.ray(p, BAIXO, 20).dist : 0; }
  dentro(x, y, z) { const S = this.map?.solids; if (S) for (const s of S) if (!s.vaza && x > s.min.x && x < s.max.x && y < s.max.y && z > s.min.z && z < s.max.z && y > s.min.y) return s; return null; }

  // ── Peças soltas ──
  /** Uma baforada. `luz` = luz do lugar, se já foi medida; cor de fogo tem luz própria. vx, vy, vz: empurrão */
  puff(p, cor, tam, vida, sobe = 0.6, op = 0.7, luz = null, vx = 0, vy = 0, vz = 0) {
    const c = COR.set(cor), L = luz || (c.r > 0.9 && c.g < 0.6 ? null : this.claridade(p)), o = this.poeira.nova(), d = this.poeira.d;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = rnd(0.5) * sobe + vx; d[o + 4] = sobe + vy; d[o + 5] = rnd(0.5) * sobe + vz; d[o + 6] = L ? c.r * L[0] : c.r * 2.2; d[o + 7] = L ? c.g * L[1] : c.g * 2.2; d[o + 8] = L ? c.b * L[2] : c.b * 2.2; d[o + 9] = tam; d[o + 10] = op; d[o + 11] = d[o + 12] = vida; d[o + 13] = Math.random(); d[o + 14] = 2.2;
  }
  /** Pedaços do material voando na direção `n`. Gota de sangue é uma lasca vermelha que não quica */
  lasca(p, n, qual, k = 1, forca = 1, chao = this.chaoSob(p)) {
    const m = typeof qual === 'string' ? material(qual) : qual, q = Math.round(m.lascas * k * QUANTO[this.nivel] * (0.6 + Math.random() * 0.8)), d = this.lascas.d; COR2.set(m.cor);
    for (let i = 0; i < q; i++) {
      const o = this.lascas.nova(), v = (1.1 + Math.random() * 2.6) * forca * 0.5, c = 0.55 + Math.random() * 0.6; W.set(rnd(), rnd(), rnd()).normalize();
      d[o] = p.x + n.x * 0.02; d[o + 1] = p.y + n.y * 0.02; d[o + 2] = p.z + n.z * 0.02; const a = 1.2 + Math.random(); d[o + 3] = (rnd(1.3) + n.x * a) * v; d[o + 4] = (rnd() + 0.9 + n.y * a) * v; d[o + 5] = (rnd(1.3) + n.z * a) * v;
      d[o + 6] = W.x; d[o + 7] = W.y; d[o + 8] = W.z; d[o + 9] = Math.random() * 6; d[o + 10] = 8 + Math.random() * 22; d[o + 11] = m.grao * (0.25 + Math.random() ** 2 * 1.1); d[o + 12] = m.fino; d[o + 13] = COR2.r * c; d[o + 14] = COR2.g * c; d[o + 15] = COR2.b * c; d[o + 16] = m.gota ? 0.9 : 2.6 + Math.random() * 1.6; d[o + 17] = chao; d[o + 18] = m.gota ? 2 : 1;
    }
  }
  faisca(p, n, k = 1, chao = 0, brilho = 1) {
    const o = this.faiscas.nova(), d = this.faiscas.d, t = 0.12 + Math.random() ** 2 * 0.5, v = (3 + Math.random() * 7) * k; W.set(rnd(), rnd() + 0.3, rnd()).addScaledVector(n, 0.9).multiplyScalar(v);
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = W.x; d[o + 4] = W.y; d[o + 5] = W.z; d[o + 6] = d[o + 7] = t; d[o + 8] = chao; d[o + 9] = brilho;
  }
  /** Marca no que foi atingido. tam em metros; tipo de FURO; `rumo` deita o risco no caminho da bala */
  marca(p, n, qual, tam = 0.13, tipo = null, rumo = null) {
    const m = material(qual), i = this.furo++ % N.furos, t = tipo ?? m.furo; this.mFuros.count = Math.min(this.furo, N.furos); S.setScalar(tam); Q.setFromUnitVectors(Z, n);
    if (t === FURO.risco && rumo) { V.copy(rumo).addScaledVector(n, -rumo.dot(n)).normalize(); W.crossVectors(n, V); Q.setFromRotationMatrix(M.makeBasis(V, W, n)); S.set(tam * 2, tam, tam); }
    else if (t !== FURO.madeira) Q.multiply(Q2.setFromAxisAngle(Z, Math.random() * 6.283)); else if (Math.abs(n.y) < 0.5) Q.setFromRotationMatrix(M.lookAt(n, P.set(0, 0, 0), CIMA));
    M.compose(P.copy(p).addScaledVector(n, 0.005 + (i % 7) * 0.0003), Q, S); this.mFuros.setMatrixAt(i, M); COR.set(m.cor); const quente = t === FURO.metal || (t === FURO.risco && m.metal) ? 1 : 0;
    this.fA.setXYZW(i, Math.random(), t, t === FURO.sangue ? 0 : m.metal || 0, tam); this.fB.setXYZW(i, COR.r, COR.g, COR.b, quente); if (quente) this.quente.push({ i, t: 1 });
    this.mFuros.instanceMatrix.addUpdateRange(i * 16, 16); this.fA.addUpdateRange(i * 4, 4); this.fB.addUpdateRange(i * 4, 4); this.mFuros.instanceMatrix.needsUpdate = this.fA.needsUpdate = this.fB.needsUpdate = true;
  }

  // ── Bala ──
  /** O que a bala faz onde encosta: `m` vem de balistica.js (material, direção e se ela parou, entrou, saiu ou espirrou). k = tamanho do estrago */
  impacto({ p, n, v, feito, tipo = 'para' }, k = 1, dist = 0) {
    const m = material(feito), chao = this.chaoSob(P2.copy(p).addScaledVector(n, 0.03)), longe = clamp(1.35 - dist / 45, 0.3, 1), q = QUANTO[this.nivel] * longe, sai = tipo === 'sai', rico = tipo === 'rico';
    if (rico) this.marca(p, n, feito, m.tam * 0.8, FURO.risco, v); else this.marca(p, n, feito, m.tam * (0.8 + Math.random() * 0.4) * (sai ? 1.45 : 1) * (0.85 + 0.15 * k));
    const rumo = W.copy(n); if (rico) rumo.addScaledVector(v, 1.6).normalize(); else if (sai) rumo.addScaledVector(v, 0.8).normalize(); const rx = rumo.x, ry = rumo.y, rz = rumo.z, R = P2.set(rx, ry, rz).clone();
    this.lasca(p, R, m, k * longe * (sai ? 1.5 : rico ? 0.4 : 1), sai ? 1.5 : 1, chao);
    const f = rico ? Math.max(0.5, m.faisca) : m.faisca; if (f && (f >= 1 || rico || Math.random() < f)) { for (let i = Math.round((4 + Math.random() * 9) * Math.min(1, f + 0.3) * k * q); i > 0; i--) this.faisca(p, R, rico ? 1.35 : 1, chao); if (m.metal) this.fogo.acende(P.copy(p).addScaledVector(n, 0.02), n, [0.35, 'bola'], 0.1); }
    // Pó: um jato rápido e curto, uma nuvem que abre e um resto que fica no ar
    const cor = COR.set(m.cor).lerp(COR2.set(0xd9cfc0), 0.42).getHex(), L = this.claridade(p).slice(), po = m.po * (rico ? 0.5 : 1), T = 0.8 + k * 0.25, camadas = m.po < 0.3 ? 1 : this.nivel < 2 || dist > 35 ? 2 : 3;
    for (let i = 0; i < camadas; i++) { const [d, tam, t, op, vel] = JATO[i]; this.puff(P.copy(p).addScaledVector(n, d), cor, tam * T * (0.55 + 0.45 * po), t, 0.18, op * Math.min(1, po), L, rx * vel, ry * vel, rz * vel); }
  }
  /** Sangue: névoa, gotas e, se houver parede ou chão logo atrás, a mancha. Desligado em Ajustes, sobra só o pó da roupa */
  sangue(p, v, forte = 1, cor = '#7a0f0a') {
    if (!this.comSangue) return this.puff(p, 0xd8c9ae, 0.24 + 0.06 * forte, 0.26, 0.2, 0.5);
    const L = this.claridade(p).slice(); for (let i = 0; i < (forte > 1 ? 3 : 2); i++) this.puff(p, cor, (0.26 + i * 0.14) * (0.8 + 0.3 * forte), 0.3 + i * 0.14, 0.1, 0.92 - i * 0.2, L, v.x * (1.6 - i * 0.5) + rnd(0.3), rnd(0.3), v.z * (1.6 - i * 0.5) + rnd(0.3));
    GOTA.cor = cor; GOTA.lascas = 5; this.lasca(p, v, GOTA, forte, 1.3);
    if (!this.map || this.nivel < 1) return; const r = this.map.ray(p, V.set(v.x + rnd(0.12), v.y - 0.12 + rnd(0.12), v.z + rnd(0.12)).normalize(), 3.4); // o mapa só tem parede: gente não segura a mancha
    if (r.normal && r.dist < 3.4) this.marca(P2.copy(p).addScaledVector(V, r.dist), S.set(0, 0, 0).setComponent(r.normal[0], r.normal[1]).clone(), 'pano', (0.28 + Math.random() * 0.25) * (0.8 + 0.35 * forte), FURO.sangue);
  }
  /** Risco de luz do tiro, um por trecho do caminho. O trecho depois de uma parede só acende quando a bala chega nele */
  risco(a, b, cor = TRACO, atraso = 0, forca = 1) {
    const l = a.distanceTo(b); if (l < 2.5) return; const o = this.riscos.nova(), d = this.riscos.d; V.copy(b).sub(a).divideScalar(l);
    d[o] = a.x; d[o + 1] = a.y; d[o + 2] = a.z; d[o + 3] = V.x; d[o + 4] = V.y; d[o + 5] = V.z; d[o + 6] = l; d[o + 7] = Math.min(6.5, l * 0.5); d[o + 8] = -atraso; for (let i = 0; i < 3; i++) d[o + 9 + i] = cor[i] * forca;
  }
  clarao(p, d, fogo, tam = 0.24) { this.fogo.acende(p, d, fogo, tam); }
  /** Gás que sai com a bala: um sopro para a frente e, no freio de boca, para os lados. `v` = velocidade de quem segura */
  baforada(p, d, w, v, op = 1, meu = true) {
    const f = w.fogo[0], silencio = w.mudo, k = QUANTO[this.nivel], L = this.claridade(p).slice(), n = Math.max(1, Math.round((silencio ? 1.4 : 2.2 + f) * Math.min(1, k)));
    for (let i = 0; i < n; i++) { const vel = (3.4 - i * 0.9) * (0.7 + 0.3 * f), lado = w.fogo[1] === 'freio' ? rnd(1.6) : rnd(0.35); this.puff(P.copy(p).addScaledVector(d, 0.04 + i * 0.07), 0xc9c6c0, (0.15 + i * 0.09) * (0.75 + 0.35 * f), 0.32 + i * 0.22 + Math.random() * 0.12, 0.12, ((silencio ? 0.16 : 0.2) - i * 0.04) * op, L, d.x * vel - d.z * lado + v.x * 0.6, d.y * vel, d.z * vel + d.x * lado + v.z * 0.6); }
    if (meu) this.calor = Math.min(1, this.calor + 0.055 + 0.05 * f);
  }
  /** Depois de uma rajada o cano quente solta um fio de fumaça que sobe torto. `boca` diz onde está o cano agora */
  cano(dt, parado, boca) {
    this.calor = Math.max(0, this.calor - dt * (parado ? 0.32 : 0.1)); if (this.calor < 0.22 || !parado || this.nivel < 1 || (this.fio -= dt) > 0) return; this.fio = 0.05;
    const p = boca(P2); if (p) this.puff(p, 0xb9b7b2, 0.05 + Math.random() * 0.035, 0.7 + Math.random() * 0.5, 0.05, 0.34 * this.calor, null, rnd(0.05), 0.34, rnd(0.05));
  }
  /** Cápsula: qual = 'pistola', 'fuzil', 'precisao' ou 'cartucho' */
  capsula(p, v, qual) {
    const c = qual === 'cartucho', l = c ? this.cartuchos : this.latao, o = l.nova(), d = l.d, [raio, alt] = CAPSULA[qual] || CAPSULA.fuzil; W.set(1, rnd(0.4), rnd(0.6)).normalize();
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = v.x; d[o + 4] = v.y; d[o + 5] = v.z; d[o + 6] = W.x; d[o + 7] = W.y; d[o + 8] = W.z; d[o + 9] = Math.random() * 6; d[o + 10] = 20 + Math.random() * 14; d[o + 11] = 9; d[o + 12] = raio; d[o + 13] = alt; d[o + 14] = 0; d[o + 15] = c ? 1 : 0; d[o + 16] = 0;
  }

  // ── Cada quadro ──
  /** `tiro` = a luz do disparo: a poeira acende junto com a parede */
  passo(dt, camera, tiro) {
    if (tiro) { const U = this.poeiraMat.uniforms, i = tiro.intensity; U.fogoP.value.copy(tiro.position); U.fogoC.value.set(tiro.color.r * i, tiro.color.g * i, tiro.color.b * i); }
    this.fogo.passo(dt); this.passoPoeira(dt, camera); this.passoLascas(dt); this.passoFaiscas(dt); this.passoRiscos(dt); this.passoCapsulas(dt, this.latao, this.mLatao); this.passoCapsulas(dt, this.cartuchos, this.mCartuchos);
    if (this.quente.length) { let n = 0; for (const o of this.quente) { o.t -= dt * 1.6; this.fB.setW(o.i, Math.max(0, o.t) ** 2); this.fB.addUpdateRange(o.i * 4, 4); if (o.t > 0) this.quente[n++] = o; } this.quente.length = n; this.fB.needsUpdate = true; }
  }
  passoPoeira(dt, camera) {
    const L = this.poeira, d = L.d, C = camera.position, f = Math.exp(-dt * 2.6), g = Math.exp(-dt * 1.4); for (let i = 0; i < L.n; i++) { const o = i * 16; if ((d[o + 11] -= dt) <= 0) { L.tira(i--); continue; } d[o + 3] *= f; d[o + 4] *= g; d[o + 5] *= f; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 15] = (d[o] - C.x) ** 2 + (d[o + 1] - C.y) ** 2 + (d[o + 2] - C.z) ** 2; }
    this.mPoeira.geometry.instanceCount = L.n; this.mPoeira.visible = L.n > 0; if (!L.n) return;
    const U = this.poeiraMat.uniforms, R = this.ordem; R.length = L.n; for (let i = 0; i < L.n; i++) R[i] = i * 16; R.sort((a, b) => d[b + 15] - d[a + 15]); // do fundo para a frente
    U.sol.value.copy(this.solDir || CIMA).transformDirection(camera.matrixWorldInverse);
    for (let i = 0; i < L.n; i++) { const o = R[i], k = d[o + 11] / d[o + 12], a = 1 - k, tam = d[o + 9] * (0.35 + (1 - k * k) * 1.1), perto = clamp(Math.sqrt(d[o + 15]) / Math.max(tam, 0.2) - 0.25, 0, 1); this.pA.setXYZW(i, d[o], d[o + 1], d[o + 2], tam * 1.35); this.pB.setXYZW(i, d[o + 6], d[o + 7], d[o + 8], Math.min(1, a * 14) * k * d[o + 10] * perto); this.pC.setXY(i, d[o + 13], a); }
    sobe(L.n, this.pA, this.pB, this.pC);
  }
  passoLascas(dt) { // caem, quicam no chão que há embaixo e somem
    const L = this.lascas, d = L.d, m = this.mLascas, X = m.instanceMatrix, K = m.instanceColor;
    for (let i = 0; i < L.n; i++) {
      const o = i * 19; if ((d[o + 16] -= dt) <= 0) { L.tira(i--); continue; } const s = d[o + 11];
      if (d[o + 18]) { d[o + 4] -= 9.8 * dt; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 9] += d[o + 10] * dt; const h = d[o + 17] + s * 0.5; if (d[o + 1] < h && d[o + 4] < 0) { if (d[o + 18] > 1) { L.tira(i--); continue; } d[o + 1] = h; d[o + 4] *= -0.32; d[o + 3] *= 0.55; d[o + 5] *= 0.55; d[o + 10] *= 0.45; if (Math.abs(d[o + 4]) < 0.35) d[o + 18] = 0; } }
      const k = Math.min(1, d[o + 16] * 2.5) * s, fi = d[o + 12]; giro(X, i, d[o], d[o + 1], d[o + 2], d[o + 6], d[o + 7], d[o + 8], d[o + 9], k * fi, k, k * (fi > 1 ? 0.5 : 1)); K.setXYZ(i, d[o + 13], d[o + 14], d[o + 15]);
    }
    m.count = L.n; m.visible = L.n > 0; if (L.n) sobe(L.n, X, K);
  }
  passoFaiscas(dt) {
    const L = this.faiscas, d = L.d, m = this.mFaiscas, f = Math.exp(-dt * 2.4);
    for (let i = 0; i < L.n; i++) {
      const o = i * 10; if ((d[o + 6] -= dt) <= 0) { L.tira(i--); continue; } d[o + 4] -= 9.8 * dt; d[o + 3] *= f; d[o + 4] *= f; d[o + 5] *= f; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; if (d[o + 1] < d[o + 8] + 0.01) { d[o + 1] = d[o + 8] + 0.01; d[o + 4] *= -0.4; }
      const v = Math.hypot(d[o + 3], d[o + 4], d[o + 5]), k = d[o + 6] / d[o + 7], b = d[o + 9]; Q.setFromUnitVectors(Z, V.set(d[o + 3], d[o + 4], d[o + 5]).divideScalar(v || 1)); M.compose(P.set(d[o], d[o + 1], d[o + 2]), Q, S.set(0.0022, 0.0022, 0.02 + v * 0.018)); M.toArray(m.instanceMatrix.array, i * 16); m.instanceColor.setXYZ(i, 18 * k * b, 9 * k * k * b, 3 * k * k * k * b);
    }
    m.count = L.n; m.visible = L.n > 0; if (L.n) sobe(L.n, m.instanceMatrix, m.instanceColor);
  }
  passoRiscos(dt) {
    const L = this.riscos, d = L.d, m = this.mRiscos;
    for (let i = 0; i < L.n; i++) {
      const o = i * 12, a = d[o + 8], b = (d[o + 8] += VEL_RISCO * dt), l = d[o + 6], r = d[o + 7]; if (a - r > l) { L.tira(i--); continue; } // o que se vê é o caminho andado neste quadro mais o rastro: em qualquer taxa de quadros ele cobre o trajeto todo
      const ini = clamp(a - r, 0, l), fim = clamp(b, 0, l), n = fim - ini; Q.setFromUnitVectors(Z, V.set(d[o + 3], d[o + 4], d[o + 5])); M.compose(P.set(d[o], d[o + 1], d[o + 2]).addScaledVector(V, ini + n / 2), Q, S.set(0.0065, 0.0065, Math.max(n, 1e-4))); M.toArray(m.instanceMatrix.array, i * 16); m.instanceColor.setXYZ(i, d[o + 9], d[o + 10], d[o + 11]);
    }
    m.count = L.n; m.visible = L.n > 0; if (L.n) sobe(L.n, m.instanceMatrix, m.instanceColor);
  }
  passoCapsulas(dt, L, m) { // batem na parede, quicam no chão ou em cima do caixote e param deitadas
    const d = L.d; if (!L.n && !m.count) return;
    for (let i = 0; i < L.n; i++) {
      const o = i * 17; if ((d[o + 11] -= dt) <= 0) { L.tira(i--); continue; }
      if (!d[o + 16]) {
        const x = d[o], y = d[o + 1], z = d[o + 2]; d[o + 4] -= 9.8 * dt; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 9] += d[o + 10] * dt; let h = 0; const s = this.dentro(d[o], d[o + 1], d[o + 2]);
        if (s) { if (y >= s.max.y - 0.01) h = s.max.y; else if (x <= s.min.x || x >= s.max.x) { d[o] = x; d[o + 3] *= -0.4; } else if (z <= s.min.z || z >= s.max.z) { d[o + 2] = z; d[o + 5] *= -0.4; } else h = s.max.y; }
        if (d[o + 1] < h + 0.006 && d[o + 4] < 0) {
          const v = -d[o + 4]; d[o + 1] = h + 0.006; d[o + 4] *= -0.35; d[o + 3] *= 0.55; d[o + 5] *= 0.55; d[o + 10] *= 0.5; if (d[o + 14]++ < 2) this.aoCair?.(P2.set(d[o], d[o + 1], d[o + 2]), d[o + 15] === 1, Math.min(1, v / 4), s);
          if (d[o + 14] > 3 || v < 0.35) { const a = Math.random() * 6.283; d[o + 16] = 1; d[o + 1] = h + 0.0048 * d[o + 12] * (d[o + 15] ? 2.1 : 1); d[o + 6] = Math.cos(a); d[o + 7] = 0; d[o + 8] = Math.sin(a); d[o + 9] = Math.PI / 2; }
        }
      }
      const k = Math.min(1, d[o + 11] * 3); giro(m.instanceMatrix, i, d[o], d[o + 1], d[o + 2], d[o + 6], d[o + 7], d[o + 8], d[o + 9], k * d[o + 12], k * d[o + 13], k * d[o + 12]);
    }
    m.count = L.n; m.visible = L.n > 0; if (L.n) sobe(L.n, m.instanceMatrix);
  }
  /** Uma peça de cada para a placa receber tudo antes do primeiro tiro */
  amostra(p) { const n = CIMA, v = BAIXO; for (const feito of ['reboco', 'metal', 'madeira']) this.impacto({ p, n, v, feito }); this.faisca(p, n); this.capsula(p, n, 'fuzil'); this.capsula(p, n, 'cartucho'); this.risco(p, P2.copy(p).setY(p.y + 9).clone()); this.fogo.acende(p, V.set(0, 0, -1).clone(), [1, 'bola']); }
  dispose() { this.g.removeFromParent(); this.g.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); o.material?.dispose(); }); }
}
// Pó da batida: distância da parede, tamanho, vida, opacidade, pressa
const JATO = [[0.05, 0.24, 0.34, 0.8, 1.9], [0.1, 0.46, 0.8, 0.46, 0.95], [0.14, 0.68, 1.35, 0.22, 0.45]];
const TRACO = [3.6, 2.5, 1.25], GOTA = { lascas: 5, grao: 0.011, fino: 1.6, cor: '#7a0f0a', gota: true };
const CAPSULA = { pistola: [1.05, 0.72], fuzil: [1, 1.5], precisao: [1.3, 2.1], cartucho: [1, 1] };
