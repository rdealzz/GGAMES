import * as THREE from 'three';
import '../../ui/inter.css';
import './style.css';
import './celular.css';
import { Shell } from '../../engine/shell.js';
import { tapaSombra } from '../../rendering/post.js';
import { store } from '../../core/store.js';
import { bindDisplay, displaySettings } from '../../core/opcoes.js';
import { clamp, damp, formatTime, lerp } from '../../core/util.js';
import { loadGente, soltarGente } from '../../animation/boneco.js';
import { APe, visada } from './ape.js';
import { CARS } from './cars.js';
import { Celular } from './celular.js';
import { buildCar, loadCars, soltarCarros } from './carModel.js';
import { FOCO, guardarMods, modsDe, numeros, painelOficina } from './oficina.js';
import { cambio, corpoDe } from './physics.js';
import { Piloto } from './piloto.js';
import { Interior, soltarInterior } from './interior.js';
import { soltarEspelhos, verAtras } from './espelhos.js';
import { Garagem } from './garagem.js';
import { Gente } from './gente.js';
import { Race, makeMarker, makeRaces } from './race.js';
import { CASAS, PREMIOS, aoMudar, carregar, casaDe, ganhar, guardados, guardar, pagar, preco, premio, reais, rendeu, save, temVeiculo, vagaLivre } from './save.js';
import { Transito, caixaDe } from './transito.js';
import { assarRua, filtroRua, soltarObra } from './obra.js';
import { limparPintura } from './pintura.js';
import { ENQUADRA, editor } from './personagem.js';
import { HALF, SIZE, SUN, World } from './world.js';
import { AGORA, Hora, TEMPOS, desligar, horaDe, ligar } from './hora.js';
import { Vida } from './vida.js';
import { Espelho } from '../../rendering/espelho.js';
import { Sonda } from '../../rendering/reflexo.js';
import { RUA } from './carModel.js';
import { Tapado } from '../../optimization/tapado.js';

const PASSO = 1 / 120, tomNuvem = new THREE.Vector3();
const CAMS = ['perseguição', 'longe', 'primeira pessoa'];

export async function start(root, exit) {
  await Promise.all([loadCars(), loadGente(), document.fonts.load("800 20px 'Archivo Variable'")]);
  const shell = new Shell(root, 'mare');
  const { renderer, camera, input, audio, hud, post } = shell;
  Object.assign(post.look, { exposure: 0.84, contrast: 1.21, saturation: 1.02, bloom: 0.05, vignette: 0.3, adapt: 0.35, raios: 0.2 });
  Object.assign(post.luz.som, { ao: 1, contato: 0.9, ar: 0.32, raio: 0.9, longe: 80, nevoa: 0.012 });
  post.look.tint.setRGB(1.03, 1.0, 0.965); post.look.shadow.setRGB(0.002, 0.007, 0.014);
  const scene = new THREE.Scene();
  ligar(); const world = new World(scene); world.bosque.fotografa(renderer); const tapado = new Tapado(renderer); world.tapa(tapado); const hora = new Hora(world, post), espelho = (post.volume = new Espelho(post.luz));
  assarRua(renderer, shell.level > 2 ? 1024 : 512);
  shell.setSun(world.sun);
  const sonda = new Sonda(renderer, RUA, { longe: 260 }), olhoSonda = new THREE.Vector3();
  // A rua em volta do carro vira reflexo na lataria
  function espelhar(lados) { olhoSonda.copy(body.pos); olhoSonda.y += 0.85; world.disco.value = 0; sonda.passo(scene, olhoSonda, body.pos.y, lados, [body.model.group, world.relva.malha], world.sun); world.disco.value = 1; }
  const races = makeRaces(world);
  const markers = races.map((r) => { const m = makeMarker(r, world); scene.add(m); return m; });

  carregar();
  // `volta`: no automático, passa para a próxima hora
  function mudaHora(volta = 0) { if (volta) { save.ciclo = (save.ciclo || 0) + 1; guardar(); } const h = horaDe(save.hora, save.ciclo || 0); if (hora.nome === h.nome && hora.molhado === h.molhado && hora.feita) return; hora.muda(h, renderer); hora.feita = true; sonda.cheia = false; espelho.liga = h.molhado && shell.level > 2; }
  mudaHora(1);
  const escolheHora = () => `<label class="m-hora">Hora e tempo<select name="hora">${TEMPOS.map(([k, n]) => `<option value="${k}" ${k === (save.hora || 'auto') ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const ligaHora = () => on(ui.menu.querySelector('[name=hora]'), 'change', (e) => { save.hora = e.target.value; guardar(); mudaHora(); });
  const ape = new APe(world, scene, save.look || undefined), transito = new Transito(world, scene), gente = new Gente(world, scene);
  while (transito.preparar() | gente.preparar());
  for (const { b } of [...transito.carros, ...transito.parados]) tapado.movel(b.model.group, b.pos, 2.8, 2); for (const p of gente.todos) tapado.movel(p.b.root, p.pos, 0.9, 2.3);
  const vazio = {}; // o carro do jogador, quando está parado e vazio, também é obstáculo

  let mode = 'menu'; // menu | oficina | drive | pause | result
  let snapFoco = true, foco = FOCO.pintura, orb = 0, orbDrag = null;
  let race = null, near = null, cam = save.cam || 0, toast = 0, menuAngle = 2.4;
  let carIdx = Math.max(0, CARS.findIndex((c) => c.id === save.ativo));
  let aPe = false, gps = null; // fora do carro; rota do GPS
  const onde = () => (aPe ? ape.pos : body.pos);
  const shells = new Set(store.get('mare.conchas', []));
  let body; const garagem = new Garagem(scene, world, () => body);
  let snd = null, piloto = null; // quem pilota a moto
  let cabine = null; // interior do carro: só existe em primeira pessoa
  function cuidarCabine() {
    const quer = !['menu', 'oficina', 'estilo'].includes(mode) && cam === 2 && !aPe && !body.spec.moto; if (cabine && (!quer || cabine.de !== body)) { cabine.dispose(); cabine = null; }
    if (quer && !cabine) { cabine = new Interior(body.spec, body.model.look.cor, save.look, ui.map.canvas); cabine.de = body; body.model.shell.add(cabine.raiz); }
  }
  const V = () => (body.spec.moto ? 'moto' : 'carro');
  function vestirPiloto(novo) {
    if (!body.spec.moto) return; const c = [body.model.look.cor, '#14161a'];
    if (novo) { piloto?.dispose(); piloto = null; } if (!piloto) piloto = new Piloto(save.look, 'perto', c); else piloto.cores(...c);
    body.model.piloto = piloto; body.model.shell.add(piloto.b.root);
  }

  // ── Carro do jogador ──
  function setCar(i) {
    const old = body, spec = CARS[i], m = modsDe(spec);
    carIdx = i;
    const model = buildCar(spec, m.visual, { px: shell.level > 2 ? 560 : 400 });
    model.detail(shell.detail);
    scene.add(model.group);
    piloto?.b.root.removeFromParent(); body = corpoDe(spec, model, world);
    body.stats = numeros(spec, m); vestirPiloto();
    if (old) { body.place(old.pos.x, old.pos.z, old.heading); scene.remove(old.model.group); old.model.dispose(); }
    save.ativo = spec.id; guardar(); if (aPe) estacionado(true);
  }
  // Carro vazio na rua vira obstáculo
  function estacionado(v) { const k = world.soltos.indexOf(vazio); if (k >= 0) world.soltos.splice(k, 1); if (v) world.soltos.push(caixaDe(vazio, body)); }
  shell.onLevel = () => { filtroRua(renderer, shell.level > 3 ? 8 : shell.level > 1 ? 4 : 2); body?.model.detail(shell.detail); world.bosque.alcance = [0.5, 0.6, 0.72, 0.85, 1, 1.2, 1.4][shell.level]; world.relva.nivel(shell.relva); espelho.liga = hora.molhado && shell.level > 2; };
  shell.onLevel();
  setCar(carIdx);
  const spawn = () => { const p = world.coast[(world.lugares.largada.i - 14 + world.coast.length) % world.coast.length], q = world.lugares.largada; body.place(p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z)); };
  if (save.onde && Number.isFinite(save.onde.x)) body.place(save.onde.x, save.onde.z, save.onde.h); else spawn();
  const lembrar = () => { if (!race && mode !== 'oficina') { save.onde = { x: body.pos.x, z: body.pos.z, h: body.heading }; guardar(); } };

  // ── Conchas escondidas ──
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xffb3a0, emissive: 0xff7a55, emissiveIntensity: 0.6, roughness: 0.3, side: 2 });
  const shellGeo = new THREE.SphereGeometry(0.9, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  { const p = shellGeo.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.09 * Math.cos(a * 11); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.7, p.getZ(i) * k); } shellGeo.computeVertexNormals(); }
  const conchas = [];
  for (let i = 0; i < 15; i++) {
    const src = i % 3 === 0 ? world.serra[Math.floor((i / 15) * world.serra.length)] : i % 3 === 1 ? world.sand[Math.floor((i / 15) * world.sand.length)] : world.coast[(i * 97 + 40) % world.coast.length];
    const l = Math.hypot(src.x, src.z) || 1, o = i % 3 === 1 ? 0 : 0;
    const m = new THREE.Mesh(shellGeo, shellMat);
    m.position.set(src.x + (src.x / l) * o, 0, src.z + (src.z / l) * o);
    m.position.y = world.ground(m.position.x, m.position.z) + 1.3;
    m.visible = !shells.has(i);
    scene.add(m);
    conchas.push(m);
  }

  // ── Poeira e fumaça dos pneus ──
  const PN = 140, pPos = new Float32Array(PN * 3), pA = new Float32Array(PN), pS = new Float32Array(PN), pC = new Float32Array(PN * 3), pV = [];
  const pg = new THREE.BufferGeometry();
  for (const [n, a, k] of [['position', pPos, 3], ['a', pA, 1], ['s', pS, 1], ['c', pC, 3]]) pg.setAttribute(n, new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
  const uLuz = { value: new THREE.Vector3(1, 1, 1) }; // poeira não recebe luz sozinha: clareia e escurece com a hora
  const dust = new THREE.Points(pg, tapaSombra(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'attribute float a,s;attribute vec3 c;varying float A;varying vec3 C;void main(){A=a;C=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=s*700./-p.z;gl_Position=projectionMatrix*p;}',
    uniforms: { luz: uLuz },
    fragmentShader: 'uniform vec3 luz;varying float A;varying vec3 C;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(C*luz,A*smoothstep(1.,.1,d));\n#include <colorspace_fragment>\n}',
  })));
  dust.frustumCulled = false; const vida = new Vida(scene, world);
  scene.add(dust);
  let pi = 0;
  function puff(b, strength) {
    const i = pi = (pi + 1) % PN, s = Math.sin(b.heading), c = Math.cos(b.heading), side = b.spec.moto ? 0 : Math.random() < 0.5 ? -0.75 : 0.75;
    pPos.set([b.pos.x - s * 1.3 + c * side, b.pos.y + 0.25, b.pos.z - c * 1.3 - s * side], i * 3);
    pA[i] = strength; pS[i] = 0.5;
    pC.set(b.surface === 'road' ? (hora.molhado ? [0.62, 0.68, 0.74] : [0.78, 0.78, 0.78]) : b.surface === 'sand' ? [0.78, 0.62, 0.38] : [0.4, 0.38, 0.22], i * 3);
    pV[i] = [(Math.random() - 0.5) * 1.5 + b.vel.x * 0.12, 0.9 + Math.random(), (Math.random() - 0.5) * 1.5 + b.vel.z * 0.12];
  }
  function updateDust(dt) {
    const H = hora.F; uLuz.value.set(1, 1, 1).lerp(tomNuvem.set(...H.cNu), 0.5).multiplyScalar(Math.max(0.09, H.dia));
    for (let i = 0; i < PN; i++) if (pA[i] > 0) {
      pA[i] = Math.max(0, pA[i] - dt * 0.55); pS[i] += dt * 2;
      for (let k = 0; k < 3; k++) pPos[i * 3 + k] += pV[i][k] * dt;
    }
    for (const k in pg.attributes) pg.attributes[k].needsUpdate = true;
  }

  // ── Interface ──
  hud.innerHTML = `
    <div class="m-hud">
      <div class="m-race"><div class="m-pos"><b></b><span></span></div><div class="m-time"></div><div class="m-cp"></div><div class="m-vale"></div></div>
      <div class="m-prompt"></div>
      <div class="m-big" aria-live="polite"></div>
      <div class="m-bottom">
        <canvas class="m-map" width="360" height="360"></canvas>
        <div class="m-speed"><b>0</b><span>km/h</span><i><em></em></i></div>
      </div>
      <div class="m-touch">
        <div class="m-dir" role="slider" aria-label="Volante" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0"><i></i></div>
        <button data-k="KeyX">Lenta</button><button data-k="Space">Drift</button><button data-k="KeyS">Freio</button><button data-k="KeyW">Acelera</button>
      </div>
      <div class="m-extra"><button data-h="KeyF">Sair do carro</button><button data-h="KeyC">Câmera</button><button data-h="KeyR">Voltar à pista</button></div>
      <div class="m-alto"><b class="m-grana"></b><button class="m-celbtn">Celular</button><button class="m-pausebtn">Pausar</button></div>
      <div class="m-gps" hidden></div>
      <div class="m-touch2"><div class="m-pad" aria-label="Andar"><i></i></div><button data-t="pular">Pular</button><button data-t="correr">Correr</button></div>
    </div>
    <div class="m-menu"></div>`;
  const $ = (s) => hud.querySelector(s);
  const ui = { hud: $('.m-hud'), race: $('.m-race'), pos: $('.m-pos b'), of: $('.m-pos span'), time: $('.m-time'), cp: $('.m-cp'), prompt: $('.m-prompt'), big: $('.m-big'), speed: $('.m-speed b'), bar: $('.m-speed em'), menu: $('.m-menu'), map: $('.m-map').getContext('2d'), grana: $('.m-grana'), gps: $('.m-gps'), vale: $('.m-vale') };
  const dedo = matchMedia('(pointer: coarse)').matches, dica = (s) => (dedo ? s.replace(/aperte [EF] para/, 'toque aqui para') : s);
  const mapImg = world.mapImage(1280);
  const on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: shell.abort.signal });
  for (const b of hud.querySelectorAll('.m-touch button')) {
    on(b, 'pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); input.keys.add(b.dataset.k); b.classList.add('ap'); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, ev, () => { input.keys.delete(b.dataset.k); b.classList.remove('ap'); }); // o botão some da tela com o dedo em cima: solta também
  }
  for (const b of hud.querySelectorAll('.m-extra button')) on(b, 'click', () => { audio.start(); input.hits.add(b.dataset.h); });
  // Volante de toque: quanto mais longe do meio, mais vira
  const dir = $('.m-dir'), roda = dir.firstChild; let volta = 0;
  const vira = (e) => { const r = dir.getBoundingClientRect(), x = clamp((e.clientX - r.left - r.width / 2) / (r.width * 0.4), -1, 1); volta = Math.abs(x) < 0.08 ? 0 : -Math.sign(x) * Math.abs(x) ** 1.35; roda.style.translate = `${(x * r.width * 0.3).toFixed(1)}px 0`; };
  const solta = () => { volta = 0; roda.style.translate = ''; };
  on(dir, 'pointerdown', (e) => { e.preventDefault(); dir.setPointerCapture(e.pointerId); vira(e); }); on(dir, 'pointermove', (e) => dir.hasPointerCapture(e.pointerId) && vira(e)); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) on(dir, ev, solta);
  on($('.m-pausebtn'), 'click', () => mode === 'drive' && showPause());
  on($('.m-celbtn'), 'click', () => (cel.aberto ? cel.fecha() : cel.abre()));
  on(ui.prompt, 'click', () => acao?.faz());
  // Toque: alavanca para andar, arrastar a tela para olhar em volta
  const toque = { x: 0, z: 0, correr: false, pular: false }, pad = $('.m-pad'), bola = pad.firstChild;
  const alavanca = (e) => { const r = pad.getBoundingClientRect(), k = r.width / 2; let x = (e.clientX - r.left - k) / k, y = (e.clientY - r.top - k) / k; const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; toque.x = -x; toque.z = -y; bola.style.translate = `${x * k * 0.6}px ${y * k * 0.6}px`; };
  on(pad, 'pointerdown', (e) => { pad.setPointerCapture(e.pointerId); alavanca(e); }); on(pad, 'pointermove', (e) => pad.hasPointerCapture(e.pointerId) && alavanca(e));
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) on(pad, ev, () => { toque.x = toque.z = 0; bola.style.translate = ''; });
  on($('[data-t=pular]'), 'click', () => (toque.pular = true)); on($('[data-t=correr]'), 'click', (e) => e.target.setAttribute('aria-pressed', (toque.correr = !toque.correr)));
  let olha = null; on(renderer.domElement, 'pointerdown', (e) => { if (mode === 'drive' && e.pointerType !== 'mouse' && !olha) olha = [e.clientX, e.clientY, e.pointerId]; }); // só o dedo que começou no cenário gira a câmera
  on(window, 'pointermove', (e) => { if (!olha || e.pointerId !== olha[2]) return; input.dx += (e.clientX - olha[0]) * 1.6; input.dy += (e.clientY - olha[1]) * 1.6; olha = [e.clientX, e.clientY, e.pointerId]; }); for (const ev of ['pointerup', 'pointercancel']) on(window, ev, (e) => { if (olha?.[2] === e.pointerId) olha = null; });
  on(renderer.domElement, 'mousedown', () => { if (mode === 'drive' && !cel.aberto && !input.locked) input.lock(); });
  input.onLockChange = (l) => { if (!l && mode === 'drive' && !cel.aberto) showPause(); };

  function big(text, secs = 1, cls = '') { ui.big.textContent = text; ui.big.className = 'm-big show ' + cls; toast = secs; }
  const best = (id) => store.get('mare.tempo2.' + id, null);

  function menu(html, handlers) {
    const rol = ui.menu.scrollTop, era = ui.menu.firstElementChild?.className; input.keys.clear(); solta();
    ui.menu.innerHTML = html; ui.menu.classList.toggle('pilha', !!ui.menu.querySelector('.m-garage')); ui.menu.scrollTop = era === ui.menu.firstElementChild?.className ? rol : 0;
    ui.menu.hidden = false;
    ui.hud.hidden = true;
    for (const el of ui.menu.querySelectorAll('[data-a]')) on(el, 'click', () => { audio.start(); audio.tone({ freq: 520, to: 700, dur: 0.07, gain: 0.12 }); handlers[el.dataset.a](el.dataset.v); });
    ui.menu.querySelector('.primary')?.focus({ preventScroll: true });
  }
  input.jogando = () => mode === 'drive';
  function drive() {
    mode = 'drive';
    shell.telaCheia();
    if (!cel.aberto) input.lock();
    ui.menu.hidden = true;
    ui.hud.hidden = false;
    audio.start();
    startSound();
    document.activeElement?.blur();
  }

  // Barras de atributos: a parte clara mostra o ganho das peças
  const barras = (n, base = n) => [['Velocidade', 'top', 36, 40], ['Arrancada', 'accel', 5, 12], ['Curva', 'grip', 1, 1], ['Areia', 'offroad', 0, 1], ['Freio', 'freio', 0.4, 1]].map(([t, k, a, b]) => { const w = (v) => clamp((v - a) / b, 0.03, 1) * 100, o = w(base[k] ?? 1), q = w(n[k] ?? 1); return `<li><span>${t}</span><i><em style="width:${Math.max(o, q)}%" class="${q >= o ? 'mais' : 'menos'}"></em><em style="width:${Math.min(o, q)}%"></em></i></li>`; }).join('');
  function showMenu() {
    mode = 'menu'; if (aPe) entrar(); input.unlock(); lembrar();
    const c = CARS[carIdx], m = modsDe(c);
    menu(`
      <div class="m-garage">
        <h1>Maré Alta</h1>
        <div class="m-cars">${CARS.map((k, i) => (save.frota.some((f) => f.id === k.id) ? `<button data-a="car" data-v="${i}" aria-pressed="${i === carIdx}">${k.name}</button>` : '')).join('')}</div>
        <p>${c.note}</p>
        <ul class="m-stats">${barras(numeros(c, m), c.stats)}</ul>
        <div class="m-colors">${c.colors.map((k) => `<button data-a="color" data-v="${k}" style="--c:${k}" aria-label="Cor ${k}" aria-pressed="${k === m.visual.cor}"></button>`).join('')}</div>
        <button class="primary" data-a="go">${c.moto ? 'Sair pilotando' : 'Sair dirigindo'}</button>
        <div class="m-dupla"><button data-a="oficina">Oficina</button><button data-a="estilo">Personagem</button><button data-a="loja">Veículos e casas</button></div>
        <div class="m-list">${races.map((r) => `<button data-a="race" data-v="${r.id}"><b>${r.name}</b><span>${best(r.id) ? 'Recorde ' + formatTime(best(r.id)) : r.note}</span><em>${reais(PREMIOS[r.id])}</em></button>`).join('')}</div>
        ${escolheHora()}
        <button class="quiet" data-a="exit">Voltar para a biblioteca</button>
      </div>`, {
      car: (i) => { usar(CARS[+i].id); showMenu(); },
      color: (k) => { m.visual.cor = k; guardarMods(c, m); body.model.setLook(m.visual); vestirPiloto(); showMenu(); },
      go: drive, oficina: () => showOficina(showMenu), estilo: () => showEstilo(showMenu), loja: () => cel.abre('loja'),
      race: (id) => beginRace(races.find((r) => r.id === id)),
      exit,
    });
    ligaHora();
  }
  // O carro entra no box da oficina e, na saída, volta para onde estava (ou sai pela frente, se chegou dirigindo)
  let naPorta = false;
  function showOficina(volta = drive, chegou = false) {
    const O = world.lugares.oficina, de = chegou ? O.saida : { x: body.pos.x, z: body.pos.z, h: body.heading };
    mode = 'oficina'; naPorta = false; if (aPe) entrar(); body.place(O.x, O.z, O.h); snapOf = true;
    orb = 0; body.vel.set(0, 0, 0); body.speed = body.slip = 0;
    ui.hud.hidden = true;
    const spec = CARS[carIdx];
    painelOficina({
      el: ui.menu, on, spec, barras,
      foco: (k) => { foco = FOCO[k]; orb = 0; },
      mudou: (m, k) => { if (!k || !(k in m.perf)) { body.model.setLook(m.visual); vestirPiloto(); } body.stats = numeros(spec, m); if (k === 'altura') body.heaveV -= 0.25; },
      som: (peca) => { audio.start(); if (peca) { audio.burst({ freq: 2600, gain: 0.25, dur: 0.12 }); audio.tone({ freq: 180, to: 90, dur: 0.16, gain: 0.25, type: 'square' }); } else audio.tone({ freq: 520, to: 700, dur: 0.07, gain: 0.1 }); },
      sair: () => { body.place(de.x, de.z, de.h); snapCam = true; volta(); },
    });
  }
  function showPause() {
    if (mode !== 'drive') return;
    mode = 'pause'; cel.fecha(); input.unlock(); lembrar();
    menu(`<div class="m-card"><h2>Pausado</h2>
      <button class="primary" data-a="go">Continuar</button>
      ${race ? '<button data-a="again">Recomeçar corrida</button><button data-a="quit">Abandonar corrida</button>' : ''}
      <div class="m-dupla"><button data-a="oficina">Oficina</button><button data-a="garage">Menu do jogo</button></div>
      <label>Volume<input name="vol" type="range" min="0" max="1" step="0.05" value="${audio.volume}"></label>${escolheHora()}${displaySettings()}
      <dl><dt>W A S D ou setas</dt><dd>dirigir</dd><dt>Espaço</dt><dd>freio de mão (drift)</dd><dt>Shift</dt><dd>empinar a moto</dd><dt>F</dt><dd>entrar e sair do veículo</dd><dt>T</dt><dd>celular: mapa, casas, veículos</dd><dt>E ou Enter</dt><dd>usar o que aparecer na tela, estacionar em casa</dd><dt>A pé</dt><dd>mouse olha, Shift corre, Espaço pula</dd><dt>Mouse</dt><dd>gira a câmera</dd><dt>X (segurar)</dt><dd>câmera lenta</dd><dt>C / V</dt><dd>trocar câmera (tem primeira pessoa) / olhar para trás</dd><dt>R</dt><dd>voltar para a pista</dd><dt>H</dt><dd>buzina</dd></dl>
      <button class="quiet" data-a="exit">Voltar para a biblioteca</button></div>`, {
      go: drive, again: () => beginRace(race.def), quit: () => { endRace(); drive(); }, garage: () => { endRace(); showMenu(); }, oficina: () => { endRace(); showOficina(); }, exit,
    });
    on(ui.menu.querySelector('[name=vol]'), 'input', (e) => audio.setVolume(+e.target.value));
    bindDisplay(ui.menu, on); ligaHora();
  }
  function showResult() {
    mode = 'result'; input.unlock();
    const def = race.def, old = best(def.id), rec = !old || race.finalTime < old;
    if (rec) store.set('mare.tempo2.' + def.id, race.finalTime);
    const linhas = rendeu(def.id, { place: race.place, recorde: rec && !!old, drift: race.drift, batidas: race.batidas }), ganho = linhas.reduce((s, l) => s + l[1], 0); ganhar(ganho, `${race.place}º em ${def.name}`);
    // O que esse dinheiro já compra, ou quanto falta para o próximo
    const lista = [...CARS.filter((c) => !temVeiculo(c.id)).map((c) => ({ nome: c.name, preco: preco(c.preco), app: 'loja', id: c.id })), ...CASAS.filter((c) => !save.casas.includes(c.id)).map((c) => ({ nome: c.nome, preco: preco(c.preco), app: 'imoveis', id: c.id }))].filter((q) => q.app === 'imoveis' || vagaLivre()).sort((a, b) => a.preco - b.preco), alvo = lista.filter((q) => q.preco <= save.grana).at(-1) || lista[0];
    const rows = [...race.results].sort((a, b) => a.time - b.time);
    const rest = race.rivals.filter((r) => !r.done).sort((a, b) => b.d - a.d);
    menu(`<div class="m-card"><h2>${race.place}º lugar</h2><p>${def.name} em ${formatTime(race.finalTime)}${rec ? '. Novo recorde!' : `. Recorde: ${formatTime(old)}`}</p><dl class="m-ganhos">${linhas.map(([n, v]) => `<div><dt>${n}</dt><dd>+ ${reais(v)}</dd></div>`).join('')}<div class="total"><dt>Você ganhou</dt><dd>${reais(ganho)}</dd></div><div><dt>Saldo</dt><dd>${reais(save.grana)}</dd></div></dl>
      ${alvo ? `<button class="m-alvo" data-a="comprar" data-v="${alvo.app}:${alvo.id}">${alvo.preco <= save.grana ? `Já dá para comprar: ${alvo.nome}` : `Faltam ${reais(alvo.preco - save.grana)} para: ${alvo.nome}`}<span>${reais(alvo.preco)}</span></button>` : ''}
      <ol>${rows.map((r) => `<li class="${r.me ? 'me' : ''}"><span>${r.name}</span><b>${formatTime(r.time)}</b></li>`).join('')}${rest.map((r) => `<li><span>${r.name}</span><b>na pista</b></li>`).join('')}</ol>
      <button class="primary" data-a="again">Correr de novo</button><button data-a="free">Passear pela cidade</button><button data-a="garage">Garagem</button></div>`, {
      comprar: (v) => { endRace(); drive(); cel.abre(...v.split(':')); }, again: () => beginRace(def), free: () => { endRace(); drive(); }, garage: () => { endRace(); showMenu(); },
    });
  }
  function endRace() { if (race) { race.dispose(); transito.corrida(null); } race = null; }
  function beginRace(def) {
    endRace(); if (aPe) entrar(); cel.fecha(); gps = null; mudaHora(1);
    race = new Race(def, scene, world, body); transito.corrida(def.route);
    near = null;
    snapCam = true;
    drive();
    big(def.name, 1.2);
  }

  // ── Som do motor, pneus e mar ──
  function startSound() {
    if (snd || !audio.ctx) return;
    const ctx = audio.ctx, g = ctx.createGain(), f = ctx.createBiquadFilter();
    g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 500;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; g2.gain.value = 0.5;
    o1.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(audio.master);
    o1.start(); o2.start();
    snd = { g, f, o1, o2, skid: audio.loop(1500, 'bandpass'), sea: audio.loop(480), wind: audio.loop(900, 'bandpass') };
  }
  let rpm = 0;
  const gear = (v) => cambio(v, body.stats.top).g;
  function sound(t, throttle) {
    if (!snd) return;
    const live = mode === 'drive' && !aPe, now = audio.ctx.currentTime, v = Math.abs(body.speed);
    rpm = lerp(rpm, cambio(v, body.stats.top).giro, 0.2);
    const fr = (34 + rpm * 118) * (body.spec.som || 1) * (0.45 + 0.55 * lento);
    snd.o1.frequency.setTargetAtTime(fr, now, 0.03);
    snd.o2.frequency.setTargetAtTime(fr * 0.502, now, 0.03);
    snd.f.frequency.setTargetAtTime((260 + rpm * 900 + throttle * 700) * (0.3 + 0.7 * lento), now, 0.05);
    snd.g.gain.setTargetAtTime(live ? 0.07 + throttle * 0.07 : 0, now, 0.06);
    const sl = body.onGround && live ? clamp((Math.abs(body.slip) - 2.5) / 9, 0, 1) : 0;
    snd.skid.gain.setTargetAtTime(sl * (body.surface === 'road' ? 0.28 : 0.12), now, 0.05);
    snd.skid.freq.setTargetAtTime(body.surface === 'road' ? 1500 : 500, now, 0.05);
    snd.wind.gain.setTargetAtTime(live ? clamp(v / 58, 0, 1) ** 2 * 0.22 : 0, now, 0.1);
    const shore = clamp(1 - onde().y / 14, 0.15, 1);
    snd.sea.gain.setTargetAtTime(shore * (0.1 + 0.06 * Math.sin(t * 0.7)), now, 0.3);
  }

  // ── Câmera ──
  const camPos = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  let giro = 0, sobe = 0, parada = 9, recuo = 6; // mouse: gira e levanta a câmera; volta sozinha depois de um tempo
  let quadroR = 0, camH = 0, snapCam = true, snapOf = false, shake = 0;
  on(shell.el, 'pointerdown', (e) => { if ((mode === 'oficina' || mode === 'menu' || mode === 'estilo') && e.target === renderer.domElement) orbDrag = e.clientX; });
  on(window, 'pointermove', (e) => { if (orbDrag === null) return; const d = (e.clientX - orbDrag) * 0.008; orbDrag = e.clientX; if (mode === 'oficina' || mode === 'estilo') orb -= d; else menuAngle -= d; });
  on(window, 'pointerup', () => (orbDrag = null));
  // Primeira pessoa: a cabeça acompanha a moto deitada, mas segura um pouco o horizonte
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), Q0 = new THREE.Vector3(0, 1, 0), forca = new THREE.Vector2(); let olhaCurva = 0;
  function trocaCam() { cam = aPe ? (cam === 2 ? 0 : 2) : (cam + 1) % 3; save.cam = cam; guardar(); snapCam = true; big('Câmera: ' + (aPe && cam !== 2 ? 'por cima do ombro' : CAMS[cam]), 0.8, 'small'); }
  function primeiraPessoa(G, v, dt) {
    const m = body.model, g = clamp(G, -2.6, 2.6), D = m.medidas; if (!D) { // carro: o corpo balança com a força da curva e da freada
      if (!cabine) cuidarCabine(); if (snapCam) forca.set(0, 0); const [x, y, z] = cabine.D.olho; forca.x = damp(forca.x, clamp((body.yawRate || 0) * body.speed * -0.0024, -0.045, 0.045), 4, dt); forca.y = damp(forca.y, clamp((body.accel || 0) * -0.0031, -0.05, 0.05), 4, dt); olhaCurva = snapCam ? 0 : damp(olhaCurva, clamp((body.yawRate || 0) * 0.16, -0.2, 0.2), 4, dt);
      m.shell.updateWorldMatrix(true, false); camera.position.copy(tmp.set(x + forca.x, y, z + forca.y + Math.max(0, Math.abs(g) - 1.2) * 0.06).applyMatrix4(m.shell.matrixWorld)); q1.copy(m.group.quaternion).multiply(q2.setFromEuler(e1.set(m.shell.rotation.x * 0.6, 0, m.shell.rotation.z * 0.6)));
      const a = g + olhaCurva, b = -0.13 - sobe * 0.8; cabine.atras(Math.abs(g) > 1.15); tmp.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).applyQuaternion(q1); camera.up.copy(Q0).applyQuaternion(q1); camera.lookAt(look.copy(camera.position).add(tmp)); camera.up.copy(Q0); return;
    }
    olhaCurva = snapCam ? 0 : damp(olhaCurva, clamp((body.yawRate || 0) * 0.22, -0.3, 0.3), 5, dt);
    m.inclina.updateWorldMatrix(true, false); const t = body.tuck; tmp.set(0, D.olho[0] - t * 0.075, D.olho[1] + t * 0.05).applyMatrix4(m.inclina.matrixWorld); camera.position.copy(tmp);
    q1.copy(m.group.quaternion).multiply(q2.setFromEuler(e1.set(m.inclina.rotation.x * 0.8, 0, m.inclina.rotation.z * 0.62)));
    const a = g + olhaCurva, b = (D.baixo ?? (D.inc > 0.3 ? -0.23 : -0.24)) + t * 0.09 - sobe * 0.8; tmp.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).applyQuaternion(q1); camera.up.copy(Q0).applyQuaternion(q1); camera.lookAt(look.copy(camera.position).add(tmp)); camera.up.copy(Q0);
  }
  function updateCamera(dt, t) {
    const v = Math.abs(body.speed);
    if (mode === 'oficina') { // câmera gira até a peça escolhida; dá para arrastar
      const [a0, r1, h0, z1] = foco, mt = body.spec.moto, pk = body.spec.picape ? 0.3 : 0, r0 = r1 * (mt ? 0.66 : 1 + pk * 0.75), z0 = z1 * (mt ? 0.7 : 1 + pk), portrait = camera.aspect < 0.9, k = snapOf ? 1 : 1 - Math.exp(-3.2 * dt), a = body.heading + a0 + orb, r = r0 * (portrait ? 1.45 : 1.12), sn = Math.sin(body.heading), cs = Math.cos(body.heading);
      tmp.set(body.pos.x + sn * z0 + Math.sin(a) * r, body.pos.y + h0 + pk, body.pos.z + cs * z0 + Math.cos(a) * r); tmp.y = Math.max(tmp.y, world.ground(tmp.x, tmp.z) + 0.45);
      camera.position.lerp(tmp, k);
      const o = portrait ? 0 : -r * 0.25; tmp.set(body.pos.x + sn * z0 + Math.cos(a) * o, body.pos.y + pk + (portrait ? 0.62 - r * 0.24 : 0.62), body.pos.z + cs * z0 - Math.sin(a) * o); look.lerp(tmp, k);
      camera.lookAt(look); camera.fov = damp(camera.fov, 40, 4, dt); camera.updateProjectionMatrix(); snapCam = true; snapOf = false;
      return;
    }
    if (mode === 'estilo') return camEstilo(dt);
    snapOf = false;
    if (aPe) { ape.camera(camera, dt); snapCam = true; return; }
    if (mode === 'menu') {
      if (orbDrag === null) menuAngle += dt * 0.16;
      const a = body.heading + menuAngle, portrait = camera.aspect < 0.9, r = (portrait ? 8.5 : 6.4) * (body.spec.moto ? 0.66 : body.spec.picape ? 1.36 : 1);
      camera.position.set(body.pos.x + Math.sin(a) * r, body.pos.y + 1.75, body.pos.z + Math.cos(a) * r);
      camera.position.y = Math.max(camera.position.y, world.ground(camera.position.x, camera.position.z) + 0.7);
      // Desloca o olhar para o carro ficar ao lado do painel
      const o = portrait ? 0 : body.spec.moto ? -1.2 : body.spec.picape ? -2.3 : -1.9;
      look.set(body.pos.x + Math.cos(a) * o, body.pos.y + (portrait ? -1.3 : 0.65), body.pos.z - Math.sin(a) * o);
      camera.lookAt(look);
      camera.fov = 45;
      camera.updateProjectionMatrix();
      snapCam = true;
      return;
    }
    const drift = v > 5 ? Math.atan2(body.slip, Math.max(v, 8)) * 0.45 : 0;
    const want = body.heading + drift;
    if (snapCam) camH = want;
    camH += Math.atan2(Math.sin(want - camH), Math.cos(want - camH)) * (1 - Math.exp(-6.5 * dt));
    if (snapCam) { post.cutBlur(); giro = sobe = 0; }
    const real = dt / Math.max(lento, 0.05), gp = controle(), zona = (q) => (Math.abs(q) > 0.15 ? q : 0), mx = (input.locked || input.freeLook || olha ? input.dx : 0) + zona(gp?.axes[2] || 0) * 950 * real, my = (input.locked || input.freeLook || olha ? input.dy : 0) + zona(gp?.axes[3] || 0) * 600 * real;
    if ((mx || my) && !cel.aberto) { giro -= mx * 0.0028; giro = Math.atan2(Math.sin(giro), Math.cos(giro)); sobe = clamp(sobe + my * 0.0022, -0.25, 1); parada = 0; } else parada += real;
    if (parada > (v > 4 ? 1.1 : 6)) { giro = damp(giro, 0, 2.6, real); sobe = damp(sobe, 0, 2.6, real); }
    const tras = input.down('KeyV') ? Math.PI : 0, G = giro + tras;
    if (cam === 2) {
      primeiraPessoa(G, v, real);
    } else {
      const pe = clamp(1.1 - camera.aspect, 0, 0.6), mt = body.spec.moto, pk = body.spec.picape, back = (cam ? 9.5 : 5.9) * (mt ? 0.76 : pk ? 1.2 : 1) * (1 + pe * 0.45) + v * 0.018, up = (cam ? 3.6 : mt ? 1.95 : 2.15) + (pk ? 0.55 : 0) + pe * 1.1;
      const A = camH + G, alto = body.pos.y + up, perto = Math.cos(sobe * 0.9), livre = visada(world, body.pos.x, body.pos.z, -Math.sin(A), -Math.cos(A), back * perto, () => alto);
      recuo = snapCam || livre < recuo ? livre : damp(recuo, livre, 3, real);
      camPos.set(body.pos.x - Math.sin(A) * recuo, 0, body.pos.z - Math.cos(A) * recuo);
      const wantY = Math.max(body.pos.y + up + Math.sin(sobe * 0.9) * back, world.ground(camPos.x, camPos.z) + 1);
      camPos.y = snapCam ? wantY : damp(camera.position.y, wantY, 9, dt);
      camera.position.copy(camPos);
      const fr = 3.5 * Math.max(0, Math.cos(G)) * perto; camera.lookAt(look.set(body.pos.x + Math.sin(A) * fr, body.pos.y + (pk ? 1.35 : 1.05), body.pos.z + Math.cos(A) * fr));
    }
    shake = Math.max(shake * Math.exp(-7 * dt), body.impact * 0.5, body.surface !== 'road' && body.onGround ? v * 0.0009 : 0);
    camera.position.x += Math.sin(t * 61) * shake * 0.18;
    camera.position.y += Math.sin(t * 73) * shake * 0.18;
    camera.fov = damp(camera.fov, (cam === 2 ? 74 : 60) + Math.min(v, 60) * (cam === 2 ? 0.2 : 0.32) - (1 - lento) * 9 + clamp(1 - camera.aspect, 0, 0.55) * 26, 5, real); // tela em pé: abre a lente
    camera.updateProjectionMatrix();
    snapCam = false;
  }

  function drawMap() {
    const x = ui.map, S = 360, zoom = 1.5; // pixels por metro
    x.save();
    x.clearRect(0, 0, S, S);
    x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 7); x.clip();
    x.fillStyle = '#268696'; x.fillRect(0, 0, S, S);
    x.translate(S / 2, S * 0.6);
    const O2 = onde(), vira = aPe ? ape.camH : camH;
    x.rotate(Math.PI + vira);
    x.scale(zoom * 0.45, zoom * 0.45);
    x.translate(-O2.x, -O2.z);
    x.drawImage(mapImg, -HALF, -HALF, SIZE, SIZE);
    const dot = (px, pz, r, c) => { x.beginPath(); x.arc(px, pz, r, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke(); };
    if (race) {
      const r = race.def.route;
      x.beginPath();
      for (let d = race.playerD; d < race.playerD + 330; d += 8) { const p = r.at(Math.min(d, race.goal)); x[d === race.playerD ? 'moveTo' : 'lineTo'](p.x, p.z); }
      x.lineWidth = 9; x.strokeStyle = '#ffc21a'; x.stroke();
      for (const v of race.rivals) dot(v.body.pos.x, v.body.pos.z, 11, v.tint);
    } else {
      races.forEach((r, i) => dot(markers[i].position.x, markers[i].position.z, 17, '#ff7a1a'));
      const O = world.lugares.oficina; dot(O.x, O.z, 17, '#17323a'); dot(O.x, O.z, 6, '#ffc21a');
      if (gps) { x.beginPath(); x.moveTo(O2.x, O2.z); for (const p of gps.pts) x.lineTo(p.x, p.z); x.lineJoin = 'round'; x.lineWidth = 11; x.strokeStyle = '#0a6cff'; x.stroke(); dot(gps.x, gps.z, 15, '#0a6cff'); }
      for (const c of CASAS) { const q = world.lugares.casas[c.id].porta; if (save.casas.includes(c.id)) dot(q.x, q.z, 13, '#2fb45a'); }
      if (aPe) dot(body.pos.x, body.pos.z, 12, '#fff');
      conchas.forEach((c) => c.visible && dot(c.position.x, c.position.z, 7, '#ffb3a0'));
    }
    x.translate(O2.x, O2.z);
    x.rotate(-(aPe ? ape.h : body.heading));
    x.beginPath(); x.moveTo(0, 26); x.lineTo(16, -16); x.lineTo(0, -7); x.lineTo(-16, -16); x.closePath();
    x.fillStyle = '#fff'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#17323a'; x.stroke();
    x.restore();
  }

  function resetCar() {
    if (race) {
      const r = race.def.route, p = r.at(race.playerD);
      body.place(p.x, p.z, r.heading(race.playerD));
    } else {
      const q = naRua(body.pos); body.place(q.x, q.z, q.h);
    }
    snapCam = true;
  }

  // ── A pé, casas, celular ──
  const controle = () => [...(navigator.getGamepads?.() || [])].find(Boolean);
  let mapaT = 1, acao = null, lento = 1, voltou = true, relogio = 0, abaEstilo = 'corpo', qRota = 0, qVaga = 0, qFoto = 0;
  const visor = () => { ui.hud.classList.toggle('ape', aPe); };
  function descer() {
    if (race || Math.abs(body.speed) > 3) { if (!race) big(`Pare ${V() === 'moto' ? 'a moto' : 'o carro'} para descer`, 1, 'small'); return; }
    const h = body.heading; body.speed = body.slip = 0; body.vel.set(0, 0, 0); aPe = true; estacionado(true);
    for (const l of body.spec.moto ? [0.8, -0.8] : [1.5, -1.5]) { ape.poe(body.pos.x + Math.cos(h) * l, body.pos.z - Math.sin(h) * l, h); if (world.livra({ x: ape.pos.x, z: ape.pos.z }, 0.3) < 0.3) break; }
    ape.aparece(true); visor(); audio.burst({ freq: 420, gain: 0.35, dur: 0.12 }); input.lock(); lembrar();
  }
  function entrar() { aPe = false; ape.aparece(false); estacionado(false); visor(); snapCam = true; camH = body.heading; audio.burst({ freq: 300, gain: 0.4, dur: 0.14 }); }
  const pertoDoCarro = () => Math.hypot(ape.pos.x - body.pos.x, ape.pos.z - body.pos.z) < 3.4;
  function trocaPe() { if (!aPe) descer(); else { const v = maisPerto(); if (v) assumir(v.id); else if (pertoDoCarro()) entrar(); else big(body.spec.moto ? 'Chegue perto da sua moto' : 'Chegue perto do seu carro', 1, 'small'); } }
  // Entre o veículo em uso e os outros parados, vale quem está mais perto de você
  const maisPerto = () => garagem.perto(ape.pos, Math.min(3.4, Math.hypot(ape.pos.x - body.pos.x, ape.pos.z - body.pos.z)));
  function assumir(id) { const p = { ...save.frota.find((f) => f.id === id).pos }; usar(id); body.place(p.x, p.z, p.h); entrar(); big(body.spec.name, 1, 'small'); lembrar(); }
  // Rua mais próxima, já na faixa certa
  function naRua(p, min = 0) {
    let m = null, d = 1e9; for (const r of world.ruas) for (let i = 0; i < r.pts.length - 1; i += 2) { const a = r.pts[i], q = Math.hypot(a.x - p.x, a.z - p.z); if (q >= min && q < d) { d = q; m = [r, i]; } }
    const [r, i] = m, a = r.pts[i], b = r.pts[i + 1], h = Math.atan2(b.x - a.x, b.z - a.z), o = r.half * 0.45; return { x: a.x - Math.cos(h) * o, z: a.z + Math.sin(h) * o, h };
  }
  function acoes() {
    const p = onde(), L = (q) => Math.hypot(q.x - p.x, q.z - p.z), i = races.findIndex((r, k) => L(markers[k].position) < 9), O = world.lugares.oficina, lento = Math.abs(body.speed) < 14; acao = null;
    if (i >= 0) acao = aPe ? { texto: `${races[i].name}: volte ${V() === 'moto' ? 'de moto' : 'de carro'} para largar`, faz() {} } : { texto: `${races[i].name}: aperte E para largar`, faz: () => beginRace(races[i]) };
    else if (Math.min(L(O), L(O.entrada)) < 10) acao = aPe ? { texto: 'Oficina Maré Alta: traga seu veículo', faz() {} } : lento ? { texto: 'Oficina Maré Alta: aperte E para entrar', faz: () => showOficina(drive, true) } : null;
    else if (L(world.lugares.concessionaria.frente ? { x: world.lugares.concessionaria.frente[0], z: world.lugares.concessionaria.frente[1] } : world.lugares.concessionaria) < 13 && lento) acao = { texto: 'Loja de veículos: aperte E para ver', faz: () => cel.abre('loja') };
    else for (const c of CASAS) { const q = world.lugares.casas[c.id]; if (aPe ? L(q.porta) < 3.6 : Math.abs(body.speed) < 4 && Math.min(L(q.vaga), L(q.rua), ...q.vagas.map(L)) < 5) { acao = save.casas.includes(c.id) ? { texto: aPe ? `${c.nome}: aperte E para entrar` : `${c.nome}: aperte E para estacionar`, faz: () => showCasa(c.id) } : { texto: `${c.nome} à venda: aperte E para ver`, faz: () => cel.abre('imoveis', c.id) }; break; } }
    const outro = !acao && aPe && maisPerto(); if (outro) acao = { texto: `${outro.b.spec.name}: aperte F para ${outro.b.spec.moto ? 'pilotar' : 'dirigir'}`, faz: trocaPe };
    if (!acao && aPe && pertoDoCarro()) acao = { texto: `${body.spec.name}: aperte F para ${V() === 'moto' ? 'pilotar' : 'dirigir'}`, faz: trocaPe };
    if (acao && !cel.aberto && input.pressed('Enter', 'KeyE')) acao.faz();
  }
  function usar(id) { const i = CARS.findIndex((c) => c.id === id); if (i === carIdx) return; const f = save.frota.find((q) => q.id === id); if (f) f.pos = null; garagem.deixar(aPe); setCar(i); garagem.passo(onde(), !!race, aPe); }
  function showCasa(id) {
    mode = 'casa'; input.unlock(); lembrar(); const c = casaDe(id), q = world.lugares.casas[id], L = guardados(id), sai = () => { mode = 'drive'; drive(); }, cabe = !aPe && garagem.cabeMais(id, save.ativo);
    menu(`<div class="m-card"><h2>${c.nome}</h2><p>Garagem: ${L.length} de ${c.vagas} ${c.vagas > 1 ? 'vagas ocupadas' : 'vaga ocupada'}. ${L.length ? 'Escolha com qual veículo sair.' : 'Nenhum veículo mora aqui ainda.'}</p>${cabe ? `<button class="primary" data-a="para">Estacionar ${body.spec.name}</button>` : ''}${L.map((f) => `<button data-a="pega" data-v="${f.id}">${CARS.find((k) => k.id === f.id).name}${f.id === save.ativo ? ' (em uso)' : ''}</button>`).join('')}<button data-a="roupa">Guarda-roupa</button><button ${cabe ? '' : 'class="primary" '}data-a="sai">${aPe ? 'Sair de casa' : 'Voltar para a rua'}</button></div>`, {
      para: () => { const e = garagem.estacionar(id); sai(); if (e) return big(e, 1.6, 'small'); descer(); snapCam = true; big(`${body.spec.name} estacionado: ${guardados(id).length} de ${c.vagas}`, 1.6, 'small'); },
      pega: (v) => { usar(v); if (aPe) entrar(); const r = garagem.livre(q.rua) ? q.rua : naRua(q.rua, 8); body.place(r.x, r.z, r.h); snapCam = true; sai(); }, roupa: () => showEstilo(() => showCasa(id)), sai,
    });
  }
  // Editor do personagem: ele aparece de frente para a câmera
  function showEstilo(volta) {
    const eraAPe = aPe; if (!aPe) { const h = body.heading; ape.poe(body.pos.x + Math.cos(h) * 1.9, body.pos.z - Math.sin(h) * 1.9, h + 0.9); ape.aparece(true); } 
    // Vira para onde a câmera cabe sem parede nem o carro no meio e, podendo escolher, com o sol no rosto
    { const p = ape.pos, sol = Math.atan2(SUN.x, SUN.z), carro = p.distanceTo(body.pos) < 6 ? Math.atan2(body.pos.x - p.x, body.pos.z - p.z) || 1e-9 : 0; /* nem para dentro do próprio carro */ let m = -99; const h0 = ape.h; for (let i = 0; i < 12; i++) { const h = h0 + (i * Math.PI) / 6, a = h + 0.35, n = Math.min(...[-0.25, 0, 0.25].map((q) => visada(world, p.x, p.z, Math.sin(a + q), Math.cos(a + q), camera.aspect < 0.9 ? 7.2 : 4.4, () => p.y + 1.1))) + 0.7 * Math.cos(h - 0.3 - sol) - (carro && Math.cos(a - carro) > -0.15 ? 6 : 0); if (n > m) { m = n; ape.h = ape.camH = h; } } }
    mode = 'estilo'; orb = 0; snapOf = true; ui.hud.hidden = true; input.unlock(); ape.vel.set(0, 0, 0);
    let refaz = false; editor({ el: ui.menu, on, look: save.look, foco: (k) => { abaEstilo = k; }, mudou: (l) => { ape.vestir(l); ape.b.root.visible = true; refaz = true; save.look = structuredClone(l); guardar(); }, som: () => { audio.start(); audio.tone({ freq: 520, to: 700, dur: 0.07, gain: 0.1 }); }, sair: () => { if (refaz) { piloto?.dispose(); piloto = null; vestirPiloto(); } if (!eraAPe) ape.aparece(false); ui.menu.hidden = true; snapCam = true; ape.corta = true; volta(); } });
  }
  function camEstilo(dt) {
    ape.update(dt, { x: 0, z: 0, dx: 0, dy: 0 }); ape.b.root.visible = true; const [a0, r0, h0] = ENQUADRA[abaEstilo], portrait = camera.aspect < 0.9, r = r0 * (portrait ? (r0 > 2 ? 2.1 : 1.6) : 1), a = ape.h + a0 + orb, k = snapOf ? 1 : 1 - Math.exp(-5 * dt), alt = ape.b.look.altura || 1; snapOf = false;
    tmp.set(ape.pos.x + Math.sin(a) * r, ape.pos.y + h0 * alt + r * 0.05, ape.pos.z + Math.cos(a) * r); camera.position.lerp(tmp, k); const o = portrait ? 0 : -r * 0.27; tmp.set(ape.pos.x + Math.cos(a) * o, ape.pos.y + h0 * alt - (portrait ? r * 0.18 : 0), ape.pos.z - Math.sin(a) * o); look.lerp(tmp, k); camera.lookAt(look); camera.fov = damp(camera.fov, 36, 8, dt); camera.updateProjectionMatrix(); snapCam = true;
  }
  // GPS: acompanha a rota e só recalcula quando a pessoa sai dela
  const lugares = () => {
    const p = onde(), W = world.lugares, L = [], poe = (id, nome, nota, q, cor) => L.push({ id, nome, nota, x: q.x, z: q.z, cor, d: Math.hypot(q.x - p.x, q.z - p.z) });
    races.forEach((r, i) => poe('corrida:' + r.id, r.name, 'Corrida', markers[i].position, '#f09a1a')); poe('oficina', 'Oficina Maré Alta', 'Peças, pintura e rodas', W.oficina.entrada, '#17323a'); poe('loja', 'Loja de veículos', 'Carros à venda', { x: W.concessionaria.x, z: W.concessionaria.z }, '#e0452f'); poe('mirante', 'Mirante da Serra', 'A vista mais alta', W.mirante, '#8b52d6'); poe('pier', 'Píer', 'Praia central', W.pier, '#0e8c93'); for (const q of W.pontos) poe(q.id, q.nome, q.nota, q, q.cor);
    for (const c of CASAS) { const meu = save.casas.includes(c.id); poe('casa:' + c.id, c.nome, meu ? 'Sua casa' : 'À venda', W.casas[c.id].porta, meu ? '#2fb45a' : '#0a6cff'); } if (aPe) poe('carro', (body.spec.moto ? 'Sua ' : 'Seu ') + body.spec.name, 'Onde você deixou', body.pos, '#5b6066'); return L.sort((a, b) => a.d - b.d);
  };
  function tracar(l) { const p = onde(), q = world.rota(p.x, p.z, l.x, l.z); gps = { id: l.id, nome: l.nome, x: l.x, z: l.z, pts: q.pts, espera: 1.5 }; }
  function seguirRota(dt) {
    ui.gps.hidden = !gps || !!race; if (!gps || race) return; const p = onde(), D = (q) => Math.hypot(q.x - p.x, q.z - p.z), falta = D(gps); gps.espera -= dt; if (falta < (aPe ? 7 : 14)) { big('Você chegou', 1.4, 'small'); audio.tone({ freq: 660, to: 990, dur: 0.2, gain: 0.18 }); gps = null; ui.gps.hidden = true; return; }
    if (qRota++ % 8) return; let m = 0, d = 1e9; for (let i = 0; i < Math.min(14, gps.pts.length); i++) { const e = D(gps.pts[i]); if (e < d) { d = e; m = i; } } if (m) gps.pts.splice(0, m); if (gps.pts.length > 1 && D(gps.pts[1]) < Math.hypot(gps.pts[0].x - gps.pts[1].x, gps.pts[0].z - gps.pts[1].z)) gps.pts.shift(); if (d > 45 && gps.espera < 0 && gps.pts.length > 3) return tracar(gps);
    let c = D(gps.pts[0]); for (let i = 1; i < gps.pts.length; i++) c += Math.hypot(gps.pts[i].x - gps.pts[i - 1].x, gps.pts[i].z - gps.pts[i - 1].z); const tx = `${gps.nome}, ${c < 950 ? Math.round(c / 10) * 10 + ' m' : (c / 1000).toFixed(1).replace('.', ',') + ' km'}`; if (ui.gps.textContent !== tx) ui.gps.textContent = tx;
  }
  // Fotos dos anúncios: o próprio jogo fotografa a casa ou o carro na primeira vez
  const fotos = new Map(), filaFotos = [], cf = new THREE.PerspectiveCamera(40, 1, 0.1, 5000);
  const ANG = { kitnet: [Math.PI, 19, 0.3, 4], cobertura: [0, 40, 0.5, 13], vila: [0, 24, -0.35, 4], sobrado: [0, 22, 0.35, 4], praia: [0, 20, -0.2, 3.4], morro: [2.33, 17, 0.5, 3.4], mansao: [-2, 23, 0.3, 4] };
  function foto(id, cb) {
    let k = id; if (id.startsWith('carro:') && !id.split(':')[2]) { const c = CARS.find((q) => q.id === id.slice(6)); k = `${id}:${save.frota.some((f) => f.id === c.id) ? JSON.stringify(modsDe(c).visual) : c.color}`; }
    if (fotos.has(k)) return cb(fotos.get(k)); const ja = filaFotos.find((f) => f.k === k); if (ja) ja.cb.push(cb); else filaFotos.push({ k, id, cb: [cb] });
  }
  function revelar(t) {
    const f = filaFotos.shift(); if (!f) return; const [tipo, id, cor] = f.id.split(':'); let W = 480, H = 270, limpa = null; const olho = new THREE.Vector3(), alvo = new THREE.Vector3(); cf.aspect = camera.aspect; cf.fov = 40;
    if (tipo === 'casa') { const q = world.lugares.casas[id], [a, d, giro, alto] = ANG[id], x = (q.porta.x * 2 + q.vaga.x) / 3, z = (q.porta.z * 2 + q.vaga.z) / 3, b = a + giro; olho.set(x + Math.sin(b) * d, 0, z + Math.cos(b) * d); olho.y = Math.max(world.ground(olho.x, olho.z) + 1.7, world.ground(x, z) + alto); alvo.set(x, world.ground(x, z) + alto * 0.62, z); cf.fov = 46; }
    else if (tipo === 'carro') { const c = CARS.find((q) => q.id === id), P = world.coast[(world.lugares.largada.i + 60) % world.coast.length], m = buildCar(c, cor ? { ...modsDe(c).visual, cor } : modsDe(c).visual, { px: 284 }), b = corpoDe(c, m, world); scene.add(m.group); b.place(P.x, P.z + 13, 2.2); alvo.copy(b.pos); alvo.y += 0.62; const D = c.moto ? 4.8 : 8; olho.set(b.pos.x + Math.sin(2.2 - 0.62) * D, b.pos.y + (c.moto ? 1 : 1.25), b.pos.z + Math.cos(2.2 - 0.62) * D); cf.fov = 32; limpa = () => { scene.remove(m.group); m.dispose(); }; }
    else { W = 340; H = 700; const x = -330; alvo.set(x - 60, 14, 1100); olho.set(x, world.ground(x, 640) + 3.2, 640); cf.fov = 62; }
    const some = markers.map((m) => { const v = m.visible; m.visible = false; return v; }); if (cf.aspect < W / H) cf.fov = Math.atan((Math.tan((cf.fov * Math.PI) / 360) * W) / H / cf.aspect) * (360 / Math.PI); // tela em pé: abre o ângulo, para a foto não sair cortada
    cf.position.copy(olho); cf.lookAt(alvo); cf.updateProjectionMatrix(); cf.updateMatrixWorld(); world.update(t, alvo); if (tipo === 'casa') world.sun.updateMatrixWorld();
    post.cutBlur(); post.render(scene, cf, 1, t); post.cutBlur(); const c = document.createElement('canvas'), o = renderer.domElement, esc = Math.max(W / o.width, H / o.height); c.width = W; c.height = H; c.getContext('2d').drawImage(o, (o.width - W / esc) / 2, (o.height - H / esc) / 2, W / esc, H / esc, 0, 0, W, H);
    markers.forEach((m, i) => (m.visible = some[i])); limpa?.(); const u = c.toDataURL('image/webp', 0.84); fotos.set(f.k, u); f.cb.forEach((g) => g(u));
  }
  const cel = new Celular(hud, on, {
    audio, foto, lugares, mapa: { img: mapImg, HALF, SIZE }, numeros: (c) => numeros(c, modsDe(c)), gps: () => gps, posicao: () => ({ x: onde().x, z: onde().z, h: aPe ? ape.h : body.heading }), perto: () => lugares().find((l) => l.id !== 'carro' && l.d > 12),
    parado: (f) => (f.id !== save.ativo && f.pos && !garagem.casaEm(f.pos) ? 'Estacionado na cidade' : ''),
    soltaFotos: () => { filaFotos.length = 0; }, // foto pedida por uma tela que já saiu não segura a da tela atual
    toque: () => { audio.start(); audio.tone({ freq: 900, to: 1100, dur: 0.035, gain: 0.05 }); }, compra: () => [659, 880, 1175].forEach((f, i) => audio.tone({ freq: f, dur: 0.18, delay: i * 0.07, gain: 0.14 })), abriu: () => { input.unlock(); audio.start(); }, fechou: () => { if (mode === 'drive') input.lock(); if (mode === 'menu') showMenu(); },
    corridas: () => races.map((r) => ({ id: r.id, nome: r.name, nota: r.note, tempo: best(r.id) })), irPara: (id) => { const l = lugares().find((q) => q.id === id); if (l) tracar(l); if (mode === 'menu') drive(); }, semRota: () => { gps = null; }, pintou: (c, cor) => { const m = modsDe(c); m.visual.cor = cor; guardarMods(c, m); },
    estilo: () => showEstilo(mode === 'menu' ? showMenu : drive), largar: (id) => beginRace(races.find((r) => r.id === id)), recarregar: () => { mode = 'menu'; dispatchEvent(new CustomEvent('ggames:reabrir')); },
    carona: (id) => { const l = lugares().find((q) => q.id === id); if (race) return 'Termine a corrida primeiro.'; if (!pagar(40, 'Carona')) return 'Saldo insuficiente.'; if (!aPe) { body.speed = 0; descer(); } const q = naRua(l, 4); ape.poe(q.x, q.z, Math.atan2(l.x - q.x, l.z - q.z)); post.cutBlur(); transito.passou = gente.passou = false; if (gps?.id === id) gps = null; if (mode === 'menu') drive(); return null; },
    trazer: (id) => { if (race) return 'Termine a corrida primeiro.'; const dentro = !aPe; usar(id); if (!dentro) { const q = naRua(ape.pos, 5); body.place(q.x, q.z, q.h); estacionado(true); } else snapCam = true; big(body.spec.name, 1, 'small'); return null; },
  });
  // Dinheiro na hora: a tecla + dá dez milhões, em qualquer tela do jogo
  on(window, 'keydown', (e) => {
    if ((e.key !== '+' && e.code !== 'NumpadAdd') || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input, select, textarea')) return;
    ganhar(10000000, 'Dinheiro extra'); if (cel.aberto) cel.pinta(true); else if (mode === 'menu') showMenu(); else big('+ ' + reais(10000000), 1.2, 'small');
    audio.start(); [784, 988, 1319].forEach((f, i) => audio.tone({ freq: f, dur: 0.16, delay: i * 0.07, gain: 0.14 }));
  });
  // Placas de "vende-se" na frente das casas
  const placas = CASAS.map((c) => {
    const q = world.lugares.casas[c.id], a = ANG[c.id][0], s = Math.sin(a), k = Math.cos(a), g = new THREE.Group(), cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; const x = cv.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 512, 320); x.fillStyle = '#0a55c9'; x.fillRect(0, 0, 512, 176); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = "850 84px 'Archivo Variable'"; x.fillText('VENDE-SE', 256, 116); x.fillStyle = '#14202b'; x.font = "800 66px 'Archivo Variable'"; x.fillText(reais(c.preco), 256, 250); x.font = "600 30px 'Archivo Variable'"; x.fillText('Maré Imóveis', 256, 296);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const mad = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }), lisa = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.55 }), peca = (geo, m, X, Y, Z) => { const o = new THREE.Mesh(geo, m); o.position.set(X, Y, Z); o.castShadow = o.receiveShadow = true; g.add(o); };
    peca(new THREE.BoxGeometry(0.07, 1.9, 0.07), mad, -0.68, 0.95, 0); peca(new THREE.BoxGeometry(0.07, 1.9, 0.07), mad, 0.68, 0.95, 0); peca(new THREE.BoxGeometry(1.5, 0.95, 0.05), [mad, mad, mad, mad, lisa, lisa], 0, 1.42, 0.03);
    const [L, P] = ['kitnet', 'cobertura'].includes(c.id) ? [3.3, 5.4] : [-5, 2.2], X = q.rua.x - s * P + k * L, Z = q.rua.z - k * P - s * L; // casa com muro: na calçada, do lado do portão
    g.position.set(X, world.ground(X, Z), Z); g.rotation.y = a; scene.add(g); return [c.id, g];
  });
  const vende = () => { for (const [id, g] of placas) g.visible = !save.casas.includes(id); ui.grana.textContent = reais(save.grana); };
  aoMudar(vende); vende(); let salva = 0;

  world.update(0, body.pos); await shell.aquecer(scene, camera);
  showMenu();
  shell.run((real) => {
    // Câmera lenta: o tempo desacelera macio enquanto a tecla está apertada
    const quer = mode === 'drive' && !cel.aberto && (input.down('KeyX') || toque.lento || controle()?.buttons[4]?.pressed);
    if (quer && lento > 0.98) audio.tone({ freq: 420, to: 90, dur: 0.7, type: 'sine', gain: 0.16 }); if (!quer && lento < 0.4 && !voltou) { voltou = true; audio.tone({ freq: 90, to: 380, dur: 0.45, type: 'sine', gain: 0.12 }); } if (quer) voltou = false;
    lento = damp(lento, quer ? 0.24 : 1, quer ? 6 : 4, real); if (!quer && lento > 0.995) lento = 1;
    const dt = real * lento, t = (relogio += dt); post.look.vignette = 0.32 + (1 - lento) * 0.42;
    let throttle = 0; if (filaFotos.length && cel.aberto && ++qFoto % 2) revelar(t); if (mode === 'drive' && (salva += dt) > 20) { salva = 0; lembrar(); }
    if (input.pressed('KeyT') && (mode === 'drive' || cel.aberto)) cel.aberto ? cel.fecha() : cel.abre();
    if (input.pressed('Escape') && cel.aberto) cel.volta();
    else if (mode === 'drive' && input.pressed('Escape', 'KeyP')) showPause();
    if (mode === 'drive' && input.pressed('KeyF') && !cel.aberto) trocaPe();
    if (mode === 'drive' && !cel.aberto && input.pressed('KeyC')) trocaCam(); ape.primeira(aPe && cam === 2 && mode !== 'estilo');
    if (mode === 'drive' && aPe) {
      const usa = !cel.aberto, eixo = (a, b) => (usa ? (input.down(...a) ? 1 : 0) - (input.down(...b) ? 1 : 0) : 0), gp = controle();
      let x = eixo(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + toque.x, z = eixo(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) + toque.z, dx = input.locked || input.freeLook || olha ? input.dx : 0, dy = dx || input.locked || input.freeLook || olha ? input.dy : 0;
      if (gp && usa) { const zona = (v) => (Math.abs(v) > 0.15 ? v : 0); x -= zona(gp.axes[0]); z -= zona(gp.axes[1]); dx += zona(gp.axes[2] || 0) * 900 * dt; dy += zona(gp.axes[3] || 0) * 700 * dt; }
      ape.update(dt, { x: clamp(x, -1, 1), z: clamp(z, -1, 1), correr: input.down('ShiftLeft', 'ShiftRight') || toque.correr || gp?.buttons[10]?.pressed, pular: usa && (input.pressed('Space') || toque.pular || gp?.buttons[0]?.pressed), dx: usa ? dx : 0, dy: usa ? dy : 0, fone: cel.aberto });
      toque.pular = false; if (ape.passada > (ape.v > 3 ? 1.35 : 0.75) && ape.chao) { ape.passada = 0; const areia = world.surface(ape.pos.x, ape.pos.z) !== 'road'; audio.burst({ freq: areia ? 500 : 900, type: 'bandpass', q: 1.2, gain: ape.v > 3 ? 0.13 : 0.06, dur: areia ? 0.09 : 0.05 }); } if (ape.caiu) { audio.burst({ freq: 240, gain: 0.25 * ape.caiu, dur: 0.12 }); ape.caiu = 0; }
      acoes();
    } else if (mode === 'drive') {
      if (input.pressed('KeyR')) resetCar();
      if (input.pressed('KeyH')) for (const f of [392, 494]) audio.tone({ freq: f, dur: 0.45, type: 'square', gain: 0.1 });
      const ctl = {
        throttle: input.down('KeyW', 'ArrowUp') ? 1 : 0, brake: input.down('KeyS', 'ArrowDown') ? 1 : 0,
        steer: clamp((input.down('KeyA', 'ArrowLeft') ? 1 : 0) - (input.down('KeyD', 'ArrowRight')  ? 1 : 0) + volta, -1, 1), hand: input.down('Space'), empina: input.down('ShiftLeft', 'ShiftRight'),
      };
      const gp = controle();
      if (gp) {
        const gx = gp.axes[0], ga = Math.min(1, (Math.abs(gx) - 0.1) / 0.88); if (ga > 0) ctl.steer = -Math.sign(gx) * ga ** 1.5; // perto do meio a alavanca é mais fina
        ctl.throttle = Math.max(ctl.throttle, gp.buttons[7]?.value || 0);
        ctl.brake = Math.max(ctl.brake, gp.buttons[6]?.value || 0);
        ctl.hand ||= gp.buttons[0]?.pressed; ctl.empina ||= gp.buttons[2]?.pressed;
      }
      if (cel.aberto) Object.assign(ctl, { throttle: 0, steer: 0, hand: false, brake: body.speed > 6 ? 0.25 : body.speed > 0.6 ? 0.5 : 0 }); // mexendo no celular, o veículo vai parando
      throttle = ctl.throttle;
      if (race?.state === 'countdown') { ctl.throttle = ctl.brake = ctl.steer = 0; }
      // Passos do tamanho exato do quadro: em 60, 144 ou em câmera lenta, o carro nunca anda aos trancos
      const passos = Math.max(1, Math.ceil(dt / PASSO - 0.01)), h = dt / passos;
      for (let i = 0; i < passos; i++) { body.step(h, ctl); race?.step(h); }
      if (body.batida) { audio.burst({ freq: 170, gain: 0.16, dur: 0.07 }); body.batida = 0; }
      if (body.pos.y < -1.4) { resetCar(); big('O mar levou!', 1.2, 'small'); }
      if (body.landed) { audio.burst({ freq: 260, gain: clamp(body.landed / 22, 0.1, 0.6), dur: 0.22 }); shake = body.landed / 30; body.landed = 0; }
      if (body.impact > 0.25 && !body.wasHit) { if (dedo) navigator.vibrate?.(Math.round(20 + body.impact * 60)); if (race?.state === 'run') race.batidas++; audio.burst({ freq: 900, gain: body.impact * 0.6, dur: 0.25 }); body.wasHit = true; }
      if (body.impact < 0.1) body.wasHit = false;

      if (race) {
        for (const e of race.update(dt, t)) {
          if (e === 'beep') { audio.tone({ freq: 440, dur: 0.2, type: 'square', gain: 0.12 }); big(Math.ceil(race.clock), 0.9); }
          if (e === 'go') { audio.tone({ freq: 880, dur: 0.5, type: 'square', gain: 0.12 }); big('Vai!', 0.8); }
          if (e === 'checkpoint') { audio.tone({ freq: 660, to: 990, dur: 0.16, gain: 0.2 }); }
          if (e === 'finish') { [523, 659, 784, 1046].forEach((f, i) => audio.tone({ freq: f, dur: 0.3, delay: i * 0.12, gain: 0.2, type: 'triangle' })); showResult(); }
        }
      } else {
        acoes();
      }
      const sl = Math.abs(body.slip), v = Math.abs(body.speed); if (race?.state === 'run' && body.onGround && sl > 4 && v > 9) race.drift += v * dt;
      if (body.onGround && ((body.surface !== 'road' && v > 6 && Math.random() < 0.6) || sl > 4)) puff(body, clamp(body.surface === 'road' ? sl / 26 : 0.45, 0.1, 0.5));
      race?.rivals.forEach((r) => { if (r.body.surface !== 'road' && r.body.onGround && Math.random() < 0.18) puff(r.body, 0.35); });
    }
    if (mode === 'drive' && !race) conchas.forEach((c, i) => {
      if (c.visible && c.position.distanceTo(onde()) < (aPe ? 1.9 : 3.6)) {
        c.visible = false; shells.add(i); store.set('mare.conchas', [...shells]); ganhar(2500, `Concha ${shells.size}`);
        big(`Concha ${shells.size} de ${conchas.length}: ${reais(2500)}`, 1.6, 'small');
        [784, 1175].forEach((f, k) => audio.tone({ freq: f, dur: 0.25, delay: k * 0.09, gain: 0.2 }));
      }
    });
    if (mode !== 'pause') {
      if (piloto && body.spec.moto) { piloto.b.root.visible = !aPe && mode !== 'menu' && mode !== 'oficina' && mode !== 'estilo'; piloto.primeira(cam === 2 && !aPe); body.olhar = clamp(-giro, -1, 1) * -1; body.model.painel.mostra(body.speed, gear(Math.abs(body.speed)), clamp(rpm, 0, 1)); }
      cuidarCabine(); cabine?.update(dt, { v: body.speed, marcha: gear(Math.abs(body.speed)), giro: clamp(rpm, 0, 1), dir: body.steer }); ui.hud.classList.toggle('dentro', cam === 2 && !aPe);
      body.updateModel(aPe && !body.spec.moto ? 0.0001 : dt); const f = mode === 'estilo' ? ape.pos : onde(), visao = { x: camera.position.x, z: camera.position.z, h: Math.atan2(look.x - camera.position.x, look.z - camera.position.z) }; if (aPe) visao.h = ape.camH;
      transito.update(dt, f, { jogador: aPe ? null : body, parado: aPe ? body : null, pessoas: aPe ? [...gente.posicoes, ape.pos] : gente.posicoes, cam: visao, audio: mode === 'drive' ? audio : null });
      gente.update(dt, f, { carros: aPe ? transito.carros.filter((c) => c.vivo).map((c) => c.b) : [body, ...transito.carros.filter((c) => c.vivo).map((c) => c.b)], jogador: aPe ? ape.pos : null, cam: visao });
      if (qVaga++ % 15 === 0) garagem.passo(onde(), !!race); if (mode === 'drive') seguirRota(dt);
    }
    updateDust(mode === 'pause' ? 0 : dt);
    if (mode === 'drive') { for (const b of [aPe ? null : body, ...(race?.rivals.map((r) => r.body) || [])]) if (b) vida.risca(b, clamp((Math.abs(b.slip) - 2.6) / 6, 0, 0.62) * (hora.molhado ? 0.35 : 1)); if (hora.molhado) for (const b of [body, ...transito.carros.filter((c) => c.vivo).map((c) => c.b)]) if (b.onGround && b.surface === 'road' && Math.abs(b.speed) > 11 && Math.random() < 0.35 && b.pos.distanceTo(camera.position) < 60) puff(b, clamp(Math.abs(b.speed) / 260, 0.04, 0.16)); }
    vida.passo(t, dt, mode === 'estilo' ? ape.pos : onde(), body, hora.nome === 'noite');
    conchas.forEach((c) => (c.rotation.y = t * 1.6));
    markers.forEach((m) => (m.visible = !race && mode !== 'menu'));
    updateCamera(dt, t);
    if (import.meta.env.DEV && window.__game?.fixo) { const { P, L, f } = window.__game.fixo; camera.position.set(...P); camera.lookAt(...L); camera.fov = f; camera.updateProjectionMatrix(); post.cutBlur(); world.update(t, tmp.set(...P).lerp(look.set(...L), Math.min(1, 40 / Math.hypot(P[0] - L[0], P[2] - L[2])))); } else world.update(t, mode === 'estilo' ? ape.pos : onde());
    // Lente aberta quando o carro posa ou o tempo desacelera: ele fica nítido e a rua desfoca
    const F = post.luz.foco, posa = mode === 'menu' || mode === 'oficina' || mode === 'estilo'; F.f = snapFoco ? (posa ? 0.62 : 0) : damp(F.f, posa ? 0.62 : (1 - lento) * 0.5, 5, real); snapFoco = false;
    F.d = damp(F.d, Math.max(1.2, camera.position.distanceTo(mode === 'estilo' || aPe ? ape.pos : body.pos) - (mode === 'estilo' || aPe ? 0 : 0.9)), 9, real);
    sound(t, throttle);

    if (toast > 0 && (toast -= real) <= 0) ui.big.classList.remove('show');
    if (!ui.hud.hidden) {
      const kmh = Math.round(Math.abs(body.speed) * 3.6);
      if (ui.kmh !== kmh) ui.speed.textContent = ui.kmh = kmh;
      ui.bar.style.transform = `scaleX(${clamp(rpm, 0.04, 1).toFixed(3)})`;
      ui.race.hidden = !race; ui.hud.classList.toggle('corre', !!race);
      if (race) {
        ui.pos.textContent = race.position() + 'º';
        ui.of.textContent = 'de ' + (race.rivals.length + 1);
        ui.time.textContent = formatTime(race.time);
        ui.cp.textContent = `Portal ${Math.min(race.next + 1, race.cps.length)} de ${race.cps.length}`; const vale = `Valendo ${reais(premio(race.def.id, race.position()))}`; if (ui.vale.textContent !== vale) ui.vale.textContent = vale;
      }
      const prompt = race || !acao || cel.aberto ? '' : dica(acao.texto);
      if (ui.prompt.textContent !== prompt) ui.prompt.textContent = prompt;
      if ((mapaT += real) > 1 / 32) { mapaT = 0; drawMap(); }
    }
    if (shell.lados && !(aPe && ape.pos.distanceTo(body.pos) > 45)) espelhar(shell.lados); else if (!shell.lados) RUA.sondaK.value.x = 0;
    // Retrovisores: a rua atrás entra em imagem pequena, sem pressa: a cada 2 a 5 quadros
    const dentro = cam === 2 && !aPe && !['menu', 'oficina', 'estilo'].includes(mode) && shell.level > 0;
    for (const e of [body.model.espelhos, cabine?.esp]) if (e) { e.liga = dentro; e.base = body.model.group.matrixWorld; }
    if (dentro && !(import.meta.env.DEV && window.__cego) && ++quadroR % (shell.level > 3 ? 2 : shell.level > 1 ? 3 : 5) === 1) { body.model.group.updateMatrixWorld(); verAtras(renderer, scene, body.model.group, body.spec.moto ? 1.35 : body.spec.picape ? 1.65 : 1.15, [body.model.group, ...markers]); }
    hora.passo(t, camera, [aPe ? null : body, ...(race?.rivals.map((r) => r.body) || []), ...(race ? [] : transito.carros.filter((c) => c.vivo).map((c) => c.b))], shell.level);
    world.relva.update(camera, dentro); tapado.passo(camera); tapado.ligado = true; post.render(scene, camera, real * (0.45 + 0.55 * lento), t); tapado.ligado = false;
  });

  // Usado nos testes automáticos
  const api = { hora, garagem, ganhar, vida, espelho, mudaHora, AGORA, ape, cel, transito, gente, save, descer, entrar, showEstilo, showCasa, get aPe() { return aPe; }, get gps() { return gps; }, buildCar, CARS, world, races, beginRace, drive, showMenu, showOficina, setCar, usar, get body() { return body; }, get race() { return race; }, get mode() { return mode; }, set cam(v) { cam = v; snapCam = true; }, snap: () => (snapCam = true), shell, scene, camera };
  if (import.meta.env.DEV) window.__game = Object.assign(api, { tapado });
  const fim = () => { lembrar(); aoMudar(null); endRace(); piloto?.dispose(); cabine?.dispose(); soltarInterior(); soltarEspelhos(); soltarGente(); sonda.dispose(); world.relva.soltar(); world.bosque.soltar(); tapado.dispose(); espelho.dispose(); world.ceuPronto?.dispose(); shell.dispose(scene); desligar(); limparPintura(); soltarCarros(); soltarObra(); if (import.meta.env.DEV) delete window.__game; };
  return Object.assign(fim, { ocupado: () => mode === 'drive', pausa: showPause });
}
