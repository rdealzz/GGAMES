import * as THREE from 'three';
import { Boneco, esfera, materialGente, montar } from '../../shared/boneco.js';
import { giro, rq, rv, v3 } from '../../shared/esqueleto.js';
import { canvasTexture } from '../../shared/textures.js';
import { detalhe } from '../../shared/shell.js';
import { clamp, damp, lerp, smoothstep } from '../../shared/util.js';
import { LONGE, enxuga, tombar, vultoDe } from './corpo.js';
import { coleteLeve, vestir } from './equipa.js';
import { presa, soNaSombra } from './lod.js';

// Zumbis: as mesmas pessoas do jogo, com pele morta, roupa suja e um jeito de andar próprio.
// Cada visual é montado uma vez só e repetido por quantos zumbis precisar.
const BASE = { idade: 0.5, forte: 0.1, peso: -0.35, barba: 'nada', luvas: false, corPes: '#2a2522' };
const LOOKS = [
  { sexo: 'm', tom: 0.35, etnia: [0.8, 0.2, 0], cabelo: 'curto', blusa: 'social', corBlusa: '#b9b4a4', baixo: 'calcaSocial', corBaixo: '#3a3c42', pes: 'bota', tracos: { mandibula: 0.5, maca: 0.8, olho_grande: 0.5 }, altura: 1.02 },
  { sexo: 'm', tom: 0.8, etnia: [0.1, 0.9, 0], cabelo: 'raspado', barba: 'rala', blusa: 'camiseta', estampa: 0, corBlusa: '#5b6b74', baixo: 'jeans', corBaixo: '#34435a', pes: 'tenis', tracos: { mandibula: 0.4, bochecha: -0.8 }, altura: 0.99 },
  { sexo: 'f', tom: 0.4, etnia: [0.7, 0.3, 0], cabelo: 'longo', corCabelo: '#2a1c15', blusa: 'camiseta', estampa: 1, corBlusa: '#8d6a6a', corBlusa2: '#4b3a40', baixo: 'jeans', corBaixo: '#2c3850', pes: 'tenis', tracos: { maca: 0.7, bochecha: -0.8 }, altura: 0.96 },
  { sexo: 'm', tom: 0.5, etnia: [0.5, 0.5, 0], cabelo: 'ondulado', blusa: 'listrada', estampa: 0, corBlusa: '#8a7a4e', baixo: 'calca', corBaixo: '#4a4034', pes: 'bota', cabeca: 'bone', corCabeca: '#6b3426', tracos: { nariz_largo: 0.5, queixo_projetado: 0.4 }, altura: 1 },
  { sexo: 'm', tom: 0.25, etnia: [0.9, 0.1, 0], cabelo: 'penteado', corCabelo: '#4a3828', blusa: 'terno', estampa: 0, corBlusa: '#2c2e36', corBlusa2: '#b8b2a2', baixo: 'calcaSocial', corBaixo: '#2c2e36', pes: 'bota', idade: 0.9, tracos: { rosto_longo: 0.6, maca: 0.6 }, altura: 1.03 },
  { sexo: 'f', tom: 0.65, etnia: [0.3, 0.7, 0], cabelo: 'coque', blusa: 'regata', estampa: 0, corBlusa: '#4f5a48', baixo: 'legging', corBaixo: '#25262b', pes: 'nu', tracos: { boca_larga: 0.5, bochecha: -0.7 }, altura: 0.95 },
];
const ESPECIAIS = {
  corredor: [{ sexo: 'm', tom: 0.3, etnia: [0.8, 0.2, 0], cabelo: 'raspado', blusa: 'nu', baixo: 'jeans', corBaixo: '#3d3a36', pes: 'nu', forte: 0.35, peso: -0.9, tracos: { mandibula: 0.6, bochecha: -1, olho_grande: 0.7 }, altura: 1.01 }, { sexo: 'm', tom: 0.75, etnia: [0.2, 0.8, 0], cabelo: 'curto', blusa: 'regata', estampa: 0, corBlusa: '#7d766a', baixo: 'bermuda', corBaixo: '#38352f', pes: 'nu', forte: 0.3, peso: -0.8, tracos: { bochecha: -1 }, altura: 1 }],
  soldado: [{ folga: 0, sexo: 'm', tom: 0.45, etnia: [0.6, 0.4, 0], cabelo: 'raspado', blusa: 'social', estampa: 0, corBlusa: '#474c3c', baixo: 'calcaSocial', corBaixo: '#4d4a3a', pes: 'bota', luvas: true, forte: 0.4, peso: 0, cabeca: 'boneTras', corCabeca: '#33372c', tracos: { mandibula: 0.6 }, altura: 1.02, colete: true }],
  bruto: [{ sexo: 'm', tom: 0.4, etnia: [0.6, 0.4, 0], cabelo: 'raspado', blusa: 'nu', baixo: 'calca', corBaixo: '#3c352c', pes: 'bota', forte: 1, peso: 0.75, tracos: { mandibula: 1, queixo_largo: 0.8, sobrancelha: -0.6 }, altura: 1.02 }],
};
const FILA = [...LOOKS.map((l) => ['comum', l]), ...Object.entries(ESPECIAIS).flatMap(([t, l]) => l.map((q) => [t, q]))], prontos = {};
let feitos = 0, MAT = null, OLHO = null;
/** Monta um visual por chamada; devolve quantos ainda faltam */
export function preparar() {
  if (feitos < FILA.length) { const [t, l] = FILA[feitos++], look = { ...BASE, ...l }; (prontos[t] ??= []).push({ look, corpo: montar(look), kit: null }); }
  return FILA.length - feitos;
}
/** Todos os visuais prontos, como [tipo, número] */
export const visuais = () => Object.entries(prontos).flatMap(([t, l]) => l.map((_, i) => [t, i]));
export function soltarZumbis() {
  for (const l of Object.values(prontos)) for (const p of l) for (const g of [p.corpo.perto, p.corpo.longe, p.kit, ...(p.vulto || [])]) g?.dispose();
  for (const k in prontos) delete prontos[k]; feitos = 0; MAT?.dispose(); OLHO?.m.map.dispose(); OLHO?.m.dispose(); OLHO?.g.dispose(); MAT = OLHO = null;
}

// Pele morta, sangue seco e sujeira por cima do material das pessoas
const PODRE = /* glsl */ `
{ float m1=nn(p*6.3+9.),m2=nn(p*19.),m3=nn(p*52.),bo=bl(.062,.012,length((p-vec3(0.,1.592,.125))*vec3(1.,.8,1.))),mao=bl(.62,.75,ax),pe=bl(.30,.0,abs(p.y-1.32))*step(0.,p.z);
  if(tp==0){float l=dot(C,vec3(.3,.6,.1));C=mix(vec3(l),C,.34)*vec3(.82,.96,.72);C=mix(C,C*vec3(.50,.60,.38),bl(.42,.72,m1)*.85);
    float v=abs(nn(p*vec3(23.,11.,23.)+m2*1.6)-.5);C=mix(C,C*vec3(.46,.40,.52),bl(.045,.0,v)*.75);C*=.72+.5*m3;
    float ol=bl(.046,.014,length((vec3(ax,p.y,p.z)-vec3(.033,1.668,.105))*vec3(1.,1.15,.8)));C*=mix(vec3(1.),vec3(.26,.20,.20),ol);RU=mix(RU,.36,.5);}
  else if(tp==4||tp==6){C*=mix(.38,1.,bl(.25,.8,m1*.65+m2*.35));C=mix(C,vec3(.055,.045,.034),bl(.55,.8,nn(p*8.+31.))*.6*bl(1.2,.2,p.y));}
  else if(tp==3)C*=.6;
  float s=m1*.55+m2*.3+m3*.15+bo*.40+mao*.12+pe*.10,sg=bl(.60,.68,s);
  if(tp!=2&&tp!=3){C=mix(C,vec3(.105,.006,.004)*(.35+1.1*m3),sg*.94);RU=mix(RU,.34,sg*.75);}
  if(tp==2){float r=length((vU-.5)*2.);C=vec3(.55,.5,.36)*(1.-.5*bl(.4,.9,r));totalEmissiveRadiance+=vec3(3.2,1.25,.16)*bl(.75,.05,r);}
}
`;
function material() {
  if (MAT) return MAT;
  const b = materialGente(), m = (MAT = b.clone());
  m.onBeforeCompile = (s, r) => { b.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb=C;', PODRE + 'diffuseColor.rgb=C;'); };
  m.customProgramCacheKey = () => 'zumbi'; return m;
}
// Brilho dos olhos: aparece de longe, na névoa
function olhos() {
  return (OLHO ??= { g: new THREE.PlaneGeometry(0.2, 0.1), m: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.62, 0.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, map: canvasTexture(128, 64, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 128, 64); x.globalCompositeOperation = 'lighter'; for (const c of [43, 85]) { const g = x.createRadialGradient(c, 32, 0, c, 32, 24); g.addColorStop(0, '#fff'); g.addColorStop(0.2, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 64); } }, false) }) });
}

const E = giro, PARTES = [['L', 1], ['R', -1]], G0 = { up: 0, dn: 0 }, PE = { L: [0, 0, 0], R: [0, 0, 0] }, X1 = v3(1, 0, 0), seg = (t, a, b) => smoothstep(a, b, t), TAU = Math.PI * 2;

// Onde vai o pé em cada ponto do passo: [frente, altura, inclinação]. `st`: parte do ciclo com o pé no chão; `mk`: perna que manca
function passo(o, k, mk, ciclo, st, h0, c) {
  k = ((k % 1) + 1) % 1; const L = ciclo * st * (mk ? 0.7 : 1), a = mk ? 0.25 : 1, m = mk ? 0.06 : 0; if (k < st) { const u = k / st; o[0] = L * (0.5 - u) - m; o[1] = h0 + 0.05 * a * Math.max(0, (u - 0.62) / 0.38) ** 2; o[2] = u > 0.6 ? ((u - 0.6) / 0.4) ** 1.5 * lerp(0.5, 0.9, c) : 0; return o; }
  const u = (k - st) / (1 - st), e = u * u * (3 - 2 * u); o[0] = L * (-0.5 + e) - m; o[1] = h0 + (0.05 * (1 - u) + Math.sin(u * Math.PI) * lerp(0.035, 0.26, c)) * a; o[2] = lerp(lerp(0.5, 1.1, c), mk ? 0.25 : -0.2, e); return o;
}

export class CorpoZumbi extends Boneco {
  constructor(z, cena, qual = Math.floor(z.semente * 997)) {
    const l = prontos[z.tipo] || prontos.comum, p = l[qual % l.length];
    super(p.look, 'dois', p.corpo);
    for (const m of [this.perto, this.longe]) m.material = material();
    if (p.look.colete) this.colete = [vestir(this, null, coleteMat(), 0, (p.kit ??= enxuga(coleteLeve(this, { colete: '#34382c', fita: '#24271f', time: '#6b1d14', nome: 'PORTO' }))))];
    const V = (p.vulto ??= vultoDe(p.corpo.longe, p.kit)); this.fundo = [presa(this, V[0], material(), esfera)]; if (V[1]) { this.colete[0].boundingSphere = esfera; this.fundo.push(presa(this, V[1], coleteMat(), esfera)); }
    const J = this.J; this.olho = v3(0, J.palpebra[2] - J.head[2], J.palpebra[3] - J.head[3] + 0.035); this.oP = v3(); this.oQ = new THREE.Quaternion(); this.z = z; this.dist = 0; this.nivel = -1; this.soSombra = false; this.ultimo = v3().copy(z.pos); soNaSombra(this, this.root);
    this.root.scale.multiplyScalar(z.esc); this.esc = this.root.scale.x;
    const R = (k) => { const q = Math.sin((z.semente + 0.1) * k * 91.7) * 43758.5; return q - Math.floor(q); };
    this.jeito = { manco: R(1) < 0.45 ? (R(2) < 0.5 ? 1 : -1) : 0, curva: 0.1 + R(3) * 0.24, cab: (R(4) - 0.5) * 0.8, torto: (R(5) - 0.5) * 0.3, braco: Math.floor(R(6) * 4), rit: 0.9 + R(7) * 0.25 };
    this.fase = R(8); this.t = R(9) * 20; this.corr = 0; this.alc = 0; this.tranco = 0; this.vida = z.hp; this.lado = 1; this.sobra = 0; z.cabeca = v3(); this.troca = Math.floor(R(10) * 3);
    cena.add(this.root);
  }
  /** Copia o estado do zumbi para o corpo. `vez` é a posição na fila de distância: só os primeiros ganham o corpo detalhado, e os do fundo se mexem quadro sim, quadro não */
  follow(z, dt, cam, quadro, vez = 0, ve = 3) {
    const d = this.dist, P = this.root.position, dormia = !this.root.visible || !this.posado; P.copy(z.pos); this.root.rotation.y = z.yaw + Math.PI; this.sobra += dt; z.cabeca.add(z.pos).sub(this.ultimo); this.ultimo.copy(z.pos); // sem pose nova, a cabeça que o tiro procura ao menos acompanha o corpo
    this.root.visible = ve > 0; this.soSombra = ve === 1; if (!ve) return;
    const real = cam.distanceTo(z.pos) * Boneco.zoom, pula = ve < 3 || d > 34 ? 3 : d > 18 || vez > 9 ? 2 : 1; this.lod(vez > 5 ? 99 : d * (z.tipo === 'bruto' ? 1 : 1.5), real);
    const sombra = d < 26; if (sombra !== this.fazSombra) { this.fazSombra = sombra; this.perto.castShadow = this.longe.castShadow = sombra; for (const m of this.fundo) m.castShadow = sombra; if (this.colete) this.colete[0].castShadow = sombra; }
    if (!z.alive) {
      if (z.explodiu) { const k = Math.min(1, z.morto * 1.8); P.y += Math.sin(k * Math.PI) * 0.55; P.x += Math.sin(z.yaw) * k * 0.9 * -z.fallDir; P.z += Math.cos(z.yaw) * k * 0.9 * -z.fallDir; }
      if (z.morto > 5) P.y -= (z.morto - 5) * 0.28; if (this.caido) return;
    } else if (!dormia && (quadro + this.troca) % pula) return;
    this.pose(Math.min(0.1, this.sobra), z, d); this.sobra = 0; this.posado = true;
  }
  lod(d, real = d) {
    if (!this.fundo) return super.lod(d); const n = real > LONGE ? 2 : d < 9 * detalhe.perto ? 0 : 1; if (n === this.nivel) return; this.nivel = n;
    this.perto.visible = n === 0; this.longe.visible = n === 1; if (this.colete) this.colete[0].visible = n < 2; for (const m of this.fundo) m.visible = n === 2;
  }
  pose(dt, z) {
    const S = this.jeito, est = z.estado, v = z.alive ? Math.hypot(z.vel.x, z.vel.z) * (est === 'pula' || est === 'brota' ? 0 : 1) : 0, b = this.bones; this.t += dt;
    if (z.hp < this.vida) { this.tranco = 1; this.lado *= -1; } this.vida = z.hp; this.tranco = damp(this.tranco, 0, 7, dt);
    const c = (this.corr = damp(this.corr, clamp((v - 1.9) / 1.9, 0, 1), 6, dt)), anda = clamp(v / 0.45, 0, 1), vn = v / z.esc, ciclo = lerp(lerp(0.72, 1.16, clamp(vn / 1.6, 0, 1)), 2.35, c), st = lerp(0.66, 0.38, c); this.fase = (this.fase + (vn * dt) / ciclo) % 1;
    const w = this.fase * TAU, h0 = this.pe0, t = this.t * S.rit, tr = this.tranco, manco = S.manco * (1 - c * 0.7), bal = Math.sin(t * 1.3), esp = Math.max(0, Math.sin(t * 2.1) * Math.sin(t * 5.3) - 0.72) * 3.4; // espasmo de vez em quando
    // Golpe: braços sobem, descem e voltam. Puxando tábua: agarra e arranca
    const g = z.golpe, G = G0; G.up = g >= 0 ? seg(g, 0, 0.3) * (1 - seg(g, 0.3, 0.42)) : 0; G.dn = g >= 0 ? seg(g, 0.3, 0.42) * (1 - seg(g, 0.55, 0.95)) : 0; if (g >= 0 && !this.batia) this.lado *= -1; this.batia = g >= 0;
    const q = est === 'quebra' && g < 0 ? clamp(z.puxa ?? 1, 0, 1) : -1, agarra = q >= 0 ? 1 - seg(q, 0.55, 0.95) * 0.35 : 0, arranca = q >= 0 ? seg(q, 0.32, 0.0) : 0;
    const pu = est === 'pula' ? clamp(z.t / z.salto, 0, 1) : 0, sobe = Math.sin(pu * Math.PI), br = est === 'brota' ? 1 : 0;
    this.alc = damp(this.alc, z.perto ? 1 : 0, 3, dt);
    const inc = lerp(S.curva, 0.42, c) + G.dn * 0.32 - G.up * 0.22 + sobe * 0.85 - tr * 0.3 - arranca * 0.35 + agarra * 0.12, tq = Math.cos(w) * lerp(0.2, 0.24, c) * anda, rol = manco * Math.max(0, Math.sin(w + (manco > 0 ? 0 : Math.PI))) * 0.16 * anda;
    passo(PE.L, this.fase, manco > 0, ciclo, st, h0, c); passo(PE.R, this.fase + 0.5, manco < 0, ciclo, st, h0, c); const lx = Math.sin(w + 0.4) * lerp(0.04, 0.01, c) * anda + bal * 0.02 * (1 - anda);
    b.hips.position.set(lx, 0.915 + this.q0 - S.curva * 0.08 - c * 0.06 + Math.cos(w * 2) * lerp(-0.02, 0.035, c) * anda - Math.abs(rol) * 0.18 - sobe * 0.36 - G.dn * 0.05, this.qz - inc * 0.12 - sobe * 0.05);
    this.set('hips', E(inc * 0.35, tq * 0.7, Math.sin(w) * 0.05 * anda + rol)); this.set('spine', E(inc * 0.8, tq * 0.1, S.torto * 0.6 - rol * 0.5 + bal * 0.03));
    this.set('chest', E(inc * 1.05 + Math.sin(t * 1.9) * 0.02, -tq * 0.8 + tr * 0.5 * this.lado + (G.up - G.dn) * 0.35 * this.lado, S.torto - rol * 0.4 + bal * 0.05));
    this.set('neck', E(inc * 0.55, -tq * 0.2 + S.cab * 0.25, S.cab * 0.4 + S.torto)); this.set('head', E(-0.04 + S.curva * 0.25 - G.up * 0.35 + G.dn * 0.2 - tr * 0.45 + sobe * 0.1 + esp * 0.12 + Math.sin(t * 1.1) * 0.06, S.cab * 0.3 + Math.sin(t * 0.8) * 0.12 + esp * 0.3 * this.lado + tr * 0.35 * this.lado, S.cab + esp * 0.22 + Math.sin(t * 0.9 + 1) * 0.06));
    for (const [k, sg] of PARTES) {
      const P = PE[k];
      const al = rv(sg * lerp(0.12, 0.08, anda), lerp(h0, P[1], anda), lerp(sg > 0 ? 0.06 : -0.07, P[0] - 0.02, anda)), arrasta = manco === sg ? 0.45 : 0;
      if (sobe > 0.01) al.lerp(rv(sg * 0.13, h0 + (sg > 0 ? 0.1 : 0.16), sg > 0 ? lerp(0.42, 0.12, pu) : lerp(0.05, -0.42, sobe)), Math.min(1, sobe * 1.6));
      this.ik('leg' + k, al, rv(sg * (0.14 + arrasta * 0.4), 0, 1)); this.set('foot' + k, E(lerp(0, P[2], anda) + sobe * (sg > 0 ? 0 : 0.8), sg * (lerp(0.22, 0.1, anda) + arrasta), 0));
      // Braços: caídos, um esticado ou os dois; perto de você, todos esticam
      const o = this.where('upper' + k, rv()), bb = -Math.cos(w + (sg > 0 ? 0 : Math.PI)) * anda, est1 = S.braco === 0 || (S.braco === 1 && sg > 0) || (S.braco === 2 && sg < 0) ? 1 : 0, es = Math.max(est1, this.alc) * (1 - c * 0.35);
      const h = rv(sg * 0.075, -0.475, 0.05 + bb * 0.09).lerp(rv(-sg * 0.03, -0.045 + Math.sin(t * 2.3 + sg) * 0.045, 0.455 + Math.sin(t * 1.7 + sg * 2) * 0.03), es); h.lerp(rv(sg * 0.03, -0.1 + bb * 0.17, 0.38 + bb * 0.1), c * 0.75);
      const usa = z.tipo === 'bruto' || S.braco === 0 || this.lado === sg ? 1 : 0.35; if (G.up) h.lerp(rv(sg * 0.13, 0.36, 0.16), G.up * usa); if (G.dn) h.lerp(rv(-sg * 0.14, -0.2, 0.47), G.dn * usa);
      if (agarra) h.lerp(rv(sg * 0.02, 0.1 - arranca * 0.12, 0.47 - arranca * 0.24), agarra); if (sobe) h.lerp(rv(sg * 0.12, -0.36, 0.3 - pu * 0.45), Math.min(1, sobe * 1.4)); if (br) h.lerp(rv(sg * 0.1, 0.3 + bal * 0.08 * sg, 0.3), 0.85); if (tr) h.addScaledVector(rv(sg * 0.12, 0.06, -0.12), tr);
      h.multiplyScalar(this.br); this.ik('arm' + k, rv().copy(o).add(h), rv(sg * 0.45, -0.75, -0.5));
      const fd = rv().copy(h).normalize().lerp(rv(0, -0.45, 0.6), 0.35 * es).normalize(); this.mao(k, fd, rv(sg * (1 - es), Math.max(0.15, es), 0.1)); this.dedos(k, lerp(0.35, 0.62, es) + (agarra ? 0.5 : 0) + Math.sin(t * 3 + sg) * 0.08);
    }
    b.palpebra.quaternion.setFromAxisAngle(X1, z.alive ? 0.06 : 0.35); b.queixo.quaternion.setFromAxisAngle(X1, clamp(0.12 + Math.sin(t * 1.6) * 0.07 + (G.up + G.dn) * 0.22 + esp * 0.1, 0, 0.42));
    if (!z.alive) { z.fall = Math.min(1, z.morto * (z.explodiu ? 2.2 : 1.55)); tombar(this, z.fall, z.fallDir || 1); if (z.fall >= 1) this.caido = true; }
    this.oQ.copy(b.head.userData.q); this.where('head', this.oP).add(rv().copy(this.olho).applyQuaternion(this.oQ));
    // Centro da cabeça no mundo: é onde o tiro procura
    const H = this.where('head', z.cabeca); H.add(rv(0, 0.1, 0.02).applyQuaternion(b.head.userData.q)).multiplyScalar(this.esc).applyQuaternion(this.root.quaternion).add(z.pos);
  }
  dispose() { this.colete = null; super.dispose(); }
}

/** O brilho dos olhos da horda inteira: uma malha repetida, um pedido de desenho */
export class Olhos {
  constructor(cena, max = 48) { this.m = new THREE.InstancedMesh(olhos().g, olhos().m, max); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.frustumCulled = false; this.m.count = 0; cena.add(this.m); }
  comeca() { this.n = 0; }
  poe(c) { if (this.n >= this.m.instanceMatrix.count) return; const R = c.root; Mo.compose(rv().copy(c.oP).multiplyScalar(c.esc).applyQuaternion(R.quaternion).add(R.position), rq().multiplyQuaternions(R.quaternion, c.oQ), rv(c.esc, c.esc, c.esc)); this.m.setMatrixAt(this.n++, Mo); }
  fim() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) this.m.instanceMatrix.needsUpdate = true; }
  dispose() { this.m.removeFromParent(); this.m.dispose(); }
}
const Mo = new THREE.Matrix4(); let CM = null; const coleteMat = () => (CM ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
