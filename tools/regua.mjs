// Mede a arma em primeira pessoa e imprime a tabela: `npm run regua`, ou `npm run regua -- falcao vento` para algumas armas.
// Serve para afinar src/games/ultima-rodada/viewmodel/perfis.js com número, e não só no olho.
import { WEAPONS, agacha, cadencia, corre, desce, giro, parado, pouso, tiro } from '../testes/bancada.mjs';
const pede = process.argv.slice(2), ids = pede.length ? pede : ['vento', 'trovao', 'marimbondo', 'falcao', 'marreta', 'muralha', 'arpao'], ruim = ids.find((id) => !WEAPONS[id]);
if (ruim) { console.error(`Não existe a arma "${ruim}". As que existem: ${Object.keys(WEAPONS).join(', ')}`); process.exit(1); }
const mostra = (titulo, faz, l = ids) => { console.log('\n' + titulo); console.table(Object.fromEntries(l.map((id) => [WEAPONS[id].name, faz(id)]))); }, fogo = ids.filter((id) => !WEAPONS[id].melee);
mostra('Virando para a direita a 180°/s (atraso > 0: o cano fica para trás)', (id) => giro(id, 180));
mostra('O mesmo, mirando', (id) => giro(id, 180, { mira: 1 }), fogo);
mostra('Virando para baixo a 180°/s (atraso > 0: o cano fica para cima)', (id) => desce(id, 180));
mostra('Um tiro', (id) => tiro(id), fogo);
mostra('Um tiro, mirando', (id) => tiro(id, { mira: 1 }), fogo);
mostra('Correndo reto: curso do balanço', (id) => corre(id));
mostra('Parado por 10 s: curso do balanço', (id) => parado(id));
mostra('Pouso de um pulo no plano, e agachar', (id) => { const a = agacha(id); return { pouso_mm: pouso(id).desce_mm, agacha_mm: a.desce_mm, rola_graus: a.rola_graus }; });
mostra('Tiros por minuto segurando o gatilho', (id) => ({ ficha: WEAPONS[id].rpm, ...Object.fromEntries([60, 75, 144, 240].map((h) => [h + ' FPS', cadencia(id, h)])) }), fogo.filter((id) => WEAPONS[id].auto));
