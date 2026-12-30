import './style.css';
import capaMare from './assets/capa-mare-alta.jpg';
import capaRodada from './assets/capa-ultima-rodada.jpg';
import capaCaca from './assets/capa-caca-livre.jpg';
import { ligar, som } from './abertura.js';
import { bindDisplay, displaySettings, medirTela } from './shared/opcoes.js';
import { store } from './shared/store.js';
import { formatTime } from './shared/util.js';

const recorde = (id, nome) => { const t = store.get('mare.tempo2.' + id, null); return t ? [nome, formatTime(t)] : null; };
const PROVAS = [['orla', 'Volta da Orla'], ['serra', 'Subida da Serra'], ['areia', 'Rali da Areia'], ['reta', 'Retão da BR'], ['descida', 'Descida do Morro'], ['centro', 'Circuito do Centro']];
// Para adicionar um jogo novo: crie a pasta em src/games e registre aqui.
const GAMES = [
  { id: 'mare-alta', title: 'Maré Alta', text: 'Corrida em mundo aberto na praia. Monte seu carro na oficina e dispute as provas.', cover: capaMare, pos: '64% 50%', cor: '#ff5a36', on: '#1b0905', load: () => import('./games/mare-alta/index.js'),
    dados: () => [...PROVAS.map((q) => recorde(...q)).filter(Boolean).slice(0, 3), store.get('mare.conchas', []).length ? ['Conchas', `${store.get('mare.conchas', []).length} de 15`] : null] },
  { id: 'ultima-rodada', title: 'Última Rodada', text: 'Tiro tático contra bots, em rodadas ou mata-mata, e um modo zumbis em que a horda cresce a cada rodada. Pede teclado e mouse.', cover: capaRodada, pos: '70% 40%', cor: '#c9f04b', on: '#141a04', load: () => import('./games/ultima-rodada/index.js'),
    dados: () => { const m = store.get('rodada.modo', 'rodadas'), z = store.get('rodada.zumbis', 0); return [['Mapa', m === 'zumbis' ? 'Quarentena' : { porto: 'Porto', vila: 'Vila', estacao: 'Estação' }[store.get('rodada.mapa', 'porto')]], ['Modo', { mata: 'Mata-mata', zumbis: 'Zumbis' }[m] || 'Rodadas'], z ? ['Recorde nos zumbis', `Rodada ${z}`] : null]; } },
  { id: 'caca-livre', title: 'Caça Livre', text: 'Combate aéreo a jato. Decole do porta-aviões, voe rente ao cânion e cace até não sobrar nenhum.', cover: capaCaca, pos: '58% 50%', cor: '#ffa23a', on: '#1d0f02', load: () => import('./games/caca-livre/index.js'),
    dados: () => { const p = Object.values(store.get('caca.prog', {})), a = store.get('caca.abates', 0), o = store.get('caca.onda', 0); return [p.length ? ['Missões', `${p.length} de 5`] : null, a ? ['Abates', a] : null, o ? ['Recorde de ondas', o] : null]; } },
];

const app = document.getElementById('app');
let stop = null, token = 0, ligado = false;
let saindo = false, atual = '';
const home = () => { saindo = true; location.hash = ''; };

function inicio() {
  const ac = new AbortController(), on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: ac.signal });
  let i = Math.max(0, GAMES.findIndex((g) => g.id === store.get('ultimo', GAMES[0].id)));
  const el = document.createElement('main');
  el.className = 'casa';
  el.innerHTML = `
    <div class="fundos" aria-hidden="true">${GAMES.map((g) => `<img src="${g.cover}" alt="" style="object-position:${g.pos}">`).join('')}</div>
    <header><h1>GGames</h1><button class="aj" aria-expanded="false">Ajustes</button><time></time></header>
    <nav aria-label="Jogos">${GAMES.map((g, k) => `<button data-i="${k}" aria-label="${g.title}"><img src="${g.cover}" alt="" style="object-position:${g.pos}"></button>`).join('')}</nav>
    <section aria-live="polite"><h2></h2><p></p><a class="jogar">Jogar</a><dl></dl></section>
    <footer><span><kbd>←</kbd><kbd>→</kbd> escolher</span><span><kbd>Enter</kbd> jogar</span></footer>
    <dialog><form method="dialog"><h2>Ajustes</h2><label>Volume<input name="vol" type="range" min="0" max="1" step="0.05" value="${store.get('volume', 0.7)}"></label>${displaySettings()}<button class="ok">Pronto</button></form></dialog>`;
  app.append(el);
  const $ = (s) => el.querySelector(s), tiles = [...el.querySelectorAll('nav button')], fundos = [...el.querySelectorAll('.fundos img')];
  function mostra(k, foco) {
    const mudou = k !== i; i = k; const g = GAMES[i]; store.set('ultimo', g.id);
    el.style.setProperty('--cor', g.cor); el.style.setProperty('--on', g.on);
    tiles.forEach((t, n) => { t.setAttribute('aria-pressed', n === i); t.tabIndex = n === i ? 0 : -1; }); fundos.forEach((f, n) => f.classList.toggle('ativo', n === i));
    const s = $('section'); s.classList.remove('troca'); void s.offsetWidth; s.classList.add('troca');
    $('section h2').textContent = g.title; $('section p').textContent = g.text; $('.jogar').href = '#' + g.id;
    $('dl').innerHTML = g.dados().filter(Boolean).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    if (mudou) som.mover(); if (foco) tiles[i].focus({ preventScroll: true });
  }
  const joga = () => { som.ligar(); som.entrar(); location.hash = GAMES[i].id; };
  tiles.forEach((t, k) => on(t, 'click', () => { som.ligar(); if (k === i) joga(); else mostra(k, true); }));
  on($('.jogar'), 'click', (e) => { e.preventDefault(); joga(); });
  const dlg = $('dialog');
  on($('.aj'), 'click', () => { dlg.showModal(); $('.aj').setAttribute('aria-expanded', 'true'); });
  on(dlg, 'close', () => $('.aj').setAttribute('aria-expanded', 'false'));
  on(dlg, 'click', (e) => e.target === dlg && dlg.close());
  on($('[name=vol]'), 'input', (e) => { store.set('volume', +e.target.value); som.ligar(); som.mover(); });
  bindDisplay(dlg, on);
  on(window, 'keydown', (e) => {
    if (dlg.open) return;
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.code];
    if (d) { e.preventDefault(); som.ligar(); const n = Math.min(GAMES.length - 1, Math.max(0, i + d)); if (n !== i) mostra(n, true); }
  });
  const hora = () => { $('time').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  hora(); const relogio = setInterval(hora, 5000);
  let antes = {}, segue = true;
  (function controle() { // controle de videogame
    if (!segue) return;
    const g = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (g && !dlg.open) {
      const x = g.axes[0] || 0, now = { e: x < -0.5 || g.buttons[14]?.pressed, d: x > 0.5 || g.buttons[15]?.pressed, a: g.buttons[0]?.pressed };
      if (now.d && !antes.d && i < GAMES.length - 1) mostra(i + 1, true); if (now.e && !antes.e && i > 0) mostra(i - 1, true); if (now.a && antes.a === false) joga();
      antes = { e: !!now.e, d: !!now.d, a: !!now.a };
    }
    requestAnimationFrame(controle);
  })();
  mostra(i, true); medirTela();
  return () => { segue = false; clearInterval(relogio); ac.abort(); el.remove(); };
}

async function route(recomeca = false) {
  const quer = location.hash.slice(1);
  // Voltar do navegador (tecla, gesto ou botão lateral do mouse) no meio da partida: pausa em vez de fechar o jogo
  if (recomeca !== true && stop?.ocupado?.() && !saindo && quer !== atual) { history.pushState(null, '', '#' + atual); stop.pausa(); return; }
  saindo = false; atual = quer;
  const me = ++token;
  stop?.();
  stop = null;
  app.innerHTML = '';
  const game = GAMES.find((g) => g.id === quer);
  if (!game) {
    document.title = 'GGames';
    if (ligado) { stop = inicio(); return; }
    ligar(app, () => { ligado = true; if (me === token) stop = inicio(); });
    return;
  }
  ligado = true;
  document.title = `${game.title} · GGames`;
  store.set('ultimo', game.id);
  app.innerHTML = `<div class="carrega" style="--cor:${game.cor}"><img src="${game.cover}" alt="" style="object-position:${game.pos}"><h2>${game.title}</h2><i></i><p>Montando o cenário</p></div>`;
  const espera = app.firstElementChild;
  try {
    const mod = await game.load();
    await new Promise((r) => setTimeout(r, 60)); // deixa a tela aparecer antes do trabalho pesado
    if (me !== token) return;
    const end = await mod.start(app, home);
    if (me !== token) return end();
    stop = end;
    espera.classList.add('foi'); setTimeout(() => espera.remove(), 500);
  } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="erro"><p>Não consegui abrir o jogo. Seu navegador precisa de WebGL 2 ativado.</p><a href="#">Voltar para o início</a></div>';
  }
}
addEventListener('hashchange', () => route());
addEventListener('ggames:reabrir', () => route(true));
// Placa de vídeo caiu ou o jogo travou: reabre sozinho, com a qualidade um degrau abaixo
let quedas = 0;
addEventListener('ggames:queda', async (e) => {
  if (!stop) return;
  const video = e.detail === 'video';
  store.set('queda', { jogo: atual, motivo: e.detail, quando: Date.now() });
  if (++quedas > 3) { stop(); stop = null; app.innerHTML = `<div class="erro"><p>${video ? 'A placa de vídeo parou de responder várias vezes. Em Ajustes, escolha a qualidade Baixa.' : 'O jogo encontrou um erro e não conseguiu continuar.'}</p><a href="#">Voltar para o início</a></div>`; return; }
  await route(true);
  const aviso = document.createElement('p'); aviso.className = 'aviso'; aviso.role = 'status'; aviso.textContent = video ? 'A placa de vídeo parou de responder. Reabri o jogo com a qualidade um pouco menor.' : 'O jogo travou com um erro e foi reaberto.';
  document.body.append(aviso); setTimeout(() => aviso.remove(), 7000);
});
// Saiu versão nova com a página aberta: as partes antigas somem do servidor. Recarrega uma vez, em vez de mostrar erro
addEventListener('vite:preloadError', (e) => { const antes = +sessionStorage.getItem('ggames:recarregou') || 0; if (Date.now() - antes < 60000) return; sessionStorage.setItem('ggames:recarregou', Date.now()); e.preventDefault(); location.reload(); });
route();
