import * as THREE from 'three';
import './style.css';
import { Shell } from '../../shared/shell.js';
import { store } from '../../shared/store.js';
import { bindDisplay, displaySettings } from '../../shared/opcoes.js';
import { clamp, damp, formatTime, lerp } from '../../shared/util.js';
import { CARS } from './cars.js';
import { buildCar, loadCars, soltarCarros } from './carModel.js';
import { FOCO, guardarMods, modsDe, numeros, painelOficina } from './oficina.js';
import { CarBody } from './physics.js';
import { Race, makeMarker, makeRaces } from './race.js';
import { soltarObra } from './obra.js';
import { limparPintura } from './pintura.js';
import { HALF, SIZE, World } from './world.js';

const STEP = 1 / 120;
const CAMS = ['perseguição', 'longe', 'capô'];

export async function start(root, exit) {
  await Promise.all([loadCars(), document.fonts.load("800 20px 'Archivo Variable'")]);
  const shell = new Shell(root, 'mare');
  const { renderer, camera, input, audio, hud, post } = shell;
  Object.assign(post.look, { exposure: 0.9, contrast: 1.27, saturation: 0.98, bloom: 0.055, vignette: 0.32, adapt: 0.35 });
  post.look.tint.setRGB(1.03, 1.0, 0.965); post.look.shadow.setRGB(0.002, 0.007, 0.014);
  const scene = new THREE.Scene();
  const world = new World(scene);
  world.environment(renderer);
  shell.setSun(world.sun);
  const races = makeRaces(world);
  const markers = races.map((r) => { const m = makeMarker(r, world); scene.add(m); return m; });

  let mode = 'menu'; // menu | oficina | drive | pause | result
  let foco = FOCO.pintura, orb = 0, orbDrag = null;
  let race = null, near = null, cam = 0, acc = 0, toast = 0, menuAngle = 2.4;
  let carIdx = clamp(store.get('mare.car', 0), 0, CARS.length - 1);
  const shells = new Set(store.get('mare.conchas', []));
  let body, snd = null;

  // ── Carro do jogador ──
  function setCar(i) {
    const old = body, spec = CARS[i], m = modsDe(spec);
    carIdx = i;
    const model = buildCar(spec, m.visual, { px: devicePixelRatio > 1 || innerWidth > 1500 ? 512 : 400 });
    model.detail(shell.detail);
    scene.add(model.group);
    body = new CarBody(spec, model, world);
    body.stats = numeros(spec, m);
    if (old) { body.place(old.pos.x, old.pos.z, old.heading); scene.remove(old.model.group); old.model.dispose(); }
    store.set('mare.car', i);
  }
  shell.onLevel = () => body?.model.detail(shell.detail);
  setCar(carIdx);
  const spawn = () => { const p = world.coast[(world.lugares.largada.i - 14 + world.coast.length) % world.coast.length], q = world.lugares.largada; body.place(p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z)); };
  spawn();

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
  const dust = new THREE.Points(pg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'attribute float a,s;attribute vec3 c;varying float A;varying vec3 C;void main(){A=a;C=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=s*700./-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying float A;varying vec3 C;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(C,A*smoothstep(1.,.1,d));\n#include <colorspace_fragment>\n}',
  }));
  dust.frustumCulled = false;
  scene.add(dust);
  let pi = 0;
  function puff(b, strength) {
    const i = pi = (pi + 1) % PN, s = Math.sin(b.heading), c = Math.cos(b.heading), side = Math.random() < 0.5 ? -0.75 : 0.75;
    pPos.set([b.pos.x - s * 1.3 + c * side, b.pos.y + 0.25, b.pos.z - c * 1.3 - s * side], i * 3);
    pA[i] = strength; pS[i] = 0.5;
    pC.set(b.surface === 'road' ? [0.78, 0.78, 0.78] : b.surface === 'sand' ? [0.78, 0.62, 0.38] : [0.4, 0.38, 0.22], i * 3);
    pV[i] = [(Math.random() - 0.5) * 1.5 + b.vel.x * 0.12, 0.9 + Math.random(), (Math.random() - 0.5) * 1.5 + b.vel.z * 0.12];
  }
  function updateDust(dt) {
    for (let i = 0; i < PN; i++) if (pA[i] > 0) {
      pA[i] = Math.max(0, pA[i] - dt * 0.55); pS[i] += dt * 2;
      for (let k = 0; k < 3; k++) pPos[i * 3 + k] += pV[i][k] * dt;
    }
    for (const k in pg.attributes) pg.attributes[k].needsUpdate = true;
  }

  // ── Interface ──
  hud.innerHTML = `
    <div class="m-hud">
      <div class="m-race"><div class="m-pos"><b></b><span></span></div><div class="m-time"></div><div class="m-cp"></div></div>
      <div class="m-prompt"></div>
      <div class="m-big" aria-live="polite"></div>
      <div class="m-bottom">
        <canvas class="m-map" width="360" height="360"></canvas>
        <div class="m-speed"><b>0</b><span>km/h</span><i><em></em></i></div>
      </div>
      <div class="m-touch">
        <button data-k="ArrowLeft" aria-label="Virar à esquerda">◀</button><button data-k="ArrowRight" aria-label="Virar à direita">▶</button>
        <button data-k="KeyS">Freio</button><button data-k="Space">Drift</button><button data-k="KeyW">Acelera</button>
      </div>
      <button class="m-pausebtn">Pausar</button>
    </div>
    <div class="m-menu"></div>`;
  const $ = (s) => hud.querySelector(s);
  const ui = { hud: $('.m-hud'), race: $('.m-race'), pos: $('.m-pos b'), of: $('.m-pos span'), time: $('.m-time'), cp: $('.m-cp'), prompt: $('.m-prompt'), big: $('.m-big'), speed: $('.m-speed b'), bar: $('.m-speed em'), menu: $('.m-menu'), map: $('.m-map').getContext('2d') };
  const mapImg = world.mapImage(800);
  const on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: shell.abort.signal });
  for (const b of hud.querySelectorAll('.m-touch button')) {
    on(b, 'pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); input.keys.add(b.dataset.k); });
    for (const ev of ['pointerup', 'pointercancel']) on(b, ev, () => input.keys.delete(b.dataset.k));
  }
  on($('.m-pausebtn'), 'click', () => mode === 'drive' && showPause());
  on(ui.prompt, 'click', () => (naPorta ? showOficina(drive, true) : near && beginRace(near)));

  function big(text, secs = 1, cls = '') { ui.big.textContent = text; ui.big.className = 'm-big show ' + cls; toast = secs; }
  const best = (id) => store.get('mare.tempo.' + id, null);

  function menu(html, handlers) {
    ui.menu.innerHTML = html;
    ui.menu.hidden = false;
    ui.hud.hidden = true;
    for (const el of ui.menu.querySelectorAll('[data-a]')) on(el, 'click', () => { audio.start(); audio.tone({ freq: 520, to: 700, dur: 0.07, gain: 0.12 }); handlers[el.dataset.a](el.dataset.v); });
    ui.menu.querySelector('.primary')?.focus({ preventScroll: true });
  }
  input.jogando = () => mode === 'drive';
  function drive() {
    mode = 'drive';
    shell.telaCheia();
    ui.menu.hidden = true;
    ui.hud.hidden = false;
    audio.start();
    startSound();
    document.activeElement?.blur();
  }

  // Barras de atributos: a parte clara mostra o ganho das peças
  const barras = (n, base = n) => [['Velocidade', 'top', 50, 45], ['Arrancada', 'accel', 12, 17], ['Curva', 'grip', 1, 1], ['Areia', 'offroad', 0, 1], ['Freio', 'freio', 0.4, 1.3]].map(([t, k, a, b]) => { const w = (v) => clamp((v - a) / b, 0.03, 1) * 100, o = w(base[k] ?? 1), q = w(n[k] ?? 1); return `<li><span>${t}</span><i><em style="width:${Math.max(o, q)}%" class="${q >= o ? 'mais' : 'menos'}"></em><em style="width:${Math.min(o, q)}%"></em></i></li>`; }).join('');
  function showMenu() {
    mode = 'menu';
    const c = CARS[carIdx], m = modsDe(c);
    menu(`
      <div class="m-garage">
        <h1>Maré Alta</h1>
        <div class="m-cars">${CARS.map((k, i) => `<button data-a="car" data-v="${i}" aria-pressed="${i === carIdx}">${k.name}</button>`).join('')}</div>
        <p>${c.note}</p>
        <ul class="m-stats">${barras(numeros(c, m), c.stats)}</ul>
        <div class="m-colors">${c.colors.map((k) => `<button data-a="color" data-v="${k}" style="--c:${k}" aria-label="Cor ${k}" aria-pressed="${k === m.visual.cor}"></button>`).join('')}</div>
        <button class="primary" data-a="go">Sair dirigindo</button>
        <button data-a="oficina">Abrir a oficina</button>
        <div class="m-list">${races.map((r) => `<button data-a="race" data-v="${r.id}"><b>${r.name}</b><span>${best(r.id) ? 'Recorde ' + formatTime(best(r.id)) : r.note}</span></button>`).join('')}</div>
        <button class="quiet" data-a="exit">Voltar para a biblioteca</button>
      </div>`, {
      car: (i) => { setCar(+i); showMenu(); },
      color: (k) => { m.visual.cor = k; guardarMods(c, m); body.model.setLook(m.visual); showMenu(); },
      go: drive, oficina: () => showOficina(showMenu),
      race: (id) => beginRace(races.find((r) => r.id === id)),
      exit,
    });
  }
  // O carro entra no box da oficina e, na saída, volta para onde estava (ou sai pela frente, se chegou dirigindo)
  let naPorta = false;
  function showOficina(volta = drive, chegou = false) {
    const O = world.lugares.oficina, de = chegou ? O.saida : { x: body.pos.x, z: body.pos.z, h: body.heading };
    mode = 'oficina'; naPorta = false; body.place(O.x, O.z, O.h); snapOf = true;
    orb = 0; body.vel.set(0, 0, 0); body.speed = body.slip = 0;
    ui.hud.hidden = true;
    const spec = CARS[carIdx];
    painelOficina({
      el: ui.menu, on, spec, barras,
      foco: (k) => { foco = FOCO[k]; orb = 0; },
      mudou: (m, k) => { if (!k || !(k in m.perf)) body.model.setLook(m.visual); body.stats = numeros(spec, m); if (k === 'altura') body.heaveV -= 0.25; },
      som: (peca) => { audio.start(); if (peca) { audio.burst({ freq: 2600, gain: 0.25, dur: 0.12 }); audio.tone({ freq: 180, to: 90, dur: 0.16, gain: 0.25, type: 'square' }); } else audio.tone({ freq: 520, to: 700, dur: 0.07, gain: 0.1 }); },
      sair: () => { body.place(de.x, de.z, de.h); snapCam = true; volta(); },
    });
  }
  function showPause() {
    mode = 'pause';
    menu(`<div class="m-card"><h2>Pausado</h2>
      <button class="primary" data-a="go">Continuar</button>
      ${race ? '<button data-a="again">Recomeçar corrida</button><button data-a="quit">Abandonar corrida</button>' : ''}
      <button data-a="oficina">Oficina</button><button data-a="garage">Trocar de carro</button>
      <label>Volume<input name="vol" type="range" min="0" max="1" step="0.05" value="${audio.volume}"></label>${displaySettings()}
      <dl><dt>W A S D ou setas</dt><dd>dirigir</dd><dt>Espaço</dt><dd>freio de mão (drift)</dd><dt>C</dt><dd>câmera</dd><dt>R</dt><dd>voltar para a pista</dd><dt>H</dt><dd>buzina</dd></dl>
      <button class="quiet" data-a="exit">Voltar para a biblioteca</button></div>`, {
      go: drive, again: () => beginRace(race.def), quit: () => { endRace(); drive(); }, garage: () => { endRace(); showMenu(); }, oficina: () => { endRace(); showOficina(); }, exit,
    });
    on(ui.menu.querySelector('[name=vol]'), 'input', (e) => audio.setVolume(+e.target.value));
    bindDisplay(ui.menu, on);
  }
  function showResult() {
    mode = 'result';
    const def = race.def, old = best(def.id), rec = !old || race.finalTime < old;
    if (rec) store.set('mare.tempo.' + def.id, race.finalTime);
    const rows = [...race.results].sort((a, b) => a.time - b.time);
    const rest = race.rivals.filter((r) => !r.done).sort((a, b) => b.d - a.d);
    menu(`<div class="m-card"><h2>${race.place}º lugar</h2><p>${def.name} em ${formatTime(race.finalTime)}${rec ? '. Novo recorde!' : `. Recorde: ${formatTime(old)}`}</p>
      <ol>${rows.map((r) => `<li class="${r.me ? 'me' : ''}"><span>${r.name}</span><b>${formatTime(r.time)}</b></li>`).join('')}${rest.map((r) => `<li><span>${r.name}</span><b>na pista</b></li>`).join('')}</ol>
      <button class="primary" data-a="again">Correr de novo</button><button data-a="free">Passear pela cidade</button><button data-a="garage">Garagem</button></div>`, {
      again: () => beginRace(def), free: () => { endRace(); drive(); }, garage: () => { endRace(); showMenu(); },
    });
  }
  function endRace() { race?.dispose(); race = null; }
  function beginRace(def) {
    endRace();
    race = new Race(def, scene, world, body);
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
  function gear(v) { const ratios = [0, 12, 22, 33, 45, 58]; let g = 1; while (g < 6 && v > ratios[g]) g++; return g; }
  function sound(t, throttle) {
    if (!snd) return;
    const live = mode === 'drive', now = audio.ctx.currentTime, v = Math.abs(body.speed), g = gear(v);
    const lo = [0, 0, 9, 18, 28, 39, 51][g], hi = [0, 12, 22, 33, 45, 58, 74][g];
    rpm = lerp(rpm, g === 1 ? 0.12 + (v / 12) * 0.85 : 0.35 + ((v - lo) / (hi - lo)) * 0.6, 0.2);
    const fr = 34 + rpm * 118;
    snd.o1.frequency.setTargetAtTime(fr, now, 0.03);
    snd.o2.frequency.setTargetAtTime(fr * 0.502, now, 0.03);
    snd.f.frequency.setTargetAtTime(260 + rpm * 900 + throttle * 700, now, 0.05);
    snd.g.gain.setTargetAtTime(live ? 0.07 + throttle * 0.07 : 0, now, 0.06);
    const sl = body.onGround && live ? clamp((Math.abs(body.slip) - 2.5) / 9, 0, 1) : 0;
    snd.skid.gain.setTargetAtTime(sl * (body.surface === 'road' ? 0.28 : 0.12), now, 0.05);
    snd.skid.freq.setTargetAtTime(body.surface === 'road' ? 1500 : 500, now, 0.05);
    snd.wind.gain.setTargetAtTime(live ? clamp(v / 70, 0, 1) ** 2 * 0.22 : 0, now, 0.1);
    const shore = clamp(1 - body.pos.y / 14, 0.15, 1);
    snd.sea.gain.setTargetAtTime(shore * (0.1 + 0.06 * Math.sin(t * 0.7)), now, 0.3);
  }

  // ── Câmera ──
  const camPos = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
  let camH = 0, snapCam = true, snapOf = false, shake = 0;
  on(shell.el, 'pointerdown', (e) => { if ((mode === 'oficina' || mode === 'menu') && e.target === renderer.domElement) orbDrag = e.clientX; });
  on(window, 'pointermove', (e) => { if (orbDrag === null) return; const d = (e.clientX - orbDrag) * 0.008; orbDrag = e.clientX; if (mode === 'oficina') orb -= d; else menuAngle -= d; });
  on(window, 'pointerup', () => (orbDrag = null));
  function updateCamera(dt, t) {
    const v = Math.abs(body.speed);
    if (mode === 'oficina') { // câmera gira até a peça escolhida; dá para arrastar
      const [a0, r0, h0, z0] = foco, portrait = camera.aspect < 0.9, k = snapOf ? 1 : 1 - Math.exp(-3.2 * dt), a = body.heading + a0 + orb, r = r0 * (portrait ? 1.45 : 1.12), sn = Math.sin(body.heading), cs = Math.cos(body.heading);
      tmp.set(body.pos.x + sn * z0 + Math.sin(a) * r, body.pos.y + h0, body.pos.z + cs * z0 + Math.cos(a) * r); tmp.y = Math.max(tmp.y, world.ground(tmp.x, tmp.z) + 0.45);
      camera.position.lerp(tmp, k);
      const o = portrait ? 0 : -r * 0.25; tmp.set(body.pos.x + sn * z0 + Math.cos(a) * o, body.pos.y + (portrait ? 0.62 - r * 0.24 : 0.62), body.pos.z + cs * z0 - Math.sin(a) * o); look.lerp(tmp, k);
      camera.lookAt(look); camera.fov = damp(camera.fov, 40, 4, dt); camera.updateProjectionMatrix(); snapCam = true; snapOf = false;
      return;
    }
    snapOf = false;
    if (mode === 'menu') {
      if (orbDrag === null) menuAngle += dt * 0.16;
      const a = body.heading + menuAngle, portrait = camera.aspect < 0.9, r = portrait ? 8.5 : 6.4;
      camera.position.set(body.pos.x + Math.sin(a) * r, body.pos.y + 1.75, body.pos.z + Math.cos(a) * r);
      camera.position.y = Math.max(camera.position.y, world.ground(camera.position.x, camera.position.z) + 0.7);
      // Desloca o olhar para o carro ficar ao lado do painel
      const o = portrait ? 0 : -1.9;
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
    if (snapCam) post.cutBlur();
    if (cam === 2) {
      tmp.set(0, 1.22, 0.72).applyQuaternion(body.model.group.quaternion);
      camera.position.copy(body.model.group.position).add(tmp);
      tmp.set(0, 0.85, 14).applyQuaternion(body.model.group.quaternion);
      camera.lookAt(look.copy(body.model.group.position).add(tmp));
    } else {
      const back = (cam ? 9.5 : 5.9) + v * 0.018, up = cam ? 3.6 : 2.15;
      camPos.set(body.pos.x - Math.sin(camH) * back, 0, body.pos.z - Math.cos(camH) * back);
      const wantY = Math.max(body.pos.y + up, world.ground(camPos.x, camPos.z) + 1);
      camPos.y = snapCam ? wantY : damp(camera.position.y, wantY, 9, dt);
      camera.position.copy(camPos);
      camera.lookAt(look.set(body.pos.x + Math.sin(camH) * 3.5, body.pos.y + 1.05, body.pos.z + Math.cos(camH) * 3.5));
    }
    shake = Math.max(shake * Math.exp(-7 * dt), body.impact * 0.5, body.surface !== 'road' && body.onGround ? v * 0.0009 : 0);
    camera.position.x += Math.sin(t * 61) * shake * 0.18;
    camera.position.y += Math.sin(t * 73) * shake * 0.18;
    camera.fov = damp(camera.fov, 60 + Math.min(v, 70) * 0.32, 5, dt);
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
    x.rotate(Math.PI + camH);
    x.scale(zoom * 0.45, zoom * 0.45);
    x.translate(-body.pos.x, -body.pos.z);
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
      conchas.forEach((c) => c.visible && dot(c.position.x, c.position.z, 7, '#ffb3a0'));
    }
    x.translate(body.pos.x, body.pos.z);
    x.rotate(-body.heading);
    x.beginPath(); x.moveTo(0, 26); x.lineTo(16, -16); x.lineTo(0, -7); x.lineTo(-16, -16); x.closePath();
    x.fillStyle = '#fff'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#17323a'; x.stroke();
    x.restore();
  }

  function resetCar() {
    if (race) {
      const r = race.def.route, p = r.at(race.playerD);
      body.place(p.x, p.z, r.heading(race.playerD));
    } else {
      let bi = 0, bd = 1e9, road = world.coast;
      for (const l of [world.coast, world.serra]) l.forEach((p, i) => { const d = (p.x - body.pos.x) ** 2 + (p.z - body.pos.z) ** 2; if (d < bd) { bd = d; bi = i; road = l; } });
      const p = road[bi], q = road[(bi + 1) % road.length];
      body.place(p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z));
    }
    snapCam = true;
  }

  showMenu();
  shell.run((dt, t) => {
    let throttle = 0;
    if (mode === 'drive') {
      if (input.pressed('Escape', 'KeyP')) showPause();
      if (input.pressed('KeyC')) { cam = (cam + 1) % 3; snapCam = true; big('Câmera: ' + CAMS[cam], 0.8, 'small'); }
      if (input.pressed('KeyR')) resetCar();
      if (input.pressed('KeyH')) for (const f of [392, 494]) audio.tone({ freq: f, dur: 0.45, type: 'square', gain: 0.1 });
      const ctl = {
        throttle: input.down('KeyW', 'ArrowUp') ? 1 : 0, brake: input.down('KeyS', 'ArrowDown') ? 1 : 0,
        steer: (input.down('KeyA', 'ArrowLeft') ? 1 : 0) - (input.down('KeyD', 'ArrowRight') ? 1 : 0), hand: input.down('Space'),
      };
      const gp = [...(navigator.getGamepads?.() || [])].find(Boolean);
      if (gp) {
        if (Math.abs(gp.axes[0]) > 0.12) ctl.steer = -gp.axes[0];
        ctl.throttle = Math.max(ctl.throttle, gp.buttons[7]?.value || 0);
        ctl.brake = Math.max(ctl.brake, gp.buttons[6]?.value || 0);
        ctl.hand ||= gp.buttons[0]?.pressed;
      }
      throttle = ctl.throttle;
      if (race?.state === 'countdown') { ctl.throttle = ctl.brake = ctl.steer = 0; }
      acc += dt;
      while (acc >= STEP) {
        body.step(STEP, ctl);
        race?.step(STEP);
        acc -= STEP;
      }
      if (body.pos.y < -1.4) { resetCar(); big('O mar levou!', 1.2, 'small'); }
      if (body.landed) { audio.burst({ freq: 260, gain: clamp(body.landed / 22, 0.1, 0.6), dur: 0.22 }); shake = body.landed / 30; body.landed = 0; }
      if (body.impact > 0.25 && !body.wasHit) { audio.burst({ freq: 900, gain: body.impact * 0.6, dur: 0.25 }); body.wasHit = true; }
      if (body.impact < 0.1) body.wasHit = false;

      if (race) {
        for (const e of race.update(dt, t)) {
          if (e === 'beep') { audio.tone({ freq: 440, dur: 0.2, type: 'square', gain: 0.12 }); big(Math.ceil(race.clock), 0.9); }
          if (e === 'go') { audio.tone({ freq: 880, dur: 0.5, type: 'square', gain: 0.12 }); big('Vai!', 0.8); }
          if (e === 'checkpoint') { audio.tone({ freq: 660, to: 990, dur: 0.16, gain: 0.2 }); }
          if (e === 'finish') { [523, 659, 784, 1046].forEach((f, i) => audio.tone({ freq: f, dur: 0.3, delay: i * 0.12, gain: 0.2, type: 'triangle' })); showResult(); }
        }
      } else {
        near = races.find((r, i) => Math.hypot(markers[i].position.x - body.pos.x, markers[i].position.z - body.pos.z) < 9) || null;
        const O = world.lugares.oficina; naPorta = !near && Math.abs(body.speed) < 14 && Math.min(Math.hypot(O.x - body.pos.x, O.z - body.pos.z), Math.hypot(O.entrada.x - body.pos.x, O.entrada.z - body.pos.z)) < 10;
        if (near && input.pressed('Enter', 'KeyE')) beginRace(near); else if (naPorta && input.pressed('Enter', 'KeyE')) showOficina(drive, true);
        conchas.forEach((c, i) => {
          if (c.visible && c.position.distanceTo(body.pos) < 3.6) {
            c.visible = false; shells.add(i); store.set('mare.conchas', [...shells]);
            big(`Concha ${shells.size} de ${conchas.length}`, 1.4, 'small');
            [784, 1175].forEach((f, k) => audio.tone({ freq: f, dur: 0.25, delay: k * 0.09, gain: 0.2 }));
          }
        });
      }
      const sl = Math.abs(body.slip), v = Math.abs(body.speed);
      if (body.onGround && ((body.surface !== 'road' && v > 6 && Math.random() < 0.6) || sl > 4)) puff(body, clamp(body.surface === 'road' ? sl / 26 : 0.45, 0.1, 0.5));
      race?.rivals.forEach((r) => { if (r.body.surface !== 'road' && r.body.onGround && Math.random() < 0.18) puff(r.body, 0.35); });
    }
    if (mode !== 'pause') body.updateModel(dt);
    updateDust(mode === 'pause' ? 0 : dt);
    conchas.forEach((c) => (c.rotation.y = t * 1.6));
    markers.forEach((m) => (m.visible = !race && mode !== 'menu'));
    updateCamera(dt, t);
    if (import.meta.env.DEV && window.__game?.fixo) { const { P, L, f } = window.__game.fixo; camera.position.set(...P); camera.lookAt(...L); camera.fov = f; camera.updateProjectionMatrix(); post.cutBlur(); world.update(t, tmp.set(...P).lerp(look.set(...L), Math.min(1, 40 / Math.hypot(P[0] - L[0], P[2] - L[2])))); } else world.update(t, body.pos);
    sound(t, throttle);

    if (toast > 0 && (toast -= dt) <= 0) ui.big.classList.remove('show');
    if (!ui.hud.hidden) {
      const kmh = Math.round(Math.abs(body.speed) * 3.6);
      ui.speed.textContent = kmh;
      ui.bar.style.width = clamp(rpm, 0.04, 1) * 100 + '%';
      ui.race.hidden = !race;
      if (race) {
        ui.pos.textContent = race.position() + 'º';
        ui.of.textContent = 'de ' + (race.rivals.length + 1);
        ui.time.textContent = formatTime(race.time);
        ui.cp.textContent = `Portal ${Math.min(race.next + 1, race.cps.length)} de ${race.cps.length}`;
      }
      const prompt = race ? '' : near ? `${near.name}: aperte Enter para largar` : naPorta ? 'Oficina Maré Alta: aperte Enter para entrar' : '';
      if (ui.prompt.textContent !== prompt) ui.prompt.textContent = prompt;
      drawMap();
    }
    post.render(scene, camera, dt, t);
  });

  // Usado nos testes automáticos
  const api = { buildCar, CARS, world, races, beginRace, drive, showMenu, showOficina, setCar, get body() { return body; }, get race() { return race; }, get mode() { return mode; }, set cam(v) { cam = v; snapCam = true; }, snap: () => (snapCam = true), shell, scene, camera };
  if (import.meta.env.DEV) window.__game = api;
  const fim = () => { endRace(); shell.dispose(scene); limparPintura(); soltarCarros(); soltarObra(); if (import.meta.env.DEV) delete window.__game; };
  return Object.assign(fim, { ocupado: () => mode === 'drive', pausa: showPause });
}
