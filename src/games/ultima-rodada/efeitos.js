import * as THREE from 'three';
import { canvasTexture } from '../../shared/textures.js';
import { tapaSombra } from '../../shared/post.js';
import { SOMBRA_REPETIDA } from '../../shared/shell.js';
import { comRebate } from './rebate.js';
import { RUIDO } from '../../shared/receitas.js';
import { Estoque } from './estoque.js';

// Tudo que nasce e some na partida: poeira, lascas, faíscas, furos de bala, cápsulas, riscos de tiro e clarões.
// Cada tipo é uma malha só, com lugares fixos que vão sendo reaproveitados (estoque.js): um tiroteio não cria nem apaga objeto nenhum,
// o monte inteiro de poeira custa um pedido de desenho, e só o pedaço usado de cada lista vai para a placa.
const POEIRA = 260, LASCAS = 220, FAISCAS = 120, FUROS = 160, CAPSULAS = 40, RISCOS = 40, CLAROES = 10, GRANADAS = 24;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), COR = new THREE.Color(), CIMA = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const COR2 = new THREE.Color(), AREIA = new THREE.Color(0xd9cfc0), Q2 = new THREE.Quaternion(), E = new THREE.Vector3(), LUZ2 = [0, 0, 0], RASTRO = [5, 3.6, 1.8], VERDE = new THREE.Color(0x55663c), CINZA = new THREE.Color(0x9aa7ad);
const PO = [[0.05, 0.22, 0.32, 0.75, 1.7], [0.1, 0.42, 0.75, 0.42, 0.9], [0.14, 0.62, 1.25, 0.2, 0.45]]; // o pó do tiro: distância da parede, tamanho, vida, força, impulso
const v3 = () => new THREE.Vector3(), corpo = () => ({ t: 0, max: 0, p: v3(), v: v3(), q: new THREE.Quaternion(), e: v3(), w: 0.1, s: 0.1, fino: 1, r: 0.1, g: 0.1, b: 0.1, solto: true, hits: 0, tine: null });
/** Só os `n` primeiros lugares vão para a placa */
function manda(a, n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
// Do que é feito: [tipo do furo, lascas por tiro, tamanho, quanto faísca, cor de dentro, metal]
export const MATERIAL = {
  reboco: [0, 6, 0.016, 0, '#a59a8a', 0], concreto: [0, 5, 0.014, 0.25, '#8f8a82', 0], tijolo: [0, 6, 0.017, 0.1, '#a8593f', 0], pedra: [0, 5, 0.012, 0.35, '#8b857a', 0], asfalto: [0, 5, 0.011, 0.2, '#4c4a48', 0],
  metal: [1, 0, 0.01, 1, '#c9ccd0', 1], madeira: [2, 7, 0.02, 0, '#c79a63', 0], pano: [3, 0, 0.01, 0, '#5a554e', 0],
};

const mancha = () => canvasTexture(128, 128, (x) => { // flocos somados: a borda da nuvem não é um círculo
  for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 34, R = 12 + Math.random() * 18, X = 64 + Math.cos(a) * r, Y = 64 + Math.sin(a) * r, g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(255,255,255,.20)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
}, false);

export class Efeitos {
  constructor(flashMat, latao) {
    this.g = new THREE.Group(); this.g.name = 'efeitos'; 
    this.vivos = {
      poeira: new Estoque(POEIRA, () => ({ x: 0.1, y: 0.1, z: 0.1, vx: 0.1, vy: 0.1, vz: 0.1, r: 0.1, g: 0.1, b: 0.1, tam: 0.1, op: 0.1, t: 0.1, max: 0.1, gira: 0.1, w: 0.1, d: 0.1 })), lascas: new Estoque(LASCAS, corpo), faiscas: new Estoque(FAISCAS, corpo), capsulas: new Estoque(CAPSULAS, corpo),
      riscos: new Estoque(RISCOS, () => ({ a: v3(), d: v3(), l: 0.1, n: 0.1, t: 0.1, max: 0.1, cor: RASTRO })), claroes: new Estoque(CLAROES, () => ({ s: null, t: 0.1 })),
    }; this.furo = 0;
    const malha = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.g.add(m); return m; };

    // ── Poeira e sangue: quadros virados para a câmera ──
    const q = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1); q.index = pl.index; q.setAttribute('position', pl.attributes.position); q.setAttribute('uv', pl.attributes.uv); q.instanceCount = 0;
    this.pA = new THREE.InstancedBufferAttribute(new Float32Array(POEIRA * 4), 4).setUsage(THREE.DynamicDrawUsage); this.pB = new THREE.InstancedBufferAttribute(new Float32Array(POEIRA * 4), 4).setUsage(THREE.DynamicDrawUsage); this.pC = new THREE.InstancedBufferAttribute(new Float32Array(POEIRA), 1).setUsage(THREE.DynamicDrawUsage);
    q.setAttribute('pA', this.pA); q.setAttribute('pB', this.pB); q.setAttribute('pC', this.pC);
    this.tex = mancha();
    this.poeiraMat = tapaSombra(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: null }, sol: { value: new THREE.Vector3(0, 1, 0) } }]),
      vertexShader: '#include <fog_pars_vertex>\nattribute vec4 pA,pB;attribute float pC;varying vec2 u,g;varying vec4 c;void main(){u=uv;vec2 q=position.xy;float a=cos(pC),b=sin(pC);q=vec2(q.x*a-q.y*b,q.x*b+q.y*a);g=q*2.;c=pB;vec4 mvPosition=viewMatrix*vec4(pA.xyz,1.);mvPosition.xy+=q*pA.w;mvPosition.z+=pA.w*.18;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: '#include <common>\n#include <fog_pars_fragment>\nvarying vec2 u,g;varying vec4 c;uniform sampler2D t;uniform vec3 sol;void main(){float a=texture2D(t,u).a;a=smoothstep(.02,.95,a)*c.a;if(a<.004)discard;vec3 n=vec3(g,sqrt(max(0.,1.-dot(g,g))));float l=.62+.5*max(dot(n,sol),0.)+.12*n.y;gl_FragColor=vec4(c.rgb*l,a);\n#include <fog_fragment>\n}' }));
    this.poeiraMat.uniforms.t.value = this.tex; this.mPoeira = new THREE.Mesh(q, this.poeiraMat); this.mPoeira.frustumCulled = false; this.g.add(this.mPoeira);

    // ── Lascas ──
    const lg = new THREE.IcosahedronGeometry(1, 0), a = lg.attributes.position; for (let i = 0; i < a.count; i++) { const h = Math.sin(a.getX(i) * 12.9 + a.getY(i) * 78.2 + a.getZ(i) * 37.7) * 0.28 + 0.85; a.setXYZ(i, a.getX(i) * h, a.getY(i) * h * 0.55, a.getZ(i) * h * 0.8); } lg.computeVertexNormals(); lg.deleteAttribute('uv');
    this.mLascas = malha(lg, comRebate(new THREE.MeshStandardMaterial({ roughness: 0.95 })), LASCAS); this.mLascas.setColorAt(0, COR.set('#ffffff')); this.mLascas.receiveShadow = true;
    // ── Faíscas e riscos de tiro: varetas que brilham ──
    const vara = new THREE.CylinderGeometry(1, 0.4, 1, 5).rotateX(Math.PI / 2), luz = () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.mFaiscas = malha(vara, luz(), FAISCAS); this.mFaiscas.setColorAt(0, COR); this.mRiscos = malha(vara, luz(), RISCOS); this.mRiscos.setColorAt(0, COR); this.mFaiscas.renderOrder = this.mRiscos.renderOrder = 3;
    // ── Cápsulas ──
    const perfil = [[0, 0], [0.0046, 0], [0.0046, 0.0012], [0.0038, 0.0018], [0.0038, 0.0026], [0.0048, 0.0032], [0.0048, 0.019], [0.0034, 0.022], [0.0034, 0.0265], [0.0026, 0.0265], [0.0026, 0.012], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y - 0.013));
    this.mCaps = malha(new THREE.LatheGeometry(perfil, 10), latao, CAPSULAS); this.mCaps.castShadow = true; this.mCaps.customDepthMaterial = SOMBRA_REPETIDA;
    // ── Granadas no ar: todas num pedido só ──
    this.mGran = malha(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial(), GRANADAS); this.mGran.setColorAt(0, VERDE); this.mGran.castShadow = true; this.mGran.customDepthMaterial = SOMBRA_REPETIDA;
    // ── Clarão do tiro dos outros ── cada lugar do estoque tem a sua luz
    this.sClarao = this.vivos.claroes.l.map((o) => { const s = (o.s = new THREE.Sprite(flashMat)); s.visible = false; this.g.add(s); return s; });

    // ── Furos ──
    const fg = new THREE.PlaneGeometry(1, 1); this.fA = new THREE.InstancedBufferAttribute(new Float32Array(FUROS * 4), 4); this.fB = new THREE.InstancedBufferAttribute(new Float32Array(FUROS * 4), 4); fg.setAttribute('fA', this.fA); fg.setAttribute('fB', this.fB);
    const fm = comRebate(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 1 })), chave = fm.customProgramCacheKey, antes = fm.onBeforeCompile;
    fm.onBeforeCompile = function (s, r) { antes.call(this, s, r); // fA: semente, tipo, metal, tamanho. fB: cor de dentro, idade do calor
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fA,fB;varying vec4 vA,vB;varying vec2 vU;varying vec3 fT,fU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=fA;vB=fB;vU=uv-.5;fT=normalize((modelViewMatrix*instanceMatrix*vec4(1.,0.,0.,0.)).xyz);fU=normalize((modelViewMatrix*instanceMatrix*vec4(0.,1.,0.,0.)).xyz);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vA,vB;varying vec2 vU;varying vec3 fT,fU;float fR,fM;vec2 fN;${RUIDO}
        // Altura do estrago (em frações do adesivo) e, de carona, cor e cobertura
        float estrago(vec2 p,out vec3 c,out float a){float s=vA.x,r=length(p),an=atan(p.y,p.x);vec2 q=p*9.+s*13.;float n=fb(q/64.+.5,64.,floor(s*50.),3),n2=vn(q*3.+40.,vec2(256.),7.),an2=an*1.2732+s*9.;float d=vn(vec2(an2*1.5+20.,2.),vec2(256.),floor(s*90.));vec3 I=vB.rgb;
          if(vA.y<.5){float R=.13+.09*d+.07*(n-.5),b=sm(R+.035,R-.02,r),f=sm(.050,.030,r),pe=sm(.30+.16*n,.10,r);c=mix(I*(.72+.5*n2),vec3(.012),f);c=mix(I*.85,c,max(b,.0));float ra=sm(.020,.0,abs(fract(an2*.62+(n-.5)*.35)-.5)*r*2.1)*sm(.42,.12,r)*step(.36,d);a=max(max(b,f),max(ra*.75,pe*.34*n));c=mix(c,vec3(.03),ra*(1.-b));return -(b*.10+f*.16)*(.75+.5*n2)-ra*.02;}
          if(vA.y<1.5){float f=sm(.062,.044,r),l=sm(.12,.085,r)*sm(.040,.075,r),q2=sm(.34,.07,r);c=mix(vec3(.10,.095,.09),I,l);c=mix(c,vec3(.006),f);float ri=sm(.03,.0,abs(fract(an2*1.9)-.5)*r*3.)*sm(.26,.08,r)*d;c=mix(c,I*.9,ri*(1.-f));a=max(max(f,l),max(q2*.42*(.5+n),ri*.8));return l*.05-f*.12-sm(.24,.06,r)*.05;}
          if(vA.y<2.5){vec2 e=p*vec2(1.,.34);float x=length(e+vec2((n2-.5)*.022,0.)),f=sm(.034,.022,length(p)),b=sm(.075+.035*d,.045,x)*sm(.44,.30,abs(p.y));c=mix(I*(.7+.6*n2),vec3(.02,.012,.008),f);a=max(b,f);return -(b*.05+f*.14)*(.6+.8*n2);}
          if(vA.y<3.5){float f=sm(.055,.040,r+.01*n2);c=vec3(.015);a=f;return -f*.05;}
          float k=sm(.50,.06,r+.22*(n-.5)+.08*(d-.5));c=mix(vec3(.030,.026,.022),vec3(.012),k)*(.6+.8*n2);a=k*.90;return -k*.004*n2;}`)
        .replace('#include <color_fragment>', `{vec3 c,k;float a,b,H=estrago(vU,c,a);if(a<.01)discard;const float e=.006;float x=estrago(vU+vec2(e,0.),k,b)-H,y=estrago(vU+vec2(0.,e),k,b)-H;fN=clamp(vec2(x,y)/e,-2.4,2.4);diffuseColor=vec4(c,a);fR=vA.y>.5&&vA.y<1.5?.42:.97;fM=vA.z*sm(.02,.2,dot(c,vec3(.33)));}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=fM;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal-fT*fN.x-fU*fN.y);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(2.6,.55,.08)*vB.w*sm(.11,.03,length(vU));');
    };
    fm.customProgramCacheKey = function () { return 'furo' + chave.call(this); };
    this.mFuros = new THREE.InstancedMesh(fg, fm, FUROS); this.mFuros.frustumCulled = false; this.mFuros.count = 0; this.mFuros.receiveShadow = true; this.mFuros.renderOrder = -1; this.g.add(this.mFuros); this.quente = [];
    this.luz = [0.5, 0.5, 0.5];
  }
  /** Luz do lugar: o mapa diz quanto chega ali, para a poeira do beco não brilhar como a do sol */
  usa(map) {
    this.limpa(); this.map = map; map.scene.add(this.g); this.solCor = map.sun.color.clone().multiplyScalar(map.sun.intensity / Math.PI); this.solDir = map.sun.position.clone().normalize();
  }
  claridade(p, k = 1) { const m = this.map, L = this.luz; if (!m?.rebate) return L.fill(0.8); m.rebate.media(p, L); const s = m.alcance(V.copy(p).addScaledVector(this.solDir, 0.08), this.solDir, 60) >= 60 ? 0.62 : 0; L[0] = (L[0] / Math.PI + this.solCor.r * s) * k; L[1] = (L[1] / Math.PI + this.solCor.g * s) * k; L[2] = (L[2] / Math.PI + this.solCor.b * s) * k; return L; }
  limpa() { for (const k in this.vivos) this.vivos[k].zera(); this.limpaFuros(); this.mPoeira.geometry.instanceCount = 0; for (const m of [this.mLascas, this.mFaiscas, this.mRiscos, this.mCaps, this.mGran]) m.count = 0; for (const s of this.sClarao) s.visible = false; }
  limpaFuros() { this.furo = 0; this.mFuros.count = 0; this.quente.length = 0; }

  puff(p, cor, tam, vida, sobe = 0.6, op = 0.7, luz = null) {
    const c = COR.set(cor), L = luz || (c.r > 0.9 && c.g < 0.6 ? null : this.claridade(p)); // fogo tem luz própria
    const o = this.vivos.poeira.pega(), a = L ? L[0] : 2.2, b = L ? L[1] : 2.2, d = L ? L[2] : 2.2; o.x = p.x; o.y = p.y; o.z = p.z; o.vx = rnd(0.5) * sobe; o.vy = sobe; o.vz = rnd(0.5) * sobe; o.r = c.r * a; o.g = c.g * b; o.b = c.b * d; o.tam = tam; o.op = op; o.t = o.max = vida; o.gira = Math.random() * 6.283; o.w = rnd(0.7); return o;
  }
  lasca(p, n, qual, k = 1, forca = 1) {
    const [, por, tam, faisca, cor] = MATERIAL[qual] || MATERIAL.reboco, N = Math.round(por * k * (0.6 + Math.random() * 0.8));
    for (let i = 0; i < N; i++) {
      const o = this.vivos.lascas.pega(), v = (1.1 + Math.random() * 2.6) * forca, k = 0.55 + Math.random() * 0.6; COR.set(cor); o.r = COR.r * k; o.g = COR.g * k; o.b = COR.b * k; o.s = tam * (0.25 + Math.random() ** 2 * 1.1);
      o.p.copy(p).addScaledVector(n, 0.02); o.v.set(rnd(1.3), rnd(1) + 0.9, rnd(1.3)).addScaledVector(n, 1.2 + Math.random()).multiplyScalar(v * 0.5); o.q.setFromAxisAngle(V.set(rnd(), rnd(), rnd()).normalize(), Math.random() * 6); o.e.set(rnd(), rnd(), rnd()).normalize();
      o.w = 8 + Math.random() * 22; o.fino = qual === 'madeira' ? 3.2 : 1; o.t = 2.6 + Math.random() * 1.6; o.solto = true;
    }
    const F = faisca && Math.random() < faisca ? Math.round((3 + Math.random() * 5) * Math.min(1, faisca + 0.3) * k) : 0;
    for (let i = 0; i < F; i++) this.faisca(p, n, 1);
  }
  faisca(p, n, k = 1) { const o = this.vivos.faiscas.pega(); o.t = o.max = 0.12 + Math.random() * 0.3; o.p.copy(p); o.v.set(rnd(), rnd() + 0.3, rnd()).addScaledVector(n, 0.9).multiplyScalar((3 + Math.random() * 7) * k); }
  /** Marca no que foi atingido. tam em metros */
  marca(p, n, qual, tam = 0.13, tipo = null) {
    const m = MATERIAL[qual] || MATERIAL.reboco, i = this.furo++ % FUROS; this.mFuros.count = Math.min(this.furo, FUROS); const t = tipo ?? m[0];
    S.setScalar(tam); Q.setFromUnitVectors(Z, n); if (t !== 2) Q.multiply(Q2.setFromAxisAngle(Z, Math.random() * 6.283)); else if (Math.abs(n.y) < 0.5) { M.lookAt(n, P.set(0, 0, 0), CIMA); Q.setFromRotationMatrix(M); }
    M.compose(P.copy(p).addScaledVector(n, 0.005 + (i % 7) * 0.0003), Q, S); this.mFuros.setMatrixAt(i, M); COR.set(m[4]); this.fA.setXYZW(i, Math.random(), t, m[5], tam); this.fB.setXYZW(i, COR.r, COR.g, COR.b, t === 1 ? 1 : 0); if (t === 1) this.quente.push({ i, t: 1 });
    this.mFuros.instanceMatrix.addUpdateRange(i * 16, 16); this.fA.addUpdateRange(i * 4, 4); this.fB.addUpdateRange(i * 4, 4); this.mFuros.instanceMatrix.needsUpdate = this.fA.needsUpdate = this.fB.needsUpdate = true; // só o furo novo
  }
  /** Bala na parede: furo, lascas e o pó que sai na direção da parede */
  impacto(p, n, qual, forte = 1) {
    this.marca(p, n, qual, (qual === 'metal' ? 0.10 : 0.125) + Math.random() * 0.05); this.lasca(p, n, qual, forte);
    if (qual === 'metal') return this.puff(P.copy(p).addScaledVector(n, 0.04), 0x8d8a86, 0.2, 0.22, 0.4, 0.28);
    const cor = COR2.set((MATERIAL[qual] || MATERIAL.reboco)[4]).lerp(AREIA, 0.45).getHex(), L = this.claridade(p); LUZ2[0] = L[0]; LUZ2[1] = L[1]; LUZ2[2] = L[2];
    for (const [d, tam, t, op, v] of PO) { const o = this.puff(P.copy(p).addScaledVector(n, d), cor, tam * (0.8 + forte * 0.25), t, 0.25, op, LUZ2); o.vx += n.x * v; o.vy += n.y * v; o.vz += n.z * v; }
  }
  risco(a, b, cor = RASTRO) { const l = a.distanceTo(b); if (l < 3) return; const o = this.vivos.riscos.pega(); o.a.copy(a); o.d.copy(b).sub(a).normalize(); o.l = l; o.n = Math.min(6, l * 0.5); o.t = o.max = Math.max(0.05, Math.min(0.16, l / 420)); o.cor = cor; }
  clarao(p, tam = 0.5) { const o = this.vivos.claroes.pega(), s = o.s; o.t = 0.05; s.visible = true; s.position.copy(p); s.scale.setScalar(tam); s.material.rotation = Math.random() * 6; }
  capsula(p, v, tine) { const o = this.vivos.capsulas.pega(); o.p.copy(p); o.v.copy(v); o.q.setFromAxisAngle(V.set(rnd(), rnd(), rnd()).normalize(), Math.random() * 6); o.e.set(1, rnd(0.4), rnd(0.6)).normalize(); o.w = 24; o.t = 9; o.hits = 0; o.tine = tine; }
  /** As granadas que as regras têm no ar, no ponto do caminho em que o quadro caiu */
  granadas(N, alfa) {
    const m = this.mGran; m.count = N.n; m.visible = N.n > 0; if (!N.n) return;
    for (let i = 0; i < N.n; i++) { const o = N.l[i]; m.setMatrixAt(i, M.makeTranslation(P.lerpVectors(o.antes, o.pos, alfa))); m.setColorAt(i, o.type === 'fumaca' ? CINZA : VERDE); } manda(m.instanceMatrix, N.n); manda(m.instanceColor, N.n);
  }

  passo(dt, camera) {
    const L = this.vivos; let S0 = L.poeira, l = S0.l, n = S0.passa(dt);
    // Poeira: do fundo para a frente. A ordem quase não muda de um quadro para o outro: basta acertar os vizinhos
    const C = camera.position, f = Math.exp(-dt * 2.2), fy = Math.exp(-dt * 1.2);
    for (let i = 0; i < n; i++) { const o = l[i]; o.vx *= f; o.vz *= f; o.vy *= fy; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.d = (o.x - C.x) ** 2 + (o.y - C.y) ** 2 + (o.z - C.z) ** 2; let k = i; while (k > 0 && l[k - 1].d < o.d) { l[k] = l[k - 1]; k--; } l[k] = o; }
    if (n) {
      this.poeiraMat.uniforms.sol.value.copy(this.solDir || CIMA).transformDirection(camera.matrixWorldInverse); const A = this.pA.array, B = this.pB.array, G = this.pC.array;
      for (let i = 0; i < n; i++) { const o = l[i], k = o.t / o.max, a = 1 - k, tam = o.tam * (0.35 + (1 - k * k) * 1.1), perto = Math.min(1, Math.max(0, Math.sqrt(o.d) / Math.max(tam, 0.2) - 0.25)), j = i * 4; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; A[j + 3] = tam * 1.25; B[j] = o.r; B[j + 1] = o.g; B[j + 2] = o.b; B[j + 3] = Math.min(1, a * 14) * k * o.op * perto; G[i] = o.gira + o.w * a; }
      manda(this.pA, n); manda(this.pB, n); manda(this.pC, n);
    }
    this.mPoeira.geometry.instanceCount = n; this.mPoeira.visible = n > 0;
    // Lascas caem, quicam e somem
    l = L.lascas.l; n = this.poe(this.mLascas, L.lascas, dt);
    for (let i = 0; i < n; i++) {
      const o = l[i]; if (o.solto) { o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt); o.q.multiply(Q.setFromAxisAngle(o.e, o.w * dt)); if (o.p.y < o.s * 0.5 && o.v.y < 0) { o.p.y = o.s * 0.5; o.v.y *= -0.32; o.v.x *= 0.55; o.v.z *= 0.55; o.w *= 0.45; if (Math.abs(o.v.y) < 0.35) o.solto = false; } }
      const k = Math.min(1, o.t * 2.5) * o.s; M.compose(o.p, o.q, S.set(k * o.fino, k, k * (o.fino > 1 ? 0.5 : 1))); this.mLascas.setMatrixAt(i, M); this.mLascas.setColorAt(i, COR.setRGB(o.r, o.g, o.b));
    }
    l = L.faiscas.l; n = this.poe(this.mFaiscas, L.faiscas, dt);
    for (let i = 0; i < n; i++) { const o = l[i]; o.v.y -= 9.8 * dt; o.v.multiplyScalar(Math.exp(-dt * 2.4)); o.p.addScaledVector(o.v, dt); if (o.p.y < 0.01) { o.p.y = 0.01; o.v.y *= -0.4; } const v = o.v.length(), k = o.t / o.max; Q.setFromUnitVectors(Z, V.copy(o.v).divideScalar(v || 1)); M.compose(o.p, Q, S.set(0.0022, 0.0022, 0.02 + v * 0.018)); this.mFaiscas.setMatrixAt(i, M); this.mFaiscas.setColorAt(i, COR.setRGB(16 * k, 8.5 * k * k, 3 * k * k * k)); }
    l = L.riscos.l; n = this.poe(this.mRiscos, L.riscos, dt);
    for (let i = 0; i < n; i++) { const o = l[i], k = 1 - o.t / o.max; Q.setFromUnitVectors(Z, o.d); M.compose(P.copy(o.a).addScaledVector(o.d, o.n / 2 + (o.l - o.n) * k), Q, S.set(0.007, 0.007, o.n)); this.mRiscos.setMatrixAt(i, M); this.mRiscos.setColorAt(i, COR.setRGB(o.cor[0], o.cor[1], o.cor[2]).multiplyScalar(0.7)); }
    l = L.capsulas.l; n = this.poe(this.mCaps, L.capsulas, dt);
    for (let i = 0; i < n; i++) {
      const o = l[i]; if (o.w) { o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt); o.q.premultiply(Q.setFromAxisAngle(o.e, o.w * dt)); if (o.p.y < 0.006 && o.v.y < 0) { o.p.y = 0.006; o.v.y *= -0.35; o.v.x *= 0.5; o.v.z *= 0.5; o.w *= 0.4; if (!o.hits++) o.tine?.(o.p); if (o.hits > 3) { o.w = 0; o.p.y = 0.0055; Q.setFromUnitVectors(CIMA, V.set(rnd(), 0, rnd()).normalize()); o.q.copy(Q); } } } // parada, ela fica deitada
      M.compose(o.p, o.q, S.setScalar(Math.min(1, o.t * 3))); this.mCaps.setMatrixAt(i, M);
    }
    S0 = L.claroes; if (S0.n) { S0.passa(dt); for (let i = S0.n; i < CLAROES; i++) S0.l[i].s.visible = false; }
    if (this.quente.length) { let k = 0; for (const o of this.quente) { o.t -= dt * 1.6; this.fB.setW(o.i, Math.max(0, o.t) ** 2); this.fB.addUpdateRange(o.i * 4, 4); if (o.t > 0) this.quente[k++] = o; } this.quente.length = k; this.fB.needsUpdate = true; }
  }
  /** Tira os que acabaram e deixa a malha pronta para receber os que sobraram */
  poe(m, S, dt) { const n = S.passa(dt); m.count = n; m.visible = n > 0; if (n) { manda(m.instanceMatrix, n); if (m.instanceColor) manda(m.instanceColor, n); } return n; }
  /** Uma peça de cada para a placa receber tudo antes do primeiro tiro */
  amostra(p) { const n = CIMA; this.impacto(p, n, 'reboco'); this.impacto(p, n, 'metal'); this.lasca(p, n, 'madeira'); this.faisca(p, n); this.capsula(p, V.set(0, 1, 0)); this.risco(p, E.copy(p).setY(p.y + 9)); this.mGran.setMatrixAt(0, M.makeTranslation(p)); this.mGran.count = 1; this.mGran.visible = true; }
  dispose() { this.g.removeFromParent(); this.g.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && !o.isSprite) o.material.dispose(); }); this.tex.dispose(); }
}
