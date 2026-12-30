import * as THREE from 'three';
import './atmosfera.js'; // antes de tudo: muda trechos de shader
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Post } from './post.js';
import './sol.js'; // troca o filtro de sombra antes de qualquer material nascer
import './leve.js'; // versão leve dos materiais, por cima das duas trocas acima
import { opt, tela } from './opcoes.js';
import { store } from './store.js';

// Menor imagem que o jogo desenha: 1080 linhas (o lado menor da tela), em qualquer janela.
// O teto de pixels só segura janelas muito compridas e finas.
const LINHAS = 1080, PISO_MAX = 5200 * 1080, CELULAR = 720; // no celular, os três degraus de baixo podem ir até 720 linhas: a tela é pequena e a placa também
// Degraus de qualidade. O jogo sobe e desce sozinho para segurar o que o monitor mostra por segundo, ou o alvo de Ajustes se for menor. Primeiro saem
// os efeitos. Só na qualidade automática, e só se a placa não aguentar nem sem eles, a imagem encolhe: ver `linhasDe`.
// scale: resolução sobre a da tela; pixels: teto dela; ao: amostras dos cantos escuros e da sombra de contato; relva: quanto capim aparece
// perto: até onde carros e pessoas usam o modelo pesado
// filtro: amostras da sombra do sol; ar: amostras da luz no ar (0 desliga); sonda: lados do reflexo por quadro (0,5 = um a cada dois)
const LEVELS = [
  { scale: 0.5, pixels: 2.1e6, samples: 0, shadow: 1024, blur: 5, detail: 0, filtro: 4, ao: 0, ar: 0, sonda: 0, raios: false, relva: 0, perto: 0.5 },
  { scale: 0.62, pixels: 2.1e6, samples: 0, shadow: 1024, blur: 5, detail: 0, filtro: 5, ao: 0, ar: 0, sonda: 0.5, raios: false, relva: 0, perto: 0.5 },
  { scale: 0.75, pixels: 3.7e6, samples: 0, shadow: 1536, blur: 7, detail: 0, filtro: 6, ao: 6, ar: 6, sonda: 0.5, raios: false, relva: 0.2, perto: 0.6 },
  { scale: 0.88, pixels: 3.7e6, samples: 2, shadow: 2048, blur: 9, detail: 1, filtro: 8, ao: 8, ar: 8, sonda: 0.5, raios: true, relva: 0.4, perto: 0.8 },
  { scale: 1, pixels: 3.7e6, samples: 4, shadow: 2048, blur: 9, detail: 1, filtro: 10, ao: 10, ar: 10, sonda: 0.5, raios: true, relva: 0.6, perto: 1 },
  { scale: 1.35, pixels: 3.7e6, samples: 4, shadow: 2048, blur: 11, detail: 1, filtro: 12, ao: 12, ar: 14, sonda: 1, raios: true, relva: 0.8, perto: 1 },
  { scale: 1.75, pixels: 6e6, samples: 4, shadow: 3072, blur: 13, detail: 1, filtro: 14, ao: 14, ar: 18, sonda: 1, raios: true, relva: 1, perto: 1 },
];
/** Quantos pixels desenhar por pixel de CSS numa área de w x h */
export function escala(w, h, L, densidade = 1, linhas = LINHAS) {
  const piso = Math.min(linhas / Math.min(w, h), Math.sqrt(PISO_MAX / (w * h)));
  return Math.max(piso + 1e-4, Math.min(L.scale, densidade, Math.sqrt(L.pixels / (w * h))));
}

// Abaixo do degrau 0 não há mais efeito para tirar. `aperto` encolhe a imagem: 918, 756, 648 e 540 linhas numa tela de 1080
const APERTO = [1, 0.85, 0.7, 0.6, 0.5], MENOR = 540;
/** Menor número de linhas num degrau. `nativo`: linhas da tela. Do degrau 1 para baixo não se desenha mais que a tela mostra */
export const linhasDe = (level, aperto, nativo) => (level > 1 ? LINHAS : Math.max(Math.min(MENOR, nativo), Math.round(Math.min(LINHAS, nativo) * APERTO[aperto])));
const FRACA = /Intel|UHD|Iris|Mali|Adreno|PowerVR|Vega \d\b|Radeon\(TM\) Graphics/i, SEM_PLACA = /SwiftShader|llvmpipe|Basic Render|Software/i;

// Quanto a placa de vídeo leva por quadro. É o que diz se vale a pena baixar a qualidade: com o quadro preso no
// ritmo do monitor (60, 30, 20...), a conta de quadros por segundo sozinha não mostra a melhora
class Cronometro {
  constructor(gl) { this.gl = gl; this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.fila = []; this.ms = 0; this.k = 0; }
  abre() { if (!this.x || this.k++ % 4 || this.fila.length > 5) return; this.q = this.gl.createQuery(); this.gl.beginQuery(this.x.TIME_ELAPSED_EXT, this.q); }
  fecha() {
    const { gl, x, fila } = this; if (!x) return; if (this.q) { gl.endQuery(x.TIME_ELAPSED_EXT); fila.push(this.q); this.q = null; }
    while (fila.length && gl.getQueryParameter(fila[0], gl.QUERY_RESULT_AVAILABLE)) { const q = fila.shift(), v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (!gl.getParameter(x.GPU_DISJOINT_EXT) && v > 0.05 && v < 2000) this.ms = this.ms ? this.ms * 0.85 + v * 0.15 : v; }
  }
  zera() { this.ms = 0; for (const q of this.fila) this.gl.deleteQuery(q); this.fila = []; }
}

let teto = LEVELS.length - 1; // baixa se a placa de vídeo cair
// Objeto escondido não gasta conta de posição (gente e carros longe têm dezenas de peças cada)
export const dorme = (o) => { o.updateMatrixWorld = function (f) { if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, f); }; return o; };
// Até onde vale o modelo pesado de carro e de pessoa: 1 é a distância cheia; os degraus baixos trocam antes (ver LEVELS)
export const detalhe = { perto: 1 };
// O que nunca sai do lugar fica aqui dentro: a posição já está pronta e o jogo não refaz a conta a cada quadro
export const parado = () => { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.updateMatrixWorld = () => {}; return g; };
// Malha que só existe no mapa de sombra: na tela ela nem entra na fila (ver o constructor de Shell)
export const SO_SOMBRA = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); SO_SOMBRA.visible = false;
// Grava só a profundidade, antes de tudo: o que vai ficar escondido não chega a ser pintado. Fica um fio atrás da malha de verdade para nunca tapar ela
export const PROFUNDIDADE = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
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
    const sombra = this.renderer.shadowMap, faz = sombra.render; sombra.render = (...a) => { SO_SOMBRA.visible = true; try { faz.apply(sombra, a); } finally { SO_SOMBRA.visible = false; this.post?.depoisDaSombra(); } };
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
    this.max = Math.min(teto, matchMedia('(pointer: coarse)').matches ? 4 : 9); // celular: nitidez demais esquenta e derruba os quadros
    const g = this.renderer.getContext(), info = g.getExtension('WEBGL_debug_renderer_info'), placa = info ? String(g.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    this.placa = placa; this.relogio = new Cronometro(g); this.cpu = 0;
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV; // perguntar por erro obriga a esperar cada shader ficar pronto, um por um
    this.poeDegrau(Math.min(store.get('degrau', FRACA.test(placa) || matchMedia('(pointer: coarse)').matches ? (FRACA.test(placa) ? 1 : 2) : 4), this.topo)); // começa onde a última partida ficou firme
    if (this.pedido !== null) this.poeDegrau(this.pedido); this.feito = opt.quality; tela.gargalo = () => this.gargalo;
    this.gov = { t: 0, n: 0, late: 0, igual: 0, good: 0, wait: 2.5, up: 0, firme: 0, antes: 0, ruim: 0, desde: 99, teto: 99, piso: 0 };
    this.resize = () => {
      const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight, L = LEVELS[this.level], toque = matchMedia('(pointer: coarse)').matches;
      // Sozinho, o jogo não passa da resolução do monitor; só o Ultra desenha maior e reduz depois
      this.renderer.setPixelRatio(escala(w, h, L, opt.quality === 'ultra' ? 9 : devicePixelRatio || 1, toque && this.level < 3 && !this.lisa ? CELULAR : this.adapta && !this.lisa ? this.minimo(w, h) : LINHAS));
      this.renderer.setSize(w, h);
      const c = this.renderer.domElement;
      this.post.samples = c.width * c.height > 4.2e6 ? Math.min(2, L.samples) : L.samples; // com imagem maior que a tela, 2 já bastam
      this.linhas = Math.min(c.width, c.height);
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
    await this.compila((r) => [r.compileAsync(cena, cam)]);
    if (!this.abort.signal.aborted) this.enviar(cena, cam, passes);
  }
  /** Pede todos os shaders de uma vez e espera: a placa faz vários ao mesmo tempo, em vez de um por um. `pede(r)` devolve as promessas de compileAsync; `avisa` recebe de 0 a 1 */
  async compila(pede, avisa) {
    const r = this.renderer; r.setRenderTarget(this.post.main); let fim = false;
    try {
      this.post.aquece(); const l = pede(r); r.setRenderTarget(null);
      if (avisa) (async () => { while (!fim) { const p = r.info.programs; avisa(p.filter((x) => x.isReady()).length / Math.max(1, p.length)); await new Promise((ok) => setTimeout(ok, 80)); } })();
      await Promise.race([Promise.all(l), new Promise((ok) => setTimeout(ok, 25000))]);
    } catch (e) { console.warn(e); /* sem compilação paralela: compila no primeiro quadro */ } finally { fim = true; r.setRenderTarget(null); }
  }
  /** Enquanto a partida carrega, os quadros lentos não contam para a qualidade */
  set carregando(v) { this.parado = v; const g = this.gov; g.t = g.n = g.late = 0; g.wait = Math.max(g.wait, 2); this.relogio.zera(); }
  enviar(cena, cam, passes = []) {
    const r = this.renderer, alvo = this.post.main, mudou = [], lods = [];
    cena.traverse((o) => { if (o.isLOD && o.autoUpdate) { o.autoUpdate = false; lods.push(o); } o.userData.versao?.(1); if (o === cena || o.isLight || // sem isto só a versão de longe subia, e a de perto engasgava ao chegar
      (o.visible && !o.frustumCulled)) return; mudou.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    alvo.viewport.set(0, 0, 16, 16); alvo.scissor.set(0, 0, 16, 16); alvo.scissorTest = true; r.setRenderTarget(alvo);
    try { r.render(cena, cam); for (const o of lods) o.userData.versao?.(0); r.render(cena, cam); /* a segunda vez já com as luzes contadas: é quando sai o programa certo das sombras */ for (const p of passes) p(r); } finally {
      alvo.viewport.set(0, 0, alvo.width, alvo.height); alvo.scissor.set(0, 0, alvo.width, alvo.height); alvo.scissorTest = false; r.setRenderTarget(null); this.post.cutBlur();
      for (const [o, v, f] of mudou) { o.visible = v; o.frustumCulled = f; } for (const o of lods) { o.autoUpdate = true; o.userData.versao?.(); }
    }
  }
  get lados() { return LEVELS[this.level].sonda; }
  get detail() { return LEVELS[this.level].detail; }
  get relva() { return LEVELS[this.level].relva; }
  applyLevel() {
    const L = LEVELS[this.level], F = this.post.final;
    detalhe.perto = L.perto; this.post.raiosOn = L.raios; F.uniforms.SAMP.value = L.blur; // valor, não outro programa: trocar de nível não recompila nada
    if (this.sun && this.sun.shadow.mapSize.x !== L.shadow) { this.sun.shadow.mapSize.set(L.shadow, L.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    if (this.sun?.isSunLight) this.sun.shadow.radius = L.filtro;
    this.post.luz.sol = this.sun; this.post.luz.amostras = L.ao; this.post.luz.passos = L.ar;
    this.resize();
    this.onLevel?.(L);
  }
  setSun(light) { this.sun = light; this.post.sol = light.position.clone().normalize(); this.applyLevel(); }
  // Mede meio segundo por vez e ajusta a qualidade
  /** Nitidez mínima para tela com texto desenhado em 3D (lobby no celular). Se o aparelho não aguentar, desiste dela */
  nitidez(v) { v &&= !this.fraco; if (v !== !!this.lisa) { this.lisa = v; this.resize(); } }
  govern(raw) {
    const g = this.gov;
    if (raw > 0.4) return; // aba em segundo plano
    g.t += raw; g.n++;
    const A = this.alvo; if (raw > Math.max(1.17 / A, 1 / A + 0.0016)) g.late++; if (Math.abs(raw * this.fps - 1) < 0.08) g.igual++; // com tela rápida um quadro dura 5 ms: sem a folga fixa, qualquer tremida contaria como atraso
    if (g.t < 0.5) return;
    const fps = g.n / g.t, bad = g.late / g.n, cravado = g.igual / g.n > 0.9; // `cravado`: todos os quadros com a mesma duração, no compasso de uma tela
    this.fps = fps; tela.vista(fps);
    if (opt.fps) this.fpsEl.textContent = `${Math.round(fps)} FPS · ${this.linhas}p`;
    this.fpsEl.hidden = !opt.fps;
    g.t = g.n = g.late = g.igual = 0; g.desde += 0.5;
    if (this.lisa) { this.lento = fps < 40 ? (this.lento || 0) + 1 : 0; if (this.lento > 4) { this.fraco = true; this.nitidez(false); } if (opt.quality !== 'auto') this.fix(); return; } // o lobby não decide a qualidade da partida
    if (bad < 0.05 && ++g.firme === 40 && this.adapta) store.set('degrau', this.degrau); else if (bad >= 0.05) g.firme = 0;
    if (this.trocando) g.wait = Math.max(g.wait, 1.5); // os materiais leves ainda estão sendo preparados: o que se mede agora é o degrau antigo
    this.fix(); if ((g.wait -= 0.5) > 0 || !this.adapta) return;
    // `folga`: a placa termina bem antes do prazo. Quadro lento com folga = quem segura é o processador, o monitor ou o navegador, e baixar não ajuda
    const ms = this.relogio.ms, meta = 1000 / A, folga = ms > 0 && ms < meta * 0.75, salta = this.temLeve && this.degrau === 1; // do 1 para o 2 os materiais voltam a ser os cheios e o quadro quase dobra de preço: só com muita sobra
    // Trocar de degrau recria a imagem inteira, e isso também engasga: só baixa se a queda durar, e não insiste num degrau que já não segurou
    // Quanto pode tirar depende do ritmo: ver `chao`
    const chao = this.chao(fps, A);
    if (fps < A * 0.95 && bad > 0.12 && (this.degrau > chao || fps < 57 || g.antes)) {
      if (g.piso && fps > g.piso) return;
      if (fps > A * 0.63 && ++g.ruim < 3) return; g.ruim = 0;
      if (!g.antes) { g.antes = fps; g.degrau = this.degrau; }
      if (folga || this.degrau <= chao) { // não é a placa, ou já não há o que tirar
        g.piso = fps * 0.85; const nada = ms ? folga : fps < g.antes * 1.06; if (nada && cravado && fps > 57) tela.poe(fps); // a janela foi para um monitor mais lento, ou o navegador limita: esse passa a ser o alvo
        if (nada) this.muda(ms || cravado ? g.degrau : Math.min(g.degrau, Math.max(1, chao))); g.antes = 0; g.wait = 5; return; // devolve a imagem e não tenta de novo enquanto ficar nesse ritmo
      }
      if (g.desde < 30) g.teto = Math.min(g.teto, this.degrau - 1);
      this.muda(Math.max(chao, this.degrau - (ms > meta * 2.2 ? 3 : ms > meta * 1.5 || (!ms && fps < A * 0.63) ? 2 : 1)));
      g.good = 0; g.wait = 1; g.up = Math.min(60, g.up * 2 + 8); // depois de cair, demora mais para tentar subir
    } else if ((g.antes = g.ruim = 0, bad < 0.02) && ++g.good > (8 + g.up) * (salta && !ms ? 4 : 1) && this.degrau < Math.min(this.topo, g.teto) && !(ms > meta * (salta ? 0.4 : 0.8))) { this.muda(this.degrau + 1); g.good = g.desde = 0; g.wait = 1.5; }
  }
  // Degrau contínuo: de 6 a 0 são os LEVELS; de -1 para baixo é o 0 com a imagem menor
  get degrau() { return this.level - this.aperto; }
  poeDegrau(d) { this.level = Math.max(0, d); this.aperto = Math.max(0, -d); }
  muda(d) { if (d === this.degrau) return; this.poeDegrau(d); this.relogio.zera(); this.applyLevel(); }
  minimo(w, h) { return linhasDe(this.level, this.aperto, Math.min(w, h) * (devicePixelRatio || 1)); }
  /** Último degrau que ainda muda a imagem nesta tela */
  get fundo() { const n = Math.min(this.el.clientWidth || innerWidth, this.el.clientHeight || innerHeight) * (devicePixelRatio || 1), L = (a) => linhasDe(0, a, n); if (matchMedia('(pointer: coarse)').matches) return 0; let a = 0; while (a + 1 < APERTO.length && L(a + 1) < L(a)) a++; return -a; }
  /** Até onde baixar para ganhar quadros. Até 57 por segundo vale tudo, até encolher a imagem. Para quem pede mais que 75, os materiais leves (degraus 1 e 0) também valem, e abaixo de 100 a imagem ainda encolhe um passo */
  chao(fps, A) { return fps < 57 ? this.fundo : A > 75 ? (fps < 95 ? Math.max(this.fundo, -1) : 0) : 2; }
  /** Em palavras, o que segura os quadros: vai para Ajustes */
  get gargalo() {
    const f = this.fps, ms = this.relogio.ms; if (!f) return ''; if (SEM_PLACA.test(this.placa)) return 'O navegador está sem aceleração de vídeo. Ligue "Usar aceleração gráfica" nas configurações dele.';
    const n = `${Math.round(f)} quadros por segundo em ${this.linhas}p${ms ? `; placa de vídeo ${ms.toFixed(0)} ms` : ''}; processador ${this.cpu.toFixed(0)} ms por quadro.`;
    if (f >= this.alvo * 0.93) return n; if (ms * this.alvo > 750) return `${n} Quem segura é a placa de vídeo${FRACA.test(this.placa) ? ' integrada. Se o computador tiver outra placa, escolha "Alto desempenho" para o navegador nas configurações gráficas do Windows' : ''}.`;
    if (this.cpu * this.alvo > 750) return `${n} Quem segura é o processador.`; return ms ? `${n} O computador tem folga: quem segura é o navegador ou o monitor. Veja se o carregador está ligado e se a economia de energia do navegador está desligada.` : n;
  }
  /** Quadros por segundo que o jogo tenta segurar: o monitor é o teto, passar dele não muda o que se vê */
  get alvo() { return Math.min(Math.max(60, tela.hz), opt.alvo); } // medida abaixo de 60 costuma ser página pesada, não monitor
  /** O jogo ajusta sozinho? No automático, e também na Baixa, que só não passa do degrau 1 */
  get adapta() { return opt.quality === 'auto' || opt.quality === 'baixa'; }
  get topo() { return opt.quality === 'baixa' ? Math.min(1, this.max) : this.max; }
  /** Degrau pedido em Ajustes, ou null quando o jogo é que escolhe */
  get pedido() { return this.adapta ? null : Math.min(this.max, { media: 3, alta: 5 }[opt.quality] ?? this.max); }
  fix() { const want = this.pedido ?? Math.min(this.level, this.topo); if (want === this.level && this.feito === opt.quality) return; this.level = want; this.aperto = 0; this.feito = opt.quality; this.applyLevel(); }
  run(frame) {
    let last = performance.now(), erros = 0;
    const tick = (now) => {
      if (this.abort.signal.aborted) return;
      requestAnimationFrame(tick); // antes do quadro: um erro isolado não congela o jogo
      const raw = Math.max(0.0001, (now - last) / 1000);
      last = now;
      if (!this.parado) this.govern(raw);
      const t0 = performance.now(), sol = this.sombraAlterna && this.sun?.isSunLight && this.sun.shadow; this.relogio.abre();
      if (sol) { sol.autoUpdate = this.level > 2; sol.needsUpdate = !sol.map || (this.par = !this.par); } // nos degraus baixos a sombra se refaz a cada dois quadros. O jogo de carro não pede: lá ela descolaria do carro
      try { frame(import.meta.env.DEV && window.__dt || Math.min(raw, 0.05), now / 1000); erros = 0; } catch (e) {
        if (!erros++) console.error(e);
        if (erros === 45) avisarQueda(String(e?.stack || e).slice(0, 400));
      }
      this.relogio.fecha(); this.cpu += (performance.now() - t0 - this.cpu) * 0.05; this.input.endFrame();
    };
    requestAnimationFrame(tick);
  }
  dispose(...cenas) {
    this.abort.abort(); tela.gargalo = () => '';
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
