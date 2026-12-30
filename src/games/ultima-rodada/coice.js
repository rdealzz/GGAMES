import { clamp, lerp, rng } from '../../shared/util.js';

// Recuo e precisão: tudo que tira a bala do centro da mira. Não sabe nada de tela.
//  recuo (f.punch) = para onde a rajada leva a arma. É quase igual toda vez, então dá para aprender e segurar no mouse
//  imprecisão      = o sorteio em volta desse ponto. Cresce andando, pulando e atirando sem parar

const TIROS = 48, PASSADA = 5.4; // m/s de quem corre com a faca na mão
const RAPIDO = 34;               // o tiro empurra a mira em cerca de 1/34 s, em vez de dar um salto
const VOLTA = 1.6;                // com o dedo no gatilho, ela mal volta entre um tiro e outro
const desenhos = new Map();

/** Desenho da rajada, gerado da semente da arma: quanto a mira anda para o lado e para cima em cada tiro */
export function desenho(w) {
  const chave = `${w.semente}|${w.kick}`; let D = desenhos.get(chave); if (D) return D;
  const r = rng(w.semente), larg = w.lado * 4.2; D = [];
  let lado = r() < 0.5 ? -1 : 1, de = 0, ate = lado * larg * 0.22, ini = 0, dura = 4, antes = 0, alto = 0;
  for (let n = 0; n < TIROS; n++) {
    if (n - ini >= dura) { ini = n; dura = 5 + Math.floor(r() * 5); de = ate; lado = -lado; ate = lado * larg * (0.55 + r() * 0.45); } // vira para o outro lado
    const t = (n - ini + 1) / dura, x = lerp(de, ate, t * t * (3 - 2 * t));
    const cai = alto * (1 - Math.exp((-VOLTA * 60) / w.rpm)), cima = n < w.sobe ? w.kick * (n ? 1.34 - 0.26 * (n / w.sobe) : 0.7) : cai * 0.9; // sai leve, sobe com força e depois só segura no alto
    const y = cima * (0.94 + r() * 0.12); D.push([x - antes, y]); antes = x; alto += y - cai;
  }
  desenhos.set(chave, D); return D;
}

/** Um tiro: empurra a mira e abre a imprecisão. `segura` = quanto a arma está firme no olho */
export function dispara(f, w, segura = 0) {
  if (f.isPlayer) { // o erro dos bots já é o da mão deles (bot.js)
    const D = desenho(w), [x, y] = D[Math.min(D.length - 1, Math.floor(f.shots))], q = 1 - 0.2 * segura - 0.08 * f.crouch, solto = w.kick * 0.07;
    f.punch.vx += (x + (Math.random() - 0.5) * solto) * q * RAPIDO; f.punch.vy += (y + (Math.random() - 0.5) * solto) * q * RAPIDO;
  }
  f.shots++; f.abre = Math.min(f.abre + w.abre, w.abre * 6);
}

/** A mira volta sozinha: devagar durante a rajada, depressa quando o dedo solta */
export function recupera(f, dt) {
  const w = f.weapon, P = f.punch, solto = f.sinceShot > Math.min(0.17, 60 / (w.rpm || 600)) + 0.05;
  const e = Math.exp(-RAPIDO * dt), m = (1 - e) / RAPIDO; P.x += P.vx * m; P.y += P.vy * m; P.vx *= e; P.vy *= e;
  const l = Math.hypot(P.x, P.y); if (l > 0) { const k = Math.max(0, l * Math.exp(-(solto ? 7 : VOLTA) * dt) - (solto ? 0.09 * dt : 0)) / l; P.x *= k; P.y *= k; } // a parte reta termina a volta: sem ela a mira nunca chegava ao zero
  if (solto) f.shots = Math.max(0, f.shots - dt * 22);
  f.abre *= Math.exp((-2.3 / ((w.firme || 0.35) * (1 - 0.2 * f.crouch))) * dt); f.tombo *= Math.exp(-7 * dt);
}

/** Quanto a bala pode fugir da mira agora, em radianos */
export function imprecisao(f) {
  const w = f.weapon; if (w.melee) return 0;
  const vai = Math.hypot(f.vel.x, f.vel.z) / (PASSADA * w.speed), corre = clamp((vai - 0.34) / 0.61, 0, 1); // até um terço da velocidade ainda conta como parado: freou, pode atirar
  let s = (w.scope && f.scoped ? w.scoped : w.spread) * (1 - 0.3 * f.crouch);
  s += w.move * (f.manso ? corre : Math.sqrt(corre)); // correndo a mira abre logo no começo; em passo silencioso, aos poucos
  if (!f.ground) s += 0.075 + 0.0035 * Math.min(7, Math.abs(f.vel.y)); // no ar, pior ainda subindo ou caindo depressa
  s += f.tombo + f.abre * (1 - 0.25 * f.crouch);
  return w.scope ? s : s * (1 - 0.66 * f.ads);
}

/** Direção de uma bala: centro no recuo, sorteio mais denso no meio e, na escopeta, a abertura dos chumbos */
export function direcao(f, w, d) {
  let pitch = f.pitch + f.punch.y, yaw = f.yaw + f.punch.x;
  const poe = (r) => { const a = Math.random() * 6.283; pitch += Math.sin(a) * r; yaw += Math.cos(a) * r; };
  poe(Math.random() * imprecisao(f)); if (w.cone) poe(Math.sqrt(Math.random()) * w.cone * (1 - 0.35 * f.ads));
  return d.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}
export const zera = (f) => { f.punch.x = f.punch.y = f.punch.vx = f.punch.vy = f.abre = f.tombo = f.shots = 0; };
