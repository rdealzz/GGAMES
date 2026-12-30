import * as THREE from 'three';

// Clarão da boca do cano. O gás sai branco de quente, abre, esfria para laranja e some em três ou quatro quadros. Cada boca espalha o fogo do seu jeito:
// pistola faz uma bola, o quebra-chama do M4 abre em pontas, o AK joga um jato comprido e o freio do AWP sopra para os lados.
// São retalhos esticados na direção do jato, somados em HDR: o brilho em volta sai do pós-processamento, não de um desenho.
const VIDA = 0.055, POR_TIRO = 7;
// Cada jato: [lado, cima, frente, comprimento, largura]
const BOCA = {
  bola:    { nucleo: 1.15, jatos: [[0, 0, 1, 1.15, 0.6], [0.7, 0.35, 0.6, 0.5, 0.34], [-0.7, 0.35, 0.6, 0.5, 0.34]] },
  jato:    { nucleo: 0.85, jatos: [[0, 0, 1, 2.0, 0.5], [0, 0.55, 0.85, 1.0, 0.3], [0.45, 0.1, 0.9, 0.8, 0.26], [-0.45, 0.1, 0.9, 0.8, 0.26]] },
  estrela: { nucleo: 0.8, jatos: [[0, 0, 1, 1.25, 0.38], [0, 0.95, 0.5, 1.05, 0.26], [0.86, 0.15, 0.5, 1.0, 0.26], [-0.86, 0.15, 0.5, 1.0, 0.26], [0.5, -0.6, 0.6, 0.6, 0.2]] },
  freio:   { nucleo: 0.95, jatos: [[0, 0, 1, 1.2, 0.42], [1, 0.12, -0.12, 1.5, 0.4], [-1, 0.12, -0.12, 1.5, 0.4], [0.9, 0.3, 0.45, 0.8, 0.3], [-0.9, 0.3, 0.45, 0.8, 0.3]] },
};
const D = new THREE.Vector3(), L = new THREE.Vector3(), C = new THREE.Vector3(), CIMA = new THREE.Vector3(0, 1, 0);

export class Clarao {
  constructor(tiros = 1) {
    this.max = tiros * POR_TIRO; this.n = 0; const q = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); q.index = p.index; q.setAttribute('position', p.attributes.position);
    const at = (nome) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage); q.setAttribute(nome, a); return a; };
    this.a = at('fa'); this.b = at('fb'); this.c = at('fc'); q.instanceCount = 0; // a: lugar e largura · b: direção e comprimento (0 = núcleo redondo) · c: semente, idade, força, recém-nascido
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 fa,fb,fc;varying vec2 g;varying vec4 c;varying float jato;
        void main(){c=fc;jato=step(.0001,fb.w);float cr=.55+.75*sqrt(fc.y);vec3 P=(modelMatrix*vec4(fa.xyz,1.)).xyz;vec2 q=position.xy;g=q*2.;
          if(jato<.5){vec4 v=viewMatrix*vec4(P,1.);v.xy+=q*2.*fa.w*cr;gl_Position=projectionMatrix*v;return;}
          vec3 d=normalize(mat3(modelMatrix)*fb.xyz),o=cameraPosition-P,l=cross(d,o);l/=max(length(l),1e-4);
          g=vec2(q.x+.5,q.y*2.);P+=d*(q.x+.5+.12*fc.y)*fb.w*cr+l*q.y*2.*fa.w*(.8+.5*fc.y);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
      fragmentShader: `varying vec2 g;varying vec4 c;varying float jato;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+c.x*91.7)*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){return n(p)*.6+n(p*2.3+7.)*.28+n(p*5.1+3.)*.12;}
        void main(){float t=c.y,q; // q = calor: 1 branco, 0 apagado
          if(jato<.5){float r=length(g),a=atan(g.y,g.x);float p=fb(vec2(a*2.2+c.x*40.,r*2.-t*2.));q=smoothstep(1.,.05,r*(1.25-.75*p+t*.35));q*=q*1.05;}
          else{float x=g.x,v=fb(vec2(x*3.6-t*4.+c.x*30.,g.y*1.7+c.x*9.)),w=pow(x+.015,.45)*pow(max(1.-x,0.),.75)*1.45*(.45+.95*v);q=smoothstep(1.,.0,abs(g.y)/max(w,.001))*(1.-x*.55);q*=smoothstep(0.,.06,x)*smoothstep(1.,.7,x+.35*(1.-v));}
          q*=1.-.45*t;float fim=1.-smoothstep(.35,1.,t);if(q*fim<.004)discard;
          vec3 k=mix(vec3(1.,.13,.012),mix(vec3(1.,.42,.10),vec3(1.,.86,.62),smoothstep(.45,.95,q)),smoothstep(.08,.5,q)); // corpo negro em três pontos
          gl_FragColor=vec4(k*(q*q*24.+q*2.2)*fim*c.z,1.);}` });
    this.mesh = new THREE.Mesh(q, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false;
  }
  _poe(x, y, z, larg, dx, dy, dz, comp, forca) {
    if (this.n >= this.max) return; const i = this.n++; this.a.setXYZW(i, x, y, z, larg); this.b.setXYZW(i, dx, dy, dz, comp); this.c.setXYZW(i, Math.random(), 0, forca, 1);
  }
  /** p e d no espaço de quem segura a malha; tam em metros. fogo = [força, desenho] de weapons.js */
  acende(p, d, [forca, nome], tam = 0.16) {
    if (!(forca > 0)) return; const B = BOCA[nome] || BOCA.bola, f = 0.55 + 0.45 * forca, s = tam * Math.sqrt(forca) * (0.85 + Math.random() * 0.3), giro = (Math.random() - 0.5) * 0.7, c = Math.cos(giro), e = Math.sin(giro);
    L.crossVectors(d, CIMA).normalize(); C.crossVectors(L, d);
    this._poe(p.x + d.x * s * 0.2, p.y + d.y * s * 0.2, p.z + d.z * s * 0.2, s * B.nucleo * 0.62, 0, 0, 0, 0, f);
    for (const [l, u, z, comp, larg] of B.jatos) { const l1 = l * c - u * e, u1 = l * e + u * c, k = 0.7 + Math.random() * 0.6; D.copy(d).multiplyScalar(z).addScaledVector(L, l1).addScaledVector(C, u1).normalize(); this._poe(p.x, p.y, p.z, s * larg * 0.5, D.x, D.y, D.z, s * comp * k, f * 0.8); }
    this.mesh.visible = true;
  }
  passo(dt) {
    if (!this.n) return; const { a, b, c } = this; let n = 0;
    for (let i = 0; i < this.n; i++) { const novo = c.array[i * 4 + 3], t = novo ? 0 : c.array[i * 4 + 1] + dt / VIDA; /* mesmo a 20 quadros por segundo ele aparece inteiro uma vez */ if (t >= 1) continue; if (n !== i) for (const q of [a, b, c]) q.array.copyWithin(n * 4, i * 4, i * 4 + 4); c.array[n * 4 + 1] = t; c.array[n * 4 + 3] = 0; n++; }
    this.n = n; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (!n) return;
    for (const q of [a, b, c]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; }
  }
  apaga() { this.n = 0; this.mesh.geometry.instanceCount = 0; this.mesh.visible = false; }
  /** Um retalho invisível, para a placa receber o programa antes do primeiro tiro */
  amostra() { this.n = 0; this._poe(0, 0, 0, 0, 0, 0, 0, 0, 0); this.mesh.geometry.instanceCount = 1; this.mesh.visible = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
