import './style.css';
import capaMare from './assets/capa-mare-alta.jpg';
import capaRodada from './assets/capa-ultima-rodada.jpg';

// Para adicionar um jogo novo: crie a pasta em src/games e registre aqui.
const GAMES = [
  { id: 'mare-alta', title: 'Maré Alta', text: 'Corrida em mundo aberto numa ilha de praia. Passeie, ache conchas ou dispute as corridas.', cover: capaMare, vars: '--sh:#0c343d;--ac:#ef4b2f;--on:#fff', load: () => import('./games/mare-alta/index.js') },
  { id: 'ultima-rodada', title: 'Última Rodada', text: 'Tiro tático em rodadas, 4 contra 4 com bots. Compre, invada o terminal e controle o recuo. Pede teclado e mouse.', cover: capaRodada, vars: '--sh:#1d1a22;--ac:#c9f04b;--on:#1d1a22', load: () => import('./games/ultima-rodada/index.js') },
];

const app = document.getElementById('app');
let stop = null, token = 0;
const home = () => { location.hash = ''; };

async function route() {
  const me = ++token;
  stop?.();
  stop = null;
  const game = GAMES.find((g) => g.id === location.hash.slice(1));
  if (!game) {
    document.title = 'GGames';
    app.innerHTML = `<main class="lib"><header><h1>GGames</h1><p>Escolha um jogo.</p></header>
      <nav class="shelf">${GAMES.map((g) => `<a href="#${g.id}" style="${g.vars}"><img src="${g.cover}" alt=""><div><h2>${g.title}</h2><p>${g.text}</p><b>Jogar</b></div></a>`).join('')}</nav></main>`;
    return;
  }
  document.title = `${game.title} · GGames`;
  app.innerHTML = '<div class="loading">Montando o cenário…</div>';
  const mod = await game.load();
  await new Promise((r) => setTimeout(r, 50)); // deixa o aviso aparecer antes do trabalho pesado
  if (me !== token) return;
  try {
    app.innerHTML = '';
    stop = mod.start(app, home);
  } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="loading">Não consegui abrir o jogo. Seu navegador precisa de WebGL 2 ativado.</div>';
  }
}
addEventListener('hashchange', route);
route();
