import { CORES_CEU } from './hora.js';
import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../../shared/util.js';
import { CARS } from './cars.js';
import { buildCar } from './carModel.js';
import { CarBody, PNEU, corpoDe } from './physics.js';
import { Piloto } from './piloto.js';

// Transforma uma lista de pontos em rota com distâncias acumuladas.
export class Route {
  constructor(points, closed) {
    this.pts = closed ? [...points, points[0]] : points;
    this.cum = [0];
    for (let i = 1; i < this.pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(this.pts[i].x - this.pts[i - 1].x, this.pts[i].z - this.pts[i - 1].z));
    this.length = this.cum.at(-1);
    this.closed = closed;
  }
  at(d, out = new THREE.Vector3()) {
    d = this.closed ? ((d % this.length) + this.length) % this.length : clamp(d, 0, this.length);
    let a = 0, b = this.cum.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.cum[m] <= d) a = m; else b = m; }
    return out.lerpVectors(this.pts[a], this.pts[b], (d - this.cum[a]) / (this.cum[b] - this.cum[a] || 1));
  }
  heading(d) {
    const a = this.at(d - 2), b = this.at(d + 2);
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
  // Ponto da rota mais perto, procurando só em volta da última posição conhecida
  project(pos, guess, range = 45) {
    let best = guess, bd = Infinity;
    for (let d = guess - range; d <= guess + range; d += 3) {
      const p = this.at(d), e = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
      if (e < bd) { bd = e; best = d; }
    }
    return best;
  }
}

// Junta trechos de rua numa linha só e arredonda as esquinas
function juntar(trechos, fechada, w = 7) {
  const p = trechos.flat(), n = p.length, at = (i) => p[fechada ? (i + n) % n : clamp(i, 0, n - 1)];
  return p.map((_, i) => { let x = 0, z = 0; const k = fechada ? w : Math.min(w, i, n - 1 - i); for (let a = -k; a <= k; a++) { const q = at(i + a); x += q.x; z += q.z; } return new THREE.Vector3(x / (2 * k + 1), 0, z / (2 * k + 1)); });
}

export function makeRaces(world) {
  const { anel, sand, marcos } = world, rua = (n) => world.ruas.find((r) => r.nome === n).pts, n = anel.length, perto = (l, x, z) => world.perto(l, x, z);
  const L = world.lugares.largada.i, volta = (a, b) => (a <= b ? anel.slice(a, b + 1) : [...anel.slice(a), ...anel.slice(0, b + 1)]), rev = (l) => [...l].reverse();
  const serra = rua('Estrada da Serra'), morro = rua('Ladeira do Morro'), br = rua('BR-101');
  const brE = perto(br, 640, -60), brO = perto(br, -620, -60), leste = rua('Avenida do Porto'), oeste = rua('Avenida Beira-Rio'), topo = perto(serra, 95, -826);
  const orla = rua('Avenida da Orla'), oE = perto(orla, 188, orla[0].z), oO = perto(orla, -188, orla[0].z);
  // a partida fica 40 m antes do pórtico
  const de = (L - 26 + n) % n, vista = br.slice(brE, brO + 1);
  const def = (id, name, note, pts, fechada, o) => ({ id, name, note, route: new Route(pts, fechada), width: 7, rivals: 5, pace: 0.93, ...o });
  return [
    def('orla', 'Volta da Orla', 'Praia, Pontal, BR e descida do Costão', volta(de, (de - 1 + n) % n), true, { local: 'Pórtico da Avenida da Orla' }),
    def('serra', 'Subida da Serra', 'Curvas fechadas até o mirante e volta pela BR', juntar([rev(vista).slice(-260), serra, rev(vista).slice(0, -260)], true, 5), true, { rivals: 4, pace: 0.92, local: 'BR-101, antes da serra' }),
    def('areia', 'Rali da Areia', 'Beira do mar, do Costão ao Pontal', sand, false, { width: 11, rivals: 4, pace: 0.95, sand: true, local: 'Areia, ponta oeste da praia' }),
    def('reta', 'Retão da BR', 'Dois quilômetros de reta: quem tem mais motor?', br.slice(40, -40), false, { rivals: 5, pace: 0.96, local: 'BR-101, trevo leste' }),
    def('descida', 'Descida do Morro', 'Do mirante até a praia, só ladeira abaixo', juntar([serra.slice(topo), rev(morro)], false, 5), false, { rivals: 4, pace: 0.87, local: 'Mirante da serra' }),
    def('centro', 'Circuito do Centro', 'Esquinas do bairro, duas avenidas e a orla', juntar([orla.slice(Math.round((oO + oE) / 2), oE), rev(leste), br.slice(perto(br, 188, -60), perto(br, -188, -60)), oeste, orla.slice(oO, Math.round((oO + oE) / 2))], true, 8), true, { width: 6, rivals: 4, pace: 0.9, local: 'Avenida da Orla, no centro' }),
  ];
}

export class Race {
  constructor(def, scene, world, player) {
    Object.assign(this, { def, scene, world, player });
    this.state = 'countdown';
    this.clock = 3.4;
    this.time = this.drift = this.batidas = 0; // metros derrapando e pancadas do jogador, para o prêmio
    const r = def.route;
    const usable = r.length - (r.closed ? 0 : 20);
    const count = Math.max(6, Math.round(usable / 170));
    this.cps = Array.from({ length: count }, (_, i) => ((i + 1) / count) * usable);
    this.goal = usable;
    this.next = 0;
    this.rivals = [];
    this.results = [];
    const grid = (i) => {
      const d = 4 + (def.rivals - i) * 8, p = r.at(d), hd = r.heading(d), s = i % 2 ? 2.6 : -2.6;
      return [p.x + Math.cos(hd) * s, p.z - Math.sin(hd) * s, hd, d, s];
    };
    const names = ['Nanda', 'Téo', 'Bira', 'Luzia', 'Caio'], pool = CARS.filter((c) => c.id !== player.spec.id && !c.moto === !player.spec.moto && !c.picape === !player.spec.picape).sort(() => Math.random() - 0.5);
    const LOOKS = [{}, { kit: 'pista', asa: 'gt' }, { kit: 'largo' }, { asa: 'baixa', roda: 'estrela' }, { kit: 'total', asa: 'gt', roda: 'malha' }];
    for (let i = 0; i < def.rivals; i++) {
      const spec = pool[i % pool.length], tint = spec.colors[Math.floor(Math.random() * Math.min(3, spec.colors.length))], model = buildCar(spec, spec.moto ? { cor: tint } : spec.picape ? { cor: tint, asa: i % 2 ? 'pato' : 'nenhum', altura: i % 3 === 1 ? 0.06 : 0 } : { ...LOOKS[i], cor: tint });
      if (spec.moto) { model.piloto = new Piloto(null, 'longe', [tint, i % 2 ? '#101114' : '#f0f1f2']); model.shell.add(model.piloto.b.root); }
      scene.add(model.group);
      const body = corpoDe(spec, model, world), g = grid(i);
      body.place(g[0], g[1], g[2]);
      const topRef = def.sand ? 38 : 47;
      this.rivals.push({ name: names[i], tint, body, d: g[3], lane: g[4], skill: def.pace + (def.rivals - i) * 0.018, base: (topRef + Math.max(0, player.stats.top - 58) * 0.45) / spec.stats.top, stuck: 0, done: false });
    }
    const g = grid(def.rivals);
    player.place(g[0], g[1], g[2]);
    this.playerD = g[3];
    this.gate = makeGate(def.width);
    this.gate2 = makeGate(def.width, 0.35);
    scene.add(this.gate, this.gate2);
    this.placeGates();
  }
  placeGates() {
    [this.gate, this.gate2].forEach((g, i) => {
      const d = this.cps[this.next + i];
      g.visible = d !== undefined;
      if (!g.visible) return;
      const p = this.def.route.at(d);
      g.position.set(p.x, this.world.height(p.x, p.z), p.z);
      g.rotation.y = this.def.route.heading(d);
      g.userData.setFinal(this.next + i === this.cps.length - 1);
    });
  }
  drive(rv, dt) {
    const b = rv.body, r = this.def.route, sp = Math.abs(b.speed);
    rv.d = Math.max(rv.d, r.project(b.pos, rv.d, 18));
    if (rv.d >= this.goal && !rv.done) { rv.done = true; this.results.push({ name: rv.name, time: this.time }); }
    const longe = 7 + sp * 0.38, look = r.at(rv.d + longe), hd = r.heading(rv.d + longe);
    // Carro na frente: escolhe um lado para passar; se não couber, segura
    const fs = Math.sin(b.heading), fc = Math.cos(b.heading); let desvia = 0, perto = 99, freia = 99;
    for (const o of this.pista) {
      if (o === b) continue; const dx = o.pos.x - b.pos.x, dz = o.pos.z - b.pos.z, f = dx * fs + dz * fc, l = dx * fc - dz * fs, chega = sp - (o.vel.x * fs + o.vel.z * fc);
      if (f > 0 && f < 8 + Math.max(0, chega) * 1.3 && Math.abs(l) < 2.5 && f < perto) { perto = f; desvia = (l > 0 || (l === 0 && rv.lane < 0) ? -1 : 1) * (2.7 - Math.abs(l)); if (Math.abs(l) < 1.9 && chega > 0 && f < 5.6 + chega * 0.8) freia = Math.max(4, sp - chega - 0.5); }
      else if (Math.abs(f) < 4.6 && Math.abs(l) < 2.5) desvia += Math.sign(-l || 1) * (2.5 - Math.abs(l)) * 0.7; // lado a lado: abre um pouco
    }
    rv.passa = damp(rv.passa || 0, desvia, desvia ? 4 : 1.2, dt);
    const faixa = clamp(rv.lane + rv.passa, -this.def.width + 1.4, this.def.width - 1.4), tx = look.x + Math.cos(hd) * faixa, tz = look.z - Math.sin(hd) * faixa;
    const diff = wrapAngle(Math.atan2(tx - b.pos.x, tz - b.pos.z) - b.heading);
    // Olha as curvas à frente e escolhe a velocidade
    let limit = 99;
    for (let a = 8; a < 25 + sp * 2.4; a += 9) {
      const k = Math.abs(wrapAngle(r.heading(rv.d + a + 7) - r.heading(rv.d + a - 7))) / 14;
      const corner = Math.sqrt((b.stats.grip * PNEU.lado * 0.85) / Math.max(k, 0.0015));
      limit = Math.min(limit, Math.sqrt(corner * corner + 2 * PNEU.freio * 0.5 * Math.max(0, a - 6)));
    }
    limit = Math.min(limit * rv.skill, freia);
    if (rv.done) limit = 14;
    // Ajuste leve para a disputa ficar próxima
    const gap = this.playerD - rv.d;
    b.boost = rv.base * rv.skill * clamp(1 + gap * 0.0007, 0.9, 1.1);
    // Vira o quanto a curva até o ponto olhado pede, dentro do que o carro consegue agora
    const ctl = { steer: clamp(Math.atan((b.base * 2.8 * Math.sin(clamp(diff, -1.5, 1.5))) / longe) / b.batente, -1, 1), throttle: sp < limit ? 1 : 0, brake: sp > limit + 2 ? 1 : 0, hand: false };
    b.step(dt, ctl);
    // Preso é quem não avança na pista: parado ou roçando a mureta com as rodas girando. Volta ao traçado onde houver vaga
    if (rv.d - (rv.marca ?? -99) > 6) { rv.marca = rv.d; rv.stuck = 0; } else rv.stuck += dt * (sp < 2 ? 1.6 : 1);
    // Quem saiu da pista pode ficar do lado de fora da defensa, andando sem conseguir voltar
    const eixo = r.at(rv.d); rv.fora = Math.hypot(eixo.x - b.pos.x, eixo.z - b.pos.z) > this.def.width + 0.6 ? (rv.fora || 0) + dt : 0;
    if ((rv.stuck > 4 || rv.fora > 2.5) && !rv.done) {
      let d = rv.d, p = r.at(d); for (let i = 0; i < 6 && this.pista.some((o) => o !== b && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 6); i++) p = r.at((d -= 7));
      b.place(p.x, p.z, r.heading(d)); rv.stuck = rv.fora = 0; rv.passa = 0;
    }
  }
  step(dt) {
    if (this.state === 'countdown') return;
    this.time += dt;
    const all = (this.pista = [this.player, ...this.rivals.map((r) => r.body)]);
    for (const rv of this.rivals) this.drive(rv, dt);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) CarBody.collide(all[i], all[j]);
  }
  update(dt, t) {
    const events = [];
    if (this.state === 'countdown') {
      const a = Math.ceil(this.clock);
      this.clock -= dt;
      if (Math.ceil(this.clock) !== a && this.clock > 0) events.push('beep');
      if (this.clock <= 0) { this.state = 'run'; events.push('go'); }
    } else if (this.state === 'run') {
      const r = this.def.route, limit = this.cps[this.next];
      this.playerD = Math.min(r.project(this.player.pos, this.playerD), limit);
      const p = r.at(limit);
      if (Math.hypot(p.x - this.player.pos.x, p.z - this.player.pos.z) < this.def.width + 5) {
        this.playerD = limit;
        this.next++;
        if (this.next === this.cps.length) {
          this.place = this.position();
          this.finalTime = this.time;
          this.results.push({ name: 'Você', time: this.time, me: true });
          this.state = 'done';
          events.push('finish');
        } else events.push('checkpoint');
        this.placeGates();
      }
    }
    for (const rv of this.rivals) rv.body.updateModel(dt);
    const s = 1 + Math.sin(t * 4) * 0.015;
    this.gate.scale.set(s, s, 1);
    return events;
  }
  position() {
    return 1 + this.rivals.filter((r) => r.done || r.d > this.playerD).length;
  }
  dispose() {
    this.scene.remove(this.gate, this.gate2);
    for (const r of this.rivals) { this.scene.remove(r.body.model.group); r.body.model.dispose(); }
  }
}

function makeGate(w, alpha = 1) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: alpha, toneMapped: false });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0.13 * alpha, side: 2, depthWrite: false, toneMapped: false });
  glow.onBeforeRender = () => { glow.opacity = 0.13 * alpha * (0.2 + 0.8 * CORES_CEU.cDia.value); }; // no escuro o mesmo brilho cegaria
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 6.5, 12), mat);
    p.position.set(s * (w + 0.8), 3.25, 0);
    g.add(p);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 1.9, 0.5, 0.2), mat);
  top.position.y = 6.5;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w * 2 + 1.6, 6.3), glow);
  sheet.position.y = 3.2;
  g.add(top, sheet);
  g.userData.setFinal = (f) => { mat.color.set(f ? 0xff4b2e : 0xffc21a); glow.color.copy(mat.color); };
  return g;
}

// Marcador de largada espalhado pelo mundo aberto
export function makeMarker(def, world) {
  const g = new THREE.Group(), p = def.route.at(6), m = { transparent: true, depthWrite: false, side: 2, toneMapped: false };
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 16, 40, 1, true), new THREE.ShaderMaterial({
    ...m, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float y; void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    uniforms: { cDia: CORES_CEU.cDia },
    fragmentShader: 'varying float y;uniform float cDia;void main(){gl_FragColor=vec4(vec3(1.,.55,.1)*pow(1.-y,3.)*mix(.05,.28,cDia),1.);}',
  }));
  beam.position.y = 8;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.07, 8, 60).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc21a, toneMapped: false }));
  ring.position.y = 0.4;
  g.add(beam, ring);
  g.position.set(p.x, world.height(p.x, p.z), p.z);
  return g;
}
