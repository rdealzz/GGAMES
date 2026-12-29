import * as THREE from 'three';
import { clamp, rng } from '../../shared/util.js';
import { costa } from './mapa.js';
import { CORES_CEU } from './hora.js';
import { matagal } from './natureza.js';

// Coisas pequenas que se mexem: gaivotas na orla, folhas no vento e marca de pneu no asfalto.
// Gaivota e folha são contas no vértice: a CPU só diz onde está o jogador.
const N_GAIVOTAS = 26, N_FOLHAS = 150, N_MARCAS = 900;

function gaivota() { // corpo afinado, cauda e asa em duas partes; `asa` diz quanto o vértice bate
  const p = [], c = [], a = [], cinza = [0.42, 0.45, 0.49], branco = [0.86, 0.86, 0.84], preto = [0.05, 0.05, 0.055], bico = [0.85, 0.5, 0.08];
  const f = (vs, cor, as = [0, 0, 0]) => vs.forEach((v, i) => { p.push(...v); c.push(...(Array.isArray(cor[0]) ? cor[i] : cor)); a.push(as[i]); });
  const anel = [[-0.30, 0.02], [-0.16, 0.055], [0.02, 0.075], [0.17, 0.055], [0.24, 0.045], [0.31, 0.03]];
  for (let i = 0; i < anel.length - 1; i++) for (let k = 0; k < 5; k++) { const [z0, r0] = anel[i], [z1, r1] = anel[i + 1], q = (z, r, t) => [Math.cos((t / 5) * 6.2832) * r, Math.sin((t / 5) * 6.2832) * r + (z > 0.2 ? 0.02 : 0), z], A = q(z0, r0, k), B = q(z0, r0, k + 1), C = q(z1, r1, k + 1), D = q(z1, r1, k); f([A, C, B], branco); f([A, D, C], branco); }
  f([[0, 0.02, 0.38], [0.012, 0.03, 0.30], [-0.012, 0.03, 0.30]], bico); f([[0, 0.02, -0.26], [0.085, 0.01, -0.43], [-0.085, 0.01, -0.43]], branco);
  for (const s of [1, -1]) { const R = [0.04 * s, 0.05, 0.11], S = [0.04 * s, 0.05, -0.09], M = [0.32 * s, 0.05, 0.14], O = [0.33 * s, 0.05, -0.04], P = [0.70 * s, 0.05, -0.05]; f([R, M, S], cinza, [0, 0.45, 0]); f([S, M, O], cinza, [0, 0.45, 0.45]); f([M, P, O], [cinza, preto, cinza], [0.45, 1, 0.45]); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('cor', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('asa', new THREE.Float32BufferAttribute(a, 1)); return g;
}

export class Vida {
  constructor(scene, world) {
    const r = rng(29), g4 = (n) => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r(); return new THREE.InstancedBufferAttribute(a, 4); };
    this.world = world; const luz = { cSol: CORES_CEU.cSol, cHor: CORES_CEU.cHor, cDia: CORES_CEU.cDia, sun: { value: world.sun.position } };
    // ── Gaivotas: cada uma plana numa roda grande, sobe, desce e bate asa de vez em quando ──
    const gg = gaivota(); gg.setAttribute('q', g4(N_GAIVOTAS)); gg.instanceCount = N_GAIVOTAS;
    this.uG = { t: { value: 0 }, eixo: { value: new THREE.Vector3() }, ...luz };
    this.aves = new THREE.Mesh(gg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.uG, vertexShader: `
      attribute vec4 q;attribute vec3 cor;attribute float asa;uniform float t;uniform vec3 eixo;varying vec3 C,W;
      void main(){float raio=9.+q.x*26.,sen=q.y<.5?1.:-1.,w=(5.2+q.z*2.6)/raio*sen,a=t*w+q.w*6.2832;vec3 c=eixo+vec3((q.y-.5)*170.,7.+q.z*17.+sin(t*.23+q.x*9.)*3.,(q.w-.5)*52.);
        vec2 f=vec2(-sin(a),cos(a))*sen;float bate=smoothstep(.15,.65,sin(t*.37+q.w*40.)),b=mix(.10+.05*sin(t*.9+q.x*20.),sin(t*(8.5+q.x*2.)+q.y*30.)*.62+.12,bate),inc=.42*sen;
        vec3 p=position*1.25;float s=sign(p.x),x=abs(p.x);p.y+=asa*b*.62-asa*asa*.07;p.x=s*x*(1.-.28*asa*abs(b));p.z-=asa*.05*abs(b);
        p.xy=mat2(cos(inc),sin(inc),-sin(inc),cos(inc))*p.xy; // inclina para dentro da curva
        vec3 m=c+vec3(cos(a)*raio,0.,sin(a)*raio)+vec3(f.y*p.x+f.x*p.z,p.y,-f.x*p.x+f.y*p.z);C=cor;W=m;gl_Position=projectionMatrix*viewMatrix*vec4(m,1.);}`,
      fragmentShader: `varying vec3 C,W;uniform vec3 cSol,cHor,sun;uniform float cDia;
      void main(){vec3 n=normalize(cross(dFdx(W),dFdy(W)));vec3 s=normalize(sun);float d=dot(n,s)*sign(dot(n,cameraPosition-W)),z=distance(W,cameraPosition);
        gl_FragColor=vec4(C*((max(d,0.)+max(-d,0.)*.35)*cSol*1.7*(.25+.75*cDia)+cHor*.75),1.);gl_FragColor.rgb=mix(gl_FragColor.rgb,cHor,1.-exp(-z*.0012));}` }));
    // ── Folhas: caem em volta da câmera e o carro que passa levanta as do chão ──
    const fo = new THREE.InstancedBufferGeometry(), A = [0, 0, -0.5], B = [0.24, 0.05, 0], C = [0, 0, 0.5], D = [-0.24, 0.05, 0]; fo.setAttribute('position', new THREE.Float32BufferAttribute([A, C, B, A, D, C].flat(), 3)); fo.setAttribute('q', g4(N_FOLHAS)); fo.instanceCount = N_FOLHAS;
    this.uF = { t: { value: 0 }, eixo: { value: new THREE.Vector3() }, chao: { value: 0 }, quanto: { value: 0 }, carro: { value: new THREE.Vector4() }, vai: { value: new THREE.Vector2() }, ...luz };
    this.folhas = new THREE.Mesh(fo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.uF, vertexShader: `
      attribute vec4 q;uniform float t,chao,quanto;uniform vec3 eixo;uniform vec4 carro;uniform vec2 vai;varying vec3 C,W;
      mat3 gira(float a,float b){float c=cos(a),s=sin(a),d=cos(b),e=sin(b);return mat3(c,0.,-s,s*e,d,c*e,s*d,-e,c*d);}
      void main(){const float L=34.;float cai=.55+q.z*.5,ciclo=13./cai+5.,k=mod(t+q.w*ciclo,ciclo),y=max(9.*(1.-k*cai/9.),0.),no=step(.001,y); // cai, fica um tempo no chão e some
        vec2 b=q.xy*L+vec2(.55,.35)*(k*no+(1.-no)*9./cai)+vec2(sin(k*1.7+q.x*9.),cos(k*1.3+q.y*9.))*.5*no;b=mod(b-eixo.xz+L*.5,L)-L*.5+eixo.xz;
        vec3 p=vec3(b.x,chao+.075+y,b.y);float d=distance(p.xz,carro.xy),e=exp(-d*d*.10)*carro.w;p.y+=e*(.35+q.z*1.5)*max(0.,1.-y*.3);p.xz+=vai*e*(.5+q.w)+(p.xz-carro.xy)/max(d,.4)*e*.7;
        float giro=(k*(1.6+q.z*2.)*no+e*9.),s=(.045+.04*q.w)*step(q.z,quanto)*smoothstep(1.5,3.5,distance(p,cameraPosition))*smoothstep(0.,.6,k)*smoothstep(0.,1.,ciclo-k)*smoothstep(L*.5,L*.38,distance(b,eixo.xz));
        vec3 m=p+gira(giro+q.x*6.3,no*sin(k*2.3+q.y*6.)*1.2+e*5.)*(position*vec3(1.,1.,1.25))*s;C=mix(mix(vec3(.30,.17,.05),vec3(.42,.30,.07),q.x),vec3(.16,.20,.05),step(.62,q.w));W=m;gl_Position=projectionMatrix*viewMatrix*vec4(m,1.);}`,
      fragmentShader: `varying vec3 C,W;uniform vec3 cSol,cHor,sun;uniform float cDia;
      void main(){vec3 n=normalize(cross(dFdx(W),dFdy(W)));gl_FragColor=vec4(C*((.18+abs(dot(n,normalize(sun)))*.8)*cSol*1.35*(.2+.8*cDia)+cHor*.55),1.);}` }));
    // ── Marca de pneu: fita de quadrados que some do mais velho ──
    const mg = new THREE.BufferGeometry(), id = []; this.mp = new Float32Array(N_MARCAS * 12); this.ma = new Float32Array(N_MARCAS * 8); for (let i = 0; i < N_MARCAS; i++) { const k = i * 4; id.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    mg.setAttribute('position', new THREE.BufferAttribute(this.mp, 3).setUsage(THREE.DynamicDrawUsage)); mg.setAttribute('a', new THREE.BufferAttribute(this.ma, 2).setUsage(THREE.DynamicDrawUsage)); mg.setIndex(id);
    this.marcas = new THREE.Mesh(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'attribute vec2 a;varying vec2 A;varying float z;void main(){A=a;vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: 'varying vec2 A;varying float z;void main(){float b=abs(A.y);gl_FragColor=vec4(0.,0.,0.,A.x*smoothstep(1.,.72,b)*(.80+.20*smoothstep(.5,.35,abs(fract(b*2.4)-.5)))*smoothstep(170.,90.,z));}' }));
    for (const m of [this.aves, this.folhas, this.marcas]) { m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); } this.marcas.renderOrder = 7;
    this.mi = 0; this.rastro = new Map(); this.verdes = world.canteiros.filter((c) => c[2] === 'arvore'); this.conta = 0;
  }
  /** Um passo das marcas de um carro: `forca` de 0 a 1 é o quanto o pneu está raspando */
  risca(b, forca) {
    let q = this.rastro.get(b); if (forca < 0.05 || !b.onGround || b.surface !== 'road') { if (q) q.solto = true; return; }
    const s = Math.sin(b.heading), c = Math.cos(b.heading), tr = b.spec.moto ? [0] : [-0.76, 0.76], at = -1.28, p = tr.map((l) => [b.pos.x + s * at + c * l, b.pos.z + c * at - s * l]);
    if (!q || q.solto || Math.hypot(q.p[0][0] - p[0][0], q.p[0][1] - p[0][1]) > 5) { this.rastro.set(b, { p, f: 0, solto: false }); return; }
    if (Math.hypot(q.p[0][0] - p[0][0], q.p[0][1] - p[0][1]) < 0.34) return;
    p.forEach(([x, z], i) => {
      const [u, v] = q.p[i], dx = x - u, dz = z - v, l = Math.hypot(dx, dz) || 1, L = b.spec.moto ? 0.07 : 0.115, nx = (-dz / l) * L, nz = (dx / l) * L, k = this.mi++ % N_MARCAS, W = this.world, y = (X, Z) => W.ground(X, Z) + 0.068; // o asfalto é desenhado 6 cm acima do chão da física
      this.mp.set([u + nx, y(u + nx, v + nz), v + nz, u - nx, y(u - nx, v - nz), v - nz, x + nx, y(x + nx, z + nz), z + nz, x - nx, y(x - nx, z - nz), z - nz], k * 12); this.ma.set([q.f, 1, q.f, -1, forca, 1, forca, -1], k * 8);
    });
    q.p = p; q.f = forca; const g = this.marcas.geometry; g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = true;
  }
  passo(t, dt, foco, b, noite) {
    const X = clamp(foco.x, -930, 930), mar = costa(X), d = Math.abs(foco.z - mar); this.uG.t.value = this.uF.t.value = t; this.aves.visible = d < 420 && !noite;
    if (this.aves.visible) this.uG.eixo.value.set(Math.round(X / 90) * 90, 0, costa(Math.round(X / 90) * 90) - 24);
    if (this.conta-- <= 0) { this.conta = 20; let k = Math.min(1, matagal(foco.x, foco.z) * 1.2 + matagal(foco.x + 14, foco.z) * 0.4 + matagal(foco.x - 14, foco.z) * 0.4 + matagal(foco.x, foco.z + 14) * 0.4 + matagal(foco.x, foco.z - 14) * 0.4), n = 0; for (const [x, z] of this.verdes) if (Math.abs(x - foco.x) < 24 && Math.abs(z - foco.z) < 24) n++; this.quer = Math.min(1, k + n * 0.14); }
    const u = this.uF; u.quanto.value += ((this.quer || 0) - u.quanto.value) * Math.min(1, dt * 1.5); this.folhas.visible = u.quanto.value > 0.02; u.eixo.value.copy(foco); u.chao.value = this.world.ground(foco.x, foco.z);
    const v = Math.min(1, Math.abs(b.speed) / 22); u.carro.value.set(b.pos.x - Math.sin(b.heading) * 1.6, b.pos.z - Math.cos(b.heading) * 1.6, 0, v); u.vai.value.set(b.vel.x, b.vel.z).multiplyScalar(0.09);
  }
}
