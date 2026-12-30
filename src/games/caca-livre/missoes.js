import * as THREE from 'three';
import { INIMIGOS } from './pintura.js';
import { novaIA } from './bando.js';
import { leito } from './terra.js';
import { sam, abrigo } from './alvos.js';

// Missões. Cada etapa tem objetivo, montagem e a condição de fim; se o jogador cai, volta no começo da etapa.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const PORTA = V(-4000, 0, 14000);
/** Põe n inimigos a `dist` do jogador, em leque, vindo na direção dele */
export function chega(J, tipo, n, { dist = 5200, ini = 0.4, alt = 0, abre = 0.5, lado = 0, ...o } = {}) {
  const e = J.eu, f = e.voo.frente(), a0 = Math.atan2(-f.x, -f.z) + lado, l = []; for (let i = 0; i < n; i++) { let a = a0 + (i - (n - 1) / 2) * abre * 0.4, p = V(e.pos.x - Math.sin(a) * (dist + i * 160), 0, e.pos.z - Math.cos(a) * (dist + i * 160)); if (Math.abs(p.x) > 20500 || Math.abs(p.z) > 20500) p.set(e.pos.x + Math.sin(a) * dist, 0, e.pos.z + Math.cos(a) * dist); p.y = Math.max(Math.min(7000, Math.max(700, e.pos.y) + alt + (i % 3) * 120), Math.max(0, J.terra.chao(p.x, p.z)) + 500); l.push(J.nave(tipo, 1, p, e.pos, { ini: Array.isArray(ini) ? ini[i % ini.length] : ini, ...o })); } return l;
}
const ala = (J) => { const e = J.eu, p = V(38, 4, 30).applyQuaternion(e.voo.q).add(e.pos); J.faisca = J.nave('carcara', 0, p, p.clone().add(e.voo.frente()), { ini: 0.62, nome: 'Faísca', num: '12', hp: 400 }); };
const acabou = (J) => J.inimigos().length === 0;

export const MISSOES = [
  { id: 'primeira', nome: 'Primeira Caça', onde: 'costa', hora: 'tarde', lugar: 'Mar das Ilhas, pôr do sol', conves: true, meta: 210, texto: 'Decole do porta-aviões e limpe o céu sobre as ilhas. Faísca voa na sua asa.',
    etapas: [
      { obj: 'Suba com Faísca', ini(J) { J.conves(); ala(J); J.faisca.fora = false; J.radio('Convés', 'Carcará Um, catapulta livre. Pista é sua.'); }, fim: (J) => J.solto > 5 },
      { obj: 'Derrube a patrulha', ini(J) { chega(J, 'abutre', 2, { ini: 0.18, dist: 5600 }); J.radio('Faísca', 'Dois contatos na frente. Trave a mira e solte o míssil.'); }, fim: acabou },
      { obj: 'Derrube o segundo grupo', ini(J) { chega(J, 'abutre', 3, { ini: [0.3, 0.2, 0.35], dist: 6000, alt: 600, lado: 0.7 }); J.radio('Faísca', 'Mais três, vindo de cima. Se um grudar em você, puxe forte e solte as iscas.'); }, fim: acabou },
      { obj: 'Elimine todos', ini(J) { chega(J, 'abutre', 4, { ini: [0.45, 0.3, 0.3, 0.5], dist: 6200, lado: -0.8 }); J.radio('Convés', 'Quatro na direção do navio. Nenhum passa.'); }, fim: acabou },
    ] },
  { id: 'teto', nome: 'Teto e Piso', onde: 'canion', hora: 'manha', lugar: 'Cânion Vermelho, manhã', meta: 200, soCanhao: true, texto: 'Duelo de treino contra os instrutores, só no canhão. Abaixo de 1.500 m o piso conta como chão.', piso: 1500,
    etapas: [
      { obj: 'Vença o instrutor Tatu', ini(J) { J.poe(V(leito(9000), 3000, 9000), V(leito(0), 3000, 0)); duelo(J, 'Tatu', 0.25); J.radio('Mestre Coruja', 'Regra um: só canhão. Regra dois: 1.500 metros é o piso. Comecem.'); }, fim: acabou, passo: piso },
      { obj: 'Vença a instrutora Vespa', ini(J) { duelo(J, 'Vespa', 0.45); J.radio('Mestre Coruja', 'Tatu está fora. Vespa, mostre como se faz.'); }, fim: acabou, passo: piso },
      { obj: 'Vença Vespa e Coruja', ini(J) { duelo(J, 'Vespa', 0.3); duelo(J, 'Mestre Coruja', 0.55, 0.5); J.radio('Mestre Coruja', 'Nada mal. Agora somos dois.'); }, fim: acabou, passo: piso },
    ] },
  { id: 'rasante', nome: 'Rasante', onde: 'canion', hora: 'tarde', lugar: 'Cânion Vermelho, fim de tarde', meta: 215, texto: 'Voe dentro do cânion, abaixo do radar, acerte o abrigo e suba antes que os mísseis cheguem.',
    etapas: [
      { obj: 'Siga o rio abaixo de 700 m', ini(J) { const z = 20500; J.poe(V(leito(z), 560, z), V(leito(z - 700), 560, z - 700), 240); J.cano = { teto: 700, fim: -12500 }; J.prazo = 150; J.radar = 0; J.naoVeio = 0; for (const z2 of [13000, 6500, 800, -5200]) for (const s of [-1, 1]) { const x = leito(z2) + s * (1500 + ((z2 / 100) % 5) * 90); sam(J, V(x, J.terra.chao(x, z2), z2), { quieto: true }); } J.radio('Comandante Lins', 'Dois minutos e meio até o alvo. Acima de 700 metros o radar vê você.'); },
        passo(J, dt) { const e = J.eu; J.prazo -= dt; const alto = e.pos.y > J.cano.teto; J.radar = Math.max(0, Math.min(1, J.radar + dt * (alto ? 0.45 : -0.3))); if (J.radar >= 1 && !J.visto) { J.visto = true; J.radio('Comandante Lins', 'Radar pegou você! Desça, desça!'); } if (J.radar < 0.4) J.visto = false; J.acorda = J.visto; if (J.prazo <= 0) J.perde('O tempo acabou.'); }, fim: (J) => J.eu.pos.z < J.cano.fim },
      { obj: 'Acerte o abrigo duas vezes', ini(J) { const z = -17200, x = leito(z); if (!J.cano) { J.cano = { teto: 700, fim: -12500 }; J.poe(V(leito(-11000), 560, -11000), V(leito(-11800), 560, -11800), 260); J.prazo = 45; } J.prazo = Math.max(J.prazo, 32); J.casa = abrigo(J, V(x, J.terra.chao(x, z), z)); J.mira = J.casa; J.radio('Faísca', 'Alvo no fundo do vale. Dois mísseis no mesmo buraco.'); }, passo(J, dt) { J.prazo -= dt; if (J.prazo <= 0) J.perde('O tempo acabou.'); }, fim: (J) => !J.casa.viva },
      { obj: 'Suba! Saia do alcance', ini(J) { J.prazo = null; J.radar = null; J.cano = null; if (J.eu.pos.z > -8000 && !J.casa) J.poe(V(leito(-15500), 700, -15500), V(leito(-16500), 1300, -16500), 330); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5, x = J.eu.pos.x + Math.sin(a) * 1900, z = Math.max(-22000, J.eu.pos.z - 1200 + Math.cos(a) * 1700); sam(J, V(x, J.terra.chao(x, z), z), {}); } J.acorda = true; J.radio('Comandante Lins', 'Na mosca! Agora suba com tudo e use as iscas.'); }, fim: (J) => J.eu.pos.y > 3200 || J.naEtapa > 45 },
      { obj: 'Derrube os dois caçadores', ini(J) { J.acorda = false; chega(J, 'abutre', 2, { ini: [0.6, 0.7], dist: 4200, lado: 0.5 }); J.radio('Faísca', 'Dois atrás de você. Resolva e vamos para casa.'); }, fim: acabou },
    ] },
  { id: 'escudo', nome: 'Escudo', onde: 'costa', hora: 'tempestade', lugar: 'Mar aberto, tempestade', navio: true, meta: 280, texto: 'Bombardeiros vêm atrás do porta-aviões. Se eles chegarem perto, lançam. Não deixe.',
    etapas: [
      { obj: 'Derrube os bombardeiros', ini(J) { J.poe(V(-4000, 700, 11500), V(-4000, 760, 0), 260); J.navioHp = 100; ala(J); leva(J, 2, 1, 0.35, 0); J.radio('Convés', 'Dois pesados no radar, com escolta. Eles querem o navio.'); }, fim: acabou, passo: navio },
      { obj: 'Segunda leva', ini(J) { leva(J, 2, 2, 0.45, 1); J.radio('Convés', 'Outra leva, pelo leste. Rápido.'); }, fim: acabou, passo: navio },
      { obj: 'Última leva', ini(J) { leva(J, 3, 2, 0.6, -1); J.radio('Faísca', 'Três pesados. É tudo ou nada.'); }, fim: acabou, passo: navio },
    ] },
  { id: 'fantasma', nome: 'O Fantasma', onde: 'serra', hora: 'noite', lugar: 'Serra Branca, noite', meta: 270, texto: 'Um ás inimigo voa um jato que o radar quase não vê. Chegue perto para travar.',
    etapas: [
      { obj: 'Derrube a escolta', ini(J) { J.poe(V(leito(14000) * 1.15, 3600, 14000), V(0, 3600, 0), 260); chega(J, 'abutre', 3, { ini: [0.5, 0.6, 0.5], dist: 5400 }); J.radio('Comandante Lins', 'Ele está por aí. Primeiro, tire a escolta do caminho.'); }, fim: acabou },
      { obj: 'Derrube o Fantasma', ini(J) { const [f] = chega(J, 'sombra', 1, { ini: 0.98, dist: 3600, alt: 500, hp: 620, nome: 'Fantasma', num: '00', ficha: { hp: 620 } }); f.chefe = true; f.pontos = 1500; f.iscas = 14; J.chefe = f; J.radio('Fantasma', 'Enfim alguém que vale o combustível.'); },
        passo(J) { const f = J.chefe, k = f.hp / f.hpMax; f.fase ??= 0; if (k < 0.66 && f.fase < 1) { f.fase = 1; J.soltaIscas(f); J.radio('Fantasma', 'Você luta como quem já perdeu alguém.'); } if (k < 0.33 && f.fase < 2) { f.fase = 2; J.soltaIscas(f); f.ia.ini = 1.05; J.radio('Fantasma', 'Então vamos até o fim.'); } }, fim: acabou },
    ] },
  { id: 'livre', nome: 'Caça Livre', livre: true, onde: 'costa', hora: 'manha', lugar: 'Você escolhe o céu', texto: 'Cace até eliminar todos. Cada onda traz mais e melhores. Vá até onde aguentar.',
    etapas: [{ obj: '', ini(J) { if (!J.onda) { J.onda = 0; J.poe(J.mis.onde === 'costa' ? V(-6000, 1250, 9000) : V(leito(9000) * (J.mis.onde === 'serra' ? 1.15 : 1), 3600, 9000), V(0, 2600, 0), 260); } }, passo(J, dt) { if (acabou(J)) { J.folga = (J.folga ?? 1.2) - dt; if (J.folga < 0) { J.folga = 4.5; onda(J, ++J.onda); } } else J.folga = 4.5; }, fim: () => false }] },
];
const duelo = (J, nome, ini, lado = 0) => { const [e] = chega(J, nome === 'Tatu' ? 'carcara' : 'gaviao', 1, { ini, dist: 3000, nome, pint: INIMIGOS.instrutor, lado }); e.treino = true; e.imune = true; e.hp = e.hpMax = 210; J.duelos = [...(J.duelos || []), { e, t: 0, d: 1e9 }]; e.pontos = 250; return e; };
/** O duelo só vale depois que os dois se cruzam, como no treino de verdade */
function piso(J, dt) { for (const q of J.duelos || []) { if (!q.e.imune) continue; const d = q.e.pos.distanceTo(J.eu.pos); q.t += dt; if ((d < 700 && d > q.d) || q.t > 14) { q.e.imune = false; if (!J.vale) J.aviso('vale'); J.vale = true; } q.d = d; } if (!(J.duelos || []).some((q) => q.e.imune)) J.vale = false; const b = J.eu.pos.y < J.mis.piso; J.baixo = b ? (J.baixo || 0) + dt : 0; if (J.baixo > 5) J.perde('Você passou do piso.'); }
function leva(J, n, esc, ini, lado) {
  const base = V(-2000 + lado * 10500, 720 + Math.random() * 120, -3500 + Math.abs(lado) * 3500), alvo = V(PORTA.x, 760, PORTA.z); for (let i = 0; i < n; i++) { const p = base.clone().add(V((i - (n - 1) / 2) * 420, i * 60, i * -260)); const b = J.nave('baleia', 1, p, alvo, { ini: 0.5, v: 150, ia: novaIA(0.5, { rota: [alvo.clone()], motor: 0.35, perto: 900, anda(a, J2, dt, d) { a.cdN = (a.cdN ?? 3) - dt; if (d < 5200 && a.cdN < 0) { a.cdN = 11; const q = J2.lanca(a, J2.navio, 'navio'); const mis = J2.alvo({ nome: 'Míssil', pos: q.pos, vel: q.vel, raio: 14, hp: 20, estouro: 0.8, pontos: 150, passo() { if (q.fim) mis.viva = false; }, morre() { q.fim = true; } }); J2.radio('Convés', 'Míssil vindo para o navio!'); } a.tCauda = (a.tCauda ?? 0) - dt; const e = J2.eu, dd = e.pos.distanceTo(a.pos); if (e.viva && dd < 900 && a.tCauda < 0) { a.tCauda = 0.11; J2.atira(a, e.pos.clone().sub(a.pos).normalize(), 0.07, 3, 0.4, 1, 0.45); } } }) }); b.pontos = 400; }
  for (let i = 0; i < esc; i++) J.nave('abutre', 1, base.clone().add(V((i ? 1 : -1) * 700, 180, 300)), alvo, { ini });
}
function navio(J) { if (J.navio && !J.navio.viva) J.perde('O porta-aviões foi atingido.'); }
/** Ondas do modo sem fim: cresce o número, a perícia e o tipo */
export function onda(J, n) {
  const e = J.eu; if (n > 1) { e.hp = Math.min(e.hpMax, e.hp + e.hpMax * 0.4); e.curtos = Math.min(e.curtosMax, e.curtos + 14); e.longos = Math.min(e.longosMax, e.longos + 6); e.iscas = 6; }
  const q = Math.min(9, 2 + Math.floor(n * 0.8)), ini = Math.min(0.95, 0.16 + n * 0.065), lado = (Math.random() - 0.5) * 2; const s = n % 5 === 0 ? 1 : 0; chega(J, 'abutre', q - s, { ini: [ini, ini * 0.8, ini * 0.9], dist: 5200, lado }); if (s) { const [c] = chega(J, 'sombra', 1 + (n >= 10 ? 1 : 0), { ini: Math.min(1, ini + 0.2), dist: 5600, lado, nome: 'Ás' }); c.pontos = 700; }
  if (n % 3 === 0) { const p = V(Math.max(-15000, Math.min(15000, e.pos.x + 4500)), Math.max(e.pos.y, 2600), Math.max(-15000, Math.min(15000, e.pos.z - 5000))); for (let i = 0; i < 1 + (n > 6 ? 1 : 0); i++) { const r = [p.clone().add(V(-9000, 0, 8000)), p.clone().add(V(9000, 300, -8000))]; J.nave('baleia', 1, p.clone().add(V(i * 400, i * 80, 0)), r[0], { v: 170, ia: novaIA(0.5, { rota: [...r, ...r, ...r, ...r], passo: 0, motor: 0.5, perto: 900 }) }); } }
  J.aviso('onda', n); J.som?.onda();
}
