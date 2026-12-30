import * as THREE from 'three';
import { Boneco } from '../../animation/boneco.js';
import { clamp, damp, wrapAngle } from '../../core/util.js';

// ─────────────────────────────────────────────────────────────
//  A PÉ: o personagem do jogador fora do carro, com câmera por cima do ombro.
// ─────────────────────────────────────────────────────────────
const G = 17, R = 0.3, v3 = (x, y, z) => new THREE.Vector3(x, y, z), alvo = v3(0, 0, 0), olho = v3(0, 0, 0), dir = v3(0, 0, 0);

// Até onde a câmera pode recuar sem entrar em parede. Carros (com `alto`) só atrapalham se ela estiver abaixo do teto
export function visada(w, x0, z0, dx, dz, max, y) {
  const n = 9; for (let i = 1; i <= n; i++) {
    const t = (max * i) / n, x = x0 + dx * t, z = z0 + dz * t;
    for (const o of w.near(x, z)) {
      if (o.r !== undefined || Math.min(o.hw, o.hd) < 0.1 || (o.alto && (!y || y(t) > w.ground(o.x, o.z) + o.alto))) continue;
      const ex = x - o.x, ez = z - o.z, a = ex * o.c - ez * o.s, b = ex * o.s + ez * o.c;
      if (Math.abs(a) < o.hw + 0.22 && Math.abs(b) < o.hd + 0.22) return Math.max(0.7, t - max / n - 0.05);
    }
  }
  return max;
}

const SOMBRA = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
export class APe {
  constructor(world, scene, look) {
    Object.assign(this, { world, scene, pos: v3(0, 0, 0), vel: v3(0, 0, 0), h: 0, vy: 0, chao: true, camH: 0, camV: 0.16, dist: 3.3, ativo: false, passada: 0, fone: 0 });
    this.b = new Boneco(look, 'perto'); this.b.root.visible = false; scene.add(this.b.root); this.telefone();
    this.eu = false; this.cabeca = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.088, 0.125, 0.105), SOMBRA); this.cabeca.castShadow = true; this.cabeca.visible = false; scene.add(this.cabeca); // em primeira pessoa a cabeça só aparece na sombra
  }
  // Celular na mão direita, enquanto o aparelho está aberto
  telefone() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#5fb8c9'); g.addColorStop(0.55, '#f2c58a'); g.addColorStop(1, '#e8794f'); x.fillStyle = g; x.fillRect(0, 0, 64, 128);
    const tela = new THREE.CanvasTexture(c); tela.colorSpace = THREE.SRGBColorSpace; this.cel = new THREE.Group();
    this.cel.add(new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.154, 0.008), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.3, metalness: 0.6 })));
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.146), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: tela, emissiveIntensity: 0.7, roughness: 0.15 })); f.position.z = 0.0045; this.cel.add(f); this.cel.visible = false; this.scene.add(this.cel);
  }
  vestir(look) { this.b.vestir(look); }
  poe(x, z, h) { this.pos.set(x, this.world.ground(x, z), z); this.h = this.camH = h; this.vel.set(0, 0, 0); this.vy = 0; this.chao = true; this.corta = true; }
  aparece(v) { this.ativo = v; this.b.root.visible = v; this.cabeca.visible = v && this.eu; if (!v) this.cel.visible = false; }

  // Primeira pessoa: a cabeça some da vista e o corpo acompanha o olhar
  primeira(v) { if (this.eu === v) return; this.eu = v; this.corta = true; this.cabeca.visible = v; this.b.bones.head.scale.setScalar(v ? 0.001 : 1); if (v) this.b.root.visible = this.ativo; }

  /** c: { x, z } de -1 a 1 no sentido da câmera, correr, pular, dx, dy (mouse), fone */
  update(dt, c) {
    const w = this.world, p = this.pos; this.camH = wrapAngle(this.camH - (c.dx || 0) * 0.0026); this.camV = clamp(this.camV + (c.dy || 0) * 0.0021, this.eu ? -1.25 : -0.5, this.eu ? 1.2 : 1.1);
    const m = Math.hypot(c.x, c.z), agua = p.y < -0.25, max = agua ? 1.3 : c.correr ? 5.4 : 1.75;
    if (m > 0.05) { const h = this.camH + Math.atan2(c.x, c.z), k = Math.min(1, m) * max; dir.set(Math.sin(h) * k, 0, Math.cos(h) * k); } else dir.set(0, 0, 0);
    const pega = this.chao ? (m > 0.05 ? 7 : 10) : 1.2; this.vel.x = damp(this.vel.x, dir.x, pega, dt); this.vel.z = damp(this.vel.z, dir.z, pega, dt);
    let v = Math.hypot(this.vel.x, this.vel.z); if (v < 0.03) { this.vel.x = this.vel.z = 0; v = 0; }
    let curva = 0; if (this.eu) { const tras = c.z < -0.1 ? -1 : 1, d = wrapAngle(this.camH + (m > 0.05 ? clamp(Math.atan2(c.x, Math.abs(c.z)) * tras, -0.75, 0.75) : 0) - this.h), solta = v > 0.15 ? 0 : 0.7; if (Math.abs(d) > solta) { const q = d - Math.sign(d) * solta; curva = q * 2; this.h = wrapAngle(this.h + q * (1 - Math.exp(-12 * dt))); } } else if (v > 0.15) { const h = Math.atan2(this.vel.x, this.vel.z), d = wrapAngle(h - this.h); curva = d * 2; this.h = wrapAngle(this.h + clamp(d, -11 * dt, 11 * dt)); }
    if (c.pular && this.chao && !agua) { this.vy = 5.4; this.chao = false; this.pulou = true; }
    const ox = p.x, oz = p.z; p.x += this.vel.x * dt; p.z += this.vel.z * dt; w.livra(p, R);
    const lim = w.limite - 2; p.x = clamp(p.x, -lim, lim); p.z = Math.max(p.z, -lim);
    let y = w.ground(p.x, p.z); const anda = Math.hypot(p.x - ox, p.z - oz);
    if (y < -1.05 || (this.chao && anda > 1e-4 && (y - p.y) / anda > 1.9 && y - p.y > 0.2)) { p.x = ox; p.z = oz; this.vel.x = this.vel.z = 0; y = w.ground(ox, oz); } // fundo demais ou barranco
    this.vy -= G * dt; const ny = p.y + this.vy * dt;
    if (this.chao ? y > p.y - 0.42 : ny <= y) { if (!this.chao) this.caiu = Math.min(1, -this.vy / 9); this.chao = true; this.vy = 0; p.y = Math.abs(y - p.y) < 0.5 ? damp(p.y, y, 22, dt) : y; } else { p.y = Math.max(y, ny); this.chao = false; }
    const vr = Math.min(v, anda / Math.max(dt, 1e-4) + 0.15); this.v = vr; this.passada += vr * dt;
    this.fone = damp(this.fone, c.fone ? 1 : 0, 9, dt); const k = this.fone, s = { modo: 'pe', vel: vr, chao: this.chao || this.vy > -1.5 && !this.pulou, curva, olhar: k > 0.3 ? -0.1 : clamp(wrapAngle(this.camH - this.h), -0.7, 0.7) * (v < 0.2 ? 0.8 : 0.4), olharY: k > 0.3 ? -0.32 * k : 0 };
    if (this.chao) this.pulou = false;
    if (k > 0.02) s.braco = { R: { p: v3(-0.0, -0.08, 0.34).multiplyScalar(1), k, d: v3(0.35, 0.75, 0.55), o: v3(-0.35, -0.55, 0.75) } };
    const b = this.b; b.root.position.copy(p); b.root.rotation.set(0, this.h, 0); b.update(dt, s); if (this.eu) b.bones.head.scale.setScalar(0.001);
    this.cel.visible = this.ativo && k > 0.5; if (this.cel.visible) { b.root.updateMatrixWorld(true); const o = b.bones.handR; o.getWorldPosition(this.cel.position); o.getWorldQuaternion(this.cel.quaternion); const d = this.mao(); this.cel.position.add(d.p); this.cel.quaternion.copy(d.q); }
  }
  mao() { // tela virada para o rosto
    const c = this.b.bones.head.getWorldPosition(olho), p = this.b.bones.handR.getWorldPosition(alvo), q = new THREE.Quaternion(), z = c.clone().sub(p).normalize(), x = v3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), M = new THREE.Matrix4().makeBasis(x, y, z); q.setFromRotationMatrix(M); return { p: z.clone().multiplyScalar(0.03).addScaledVector(y, 0.09), q };
  }

  // Olhos do personagem: acompanham o passo, sem tremer
  olhos(cam, dt) {
    const h = this.camH, V = this.camV, H = this.b.bones.head; this.b.root.updateWorldMatrix(true, false); H.updateWorldMatrix(true, false); H.getWorldPosition(alvo); const k = this.b.root.scale.x, y = alvo.y + 0.075 * k - this.pos.y, ab = Math.max(0, V) * 0.09;
    this.altO = this.corta ? y : damp(this.altO, y, 16, dt); const fx = alvo.x - this.pos.x, fz = alvo.z - this.pos.z; this.ox = this.corta ? fx : damp(this.ox, fx, 10, dt); this.oz = this.corta ? fz : damp(this.oz, fz, 10, dt); this.altP = this.corta ? this.pos.y : damp(this.altP, this.pos.y, 24, dt);
    olho.set(this.pos.x + this.ox + Math.sin(h) * (0.1 + ab), this.altP + this.altO, this.pos.z + this.oz + Math.cos(h) * (0.1 + ab)); cam.position.copy(olho); this.cabeca.position.set(alvo.x, alvo.y + 0.08 * k, alvo.z); this.cabeca.rotation.y = this.h;
    olho.set(olho.x + Math.sin(h) * Math.cos(V), olho.y - Math.sin(V), olho.z + Math.cos(h) * Math.cos(V)); cam.lookAt(olho); cam.fov = this.corta ? 72 : damp(cam.fov, 72 + Math.min(this.v || 0, 6) * 0.9, 5, dt); cam.updateProjectionMatrix(); this.b.root.visible = this.ativo; this.corta = false;
  }
  camera(cam, dt) {
    if (this.eu) return this.olhos(cam, dt);
    const w = this.world, p = this.pos, portrait = cam.aspect < 0.9, h = this.camH, c = Math.cos(this.camV), quer = (this.fone > 0.5 ? 2.3 : 3.1) * (portrait ? 1.25 : 1) + Math.min(this.v || 0, 6) * 0.09, lado = this.fone > 0.5 && !portrait ? -0.75 : 0.42;
    // Ponto ao lado do ombro direito (a câmera olha para +h; direita é −cos, +sen)
    alvo.set(p.x - Math.cos(h) * lado, p.y + 1.52, p.z + Math.sin(h) * lado);
    // Parede atrás aproxima a câmera
    const d = visada(w, alvo.x, alvo.z, -Math.sin(h) * c, -Math.cos(h) * c, quer, null); // carro não é parede: a câmera passa por cima do teto
    this.dist = this.corta ? d : d < this.dist ? damp(this.dist, d, 18, dt) : damp(this.dist, d, 4, dt);
    olho.set(alvo.x - Math.sin(h) * c * this.dist, alvo.y + Math.sin(this.camV) * this.dist, alvo.z - Math.cos(h) * c * this.dist); olho.y = Math.max(olho.y, w.ground(olho.x, olho.z) + 0.25);
    let teto = 0; for (const o of w.near(olho.x, olho.z)) if (o.alto) { const ex = olho.x - o.x, ez = olho.z - o.z, a = Math.max(0, Math.abs(ex * o.c - ez * o.s) - o.hw), b = Math.max(0, Math.abs(ex * o.s + ez * o.c) - o.hd), y = w.ground(o.x, o.z) + o.alto + 0.45; if (a + b < 0.7) teto = Math.max(teto, (y - olho.y) * (1 - (a + b) / 0.7)); } this.sobe = this.corta ? teto : damp(this.sobe || 0, teto, 9, dt); olho.y += this.sobe;
    this.altC = this.corta ? alvo.y : damp(this.altC, alvo.y, 14, dt); const dy = this.altC - alvo.y; olho.y += dy; alvo.y += dy;
    cam.position.copy(olho); alvo.x += Math.sin(h) * 4 * c; alvo.z += Math.cos(h) * 4 * c; alvo.y -= Math.sin(this.camV) * 4; cam.lookAt(alvo);
    cam.fov = this.corta ? 58 : damp(cam.fov, 56 + Math.min(this.v || 0, 6) * 1.1, 5, dt); cam.updateProjectionMatrix(); this.b.root.visible = this.ativo && this.dist > 0.95; this.corta = false;
  }
  dispose() { this.b.dispose(); this.cabeca.geometry.dispose(); }
}
