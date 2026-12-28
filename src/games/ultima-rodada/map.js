import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../shared/util.js';
import { canvasTexture, speckle } from '../../shared/textures.js';

// ─────────────────────────────────────────────────────────────
//  PORTO: mapa desenhado em texto, cada letra vale 2 × 2 metros.
//  # prédio   C contêiner (2,6 m)   c caixote (1,1 m, dá para subir)
//  A / B áreas de terminal   T ataque   D defesa   . chão
// ─────────────────────────────────────────────────────────────
const PLAN = `
####################################
#..........#..DDDDDDDD..#..........#
#..C.......#..DDDDDDDD..#.......C..#
#..C..BBBB................AAAA..C..#
#.....BBBB................AAAA.....#
#.....BBBB.#....cc......#.AAAA..c..#
#.c...BBBB.#............#.AAAA.....#
#..........#####....#####..........#
#....CC....#####....#####....CC....#
#..........#####....#####..........#
####...#########....########...#####
####...#########.c..########...#####
####...###..............####...#####
#......###..............####......##
#.........................c.......##
#..c...###......CC......####..c...##
#......###......CC......####......##
####...###..............####...#####
####...#########..##########...#####
####...#########..##########...#####
#......#########..##########......##
#..cc.....#####....#####......cc..##
#.................................##
#.................................##
#.....#####..........#####........##
#.....#####..TTTTTTTT#####........##
#............TTTTTTTT.............##
####################################`.trim().split('\n');
export const CELL = 2, COLS = PLAN[0].length, ROWS = PLAN.length;
export const W2 = (COLS * CELL) / 2, D2 = (ROWS * CELL) / 2;
if (PLAN.some((r) => r.length !== COLS)) throw new Error('Mapa com linhas de tamanhos diferentes');
const HEIGHT = { '#': 5.2, C: 2.6, c: 1.1 };

export class PortMap {
  constructor(scene) {
    this.scene = scene;
    this.solids = [];
    this.random = rng(12);
    this.zones = { A: [], B: [], T: [], D: [] };
    PLAN.forEach((row, j) => [...row].forEach((ch, i) => this.zones[ch]?.push(this.cell(i, j))));
    const mid = (l) => l.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(l.length);
    this.sites = { A: mid(this.zones.A), B: mid(this.zones.B) };
    this.bounds = {};
    for (const k of ['A', 'B']) this.bounds[k] = new THREE.Box3().setFromPoints(this.zones[k]).expandByScalar(1);
    this.build();
    this.buildNav();
  }
  cell(i, j) { return new THREE.Vector3((i + 0.5) * CELL - W2, 0, (j + 0.5) * CELL - D2); }
  inSite(p) {
    for (const k of ['A', 'B']) { const b = this.bounds[k]; if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z) return k; }
    return null;
  }

  // Junta letras vizinhas iguais em blocos grandes.
  rects(ch) {
    const used = PLAN.map((r) => [...r].map((c) => c !== ch)), out = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      if (used[j][i]) continue;
      let w = 1, d = 1;
      while (i + w < COLS && !used[j][i + w]) w++;
      while (j + d < ROWS && used[j + d].slice(i, i + w).every((u) => !u)) d++;
      for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) used[j + b][i + a] = true;
      out.push({ x0: i * CELL - W2, z0: j * CELL - D2, x1: (i + w) * CELL - W2, z1: (j + d) * CELL - D2 });
    }
    return out;
  }
  solid(x0, y0, z0, x1, y1, z1) {
    const s = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1) };
    this.solids.push(s);
    return s;
  }

  build() {
    const sc = this.scene, R = this.random;
    const plaster = canvasTexture(512, 512, (x, w, hh) => {
      x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, w, hh);
      speckle(x, w, hh, 14000, 0.09, 2, 3);
      const g = x.createLinearGradient(0, 0, 0, hh);
      g.addColorStop(0, 'rgba(60,50,40,.28)'); g.addColorStop(0.16, 'rgba(60,50,40,0)'); g.addColorStop(0.8, 'rgba(60,50,40,0)'); g.addColorStop(1, 'rgba(50,42,36,.5)');
      x.fillStyle = g; x.fillRect(0, 0, w, hh);
      const r = rng(4);
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(70,58,48,${0.05 + r() * 0.1})`; x.fillRect(r() * w, 0, 2 + r() * 7, 40 + r() * 240); }
    });
    const ribs = canvasTexture(256, 256, (x, w, hh) => {
      for (let i = 0; i < 16; i++) {
        const g = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0);
        g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#f2f2f2'); g.addColorStop(0.55, '#8f8f8f'); g.addColorStop(0.9, '#b5b5b5'); g.addColorStop(1, '#fff');
        x.fillStyle = g; x.fillRect(i * 16, 0, 16, hh);
      }
      x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, w, 12); x.fillRect(0, hh - 14, w, 14);
      speckle(x, w, hh, 2600, 0.22, 8, 3);
    });
    const crate = canvasTexture(256, 256, (x, w, hh) => {
      for (let i = 0; i < 6; i++) { x.fillStyle = ['#c69b63', '#bb8f57', '#cda36c'][i % 3]; x.fillRect(0, i * 43, w, 41); x.fillStyle = '#5f4427'; x.fillRect(0, i * 43 + 41, w, 2); }
      x.fillStyle = '#a87c46';
      x.fillRect(0, 0, 26, hh); x.fillRect(w - 26, 0, 26, hh); x.fillRect(0, 0, w, 26); x.fillRect(0, hh - 26, w, 26);
      x.strokeStyle = '#5f4427'; x.lineWidth = 3; x.strokeRect(1, 1, w - 2, hh - 2); x.strokeRect(26, 26, w - 52, hh - 52);
      speckle(x, w, hh, 5000, 0.13, 5);
    });
    const ground = canvasTexture(1024, 1024, (x, w, hh) => {
      x.fillStyle = '#a39a8c'; x.fillRect(0, 0, w, hh);
      const r = rng(9);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '255,250,235' : '50,45,40'},${r() * 0.09})`; x.fillRect(i * 256, j * 256, 256, 256); }
      speckle(x, w, hh, 60000, 0.13, 6, 2);
      x.strokeStyle = 'rgba(50,45,40,.55)'; x.lineWidth = 4;
      for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, hh); x.moveTo(0, i * 256); x.lineTo(w, i * 256); x.stroke(); }
      for (let i = 0; i < 9; i++) { const a = r() * w, b = r() * hh, s = 30 + r() * 80, g = x.createRadialGradient(a, b, 0, a, b, s); g.addColorStop(0, 'rgba(45,38,34,.28)'); g.addColorStop(1, 'rgba(45,38,34,0)'); x.fillStyle = g; x.fillRect(a - s, b - s, s * 2, s * 2); }
    });
    ground.repeat.set((W2 * 2) / 12, (D2 * 2) / 12);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W2 * 2, D2 * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ground, roughness: 0.95 }));
    floor.receiveShadow = true;
    sc.add(floor);

    const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, ...o });
    const groups = { wall: [], cont: [], crate: [], trim: [] };
    // Caixa com textura em escala real e cor por vértice
    const box = (g, x0, y0, z0, x1, y1, z1, color, us, vs) => {
      const w = x1 - x0, hh = y1 - y0, d = z1 - z0, b = new THREE.BoxGeometry(w, hh, d).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      const uv = b.attributes.uv, n = b.attributes.normal, c = new THREE.Color(color), col = [];
      for (let i = 0; i < uv.count; i++) {
        const lx = Math.abs(n.getX(i)) > 0.5 ? d : w, ly = Math.abs(n.getY(i)) > 0.5 ? d : hh;
        uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(lx / us)), uv.getY(i) * Math.max(1, Math.round(ly / vs)));
        col.push(c.r, c.g, c.b);
      }
      b.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      groups[g].push(b);
    };
    const paints = ['#e3c69a', '#d98f6a', '#c9d3cf', '#e8dcc0', '#8fb0b5', '#cf7f63', '#d9c17e'];
    this.rects('#').forEach((r, k) => {
      const edge = r.x0 <= -W2 || r.x1 >= W2 || r.z0 <= -D2 || r.z1 >= D2, y = HEIGHT['#'] + (edge ? 1.4 : (k % 3) * 0.6);
      this.solid(r.x0, 0, r.z0, r.x1, 12, r.z1); // colisão alta: ninguém sai do mapa
      const c = paints[(k * 3 + 1) % paints.length];
      box('wall', r.x0, 0, r.z0, r.x1, y, r.z1, c, 6, 20);
      box('trim', r.x0 - 0.12, y - 0.05, r.z0 - 0.12, r.x1 + 0.12, y + 0.22, r.z1 + 0.12, '#6f6257', 4, 4);
      box('trim', r.x0 - 0.04, 0, r.z0 - 0.04, r.x1 + 0.04, 0.55, r.z1 + 0.04, '#7d7268', 4, 4);
      // Janelas, portas e canos só para dar vida às paredes
      for (const [fx, fz, len] of [[0, 1, r.x1 - r.x0], [0, -1, r.x1 - r.x0], [1, 0, r.z1 - r.z0], [-1, 0, r.z1 - r.z0]]) {
        for (let s = 2.5; s < len - 1.5; s += 4.5 + R() * 3) {
          if (R() < 0.3) continue;
          const low = R() < 0.25, w = low ? 1.3 : 1.2, y0 = low ? 0.1 : 2.6, y1 = low ? 2.3 : 3.9, t = 0.05;
          const px = fx ? (fx > 0 ? r.x1 : r.x0) : r.x0 + s, pz = fz ? (fz > 0 ? r.z1 : r.z0) : r.z0 + s;
          const put = (a, yy0, yy1, th, col) => box('trim', px - (fx ? th : a / 2), yy0, pz - (fz ? th : a / 2), px + (fx ? th : a / 2), yy1, pz + (fz ? th : a / 2), col, 4, 4);
          put(w + 0.24, y0 - (low ? 0.1 : 0.12), y1 + 0.12, t, '#efe6d5');
          put(w, y0, y1, t + 0.03, low ? ['#3f6468', '#7b3f34'][k % 2] : '#2b3a40');
          if (!low) put(w + 0.4, y0 - 0.2, y0 - 0.1, 0.16, '#efe6d5');
        }
      }
    });
    const cc = ['#c9502f', '#2f7f86', '#d9a12e', '#3f5f94', '#7f9a4a'];
    this.rects('C').forEach((r, k) => { this.solid(r.x0, 0, r.z0, r.x1, HEIGHT.C, r.z1); box('cont', r.x0, 0, r.z0, r.x1, HEIGHT.C, r.z1, cc[k % cc.length], 2.4, 2.6); });
    this.rects('c').forEach((r) => {
      for (let x = r.x0; x < r.x1; x += CELL) for (let z = r.z0; z < r.z1; z += CELL) {
        const a = x + 0.3, b = z + 0.3, e = 1.4;
        this.solid(a, 0, b, a + e, HEIGHT.c, b + e);
        box('crate', a, 0, b, a + e, HEIGHT.c, b + e, '#ffffff', 2, 2);
      }
    });
    // Terminais: o objetivo da rodada
    this.terminals = {};
    for (const k of ['A', 'B']) {
      const p = this.sites[k];
      this.solid(p.x - 0.55, 0, p.z - 0.4, p.x + 0.55, 1.35, p.z + 0.4);
      box('trim', p.x - 0.55, 0, p.z - 0.4, p.x + 0.55, 1.05, p.z + 0.4, '#38424a', 4, 4);
      box('trim', p.x - 0.62, 1.05, p.z - 0.47, p.x + 0.62, 1.13, p.z + 0.47, '#c9502f', 4, 4);
      const scr = new THREE.MeshStandardMaterial({ color: 0x0c1a14, emissive: 0x4be08a, emissiveIntensity: 1.2 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.12), scr);
      m.position.set(p.x, 1.4, p.z);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 2.6, 8), new THREE.MeshStandardMaterial({ color: 0x59636b, metalness: 0.6, roughness: 0.4 }));
      mast.position.set(p.x + 0.42, 2.3, p.z - 0.25);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 10), scr);
      bulb.position.set(p.x + 0.42, 3.65, p.z - 0.25);
      sc.add(m, mast, bulb);
      this.terminals[k] = scr;
      const paint = canvasTexture(512, 512, (x, w) => {
        x.clearRect(0, 0, w, w);
        x.strokeStyle = x.fillStyle = 'rgba(214,74,40,.85)'; x.lineWidth = 16; x.setLineDash([64, 30]); x.strokeRect(18, 18, w - 36, w - 36);
        x.font = '900 230px Archivo Variable, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k, w / 2, w * 0.76);
        x.globalCompositeOperation = 'destination-out'; speckle(x, w, w, 5000, 0.8, 3, 4);
      }, false);
      const b = this.bounds[k], sq = new THREE.Mesh(new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.z - b.min.z).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paint, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, roughness: 1 }));
      sq.position.set(p.x, 0.01, p.z);
      sq.receiveShadow = true;
      sc.add(sq);
      // Letra na parede do fundo
      const sign = canvasTexture(256, 256, (x, w) => { x.fillStyle = '#c9502f'; x.fillRect(0, 0, w, w); x.fillStyle = '#fff4df'; x.font = '900 200px Archivo Variable, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k, w / 2, w / 2 + 12); }, false);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.8 }));
      sg.position.set(p.x, 4.6, -D2 + CELL + 0.1);
      sc.add(sg);
    }
    const put = (g, m) => { const mesh = new THREE.Mesh(mergeGeometries(groups[g]), m); mesh.castShadow = mesh.receiveShadow = true; sc.add(mesh); };
    put('wall', mat({ map: plaster }));
    put('cont', mat({ map: ribs, roughness: 0.6, metalness: 0.15 }));
    put('crate', mat({ map: crate }));
    put('trim', mat({ roughness: 0.75 }));

    // Guindastes do porto ao fundo
    const steel = new THREE.MeshStandardMaterial({ color: 0xc9502f, roughness: 0.7 });
    for (const [x, z, a] of [[-58, -30, 0.5], [62, 8, -0.6], [20, -64, 0.2]]) {
      const g = new THREE.Group();
      const beam = (w, hh, d, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), steel); m.position.set(px, py, pz); g.add(m); };
      for (const sx of [-5, 5]) for (const sz of [-4, 4]) beam(0.9, 26, 0.9, sx, 13, sz);
      beam(12, 1, 1, 0, 14, 4); beam(12, 1, 1, 0, 14, -4); beam(11, 2, 9, 0, 26, 0); beam(2.2, 1.6, 48, 0, 28.5, 9); beam(1, 11, 1, 0, 33, -2);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 33), steel); tie.position.set(0, 33.5, 14); tie.rotation.x = 0.3; g.add(tie);
      g.position.set(x, 0, z); g.rotation.y = a;
      sc.add(g);
    }

    // Luz e céu
    sc.fog = new THREE.Fog(0xe6cdb0, 60, 260);
    const sun = new THREE.DirectionalLight(0xffd9a6, 3.3);
    sun.position.set(38, 46, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(3072, 3072);
    Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 140 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    sc.add(sun, new THREE.HemisphereLight(0xc4dcec, 0xb8936a, 1.5));
    this.sun = sun;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      side: 1, depthWrite: false, fog: false, uniforms: { s: { value: sun.position.clone().normalize() } },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 s;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.);
        vec3 c=mix(vec3(.93,.76,.58),vec3(.27,.50,.72),smoothstep(0.,.6,y));
        vec2 q=v.xz/(y+.2)*1.4;float k=n(q)*.5+n(q*2.3)*.3+n(q*5.)*.2;
        c=mix(c,vec3(1.,.92,.82),smoothstep(.5,.8,k)*smoothstep(.02,.3,y)*.75);
        c+=vec3(1.,.8,.55)*(pow(max(dot(v,s),0.),700.)*8.+pow(max(dot(v,s),0.),24.)*.25);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    sc.add(sky);
  }

  // ── Colisão e linha de visão ──
  // Devolve a distância até a primeira parede (ou `max`), com a normal da face.
  ray(o, d, max = 200) {
    let best = max, normal = null;
    for (const { min, max: mx } of this.solids) {
      let t0 = 0, t1 = best, ax = -1;
      for (const [i, k] of [[0, 'x'], [1, 'y'], [2, 'z']]) {
        if (Math.abs(d[k]) < 1e-9) { if (o[k] < min[k] || o[k] > mx[k]) { t0 = 1; t1 = 0; break; } continue; }
        let a = (min[k] - o[k]) / d[k], b = (mx[k] - o[k]) / d[k];
        if (a > b) [a, b] = [b, a];
        if (a > t0) { t0 = a; ax = i; }
        if (b < t1) t1 = b;
        if (t0 > t1) break;
      }
      if (t0 <= t1 && ax >= 0 && t0 < best) { best = t0; normal = [ax, -Math.sign(d.getComponent(ax))]; }
    }
    if (d.y < 0) { const t = -o.y / d.y; if (t < best) { best = t; normal = [1, 1]; } }
    return { dist: best, normal };
  }
  clear(a, b) {
    const d = new THREE.Vector3().subVectors(b, a), l = d.length();
    return this.ray(a, d.divideScalar(l || 1), l).dist >= l - 0.01;
  }
  overlaps(p, r, hh) {
    for (const s of this.solids) if (p.x + r > s.min.x && p.x - r < s.max.x && p.z + r > s.min.z && p.z - r < s.max.z && p.y + hh > s.min.y && p.y < s.max.y) return s;
    return null;
  }

  // ── Caminhos dos bots (A* numa grade de 1 m) ──
  buildNav() {
    this.nw = COLS * CELL; this.nh = ROWS * CELL;
    this.free = new Uint8Array(this.nw * this.nh);
    const p = new THREE.Vector3();
    for (let j = 0; j < this.nh; j++) for (let i = 0; i < this.nw; i++) {
      p.set(i + 0.5 - W2, 0.05, j + 0.5 - D2);
      this.free[j * this.nw + i] = this.overlaps(p, 0.42, 1.7) ? 0 : 1;
    }
  }
  nearestFree(p) {
    const ci = Math.floor(p.x + W2), cj = Math.floor(p.z + D2);
    let best = -1, bd = 1e9;
    for (let r = 0; r < 6 && best < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= this.nw || j >= this.nh || !this.free[j * this.nw + i]) continue;
      const d = (i + 0.5 - W2 - p.x) ** 2 + (j + 0.5 - D2 - p.z) ** 2;
      if (d < bd) { bd = d; best = j * this.nw + i; }
    }
    return best;
  }
  path(from, to) {
    const { nw, nh, free } = this, a = this.nearestFree(from), b = this.nearestFree(to);
    if (a < 0 || b < 0) return [];
    const g = new Float32Array(nw * nh).fill(1e9), prev = new Int32Array(nw * nh).fill(-1), bx = b % nw, by = Math.floor(b / nw);
    const heap = [[0, a]];
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
    g[a] = 0;
    while (heap.length) {
      const [, n] = pop();
      if (n === b) break;
      const x = n % nw, y = Math.floor(n / nw);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy, m = Y * nw + X;
        if (X < 0 || Y < 0 || X >= nw || Y >= nh || !free[m] || !free[y * nw + X] || !free[Y * nw + x]) continue;
        const c = g[n] + (dx && dy ? 1.414 : 1);
        if (c < g[m]) { g[m] = c; prev[m] = n; push([c + Math.hypot(X - bx, Y - by), m]); }
      }
    }
    if (b !== a && prev[b] < 0) return [];
    const out = [];
    for (let n = b; n >= 0; n = prev[n]) out.push(new THREE.Vector3((n % nw) + 0.5 - W2, 0, Math.floor(n / nw) + 0.5 - D2));
    return out.reverse();
  }
  // Ponto livre qualquer num raio em volta
  around(p, r) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.283, q = new THREE.Vector3(p.x + Math.cos(a) * r * Math.random(), 0, p.z + Math.sin(a) * r * Math.random());
      const k = Math.floor(q.z + D2) * this.nw + Math.floor(q.x + W2);
      if (this.free[k]) return q;
    }
    return p.clone();
  }
  radar(px) {
    const c = document.createElement('canvas');
    c.width = COLS * px; c.height = ROWS * px;
    const x = c.getContext('2d'), col = { '#': '#1d1a2200', '.': '#8d8378', T: '#8d8378', D: '#8d8378', A: '#c9784f', B: '#c9784f', C: '#4d4a50', c: '#645d58' };
    PLAN.forEach((r, j) => [...r].forEach((ch, i) => { x.fillStyle = col[ch]; x.fillRect(i * px, j * px, px, px); }));
    x.fillStyle = '#fff4df'; x.font = `800 ${px * 3}px Archivo Variable, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const k of ['A', 'B']) x.fillText(k, ((this.sites[k].x + W2) / CELL) * px, ((this.sites[k].z + D2) / CELL) * px);
    return c;
  }
}
