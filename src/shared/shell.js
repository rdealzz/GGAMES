import * as THREE from 'three';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Post } from './post.js';
import './sol.js'; // troca o filtro de sombra antes de qualquer material nascer
import { opt } from './opcoes.js';
import { store } from './store.js';

// Degraus de qualidade. O jogo sobe e desce sozinho para segurar 60 quadros por segundo.
// filtro: amostras da sombra. ao e ar: amostras dos cantos escuros e da luz no ar (0 desliga). sonda: lados do reflexo por quadro
const LEVELS = [
  { scale: 0.5, samples: 0, shadow: 1024, blur: 5, detail: 0, filtro: 4, ao: 0, ar: 0, sonda: 0 },
  { scale: 0.62, samples: 0, shadow: 1024, blur: 5, detail: 0, filtro: 5, ao: 0, ar: 0, sonda: 1 },
  { scale: 0.75, samples: 2, shadow: 1536, blur: 7, detail: 0, filtro: 6, ao: 6, ar: 6, sonda: 1 },
  { scale: 0.88, samples: 2, shadow: 2048, blur: 9, detail: 1, filtro: 8, ao: 8, ar: 8, sonda: 1 },
  { scale: 1, samples: 4, shadow: 2048, blur: 9, detail: 1, filtro: 10, ao: 10, ar: 10, sonda: 1 },
  { scale: 1.35, samples: 4, shadow: 2048, blur: 11, detail: 1, filtro: 12, ao: 12, ar: 14, sonda: 2 },
  { scale: 1.75, samples: 4, shadow: 3072, blur: 13, detail: 1, filtro: 14, ao: 14, ar: 18, sonda: 2 },
];

let teto = LEVELS.length - 1; // baixa se a placa de vídeo cair
// Objeto escondido não gasta conta de posição (gente e carros longe têm dezenas de peças cada)
export const dorme = (o) => { o.updateMatrixWorld = function (f) { if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, f); }; return o; };
export const avisarQueda = (motivo) => dispatchEvent(new CustomEvent('ggames:queda', { detail: motivo }));
// Solta da placa de vídeo tudo que a cena usa. Sem isso, o que fica guardado entre partidas segura o jogo antigo inteiro na memória
export function soltar(raiz) {
  const feito = new Set(), larga = (x) => { if (x && !feito.has(x)) { feito.add(x); x.dispose?.(); } };
  raiz.traverse((o) => {
    larga(o.geometry); if (o.isInstancedMesh || o.isLight) o.dispose?.();
    for (const m of [o.material, o.customDepthMaterial].flat()) if (m) { larga(m); for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u.value), ...Object.values(m.userData?.u || {}).map((u) => u?.value)]) if (v?.isTexture) larga(v); }
  });
  if (raiz.environment) larga(raiz.environment); if (raiz.background?.isTexture) larga(raiz.background);
}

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
    this.max = Math.min(this.max, teto, matchMedia('(pointer: coarse)').matches ? 4 : 9); // celular: nitidez demais esquenta e derruba os quadros
    const g = this.renderer.getContext(), info = g.getExtension('WEBGL_debug_renderer_info'), placa = info ? String(g.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    this.level = Math.min(store.get('nivel', /Intel|UHD|Iris|Mali|Adreno|PowerVR|Vega \d\b|Radeon\(TM\) Graphics/i.test(placa) || matchMedia('(pointer: coarse)').matches ? 2 : 4), this.max); // começa onde a última partida ficou firme
    this.gov = { t: 0, n: 0, late: 0, good: 0, wait: 4, up: 0, firme: 0, antes: 0, inutil: 0 };
    this.resize = () => {
      const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight, L = LEVELS[this.level], e = Math.max(L.scale, Math.min(this.escala || 0, devicePixelRatio));
      const fit = Math.min(1, Math.sqrt(3.7e6 / (w * h * e * e))); // teto de pixels para telas enormes
      this.renderer.setPixelRatio(e * fit);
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
    const o = { signal: this.abort.signal };
    this.renderer.domElement.addEventListener('webglcontextlost', () => { teto = Math.max(1, Math.min(teto, this.level) - 1); avisarQueda('video'); }, o);
    addEventListener('beforeunload', (e) => { if (this.input.jogando()) e.preventDefault(); }, o); // Ctrl + W no meio da partida pergunta antes de fechar
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) this.input.ctrlLivre = false; }, o);
  }
  /** Tela cheia ao entrar na partida. Chame num clique. É o único modo em que o navegador deixa Ctrl + W e Esc com o jogo */
  telaCheia(deitado = false) {
    const d = document, el = d.documentElement;
    if (!opt.cheia || d.fullscreenElement || !d.fullscreenEnabled) return;
    if (this.input.toque) { // celular: só para jogo que pede a tela deitada. Onde o navegador não deixa, segue como está
      if (deitado) el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
      return;
    }
    this.input.trocaTela = performance.now() + 1500;
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => navigator.keyboard?.lock?.(['Escape', 'KeyW', 'KeyT', 'KeyN']).then(() => { this.input.ctrlLivre = true; })).catch(() => {});
  }
  /** Compila os materiais e manda tudo para a placa de vídeo antes de começar. Sem isso, cada peça nova que aparece dá um engasgo */
  async aquecer(cena, cam, passes) {
    this.renderer.setRenderTarget(this.post.main);
    try { await Promise.race([this.renderer.compileAsync(cena, cam), new Promise((ok) => setTimeout(ok, 12000))]); } catch { /* sem compilação paralela: compila no primeiro quadro */ }
    if (!this.abort.signal.aborted) this.enviar(cena, cam, passes);
  }
  enviar(cena, cam, passes = []) {
    const r = this.renderer, alvo = this.post.main, mudou = [];
    cena.traverse((o) => { if (o === cena || o.isLight || (o.visible && !o.frustumCulled)) return; mudou.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    alvo.viewport.set(0, 0, 16, 16); alvo.scissor.set(0, 0, 16, 16); alvo.scissorTest = true; r.setRenderTarget(alvo);
    try { r.render(cena, cam); for (const p of passes) p(r); } finally {
      alvo.viewport.set(0, 0, alvo.width, alvo.height); alvo.scissor.set(0, 0, alvo.width, alvo.height); alvo.scissorTest = false; r.setRenderTarget(null); this.post.cutBlur();
      for (const [o, v, f] of mudou) { o.visible = v; o.frustumCulled = f; }
    }
  }
  get lados() { return LEVELS[this.level].sonda; }
  get detail() { return LEVELS[this.level].detail; }
  applyLevel() {
    const L = LEVELS[this.level], F = this.post.final;
    F.uniforms.SAMP.value = L.blur; // valor, não outro programa: trocar de nível não recompila nada
    if (this.sun && this.sun.shadow.mapSize.x !== L.shadow) { this.sun.shadow.mapSize.set(L.shadow, L.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    if (this.sun?.isSunLight) this.sun.shadow.radius = L.filtro;
    this.post.luz.sol = this.sun; this.post.luz.amostras = L.ao; this.post.luz.passos = L.ar;
    this.resize();
    this.onLevel?.(L);
  }
  setSun(light) { this.sun = light; this.applyLevel(); }
  // Mede meio segundo por vez e ajusta a qualidade
  /** Nitidez mínima para tela com texto desenhado em 3D (lobby no celular). Se o aparelho não aguentar, desiste dela */
  nitidez(v) { if (this.fraco) v = 0; if (v !== (this.escala || 0)) { this.escala = v; this.resize(); } }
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
    if (this.escala) { this.lento = fps < 40 ? (this.lento || 0) + 1 : 0; if (this.lento > 4) { this.fraco = true; this.nitidez(0); } if (opt.quality !== 'auto') this.fix(); return; } // o lobby não decide a qualidade da partida
    if (bad < 0.05 && ++g.firme === 40) store.set('nivel', this.level); else if (bad >= 0.05) g.firme = 0;
    if ((g.wait -= 0.5) > 0 || opt.quality !== 'auto') { if (opt.quality !== 'auto') this.fix(); return; }
    if (g.antes && fps < 57 && fps < g.antes * 1.06 && ++g.inutil >= 2) { // baixar não ajudou (tela de 30/50 Hz ou processador no limite): devolve a imagem boa
      this.level = Math.min(this.max, g.nivel); g.antes = g.inutil = 0; g.wait = 45; this.applyLevel(); return;
    }
    if (fps < 57 && bad > 0.12) {
      if (!g.antes) { g.antes = fps; g.nivel = this.level; g.inutil = 0; }
      if (this.level > 0) { this.level = Math.max(0, this.level - (fps < 38 ? 2 : 1)); this.applyLevel(); }
      g.good = 0; g.wait = 1; g.up = Math.min(60, g.up * 2 + 8); // depois de cair, demora mais para tentar subir
    } else if ((g.antes = 0, bad < 0.02) && ++g.good > 8 + g.up && this.level < this.max) { this.level++; g.good = 0; g.wait = 1.5; this.applyLevel(); }
  }
  fix() { const want = Math.min(this.max, { baixa: 1, media: 3, alta: this.max }[opt.quality] ?? 4); if (want !== this.level) { this.level = want; this.applyLevel(); } }
  run(frame) {
    let last = performance.now(), erros = 0;
    const tick = (now) => {
      if (this.abort.signal.aborted) return;
      requestAnimationFrame(tick); // antes do quadro: um erro isolado não congela o jogo
      const raw = Math.max(0.0001, (now - last) / 1000);
      last = now;
      this.govern(raw);
      try { frame(import.meta.env.DEV && window.__dt || Math.min(raw, 0.05), now / 1000); erros = 0; } catch (e) {
        if (!erros++) console.error(e);
        if (erros === 45) avisarQueda(String(e?.stack || e).slice(0, 400));
      }
      this.input.endFrame();
    };
    requestAnimationFrame(tick);
  }
  dispose(...cenas) {
    this.abort.abort();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    navigator.keyboard?.unlock?.();
    cenas.forEach(soltar);
    this.input.unlock();
    this.audio.dispose();
    this.post.free();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.el.remove();
  }
}
