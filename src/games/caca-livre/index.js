import * as THREE from 'three';
import './style.css';
import { Shell } from '../../shared/shell.js';
import { Sol } from '../../shared/sol.js';
import { store } from '../../shared/store.js';
import { bindDisplay, displaySettings } from '../../shared/opcoes.js';
import { clamp, damp, h, smoothstep } from '../../shared/util.js';
import { Ar, FX, HORAS, U, ambiente, cupula } from './ceu.js';
import { Terra } from './terra.js';
import { Mar } from './mar.js';
import { FICHA, JATOS, Jato, loadJatos, soltarJatos } from './jatos.js';
import { PINTURAS, soltarChapas } from './pintura.js';
import { Efeitos } from './efeitos.js';
import { DIF, Partida } from './partida.js';
import { loadGente, soltarGente } from '../../shared/boneco.js';
import { MISSOES, PORTA } from './missoes.js';
import { soltarAlvos } from './alvos.js';
import { CAT, CONVES, Porta } from './porta.js';
import { Cabine } from './cabine.js';
import { Painel } from './painel.js';
import { Som } from './som.js';
import { Toque } from './toque.js';

const LUGAR = { costa: 'Ilhas', canion: 'Cânion', serra: 'Serra' }, TETOS = [18, 22, 28, 34, 40, 46, 54];
const nota = (n) => '★'.repeat(n) + '☆'.repeat(3 - n), relogio = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export async function start(root, exit) {
  const shell = new Shell(root, 'cl'), { renderer, post, input, hud, camera, audio } = shell, on = (el, ev, fn, o = {}) => el.addEventListener(ev, fn, { signal: shell.abort.signal, ...o });
  camera.near = 1; camera.far = 80000; camera.updateProjectionMatrix();
  await Promise.all([loadJatos(), loadGente(), document.fonts.load("880 20px 'Archivo Variable'").catch(() => {})]); if (shell.abort.signal.aborted) return () => {};
  const cena = new THREE.Scene(), ar = new Ar(renderer, post.luz), terra = new Terra(renderer), mar = new Mar(renderer, terra), ef = new Efeitos(ar.fx), som = new Som(audio), sol = new Sol(0xffffff, 5), cabine = new Cabine(); post.volume = ar; post.raios = ar.raios; post.luz.som.ar = 0; cena.add(terra.grupo, mar.malha, cupula(), sol); cabine.g.visible = false;
  sol.perto.raio = 13; sol.longe.raio = 190; sol.longe.alcance = 420; let env = null, porta = null, J = null, modo = 'menu', lugar = '', agora = 0, jatoMenu = null;
  shell.onLevel = () => { ar.passos = TETOS[shell.level]; ar.divide = shell.level < 1 ? 3 : 2; terra.fator = [0.7, 0.8, 0.9, 1, 1, 1.15, 1.3][shell.level]; };

  // ── Cenário: terreno, hora e luz ──
  function mundo(onde, hora, navio) {
    const k = onde + hora; if (lugar !== k) { const H = ar.hora(hora); if (terra.nome !== onde) terra.monta(onde); terra.nome = onde; terra.sombra(); lugar = k; mar.bravo.value = hora === 'tempestade' ? 2 : 1; Object.assign(post.look, H.look); post.look.tint.setRGB(...H.tint); post.final.uniforms.solCor.value.setRGB(...H.cSol); env?.dispose(); env = ambiente(renderer, new THREE.Color(H.chao)); cena.environment = env.texture; cena.environmentIntensity = 0.9; sol.intensity = H.forca; sol.color.setRGB(...H.luz); sol.position.copy(U.solD.value); shell.setSun(sol); post.sol = U.solD.value; }
    if (navio && !porta) porta = new Porta(cena, PORTA); else if (!navio && porta) { porta.dispose(); porta = null; } ar.corte(); post.cutBlur();
  }

  const aqueceFx = (r) => { FX.zF.value = FX.nuF.value = FX.nzF.value = null; r.render(ar.fx, camera); }; // no aquecimento eles ainda não podem ler a imagem em que desenham

  // ── Guardado ──
  const prog = store.get('caca.prog', {}), G = { get jato() { return FICHA[store.get('caca.jato', 'carcara')] ? store.get('caca.jato', 'carcara') : 'carcara'; }, get pint() { return PINTURAS.find((p) => p.id === store.get('caca.pint', 'padrao')) || PINTURAS[0]; }, get dif() { return store.get('caca.dif', 'normal'); }, get abates() { return store.get('caca.abates', 0); } };
  let sens = store.get('caca.sens', 1), inverte = store.get('caca.inverte', false), vista = store.get('caca.vista', 0), mis = MISSOES.find((m) => m.id === store.get('caca.missao', 'primeira')) || MISSOES[0]; const livre = { onde: store.get('caca.onde', 'costa'), hora: store.get('caca.hora', 'tarde') };
  const olhoDe = (f) => [f.olho[0], f.olho[1], f.arcoZ < 50 ? f.arcoZ - 0.16 : f.olho[2]], temJato = (id) => id !== 'sombra' || prog.fantasma || G.abates >= 60;

  // ── Peças de tela ──
  const painel = new Painel(hud), gEl = h('<div class="cl-g"></div>'), fEl = h('<div class="cl-fer"></div>'), radio = h('<p class="cl-radio foi" role="status"></p>'), dica = h('<p class="cl-dica" hidden></p>'), menu = h('<div class="cl-menu"></div>'), quadro = h('<div class="cl-quadro" role="dialog" hidden></div>'), escuro = h('<div class="cl-escuro"><h2></h2><p></p></div>'); hud.append(gEl, fEl, radio, dica, menu, quadro, escuro);
  const toque = new Toque(on, { pausa: () => pausa(), vista: () => trocaVista() }); toque.el.hidden = true; hud.insertBefore(toque.el, radio); shell.onResize = (w, y) => painel.tamanho(w, y); shell.resize();
  const falas = []; let tFala = 0; const fala = (n, t) => { falas.push([n, t]); }; const esc = (s) => s.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
  function passaFala(dt) { if ((tFala -= dt) > 0) return; if (falas.length) { const [n, t] = falas.shift(); radio.innerHTML = `<b>${esc(n)}</b>${esc(t)}`; radio.classList.remove('foi'); tFala = 1.7 + t.length * 0.052; som.radio(); } else if (!radio.classList.contains('foi')) radio.classList.add('foi'); }
  // Primeiras instruções, uma de cada vez
  const licoes = () => input.toque ? ['O polegar esquerdo aponta o avião.', 'Pós acelera, Freio segura. Segure Canhão para atirar.', 'Espere TRAVADO e toque em Míssil. Iscas enganam o míssil inimigo.'] : ['O <kbd>mouse</kbd> aponta o avião. <kbd>W</kbd> e <kbd>S</kbd> mudam a força do motor.', '<kbd>Shift</kbd> liga o pós-combustor. <kbd>X</kbd> freia no ar para virar mais fechado.', '<kbd>Botão esquerdo</kbd> atira o canhão: ponha a cruz no círculo.', 'Espere TRAVADO e solte o míssil com o <kbd>botão direito</kbd>. <kbd>F</kbd> solta iscas.', '<kbd>R</kbd> troca de alvo, <kbd>1</kbd> e <kbd>2</kbd> trocam de míssil, <kbd>C</kbd> muda a câmera.'];
  let aula = null; const comecaAula = () => { aula = store.get('caca.aula', 0) < 2 ? { i: -1, t: 0, l: licoes() } : null; }; function passaAula(dt) { if (!aula) return; if ((aula.t -= dt) > 0) return; if (++aula.i >= aula.l.length) { dica.hidden = true; aula = null; store.set('caca.aula', store.get('caca.aula', 0) + 1); return; } dica.innerHTML = aula.l[aula.i]; dica.hidden = false; aula.t = 5.2; }

  // ── Partida ──
  const olha = new THREE.Quaternion(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), mira = new THREE.Vector3(), XX = new THREE.Vector3(1, 0, 0), YY = new THREE.Vector3(0, 1, 0), ZZ = new THREE.Vector3(0, 0, 1), camP = new THREE.Vector3(), camQ = new THREE.Quaternion(), mm = new THREE.Matrix4(); let recuo = 0, treme = 0, fimT = 0, resultado = null, lento = 0, motor = 0.75, pp = 0, tRaio = 6, gAc = 0, corta = true, mudo = false;
  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function entra(m, etapa = 0, mantem = null) {
    modo = 'carrega'; shell.carregando = true; quadro.hidden = true; menu.hidden = true; dica.hidden = true; aula = null; falas.length = 0; tFala = 0; radio.classList.add('foi'); escuro.firstChild.textContent = m.nome; escuro.lastChild.textContent = m.livre ? '' : m.lugar; escuro.classList.add('on'); som.cala(); await espera(360); if (shell.abort.signal.aborted) return;
    J?.limpa(); jatoMenu?.dispose(); jatoMenu = null; const M = m.livre ? { ...m, ...livre } : m; mundo(M.onde, M.hora, !!(M.conves || M.navio));
    J = new Partida({ cena, ar, ef, terra, som, dif: G.dif, aviso, cam: camera }); const f = FICHA[G.jato]; J.mis = M; J.radio = fala; J.soCanhao = !!M.soCanhao; J.etapa = etapa; J.tentou = mantem?.tentou || 0; J.total = mantem?.total || 0; J.abates = mantem?.abates || 0; J.pontos = mantem?.pontos || 0;
    J.poe = (a, b, v = 240) => { J.eu.voo.poe(a, b, v); J.solta(); }; J.solta = () => { J.eu.preso = false; J.eu.jato.trem = 0; J.solto = J.solto || 0; olha.copy(J.eu.voo.q); corta = true; }; J.perde = (t) => { if (!resultado) acaba(false, t); };
    J.nave(G.jato, 0, va.set(PORTA.x, 1500, PORTA.z), vb.set(PORTA.x, 1500, 0), { meu: true, pint: G.pint, num: '07', abates: G.abates, nome: 'Você' }); const e = J.eu; e.hp = e.hpMax = f.hp; e.curtos = e.curtosMax = f.curto; e.longos = e.longosMax = f.longo; cabine.g.position.set(...olhoDe(e.jato.f)); e.jato.grupo.add(cabine.g);
    if (porta) { J.navio = { nome: 'Porta-aviões', lado: 0, pos: PORTA.clone().setY(16), vel: new THREE.Vector3(), raio: 62, viva: true, hp: 300, hpMax: 300, imune: false, ar: false, estouro: 5 }; if (M.navio) J.alvos.push(J.navio); }
    J.conves = () => { const tr = e.jato.f.trem.chao; e.preso = true; e.jato.trem = 1; e.voo.poe(va.set(PORTA.x + CAT.x, CONVES + 0.02 - tr, PORTA.z + CAT.ini), vb.set(PORTA.x + CAT.x, CONVES + 0.02 - tr, PORTA.z - 400), 0); J.cat = { t: 0 }; olha.copy(e.voo.q); corta = true; };
    resultado = null; fimT = 0; lento = 0; motor = 0.75; J.solto = 0; J.naEtapa = 0; J.ondaIni = M.livre ? mantem?.onda || 0 : 0; if (J.ondaIni) J.onda = J.ondaIni; const E = M.etapas[etapa]; if (etapa && M.conves) { J.poe(va.set(-6000, 1250, 9000), vb.set(-4000, 1300, 0)); if (M.id === 'primeira') { const p = vc.set(40, 4, 30).applyQuaternion(e.voo.q).add(e.pos).clone(); J.nave('carcara', 0, p, p.clone().add(e.voo.frente()), { ini: 0.62, nome: 'Faísca', num: '12', hp: 400 }); } } else if (etapa && M.navio) J.poe(va.set(-4000, 700, 11500), vb.set(-4000, 760, 0), 260); else if (etapa) { const y = Math.max((M.piso || 0) + 1500, terra.chao(0, 9000) + 1500); J.poe(va.set(0, y, 9000), vb.set(0, y, 0), 250); } E.ini?.(J); if (J.onda && M.livre) { const y = Math.max(1250, terra.chao(-6000, 9000) + 1500); J.poe(va.set(-6000, y, 9000), vb.set(0, y, 0)); J.onda--; }
    ef.comeca(agora); J.desenha(0, camera, agora); camera.position.copy(e.pos).add(va.set(0, 6, 26)); terra.update(camera); await shell.aquecer(cena, camera, [aqueceFx]); if (shell.abort.signal.aborted) return;
    painel.msgs = []; painel.dica = input.toque ? 'Toque em Iscas' : 'F solta iscas'; hud.parentElement.classList.toggle('tq', input.toque); toque.el.hidden = !input.toque; toque.solta(); post.cutBlur(); ar.corte(); modo = 'voo'; shell.carregando = false; escuro.classList.remove('on'); input.lock(); comecaAula();
  }
  function aviso(tipo, d) {
    if (tipo === 'acerto') painel.golpe = 1; else if (tipo === 'ferido') painel.fer = Math.min(1, painel.fer + d * 0.03 + 0.2); else if (tipo === 'quente') painel.aviso('CANHÃO QUENTE', '#ffd35a', 1.2); else if (tipo === 'vazio') painel.aviso('SEM MÍSSEIS', '#ff5b45', 1); else if (tipo === 'vale') painel.aviso('VALENDO', '#fff', 1.5); else if (tipo === 'errou') painel.aviso('ERROU', '#ffd35a', 0.9);
    else if (tipo === 'abate') { som.abate(); painel.aviso(`${d.e.treino ? 'VENCIDO' : d.e.ar ? 'ABATIDO' : 'DESTRUÍDO'}  +${d.p}`, '#fff', 1.9); if (d.e.ar && !d.e.treino) store.set('caca.abates', G.abates + 1); if (!J.inimigos().length && (d.e.ar || d.e.nome === 'Abrigo')) lento = 1.1; } else if (tipo === 'onda') painel.aviso(`ONDA ${d}`, '#ffd35a', 2.6);
    else if (tipo === 'caiu' && d.e === J.eu) { fimT = 0; mudo = true; som.cala(); if (!resultado) resultado = { venceu: false, motivo: 'Você foi abatido.' }; } else if (tipo === 'caiu' && d.e === J.navio) J.perde('O porta-aviões foi atingido.');
  }
  function acaba(venceu, motivo = '') { if (resultado) return; resultado = { venceu, motivo }; fimT = 0; if (venceu) som.vitoria(); }
  function missao(dt) {
    if (resultado) { fimT += dt; if (fimT > (resultado.venceu ? 4.2 : J.eu.viva ? 1.2 : 3.2)) mostraFim(); return; } const E = J.mis.etapas[J.etapa]; J.naEtapa += dt; J.total += dt; if (!J.eu.preso) J.solto += dt; if (!J.eu.viva) return; E.passo?.(J, dt); if (resultado) return;
    if (E.fim(J)) { J.chefe = null; if (++J.etapa >= J.mis.etapas.length) { J.etapa--; acaba(true); return; } J.naEtapa = 0; const e = J.eu; e.hp = Math.min(e.hpMax, e.hp + e.hpMax * 0.3); e.curtos = Math.min(e.curtosMax, e.curtos + 10); e.longos = Math.min(e.longosMax, e.longos + 4); J.mis.etapas[J.etapa].ini?.(J); som.clique(); }
  }
  function mostraFim() {
    modo = 'fim'; input.unlock(); som.cala(); toque.el.hidden = true; dica.hidden = true; aula = null; radio.classList.add('foi'); falas.length = 0; const r = resultado, m = J.mis, ganho = Math.round(J.pontos + (r.venceu && m.meta ? Math.max(0, m.meta - J.total) * 6 * J.dif.pontos : 0)); let est = 0;
    if (m.livre) { const o = Math.max(0, (J.onda || 1) - 1); if (o > store.get('caca.onda', 0)) store.set('caca.onda', o); if (ganho > store.get('caca.recorde', 0)) store.set('caca.recorde', ganho); } else if (r.venceu) { est = 1 + (J.total < m.meta ? 1 : 0) + (J.tentou ? 0 : 1); const a = prog[m.id] || { e: 0, p: 0 }; prog[m.id] = { e: Math.max(a.e, est), p: Math.max(a.p, ganho) }; store.set('caca.prog', prog); }
    const i = MISSOES.findIndex((q) => q.id === m.id), prox = r.venceu && MISSOES[i + 1], cont = !r.venceu && !m.livre && J.etapa > 0;
    abre(`<h2>${m.livre ? `Onda ${J.onda || 1}` : r.venceu ? 'Missão cumprida' : 'Missão perdida'}</h2>${r.motivo ? `<p>${r.motivo}</p>` : ''}<dl class="cl-num">${est ? `<div><dt>Nota</dt><dd class="cl-est" aria-label="${est} de 3">${nota(est)}</dd></div>` : ''}<div><dt>Abates</dt><dd>${J.abates}</dd></div><div><dt>Tempo</dt><dd>${relogio(J.total)}</dd></div><div><dt>Pontos</dt><dd>${ganho}</dd></div></dl>${est && est < 3 ? `<p>${J.tentou ? 'Termine sem cair' : `Termine em menos de ${relogio(m.meta)}`} para ganhar mais uma estrela.</p>` : ''}<div class="cl-bts">${prox ? `<button class="cl-vai" data-a="prox">${prox.nome}</button>` : `<button class="cl-vai" data-a="${cont ? 'volta' : 'denovo'}">${cont ? 'Tentar esta parte' : 'Voar de novo'}</button>`}${prox || cont ? '<button class="cl-p" data-a="denovo">Do começo</button>' : ''}<button class="cl-p" data-a="menu">Voltar ao convés</button></div>`,
      { prox: () => { escolhe(prox); parte(prox); }, denovo: () => parte(mis), volta: () => entra(mis, J.etapa, { tentou: J.tentou + 1, total: J.total, abates: J.abates, pontos: J.pontos }), menu: showMenu });
  }
  const parte = (m) => { som.liga(); shell.telaCheia(true); entra(m); };

  // ── Comandos ──
  const hits = (...k) => input.pressed(...k), seg = (...k) => input.down(...k); let gpA = {};
  function comandos(dt) {
    const c = { pitch: 0, yaw: 0, roll: 0, motor: 0, ab: false }, e = J.eu, g = [...(navigator.getGamepads?.() || [])].find(Boolean), b = (i) => !!g?.buttons[i]?.pressed, bh = (i) => b(i) && !gpA[i]; let sx = 0, sy = 0; const z = (v) => (Math.abs(v) < 0.14 ? 0 : v * Math.abs(v));
    if (g) { sx += z(g.axes[0] || 0); sy += z(g.axes[1] || 0); } if (seg('ArrowLeft')) sx -= 1; if (seg('ArrowRight')) sx += 1; if (seg('ArrowUp')) sy -= 1; if (seg('ArrowDown')) sy += 1; sx += toque.x * Math.abs(toque.x) * 0.4 + toque.x * 0.6; sy += toque.y * Math.abs(toque.y) * 0.4 + toque.y * 0.6; sx = clamp(sx, -1, 1); sy = clamp(sy, -1, 1); const pau = Math.hypot(sx, sy) > 0.02; const inv = inverte ? -1 : 1;
    // `olha` é para onde você quer ir; o avião corre atrás
    const k = 0.00125 * sens * (camera.fov / 65); olha.multiply(QA.setFromAxisAngle(YY, -input.dx * k - sx * dt * 1.25)).multiply(QA.setFromAxisAngle(XX, (-input.dy * k - sy * dt * 1.15) * inv)).normalize();
    va.set(1, 0, 0).applyQuaternion(olha); vb.set(0, 1, 0).applyQuaternion(olha); mira.set(0, 0, -1).applyQuaternion(olha); const er = Math.atan2(va.y, vb.y), pl = 1 - Math.pow(Math.abs(mira.y), 3); olha.multiply(QA.setFromAxisAngle(ZZ, -er * Math.min(1, dt * 1.5 * pl)));
    e.voo.frente(va); const an = va.angleTo(mira), lim = pau ? 0.55 : 1.25; if (an > lim) { QA.setFromUnitVectors(mira, va); QB.identity().slerp(QA, ((an - lim) / an) * (pau ? Math.min(1, dt * 8) : 1)); olha.premultiply(QB); mira.applyQuaternion(QB); }
    e.voo.guia(mira, c, 0.9); if (seg('KeyA')) c.roll = -1; if (seg('KeyD')) c.roll = 1; if (seg('KeyQ')) c.yaw = -1; if (seg('KeyE')) c.yaw = 1; if (g && Math.abs(g.axes[2] || 0) > 0.3) c.roll = g.axes[2];
    if (seg('KeyW')) motor = Math.min(1, motor + dt * 0.9); if (seg('KeyS')) motor = Math.max(0, motor - dt * 1.1); if (input.wheel) motor = clamp(motor - input.wheel * 0.1, 0, 1); const rt = g?.buttons[7]?.value || 0; c.motor = rt > 0.05 ? Math.max(motor, rt) : motor; c.ab = seg('ShiftLeft', 'ShiftRight') || toque.seg.has('pos') || rt > 0.6; c.freio = seg('KeyX', 'ControlLeft') || toque.seg.has('freio') || b(6); if (c.freio) c.motor = 0;
    c.tiro = input.buttons.has(0) || toque.seg.has('tiro') || b(5) || b(0); c.missil = hits('Mouse2', 'Space') || toque.bateu.has('missil') || bh(1); c.isca = hits('KeyF') || toque.bateu.has('isca') || bh(4); if (hits('KeyR', 'Tab') || toque.bateu.has('alvo') || bh(3)) J.troca(); if (hits('Digit1')) c.arma = 'curto'; if (hits('Digit2')) c.arma = 'longo'; if (toque.bateu.has('arma') || bh(2) || hits('KeyG')) c.arma = J.arma === 'curto' ? 'longo' : 'curto'; if (hits('KeyC') || bh(11)) trocaVista(); if (bh(9)) pausa(); c.toque = pau; toque.bateu.clear(); gpA = {}; g?.buttons.forEach((q, i) => (gpA[i] = q.pressed));
    // Proteção contra o chão, só no Fácil
    if (J.dif === DIF.facil && !e.preso) { vc.copy(e.pos).addScaledVector(e.vel, 1.7); const y = Math.max(0, terra.chao(vc.x, vc.z)) + 25; if (vc.y < y) { va.copy(e.voo.dir); va.y = Math.abs(va.y) * 0.4 + 0.55; e.voo.guia(va.normalize(), c, 0); } } return c;
  }
  const trocaVista = () => { vista = (vista + 1) % 3; store.set('caca.vista', vista); corta = true; painel.aviso(['Atrás do avião', 'Cabine', 'Nariz'][vista], '#fff', 1.1); };
  function catapulta(dt) {
    const e = J.eu, k = J.cat; k.t += dt; const tr = e.jato.f.trem.chao, y = CONVES + 0.02 - tr, z0 = PORTA.z + CAT.ini, L = CAT.ini - CAT.fim; if (k.t < 2.6 && (hits('Space', 'KeyW', 'Mouse0') || toque.bateu.size)) k.t = 2.6; e.voo.motor = clamp(k.t / 1.6, 0.3, 1); e.voo.queima = smoothstep(1.3, 2.1, k.t); const s = Math.max(0, k.t - 2.9), T = 1.55, d = s < T ? L * Math.pow(s / T, 2) : L;
    if (s > 0 && !k.foi) { k.foi = true; som.catapulta(); J.tremor = 0.9; } e.voo.v = s > 0 ? (2 * L * Math.min(s, T)) / (T * T) * 0.92 : 0; va.set(PORTA.x + CAT.x, y + (s <= 0 ? -0.07 * smoothstep(1, 2.4, k.t) : 0), z0 - d); e.voo.pos.copy(va); e.voo.vel.set(0, 0, -e.voo.v);
    if (Math.random() < dt * 46) { vb.set(PORTA.x + CAT.x + (Math.random() - 0.5) * 2, CONVES + 0.3, z0 - d - 6 + Math.random() * (s > 0 ? 34 : 9)); ef.puf(4, vb, (Math.random() - 0.5) * 7, 3 + Math.random() * 4, 5 + Math.random() * 12, 1.6 + Math.random(), 0.7, 3.5 + Math.random() * 3, 1, 1, 1, s > 0 ? 0.3 : 0.17); }
    if (s >= T) { e.voo.v = 132; e.voo.poe(va, vb.set(va.x, va.y + 26, va.z - 200), 132); J.solta(); J.cat = null; motor = 1; e.jato.trem = 1; k.sobe = 1; J.recolhe = 1.6; }
  }

  // ── Câmera ──
  function filma(dt) {
    const e = J.eu, v = e.voo, j = e.jato, C = j.f.comp; let q = QA.copy(olha), fov = 60 + 12 * clamp(v.v / 600, 0, 1) + v.queima * 7; const tras = seg('KeyV') && e.viva, noAlvo = (seg('KeyT') || input.buttons.has(1)) && J.mira?.viva && e.viva;
    treme = damp(treme, J.tremor * 0.5 + (v.queima > 0.5 ? 0.06 : 0) + v.estol * 0.35 + clamp((v.g - 6.5) * 0.09, 0, 0.3) + (e.solo < 60 ? 0.1 : 0), 12, dt); const tm = agora * 31, tx = (Math.sin(tm * 1.7) + Math.sin(tm * 2.9 + 1)) * 0.006 * treme, ty = (Math.sin(tm * 2.1 + 2) + Math.sin(tm * 3.7)) * 0.006 * treme; recuo = damp(recuo, (v.queima > 0.4 ? 0.34 : 0) + clamp((v.v - 220) / 700, -0.1, 0.4), 2.2, dt); let dentro = false;
    if (e.preso) { const t = J.cat.t, s = Math.max(0, t - 2.9); vb.set(-8.6 + t * 0.5, 1.5 + s * 0.8, 9.5 - s * 1.2); camP.copy(e.pos).add(vb); mm.lookAt(camP, va.copy(e.pos).add(vc.set(-1, 0.6, -8)), YY); camQ.setFromRotationMatrix(mm); fov = 58; pp = 0; }
    else if (!e.viva) { va.copy(e.pos); if (!e.sumiu || corta) camP.lerp(vb.copy(e.pos).addScaledVector(v.dir, -46).add(vc.set(0, 15, 0)), 1 - Math.exp(-dt * 1.6)); camP.y = Math.max(camP.y, Math.max(0, terra.chao(camP.x, camP.z)) + 12); mm.lookAt(camP, va, YY); camQ.slerp(QB.setFromRotationMatrix(mm), 1 - Math.exp(-dt * 5)); }
    else if (resultado?.venceu) { pp += dt; const a = pp * 0.4 + 0.5; va.set(Math.sin(a) * C * 1.5, 2.5 + Math.sin(pp * 0.5) * 2, -Math.cos(a) * C * 1.5).applyQuaternion(QB.setFromEuler(new THREE.Euler(0, Math.atan2(-v.dir.x, -v.dir.z), 0))); camP.copy(e.pos).add(va); mm.lookAt(camP, e.pos, YY); camQ.setFromRotationMatrix(mm); fov = 46; if (pp < 0.05) corta = true; }
    else if (vista && !tras && !noAlvo) { dentro = vista === 1; const o = olhoDe(j.f); if (dentro) va.set(o[0], o[1], o[2]); else va.set(0, 0.35, -C / 2 - 1.2); camP.copy(va.applyQuaternion(v.q)).add(e.pos); camQ.copy(v.q).slerp(q, dentro ? 0.42 : 0.55); fov += dentro ? 6 : 2; }
    else { if (tras) q.multiply(QB.setFromAxisAngle(YY, Math.PI)); else if (noAlvo) { mm.lookAt(e.pos, J.mira.pos, YY); q.setFromRotationMatrix(mm); } if (corta) camQ.copy(q); else camQ.slerp(q, 1 - Math.exp(-dt * (noAlvo || tras ? 9 : 26))); const D = C * 1.13 * (1 + recuo) * (hud.clientWidth < hud.clientHeight ? 1.35 : 1); vb.set(0, C * 0.235, D).applyQuaternion(camQ); camP.copy(e.pos).add(vb); const y = Math.max(0, terra.chao(camP.x, camP.z)) + 3; if (camP.y < y) camP.y = y; }
    camera.position.copy(camP); camera.quaternion.copy(camQ).multiply(QB.setFromEuler(new THREE.Euler(tx, ty, tx * 1.5))); camera.fov = corta ? fov : damp(camera.fov, fov, 4, dt); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); if (corta) { post.cutBlur(); ar.corte(); corta = false; }
    // Dentro da cabine o avião fica cinco vezes maior em volta do olho: a imagem é a mesma e a placa separa bem o perto do longe
    const nariz = vista === 2 && e.viva && !tras && !noAlvo && !resultado?.venceu && !e.preso; return { dentro, nariz };
  }
  function modela({ dentro, nariz }) { const e = J.eu, j = e.jato, S = dentro ? 5 : 1; cabine.g.visible = dentro; if (j.miolo) j.miolo.visible = !dentro; j.vidro.visible = !dentro; j.grupo.scale.setScalar(S); if (e.sumiu) j.grupo.visible = false; else j.grupo.visible = !nariz; if (dentro) { va.set(...olhoDe(j.f)).applyQuaternion(e.voo.q).multiplyScalar(S - 1); j.grupo.position.copy(e.pos).sub(va); } if (dentro || nariz) for (const o of [...j.fogos, ...j.vapores, j.cone]) o.visible = false; sol.perto.raio = dentro ? 34 : e.preso ? 24 : 13; }

  // ── Menu no convés ──
  function escolhe(m) { mis = m; store.set('caca.missao', m.id); }
  function poeJato() { jatoMenu?.dispose(); jatoMenu = new Jato(G.jato, G.pint, { meu: true, fx: ar.fx, num: '07', abates: G.abates }); jatoMenu.trem = 1; cena.add(jatoMenu.grupo); }
  function showMenu() { J?.limpa(); J = null; modo = 'menu'; quadro.hidden = true; painel.limpa(); toque.el.hidden = true; gEl.style.opacity = fEl.style.opacity = 0; cabine.g.visible = false; cabine.g.removeFromParent(); mundo('costa', 'tarde', true); poeJato(); desenhaMenu(); menu.hidden = false; corta = true; }
  function desenhaMenu(foco) {
    const f = FICHA[G.jato], p = G.pint, falta = (q) => Math.max(0, q.preco - G.abates), b = (n, v) => `<dt>${n}</dt><dd><i style="width:${Math.round(v * 100)}%"></i></dd>`, sg = (nome, at, l) => `<div class="cl-seg" role="group" aria-label="${nome}">${l.map(([k, n]) => `<button data-a="${at}" data-v="${k}" aria-pressed="${(at === 'dif' ? G.dif : livre[at]) === k}">${n}</button>`).join('')}</div>`;
    menu.innerHTML = `<div class="cl-topo"><h1>Caça Livre</h1><button class="cl-p" data-a="ajustes">Ajustes</button><button class="cl-p" data-a="sair">Sair do jogo</button></div>
      <ul class="cl-lista">${MISSOES.map((m) => `<li><button data-a="mis" data-v="${m.id}" aria-pressed="${m === mis}"><b>${m.nome}</b><em>${m.livre ? (store.get('caca.onda', 0) ? `${store.get('caca.onda', 0)} ondas` : '') : prog[m.id] ? nota(prog[m.id].e) : ''}</em><span><small>${m.lugar}</small>${m.texto}</span></button></li>`).join('')}</ul>
      <div class="cl-hangar"><div class="cl-troca"><button data-a="jato" data-v="-1" aria-label="Avião anterior">‹</button><div><h2>${f.nome}</h2><small>${f.tipo}</small></div><button data-a="jato" data-v="1" aria-label="Próximo avião">›</button></div><p>${f.texto}</p><dl class="cl-at">${b('Velocidade', f.vel / 700)}${b('Curva', f.giro / 42)}${b('Resistência', f.hp / 130)}${b('Mísseis longos', f.longo / 25)}</dl>
        <div class="cl-tintas" role="group" aria-label="Pintura">${PINTURAS.map((q) => `<button data-a="pint" data-v="${q.id}" class="${falta(q) ? 'cad' : ''}" style="--a:${q.cor[0]};--b:${q.modo ? q.cor[1] === q.cor[0] ? q.det : q.cor[1] : q.cauda ? q.det : q.cor[2]}" aria-pressed="${q === p}" aria-label="${q.nome}${falta(q) ? `, faltam ${falta(q)} abates` : ''}"></button>`).join('')}</div><p class="cl-pn">${p.nome}</p></div>
      <div class="cl-baixo"><button class="cl-vai" data-a="voa">Decolar</button>${sg('Dificuldade', 'dif', Object.entries(DIF).map(([k, d]) => [k, d.nome]))}${mis.livre ? sg('Lugar', 'onde', Object.entries(LUGAR)) + sg('Hora', 'hora', Object.entries(HORAS).map(([k, q]) => [k, q.nome])) : ''}</div>`;
    if (foco) menu.querySelector(foco)?.focus({ preventScroll: true });
  }
  const acoes = {
    mis: (v) => { const m = MISSOES.find((q) => q.id === v); if (m === mis && !input.toque) return parte(m); escolhe(m); desenhaMenu(`[data-v="${v}"]`); }, voa: () => parte(mis), sair: () => exit(), ajustes: () => ajustes(null), dif: (v) => { store.set('caca.dif', v); desenhaMenu(`[data-v="${v}"]`); }, onde: (v) => { livre.onde = v; store.set('caca.onde', v); desenhaMenu(`[data-v="${v}"]`); }, hora: (v) => { livre.hora = v; store.set('caca.hora', v); desenhaMenu(`[data-v="${v}"]`); },
    jato: (v) => { const l = JATOS.filter((j) => temJato(j.id)), i = l.findIndex((j) => j.id === G.jato); store.set('caca.jato', l[(i + +v + l.length) % l.length].id); poeJato(); desenhaMenu(`[data-a="jato"][data-v="${v}"]`); if (l.length < 4 && +v > 0 && i === l.length - 1) menu.querySelector('.cl-pn').textContent = 'O Sombra libera ao vencer O Fantasma ou com 60 abates.'; },
    pint: (v) => { const q = PINTURAS.find((w) => w.id === v), f = q.preco - G.abates; if (f > 0) { menu.querySelector('.cl-pn').textContent = `${q.nome}: faltam ${f} abates`; som.nada(); return; } store.set('caca.pint', v); poeJato(); desenhaMenu(`[data-v="${v}"]`); },
  };
  on(menu, 'click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; som.liga(); som.clique(); acoes[b.dataset.a](b.dataset.v); });
  on(menu, 'pointerover', (e) => { const b = e.target.closest('.cl-tintas button'); if (b) { const q = PINTURAS.find((w) => w.id === b.dataset.v), f = q.preco - G.abates; menu.querySelector('.cl-pn').textContent = f > 0 ? `${q.nome}: faltam ${f} abates` : q.nome; } });

  // ── Quadros: pausa, ajustes, fim ──
  let ligado = {}; function abre(html, a) { quadro.innerHTML = `<div>${html}</div>`; quadro.hidden = false; ligado = a; bindDisplay(quadro, on); for (const [n, fn] of [['vol', (v) => audio.setVolume(+v)], ['mus', (v) => som.musica(+v)], ['sens', (v) => { sens = +v; store.set('caca.sens', sens); }]]) { const el = quadro.querySelector(`[name=${n}]`); if (el) on(el, 'input', () => fn(el.value)); } const iv = quadro.querySelector('[name=inv]'); if (iv) on(iv, 'change', () => { inverte = iv.checked; store.set('caca.inverte', inverte); }); quadro.querySelector('.cl-vai')?.focus({ preventScroll: true }); }
  on(quadro, 'click', (e) => { const b = e.target.closest('[data-a]'); if (b) { som.clique(); ligado[b.dataset.a]?.(); } });
  const teclas = () => input.toque ? '<dt>Polegar esquerdo</dt><dd>aponta o avião</dd><dt>Canhão</dt><dd>segure para atirar</dd><dt>Míssil</dt><dd>espere TRAVADO</dd><dt>Iscas</dt><dd>enganam o míssil inimigo</dd><dt>Pós e Freio</dt><dd>aceleram e seguram</dd>' : '<dt>Mouse</dt><dd>aponta o avião</dd><dt>Botão esquerdo</dt><dd>canhão</dd><dt>Botão direito, Espaço</dt><dd>míssil</dd><dt>1, 2</dt><dd>míssil curto, míssil longo</dd><dt>R, Tab</dt><dd>troca de alvo</dd><dt>F</dt><dd>iscas</dd><dt>W, S, roda</dt><dd>força do motor</dd><dt>Shift</dt><dd>pós-combustor</dd><dt>X</dt><dd>freio aéreo; puxando, vira mais fechado</dd><dt>A, D, Q, E</dt><dd>rolar e virar de lado</dd><dt>C, V, T</dt><dd>câmera, olhar para trás, olhar para o alvo</dd><dt>Controle</dt><dd>analógico aponta, RT acelera, LT freia, A canhão, B míssil, X troca, Y alvo, LB iscas</dd>';
  function ajustes(volta) { abre(`<h2>Ajustes</h2><div class="cl-ops"><label>Sensibilidade<input name="sens" type="range" min="0.2" max="3" step="0.05" value="${sens}"></label><label>Inverter para cima e para baixo<input name="inv" type="checkbox" ${inverte ? 'checked' : ''}></label><label>Volume<input name="vol" type="range" min="0" max="1" step="0.05" value="${audio.volume}"></label><label>Música<input name="mus" type="range" min="0" max="1" step="0.05" value="${som.vol}"></label>${displaySettings()}</div><details><summary>Controles</summary><dl class="cl-teclas">${teclas()}</dl></details><div class="cl-bts"><button class="cl-vai" data-a="ok">Pronto</button></div>`, { ok: () => { if (volta) volta(); else quadro.hidden = true; } }); }
  function pausa() { if (modo !== 'voo') return; modo = 'pausa'; som.cala(); toque.solta(); input.unlock(); telaPausa(); }
  function telaPausa() { const etapa = J.etapa > 0 && !J.mis.livre; abre(`<h2>Pausa</h2><p>${J.mis.livre ? `Onda ${J.onda || 1}` : J.mis.etapas[J.etapa].obj}</p><div class="cl-bts"><button class="cl-vai" data-a="segue">Continuar</button><button class="cl-p" data-a="ajustes">Ajustes</button><button class="cl-p" data-a="denovo">Recomeçar</button>${etapa ? '<button class="cl-p" data-a="parte">Refazer esta parte</button>' : ''}<button class="cl-p" data-a="menu">Voltar ao convés</button></div>`, { segue: volta, ajustes: () => ajustes(telaPausa), denovo: () => entra(mis), parte: () => entra(mis, J.etapa, { tentou: J.tentou + 1, total: J.total, abates: J.abates, pontos: J.pontos }), menu: showMenu }); }
  function volta() { quadro.hidden = true; modo = 'voo'; input.lock(); shell.telaCheia(true); }
  input.jogando = () => modo === 'voo'; input.onLockChange = (preso) => { if (!preso && modo === 'voo') pausa(); };
  on(window, 'keydown', (e) => { if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') { if (modo === 'voo') pausa(); else if (modo === 'pausa' && e.code === 'KeyP') volta(); else if (modo === 'menu' && !quadro.hidden) quadro.hidden = true; } });
  on(renderer.domElement, 'mousedown', () => { if (modo === 'voo' && !input.locked && !input.freeLook) input.lock(); }); on(document, 'visibilitychange', () => { if (document.hidden) { pausa(); audio.suspend(); } else if (som.on) audio.ctx?.resume(); });

  // ── Quadro a quadro ──
  function quadroVoo(dt0) {
    lento = Math.max(0, lento - dt0); const dt = dt0 * (lento > 0 ? 0.32 : 1); agora += dt; ef.comeca(agora); const e = J.eu; let c = null; if (e.preso) catapulta(dt); if (e.viva) { if (resultado?.venceu) { c = { pitch: 0, yaw: 0, roll: 0, motor: 0.8 }; va.copy(e.voo.dir).setY(0.06).normalize(); e.voo.guia(va, c, 1); } else c = comandos(dt); }
    if (e.preso) { olha.copy(e.voo.q); c = null; toque.bateu.clear(); } const n = dt > 0.026 ? 2 : 1; for (let i = 0; i < n; i++) { J.passo(dt / n, c); if (c) c.missil = c.isca = false; } missao(dt); if (modo !== 'voo') return; if (J.recolhe > 0 && (J.recolhe -= dt) <= 0) e.jato.trem = 0;
    J.nuvem = damp(J.nuvem || 0, ar.dentro(e.pos) * 0.4, 3, dt); const vis = filma(dt0); J.desenha(dt, camera, agora); modela(vis); luz(e.pos, dt, e); passaFala(dt0); passaAula(dt0);
    if (vis.dentro) { const v = e.voo; va.set(1, 0, 0).applyQuaternion(v.q); vb.set(0, 1, 0).applyQuaternion(v.q); const f = v.frente(vc), a = Math.atan2(f.x, -f.z), s = Math.sin(a), q = Math.cos(a); cabine.passo(dt, { pitch: v.puxa, roll: v.rola, motor: v.motor, ab: v.ab, vel: v.v, alt: e.pos.y, hp: Math.max(0, e.hp / e.hpMax), incl: Math.atan2(va.y, vb.y), sobe: f.y * 1.4, armas: [e.curtos, e.longos, e.iscas], contatos: [...J.naves, ...J.alvos].filter((o) => o.viva && o !== e && !o.fora).map((o) => { const x = o.pos.x - e.pos.x, z = o.pos.z - e.pos.z; return [(x * q + z * s) / 7000, (-x * s + z * q) / 7000, o === J.mira ? 2 : o.lado]; }) }); }
    // Força da curva escurece a vista; dano deixa a borda vermelha
    const v = e.voo; gAc = damp(gAc, e.viva && !resultado ? smoothstep(7.6, 10.5, v.g) * 0.72 : 0, v.g > 7.6 ? 0.55 : 2.4, dt); gEl.style.opacity = gAc.toFixed(3); painel.fer = Math.max(0, painel.fer - dt * 1.3); fEl.style.opacity = Math.max(painel.fer * 0.8, e.viva && e.hp / e.hpMax < 0.28 ? 0.3 + 0.12 * Math.sin(agora * 6) : 0).toFixed(3);
    const am = J.ameacas()[0], ini = J.inimigos(); if (e.viva && !resultado) som.voo({ motor: v.motor, queima: v.queima, v: clamp(v.v / 600, 0, 1), g: v.g, atira: J.atirando && !e.preso, trava: J.soCanhao || !J.mira ? 0 : J.trava >= 1 ? 2 : J.trava > 0.05 ? 1 : 0, perigo: am ? clamp(1.1 - am.d / 2600, 0.1, 1) : 0, mira: J.naves.some((o) => o.viva && o.travando === e) || J.alvos.some((o) => o.viva && o.travando === e), dentro: vis.dentro }); else som.cala(); som.toca(J.chefe?.viva ? 3 : ini.length ? 2 : 1);
    for (const o of J.naves) if (o !== e && o.viva) { const d = o.pos.distanceTo(camera.position); if (d < 130 && agora > (o.zum || 0)) { o.zum = agora + 3; audio.burst({ gain: 0.5 * (1.2 - d / 130), freq: 700, dur: 0.8 }); } }
    if (J.mis.hora === 'tempestade') { if ((tRaio -= dt) < 0) { tRaio = 5 + Math.random() * 11; J.raioT = 0.5; som.trovao(); } J.raioT = Math.max(0, (J.raioT || 0) - dt); U.raio.value = J.raioT > 0 ? Math.max(0, Math.sin(J.raioT * 46)) * J.raioT * 5 : 0; }
    const E = J.mis.etapas[J.etapa]; if (e.preso || resultado?.venceu || !e.viva) painel.limpa(); else painel.desenha(dt0, { J, cam: camera, mira, toque: input.toque, obj: J.mis.livre ? (J.onda ? `Onda ${J.onda}` : 'Prepare-se') : E.obj, resta: ini.length ? (ini.length === 1 ? 'Resta 1' : `Restam ${ini.length}`) : '' });
  }
  function luz(p, dt, e) { U.tempo.value += dt; U.vento.value.x += dt * 5; const no = e?.preso || modo === 'menu'; sol.longe.centro.copy(p); if (no) sol.longe.centro.z -= 30; sol.perto.centro.copy(p); sol.perto.normal = modo === 'menu' || !cabine.g.visible ? 0.016 : 0.05; if (porta) porta.passo(agora, ar.H.noite, camera, dt); terra.update(camera); ef.sobe(); }
  function quadroMenu(dt) {
    agora += dt; ef.comeca(agora); const f = jatoMenu.f, y = CONVES + 0.02 - f.trem.chao, p = va.set(PORTA.x + CAT.x, y, PORTA.z + CAT.ini).clone(), a = -2.42 + Math.sin(agora * 0.11) * 0.24, R = f.comp * 1.22 * (hud.clientWidth < 700 ? 1.6 : 1); QA.identity(); camera.fov = 44; camera.position.set(p.x + Math.sin(a) * R, y + 1.3 + Math.sin(agora * 0.17) * 0.5, p.z + Math.cos(a) * R); camera.lookAt(p.x - (hud.clientWidth < 700 ? 0 : 2.2), y + 0.7, p.z - 1.5); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); jatoMenu.poe(p, QA, { motor: 0.35, varre: 0, pitch: Math.sin(agora * 0.4) * 0.3, roll: Math.sin(agora * 0.27) * 0.4 }, camera, dt); if (Math.random() < dt * 16) { vb.set(p.x + (Math.random() - 0.5) * 3, CONVES + 0.4, p.z - 6 - Math.random() * 60); ef.puf(4, vb, 2 + Math.random() * 3, 1.5, (Math.random() - 0.5) * 4, 2.6, 1, 6, 1, 0.95, 0.9, 0.2); }
    if (corta) { post.cutBlur(); ar.corte(); corta = false; } luz(p, dt); som.toca(0);
  }
  shell.run((dt, t) => {
    if (modo === 'voo') quadroVoo(dt); else if (modo === 'menu') quadroMenu(dt); else if (modo === 'fim') { agora += dt * 0.4; ef.comeca(agora); U.tempo.value += dt * 0.4; J.desenha(0.001, camera, agora); ef.sobe(); } else if (modo === 'carrega') return;
    if (import.meta.env.DEV && window.__cego) return; post.render(cena, camera, modo === 'pausa' ? 0 : dt, t);
  });
  showMenu(); shell.carregando = true; await shell.aquecer(cena, camera, [aqueceFx]); shell.carregando = false;
  if (import.meta.env.DEV) window.__game = { get J() { return J; }, get modo() { return modo; }, get etapa() { return J?.etapa; }, entra: (id, e) => { escolhe(MISSOES.find((m) => m.id === id)); return entra(mis, e); }, olha, camera, livre, terra, ar, post, cena, shell, MISSOES, vista: (v) => { vista = v; corta = true; }, acaba, get resultado() { return resultado; }, set lento(v) { lento = v; } };
  const fim = () => { J?.limpa(); jatoMenu?.dispose(); porta?.dispose(); som.cala(); shell.abort.abort(); painel.dispose(); cabine.dispose(); ef.dispose(); mar.dispose(); terra.dispose(); ar.dispose(); env?.dispose(); soltarAlvos(); soltarChapas(); soltarJatos(); soltarGente(); shell.dispose(cena); };
  return Object.assign(fim, { ocupado: () => modo === 'voo', pausa });
}
