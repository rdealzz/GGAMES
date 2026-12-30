// Teste de fumaça no navegador: abre o jogo de verdade em cada modo, anda, pula, agacha, atira e recarrega, e falha com qualquer erro no console.
// Uso, com `npm run dev` ligado em outro terminal:  node tests/e2e/fumaca.mjs [modo] [mapa] [porta] [imagem.png]
// Precisa do Playwright, que não é dependência do projeto: npm i --no-save playwright && npx playwright install chromium
import { createRequire } from 'node:module';
import { delimiter } from 'node:path';
let pw; for (const de of [import.meta.url, ...(process.env.NODE_PATH || '').split(delimiter).filter(Boolean).map((p) => 'file://' + p + '/x.js'), 'file:///home/user/x.js']) { try { pw = createRequire(de)('playwright'); break; } catch { /* tenta o próximo lugar */ } }
if (!pw) { console.error('Falta o Playwright. Veja o começo deste arquivo.'); process.exit(2); }

const [,, modo = 'mata', mapa = 'porto', porta = '5173', imagem] = process.argv, erros = [];
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); }); p.on('pageerror', (e) => erros.push(e.stack || e.message));
await p.addInitScript((l) => { for (const k in l) localStorage.setItem('ggames:' + k, JSON.stringify(l[k])); }, { quality: 'baixa', cheia: false, 'rodada.modo': modo, 'rodada.mapa': mapa });
await p.goto(`http://localhost:${porta}/#ultima-rodada`); await p.waitForFunction(() => window.__game?.mode === 'menu', null, { timeout: 240000 });
await p.evaluate(() => { window.__dt = 1 / 60; return __game.newGame(); });
const antes = await p.evaluate(() => { const g = __game.game; if (g.phase === 'buy') g.time = 0; g.player.safe = 1e9; g.player.hp = 1e6; g.player.armor = 0; window.__tiros = 0; const e = g.emit; g.emit = (t, ...a) => { if (t === 'shot' && a[0] === g.player) window.__tiros++; e(t, ...a); }; return g.player.pos.toArray(); });
// Espera por quadros, não por segundos: sem placa de vídeo o jogo roda devagar, mas cada quadro vale 1/60 s. A imagem fica minúscula até a foto
await p.evaluate(() => { const s = __game.shell, R = s.post.render; s.parado = true; s.normal = s.resize; s.resize = () => {}; s.renderer.setPixelRatio(0.08); s.post.resize(76, 43); window.__q = 0; s.post.render = function (...a) { window.__q++; R.apply(this, a); }; });
const quadros = async (n) => { const q = await p.evaluate(() => window.__q); await p.waitForFunction((x) => window.__q >= x, q + n, { timeout: 60000 }); };
await p.keyboard.press('F3'); await p.keyboard.down('KeyW'); await quadros(60); await p.keyboard.press('Space'); await quadros(20); await p.keyboard.down('KeyC'); await quadros(25); await p.keyboard.up('KeyC'); await p.keyboard.up('KeyW');
// Clica de verdade, um tiro por vez: vale para pistola e para automática
for (let i = 0; i < 3; i++) { await p.evaluate(() => { const I = __game.shell.input; I.buttons.add(0); I.hits.add('Mouse0'); }); await quadros(12); await p.evaluate(() => __game.shell.input.buttons.delete(0)); await quadros(6); }
// Bala que fura: a tela tem de marcar a saída e a parede de trás
const furos = await p.evaluate(() => { const G = __game, P = G.game.player, V = (x) => P.pos.clone().setY(1).add({ x, y: 0, z: 0 }), n = G.ef.furo; G.game.emit('bala', P, 'fura', V(2), V(6), [0, -1], 'metal', [0, 1, 'madeira']); return G.ef.furo - n; }); if (furos !== 2) erros.push(`bala que fura marcou ${furos} furos, esperava 2`);
await p.keyboard.press('KeyR'); await quadros(30);
if (imagem) { await p.evaluate(() => { const s = __game.shell; s.resize = s.normal; s.resize(); }); await quadros(3); }
const r = await p.evaluate((antes) => { const g = __game.game, P = g.player; return { modo: __game.mode, andou: Math.hypot(P.pos.x - antes[0], P.pos.z - antes[2]), tiros: window.__tiros, vivo: P.alive, y: P.pos.y, medidor: document.querySelector('.perfil pre')?.textContent }; }, antes);
if (imagem) await p.screenshot({ path: imagem }); await b.close();
if (r.modo !== 'play') erros.push('a partida não está em jogo: ' + r.modo); if (!(r.andou > 0.5)) erros.push('o jogador não andou'); if (!r.tiros) erros.push('a arma não atirou');
console.log(`${modo}/${mapa}: andou ${r.andou.toFixed(1)} m, ${r.tiros} tiros, ${erros.length} erros\n${r.medidor || ''}`); for (const e of erros) console.error('  ' + e.slice(0, 600));
process.exit(erros.length ? 1 : 0);
