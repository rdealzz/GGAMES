import * as THREE from 'three';
import { Boneco, sortear } from '../../animation/boneco.js';
import { noBlur } from '../../assets/malha.js';
import { malhaMoto } from './motoModel.js';

// ─────────────────────────────────────────────────────────────
//  PILOTO: a pessoa em cima da moto, de capacete.
// ─────────────────────────────────────────────────────────────
const SOMBRA = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), viseira = new THREE.MeshPhysicalMaterial({ color: 0x0a0d12, roughness: 0.06, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5 });
const M = new THREE.Matrix4(), E = new THREE.Vector3();
// Casco na cor da moto, com faixa no meio e desenho dos lados
function casco(a, b) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04 }), u = { cA: { value: new THREE.Color(a) }, cB: { value: new THREE.Color(b) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 sf;varying vec3 vP;varying float vM;varying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vM=sf.x;vAo=sf.y/255.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;varying float vM;varying float vAo;uniform vec3 cA,cB;float gT;')
      .replace('#include <color_fragment>', `{ gT=step(vM,.5); float w=fwidth(vP.x)+1e-5,q=abs(vP.x),y=vP.y-.02+(vP.z+.07)*.42,v=fwidth(y)+1e-5;
        float f=smoothstep(w,-w,abs(q-.026)-.009)*step(.045,vP.y),l=smoothstep(v,-v,abs(y+.062)-.02)*step(.06,q)*step(vP.z,.05),e=smoothstep(v,-v,abs(y+.098)-.0045)*step(.06,q);
        diffuseColor.rgb=mix(vec3(.012),mix(cA,cB,max(f,max(l,e))),gT)*mix(.35,1.,vAo); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.72,.3,gT);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=gT;');
  };
  m.customProgramCacheKey = () => 'casco'; return noBlur(m);
}
noBlur(viseira);

export class Piloto {
  /** detalhe: 'perto' (jogador) ou 'longe'. Sem `look`, sorteia uma pessoa. */
  constructor(look, detalhe = 'longe', cores = ['#e6e8ea', '#c1121f']) {
    const l = look || sortear(Math.random); this.b = new Boneco({ ...l, cabelo: 'raspado', cabeca: 'nada', oculos: false, ...(l.blusa?.startsWith('vestido') || l.blusa === 'nu' || l.blusa === 'top' ? { blusa: l.sexo === 'f' ? 'camiseta' : 'jaqueta', baixo: 'jeans' } : {}) }, detalhe);
    this.mat = casco(...cores); const g = malhaMoto('capacete'), t = detalhe === 'longe' ? g.corpoL : g.corpo, c = (this.cap = new THREE.Group()), k = 1 / this.b.root.scale.x, o = this.b.J.olhoL, h = this.b.J.head;
    this.casco = new THREE.Mesh(t, this.mat); this.vis = new THREE.Mesh(g.bolha, viseira); this.casco.castShadow = this.casco.receiveShadow = true; c.add(this.casco, this.vis); this.eu = false;
    this.base = new THREE.Matrix4().compose(E.set(0, o[2] - h[2], o[3] - h[3]), new THREE.Quaternion(), new THREE.Vector3(k, k, k)); c.matrixAutoUpdate = false; this.perto = detalhe === 'perto';
    if (this.perto) this.b.root.add(c); else { c.matrix.copy(this.base); this.b.bones.head.add(c); }
  }
  cores(a, b) { this.mat.dispose(); this.mat = casco(a, b); if (!this.eu) this.casco.material = this.mat; }
  // Em primeira pessoa a cabeça some da vista, mas continua na sombra
  primeira(v) { if (this.eu === v) return; this.eu = v; this.vis.visible = !v; this.casco.material = v ? SOMBRA : this.mat; if (!v) this.b.bones.head.scale.setScalar(1); }
  /** s: mesmos campos da pose `pilota` de boneco.js */
  update(dt, s) {
    const k = 1 / this.b.root.scale.x, D = s.moto; if (this.de !== D) { this.de = D; this.M = { inc: D.inc, banco: D.banco.map((v) => v * k), guidao: D.guidao.map((v) => v * k), pedal: D.pedal.map((v) => v * k) }; }
    this.b.update(dt, { ...s, modo: 'pilota', moto: this.M });
    if (this.perto) { const h = this.b.bones.head; h.scale.setScalar(1); let p = h; M.identity(); while (p && p !== this.b.root) { p.updateMatrix(); M.premultiply(p.matrix); p = p.parent; } this.cap.matrix.multiplyMatrices(M, this.base); this.cap.matrixWorldNeedsUpdate = true; if (this.eu) h.scale.setScalar(0.001); }
  }
  dispose() { this.b.dispose(); this.mat.dispose(); }
}
