import * as THREE from 'three';
import './style.css';
import { Shell } from '../../shared/shell.js';
import { store } from '../../shared/store.js';
import { canvasTexture } from '../../shared/textures.js';
import { clamp, damp } from '../../shared/util.js';
import { LEVELS } from './bot.js';
import { TEAM_COLOR } from './fighter.js';
import { Game, RULES } from './game.js';
import { CELL, COLS, D2, PortMap, ROWS, W2 } from './map.js';
import { MUZZLE, armsMesh, gunMesh } from './models.js';
import { GEAR, WEAPONS } from './weapons.js';

const STEP = 1 / 128;
const TEAM = { mare: 'Maré', brasa: 'Brasa' };

export function start(root, exit) {
  const shell = new Shell(root, 'rodada');
  const { renderer, camera, input, audio, hud } = shell;
  const on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: shell.abort.signal });
  const scene = new THREE.Scene(), map = new PortMap(scene);
  camera.near = 0.05; camera.far = 900; camera.rotation.order = 'YXZ';

  let game = null, mode = 'menu', acc = 0, buyOpen = false, level = store.get('rodada.nivel', 'normal'), sens = store.get('rodada.sens', 1);
  let scoreHold = false, spect = 0, eyeY = 1.64, bob = 0, hitT = 0, msgT = 0, beep = 0, kickBack = 0, swayX = 0, swayY = 0, drop = 0, flashT = 0, hurtDirs = [];

  // ── Arma em primeira pessoa: cena própria, para nunca atravessar paredes ──
  const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(54, 1, 0.01, 10), vm = new THREE.Group();
  vmScene.add(vm, new THREE.HemisphereLight(0xd3e6f0, 0xb8936a, 2.1));
  const vl = new THREE.DirectionalLight(0xffdfb0, 2.6); vl.position.set(1.5, 2, 1); vmScene.add(vl);
  const flashTex = canvasTexture(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 62); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.25, '#ffd277'); g.addColorStop(0.6, 'rgba(255,130,40,.35)'); g.addColorStop(1, 'rgba(255,90,0,0)');
    x.fillStyle = g; x.translate(64, 64);
    for (let i = 0; i < 7; i++) { x.rotate(0.9); x.beginPath(); x.ellipse(0, 0, 62, 13, 0, 0, 7); x.fill(); }
  }, false);
  const flashMat = new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  const flash = new THREE.Sprite(flashMat); flash.visible = false;
  let vmId = null;
  function setViewmodel(id) {
    if (vmId === id) return;
    vmId = id;
    vm.clear();
    vm.add(gunMesh(id), armsMesh(TEAM_COLOR.mare, id), flash);
    flash.position.set(0, 0.055, MUZZLE[id] - 0.04);
  }
  shell.onResize = (w, h) => { vmCam.aspect = w / h; vmCam.updateProjectionMatrix(); };
  shell.resize();

  // ── Efeitos ──
  const fx = [];
  const addFx = (obj, life, update) => { scene.add(obj); fx.push({ obj, life, max: life, update }); };
  const puffTex = canvasTexture(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.5, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }, false);
  function puff(p, color, size, life, rise = 0.6, op = 0.7) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color, transparent: true, depthWrite: false, opacity: op }));
    s.position.copy(p);
    const vx = (Math.random() - 0.5) * rise, vz = (Math.random() - 0.5) * rise;
    addFx(s, life, (k, dt) => { s.scale.setScalar(size * (0.35 + (1 - k) * 1.1)); s.material.opacity = k * op; s.position.x += vx * dt; s.position.y += rise * dt; s.position.z += vz * dt; });
  }
  const tracerGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 5).rotateX(Math.PI / 2);
  function tracer(a, b) {
    const l = a.distanceTo(b);
    if (l < 3) return;
    const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.7, toneMapped: false }));
    const len = Math.min(5, l * 0.5), dir = b.clone().sub(a).normalize();
    m.scale.z = len; m.lookAt(dir);
    addFx(m, 0.09, (k) => m.position.copy(a).addScaledVector(dir, len / 2 + (l - len) * (1 - k)));
  }
  const holes = [], holeGeo = new THREE.CircleGeometry(0.035, 10), holeMat = new THREE.MeshBasicMaterial({ color: 0x1c1815, polygonOffset: true, polygonOffsetFactor: -4, transparent: true, opacity: 0.8 });
  function hole(p, n) {
    const m = holes.length < 120 ? new THREE.Mesh(holeGeo, holeMat) : holes.shift(), v = new THREE.Vector3().setComponent(n[0], n[1]);
    holes.push(m); scene.add(m);
    m.position.copy(p).addScaledVector(v, 0.006);
    m.lookAt(p.clone().add(v));
  }
  const nadeMeshes = new Map(), nadeGeo = new THREE.SphereGeometry(0.06, 12, 8), nadeMat = { granada: new THREE.MeshStandardMaterial({ color: 0x55663c }), fumaca: new THREE.MeshStandardMaterial({ color: 0x9aa7ad }) };

  // ── Som no espaço ──
  const tmp = new THREE.Vector3();
  function at(p, range = 60) {
    tmp.copy(p).sub(camera.position);
    const l = tmp.length(), side = l > 0.5 ? (tmp.x * Math.cos(camera.rotation.y) - tmp.z * Math.sin(camera.rotation.y)) / l : 0;
    return { gain: Math.max(0, 1 - l / range) ** 2, pan: clamp(side * 0.8, -1, 1), far: l };
  }
  function gunSound(f) {
    const w = f.weapon, s = f === viewed() ? { gain: 0.8, pan: 0, far: 0 } : at(f.pos, 95);
    if (w.melee) return audio.burst({ freq: 2600, type: 'bandpass', gain: 0.25 * s.gain, dur: 0.12, pan: s.pan });
    const heavy = clamp((2000 - w.sound) / 1300, 0, 1);
    audio.burst({ freq: w.sound * 2.2 / (1 + s.far / 30), gain: 0.75 * s.gain, dur: 0.1 + heavy * 0.1, pan: s.pan });
    audio.tone({ freq: 190 - heavy * 70, to: 42, dur: 0.13 + heavy * 0.08, gain: 0.7 * s.gain, pan: s.pan });
    audio.burst({ freq: 700, gain: 0.16 * s.gain, dur: 0.45 + heavy * 0.4, pan: s.pan, delay: 0.03 });
  }

  // ── Interface ──
  hud.innerHTML = `
    <div class="u-hud" hidden>
      <div class="u-hurt"></div><div class="u-dirs"></div>
      <div class="u-scope" hidden></div>
      <div class="u-cross"><i></i><i></i><i></i><i></i></div>
      <div class="u-hit"></div>
      <div class="u-top"><div class="mare"><b></b><span></span></div><div class="u-clock"></div><div class="brasa"><b></b><span></span></div></div>
      <canvas class="u-radar" width="320" height="320"></canvas>
      <div class="u-feed"></div>
      <div class="u-msg" aria-live="polite"><b></b><span></span></div>
      <div class="u-use" hidden><span></span><i><em></em></i></div>
      <div class="u-hint"></div>
      <div class="u-left"><div class="u-hp"><b></b><span>vida</span></div><div class="u-ar"><b></b><span>colete</span></div></div>
      <div class="u-money"></div>
      <div class="u-right"><div class="u-ammo"><b></b><span></span></div><div class="u-gun"></div><div class="u-slots"></div></div>
    </div>
    <div class="u-buy" hidden></div><div class="u-score" hidden></div><div class="u-menu"></div>`;
  const $ = (s) => hud.querySelector(s);
  const ui = Object.fromEntries(['hud', 'hurt', 'dirs', 'scope', 'cross', 'hit', 'clock', 'feed', 'msg', 'use', 'hint', 'money', 'gun', 'slots', 'buy', 'score', 'menu'].map((k) => [k, $('.u-' + k)]));
  const radar = $('.u-radar').getContext('2d'), radarImg = map.radar(8);
  const text = (el, v) => { if (el.textContent !== String(v)) el.textContent = v; };
  const crossBars = [...ui.cross.children];

  function say(title, sub = '', secs = 2.4) { ui.msg.children[0].textContent = title; ui.msg.children[1].textContent = sub; ui.msg.classList.add('show'); msgT = secs; }
  const viewed = () => {
    if (!game) return null;
    if (game.player.alive) return game.player;
    const l = game.fighters.filter((f) => f.alive && f.team === 'mare');
    return l.length ? l[spect % l.length] : game.player;
  };

  function emit(type, ...a) {
    const p = game?.player;
    if (type === 'shot') {
      const [f, end, normal] = a, w = f.weapon, own = f === viewed();
      gunSound(f);
      if (own) { kickBack = Math.min(1.4, kickBack + (w.scope ? 1.3 : 0.55 + w.kick * 14)); flashT = w.melee ? 0 : 0.045; flash.material.rotation = Math.random() * 6; flash.scale.setScalar(0.17 + Math.random() * 0.1); }
      if (!w.melee) {
        const from = f.eye(new THREE.Vector3());
        tmp.set(Math.cos(f.yaw) * 0.12 - Math.sin(f.yaw) * 0.7, -0.14, -Math.sin(f.yaw) * 0.12 - Math.cos(f.yaw) * 0.7);
        from.add(tmp);
        tracer(from, end);
        if (!own) { const s = new THREE.Sprite(flashMat); s.position.copy(from); s.scale.setScalar(0.5); addFx(s, 0.05, () => {}); }
        if (normal) { hole(end, normal); puff(end, 0xd9c7a8, 0.35, 0.4); if (Math.random() < 0.3) audio.burst({ freq: 3000, type: 'bandpass', gain: 0.12 * at(end, 25).gain, pan: at(end).pan, dur: 0.06 }); }
      }
    }
    if (type === 'hurt') {
      const [t, by, part, dmg] = a;
      puff(t.eye(new THREE.Vector3()).setY(t.pos.y + (part === 'head' ? 1.6 : part === 'legs' ? 0.6 : 1.2)), 0xf3e3c8, 0.4, 0.3);
      if (by === p && t !== p) { hitT = 0.16; ui.hit.className = 'u-hit ' + (part === 'head' ? 'head' : ''); audio.tone({ freq: part === 'head' ? 1900 : 900, to: part === 'head' ? 1500 : 600, dur: 0.07, gain: 0.22, type: 'triangle' }); }
      if (t === p) {
        ui.hurt.style.opacity = clamp(0.35 + dmg / 90, 0, 1);
        audio.burst({ freq: 420, gain: 0.5, dur: 0.12 });
        if (by !== p) { const el = document.createElement('i'); ui.dirs.append(el); hurtDirs.push({ el, by, t: 1.1 }); }
      }
    }
    if (type === 'kill') {
      const [by, t, how, head] = a, li = document.createElement('div');
      li.className = by === p || t === p ? 'me' : '';
      for (const [c, s] of [[by.team, by.name], ['how', how + (head ? ' na cabeça' : '')], [t.team, t.name]]) { const e = document.createElement('span'); e.className = c; e.textContent = s; li.append(e); }
      ui.feed.append(li);
      setTimeout(() => li.remove(), 5500);
      if (by === p && t !== p) audio.tone({ freq: 620, to: 1240, dur: 0.16, gain: 0.18 });
      if (t === p) { say('Você caiu', 'Clique para trocar de companheiro'); toggleBuy(false); }
    }
    if (type === 'reload') { const s = a[0] === p ? { gain: 0.5, pan: 0 } : at(a[0].pos, 16), T = a[0].weapon.reload; for (const [k, f] of [[0.15, 1500], [0.6, 1100], [0.88, 2100]]) audio.burst({ freq: f, type: 'bandpass', q: 3, gain: s.gain, pan: s.pan, dur: 0.05, delay: T * k }); }
    if (type === 'equip') { drop = 1; audio.burst({ freq: 1700, type: 'bandpass', q: 2, gain: 0.25, dur: 0.05 }); }
    if (type === 'dry') audio.burst({ freq: 3200, type: 'bandpass', q: 4, gain: 0.3, dur: 0.03 });
    if (type === 'throw') audio.burst({ freq: 1200, type: 'bandpass', gain: 0.25 * at(a[0].pos, 20).gain, dur: 0.15 });
    if (type === 'bounce') audio.tone({ freq: 1300, to: 800, dur: 0.05, gain: 0.25 * at(a[0].pos, 25).gain, type: 'triangle' });
    if (type === 'boom') {
      const s = at(a[0], 110);
      audio.burst({ freq: 900, gain: 1.2 * s.gain, dur: 0.8, pan: s.pan }); audio.tone({ freq: 110, to: 26, dur: 0.6, gain: 1.1 * s.gain });
      for (let i = 0; i < 16; i++) puff(tmp.copy(a[0]).add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.6, (Math.random() - 0.5) * 2)), i < 5 ? 0xffb057 : 0x6f675e, 2.4, 0.5 + Math.random() * 0.9, 1.6);
    }
    if (type === 'smoke') {
      const sm = a[0], s = at(sm.pos, 45);
      audio.burst({ freq: 2400, gain: 0.5 * s.gain, dur: 1.8, pan: s.pan });
      for (let i = 0; i < 34; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: i % 2 ? 0xd9dcdb : 0xc4c9c9, transparent: true, depthWrite: false }));
        const A = Math.random() * 6.283, R = Math.sqrt(Math.random()) * 2.5, y = Math.random() * 2.6 - 1, r0 = Math.random() * 6;
        addFx(sp, 16, (k, dt, age) => { const g = 1 - Math.exp(-age * 2.2); sp.position.set(sm.pos.x + Math.cos(A + age * 0.03) * R * g, sm.pos.y + y * g, sm.pos.z + Math.sin(A + age * 0.03) * R * g); sp.scale.setScalar(0.6 + 3.4 * g); sp.material.rotation = r0 + age * 0.05; sp.material.opacity = 0.96 * clamp((16 - age) / 2.5, 0, 1); });
      }
    }
    if (type === 'round') {
      for (const h of holes) scene.remove(h);
      holes.length = 0; spect = 0; drop = 1;
      for (const f of [...fx]) if (f.max > 10) f.life = 0;
      const atk = game.attack === 'mare';
      say(`Rodada ${game.round}`, atk ? 'Ataque: invada o terminal A ou B' : 'Defesa: proteja os terminais');
      if (mode === 'play') toggleBuy(true);
    }
    if (type === 'live') { toggleBuy(false); audio.tone({ freq: 520, to: 780, dur: 0.25, gain: 0.2, type: 'triangle' }); }
    if (type === 'use') audio.tone({ freq: 880, to: 1200, dur: 0.12, gain: 0.25 * at(a[0].pos, 30).gain, type: 'square' });
    if (type === 'hacked') { say(`Terminal ${a[0]} invadido`, game.attack === 'mare' ? `Segure por ${RULES.hackTime} segundos` : 'Chegue lá e segure E para desligar', 3); beep = 0; for (const f of [660, 660, 990]) audio.tone({ freq: f, dur: 0.2, gain: 0.2, type: 'square', delay: f === 990 ? 0.4 : 0 }); }
    if (type === 'swap') say('Troca de lado', '', 2);
    if (type === 'end') { const win = a[0] === 'mare'; say(win ? 'Rodada vencida' : 'Rodada perdida', a[1], 4.5); (win ? [523, 659, 784] : [392, 330, 262]).forEach((f, i) => audio.tone({ freq: f, dur: 0.35, delay: i * 0.14, gain: 0.2, type: 'triangle' })); }
    if (type === 'over') showOver();
  }

  // ── Menus ──
  function menu(html, handlers) {
    ui.menu.innerHTML = html;
    ui.menu.hidden = false;
    for (const el of ui.menu.querySelectorAll('[data-a]')) on(el, 'click', () => { audio.start(); handlers[el.dataset.a](el.dataset.v); });
    for (const [k, fn] of [['vol', (v) => audio.setVolume(v)], ['sens', (v) => { sens = v; store.set('rodada.sens', v); }]]) { const el = ui.menu.querySelector(`[name=${k}]`); if (el) on(el, 'input', () => fn(+el.value)); }
    ui.menu.querySelector('.primary')?.focus({ preventScroll: true });
  }
  const settings = () => `<label>Sensibilidade<input name="sens" type="range" min="0.2" max="3" step="0.05" value="${sens}"></label><label>Volume<input name="vol" type="range" min="0" max="1" step="0.05" value="${audio.volume}"></label>`;
  const keys = `<dl><dt>W A S D</dt><dd>andar</dd><dt>Mouse</dt><dd>mirar, atirar; botão direito usa a luneta</dd><dt>Shift</dt><dd>andar em silêncio</dd><dt>Ctrl</dt><dd>agachar</dd><dt>Espaço</dt><dd>pular</dd><dt>R</dt><dd>recarregar</dd><dt>1 2 3, Q</dt><dd>trocar de arma</dd><dt>4, 5</dt><dd>lançar granada, fumaça</dd><dt>B</dt><dd>comprar</dd><dt>E (segurar)</dt><dd>invadir ou desligar</dd><dt>Tab</dt><dd>placar</dd></dl>`;
  function showMenu() {
    mode = 'menu';
    ui.hud.hidden = true;
    toggleBuy(false);
    menu(`<div class="u-card"><h1>Última Rodada</h1><p>Quatro contra quatro no porto. O ataque invade um terminal, a defesa impede. Quem fizer ${RULES.toWin} rodadas vence.</p>
      <div class="u-levels">${Object.entries(LEVELS).map(([k, l]) => `<button data-a="lvl" data-v="${k}" aria-pressed="${k === level}">${l.name}</button>`).join('')}</div>
      <button class="primary" data-a="go">Começar partida</button>${settings()}${keys}<button class="quiet" data-a="exit">Voltar para a biblioteca</button></div>`, {
      lvl: (k) => { level = k; store.set('rodada.nivel', k); showMenu(); }, go: newGame, exit,
    });
  }
  function newGame() {
    if (game) for (const f of game.fighters) scene.remove(f.body.root);
    game = null;
    mode = 'play';
    game = new Game(scene, map, emit, level);
    game.begin();
    resume();
  }
  function resume() {
    mode = 'play';
    ui.menu.hidden = true;
    ui.hud.hidden = false;
    document.activeElement?.blur();
    if (!buyOpen) input.lock();
  }
  function showPause() {
    if (mode !== 'play') return;
    mode = 'pause';
    input.unlock();
    menu(`<div class="u-card"><h2>Pausado</h2><button class="primary" data-a="go">Continuar</button>${settings()}${keys}<button data-a="quit">Sair da partida</button><button class="quiet" data-a="exit">Voltar para a biblioteca</button></div>`, { go: resume, quit: showMenu, exit });
  }
  function showOver() {
    mode = 'over';
    input.unlock();
    const { mare, brasa } = game.score;
    menu(`<div class="u-card"><h2>${mare > brasa ? 'Vitória' : mare < brasa ? 'Derrota' : 'Empate'}</h2><p class="u-final"><b class="mare">${mare}</b> a <b class="brasa">${brasa}</b></p>${table()}<button class="primary" data-a="go">Jogar de novo</button><button data-a="quit">Menu</button></div>`, { go: newGame, quit: showMenu });
  }
  input.onLockChange = (l) => { if (!l && mode === 'play' && !buyOpen) showPause(); };
  on(renderer.domElement, 'mousedown', () => { if (mode === 'play' && !buyOpen && !input.locked) input.lock(); });

  function toggleBuy(open) {
    if (open && (!game || game.phase !== 'buy' || !game.player.alive)) return;
    const was = buyOpen;
    buyOpen = open;
    ui.buy.hidden = !open;
    if (open) { input.unlock(); drawBuy(); } else if (was && mode === 'play') input.lock();
  }
  function drawBuy() {
    const p = game.player, item = (id) => {
      const w = WEAPONS[id] || GEAR[id], own = WEAPONS[id] ? p.guns[w.slot]?.id === id : id === 'colete' ? p.armor >= 100 : id === 'capacete' ? p.helmet && p.armor >= 100 : p[id];
      return `<button data-id="${id}" ${own || p.money < w.price ? 'disabled' : ''}><b>${w.name}</b><span>${own ? 'Você já tem' : '$ ' + w.price}</span></button>`;
    };
    ui.buy.innerHTML = `<div class="u-buyhead"><h2>Comprar</h2><b>$ ${p.money}</b><button class="close">Fechar (B)</button></div>
      <div class="u-shop"><section><h3>Pistolas</h3>${['trovao'].map(item).join('')}<h3>Leve</h3>${item('brisa')}</section><section><h3>Rifles</h3>${['marreta', 'falcao', 'arpao'].map(item).join('')}</section><section><h3>Equipamento</h3>${['colete', 'capacete', 'granada', 'fumaca'].map(item).join('')}</section></div>`;
    for (const b of ui.buy.querySelectorAll('[data-id]')) on(b, 'click', () => { if (game.buy(b.dataset.id)) { audio.tone({ freq: 700, to: 1050, dur: 0.1, gain: 0.2 }); drawBuy(); } });
    on(ui.buy.querySelector('.close'), 'click', () => toggleBuy(false));
  }
  function table() {
    const rows = (t) => game.fighters.filter((f) => f.team === t).sort((a, b) => b.kills - a.kills).map((f) => `<tr class="${f.isPlayer ? 'me' : ''} ${f.alive ? '' : 'dead'}"><td>${f.name}</td><td>${f.kills}</td><td>${f.deaths}</td><td>${t === 'mare' ? '$ ' + f.money : ''}</td></tr>`).join('');
    return `<table><thead><tr><th></th><th>Abates</th><th>Mortes</th><th>Dinheiro</th></tr></thead>${['mare', 'brasa'].map((t) => `<tbody class="${t}"><tr><th colspan="4">${TEAM[t]}</th></tr>${rows(t)}</tbody>`).join('')}</table>`;
  }

  function drawRadar(v) {
    const S = 320, x = radar, k = 8 / CELL, spot = (f) => game.brains.some((b) => b.f.team === 'mare' && b.f.alive && b.target === f && b.lost < 0.5);
    x.clearRect(0, 0, S, S);
    x.save(); x.beginPath(); x.roundRect(0, 0, S, S, 22); x.clip();
    x.fillStyle = 'rgba(29,26,34,.72)'; x.fillRect(0, 0, S, S);
    x.translate(S / 2, S / 2); x.rotate(v.yaw); x.scale(1.5, 1.5); x.translate(-(v.pos.x + W2) * k, -(v.pos.z + D2) * k);
    x.drawImage(radarImg, 0, 0, COLS * 8, ROWS * 8);
    for (const f of game.fighters) {
      if (!f.alive || (f.team !== 'mare' && !spot(f) && f.sinceShot > 0.6)) continue;
      x.save(); x.translate((f.pos.x + W2) * k, (f.pos.z + D2) * k); x.rotate(-f.yaw);
      x.fillStyle = f === v ? '#fff' : TEAM_COLOR[f.team]; x.strokeStyle = '#1d1a22'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(0, -9); x.lineTo(5.5, 5); x.lineTo(-5.5, 5); x.closePath(); x.fill(); x.stroke(); x.restore();
    }
    x.restore();
  }

  function playerInput(dt) {
    const p = game.player, w = p.weapon;
    const s = 0.0022 * sens * (p.scoped ? 0.32 : 1);
    p.yaw -= input.dx * s; p.pitch = clamp(p.pitch - input.dy * s, -1.53, 1.53);
    swayX = damp(swayX, clamp(-input.dx * 0.0011, -0.04, 0.04), 12, dt); swayY = damp(swayY, clamp(input.dy * 0.0011, -0.04, 0.04), 12, dt);
    if (input.freeLook) { p.yaw += (input.down('ArrowLeft') - input.down('ArrowRight')) * dt * 2.4; p.pitch = clamp(p.pitch + (input.down('ArrowUp') - input.down('ArrowDown')) * dt * 1.6, -1.53, 1.53); }
    if (input.pressed('KeyB')) toggleBuy(!buyOpen);
    if (!p.alive) { if (input.pressed('Mouse0')) spect++; return; }
    if (buyOpen) return;
    const swap = (n) => { game.equip(p, n); };
    if (input.pressed('Digit1')) swap(1);
    if (input.pressed('Digit2')) swap(2);
    if (input.pressed('Digit3')) swap(3);
    if (input.pressed('KeyQ') && p.last) swap(p.last);
    if (input.wheel) { const l = [1, 2, 3].filter((n) => p.guns[n]), i = l.indexOf(p.slot); swap(l[(i + Math.sign(input.wheel) + l.length) % l.length]); }
    if (input.pressed('Digit4', 'KeyG')) game.throwNade(p, 'granada');
    if (input.pressed('Digit5', 'KeyF')) game.throwNade(p, 'fumaca');
    if (input.pressed('KeyR')) game.reload(p);
    if (input.pressed('Mouse2') && w.scope && !p.reloading) { p.scoped = !p.scoped; audio.burst({ freq: 2500, type: 'bandpass', gain: 0.15, dur: 0.04 }); }
    if (p.use <= 0 && (w.auto || w.melee ? input.buttons.has(0) : input.pressed('Mouse0'))) game.fire(p);
  }
  function movePlayer(dt) {
    const p = game.player;
    if (!p.alive) return;
    const f = input.down('KeyW') - input.down('KeyS'), r = input.down('KeyD') - input.down('KeyA'), s = Math.sin(p.yaw), c = Math.cos(p.yaw), frozen = game.phase === 'buy' || buyOpen;
    p.move(dt, frozen ? 0 : -s * f + c * r, frozen ? 0 : -c * f - s * r, { walk: input.down('ShiftLeft', 'ShiftRight'), duck: input.down('ControlLeft', 'KeyZ'), jump: !frozen && input.pressed('Space') && !p.jumped });
  }

  function updateView(dt, t) {
    const v = viewed(), sp = Math.hypot(v.vel.x, v.vel.z), own = v === game.player && v.alive;
    eyeY = damp(eyeY, 1.64 - v.crouch * 0.5, 30, dt);
    if (v.ground) bob += sp * dt * 1.75;
    const amt = clamp(sp / 5.4, 0, 1) * (v.ground ? 1 : 0.2);
    camera.position.set(v.pos.x, v.pos.y + (v.alive ? eyeY + Math.abs(Math.sin(bob)) * 0.022 * amt : Math.max(0.35, eyeY - v.fall * 1.3)), v.pos.z);
    camera.rotation.set(v.pitch + v.punch.y * 0.55, v.yaw + v.punch.x * 0.55, v.alive ? 0 : v.fall * 0.5);
    const fov = v.scoped && own ? 20 : 74;
    camera.fov = damp(camera.fov, fov, 24, dt);
    camera.updateProjectionMatrix();
    for (const f of game.fighters) { f.animate(dt, t); f.body.root.visible = !(f === v && v.alive) && (f !== game.player || !f.alive ? f !== v || !v.alive : true); }

    // Posição da arma: balanço, recuo, troca e recarga
    setViewmodel(v.gun.id);
    kickBack = damp(kickBack, 0, 13, dt); drop = damp(drop, 0, 9, dt);
    const w = v.weapon, rk = v.reloading ? Math.sin(Math.PI * clamp(1 - v.reloading / w.reload, 0, 1)) : 0, melee = w.melee ? kickBack : 0;
    vm.position.set(0.15 + Math.cos(bob) * 0.009 * amt + swayX * 0.5 - melee * 0.1, -0.17 - Math.abs(Math.sin(bob)) * 0.009 * amt - drop * 0.25 - rk * 0.1 + swayY * 0.4 - (v.ground ? 0 : 0.015), -0.47 + (w.melee ? -kickBack * 0.13 : kickBack * 0.045));
    vm.rotation.set((w.melee ? -0.3 * melee : kickBack * 0.045) - rk * 0.35 - drop * 0.6 + swayY, 0.035 + swayX + melee * 0.5, rk * 0.55 + swayX * 1.4 + (w.melee ? 0.3 : 0));
    flashT -= dt;
    flash.visible = flashT > 0;
    vm.visible = v.alive && !(v.scoped && own);
    ui.scope.hidden = !(v.scoped && own);

    // Passos: só faz barulho quem corre
    for (const f of game.fighters) {
      const n = Math.floor(f.step / 1.75);
      if (n !== f.lastStep) { f.lastStep = n; const s2 = Math.hypot(f.vel.x, f.vel.z); if (f.alive && s2 > 3.1) { const s = f === v ? { gain: 0.35, pan: 0 } : at(f.pos, 24); audio.burst({ freq: 420 + Math.random() * 200, gain: 0.55 * s.gain, dur: 0.07, pan: s.pan }); } }
      if (f.landed) { audio.burst({ freq: 260, gain: 0.5 * (f === v ? 1 : at(f.pos, 24).gain), dur: 0.12 }); f.landed = 0; }
    }
  }

  function updateHud(dt) {
    const v = viewed(), p = game.player, w = v.weapon, g = v.gun;
    for (const t of ['mare', 'brasa']) { text($(`.u-top .${t} b`), game.score[t]); text($(`.u-top .${t} span`), game.fighters.filter((f) => f.team === t && f.alive).length + ' vivos'); }
    const s = Math.max(0, Math.ceil(game.time));
    text(ui.clock, game.phase === 'end' ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    ui.clock.classList.toggle('hot', !!game.hack);
    text($('.u-hp b'), Math.ceil(v.hp)); text($('.u-ar b'), Math.ceil(v.armor));
    text(ui.money, '$ ' + p.money);
    text($('.u-ammo b'), w.melee ? '' : g.ammo); text($('.u-ammo span'), w.melee ? '' : '/ ' + g.reserve);
    text(ui.gun, v === p ? w.name : `${v.name}: ${w.name}`);
    text(ui.slots, [p.granada && '4 Granada', p.fumaca && '5 Fumaça'].filter(Boolean).join('  '));
    // A mira abre conforme a imprecisão real da arma
    const gap = 3 + v.inaccuracy() * (innerHeight / 2) / Math.tan((camera.fov * Math.PI) / 360);
    ui.cross.hidden = !v.alive || !!w.scope;
    crossBars.forEach((b, i) => (b.style.transform = `rotate(${i * 90}deg) translateY(${-Math.min(gap, 90)}px)`));
    hitT -= dt; ui.hit.style.opacity = hitT > 0 ? 1 : 0;
    ui.hurt.style.opacity = Math.max(p.hp < 25 && p.alive ? 0.3 : 0, ui.hurt.style.opacity - dt * 1.4);
    hurtDirs = hurtDirs.filter((h) => { h.t -= dt; if (h.t <= 0) { h.el.remove(); return false; } const a = Math.atan2(-(h.by.pos.x - p.pos.x), -(h.by.pos.z - p.pos.z)) - p.yaw; h.el.style.transform = `rotate(${-a}rad) translateY(-150px)`; h.el.style.opacity = h.t; return true; });
    if (msgT > 0 && (msgT -= dt) <= 0) ui.msg.classList.remove('show');
    const need = game.hack ? RULES.stopHold : RULES.hackHold;
    ui.use.hidden = !(v.use > 0);
    if (v.use > 0) { text(ui.use.firstChild, game.hack ? 'Desligando' : 'Invadindo'); ui.use.querySelector('em').style.width = (v.use / need) * 100 + '%'; }
    const near = p.alive && game.phase === 'live' && !p.use && ['A', 'B'].some((k) => Math.hypot(map.sites[k].x - p.pos.x, map.sites[k].z - p.pos.z) < RULES.reach && (p.team === game.attack ? !game.hack : game.hack?.site === k));
    text(ui.hint, near ? `Segure E para ${game.hack ? 'desligar' : 'invadir'}` : game.phase === 'buy' && !buyOpen && p.alive ? 'B abre a loja' : !input.locked && !buyOpen ? 'Clique para prender o mouse' : '');
    drawRadar(v);
    const show = input.down('Tab');
    if (show !== scoreHold) { scoreHold = show; ui.score.hidden = !show; if (show) ui.score.innerHTML = table(); }
  }

  showMenu();
  shell.run((dt, t) => {
    if (mode === 'play') {
      if (input.pressed('Escape', 'KeyP')) { if (buyOpen) toggleBuy(false); else showPause(); }
      if (mode === 'play') playerInput(dt);
    }
    // Com jogo pausado, os bots esperam
    if (game && mode === 'play') {
      acc += dt;
      while (acc >= STEP && mode === 'play') { movePlayer(STEP); game.step(STEP, input.down('KeyE')); acc -= STEP; }
      game.player.jumped = false;
      if (game.hack && game.phase === 'live' && (beep -= dt) <= 0) { beep = clamp(game.time / 26, 0.12, 1); const s = at(map.sites[game.hack.site], 60); audio.tone({ freq: 1500, dur: 0.06, gain: 0.35 * s.gain, pan: s.pan, type: 'square' }); }
    }
    for (const k of ['A', 'B']) { const h = game?.hack?.site === k, m = map.terminals[k]; m.emissive.set(h ? 0xff3b1f : 0x4be08a); m.emissiveIntensity = h ? 1 + Math.sin(t * 12) : 1.2; }
    if (game && mode !== 'menu') {
      if (mode === 'play') { updateView(dt, t); updateHud(dt); }
    } else {
      const a = t * 0.07;
      camera.position.set(Math.sin(a) * 40, 40, Math.cos(a) * 36);
      camera.rotation.set(0, 0, 0); camera.lookAt(-Math.cos(a) * 12, 0, Math.sin(a) * 12);
      if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
    }
    const fdt = mode === 'pause' ? 0 : dt;
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.life -= fdt;
      if (f.life <= 0) { scene.remove(f.obj); if (f.obj.material !== flashMat) f.obj.material.dispose(); fx.splice(i, 1); } else f.update(f.life / f.max, fdt, f.max - f.life);
    }
    if (game) {
      for (const n of game.nades) { if (!nadeMeshes.has(n)) { const m = new THREE.Mesh(nadeGeo, nadeMat[n.type]); m.castShadow = true; scene.add(m); nadeMeshes.set(n, m); } nadeMeshes.get(n).position.copy(n.pos); }
      for (const [n, m] of nadeMeshes) if (!game.nades.includes(n)) { scene.remove(m); nadeMeshes.delete(n); }
    }
    renderer.autoClear = true;
    renderer.render(scene, camera);
    if (game && mode !== 'menu' && vm.visible) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(vmScene, vmCam); }
  });

  if (import.meta.env.DEV) window.__game = { map, scene, camera, shell, newGame, Game, toggleBuy, get game() { return game; }, get mode() { return mode; } };
  return () => shell.dispose();
}
