import * as THREE from 'three';
import { Sol } from '../sol.js';
import { PROFUNDIDADE } from '../../engine/shell.js';
import { rng } from '../../core/util.js';
import { canvasTexture, speckle } from '../textures.js';
import { Arena, CELL } from '../../gameplay/arena.js';
import { abreSuperficies, material } from './superficies.js';
import { ADESIVO } from './letreiros.js';
import { montaCenario } from './cenario.js';
import { Pecas } from './pecas.js';
import { Rebate, vesteRebate } from '../rebate.js';

const MOLHA = { porto: 0.1, vila: 0.06, estacao: 0.62, quarentena: 0.34 }; // poças no chão

// O que se vê do mapa: cenário, luz, céu e luz rebatida. A colisão e as zonas vêm da Arena.
export class GameMap extends Arena {
  constructor(id, renderer, lado = 1024) {
    super(id);
    this.scene = new THREE.Scene();
    this.random = rng(12);
    this.luzes = [];
    this.build(renderer, lado);
    this.light(renderer);
    this.rebater();
  }

  build(renderer, lado) {
    const sc = this.scene, T = this.theme, { w2, d2 } = this;
    abreSuperficies(renderer, lado);
    const op = { chave: this.id, molha: MOLHA[this.id], laje: this.id === 'porto' || this.horda ? 4 : 2, noite: T.night ? 1 : 0 }, c = (this.cenario = montaCenario(this, (n) => material(n, n.startsWith('piso_') || n === 'janelas' ? op : undefined), ADESIVO));
    sc.add(...c.malhas, ...c.longe);
    // Só a profundidade, antes de tudo: parede atrás de parede não chega a ser pintada
    for (const m of c.malhas) if (m.material.isMeshStandardMaterial && !m.material.transparent && m.material.side === THREE.FrontSide && !m.userData.perto && m.name !== 'vidro' && m.name !== 'letra') { const q = new THREE.Mesh(m.geometry, PROFUNDIDADE); q.renderOrder = -10; q.matrixAutoUpdate = false; sc.add(q); }
    this.miudos = c.malhas.filter((m) => m.userData.perto);
    if (this.id !== 'vila') { const out = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2).translate(0, -0.06, 0), new THREE.MeshStandardMaterial({ color: T.ground, roughness: 1 })); sc.add(out); }
    // Sombra de contato: escurece o chão perto das paredes
    const ao = canvasTexture(this.cols * 16, this.rows * 16, (x, w, h) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d');
      this.plan.forEach((r, j) => [...r].forEach((ch, i) => { if ('#CcwPj'.includes(ch)) { q.fillStyle = ch === '#' || ch === 'C' ? 'rgba(0,0,0,.95)' : 'rgba(0,0,0,.6)'; const m = ch === 'c' ? 2 : 0; q.fillRect(i * 16 + m, j * 16 + m, 16 - m * 2, 16 - m * 2); } }));
      x.filter = 'blur(6px)'; x.globalAlpha = 0.55; x.drawImage(c, 0, 0);
    }, false);
    const am = new THREE.Mesh(new THREE.PlaneGeometry(w2 * 2, d2 * 2).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new THREE.MeshBasicMaterial({ map: ao, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    am.renderOrder = -2; sc.add(am); // pintura do chão antes de tudo que é transparente: a fumaça fica por cima
    this.buildSites(sc);
  }
  /** Detalhe pequeno demais para se ver de longe não é desenhado */
  poda(p, ate) { for (const m of this.miudos) { const b = m.geometry.boundingSphere; m.visible = p.distanceTo(b.center) - b.radius < ate; } }
  // Luz rebatida: céu, sol e postes, com a planta fazendo sombra
  rebater() {
    const T = this.theme, L = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }, [a, b] = T.sky.map(L), sc = L(T.sunColor), g = L(T.ground), s = new THREE.Vector3(...T.sun).normalize(), nt = T.night ? 1 : 0, M = (x, y, t) => x + (y - x) * t, am = T.ambient;
    const ceu = (x, y, z) => { if (y < 0) return g.map((v) => v * M(0.7, 0.4, nt) * am); const k = Math.min(1, y / 0.8), q = (k * k * (3 - 2 * k)) ** 0.6, sd = Math.max(0, x * s.x + y * s.y + z * s.z), nv = 0.45 * T.cloud * Math.min(1, y / 0.24); return [0, 1, 2].map((i) => { const c = M(a[i], b[i], q) * M(1.35, 1, nt) + sc[i] * sd ** 6 * M(0.55, 0.05, nt) * (1 - y * 0.6), n = M(a[i] * 0.8 + b[i] * 0.25, sc[i] * M(1.5, 0.12, nt), 0.45 + sd * 0.3); return M(c, n, nv) * am; }); };
    const cor = this.cenario.cor.map((c) => (c ? c.map((v) => v * 0.72) : [0.2, 0.2, 0.2])), chao = { porto: [0.21, 0.195, 0.17], vila: [0.2, 0.175, 0.145], estacao: [0.11, 0.11, 0.115], quarentena: [0.13, 0.125, 0.115] }[this.id];
    this.rebate = new Rebate({ cols: this.cols, rows: this.rows, cel: CELL, altura: this.cenario.H, cor, chao, ceu, sol: s.toArray(), solCor: sc.map((v) => v * T.sunPower), lampadas: this.lampadas.map((l) => ({ x: l.position.x, y: l.position.y, z: l.position.z, cor: l.color.toArray(), forca: l.intensity, alcance: l.distance, queda: l.decay })) });
    this.rebate.liga(); vesteRebate(this.scene); this.cenario = null;
  }
  buildSites(sc) {
    this.terminals = {};
    for (const k in this.sites) {
      const p = this.sites[k];
      const scr = new THREE.MeshStandardMaterial({ color: 0x050a08, emissive: 0x4be08a, emissiveIntensity: 2, map: canvasTexture(256, 128, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128); }, false), roughness: 0.2 });
      scr.emissiveMap = canvasTexture(256, 128, (x) => { x.fillStyle = '#122'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#fff'; const r = rng(k === 'A' ? 3 : 8); for (let i = 0; i < 9; i++) x.fillRect(14, 12 + i * 12, 40 + r() * 120, 5); x.font = '800 74px Archivo Variable, sans-serif'; x.fillText(k, 186, 92); }, false);
      for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.5), scr); m.position.set(p.x, 1.42, p.z + (s > 0 ? 0.023 : -0.073)); m.rotation.y = s > 0 ? 0 : Math.PI; sc.add(m); }
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10), new THREE.MeshStandardMaterial({ color: 0, emissive: 0x4be08a, emissiveIntensity: 6 }));
      bulb.position.set(p.x + 0.42, 3.65, p.z - 0.25); sc.add(bulb);
      this.terminals[k] = [scr, bulb.material];
      const paint = canvasTexture(512, 512, (x, w) => {
        x.strokeStyle = x.fillStyle = 'rgba(158,72,50,.82)'; x.lineWidth = 16; x.setLineDash([64, 30]); x.strokeRect(18, 18, w - 36, w - 36);
        x.font = '900 230px Archivo Variable, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k, w / 2, w * 0.76);
        x.globalCompositeOperation = 'destination-out'; speckle(x, w, w, 9000, 0.9, 3, 5);
      }, false);
      const b = this.bounds[k], sq = new THREE.Mesh(new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.z - b.min.z).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paint, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.9 }));
      sq.position.set(p.x, 0.024, p.z); sq.receiveShadow = true; sq.renderOrder = -1; sc.add(sq);
    }
  }

  light(renderer) {
    const sc = this.scene, T = this.theme, dir = new THREE.Vector3(...T.sun);
    sc.fog = new THREE.Fog(T.fog[0], T.fog[1], T.fog[2]);
    const sun = (this.sun = new Sol(T.sunColor, T.sunPower)), S = Math.max(this.w2, this.d2) + 5;
    sun.position.copy(dir).normalize();
    Object.assign(sun.longe, { raio: S, alcance: 85, normal: 0.035, folga: 0.07 }); Object.assign(sun.perto, { raio: 13, alcance: 85, normal: 0.012, folga: 0.012 });
    sc.add(sun);
    this.lampadas = [];
    for (const [x, z, c] of T.lamps || []) { const l = new THREE.PointLight(c, 190, 30, 1.7); l.position.set(x, 6.4, z); sc.add(l); this.lampadas.push(l); this.luzes.push([l, this.lamp(x, z, c)]); }
    const U = { s: { value: dir.normalize() }, a: { value: new THREE.Color(T.sky[0]) }, b: { value: new THREE.Color(T.sky[1]) }, sc: { value: new THREE.Color(T.sunColor) }, g: { value: new THREE.Color(T.ground) }, cl: { value: T.cloud }, night: { value: T.night ? 1 : 0 }, disc: { value: 1 } };
    this.disco = U.disc; this.halos = this.lampadas.map((l) => ({ p: l.position, c: l.color, k: 0.012 })); // luz dos postes no ar da noite
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 s,a,b,sc,g;uniform float cl,night,disc;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float v=0.,k=.5;for(int i=0;i<5;i++){v+=k*n(p);p=p*2.07+3.7;k*=.5;}return v;}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.),sd=max(dot(v,s),0.);
          vec3 c=mix(a,b,pow(smoothstep(0.,.8,y),.6))*mix(1.35,1.,night);
          c+=sc*pow(sd,6.)*mix(.55,.05,night)*(1.-y*.6);
          vec2 q=v.xz/(y+.16);float k=fb(q*1.2+2.),k2=fb((q+s.xz*.25)*1.2+2.);
          float m=smoothstep(.45,.75,k)*smoothstep(.02,.24,y)*cl;
          c=mix(c,mix(a*.8+b*.25,sc*mix(1.5,.12,night),clamp(.45+(k-k2)*3.2+sd*.3,0.,1.)),m);
          if(night>.5){vec2 e=v.xz/(y+.2)*170.,z=floor(e);float t=h(z+7.3);c+=mix(vec3(1.,.86,.7),vec3(.8,.9,1.),h(z+3.1))*step(.9965,h(z))*(1.-smoothstep(.06,.24+t*.2,length(e-z-.5)))*(1.-m)*smoothstep(.05,.3,y)*(.5+t*t*3.2);c+=vec3(.75,.85,1.)*smoothstep(.99935,.9996,dot(v,s))*7.*disc;}
          else c+=sc*disc*(smoothstep(.9994,.9998,dot(v,s))*60.+pow(sd,350.)*3.);
          c=mix(g*mix(.7,.4,night),c,smoothstep(-.06,.02,v.y));
          gl_FragColor=vec4(c,1.);}`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
    const es = new THREE.Scene(); es.add(sky);
    if (renderer) { U.disc.value = 0; const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(es, 0.02, 1, 900); sc.environment = rt.texture; sc.environmentIntensity = T.ambient; pm.dispose(); this.env = rt; U.disc.value = 1; }
    sky.renderOrder = 10; sc.add(sky); // por último: só onde sobrou céu à vista
  }
  lamp(x, z, c) { // poste de ferro com dois refletores
    const p = new Pecas(), cor = new THREE.Color(c); p.em(7, x, 0.7); p.caixa('concreto', x - 0.24, 0, z - 0.24, x + 0.24, 0.22, z + 0.24, '#bdb7ab', { ch: 0.03 }); p.torno('metal', x, 0.22, z, [[0.15, 0], [0.15, 0.05], [0.12, 0.08], [0.11, 0.9], [0.13, 0.94], [0.13, 1], [0.085, 1.05], [0.06, 6.2], [0.08, 6.25], [0.05, 6.4], [0, 6.42]], '#3d4748', 14); p.caixa('metal', x + 0.085, 0.6, z - 0.06, x + 0.14, 1.0, z + 0.06, '#566062', { ch: 0.01 });
    p.cano('metal', [[x - 0.75, 6.42, z], [x + 0.75, 6.42, z]], 0.035, '#3d4748', 8); for (const s of [-1, 1]) { const X = x + s * 0.62; p.caixa('metal', X - 0.24, 6.46, z - 0.2, X + 0.24, 6.66, z + 0.2, '#2f3738', { ch: 0.03 }); for (let i = 0; i < 6; i++) p.caixa('metal', X - 0.2 + i * 0.075, 6.66, z - 0.16, X - 0.18 + i * 0.075, 6.74, z + 0.16, '#2f3738'); p.quad('luz', [X - 0.2, 6.455, z - 0.16], [X + 0.2, 6.455, z - 0.16], [X + 0.2, 6.455, z + 0.16], [X - 0.2, 6.455, z + 0.16], [0, -1, 0], cor.clone().multiplyScalar(16)); }
    let luz; for (const m of p.malhas(material)) { m.castShadow = false; if (m.name === 'luz') luz = m.material = m.material.clone(); this.scene.add(m); } // material só deste poste: o modo zumbis apaga e pisca cada um
    return luz;
  }
  dispose() { this.scene.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); this.sun.shadow.map?.dispose(); this.env?.dispose(); this.rebate?.solta(); }

  radar(px) {
    const c = document.createElement('canvas');
    c.width = this.cols * px; c.height = this.rows * px;
    const x = c.getContext('2d'), col = { '#': '#1d1a2200', '.': '#8d8378', T: '#8d8378', D: '#8d8378', A: '#c9784f', B: '#c9784f', C: '#4d4a50', c: '#645d58', w: '#645d58', p: '#5a5554' };
    this.plan.forEach((r, j) => [...r].forEach((ch, i) => { x.fillStyle = col[ch] || (ch === 'j' ? '#c9784f' : ch === 'z' ? '#3a2526' : /\d/.test(ch) && !this.portas[ch]?.aberta ? '#b8902e' : col['.']); x.fillRect(i * px, j * px, px, px); }));
    x.fillStyle = '#fff4df'; x.font = `800 ${px * 3}px Archivo Variable, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const k in this.sites) x.fillText(k, ((this.sites[k].x + this.w2) / CELL) * px, ((this.sites[k].z + this.d2) / CELL) * px);
    return c;
  }
}
