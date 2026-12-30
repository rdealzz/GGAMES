import * as THREE from 'three';
import '../../shared/inter.css';
import './style.css';
import { icone, silhuetas } from './silhueta.js';
import { Shell } from '../../shared/shell.js';
import { store } from '../../shared/store.js';
import { clamp, damp, lerp, wrapAngle } from '../../shared/util.js';
import { LEVELS } from './bot.js';
import { Tapado } from '../../shared/tapado.js';
import { TEAM_COLOR } from './fighter.js';
import { Corpo, proximoCorpo, loadBodies, soltarCorpos } from './corpo.js';
import { Game, MODES, RULES } from './game.js';
import { CELL, GameMap } from './map.js';
import { MAPS } from './maps.js';
import { GUN_INFO, MIRA, afinaArmas, brass, loadArmas, buildGun, loadHands } from './models.js';
import { Lobby } from './lobby.js';
import { desliga, religa, vesteRebate } from './rebate.js';
import { LEVE, Troca } from '../../shared/leve.js';
import { prontaMagra } from './magra.js';
import { aqueceSuperficies, capricho, soltaSuperficies } from './superficies.js';
import { Boneco, loadGente, soltarGente } from '../../shared/boneco.js';
import { SKINS, KNIVES, inv } from './skins.js';
import { Visao, sua } from './visao.js';
import { Toque, optToque } from './toque.js';
import { CorpoZumbi, preparar, soltarZumbis, visuais } from './corpo-zumbi.js';
import { Palco } from './palco.js';
import { Painel } from './painel.js';
import { Horda, PINTURA_FORJA, Zumbi } from './zumbis.js';
import { displaySettings, bindDisplay, opt } from '../../shared/opcoes.js';
import { GEAR, WEAPONS } from './weapons.js';
import { MAO } from './models.js';
import { Sonda } from '../../shared/reflexo.js';
import { Efeitos } from './efeitos.js';
import { Fumaca } from './fumaca.js';
import { FURO, material } from './materiais.js';
import { Tranco } from './vista/tranco.js';
import { SomArmas } from './som.js';
import { moldeGranada } from './soltos.js';
import { LIMITE } from './fisica/mundo.js';
import { PASSO, materia } from './fisica/materiais.js';
import { MOV } from './movimento.js';
import { Olhos } from './olhos.js';
import { Sinais } from './vista/sinais.js';
import { ligaPainel, painelArma } from './vista/perfil.js';

const TEAM = { mare: 'Maré', brasa: 'Brasa' };

export async function start(root, exit) {
  await Promise.all([loadHands(), loadArmas(), loadGente(), prontaMagra]); loadBodies();
  const shell = new Shell(root, 'rodada'); shell.sombraAlterna = shell.temLeve = true;
  LEVE.on = shell.level < 2; shell.post.poeLeve(LEVE.on); if (LEVE.on) await afinaArmas();
  const { renderer, camera, input, audio, hud } = shell;
  const on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: shell.abort.signal });
  let map = null, scene = null, radarImg = null, bodies = new Map(), palco = null, painel = null, mortos = new Map(), quadro = 0;
  const muzzle = new THREE.PointLight(0xffb060, 0, 9, 2);
  camera.near = 0.05; camera.far = 900; camera.rotation.order = 'YXZ';

  let game = null, mode = 'menu', sobra = 0, usou = false, buyOpen = false, level = store.get('rodada.nivel', 'normal'), mapId = MAPS[store.get('rodada.mapa', 'porto')] && !MAPS[store.get('rodada.mapa', 'porto')].horda ? store.get('rodada.mapa', 'porto') : 'porto', kind = store.get('rodada.modo', 'rodadas') in MODES ? store.get('rodada.modo', 'rodadas') : 'rodadas', sens = store.get('rodada.sens', 1), suave = store.get('rodada.suave', 0), fovMira = 74;
  let scoreHold = false, spect = 0, hitT = 0, msgT = 0, beep = 0, olhou = false, sunT = 0, sunlit = 1, hurtDirs = [], lastView = null, lunetaAntes = false, vinheta = 0, marcaTiro = store.get('rodada.marca', true);

  const frente = new THREE.Vector3(), olhos = new Olhos(), sinais = new Sinais();
  // ── Arma em primeira pessoa ──
  const vm = new Visao();
  vm.prepare(); silhuetas(renderer);
  const tapado = new Tapado(renderer), quadroCam = new THREE.Frustum(), olhar = new THREE.Matrix4(), bola = new THREE.Sphere(undefined, 1.5); // o que está atrás de prédio não é desenhado
  // Aparece na tela? `q` é o registro da pessoa no Tapado
  const naTela = (q) => { bola.center.copy(q.pos).y += 0.95; return !q.estava && quadroCam.intersectsSphere(bola); };
  const foto = { p: new THREE.Vector3(1e9, 0, 0), t: 0, falta: 0 }; // reflexo na arma: de onde e quando foi tirado, e quantos lados faltam refazer
  const sonda = new Sonda(renderer, MAO, { lado: 128, longe: 140, perto: 0.1, rua: 7 }), luz = shell.post.luz;
  Object.assign(luz.som, { ao: 1, contato: 0.8, ar: 0.28, raio: 0.7, longe: 60, nevoa: 0.014 });
  // Qualidade baixa usa a versão leve dos materiais (shared/leve.js): cenário, gente, armas na mão e lobby
  const leveza = () => shell.level < 2, armas = new THREE.Group(), troca = new Troca(renderer, () => { armas.children = Object.values(vm.views); return [[scene, camera, scene], ...[...bodies.values(), ...mortos.values()].map((b) => [b.root, camera, scene]), [vm.scene, vm.cam, vm.scene], [armas, vm.cam, vm.scene], [lobby.cena, lobby.cam, lobby.cena]]; });
  shell.onResize = (w, h) => { vm.cam.aspect = w / h; vm.cam.updateProjectionMatrix(); };
  shell.resize();

  if (input.toque) { LIMITE.bonecos = 4; LIMITE.armas = 5; } // no celular caem menos corpos ao mesmo tempo
  const ladoMapa = () => (shell.level < 2 || input.toque ? 512 : 1024);
  /** Troca de mapa sem travar: primeiro os shaders das texturas, todos ao mesmo tempo */
  async function poeMapa(id) { if (map?.id !== id) await aqueceSuperficies(renderer, ladoMapa(), id); if (!shell.abort.signal.aborted) setMap(id); }
  function setMap(id) {
    if (map?.id === id) return;
    if (map) { map.dispose(); clearFx(); }
    map = new GameMap(id, renderer, ladoMapa());
    scene = map.scene; tapado.zera(); map.tapa(tapado); foto.falta = 0; foto.p.x = 1e9; ef.usa(map);
    scene.add(muzzle);
    vm.use(map);
    radarImg = map.radar(8);
    lobby?.poeMapa(map);
  }
  // Os zumbis têm mapa próprio, com portões e janelas; o mapa escolhido para os outros modos continua guardado
  const mapaDaVez = () => (kind === 'zumbis' ? Object.keys(MAPS).find((k) => MAPS[k].horda) : mapId);
  // Luz e cor da imagem: cada mapa tem as suas, e o lobby também
  const { vignette, adapt, raios, nitidez } = shell.post.look, padrao = { vignette, adapt, raios, nitidez };
  function tema(sol, L) { shell.setSun(sol); const { tint, shadow, ...n } = L; Object.assign(shell.post.look, padrao, n); shell.post.look.tint.set(tint); luz.som.raio = sol.isSunLight ? 0.7 : 0.16; shell.post.look.shadow.set(shadow); shell.post.cutBlur(); vinheta = shell.post.look.vignette; }

  // ── Efeitos ──
  const fx = [], ef = new Efeitos(brass()), fumo = (shell.post.volume = new Fumaca(luz)), som = new SomArmas(audio), tranco = new Tranco(), eixoN = new THREE.Vector3();
  ef.comSangue = store.get('rodada.sangue', true); ef.aoCair = (p, cartucho, forca, s) => som.capsula(p, cartucho, forca, map.feitoEm(p, { feito: s ? s.feito : 'chao' }));
  function clearFx() { for (const f of fx) f.obj.removeFromParent(); fx.length = 0; ef.limpa(); fumo.limpa(); for (const m of nadeMeshes.values()) m.removeFromParent(); nadeMeshes.clear(); }
  const depois = (t, faz) => { let feito = false; addFx(new THREE.Object3D(), t + 0.2, (k) => { if (!feito && k * (t + 0.2) <= 0.2) { feito = true; faz(); } }); };
  const addFx = (obj, life, update) => { scene.add(obj); fx.push({ obj, life, max: life, update }); };
  const puff = (...a) => ef.puff(...a), feitoDe = (f) => (f === 'chao' ? map.chao : f);
  const nadeMeshes = new Map(), nadeMolde = { granada: moldeGranada('granada'), fumaca: moldeGranada('fumaca') }; let treme = 0, ultimaBatida = 0; for (const m of Object.values(nadeMolde)) vesteRebate(m);

  // ── Tiro na tela e no ouvido ──
  // As regras mandam o caminho pronto de cada bala (balistica.js); daqui para baixo é só mostrar
  const furados = new Set(), B0 = new THREE.Vector3(), B1 = new THREE.Vector3(), B2 = new THREE.Vector3(), SANGUE_VELHO = '#4a0d08';
  function ejeta(f) {
    const meu = f === viewed(), w = f.weapon; if (!w.capsula || !f.alive) return; const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    if (meu) vm.janela(camera, B2); else f.eye(B2).add(tmp.set(c * 0.16 - s * 0.35, -0.16, -s * 0.16 - c * 0.35));
    const lado = 1.5 + Math.random() * 0.8, tras = 0.2 + Math.random() * 0.4; ef.capsula(B2, tmp.set(c * lado + s * tras, 1.3 + Math.random() * 0.7, -s * lado + c * tras).add(f.vel), w.capsula);
  }
  function disparo(f, tiros) {
    const w = f.weapon, meu = f === viewed(), longe = meu ? 0 : camera.position.distanceTo(f.pos), boca = B0, rumo = B1.set(-Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), -Math.cos(f.yaw) * Math.cos(f.pitch)); furados.clear();
    if (w.orbe) somOrbe(f, meu); else som.tiro(f, meu);
    if (w.bomba) { const s = meu ? { gain: 0.5, pan: 0 } : at(f.pos, 18); for (const [t, k] of [[0.19, 1250], [0.42, 1750]]) audio.burst({ freq: k, type: 'bandpass', q: 1.8, gain: 0.8 * s.gain, pan: s.pan, dur: 0.07, delay: t }); }
    if (meu) { vm.boca(camera, boca); vm.fire(w, f.heavy, f.shots - 1); tranco.tiro(w); } else { f.eye(boca).add(tmp.set(Math.cos(f.yaw) * 0.12, -0.14, -Math.sin(f.yaw) * 0.12)).addScaledVector(rumo, 0.7); ef.clarao(boca, rumo, w.fogo, 0.26); }
    if (longe < 25) { muzzle.position.copy(boca); muzzle.intensity = w.orbe ? 12 : 3 + 24 * w.fogo[0]; }
    if (w.orbe) return;
    if (longe < 30) ef.baforada(boca, rumo, w, f.vel, meu ? 1 - 0.65 * f.ads : 1, meu);
    if (longe < 14) { const t = w.bomba ? 0.3 : w.scope ? 0.64 : 0; if (t) depois(t, () => ejeta(f)); else ejeta(f); } // bomba e ferrolho só soltam a cápsula quando são puxados
    const k = w.chumbos ? 0.45 : clamp(w.dmg / 40, 0.7, 1.6); let sons = 0;
    tiros.forEach(({ trechos, marcas }, i) => {
      let andou = 0; if (!w.chumbos || i % 2 === 0) trechos.forEach((t, j) => { ef.risco(j ? t.a : boca, t.b, undefined, andou / 420, (w.mudo ? 0.45 : 1) * (0.35 + 0.65 * t.forca)); andou += t.a.distanceTo(t.b); });
      for (const t of trechos) fumo.tiro(t.a, t.b);
      for (const m of marcas) {
        const dist = camera.position.distanceTo(m.p);
        if (m.tipo === 'corpo') { furados.add(m.quem); if (m.quem !== viewed()) ef.sangue(m.p, m.v, (m.parte === 'head' ? 1.6 : 1) * (w.chumbos ? 0.55 : 1), m.quem instanceof Zumbi ? SANGUE_VELHO : undefined); if (sons++ < 3) som.bate(m.p, 'carne', 1.1); continue; }
        const atras = tmp.copy(m.p).sub(camera.position).dot(frente) < 0; ef.impacto(m, k * (0.55 + 0.45 * m.forca), atras && dist > 4 ? dist + 40 : dist); // às costas de quem olha, só o essencial
        if (m.tipo !== 'sai' && sons++ < 3) { som.bate(m.p, material(m.feito).som, w.chumbos ? 0.7 : 1); if (m.tipo === 'rico') som.ricochete(m.p); }
      }
    });
  }
  // Faca: o risco aparece quando a lâmina chega, não no clique
  function facada(f, ponto, muro) {
    const meu = f === viewed(), s = meu ? { gain: 1, pan: 0 } : at(f.pos, 30); furados.clear(); if (meu) vm.fire(f.weapon, f.heavy);
    audio.burst({ freq: 2600, type: 'bandpass', gain: 0.25 * s.gain, dur: 0.12, pan: s.pan }); if (!ponto) return;
    const n = muro.normal, v = new THREE.Vector3(Math.cos(f.yaw), f.heavy ? -1.4 : -0.35, -Math.sin(f.yaw)), [feito, sai] = map.pele(ponto, muro); ponto.addScaledVector(n, sai);
    depois(0.09, () => { if (!muro.corpo) ef.marca(ponto, n, feito, 0.1, FURO.risco, v); ef.lasca(ponto, n, feito, 0.4, 0.7); if (feito === 'metal') for (let i = 0; i < 5; i++) ef.faisca(ponto, n, 0.6); som.bate(ponto, material(feito).som, 0.8); });
  }

  // ── Som no espaço ──
  const tmp = new THREE.Vector3();
  function at(p, range = 60) {
    tmp.copy(p).sub(camera.position);
    const l = tmp.length(), side = l > 0.5 ? (tmp.x * Math.cos(camera.rotation.y) - tmp.z * Math.sin(camera.rotation.y)) / l : 0;
    return { gain: Math.max(0, 1 - l / range) ** 2, pan: clamp(side * 0.8, -1, 1), far: l };
  }
  function somOrbe(f, meu) {
    const s = meu ? { gain: 0.8, pan: 0 } : at(f.pos, 95);
    audio.tone({ freq: 1500, to: 240, dur: 0.2, gain: 0.4 * s.gain, pan: s.pan, type: 'sawtooth' }); audio.tone({ freq: 320, to: 90, dur: 0.24, gain: 0.5 * s.gain, pan: s.pan }); audio.burst({ freq: 3200, type: 'bandpass', q: 2, gain: 0.3 * s.gain, dur: 0.14, pan: s.pan });
  }
  const acertou = (tipo, t) => { if (!marcaTiro) return; hitT = t; ui.hit.className = 'u-hit ' + tipo; };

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
  const radar = $('.u-radar').getContext('2d');
  const toque = new Toque(input, on, { pausa: () => showPause(), loja: () => toggleBuy(!buyOpen), lojaAberta: () => buyOpen, vivo: () => !!game?.player.alive }); ui.hud.append(toque.el);
  const text = (el, v) => { if (el.textContent !== String(v)) el.textContent = v; };
  const crossBars = [...ui.cross.children];

  function say(title, sub = '', secs = 2.4) { ui.msg.children[0].textContent = title; ui.msg.children[1].textContent = sub; ui.msg.classList.add('show'); msgT = secs; }
  const viewed = () => {
    if (!game) return null;
    if (game.player.alive) return game.player;
    const l = game.fighters.filter((f) => f.alive && f.team === 'mare');
    return l.length && !game.ffa ? l[spect % l.length] : game.player;
  };

  function emit(type, ...a) {
    const p = game?.player;
    if (type === 'shot') disparo(...a);
    if (type === 'golpe') facada(...a);
    if (type === 'hurt') {
      const [t, by, part, dmg] = a;
      const zumbi = t instanceof Zumbi, onde = t.eye(new THREE.Vector3()).setY(t.pos.y + (part === 'head' ? 1.6 : part === 'legs' ? 0.6 : 1.2)); if (zumbi && part === 'head' && t.cabeca) onde.copy(t.cabeca);
      // Bala já sangrou no ponto exato (disparo); aqui ficam faca, granada e o resto
      if (!furados.has(t) && t !== viewed()) ef.sangue(onde, tmp.copy(onde).sub(by === t ? onde : by.pos).setY(0).normalize().clone(), 0.9, zumbi ? SANGUE_VELHO : undefined);
      if (zumbi && ef.comSangue && part === 'head' && t.hp <= 0) for (let i = 0; i < 5; i++) puff(tmp.copy(onde).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.2, (Math.random() - 0.5) * 0.3)), 0x5c0f09, 0.5, 0.5, 1.4, 0.75);
      if (by === p && t !== p) { acertou(part === 'head' ? 'head' : '', 0.13); audio.tone({ freq: part === 'head' ? 2100 : 950, to: part === 'head' ? 1600 : 640, dur: part === 'head' ? 0.08 : 0.045, gain: part === 'head' ? 0.17 : 0.11, type: 'triangle' }); }
      if (t === p) {
        olhos.treme(clamp(0.2 + dmg / 130, 0, 0.7)); ui.hurt.style.opacity = clamp(0.35 + dmg / 90, 0, 1);
        audio.burst({ freq: 420, gain: 0.5, dur: 0.12 });
        if (by !== p) { const el = document.createElement('i'); ui.dirs.append(el); hurtDirs.push({ el, by, t: 1.1 }); }
      }
    }
    if (type.startsWith('z-')) horda(type, a);
    palco?.evento(type, ...a);
    if (type === 'kill' && game?.horda) { acertou('fim', 0.24); audio.tone({ freq: a[3] ? 760 : 520, to: a[3] ? 1500 : 820, dur: 0.11, gain: 0.13 }); const s = at(a[1].pos, 34); audio.gemido({ gain: 0.34 * s.gain, pan: s.pan, freq: a[1].voz * 1.1, dur: 0.6, raiva: 0.4 }); audio.burst({ freq: 240, gain: 0.5 * s.gain, dur: 0.16, pan: s.pan, delay: 0.42 }); }
    else if (type === 'kill') {
      const [by, t, how, head] = a, li = document.createElement('div');
      li.className = by === p || t === p ? 'me' : '';
      const arma = Object.keys(WEAPONS).find((k) => WEAPONS[k].name === how) || (GEAR.granada.name === how ? 'granada' : ''), diz = how + (head ? ' na cabeça' : '');
      for (const [c, s] of [[by.team, by.name], ['how', arma ? '' : diz], [t.team, t.name]]) { const e = document.createElement('span'); e.className = c; e.textContent = s; if (c === 'how' && arma) { e.innerHTML = icone(arma, (by === p ? inv.knife : 'tatica')) + (head ? icone('cabeca') : ''); e.role = 'img'; e.ariaLabel = diz; } li.append(e); }
      ui.feed.append(li);
      setTimeout(() => li.remove(), 5500);
      if (by === p && t !== p) acertou('fim', 0.24), audio.tone({ freq: 620, to: 1240, dur: 0.16, gain: 0.18 });
      if (t === p) { say(by === p ? 'Você caiu' : `${by.name} derrubou você`, game.ffa ? '' : `${input.toque ? 'Toque na tela' : 'Clique'} para trocar de companheiro`); if (!game.ffa) toggleBuy(false); }
    }
    if (type === 'cartucho') { const s = a[0] === p ? { gain: 0.42, pan: 0 } : at(a[0].pos, 14); audio.burst({ freq: 1500 + Math.random() * 250, type: 'bandpass', q: 2.4, gain: s.gain, pan: s.pan, dur: 0.045 }); audio.burst({ freq: 820, type: 'bandpass', q: 2, gain: s.gain * 0.7, pan: s.pan, dur: 0.05, delay: 0.05 }); }
    if (type === 'reload' && a[0].weapon.bomba) { if (a[0].rec.vazia) for (const [t, k] of [[0.34, 1250], [0.55, 1750]]) audio.burst({ freq: k, type: 'bandpass', q: 1.8, gain: 0.4 * (a[0] === p ? 1 : at(a[0].pos, 16).gain), dur: 0.07, delay: a[0].rec.t - (0.95 - t) * a[0].rec.k }); }
    else if (type === 'reload') { const s = a[0] === p ? { gain: 0.5, pan: 0 } : at(a[0].pos, 16), T = a[0].weapon.reload; for (const [k, f] of [[0.19, 1500], [0.6, 1100], ...(a[0].gun.ammo ? [] : [[0.815, 2100]])]) audio.burst({ freq: f, type: 'bandpass', q: 3, gain: s.gain, pan: s.pan, dur: 0.05, delay: T * k }); }
    if (type === 'equip') { vm.equip(); ef.calor = 0; if (p.weapon.nade) for (const [t, k] of [[0.05, 900], [0.22, 2300]]) audio.burst({ freq: k, type: 'bandpass', q: 2.5, gain: 0.2, dur: 0.05, delay: t }); else if (p.weapon.melee) [0, 0.12, 0.26, 0.42].forEach((t, i) => audio.burst({ freq: 3600 + i * 500, type: 'bandpass', q: 7, gain: 0.13, dur: 0.05, delay: 0.08 + t })); else for (const [t, k] of [[0, 1700], [0.3, 1300]]) audio.burst({ freq: k, type: 'bandpass', q: 2.5, gain: 0.24, dur: 0.045, delay: t }); }
    if (type === 'pino') { for (const [t, k, v] of [[0.15, 2600, 0.2], [0.26, 4300, 0.32]]) audio.burst({ freq: k, type: 'bandpass', q: 8, gain: v, dur: 0.05, delay: t }); audio.tone({ freq: 3900, to: 3500, dur: 0.12, gain: 0.05, delay: 0.27, type: 'triangle' }); }
    if (type === 'dry') audio.burst({ freq: 3200, type: 'bandpass', q: 4, gain: 0.3, dur: 0.03 });
    if (type === 'throw') {
      const n = game.nades.at(-1); if (a[0] === viewed()) { n.sai = 0; n.de = vm.noMundo(0, 0, 0, camera, new THREE.Vector3()); } // sai de onde a sua mão está
      audio.burst({ freq: 1200, type: 'bandpass', gain: 0.25 * at(a[0].pos, 20).gain, dur: 0.15 });
    }
    if (type === 'bounce') { const s = at(a[0].pos, 25), f = materia(feitoDe(a[2])).tom, g = clamp(a[1] / 6, 0.15, 1); audio.tone({ freq: f, to: f * 0.62, dur: 0.05, gain: 0.3 * g * s.gain, pan: s.pan, type: 'triangle' }); audio.burst({ freq: f * 1.6, type: 'bandpass', q: 2, gain: 0.25 * g * s.gain, pan: s.pan, dur: 0.04 }); }
    if (type === 'batida') { // caixa, porta, tambor ou arma batendo em alguma coisa
      const [b, v, p, feito] = a, agora = performance.now(); if (v < 0.9 || agora - ultimaBatida < 45) return; const s = at(p, 26), g = Math.min(1, v / 6) * Math.min(1, 0.35 + b.massa / 22) * s.gain; if (g < 0.02) return; ultimaBatida = agora;
      const f = materia(feitoDe(b.feito)).tom; audio.burst({ freq: f, type: 'bandpass', q: b.feito === 'metal' ? 5 : 1.6, gain: 0.7 * g, pan: s.pan, dur: b.feito === 'metal' ? 0.22 : 0.09 }); audio.tone({ freq: f * 0.3, to: f * 0.14, dur: 0.09, gain: 0.3 * g, pan: s.pan }); if (b.feito === 'metal' && b.massa > 8) audio.tone({ freq: 310, to: 290, dur: 0.4, gain: 0.12 * g, pan: s.pan, type: 'triangle' });
    }
    if (type === 'boom') {
      som.estouro(a[0]);
      for (let i = 0; i < 22; i++) puff(tmp.copy(a[0]).add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.6, (Math.random() - 0.5) * 2)), i < 6 ? 0xffb057 : i < 14 ? 0x6f675e : 0x9a9184, i < 6 ? 1.8 : 2.6, i < 6 ? 0.22 + Math.random() * 0.2 : 0.9 + Math.random() * 1.4, 1.6);
      const baixo = map.ray(tmp.copy(a[0]), new THREE.Vector3(0, -1, 0), 3, false); if (baixo.normal) ef.marca(tmp.setY(a[0].y - baixo.dist), eixoN.copy(baixo.normal), map.feitoEm(tmp, baixo), 3.4, FURO.queimado);
      ef.lasca(tmp.copy(a[0]), eixoN.set(0, 1, 0), 'concreto', 5, 2.2); for (let i = 0; i < 26; i++) ef.faisca(tmp, eixoN, 1.5);
      treme = Math.max(treme, 1.1 / (1 + (camera.position.distanceTo(a[0]) / 5) ** 2)); ef.clarao(a[0], eixoN, [5, 'estrela'], 0.9); if (camera.position.distanceTo(a[0]) < 30) { muzzle.position.copy(a[0]).setY(a[0].y + 0.6); muzzle.intensity = 90; }
    }
    if (type === 'smoke') {
      const sm = a[0], s = at(sm.pos, 45);
      audio.burst({ freq: 2400, gain: 0.5 * s.gain, dur: 1.8, pan: s.pan });
      const m = (y, k) => { const l = new THREE.Vector3(...map.rebate.media(tmp.copy(sm.pos).setY(sm.pos.y + y), [0, 0, 0])), g = l.x * 0.3 + l.y * 0.6 + l.z * 0.1; return l.lerp(new THREE.Vector3(g, g, g), 0.65).multiplyScalar(k / Math.PI); };
      let ao = 0; for (const [x, z] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (map.ray(tmp.set(sm.pos.x + x, sm.pos.y + 1.4, sm.pos.z + z), ef.solDir, 60).dist >= 60) ao += 0.2; // quanto da nuvem está no sol
      fumo.nova(sm.pos, { de: sm, amb: m(1.6, 1.25), chao: m(-0.6, 0.8), sol: new THREE.Vector3(ef.solCor.r, ef.solCor.g, ef.solCor.b).multiplyScalar(ao) }); fumo.U.sol.value.copy(ef.solDir);
    }
    if (type === 'round') {
      ef.limpaFuros(); spect = 0; vm.equip();
      for (const f of [...fx]) if (f.max > 10) f.life = 0;
      if (game.horda) { say(map.def.name, 'Eles chegam pelas janelas'); return; }
      if (game.ffa) { say('Mata-mata', `Primeiro a ${RULES.dmKills} abates. ${input.toque ? 'Toque em Armas para trocar' : 'B troca de arma'}`); return; }
      const atk = game.attack === 'mare';
      say(`Rodada ${game.round}`, atk ? 'Ataque: invada o terminal A ou B' : 'Defesa: proteja os terminais');
      if (mode === 'play') toggleBuy(true); // na primeira rodada quem abre a loja é abrePartida
    }
    if (type === 'spawn' && a[0] === p) { vm.equip(); ui.msg.classList.remove('show'); shell.post.cutBlur(); }
    if (type === 'live') { toggleBuy(false); audio.tone({ freq: 520, to: 780, dur: 0.25, gain: 0.2, type: 'triangle' }); }
    if (type === 'use') audio.tone({ freq: 880, to: 1200, dur: 0.12, gain: 0.25 * at(a[0].pos, 30).gain, type: 'square' });
    if (type === 'hacked') { say(`Terminal ${a[0]} invadido`, game.attack === 'mare' ? `Segure por ${RULES.hackTime} segundos` : `Chegue lá e segure ${input.toque ? 'Desligar' : 'E para desligar'}`, 3); beep = 0; for (const f of [660, 660, 990]) audio.tone({ freq: f, dur: 0.2, gain: 0.2, type: 'square', delay: f === 990 ? 0.4 : 0 }); }
    if (type === 'swap') say('Troca de lado', '', 2);
    if (type === 'end') { const win = a[0] === 'mare'; say(win ? 'Rodada vencida' : 'Rodada perdida', a[1], 4.5); (win ? [523, 659, 784] : [392, 330, 262]).forEach((f, i) => audio.tone({ freq: f, dur: 0.35, delay: i * 0.14, gain: 0.2, type: 'triangle' })); }
    if (type === 'over') showOver();
  }

  // ── Zumbis ──
  function horda(type, a) {
    if (type === 'z-surge') { const c = new CorpoZumbi(a[0], scene); c.movel = tapado.movel(c.root, a[0].pos, 1.4 * c.esc, 2.4 * c.esc); mortos.set(a[0], c); }
    if (type === 'z-golpe') { const s = at(a[0].pos, 26); audio.gemido({ gain: 0.42 * s.gain, pan: s.pan, freq: a[0].voz * 1.25, dur: 0.55, raiva: 1 }); audio.burst({ freq: 700, type: 'bandpass', gain: 0.25 * s.gain, dur: 0.14, pan: s.pan, delay: 0.3 }); }
    if (type === 'z-pontos') painel.pontos(a[0]);
    if (type === 'z-pega') painel.pegou(a[0]);
    if (type === 'z-facada') vm.facada(vm.faca);
    if (type === 'z-guarda') vm.equip();
    if (type === 'z-porta') radarImg = map.radar(8);
    if (type === 'z-rodada') { if (a[0] > store.get('rodada.zumbis', 0)) store.set('rodada.zumbis', a[0]); say(`Rodada ${a[0]}`, a[1], 3.6); painel.rodada(a[1] && game.nevoa); for (const [f, t] of game.nevoa ? [[98, 0], [92, 0.9], [82, 1.8]] : [[110, 0], [82, 0.5]]) { audio.tone({ freq: f, to: f * 0.93, dur: 1.5, gain: 0.34, type: 'sawtooth', delay: t }); audio.tone({ freq: f * 1.5, to: f * 1.42, dur: 1.3, gain: 0.14, type: 'sawtooth', delay: t }); } }
    if (type === 'z-limpa') { say('Rodada vencida', game.round === 1 ? 'Conserte as janelas e gaste seu dinheiro' : '', 2.6); [262, 330, 392, 523].forEach((f, i) => audio.tone({ freq: f, dur: 0.5, delay: i * 0.12, gain: 0.13, type: 'triangle' })); }
    if (type === 'z-luz') say('Gerador ligado', 'A forja e as máquinas de bebida já funcionam', 3.4);
    if (type === 'z-bebida') vm.equip();
    if (type === 'z-caixa' && a[0] === 'pato') say('O patinho apareceu', 'Dinheiro devolvido. A caixa vai mudar de lugar', 3.4);
    if (type === 'z-salvo') { say('Água de Coco', 'Você levantou. Ela já não vale mais', 2.8); painel.clarao(); audio.tone({ freq: 300, to: 1200, dur: 0.6, gain: 0.3, type: 'triangle' }); }
    if (type === 'z-caiu') { say('Você caiu', `Rodada ${game.round}`, 9); audio.tone({ freq: 160, to: 40, dur: 1.8, gain: 0.5, type: 'sawtooth' }); shell.post.cutBlur(); }
  }
  // Gemidos espalhados, mais raivosos conforme eles chegam perto
  let tVoz = 1, recorde = 0; // o recorde é guardado a cada rodada, para não se perder se você sair no meio
  function vozes(dt) {
    if ((tVoz -= dt) > 0) return; const l = game.zumbis.filter((z) => z.alive && z.estado !== 'brota'); tVoz = l.length ? clamp(2.2 / Math.sqrt(l.length), 0.35, 2) * (0.6 + Math.random() * 0.8) : 1;
    if (!l.length) return; const z = l[Math.floor(Math.random() * l.length)], s = at(z.pos, 36); audio.gemido({ gain: 0.3 * s.gain, pan: s.pan, freq: z.voz, dur: 0.7 + Math.random() * 1.1, raiva: z.passo > 3 ? 0.75 : z.perto ? 0.45 : 0.1 });
  }

  // ── Menus ──
  function menu(html, handlers) {
    ui.menu.innerHTML = html;
    ui.menu.hidden = false;
    for (const el of ui.menu.querySelectorAll('[data-a]')) on(el, 'click', () => { audio.start(); handlers[el.dataset.a](el.dataset.v); });
    { const el = ui.menu.querySelector('[name=sangue]'); if (el) on(el, 'change', () => store.set('rodada.sangue', (ef.comSangue = el.checked))); }
    { const el = ui.menu.querySelector('[name=marca]'); if (el) on(el, 'change', () => store.set('rodada.marca', (marcaTiro = el.checked))); }
    { const el = ui.menu.querySelector('[name=mira]'); if (el) on(el, 'change', () => (opt.mira = el.value)); }
    for (const k of ['ajuda', 'sozinho']) { const el = ui.menu.querySelector(`[name=${k}]`); if (el) on(el, 'change', () => (optToque[k] = el.checked)); }
    for (const [k, fn] of [['vol', (v) => audio.setVolume(v)], ['balanco', (v) => { opt.balanco = v; }], ['suave', (v) => { suave = v; store.set('rodada.suave', v); }], ['sens', (v) => { if (input.toque) optToque.sens = v; else { sens = v; store.set('rodada.sens', v); } }]]) { const el = ui.menu.querySelector(`[name=${k}]`); if (el) on(el, 'input', () => fn(+el.value)); }
    ligaPainel(ui.menu, on, () => { if (mode === 'pause') vm.update(0, viewed(), camera, sunlit, sinais); });
    bindDisplay(ui.menu, on);
    ui.menu.querySelector('.primary')?.focus({ preventScroll: true });
  }
  const settings = () => `<div class="u-ops"><label>Sensibilidade<input name="sens" type="range" min="0.2" max="3" step="0.05" value="${input.toque ? optToque.sens : sens}"></label>${input.toque ? `<label>Ajuda na mira<input name="ajuda" type="checkbox" ${optToque.ajuda ? 'checked' : ''}></label><label>Atirar sozinho ao mirar no inimigo<input name="sozinho" type="checkbox" ${optToque.sozinho ? 'checked' : ''}></label>` : `<label>Mirar com o botão direito<select name="mira"><option value="segura">Segurando</option><option value="clique" ${opt.mira === 'clique' ? 'selected' : ''}>Com um clique</option></select></label><label>Suavizar o mouse<input name="suave" type="range" min="0" max="1" step="0.1" value="${suave}"></label>`}<label>Sangue<input name="sangue" type="checkbox" ${ef.comSangue ? 'checked' : ''}></label><label>Marca de acerto na mira<input name="marca" type="checkbox" ${marcaTiro ? 'checked' : ''}></label><label>Volume<input name="vol" type="range" min="0" max="1" step="0.05" value="${audio.volume}"></label><label>Balanço da câmera<input name="balanco" type="range" min="0" max="1" step="0.1" value="${opt.balanco}"></label>${displaySettings()}</div>${painelArma()}`;
  const keys = () => input.toque ? `<dl><dt>Polegar esquerdo</dt><dd>andar; perto do meio anda em silêncio, até a borda corre</dd><dt>Resto da tela</dt><dd>arraste para olhar. Atirar e Mirar também giram a câmera enquanto você segura</dd><dt>Mirar</dt><dd>um toque levanta a mira, outro abaixa (na faca, golpe forte)</dd><dt>Granada, Fumaça</dt><dd>um toque põe na mão; segure Atirar para puxar o pino e solte para arremessar. Mirar joga perto</dd><dt>Agachar</dt><dd>um toque abaixa, outro levanta</dd><dt>Armas</dt><dd>toque para trocar; tocar na que está na mão inspeciona, e de novo confere o carregador</dd><dt>Invadir, Desligar</dt><dd>aparece perto do terminal; segure até o fim</dd></dl>` : `<dl><dt>W A S D</dt><dd>andar</dd><dt>Mouse</dt><dd>mirar, atirar; segure o botão direito para mirar pela arma (na faca, golpe forte)</dd><dt>Shift</dt><dd>andar em silêncio</dd><dt>C</dt><dd>agachar (Ctrl também serve em tela cheia)</dd><dt>Espaço</dt><dd>pular; contra uma beirada baixa, você sobe com as mãos. Tocar de novo ao pousar emenda o pulo; no ar, A ou D junto com o mouse faz a curva, e agachar encolhe as pernas</dd><dt>Caixas e portas</dt><dd>empurre andando contra elas; tiro e explosão também movem</dd><dt>R</dt><dd>recarregar</dd><dt>F</dt><dd>inspecionar a arma; de novo, no meio, confere o carregador</dd><dt>1 2 3, Q</dt><dd>trocar de arma</dd><dt>4 ou G, 5</dt><dd>sacar granada, fumaça. Segure o botão esquerdo para puxar o pino e solte para arremessar; o direito joga perto. A mesma tecla guarda</dd><dt>B</dt><dd>comprar ou trocar de arma</dd><dt>E (segurar)</dt><dd>invadir ou desligar; nos zumbis, comprar, abrir e consertar janelas</dd><dt>V</dt><dd>facada rápida (só nos zumbis)</dd><dt>Tab</dt><dd>placar</dd></dl>`;
  // ── Lobby em 3D ──
  const telaLobby = document.createElement('div'); telaLobby.className = 'l-tela'; telaLobby.innerHTML = '<div class="l-ficha" aria-live="polite"><b></b><span></span></div><div class="l-botoes"></div>'; hud.append(telaLobby);
  const lobby = new Lobby(renderer), ficha = telaLobby.firstChild;
  const somLobby = { passa: () => audio.burst({ freq: 2600, type: 'bandpass', q: 6, gain: 0.07, dur: 0.03 }), clique: () => { audio.burst({ freq: 900, gain: 0.3, dur: 0.05 }); audio.burst({ freq: 2400, type: 'bandpass', q: 4, gain: 0.2, dur: 0.03, delay: 0.05 }); audio.tone({ freq: 150, to: 80, dur: 0.09, gain: 0.25 }); }, anda: () => audio.burst({ freq: 340, gain: 0.16, dur: 0.5 }), troca: () => { for (const [t, k] of [[0, 1700], [0.16, 1300], [0.27, 2300]]) audio.burst({ freq: k, type: 'bandpass', q: 2.5, gain: 0.3, dur: 0.05, delay: t }); } };
  const partida = () => lobby.estado({ mapa: mapaDaVez(), modo: kind, nivel: level });
  // No lobby, o que a partida vai usar fica pronto aos poucos: gente ou zumbis, um por vez, e por fim os shaders do mapa
  const elenco = new THREE.Group(), vestidos = []; let adiantaT = 0; const dispensa = () => { for (const c of vestidos.splice(0)) c.dispose(); };
  function adianta() {
    clearTimeout(adiantaT); adiantaT = setTimeout(() => {
      if (mode !== 'menu' || shell.abort.signal.aborted) return;
      if (kind === 'zumbis') { if (preparar()) return adianta(); } else { const c = proximoCorpo(elenco); if (c) { vestidos.push(c); return adianta(); } }
      if (map.compilado) return; map.compilado = true; vesteRebate(elenco); scene.add(elenco);
      shell.compila((r) => { const l = [r.compileAsync(scene, camera), vm.comTudo(() => r.compileAsync(vm.scene, vm.cam))]; elenco.removeFromParent(); return l; }).then(dispensa);
    }, 110);
  }
  function trocaMapa() { partida(); drop(); setTimeout(async () => { const id = mapaDaVez(); await aqueceSuperficies(renderer, ladoMapa(), id); if (shell.abort.signal.aborted || mode !== 'menu' || id !== mapaDaVez()) return; setMap(id); adianta(); }, 60); }
  lobby.liga(telaLobby.lastChild, on, {
    jogar: newGame, sair: exit, som: (n) => { audio.start(); somLobby[n](); }, pintou: () => { somLobby.troca(); vm.prepare(); },
    mapa: (k) => { if (k === mapaDaVez()) return; mapId = k; store.set('rodada.mapa', k); trocaMapa(); },
    modo: (k) => { const antes = mapaDaVez(); kind = k; store.set('rodada.modo', k); if (mapaDaVez() !== antes) trocaMapa(); else partida(); }, nivel: (k) => { level = k; store.set('rodada.nivel', k); partida(); },
    ajustes: () => { lobby.travado = true; menu(`<div class="u-card"><h2>Ajustes</h2>${settings()}<details><summary>Controles</summary>${keys()}</details><button class="primary" data-a="ok">Pronto</button></div>`, { ok: fechaAjustes }); },
    mudou: (anda) => { const r = lobby.resumo; ficha.hidden = !r; if (r) { text(ficha.children[0], r[0]); text(ficha.children[1], r[1]); } if (anda && telaLobby.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) setTimeout(() => foca(0, 1), 80); },
  });
  function fechaAjustes() { lobby.travado = false; ui.menu.hidden = true; }
  // Setas e controle andam entre as teclas visíveis
  function foca(dx, dy) {
    const L = [...telaLobby.querySelectorAll('.l-tecla:not([hidden])')], c = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, at = document.activeElement; if (!L.length) return;
    if (!L.includes(at)) { L[0].focus({ focusVisible: true }); return; } const [x, y] = c(at); let m = null, d = 1e9; for (const b of L) { if (b === at) continue; const [a, e] = c(b), u = (a - x) * dx + (e - y) * dy, v = Math.abs((a - x) * dy) + Math.abs((e - y) * dx); if (u < 6) continue; const k = u + v * 2.2; if (k < d) { d = k; m = b; } } m?.focus({ focusVisible: true });
  }
  on(window, 'keydown', (e) => { if (mode !== 'menu') return; if (e.code === 'Escape') { if (lobby.travado) fechaAjustes(); else if (lobby.aberta) lobby.fecha(); else if (lobby.parada !== 'base') lobby.vai('base'); return; } if (lobby.travado) return; const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (d) { e.preventDefault(); foca(...d); } });
  let puxa = null;
  on(telaLobby, 'pointerdown', (e) => { if (lobby.aberta && !e.target.closest('button')) { puxa = [e.clientX, e.clientY]; lobby.arrasta = true; telaLobby.setPointerCapture(e.pointerId); } });
  on(telaLobby, 'pointermove', (e) => { if (!puxa) return; lobby.gira(e.clientX - puxa[0], e.clientY - puxa[1]); puxa = [e.clientX, e.clientY]; });
  for (const ev of ['pointerup', 'pointercancel']) on(telaLobby, ev, () => { puxa = null; lobby.arrasta = false; });
  on(telaLobby, 'wheel', (e) => { if (!lobby.aberta) return; lobby.zoom = clamp(lobby.zoom - Math.sign(e.deltaY) * 0.08, 0.7, 1.6); e.preventDefault(); });
  function showMenu() {
    mode = 'menu'; shell.nitidez(input.toque);
    ui.hud.hidden = ui.menu.hidden = true; telaLobby.hidden = false; lobby.travado = false;
    toggleBuy(false); palco?.pausa(true); partida(); adianta(); tema(lobby.sol, { ...lobby.look, tint: '#ffffff', shadow: '#000000' });
    if (lobby.parada !== 'base') lobby.vai('base');
  }
  function drop() { for (const l of [bodies, mortos]) { for (const b of l.values()) b.dispose(); l.clear(); } tapado.moveis = []; palco?.dispose(); painel?.dispose(); palco = painel = null; game = null; sobra = 0; }
  // Uma peça de cada efeito: vai para a placa de vídeo ao abrir a partida, não no primeiro tiro
  function efeitos() {
    const g = new THREE.Group(); ef.amostra(map.def.horda ? map.janelas[0].dentro : new THREE.Vector3(map.sites.A.x, 1, map.sites.A.z)); ef.passo(0.001, camera); shell.post.aquece();
    g.add(...Object.values(nadeMolde).map((m) => m.clone()));
    return g;
  }
  // A partida abre em pedaços, com a barra andando. Antes era tudo de uma vez, e o navegador parecia travado
  const respira = () => new Promise((ok) => { const f = () => { clearTimeout(t); setTimeout(ok); }, t = setTimeout(f, 120); requestAnimationFrame(f); });
  const abre = document.createElement('div'); abre.className = 'u-abre'; abre.hidden = true; abre.role = 'status'; abre.innerHTML = '<h2></h2><p></p><i><b></b></i>'; hud.append(abre);
  const passo = async (k) => { abre.lastChild.firstChild.style.scale = `${k} 1`; await respira(); return shell.abort.signal.aborted; };
  function newGame() { return abrePartida().catch((e) => { console.error(e); abre.hidden = true; shell.carregando = false; showMenu(); }); }
  async function abrePartida() {
    if (mode === 'abre') return; mode = 'abre'; shell.carregando = true; shell.nitidez(false);
    ui.menu.hidden = ui.hud.hidden = true; abre.children[0].textContent = MAPS[mapaDaVez()].name; abre.children[1].textContent = MODES[kind].name; abre.lastChild.firstChild.style.scale = '0 1'; abre.hidden = false;
    document.activeElement?.blur(); if (kind !== 'rodadas') input.lock(); shell.telaCheia(true); // o navegador só prende o mouse logo depois do clique. Rodadas começa pela loja, com o mouse solto
    if (await passo(0.04)) return; drop(); clearFx(); await poeMapa(mapaDaVez()); if (shell.abort.signal.aborted) return; tema(map.sun, map.theme.look); telaLobby.hidden = true;
    if (await passo(0.2)) return; const some = await (kind === 'zumbis' ? novaHorda() : novaPartida()); if (!some) return; // saiu do jogo no meio
    const [limpa, extra] = some; troca.agora(leveza()); shell.post.poeLeve(LEVE.on); await shell.compila((r) => [r.compileAsync(scene, camera), vm.comTudo(() => r.compileAsync(vm.scene, vm.cam))], (k) => { abre.lastChild.firstChild.style.scale = `${0.5 + k * 0.4} 1`; });
    audio.start(); while (SomArmas.prepara(audio.ctx?.sampleRate, 40)) if (await passo(0.91)) return;
    if (await passo(0.92)) return; shell.enviar(scene, camera, [(r) => vm.aquece(r)]); extra.removeFromParent(); ef.limpa(); limpa?.(); tranco.zera(); som.map = null;
    abre.hidden = true; shell.carregando = false; if (kind === 'rodadas') toggleBuy(true); resume();
  }
  async function novaPartida() {
    game = new Game(map, emit, level, kind);
    // Cada partida sorteia oito pinturas para os bots: variedade sem encher a memória de vídeo
    const pool = Object.keys(SKINS).filter((k) => k !== 'original').sort(() => Math.random() - 0.5).slice(0, 8);
    let k = 0; for (const f of game.fighters) {
      if (await passo(0.2 + (0.18 * k++) / game.fighters.length)) return;
      if (!f.isPlayer) { const l = {}, any = (o) => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; }, knife = any(KNIVES); f.skins = (id) => (l[id] ??= { skin: Math.random() < 0.6 ? pool[Math.floor(Math.random() * 8)] : 'original', knife: id === 'faca' ? knife : undefined }); }
      const c = new Corpo(f.team, scene, f.skins, bodies.size); vesteRebate(c.root); bodies.set(f, c); const q = (c.movel = tapado.movel(c.root, f.pos, 1.3, 2.1)), corpo = q.l.slice(); c.aoArmar = (g) => { q.l = corpo.slice(); g.traverse((o) => { if (o.isMesh) { tapado.vigia(o).tapado = q.estava; q.l.push(o); } }); };
    }
    game.begin();
    const tudo = efeitos(); // e as armas de todo mundo
    for (const f of game.fighters) if (!f.isPlayer) { if (await passo(0.38 + (0.12 * (k++ - game.fighters.length)) / game.fighters.length)) return; for (const id of Object.keys(WEAPONS)) tudo.add(buildGun(id, true, { ...f.skins(id), longe: true })); }
    scene.add(tudo); return [null, tudo];
  }
  async function novaHorda() {
    for (let k = 0; preparar(); k++) if (await passo(0.2 + 0.25 * (1 - 0.8 ** k))) return;
    game = new Horda(map, emit, level); radarImg = map.radar(8); recorde = store.get('rodada.zumbis', 0);
    painel = new Painel(ui.hud); palco = new Palco({ map, audio, at, puff, addFx, muzzle, clarao: () => painel?.clarao() });
    for (const s of PINTURA_FORJA) if (s) vm.get('vento', { skin: s }); vm.faca = { skin: SKINS[inv.skin('faca')] ? inv.skin('faca') : 'original', knife: inv.knife };
    game.begin(); palco.update(0.016, game);
    // Um de cada visual entra só para a placa de vídeo receber tudo agora, e não no meio da horda
    const amostra = visuais().map(([t, i]) => new CorpoZumbi(new Zumbi(map, t, 1, 1, map.janelas[0]), scene, i)), itens = ['municao', 'dobro'].map((tipo) => ({ tipo, pos: map.janelas[0].toca, t: 9 })); for (const i of itens) palco.item(i);
    const fx0 = efeitos(); scene.add(fx0); return [() => { for (const c of amostra) c.dispose(); for (const i of itens) i.fim = true; }, fx0];
  }
  function resume() {
    mode = 'play'; shell.nitidez(false); palco?.pausa(false);
    ui.menu.hidden = true;
    ui.hud.hidden = false;
    document.activeElement?.blur();
    if (!buyOpen) input.lock();
    shell.telaCheia(true);
  }
  input.jogando = () => mode === 'play' || mode === 'abre';
  function showPause() {
    if (mode !== 'play') return;
    mode = 'pause'; palco?.pausa(true);
    toque.solta(); input.unlock();
    menu(`<div class="u-card"><h2>Pausado</h2><button class="primary" data-a="go">Continuar</button>${settings()}<details><summary>Controles</summary>${keys()}</details><button data-a="quit">Sair da partida</button><button class="quiet" data-a="exit">Voltar para a biblioteca</button></div>`, { go: resume, quit: showMenu, exit });
  }
  function showOver() {
    mode = 'over'; palco?.pausa(true);
    toque.solta(); input.unlock();
    if (game.horda) {
      const r = game.round, antes = recorde, novo = r > antes;
      menu(`<div class="u-card"><h2>${novo && antes ? 'Novo recorde' : 'Fim da linha'}</h2><p>Você resistiu até a rodada ${r}. ${novo ? (antes ? `O recorde anterior era a rodada ${antes}.` : 'É o seu primeiro recorde.') : `Seu recorde é a rodada ${antes}.`}</p>${painel.resumo(game)}<button class="primary" data-a="go">Jogar de novo</button><button data-a="quit">Menu</button></div>`, { go: newGame, quit: showMenu });
      return;
    }
    if (game.ffa) {
      const pos = game.top().indexOf(game.player) + 1, best = Math.max(store.get('rodada.melhor', 0), game.player.kills);
      store.set('rodada.melhor', best);
      menu(`<div class="u-card"><h2>${pos === 1 ? 'Vitória' : pos + 'º lugar'}</h2><p>${game.player.kills} abates. Seu melhor: ${best}.</p>${table()}<button class="primary" data-a="go">Jogar de novo</button><button data-a="quit">Menu</button></div>`, { go: newGame, quit: showMenu });
      return;
    }
    const { mare, brasa } = game.score;
    if (mare > brasa) store.set('rodada.vitorias', store.get('rodada.vitorias', 0) + 1);
    menu(`<div class="u-card"><h2>${mare > brasa ? 'Vitória' : mare < brasa ? 'Derrota' : 'Empate'}</h2><p class="u-final"><b class="mare">${mare}</b> a <b class="brasa">${brasa}</b></p>${table()}<button class="primary" data-a="go">Jogar de novo</button><button data-a="quit">Menu</button></div>`, { go: newGame, quit: showMenu });
  }
  on(document, 'visibilitychange', () => { if (document.hidden) showPause(); }); // atendeu uma ligação, trocou de aplicativo
  input.onLockChange = (l) => { if (!l && mode === 'play' && !buyOpen) showPause(); };
  on(renderer.domElement, 'mousedown', () => { if (mode === 'play' && !buyOpen && !input.locked) input.lock(); });

  function toggleBuy(open) {
    if (open && (!game || (!game.ffa && (game.phase !== 'buy' || !game.player.alive)))) return;
    const was = buyOpen;
    buyOpen = open;
    ui.buy.hidden = !open;
    if (open) { coluna = 0; toque.solta(); input.unlock(); drawBuy(); } else if (was && mode === 'play') input.lock();
  }
  // Menu de compra: colunas numeradas, com a silhueta de cada arma. No teclado, dois números bastam: 4 e 2 compra a segunda dos rifles
  let coluna = 0;
  const LOJA = [['Equipamento', ['colete', 'capacete']], ['Pistolas', ['vento', 'cochicho', 'trovao']], ['Médias', ['marimbondo', 'brisa', 'tranco', 'muralha']], ['Rifles', ['agulha', 'marreta', 'falcao', 'sombra', 'lince', 'arpao']], ['Granadas', ['granada', 'fumaca']]];
  const prateleiras = () => (game.ffa ? LOJA.filter(([, l]) => WEAPONS[l[0]]) : LOJA);
  function drawBuy() {
    const p = game.player, preco = (n) => (n ? '$ ' + n.toLocaleString('pt-BR') : 'Grátis'), item = (id, i) => {
      const w = WEAPONS[id] || GEAR[id], own = WEAPONS[id] ? p.guns[w.slot]?.id === id : id === 'colete' ? p.armor >= 100 : id === 'capacete' ? p.helmet && p.armor >= 100 : p[id], caro = !game.ffa && p.money < w.price;
      return `<button data-id="${id}" class="${own ? 'tem' : caro ? 'caro' : ''}" ${own || caro ? 'disabled' : ''}>${icone(id)}<kbd>${i + 1}</kbd><b>${w.name}</b><span>${own ? 'Com você' : game.ffa ? '' : preco(w.price)}</span></button>`;
    };
    ui.buy.innerHTML = `<div class="u-buyhead"><h2>${game.ffa ? 'Armas' : 'Comprar'}</h2><b>${game.ffa ? '' : '$ ' + p.money.toLocaleString('pt-BR')}</b><button class="close">Fechar${input.toque ? '' : ' (B)'}</button></div>
      <div class="u-shop${coluna ? ' escolhe' : ''}">${prateleiras().map(([nome, l], i) => `<section class="${coluna === i + 1 ? 'vez' : ''}"><h3><kbd>${i + 1}</kbd>${nome}</h3>${l.map(item).join('')}</section>`).join('')}</div>`;
    for (const b of ui.buy.querySelectorAll('[data-id]')) on(b, 'click', () => compra(b.dataset.id));
    on(ui.buy.querySelector('.close'), 'click', () => toggleBuy(false));
  }
  function compra(id) { if (!game.buy(id)) return void audio.tone({ freq: 240, to: 190, dur: 0.1, gain: 0.12 }); coluna = 0; audio.tone({ freq: 700, to: 1050, dur: 0.1, gain: 0.2 }); game.ffa ? toggleBuy(false) : drawBuy(); }
  function escolheLoja(n) { const l = prateleiras(); if (!coluna) { if (l[n - 1]) coluna = n; } else { const id = l[coluna - 1][1][n - 1]; if (id) return compra(id); coluna = 0; } audio.tone({ freq: 520, dur: 0.04, gain: 0.08 }); drawBuy(); }
  function table() {
    if (game.horda) return painel.resumo(game);
    if (game.ffa) return `<table><thead><tr><th></th><th>Abates</th><th>Mortes</th></tr></thead><tbody>${game.top().map((f, i) => `<tr class="${f.isPlayer ? 'me' : ''}"><td>${i + 1}. ${f.name}</td><td>${f.kills}</td><td>${f.deaths}</td></tr>`).join('')}</tbody></table>`;
    const rows = (t) => game.fighters.filter((f) => f.team === t).sort((a, b) => b.kills - a.kills).map((f) => `<tr class="${f.isPlayer ? 'me' : ''} ${f.alive ? '' : 'dead'}"><td>${f.name}</td><td>${f.kills}</td><td>${f.deaths}</td><td>${t === 'mare' ? '$ ' + f.money : ''}</td></tr>`).join('');
    return `<table><thead><tr><th></th><th>Abates</th><th>Mortes</th><th>Dinheiro</th></tr></thead>${['mare', 'brasa'].map((t) => `<tbody class="${t}"><tr><th colspan="4">${TEAM[t]}</th></tr>${rows(t)}</tbody>`).join('')}</table>`;
  }

  function drawRadar(v) {
    const S = 320, x = radar, k = 8 / CELL, spot = (f) => !game.ffa && game.brains.some((b) => b.f.team === 'mare' && b.f.alive && b.target === f && b.lost < 0.5);
    x.clearRect(0, 0, S, S);
    x.save(); x.beginPath(); x.roundRect(0, 0, S, S, 22); x.clip();
    x.fillStyle = 'rgba(29,26,34,.72)'; x.fillRect(0, 0, S, S);
    x.translate(S / 2, S / 2); x.rotate(v.yaw); x.scale(1.5, 1.5); x.translate(-(v.pos.x + map.w2) * k, -(v.pos.z + map.d2) * k);
    x.drawImage(radarImg, 0, 0, map.cols * 8, map.rows * 8);
    if (game.horda) painel.radar(x, map, game, k);
    for (const f of game.fighters) {
      if (!f.alive || (f !== v && (game.ffa || f.team !== 'mare') && !spot(f) && f.sinceShot > 0.6)) continue;
      x.save(); x.translate((f.pos.x + map.w2) * k, (f.pos.z + map.d2) * k); x.rotate(-f.yaw);
      x.fillStyle = f === v ? '#fff' : TEAM_COLOR[f.team]; x.strokeStyle = '#1d1a22'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(0, -9); x.lineTo(5.5, 5); x.lineTo(-5.5, 5); x.closePath(); x.fill(); x.stroke(); x.restore();
    }
    x.restore();
  }

  /** F: olha a arma. De novo, no meio: tira o carregador, confere e devolve */
  function olhaArma() {
    const q = vm.inspect(); if (!q) return; audio.burst({ freq: 900, type: 'bandpass', gain: 0.1, dur: 0.12 });
    if (q === 'pente') for (const [i, t] of vm.anima.inspecao.estala.entries()) depois(t, () => { if (vm.olhando && vm.anima.exame === 'pente') audio.burst({ freq: i ? 1100 : 1500, type: 'bandpass', q: 3, gain: 0.4, dur: 0.05 }); });
  }

  let avisouCtrl = false, avisouPino = false, restoX = 0, restoY = 0;
  function playerInput(dt) {
    const p = game.player, w = p.weapon;
    const s = 0.0022 * (input.toque ? optToque.sens : sens) * Math.pow(Math.tan((fovMira * Math.PI) / 360) / 0.7536, 0.85); // com zoom, o mouse fica proporcionalmente mais fino
    if (input.toque) toque.olha(dt, p, game, s);
    // Mouse suave (0 = direto, o padrão): o movimento chega inteiro, só que espalhado em alguns milissegundos
    const k = suave && !input.toque ? 1 - Math.exp(-dt / (suave * 0.045)) : 1; restoX += input.dx; restoY += input.dy; const gx = restoX * k, gy = restoY * k; restoX -= gx; restoY -= gy;
    p.yaw -= gx * s; p.pitch = clamp(p.pitch - gy * s, -1.53, 1.53);
    if (input.freeLook) { p.yaw += (input.down('ArrowLeft') - input.down('ArrowRight')) * dt * 2.4; p.pitch = clamp(p.pitch + (input.down('ArrowUp') - input.down('ArrowDown')) * dt * 1.6, -1.53, 1.53); }
    if (input.pressed('ControlLeft') && !input.ctrlLivre && !avisouCtrl) { avisouCtrl = true; say('Agache com C', 'O Ctrl só funciona em tela cheia, senão Ctrl + W fecha a aba'); }
    if (input.pressed('KeyB')) toggleBuy(!buyOpen);
    if (!p.alive) { if (input.pressed('Mouse0')) spect++; return; }
    if (input.pressed('Space') && !buyOpen) p.askJump(); // um pulo por toque: segurar a tecla não emenda
    if (buyOpen) { p.mira = false; for (let n = 1; n < 10; n++) if (input.pressed('Digit' + n)) escolheLoja(n); return; }
    const swap = (n) => { if (p.lanca) return; if (input.toque && n !== p.slot) p.mira = false; game.equip(p, n); };
    if (input.pressed('Digit1')) swap(1);
    if (input.pressed('Digit2')) swap(2);
    if (input.pressed('Digit3')) swap(3);
    if (input.pressed('KeyQ')) swap(p.slot > 3 ? p.arma : p.last || p.slot);
    if (input.wheel) { const l = [1, 2, 3].filter((n) => p.guns[n]), i = l.indexOf(p.slot); swap(p.slot > 3 ? p.arma : l[(i + Math.sign(input.wheel) + l.length) % l.length]); }
    for (const [n, ...t] of [[4, 'Digit4', 'KeyG'], [5, 'Digit5']]) if (input.pressed(...t)) { // saca a granada; a mesma tecla guarda
      swap(p.slot === n ? p.arma : n); if (p.slot === n && !avisouPino) { avisouPino = true; say(`${p.weapon.name} na mão`, input.toque ? 'Segure Atirar para puxar o pino e solte para arremessar' : 'Segure o botão esquerdo para puxar o pino e solte para arremessar. O direito joga perto', 5); }
    }
    if (p.weapon.nade) { p.mira = false; game.armaNade(p, p.use > 0 ? 0 : input.pressed('Mouse0') ? 1 : input.pressed('Mouse2') ? 2 : 0, input.buttons.has(0) || input.buttons.has(2)); if (game.horda && input.pressed('KeyV')) game.facada(p); return; }
    if (input.pressed('KeyF') && !p.reloading && !p.ads) olhaArma();
    if (w.melee && input.buttons.has(2) && p.use <= 0) game.fire(p, true);
    if (game.horda && input.pressed('KeyV')) { game.facada(p); return; }
    if (input.pressed('KeyR')) game.reload(p);
    if (!w.melee) { // segura o botão direito para mirar (ou clica, se preferir nos ajustes)
      const antes = p.mira; if (opt.mira === 'clique' || input.toque) { if (input.pressed('Mouse2')) { p.mira = !p.mira; if (p.mira) toque.puxa = 0.16; } } else p.mira = input.buttons.has(2);
      if (p.mira !== antes) audio.burst({ freq: p.mira ? 1500 : 900, type: 'bandpass', q: 0.9, gain: 0.09, dur: 0.07 });
    } else p.mira = false;
    if (p.use <= 0 && ((input.toque && toque.vendo > 0.12) || (w.auto || w.melee ? input.buttons.has(0) : input.pressed('Mouse0')))) game.fire(p);
  }
  // `falta`: quanto do giro deste quadro ainda não aconteceu. Assim o strafe no ar rende igual a 40 ou a 240 quadros
  function movePlayer(dt, falta) {
    const p = game.player;
    if (!p.alive) return;
    const f = input.down('KeyW') - input.down('KeyS') + toque.z, r = input.down('KeyD') - input.down('KeyA') + toque.x, s = Math.sin(p.yaw - falta), c = Math.cos(p.yaw - falta), frozen = game.phase === 'buy' || buyOpen;
    p.move(dt, frozen ? 0 : -s * f + c * r, frozen ? 0 : -c * f - s * r, { walk: input.down('ShiftLeft', 'ShiftRight') || toque.manso, duck: toque.baixo || input.down('KeyC') || (input.ctrlLivre && input.down('ControlLeft')) });
  }

  function updateView(dt, t) {
    const v = viewed(), own = v === game.player && v.alive;
    tranco.passo(dt);
    const ads = own ? sua(v.ads) : 0, pn = lerp(0.55, 1, ads), M = MIRA[v.gun.id]; // mirando, a câmera segue o recuo inteiro: o ponto está sempre onde o tiro vai
    if (v.hopped) { vm.jump(); olhos.pula(); }
    if (v.landed) { vm.land(v.landed); olhos.pousa(v.landed); }
    sinais.le(dt, v); olhos.update(dt, sinais, ads, v.alive ? opt.balanco : 0);
    const alto = 1.64 - v.crouch * 0.5; // a mesma altura de onde o tiro sai (Fighter.eye)
    camera.position.set(v.vis.x + olhos.x, v.vis.y + (v.alive ? alto + olhos.y : Math.max(0.28, alto - v.fall * 1.4)), v.vis.z + olhos.z);
    camera.rotation.set(v.pitch + v.punch.y * pn + tranco.cima.x * (1 - ads) + olhos.pitch, v.yaw + v.punch.x * pn, v.alive ? olhos.roll + tranco.gira.x * (1 - ads * 0.5) : v.fall * 0.5);
    if (treme > 0.002) { treme *= Math.exp(-dt * 5.5); const k = treme * treme * 0.05; camera.rotation.x += Math.sin(t * 71) * k; camera.rotation.y += Math.sin(t * 57 + 1) * k * 0.6; camera.rotation.z += Math.sin(t * 63 + 2) * k; } // explosão perto sacode a vista
    const luneta = v.scoped && own; if (luneta !== lunetaAntes) { lunetaAntes = luneta; shell.post.cutBlur(); }
    const largo = camera.aspect < 1 ? 92 : 74; // celular em pé: abre mais, senão os lados somem
    fovMira = luneta ? M.fov : v.weapon.scope ? largo - ads * 22 : lerp(largo, M?.fov || largo, ads); // a sensibilidade segue este, sem o tranco nem a abertura da corrida
    camera.fov = fovMira + (luneta ? 0 : olhos.fov + (v.weapon.scope ? 0 : tranco.tras.x * 28 * (1 - ads * 0.6))); shell.post.look.vignette = vinheta + ads * 0.16;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(); camera.getWorldDirection(frente); som.ouvinte(dt, camera.position, camera.rotation.y, map, shell.level < 2 || input.toque);
    Boneco.zoom = shell.level > 1 ? Math.max(0.35, Math.tan((camera.fov * Math.PI) / 360) / 0.7536) : 1;
    quadroCam.setFromProjectionMatrix(olhar.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); tapado.passo(camera); olhou = true;
    for (const [f, b] of bodies) { b.follow(f, dt, camera.position, f !== v && naTela(b.movel)); b.root.visible = f !== v; }
    if (game.horda) { quadro++; for (const [z, b] of mortos) if (!game.zumbis.includes(z)) { tapado.tira(b.root); b.dispose(); mortos.delete(z); } const D = (z) => (z.alive ? 0 : 50) + camera.position.distanceToSquared(z.pos); [...mortos].sort((a, b) => D(a[0]) - D(b[0])).forEach(([z, b], i) => b.follow(z, dt, camera.position, quadro, i, naTela(b.movel))); palco.update(dt, game); vozes(dt); }
    muzzle.intensity = damp(muzzle.intensity, 0, 40, dt);

    if (v !== lastView) { lastView = v; ef.calor = 0; shell.post.cutBlur(); }
    if ((sunT -= dt) <= 0) { sunT = 0.12; sunlit = map.ray(camera.position, vm.sunDir, 60).dist >= 60 ? 1 : 0; }
    vm.update(dt, v, camera, sunlit, sinais);
    vm.root.visible = v.alive && !(v.scoped && own);
    ef.cano(dt, v.sinceShot > 0.22, (o) => (vm.root.visible && !v.weapon.melee && ads < 0.5 ? vm.boca(camera, o) : null));
    ui.scope.hidden = !(v.scoped && own);

    for (const f of game.fighters) sonsDosPes(f, f === v);
  }

  // ── Pés: calcanhar grave, sola aguda, e cada piso com o seu timbre [grave, agudo, quanto de agudo, nota do que é oco] ──
  const PISO = { concreto: [330, 1500, 0.3], pedra: [360, 1900, 0.36], tijolo: [340, 1600, 0.3], reboco: [330, 1500, 0.3], madeira: [260, 900, 0.25, 135], metal: [420, 2600, 0.4, 210], chapa: [400, 2400, 0.4, 190], papelao: [220, 700, 0.2, 110], borracha: [240, 600, 0.12] };
  function sonsDosPes(f, meu) {
    const { pisou, landed, hopped } = f; f.pisou = f.landed = 0; f.hopped = false;
    if (!f.alive || !(pisou || landed || hopped)) return;
    const mudo = MOV.corrida * MOV.barulho * (f.folego || 1), corre = pisou > mudo; if (!corre && !landed && !hopped) return; // andando em silêncio ninguém ouve
    const s = meu ? { gain: 1, pan: 0 } : at(f.pos, 24), [g, a, k, oco] = PISO[feitoDe(f.sola)] || PISO.concreto, solta = 0.92 + Math.random() * 0.16;
    if (corre && !landed) {
      const forca = (0.6 + 0.4 * clamp((pisou - mudo) / 2, 0, 1)) * s.gain * (meu ? 0.24 : 0.6), pan = clamp(s.pan + (Math.floor(f.passada) % 2 ? -0.08 : 0.08), -1, 1); // par = pé direito
      audio.burst({ freq: g * solta, gain: forca, dur: 0.075, pan }); audio.burst({ freq: a * solta, type: 'bandpass', gain: forca * k, dur: 0.045, pan, delay: 0.028 });
      if (oco) audio.tone({ freq: oco * solta, to: oco * 0.7, dur: 0.07, gain: forca * 0.3, pan });
    }
    if (landed) {
      const forca = clamp(landed / 9, 0.3, 1.2) * s.gain * 0.75;
      audio.burst({ freq: g * 0.75, gain: forca, dur: 0.15, pan: s.pan }); audio.tone({ freq: oco || 95, to: 45, dur: 0.12, gain: forca * 0.6, pan: s.pan }); audio.burst({ freq: a, type: 'bandpass', gain: forca * k, dur: 0.07, pan: s.pan, delay: 0.035 });
    }
    if (hopped) audio.burst({ freq: 520, gain: 0.2 * s.gain, dur: 0.08, pan: s.pan });
  }

  function updateHud(dt) {
    const v = viewed(), p = game.player, w = v.weapon, g = v.gun;
    if (game.horda) painel.update(game, dt);
    else if (game.ffa) { const l = game.top(), me = l.indexOf(p) + 1, r = l[0] === p ? l[1] : l[0]; text($('.u-top .mare b'), p.kills); text($('.u-top .mare span'), me + 'º lugar'); text($('.u-top .brasa b'), r.kills); text($('.u-top .brasa span'), r.name); }
    else for (const t of ['mare', 'brasa']) { text($(`.u-top .${t} b`), game.score[t]); text($(`.u-top .${t} span`), game.fighters.filter((f) => f.team === t && f.alive).length + ' vivos'); }
    const s = Math.max(0, Math.ceil(game.time));
    text(ui.clock, game.phase === 'end' ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    ui.clock.classList.toggle('hot', !!game.hack);
    text($('.u-hp b'), Math.ceil(v.hp)); text($('.u-ar b'), Math.ceil(v.armor));
    text(ui.money, game.ffa ? (p.alive ? (p.safe > 0 ? 'Protegido' : '') : `Volta em ${Math.max(1, Math.ceil(p.back))}`) : '$ ' + p.money.toLocaleString('pt-BR'));
    text($('.u-ammo b'), w.nade ? v[w.nade] : w.melee ? '' : g.ammo); text($('.u-ammo span'), w.melee ? '' : '/ ' + g.reserve);
    text(ui.gun, game.horda ? painel.arma(g) : v === p ? w.name : `${v.name}: ${w.name}`);
    // O que está na bolsa, em silhueta: a da mão acesa, as outras apagadas
    const bolsa = [v.guns[1]?.id, v.guns[2]?.id, v.slot, p.granada, p.fumaca, inv.knife].join();
    if (ui.slots.dataset.b !== bolsa) { ui.slots.dataset.b = bolsa; ui.slots.innerHTML = [1, 2, 3].filter((n) => v.guns[n]).map((n) => `<span class="${v.slot === n ? 'usa' : ''}">${icone(v.guns[n].id, v === p ? inv.knife : 'tatica')}<kbd>${n}</kbd></span>`).join('') + `<span class="gr${v.slot > 3 ? ' n' + v.slot : ''}">${p.granada ? `${p.granada > 1 ? `<b>${p.granada}</b>` : ''}${icone('granada')}<kbd>4</kbd>` : ''}${p.fumaca ? `${icone('fumaca')}<kbd>5</kbd>` : ''}</span>`; }
    // A mira abre conforme a imprecisão real da arma
    const gap = 3 + (v.inaccuracy() + (w.cone || 0)) * (innerHeight / 2) / Math.tan((camera.fov * Math.PI) / 360);
    ui.cross.hidden = !v.alive || !!w.scope; ui.cross.style.opacity = v === p ? clamp(1 - v.ads * 2.4, 0, 1) : 1;
    crossBars.forEach((b, i) => (b.style.transform = `rotate(${i * 90}deg) translateY(${-Math.min(gap, 90)}px)`));
    hitT -= dt; ui.hit.style.opacity = clamp(hitT / 0.09, 0, 1) * 0.85;
    ui.hurt.style.opacity = Math.max(p.hp < (game.horda ? p.vidaMax * 0.55 : 25) && p.alive ? (game.horda ? 0.75 : 0.3) : 0, ui.hurt.style.opacity - dt * 1.4);
    hurtDirs = hurtDirs.filter((h) => { h.t -= dt; if (h.t <= 0) { h.el.remove(); return false; } const a = Math.atan2(-(h.by.pos.x - p.pos.x), -(h.by.pos.z - p.pos.z)) - p.yaw; h.el.style.transform = `rotate(${-a}rad) translateY(-150px)`; h.el.style.opacity = h.t; return true; });
    if (msgT > 0 && (msgT -= dt) <= 0) ui.msg.classList.remove('show');
    const need = game.hack ? RULES.stopHold : RULES.hackHold;
    ui.use.hidden = !(v.use > 0);
    if (v.use > 0) { text(ui.use.firstChild, game.hack ? 'Desligando' : 'Invadindo'); ui.use.querySelector('em').style.width = (v.use / need) * 100 + '%'; }
    if (game.horda) { const c = game.conserta / (0.75 * (p.bebidas.has('mate') ? 0.5 : 1)); ui.use.hidden = !c; if (c) { text(ui.use.firstChild, 'Consertando'); ui.use.querySelector('em').style.width = c * 100 + '%'; } }
    const near = !game.ffa && !game.horda && p.alive && game.phase === 'live' && !p.use && ['A', 'B'].some((k) => Math.hypot(map.sites[k].x - p.pos.x, map.sites[k].z - p.pos.z) < RULES.reach && (p.team === game.attack ? !game.hack : game.hack?.site === k));
    if (hud.classList.contains('dedo') !== input.toque) hud.classList.toggle('dedo', input.toque);
    if (input.toque) {
      const D = game.horda && p.alive ? game.descreve(game.perto) : null;
      toque.mostra({ p, facada: game.horda, usar: D ? (D.solto ? 'Consertar' : !D.pode ? '' : D.preco ? 'Comprar' : /^Pegar/.test(D.texto) ? 'Pegar' : 'Ligar') : near || p.use > 0 ? (game.hack ? 'Desligar' : 'Invadir') : '', loja: buyOpen || !p.alive || game.horda ? '' : game.ffa ? 'Armas' : game.phase === 'buy' ? 'Comprar' : '' });
      text(ui.hint, innerHeight > innerWidth && !buyOpen && (game.phase === 'buy' || p.safe > 0) ? 'Vire o celular para enxergar mais' : '');
    } else text(ui.hint, near ? `Segure E para ${game.hack ? 'desligar' : 'invadir'}` : game.phase === 'buy' && !buyOpen && p.alive ? 'B abre a loja' : !input.locked && !buyOpen ? 'Clique para prender o mouse' : '');
    drawRadar(v);
    const show = input.down('Tab');
    if (show !== scoreHold) { scoreHold = show; ui.score.hidden = !show; if (show) ui.score.innerHTML = table(); }
  }

  await poeMapa(mapaDaVez()); lobby.poeMapa(map);
  showMenu();
  const tece = () => { if (!shell.abort.signal.aborted && SomArmas.prepara(audio.ctx?.sampleRate, 8)) setTimeout(tece, 40); }; tece(); // os sons das armas vão ficando prontos no lobby
  shell.run((dt, t) => {
    let giro = 0;
    if (mode === 'abre') return; // a tela de abertura cobre tudo
    if (mode === 'play') {
      if (input.pressed('Escape', 'KeyP')) { if (buyOpen) toggleBuy(false); else showPause(); }
      if (mode === 'play') { const antes = game.player.yaw; playerInput(dt); giro = wrapAngle(game.player.yaw - antes); }
    }
    // Com jogo pausado, os bots esperam
    if (game && mode === 'play') {
      // Física em passos fixos de 1/128 s, seja qual for o FPS: o resto fica para o quadro seguinte, e a imagem mostra o ponto entre os dois últimos passos, por isso não treme
      sobra = Math.min(sobra + dt, 0.1); usou ||= input.pressed('KeyE');
      for (let n = Math.floor(sobra / PASSO), i = 1; i <= n && mode === 'play'; i++) { sobra -= PASSO; game.marca(); movePlayer(PASSO, giro * (1 - i / n)); game.step(PASSO, input.down('KeyE') || usou); usou = false; }
      game?.mostra(clamp(sobra / PASSO, 0, 1)); map.vistos.mostra(map.mundo.alfa);
      if (game.hack && game.phase === 'live' && (beep -= dt) <= 0) { beep = clamp(game.time / 26, 0.12, 1); const s = at(map.sites[game.hack.site], 60); audio.tone({ freq: 1500, dur: 0.06, gain: 0.35 * s.gain, pan: s.pan, type: 'square' }); }
    }
    for (const k in map.terminals) { const h = game?.hack?.site === k; map.terminals[k].forEach((m, i) => { m.emissive.set(h ? 0xff3b1f : 0x4be08a); m.emissiveIntensity = (i ? 5 : 1.6) * (h ? 1 + 0.7 * Math.sin(t * 12) : 1); }); }
    if (game && mode !== 'menu') {
      if (mode === 'play') { updateView(dt, t); updateHud(dt); }
    }
    const fdt = mode === 'pause' ? 0 : dt;
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.life -= fdt;
      if (f.life <= 0) { scene.remove(f.obj); f.obj.material?.dispose(); fx.splice(i, 1); } else f.update(f.life / f.max, fdt, f.max - f.life);
    }
    if (game && mode !== 'menu') { ef.qualidade = shell.level; ef.passo(fdt, camera, muzzle); fumo.passo(fdt, game.smokes, shell.level); }
    if (game) {
      for (const n of game.nades) { if (!nadeMeshes.has(n)) { const m = nadeMolde[n.type].clone(); scene.add(m); nadeMeshes.set(n, m); } const m = nadeMeshes.get(n), k = game.alfa ?? 1; m.position.lerpVectors(n.apos, n.pos, k); m.quaternion.slerpQuaternions(n.aq, n.q, k);
        if (n.de) { const e = Math.min(1, (n.sai += fdt * 5)); m.position.lerpVectors(n.de, m.position, sua(e)); m.scale.setScalar(0.6 + 0.4 * e); if (e === 1) n.de = null; } // da mão até o arco de verdade
      }
      for (const [n, m] of nadeMeshes) if (!game.nades.includes(n)) { scene.remove(m); nadeMeshes.delete(n); }
    }
    if (scene && !shell.parado) troca.passo(leveza(), shell.post.main, dt); shell.post.poeLeve(LEVE.on); shell.trocando = LEVE.on !== leveza();
    if (mode === 'menu') { fumo.U.n.value = 0; luz.arma = null; luz.foco.f = 0; luz.postes(lobby.cam, []); const e = shell.el; lobby.update(dt, e.clientWidth || innerWidth, e.clientHeight || innerHeight); desliga(); shell.post.render(lobby.cena, lobby.cam, dt, t); return; }
    religa();
    const arms = game && mode !== 'menu' && vm.root.visible; vm.leve(LEVE.on); if (arms) vm.filtro(renderer, shell.level);
    capricho(shell.level); Corpo.leve = shell.level < 3 ? 3 : 1; map.poda(camera.position, (shell.level < 2 ? 12 : shell.level < 4 ? 20 : 30) * (70 / camera.fov)); map.sun.longe.centro.set(0, 0, 0); camera.getWorldDirection(frente); map.sun.perto.centro.copy(camera.position).addScaledVector(frente.setY(0).normalize(), 9);
    luz.foco.d = 0.6; luz.foco.f = damp(luz.foco.f, arms && vm.olhando ? 0.6 : 0, 5, dt); // inspecionando a arma, o fundo desfoca
    luz.arma = arms ? vm.cam : null; luz.postes(camera, map.halos);
    // Reflexo do mapa na arma: refaz depois de andar um pouco ou de um tempo parado. Gente não entra; miudeza, só nos níveis altos
    if (arms && shell.lados && !LEVE.on) {
      if ((foto.t += dt) > 1.2 || foto.p.distanceToSquared(camera.position) > 0.5) { foto.t = 0; foto.p.copy(camera.position); foto.falta = 10; }
      const lados = sonda.cheia ? Math.min(foto.falta, shell.lados, shell.level < 5 ? 0.34 : 0.5) : 1; foto.falta -= lados;
      if (lados > 0) { const some = [...[...bodies.values(), ...mortos.values()].map((b) => b.root), ...(shell.level < 5 ? map.miudos : [])].filter((o) => o.visible); map.disco.value = 0; sonda.passo(scene, camera.position, viewed().pos.y, lados, some, map.sun); map.disco.value = 1; }
    } else if (!shell.lados || LEVE.on) MAO.sondaK.value.x = 0;
    vm.vezSombra = !!shell.par; // nos níveis baixos a sombra do sol se refaz num quadro e a da arma no outro
    vm.capricha = shell.level > 5; if (!olhou) { camera.updateMatrixWorld(); tapado.passo(camera); } olhou = false; tapado.ligado = true; try { shell.post.render(scene, camera, dt, t, arms ? (r) => vm.render(r) : null, arms ? (r) => vm.marca(r) : null); } finally { tapado.ligado = false; }
  });

  if (import.meta.env.DEV) window.__game = { troca, LEVE, tapado, emit, ef, som, tranco, fumo, toque, optToque, showPause, lobby, showMenu, camera, shell, newGame, Game, GameMap, toggleBuy, vm, bodies, setMap, get map() { return map; }, get scene() { return scene; }, set kind(k) { kind = k; }, set mapId(k) { mapId = k; }, get game() { return game; }, get mode() { return mode; }, get palco() { return palco; }, get mortos() { return mortos; } };
  const fim = () => { LEVE.on = false; clearTimeout(adiantaT); dispensa(); drop(); map.dispose(); lobby.dispose(); sonda.dispose(); tapado.dispose(); ef.dispose(); som.dispose(); vm.fogo.dispose(); fumo.dispose(); soltaSuperficies(); shell.dispose(scene, lobby.cena); soltarGente(); soltarCorpos(); soltarZumbis(); if (import.meta.env.DEV) delete window.__game; };
  return Object.assign(fim, { ocupado: () => mode === 'play', pausa: showPause });
}
