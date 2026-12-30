import { clamp, lerp } from '../core/util.js';

// Movimento de quem anda: jogador, bot e, no futuro, o servidor. Recebe um corpo (pos, vel, agacha, ground...) e um pedido, e anda um passo.
// Não sabe de tela nem de teclado, e só fala com o mapa por `toca` e `apoio`: o mesmo pedido, do mesmo estado, dá sempre o mesmo resultado.
//
// Tudo que se sente no movimento está nesta tabela. Medidas em metros e segundos.
export const CORPO = {
  raio: 0.34, altura: 1.8, abaixa: 0.52, // agachado perde 52 cm
  correr: 5.4, silencio: 0.5, agachado: 0.38,
  // Chão. O atrito é proporcional à velocidade, e abaixo de `firme` vira fixo, para parar de verdade em vez de escorregar para sempre.
  // Acelerar contra o atrito dá uma curva que sai rápido e assenta sozinha: 95% da corrida em cerca de 0,25 s, parada em 0,3 s
  atrito: 5.8, firme: 2.2, acelera: 7,
  // Ar. Dá para curvar o pulo, não para voar: cada passo só soma até `arTeto` no rumo pedido, e o total não passa de `arMax` vezes a corrida
  arAcelera: 14, arTeto: 0.75, arMax: 1.1,
  gravidade: 15.5, pulo: 6.05, // sobe 1,18 m: os caixotes têm 1,10
  adiantado: 0.13, atrasado: 0.09, // o pulo vale se apertado pouco antes de pousar ou pouco depois de sair da beirada
  // Pular sem parar cansa: cada pulo soma, só o chão descansa. Um segundo pulo imediato perde altura e velocidade
  cansaco: 0.5, descanso: 1.6, pesaPulo: 0.16, pesaVel: 0.3,
  degrau: 0.36, // sobe e desce sem pular
  abaixar: 7, levantar: 5.5,
  pouso: 0.05, pousoMax: 0.5, // cair freia a corrida por um instante, conforme a queda
};
const C = CORPO, suave = (t) => t * t * (3 - 2 * t);
export const altura = (c) => C.altura - c.crouch * C.abaixa;

/** Anda um passo. `x`, `z`: rumo pedido, qualquer tamanho. `vel`: corrida máxima agora (arma, mira, fôlego). Escreve em `c` e marca `hopped` e `landed` */
export function mover(c, mapa, dt, x, z, vel, walk, duck) {
  const v = c.vel;
  agachar(c, mapa, dt, duck);
  const l = Math.hypot(x, z); if (l) { x /= l; z /= l; }
  const max = vel * Math.min(lerp(1, C.agachado, c.crouch), walk ? C.silencio : 1);

  c.jumpAsk -= dt; c.air = c.ground ? 0 : c.air + dt;
  c.cansa = Math.max(0, (c.cansa || 0) - (c.ground ? dt * C.descanso : 0));
  if (c.jumpAsk > 0 && c.air < C.atrasado && v.y <= 0.01) {
    limita(v, max * (C.arMax - c.cansa * C.pesaVel)); // é aqui que o pulo repetido deixa de ganhar velocidade
    v.y = C.pulo * (1 - c.cansa * C.pesaPulo); c.cansa = Math.min(1, c.cansa + C.cansaco);
    c.ground = false; c.air = 1; c.jumpAsk = 0; c.hopped = true;
  }

  if (c.ground) {
    const sp = Math.hypot(v.x, v.z); if (sp > 0) { const k = Math.max(0, sp - Math.max(sp, C.firme) * C.atrito * dt) / sp; v.x *= k; v.z *= k; }
    if (l) empurra(v, x, z, max, C.acelera * max * dt);
  } else if (l) {
    const antes = Math.hypot(v.x, v.z); empurra(v, x, z, C.arTeto, C.arAcelera * max * dt); limita(v, Math.max(antes, max * C.arMax));
  }

  const firme = c.ground; // estava no chão e não pulou: pode subir e descer degrau
  desliza(c, mapa, 'x', v.x * dt, firme); desliza(c, mapa, 'z', v.z * dt, firme);

  // Metade da gravidade antes, metade depois: a altura do pulo sai exata em qualquer tamanho de passo
  const g = C.gravidade * dt * 0.5; v.y -= g; const cai = v.y; c.pos.y += cai * dt; v.y -= g; c.ground = false;
  if (c.pos.y <= 0) { c.pos.y = 0; c.ground = true; }
  const s = mapa.toca(c.pos.x, c.pos.y, c.pos.z, C.raio, altura(c));
  if (s) { if (cai <= 0) { c.pos.y = s.max.y; c.ground = true; } else { c.pos.y = s.min.y - altura(c); v.y = 0; } }
  if (firme && !c.ground && cai <= 0) { const y = mapa.apoio(c.pos.x, c.pos.y, c.pos.z, C.raio); if (c.pos.y - y <= C.degrau) { c.pos.y = y; c.ground = true; } } // desce o degrau colado nele
  if (c.ground) { if (cai < -3) { c.landed = -cai; c.slow = Math.max(c.slow, Math.min(C.pousoMax, -cai * C.pouso)); } v.y = 0; c.step += Math.hypot(v.x, v.z) * dt; }
}

function agachar(c, mapa, dt, duck) {
  const a = c.agacha || 0, n = clamp(a + (duck ? dt * C.abaixar : -dt * C.levantar), 0, 1), k = suave(n);
  if (k < c.crouch && mapa.toca(c.pos.x, c.pos.y, c.pos.z, C.raio, C.altura - k * C.abaixa)) return; // sem espaço para levantar: continua abaixado
  c.agacha = n; c.crouch = k;
}
function empurra(v, x, z, teto, a) { const falta = teto - (v.x * x + v.z * z); if (falta > 0) { a = Math.min(falta, a); v.x += x * a; v.z += z * a; } }
function limita(v, max) { const s = Math.hypot(v.x, v.z); if (s > max) { v.x *= max / s; v.z *= max / s; } }

/** Um eixo por vez: bater numa parede tira só a velocidade contra ela. Com `sobe`, obstáculo baixo com espaço em cima vira degrau */
export function desliza(c, mapa, k, d, sobe = false) {
  if (!d) return;
  const p = c.pos, h = altura(c); p[k] += d;
  const s = mapa.toca(p.x, p.y, p.z, C.raio, h); if (!s) return;
  if (sobe && s.max.y - p.y <= C.degrau && !mapa.toca(p.x, s.max.y, p.z, C.raio, h)) { p.y = s.max.y; return; }
  p[k] = d > 0 ? s.min[k] - C.raio - 1e-4 : s.max[k] + C.raio + 1e-4; c.vel[k] = 0;
}
