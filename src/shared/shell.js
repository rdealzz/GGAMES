import * as THREE from 'three';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Post } from './post.js';
import { opt } from './opcoes.js';

// Degraus de qualidade. O jogo sobe e desce sozinho para segurar 60 quadros por segundo.
const LEVELS = [
  { scale: 0.5, samples: 0, shadow: 1024, blur: 5, detail: 0 },
  { scale: 0.62, samples: 0, shadow: 1024, blur: 5, detail: 0 },
  { scale: 0.75, samples: 2, shadow: 1536, blur: 7, detail: 0 },
  { scale: 0.88, samples: 2, shadow: 2048, blur: 9, detail: 1 },
  { scale: 1, samples: 4, shadow: 2048, blur: 9, detail: 1 },
  { scale: 1.35, samples: 4, shadow: 3072, blur: 11, detail: 1 },
  { scale: 1.75, samples: 4, shadow: 4096, blur: 13, detail: 1 },
];

// Base comum dos jogos: tela, loop, entrada, áudio e limpeza ao sair.
export class Shell {
  constructor(root, className) {
    this.abort = new AbortController();
    this.el = document.createElement('div');
    this.el.className = `game ${className}`;
    root.append(this.el);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', depth: false, stencil: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // a cor final é feita em post.js
    this.renderer.domElement.tabIndex = -1;
    this.el.append(this.renderer.domElement);
    this.hud = document.createElement('div');
    this.hud.className = 'hud';
    this.fpsEl = document.createElement('div');
    this.fpsEl.className = 'fps';
    this.el.append(this.hud, this.fpsEl);
    this.post = new Post(this.renderer);
    this.input = new Input(this.renderer.domElement, this.abort.signal);
    this.audio = new Audio();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
    this.max = LEVELS.length - 1;
    while (this.max > 4 && LEVELS[this.max].scale > devicePixelRatio) this.max--;
    this.level = Math.min(4, this.max);
    this.gov = { t: 0, n: 0, late: 0, good: 0, wait: 4, up: 0 };
    this.resize = () => {
      const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight, L = LEVELS[this.level];
      const fit = Math.min(1, Math.sqrt(3.7e6 / (w * h * L.scale * L.scale))); // teto de pixels para telas enormes
      this.renderer.setPixelRatio(L.scale * fit);
      this.renderer.setSize(w, h);
      const c = this.renderer.domElement;
      this.post.samples = L.samples;
      this.post.resize(c.width, c.height);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.onResize?.(w, h);
    };
    addEventListener('resize', this.resize, { signal: this.abort.signal });
    this.applyLevel();
  }
  get detail() { return LEVELS[this.level].detail; }
  applyLevel() {
    const L = LEVELS[this.level], F = this.post.final;
    if (F.defines.SAMP !== L.blur) { F.defines.SAMP = L.blur; F.needsUpdate = true; }
    if (this.sun && this.sun.shadow.mapSize.x !== L.shadow) { this.sun.shadow.mapSize.set(L.shadow, L.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.resize();
    this.onLevel?.(L);
  }
  setSun(light) { this.sun = light; this.applyLevel(); }
  // Mede meio segundo por vez e ajusta a qualidade
  govern(raw) {
    const g = this.gov;
    if (raw > 0.4) return; // aba em segundo plano
    g.t += raw; g.n++;
    if (raw > 0.0195) g.late++;
    if (g.t < 0.5) return;
    const fps = g.n / g.t, bad = g.late / g.n;
    this.fps = fps;
    if (opt.fps) this.fpsEl.textContent = `${Math.round(fps)} FPS`;
    this.fpsEl.hidden = !opt.fps;
    g.t = g.n = g.late = 0;
    if ((g.wait -= 0.5) > 0 || opt.quality !== 'auto') { if (opt.quality !== 'auto') this.fix(); return; }
    if (fps < 57 && bad > 0.12) {
      if (this.level > 0) { this.level = Math.max(0, this.level - (fps < 38 ? 2 : 1)); this.applyLevel(); }
      g.good = 0; g.wait = 1; g.up = Math.min(60, g.up * 2 + 8); // depois de cair, demora mais para tentar subir
    } else if (bad < 0.02 && ++g.good > 8 + g.up && this.level < this.max) { this.level++; g.good = 0; g.wait = 1.5; this.applyLevel(); }
  }
  fix() { const want = { baixa: 1, media: 3, alta: this.max }[opt.quality] ?? 4; if (want !== this.level) { this.level = want; this.applyLevel(); } }
  run(frame) {
    let last = performance.now();
    const tick = (now) => {
      if (this.abort.signal.aborted) return;
      const raw = Math.max(0.0001, (now - last) / 1000);
      last = now;
      this.govern(raw);
      frame(Math.min(raw, 0.05), now / 1000);
      this.input.endFrame();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  dispose() {
    this.abort.abort();
    this.input.unlock();
    this.audio.dispose();
    this.post.free();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.el.remove();
  }
}
