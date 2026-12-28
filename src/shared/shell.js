import * as THREE from 'three';
import { Input } from './input.js';
import { Audio } from './audio.js';

// Base comum dos jogos: tela, loop, entrada, áudio e limpeza ao sair.
export class Shell {
  constructor(root, className) {
    this.abort = new AbortController();
    this.el = document.createElement('div');
    this.el.className = `game ${className}`;
    root.append(this.el);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.domElement.tabIndex = -1;
    this.el.append(this.renderer.domElement);
    this.hud = document.createElement('div');
    this.hud.className = 'hud';
    this.el.append(this.hud);
    this.input = new Input(this.renderer.domElement, this.abort.signal);
    this.audio = new Audio();
    this.scale = Math.min(devicePixelRatio, 2);
    this.slow = 0;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
    this.resize = () => {
      const w = this.el.clientWidth || innerWidth, hh = this.el.clientHeight || innerHeight;
      this.renderer.setPixelRatio(this.scale);
      this.renderer.setSize(w, hh);
      this.camera.aspect = w / hh;
      this.camera.updateProjectionMatrix();
      this.onResize?.(w, hh);
    };
    addEventListener('resize', this.resize, { signal: this.abort.signal });
    this.resize();
  }
  run(frame) {
    let last = performance.now();
    const tick = (now) => {
      if (this.abort.signal.aborted) return;
      const raw = (now - last) / 1000;
      last = now;
      // Se o computador não acompanha, baixa a resolução aos poucos.
      this.slow = raw > 0.028 && raw < 0.5 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
      if (this.slow > 60 && this.scale > 0.7) {
        this.scale = Math.max(0.7, this.scale * 0.8);
        this.slow = 0;
        this.resize();
      }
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
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.el.remove();
  }
}
