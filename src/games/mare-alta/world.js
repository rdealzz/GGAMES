import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, fbm, lerp, noise, rng, smoothstep } from '../../shared/util.js';
import { canvasTexture, speckle } from '../../shared/textures.js';

export const SIZE = 1600, N = 400, STEP = SIZE / N, HALF = SIZE / 2;
export const ROAD_HALF = 7;
export const SUN = new THREE.Vector3(0.62, 0.42, 0.66).normalize();

const shoreR = (t) => 575 + 58 * Math.sin(2 * t + 1) + 34 * Math.sin(3 * t + 2) + 16 * Math.sin(5 * t);
export const inland = (x, z) => shoreR(Math.atan2(z, x)) - Math.hypot(x, z); // metros a partir da água
export const ringPoint = (t, d) => {
  const r = shoreR(t) - d;
  return new THREE.Vector3(Math.cos(t) * r, 0, Math.sin(t) * r);
};

function rawHeight(x, z) {
  const s = inland(x, z);
  if (s < 0) return Math.max(-14, s * 0.055);
  const beach = Math.min(s, 80) * 0.036;
  const dunes = smoothstep(55, 90, s) * 1.6 * noise(x / 26, z / 26);
  const hills = smoothstep(120, 380, s) * (10 + 78 * Math.pow(fbm(x / 230 + 5, z / 230 + 3, 5), 1.5));
  return beach + dunes + hills;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.random = rng(77);
    this.solids = new Map(); // grade de colisão: palmeiras, casas, pedras…
    this.ramps = [];
    this.buildRoads();
    this.buildHeights();
    this.buildTerrain();
    this.buildRoadMeshes();
    this.buildSky();
    this.buildSea();
    this.buildProps();
  }

  buildRoads() {
    const cps = [];
    for (let i = 0; i < 44; i++) cps.push(ringPoint((i / 44) * Math.PI * 2, 98 + 12 * Math.sin(i * 1.7)));
    const sample = (curve, step) => {
      const n = Math.round(curve.getLength() / step);
      return curve.getSpacedPoints(n);
    };
    const coastCurve = new THREE.CatmullRomCurve3(cps, true, 'catmullrom', 0.5);
    coastCurve.arcLengthDivisions = 2000;
    const coast = sample(coastCurve, 2);
    coast.pop(); // o último repete o primeiro

    // Estrada da serra: atravessa a ilha de um lado ao outro, com curvas.
    this.cutA = 60;
    this.cutB = Math.floor(coast.length * 0.52);
    const A = coast[this.cutA], B = coast[this.cutB];
    const dir = B.clone().sub(A), side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      pts.push(A.clone().addScaledVector(dir, t).addScaledVector(side, 105 * Math.sin(t * Math.PI * 5) * Math.sin(Math.PI * t)));
    }
    const serraCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    serraCurve.arcLengthDivisions = 1500;
    const serra = sample(serraCurve, 2);

    const smooth = (road, closed, w) => {
      const y = road.map((p) => rawHeight(p.x, p.z)), n = y.length;
      return y.map((_, i) => {
        let sum = 0;
        for (let k = -w; k <= w; k++) sum += y[closed ? (i + k + n) % n : clamp(i + k, 0, n - 1)];
        return sum / (2 * w + 1);
      });
    };
    smooth(coast, true, 25).forEach((y, i) => (coast[i].y = y));
    const ys = smooth(serra, false, 32), n = serra.length;
    serra.forEach((p, i) => {
      const a = 1 - smoothstep(8, 60, i), b = smoothstep(n - 60, n - 8, i);
      p.y = lerp(lerp(ys[i], A.y, a), B.y, b);
    });
    this.coast = coast;
    this.serra = serra;

    // Trilha de areia do rali, perto da água.
    this.sand = [];
    for (let i = 0; i <= 420; i++) {
      const t = 0.5 + (i / 420) * 3.6;
      this.sand.push(ringPoint(t, 36 + 9 * Math.sin(i * 0.12)));
    }
  }

  buildHeights() {
    const M = N + 1;
    const H = (this.H = new Float32Array(M * M));
    const D = (this.D = new Float32Array(M * M).fill(99));
    const RY = new Float32Array(M * M);
    for (const p of [...this.coast, ...this.serra]) {
      const cx = Math.round((p.x + HALF) / STEP), cz = Math.round((p.z + HALF) / STEP);
      for (let j = cz - 10; j <= cz + 10; j++) for (let i = cx - 10; i <= cx + 10; i++) {
        const k = j * M + i, d = Math.hypot(i * STEP - HALF - p.x, j * STEP - HALF - p.z);
        if (d < D[k]) { D[k] = d; RY[k] = p.y; }
      }
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const k = j * M + i, raw = rawHeight(i * STEP - HALF, j * STEP - HALF);
      H[k] = D[k] < 40 ? lerp(RY[k], raw, smoothstep(13, 38, D[k])) : raw;
    }
  }

  // Interpola igual aos triângulos da malha, para o carro encostar no chão que se vê.
  sample(A, x, z) {
    const fx = clamp((x + HALF) / STEP, 0, N - 0.001), fz = clamp((z + HALF) / STEP, 0, N - 0.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, M = N + 1, k = j * M + i;
    const a = A[k], b = A[k + 1], c = A[k + M], d = A[k + M + 1];
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  height(x, z) { return this.sample(this.H, x, z); }
  roadDist(x, z) { return this.sample(this.D, x, z); }
  ground(x, z) {
    let y = this.height(x, z);
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z;
      const f = dx * r.sin + dz * r.cos, s = dx * r.cos - dz * r.sin;
      if (Math.abs(s) < r.w / 2 && f > -r.l / 2 && f < r.l / 2) y = Math.max(y, r.y + ((f + r.l / 2) / r.l) * r.h);
    }
    return y;
  }
  surface(x, z) {
    if (this.roadDist(x, z) < ROAD_HALF + 0.4) return 'road';
    return inland(x, z) < 88 ? 'sand' : 'grass';
  }

  addSolid(x, z, r) {
    const k = `${Math.floor(x / 16)},${Math.floor(z / 16)}`;
    if (!this.solids.has(k)) this.solids.set(k, []);
    this.solids.get(k).push({ x, z, r });
  }
  *near(x, z) {
    const i = Math.floor(x / 16), j = Math.floor(z / 16);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = this.solids.get(`${i + a},${j + b}`);
      if (l) yield* l;
    }
  }

  buildTerrain() {
    const M = N + 1;
    const pos = new Float32Array(M * M * 3), col = new Float32Array(M * M * 3), uv = new Float32Array(M * M * 2);
    const idx = new Uint32Array(N * N * 6);
    const wet = new THREE.Color('#a98a5e'), sand = new THREE.Color('#ecd3a0'), sand2 = new THREE.Color('#dcbc82');
    const grass = new THREE.Color('#6d8f3a'), grass2 = new THREE.Color('#41682f'), rock = new THREE.Color('#84735f');
    const c = new THREE.Color();
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const k = j * M + i, x = i * STEP - HALF, z = j * STEP - HALF, y = this.H[k];
      pos.set([x, y, z], k * 3);
      uv.set([x / 7, z / 7], k * 2);
      const n = fbm(x / 34, z / 34, 3), s = inland(x, z);
      c.copy(sand).lerp(sand2, n);
      c.lerp(wet, 1 - smoothstep(0.1, 0.75, y));
      const g = smoothstep(78, 112, s + (n - 0.45) * 60);
      if (g > 0) {
        const gc = grass.clone().lerp(grass2, smoothstep(0.3, 0.62, fbm(x / 60 + 9, z / 60, 3)));
        const slope = Math.hypot(this.height(x + 4, z) - y, this.height(x, z + 4) - y) / 4;
        gc.lerp(rock, smoothstep(0.38, 0.62, slope));
        c.lerp(gc, g);
      }
      c.lerp(sand2, 0.65 * (1 - smoothstep(7, 12, this.D[k]))); // acostamento
      col.set([c.r, c.g, c.b], k * 3);
    }
    let q = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * M + i;
      idx.set([a, a + M, a + 1, a + 1, a + M, a + M + 1], q);
      q += 6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const map = canvasTexture(512, 512, (x, w, hh) => {
      x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, w, hh);
      speckle(x, w, hh, 26000, 0.2, 3, 2);
    });
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 1 }));
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colors = col;
  }

  buildRoadMeshes() {
    const map = canvasTexture(512, 512, (x, w, hh) => {
      x.fillStyle = '#56565a'; x.fillRect(0, 0, w, hh);
      speckle(x, w, hh, 30000, 0.16, 5, 2);
      x.fillStyle = '#efeadd';
      x.fillRect(22, 0, 9, hh); x.fillRect(w - 31, 0, 9, hh);
      x.fillStyle = '#f3b73c';
      x.fillRect(w / 2 - 5, 0, 10, hh * 0.45);
    });
    const ribbon = (road, closed, lift, off) => {
      const n = road.length, rows = closed ? n + 1 : n, pos = [], uv = [], idx = [], C = 6;
      for (let r = 0; r < rows; r++) {
        const p = road[r % n], a = road[closed ? (r - 1 + n) % n : Math.max(0, r - 1)], b = road[closed ? (r + 1) % n : Math.min(n - 1, r + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
        for (let i = 0; i <= C; i++) {
          const o = (i / C - 0.5) * 2 * ROAD_HALF, x = p.x + (dz / l) * o, z = p.z - (dx / l) * o;
          pos.push(x, this.height(x, z) + lift, z);
          uv.push(i / C, (r * 2) / 14);
        }
        if (r) for (let i = 0; i < C; i++) {
          const k = (r - 1) * (C + 1) + i;
          idx.push(k, k + 1, k + C + 1, k + 1, k + C + 2, k + C + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.88, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off }));
      m.receiveShadow = true;
      this.scene.add(m);
    };
    ribbon(this.serra, false, 0.05, -2);
    ribbon(this.coast, true, 0.09, -4);
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: SUN } },
      vertexShader: `varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `
        varying vec3 d; uniform vec3 sun;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.1+3.1;a*=.5;}return v;}
        void main(){
          vec3 v=normalize(d); float y=max(v.y,0.);
          float s=max(dot(v,sun),0.);
          vec3 c=mix(vec3(.80,.86,.86),vec3(.13,.40,.74),pow(smoothstep(0.,.75,y),.55));
          c=mix(c,vec3(1.,.80,.55),pow(s,5.)*.55*(1.-smoothstep(.0,.8,y)*.6));
          if(v.y>.01){
            vec2 q=v.xz/(v.y+.12);
            float k=smoothstep(.50,.78,fb(q*1.15+4.))*smoothstep(.02,.22,v.y);
            c=mix(c,mix(vec3(.93,.94,.97),vec3(1.,.93,.82),s),k*.85);
          }
          c=pow(c,vec3(2.2))*1.15;
          c+=vec3(1.,.84,.58)*(pow(s,2200.)*90.+pow(s,60.)*.5+pow(s,9.)*.12);
          gl_FragColor=vec4(c,1.);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    sky.frustumCulled = false;
    sky.renderOrder = -1;
    this.sky = sky;
    this.scene.add(sky);
    this.scene.fog = new THREE.Fog(0x9fb9c4, 380, 1900);
    this.sun = new THREE.DirectionalLight(0xffdcae, 5.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 420 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target, new THREE.HemisphereLight(0x9ccbf0, 0xb08d5c, 0.5));
  }

  environment(renderer) {
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { sun: { value: SUN } },
      vertexShader: 'varying vec3 d; void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sun;float noiseH(vec3 v){float a=atan(v.x,v.z)*9.;return .5+.5*sin(a*3.1+sin(a*7.)*1.3)*sin(a*1.7);}void main(){vec3 v=normalize(d);
        vec3 c=v.y>0.?mix(vec3(.85,.88,.86),vec3(.16,.42,.76),pow(v.y,.5)):mix(vec3(.8,.68,.48),vec3(.35,.29,.2),-v.y);
        c=pow(c,vec3(2.2));c*=mix(1.,.16+.5*noiseH(v),smoothstep(.06,.0,v.y)*step(0.,v.y));c+=vec3(1.,.85,.6)*pow(max(dot(v,sun),0.),420.)*60.;gl_FragColor=vec4(c,1.);}`,
    }));
    s.add(dome);
    this.scene.environment = pm.fromScene(s).texture;
    this.scene.environmentIntensity = 0.8;
    pm.dispose();
  }

  buildSea() {
    const M = N + 1, data = new Uint8Array(M * M);
    for (let k = 0; k < M * M; k++) data[k] = clamp(((this.H[k] + 14) / 16) * 255, 0, 255);
    const depth = new THREE.DataTexture(data, M, M, THREE.RedFormat);
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    depth.unpackAlignment = 1;
    depth.needsUpdate = true;
    this.seaTime = { value: 0 };
    const mat = new THREE.ShaderMaterial({
      transparent: true, fog: false,
      uniforms: { t: this.seaTime, depth: { value: depth }, sun: { value: SUN } },
      vertexShader: 'varying vec3 w; void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `
        varying vec3 w; uniform float t; uniform sampler2D depth; uniform vec3 sun;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float wv(vec2 p){return n(p*.11+t*.22)*1.1+n(p*.31-vec2(t*.4,t*.2))*.5+n(p*.9+t*.7)*.2;}
        void main(){
          vec2 uv=(w.xz+${HALF}.)/${SIZE}.;
          float hh=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?-14.:texture2D(depth,uv).r*16.-14.;
          float dist=distance(cameraPosition,w), lod=1./(1.+dist*.006);
          float e=.6, a=wv(w.xz);
          vec3 nn=normalize(vec3((a-wv(w.xz+vec2(e,0.)))*lod*.8,1.,(a-wv(w.xz+vec2(0.,e)))*lod*.8));
          vec3 v=normalize(cameraPosition-w);
          float fr=.03+.97*pow(1.-max(dot(nn,v),0.),5.);
          float dp=max(-hh,0.);
          vec3 c=mix(vec3(.16,.62,.60),vec3(.01,.16,.30),smoothstep(.3,9.,dp));
          vec3 r=reflect(-v,nn); r.y=abs(r.y);
          vec3 sky=mix(vec3(.80,.86,.86),vec3(.16,.42,.74),pow(r.y,.5));
          c=mix(c,sky,fr*.85);
          c+=vec3(1.,.85,.6)*pow(max(dot(r,sun),0.),220.)*2.5;
          // Ondas quebrando na praia
          float wave=fract(dp*.75+t*.13+n(w.xz*.03)*1.2);
          float foam=smoothstep(.78,1.,wave)*smoothstep(1.9,.2,dp)*smoothstep(.25,.6,n(w.xz*.7+t*.3));
          float edge=smoothstep(.22,.0,dp+.10*sin(t*.8+n(w.xz*.05)*6.))*.9;
          foam=clamp(foam+edge,0.,1.);
          c=mix(c,vec3(.97,.98,.96),foam);
          float al=max(smoothstep(0.,1.3,dp)*.94+.12,foam);
          c=mix(c,vec3(.60,.71,.72),smoothstep(500.,2400.,dist));
          gl_FragColor=vec4(pow(c,vec3(2.2))*1.15,mix(al,1.,smoothstep(600.,1500.,dist)));
        }`,
    });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), mat);
    sea.position.y = 0;
    this.scene.add(sea);
  }

  // Espalha muitas cópias da mesma peça gastando pouco.
  instances(geo, mat, list, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ');
      if (Array.isArray(p.s)) o.scale.set(...p.s); else o.scale.setScalar(p.s || 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (p.c) m.setColorAt(i, c.set(p.c));
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  buildProps() {
    const R = this.random, pick = (a) => a[Math.floor(R() * a.length)];
    const onTrail = (s) => s > 20 && s < 52;
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });

    // Casas coloridas e quiosques no lado de dentro da avenida
    const walls = [], roofs = [], doors = [], windows = [], awnings = [];
    const nC = this.coast.length;
    for (let i = 20; i < nC; i += 13 + Math.floor(R() * 8)) {
      if (Math.abs(i - this.cutA) < 22 || Math.abs(i - this.cutB) < 22) continue;
      if (noise(i / 60, 4) < 0.38) continue; // trechos sem construção
      const p = this.coast[i], q = this.coast[(i + 1) % nC];
      const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz);
      let nx = dz / l, nz = -dx / l;
      if (nx * -p.x + nz * -p.z < 0) { nx = -nx; nz = -nz; }
      const w = 9 + R() * 6, d = 8 + R() * 4, hh = 4 + Math.floor(R() * 3) * 2.6;
      const x = p.x + nx * (17 + d / 2), z = p.z + nz * (17 + d / 2);
      if (this.roadDist(x, z) < 14) continue;
      const y = Math.min(this.height(x + 6, z), this.height(x - 6, z), this.height(x, z + 6), this.height(x, z - 6)) - 0.4;
      const ry = Math.atan2(-nx, -nz); // fachada virada para o mar
      walls.push({ x, y: y + hh / 2, z, ry, s: [w, hh, d], c: pick(['#f7e7cf', '#f2a65a', '#6cc0b5', '#e8705c', '#f5cf5b', '#8fb8de', '#f3f3ee', '#d98aa5']) });
      roofs.push({ x, y: y + hh, z, ry, s: [w * 0.79, 2.2, d * 0.79], c: pick(['#b5533a', '#9c4632', '#c46a45']) });
      const f = (sx, sy) => ({ x: x - nx * (d / 2 + 0.03) + nz * sx, y: y + sy, z: z - nz * (d / 2 + 0.03) - nx * sx, ry });
      doors.push({ ...f(0, 1.6), c: pick(['#2f5d6b', '#7a4a2b', '#f4f1ea']) });
      for (let fl = 0; fl * 2.6 + 3 < hh; fl++) for (const sx of [-w * 0.3, w * 0.3]) windows.push(f(sx, 2.2 + fl * 2.6));
      if (R() > 0.4) awnings.push({ ...f(0, 3.05), s: [w * 0.8, 1, 1], c: pick(['#e8432e', '#12a5a0', '#f6b21b', '#f4f1ea']) });
      for (const k of [-0.28, 0.28]) this.addSolid(x + nz * k * w, z - nx * k * w, Math.max(w, d) * 0.42);
    }
    const unit = new THREE.BoxGeometry(1, 1, 1);
    this.instances(unit, std({}), walls);
    this.instances(new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), std({ flatShading: true }), roofs);
    this.instances(new THREE.BoxGeometry(1.2, 2.3, 0.1), std({}), doors, false);
    const win = mergeGeometries([new THREE.BoxGeometry(1.5, 1.2, 0.08)]);
    this.instances(win, new THREE.MeshStandardMaterial({ color: 0x23424c, roughness: 0.1, metalness: 0.4 }), windows, false);
    this.instances(new THREE.BoxGeometry(1, 0.1, 1.8).rotateX(0.25).translate(0, 0, 0.8), std({ side: 2 }), awnings);

    // Palmeiras
    const palms = [];
    const palm = (x, z) => {
      if (this.roadDist(x, z) < 10.5) return;
      const s = inland(x, z);
      if (s < 12 || onTrail(s)) return;
      for (const o of this.near(x, z)) if (Math.hypot(o.x - x, o.z - z) < o.r + 2.5) return;
      palms.push({ x, y: this.height(x, z) - 0.2, z, ry: R() * 6.28, rx: (R() - 0.5) * 0.12, s: 0.8 + R() * 0.55 });
      this.addSolid(x, z, 0.4);
    };
    for (let i = 0; i < nC; i += 9) {
      const p = this.coast[i], l = Math.hypot(p.x, p.z);
      palm(p.x + (p.x / l) * (12.5 + R() * 2), p.z + (p.z / l) * (12.5 + R() * 2));
    }
    for (let i = 0; i < 620; i++) { const p = ringPoint(R() * 6.283, 54 + Math.pow(R(), 1.6) * 260); palm(p.x, p.z); }
    const bend = (t) => new THREE.Vector3(Math.sin(t * 1.3) * 1.3, t * 7.6, 0);
    const trunkG = new THREE.CylinderGeometry(0.14, 0.26, 1, 7, 9);
    const tp = trunkG.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const t = tp.getY(i) + 0.5, b = bend(t), k = 1 + 0.12 * Math.sin(t * 60);
      tp.setXYZ(i, tp.getX(i) * k + b.x, b.y, tp.getZ(i) * k);
    }
    trunkG.computeVertexNormals();
    const leaves = [], top = bend(1);
    for (let i = 0; i < 11; i++) {
      const L = 3.5 + (i % 3) * 0.35, g = new THREE.PlaneGeometry(0.95, L, 2, 7).rotateX(-Math.PI / 2).translate(0, 0, L / 2);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const t = p.getZ(k) / L, side = p.getX(k);
        const ww = Math.sin(Math.min(1, t * 1.02 + 0.08) * Math.PI) * 0.95 + 0.06;
        p.setXYZ(k, side * ww, 0.9 * t - 2.5 * t * t - Math.abs(side) * 0.55 * ww + (i % 2) * 0.35 * t, t * L * 0.93);
      }
      g.rotateY((i / 11) * Math.PI * 2).translate(top.x, top.y, top.z);
      leaves.push(g);
    }
    const crown = mergeGeometries(leaves);
    crown.computeVertexNormals();
    this.instances(trunkG, std({ color: 0x8c6b48 }), palms);
    this.instances(crown, std({ color: 0x4f8a35, side: 2, roughness: 0.6 }), palms.map((p) => ({ ...p, c: pick(['#ffffff', '#dff0c0', '#c9e6b0']) })));

    // Árvores da serra
    const trees = [];
    for (let i = 0; i < 1500; i++) {
      const p = ringPoint(R() * 6.283, 150 + R() * 420);
      if (this.roadDist(p.x, p.z) < 12 || fbm(p.x / 70, p.z / 70, 3) < 0.4) continue;
      const s = 0.8 + R() * 0.9;
      trees.push({ x: p.x, y: this.height(p.x, p.z) - 0.2, z: p.z, ry: R() * 6, s, c: pick(['#5e8a3c', '#4a7434', '#7a9a45', '#3d6a38']) });
      this.addSolid(p.x, p.z, 0.45);
    }
    const blob = (r, x, y, z) => {
      const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 0.86 + 0.3 * noise(p.getX(i) * 2.2 + x * 9 + 40, p.getY(i) * 2.2 + p.getZ(i) * 1.7 + 40);
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k);
      }
      return g.translate(x, y, z);
    };
    this.instances(new THREE.CylinderGeometry(0.16, 0.28, 3, 6).translate(0, 1.5, 0), std({ color: 0x6b4d35 }), trees.map((t) => ({ ...t, c: null })));
    this.instances(mergeGeometries([blob(1.7, 0, 4, 0), blob(1.2, 1.2, 3.4, 0.5), blob(1.1, -1.0, 3.3, -0.7)]), std({ roughness: 1 }), trees);

    // Pedras
    const rocks = [];
    for (let i = 0; i < 170; i++) {
      const d = R() < 0.3 ? -2 + R() * 14 : 110 + R() * 400, p = ringPoint(R() * 6.283, d);
      if (this.roadDist(p.x, p.z) < 13) continue;
      const s = 0.5 + R() * 1.7;
      rocks.push({ x: p.x, y: this.height(p.x, p.z) + s * 0.15, z: p.z, ry: R() * 6, rx: R(), s: [s * 1.3, s * 0.85, s], c: pick(['#8d8377', '#a39787', '#776d62']) });
      this.addSolid(p.x, p.z, s * 1.05);
    }
    this.instances(blob(1, 0, 0, 0), std({ roughness: 1 }), rocks);

    // Guarda-sóis, cadeiras e toalhas
    const poles = [], tops = [], towels = [];
    for (let i = 0; i < 260; i++) {
      const inner = R() > 0.55, p = ringPoint(R() * 6.283, inner ? 56 + R() * 12 : 11 + R() * 7);
      if (this.roadDist(p.x, p.z) < 12 || noise(p.x / 50, p.z / 50) < 0.4) continue;
      const y = this.height(p.x, p.z), ry = R() * 6;
      poles.push({ x: p.x, y, z: p.z, rx: 0.12, ry });
      tops.push({ x: p.x, y, z: p.z, rx: 0.12, ry, c: pick(['#e8432e', '#f6b21b', '#12a5a0', '#2f7dd1', '#ff7fa8', '#ffffff']) });
      towels.push({ x: p.x + Math.cos(ry) * 1.6, y: y + 0.05, z: p.z + Math.sin(ry) * 1.6, ry, c: pick(['#f4f1ea', '#ff9a76', '#7bd0c8', '#ffd76e']) });
      this.addSolid(p.x, p.z, 0.25);
    }
    this.instances(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6).translate(0, 1.15, 0), std({ color: 0xf4f1ea }), poles);
    const stripes = canvasTexture(256, 8, (x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#fff' : '#ffffff'; x.fillStyle = i % 2 ? '#ffffff' : '#cfcfcf'; x.fillRect(i * 32, 0, 32, 8); } });
    this.instances(new THREE.ConeGeometry(1.5, 0.55, 16, 1, true).translate(0, 2.25, 0), std({ side: 2, map: stripes }), tops);
    this.instances(new THREE.BoxGeometry(0.9, 0.04, 1.9), std({}), towels, false);

    // Postes da avenida
    const lamps = [];
    for (let i = 5; i < nC; i += 22) {
      const p = this.coast[i], l = Math.hypot(p.x, p.z), x = p.x - (p.x / l) * 9.5, z = p.z - (p.z / l) * 9.5;
      if (this.roadDist(x, z) < 8.4) continue;
      lamps.push({ x, y: this.height(x, z) - 0.1, z, ry: Math.atan2(p.x, p.z) });
      this.addSolid(x, z, 0.2);
    }
    this.instances(mergeGeometries([
      new THREE.CylinderGeometry(0.07, 0.11, 7, 8).translate(0, 3.5, 0),
      new THREE.BoxGeometry(0.1, 0.1, 2.2).translate(0, 7, 1),
      new THREE.BoxGeometry(0.3, 0.12, 0.7).translate(0, 6.95, 2),
    ]), std({ color: 0x4a565c, metalness: 0.4, roughness: 0.5 }), lamps);

    // Postos de salva-vidas
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * 6.283 + 0.3, p = ringPoint(t, 62), y = this.height(p.x, p.z);
      if (this.roadDist(p.x, p.z) < 14) continue;
      const g = new THREE.Group(), c = pick(['#e8432e', '#f6b21b', '#12a5a0']);
      const put = (w, hh, d, col, x, yy, z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), std({ color: col }));
        m.position.set(x, yy, z); m.castShadow = m.receiveShadow = true; g.add(m);
      };
      for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) put(0.16, 2.6, 0.16, 0xf0e4cc, a, 1.1, b);
      put(3.4, 0.14, 4, 0xe6cfa3, 0, 2.4, 0.3);
      put(2.4, 2, 2.4, c, 0, 3.45, -0.3);
      put(3.2, 0.14, 3.6, 0xf7f3ea, 0, 4.55, 0.1);
      put(1.6, 0.7, 0.05, 0x23424c, 0, 3.7, 0.92);
      g.position.set(p.x, y, p.z);
      g.rotation.y = Math.atan2(p.x, p.z);
      this.scene.add(g);
      this.addSolid(p.x, p.z, 2);
    }

    // Rampas na areia
    const wood = canvasTexture(256, 256, (x, w, hh) => {
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#c99a5f' : '#b98a51'; x.fillRect(0, i * 32, w, 30); x.fillStyle = '#6d4c2a'; x.fillRect(0, i * 32 + 30, w, 2); }
      speckle(x, w, hh, 5000, 0.14, 9);
    });
    for (const i of [70, 170, 265, 350]) {
      const p = this.sand[i], q = this.sand[i + 1], ang = Math.atan2(q.x - p.x, q.z - p.z);
      const r = { x: p.x, z: p.z, sin: Math.sin(ang), cos: Math.cos(ang), w: 7, l: 11, h: 2.1, y: this.height(p.x, p.z) - 0.15 };
      this.ramps.push(r);
      const sh = new THREE.Shape([new THREE.Vector2(-r.l / 2, 0), new THREE.Vector2(r.l / 2, 0), new THREE.Vector2(r.l / 2, r.h)]);
      const g = new THREE.ExtrudeGeometry(sh, { depth: r.w, bevelEnabled: false }).translate(0, 0, -r.w / 2).rotateY(-Math.PI / 2);
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.3, uv.getY(k) * 0.3);
      const m = new THREE.Mesh(g, std({ map: wood }));
      m.position.set(r.x, r.y, r.z);
      m.rotation.y = ang;
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
    }
  }

  // Imagem do minimapa
  mapImage(px = 400) {
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const x = c.getContext('2d'), img = x.createImageData(px, px), M = N + 1;
    for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
      const k = Math.floor((j / px) * M) * M + Math.floor((i / px) * M), o = (j * px + i) * 4;
      const land = this.H[k] > 0;
      for (let n = 0; n < 3; n++) img.data[o + n] = land ? Math.pow(this.colors[k * 3 + n], 1 / 2.2) * 235 : [38, 134, 150][n];
      img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    x.lineWidth = 5; x.strokeStyle = '#3b3d42'; x.lineJoin = 'round';
    for (const r of [this.coast, this.serra]) {
      x.beginPath();
      r.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](((p.x + HALF) / SIZE) * px, ((p.z + HALF) / SIZE) * px));
      if (r === this.coast) x.closePath();
      x.stroke();
    }
    return c;
  }

  update(t, focus) {
    this.seaTime.value = t;
    this.sun.position.copy(focus).addScaledVector(SUN, 200);
    this.sun.target.position.copy(focus);
  }
}
