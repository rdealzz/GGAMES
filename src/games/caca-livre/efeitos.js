import * as THREE from 'three';
import { FX, FXG } from './ceu.js';

// Fumaça, fogo, faíscas, rastros e balas. Cada partícula nasce com tudo que precisa e a placa de vídeo faz o resto:
// o processador só escreve na hora em que ela nasce.
const AGORA = { value: 0 }, N = 3400, S = 9000, B = 700;
const MIST = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
class Anel { // lista circular: o mais antigo dá lugar ao novo
  constructor(n, nomes, mat, cena) { this.n = n; this.i = 0; this.g = quad(); this.a = nomes.map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, a); return a; }); this.g.instanceCount = n; this.m = new THREE.Mesh(this.g, mat); this.m.frustumCulled = false; cena.add(this.m); this.de = this.novos = 0; this.zera(); }
  zera() { for (const a of this.a) { a.array.fill(-1e4); a.needsUpdate = true; } this.novos = 0; }
  poe(...v) { const o = this.i * 4; for (let k = 0; k < this.a.length; k++) this.a[k].array.set(v[k], o); if (!this.novos) this.de = this.i; this.novos++; this.i = (this.i + 1) % this.n; }
  sobe() { if (!this.novos) return; const n = Math.min(this.novos, this.n), f = Math.min(n, this.n - this.de); for (const a of this.a) { a.addUpdateRange(this.de * 4, f * 4); if (n > f) a.addUpdateRange(0, (n - f) * 4); a.needsUpdate = true; } this.novos = 0; }
}
// tipos: 0 fumaça, 1 fogo, 2 faísca, 3 clarão, 4 água ou poeira (sem calor)
export class Efeitos {
  constructor(cena) {
    const u = { ...FX, agora: AGORA };
    this.nuvens = new Anel(N, ['iA', 'iB', 'iC', 'iD'], new THREE.ShaderMaterial({ ...MIST, uniforms: u,
      vertexShader: `attribute vec4 iA,iB,iC,iD;uniform float agora;varying vec2 q;varying vec4 vC;varying float vA,vT,vS,vD;varying vec3 vL;uniform vec3 solD;
        void main(){float t=agora-iA.w,a=t/iB.w;vA=a;vT=iD.z;vS=iD.w;vC=iC;q=position.xy;if(a<0.||a>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
          float ar=vT<.5?1.5:vT<1.5?2.6:vT<2.5?.9:vT<3.5?0.:1.9;vec3 p=iA.xyz+(ar>0.?iB.xyz*(1.-exp(-t*ar))/ar:iB.xyz*t);if(vT>1.5&&vT<2.5||vT>3.5)p.y-=(vT>3.5?4.:9.)*t*t*.5;if(vT<.5)p.y+=t*1.6;
          float s=mix(iD.x,iD.y,vT>1.5&&vT<3.5?a:1.-pow(1.-a,2.6));vec4 v=viewMatrix*vec4(p,1.);vD=-v.z;
          if(vT>1.5&&vT<2.5){vec3 w=mat3(viewMatrix)*(iB.xyz*exp(-t*ar)-vec3(0.,9.*t,0.));vec2 d=normalize(w.xy+1e-4);float L=min(length(w)*.045,14.)*(1.-a);v.xy+=d*position.y*(s+L)+vec2(d.y,-d.x)*position.x*max(s*.35,vD*.0011);}
          else{float g=vS*6.28+(vT<.5?a*.7:0.),c=cos(g),n=sin(g);v.xy+=mat2(c,n,-n,c)*position.xy*s;q=position.xy;vL=mat3(viewMatrix)*solD;vL.xy=mat2(c,-n,n,c)*vL.xy;}
          gl_Position=projectionMatrix*v;}`,
      fragmentShader: `varying vec2 q;varying vec4 vC;varying float vA,vT,vS,vD;varying vec3 vL;${FXG}
        void main(){float r=length(q);if(r>1.&&vT!=2.)discard;
          if(vT>2.5&&vT<3.5){float v=ve(vD,20.);float g=pow(max(1.-r,0.),2.5)+pow(max(1.-r,0.),12.)*4.;gl_FragColor=vec4(vC.rgb*vC.a*g*pow(1.-vA,2.2)*v,0.);return;}
          if(vT>1.5&&vT<2.5){float v=ve(vD,1.);gl_FragColor=vec4(vC.rgb*vC.a*(1.-abs(q.x))*(1.-q.y*q.y)*pow(1.-vA,1.4)*v,0.);return;}
          vec2 o=vec2(vS*7.31,vS*3.77);float n=texture2D(nuvW,q*.034+o).b*.62+texture2D(nuvW,q*.11+o*1.7-vA*.02).b*.38;n=n*1.9-.45;
          float d=smoothstep(1.,.25,r+(.55-n)*.85);if(d<=.004)discard;float v=ve(vD,vT>3.5?1.5:3.);if(v<=0.)discard;
          vec3 N=vec3(q+(n-.5)*.5,sqrt(max(0.,1.-r*r))+.25);float lz=clamp(dot(normalize(N),vL)*.55+.5,0.,1.);
          if(vT<.5||vT>3.5){float a=d*vC.a*(vT>3.5?smoothstep(0.,.06,vA):1.)*pow(1.-vA,1.3)*v;vec3 c=vC.rgb*(ambC*.62+solC*.2*lz*(.55+.45*n));if(vT<.5){float q2=smoothstep(.2,0.,vA)*smoothstep(.45,.95,d*n*1.5);c+=vec3(2.6,.75,.12)*q2*step(vC.r,.2);}gl_FragColor=vec4(c*a,a);}
          else{float h=(1.-vA)*(.35+.9*d*n);vec3 c=mix(vec3(.9,.09,.01),mix(vec3(3.6,1.05,.14),vec3(6.,4.2,2.3),smoothstep(.55,1.,h)),smoothstep(.12,.6,h));float a=d*pow(1.-vA,.8)*vC.a*v;gl_FragColor=vec4(c*a*1.15,a*.55);}}` }), cena);
    this.rastros = new Anel(S, ['iA', 'iB', 'dA', 'dB', 'iC', 'iE'], new THREE.ShaderMaterial({ ...MIST, side: THREE.DoubleSide, uniforms: { ...u },
      vertexShader: `attribute vec4 iA,iB,dA,dB,iC,iE;uniform float agora;varying vec4 vC;varying float vY,vD,vA,vK;varying vec2 vU;
        void main(){float e=position.x*.5+.5,a0=(agora-iA.w)/iE.z,a1=(agora-iB.w)/iE.z,a=mix(a0,a1,e);if(iA.w<-5e3||a1>1.){gl_Position=vec4(2.,2.,2.,1.);return;}a=clamp(a,0.,1.);
          vec3 p=mix(iA.xyz,iB.xyz,e),d=mix(dA.xyz,dB.xyz,e),l=cross(d,p-cameraPosition);l/=max(length(l),1e-3);float w=(dA.w+dB.w*sqrt(a))*mix(.12,1.,smoothstep(0.,.07,a*iE.z));vec4 v=viewMatrix*vec4(p,1.);vD=-v.z;w=max(w,vD*.0008);vK=min(1.,(dA.w+dB.w*sqrt(a))/w*1.2);
          p+=l*w*position.y;vC=iC;vC.a*=mix(.3,1.,smoothstep(0.,.07,a*iE.z));vY=position.y;vA=a;vU=vec2(mix(iE.x,iE.y,e),iE.w);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec4 vC;varying float vY,vD,vA,vK;varying vec2 vU;${FXG} void main(){float v=ve(vD,2.);if(v<=0.)discard;float n=texture2D(nuvW,vec2(vU.x*.0016,vY*.028+vU.y)).b*.6+texture2D(nuvW,vec2(vU.x*.0047,vY*.07-vU.y)).b*.4;n=n*1.8-.4;
        float b=1.-abs(vY),a=smoothstep(0.,.7,b-(.5-n)*.7*min(1.,vA*5.+.15))*vC.a*pow(1.-vA,1.6)*vK*v;gl_FragColor=vec4(vC.rgb*(ambC*.66+solC*.19*(.6+.6*n))*a,a);}` }), cena);
    // Balas, chamas de míssil, iscas e luzes: refeitas a cada quadro
    const g = quad(); this.bA = new THREE.InstancedBufferAttribute(new Float32Array(B * 4), 4); this.bB = new THREE.InstancedBufferAttribute(new Float32Array(B * 4), 4); this.bC = new THREE.InstancedBufferAttribute(new Float32Array(B * 3), 3); for (const a of [this.bA, this.bB, this.bC]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.bA); g.setAttribute('iB', this.bB); g.setAttribute('iC', this.bC); g.instanceCount = 0; this.gB = g; this.nB = 0;
    this.luzes = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MIST, blendDst: THREE.OneFactor, uniforms: { ...FX },
      vertexShader: `attribute vec4 iA,iB;attribute vec3 iC;varying vec2 q;varying vec3 vC;varying float vD,vR;void main(){vec3 a=iA.xyz,b=iA.xyz+iB.xyz;q=position.xy;vC=iC;vec4 A=viewMatrix*vec4(a,1.),Z=viewMatrix*vec4(b,1.);if(A.z>-1.&&Z.z>-1.){gl_Position=vec4(2.,2.,2.,1.);return;}if(A.z>-1.)A=mix(Z,A,(-1.-Z.z)/(A.z-Z.z));if(Z.z>-1.)Z=mix(A,Z,(-1.-A.z)/(Z.z-A.z));
          float L=length(Z.xyz-A.xyz);vec4 v=position.y<0.?A:Z;vD=-v.z;float w=max(iA.w,vD*iB.w);vR=L<.01?1.:0.;vec4 pa=projectionMatrix*A,pb=projectionMatrix*Z;vec2 d=pb.xy/pb.w-pa.xy/pa.w;d.x*=projectionMatrix[1][1]/projectionMatrix[0][0];float dl=length(d);d=dl<1e-5?vec2(0.,1.):d/dl;v.xy+=(vec2(d.y,-d.x)*position.x+d*position.y*(vR>.5?1.:1.))*w;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `varying vec2 q;varying vec3 vC;varying float vD,vR;${FXG} void main(){float v=ve(vD,1.);float r=vR>.5?length(q):abs(q.x),g=pow(max(0.,1.-r),2.)*.6+pow(max(0.,1.-r),9.)*2.2;if(vR<.5)g*=smoothstep(1.,.85,abs(q.y));gl_FragColor=vec4(vC*g*v,0.);}` })); this.luzes.frustumCulled = false; cena.add(this.luzes);
  }
  /** p posição, v velocidade, vida em segundos, de/ate raio em metros, cor linear, forca = opacidade */
  puf(tipo, p, vx, vy, vz, vida, de, ate, r, g, b, forca = 1, atraso = 0) { this.nuvens.poe([p.x, p.y, p.z, AGORA.value + atraso], [vx, vy, vz, vida], [r, g, b, forca], [de, ate, tipo, Math.random()]); }
  /** Fita de fumaça. `r` guarda o último ponto; chame a cada quadro com a posição nova */
  fita(r, p, { passo = 14, w = 0.6, cresce = 5, vida = 3, cor = [0.85, 0.86, 0.88], a = 0.6 } = {}) {
    if (!r.p) { r.p = p.clone(); r.d = new THREE.Vector3(); r.t = AGORA.value; r.L = Math.random() * 900; r.s = Math.random(); r.k = false; return; }
    const dx = p.x - r.p.x, dy = p.y - r.p.y, dz = p.z - r.p.z, l = Math.hypot(dx, dy, dz); if (l < passo) return; if (l > 400) { r.p.copy(p); r.k = false; r.t = AGORA.value; return; } const x = dx / l, y = dy / l, z = dz / l; if (!r.k) { r.d.set(x, y, z); r.k = true; r.a = 0; }
    const t = AGORA.value, D0 = r.d; this.rastros.poe([r.p.x, r.p.y, r.p.z, r.t], [p.x, p.y, p.z, t], [D0.x, D0.y, D0.z, w], [x, y, z, cresce], [cor[0], cor[1], cor[2], a], [r.L, r.L + l, vida, r.s]); r.d.set(x, y, z); r.p.copy(p); r.t = t; r.L += l;
  }
  /** Traço ou ponto de luz só neste quadro. min: largura mínima em fração da distância */
  luz(p, d, comp, larg, r, g, b, min = 0.0012) { if (this.nB >= B) return; const i = this.nB++, o = i * 4; this.bA.array[o] = p.x; this.bA.array[o + 1] = p.y; this.bA.array[o + 2] = p.z; this.bA.array[o + 3] = larg; this.bB.array[o] = d ? d.x * comp : 0; this.bB.array[o + 1] = d ? d.y * comp : 0; this.bB.array[o + 2] = d ? d.z * comp : 0; this.bB.array[o + 3] = min; this.bC.array[i * 3] = r; this.bC.array[i * 3 + 1] = g; this.bC.array[i * 3 + 2] = b; }
  explosao(p, k = 1, v = null) {
    const vx = v ? v.x * 0.35 : 0, vy = v ? v.y * 0.35 : 0, vz = v ? v.z * 0.35 : 0, r = (a) => (Math.random() - 0.5) * 2 * a, Q = new THREE.Vector3(); this.puf(3, p, vx, vy, vz, 0.4, 90 * Math.pow(k, 0.55), 60 * Math.pow(k, 0.55), 7, 4.6, 2.4, 1.3); this.puf(3, p, vx, vy, vz, 1.2, 46 * Math.pow(k, 0.7), 70 * Math.pow(k, 0.7), 2.6, 0.9, 0.2, 0.8);
    for (let i = 0; i < 15 * Math.min(k, 2); i++) { Q.set(p.x + r(4 * k), p.y + r(4 * k), p.z + r(4 * k)); this.puf(0, Q, vx + r(24 * k), vy + r(18 * k) + 5, vz + r(24 * k), 3 + Math.random() * 2.8, 5 * k, (15 + Math.random() * 12) * k, 0.055, 0.05, 0.048, 0.85); }
    for (let i = 0; i < 17 * Math.min(k, 2); i++) { Q.set(p.x + r(3 * k), p.y + r(3 * k), p.z + r(3 * k)); this.puf(1, Q, vx + r(46 * k), vy + r(40 * k) + 4, vz + r(46 * k), 0.55 + Math.random() * 0.9, 4 * k, (9 + Math.random() * 10) * k, 1, 1, 1, 0.95, Math.random() * 0.1); }
    for (let i = 0; i < 34; i++) this.puf(2, p, vx + r(150 * k), vy + r(130 * k) + 20, vz + r(150 * k), 0.7 + Math.random() * 1.5, 0.5, 0.2, 5, 2.4, 0.7, 1);
  }
  impacto(p, v) { const r = (a) => (Math.random() - 0.5) * 2 * a; this.puf(3, p, v.x, v.y, v.z, 0.09, 4, 2, 5, 3.6, 2, 1); for (let i = 0; i < 4; i++) this.puf(2, p, v.x * 0.8 + r(60), v.y * 0.8 + r(60), v.z * 0.8 + r(60), 0.25 + Math.random() * 0.3, 0.2, 0.1, 5, 3, 1.2, 1); this.puf(0, p, v.x * 0.6 + r(8), v.y * 0.6 + r(8), v.z * 0.6 + r(8), 0.9, 1, 4, 0.3, 0.3, 0.3, 0.35); }
  agua(p, k = 1) { const r = (a) => (Math.random() - 0.5) * 2 * a; for (let i = 0; i < 16; i++) this.puf(4, p, r(16 * k), (18 + Math.random() * 62) * k, r(16 * k), 1.6 + Math.random() * 1.6, 3 * k, (9 + Math.random() * 8) * k, 0.9, 0.95, 1, 0.55); }
  poeira(p, k = 1, c = [0.55, 0.38, 0.24]) { const r = (a) => (Math.random() - 0.5) * 2 * a; for (let i = 0; i < 14; i++) this.puf(4, p, r(26 * k), (8 + Math.random() * 40) * k, r(26 * k), 2 + Math.random() * 2, 3 * k, (12 + Math.random() * 9) * k, c[0], c[1], c[2], 0.6); }
  comeca(agora) { AGORA.value = agora; this.nB = 0; }
  sobe() { this.nuvens.sobe(); this.rastros.sobe(); this.gB.instanceCount = this.nB; if (this.nB) for (const a of [this.bA, this.bB, this.bC]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.nB * a.itemSize); a.needsUpdate = true; } this.luzes.visible = this.nB > 0; }
  zera() { this.nuvens.zera(); this.rastros.zera(); this.nB = 0; }
  dispose() { for (const m of [this.nuvens.m, this.rastros.m, this.luzes]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
