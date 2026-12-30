import { clamp, damp, lerp } from '../../shared/util.js';

// A vontade de quem anda (o encontro com paredes, degraus e rampas é fisica/andar.js), no modelo da Source (Counter-Strike). O peso vem da soma de duas forças: o atrito puxa a
// velocidade para zero e a perna empurra até o teto. Por isso arrancar custa, soltar a tecla ainda desliza um pouco,
// apertar a direção contrária freia na hora e virar faz uma curva em vez de um canto.
// Não há corrida em tecla separada: andar já é correr. Correr mais rápido sem poder atirar tiraria o peso de decidir
// entre fazer barulho (correr) e ir devagar em silêncio (Shift), que é o que move um tático.
// Distâncias em metros, tempos em segundos.
export const MOV = {
  corrida: 5.4,      // com a faca na mão; cada arma multiplica pelo próprio `speed`
  manso: 0.52,       // fração da corrida andando em silêncio
  agachado: 0.36,
  barulho: 0.57,     // acima desta fração de `corrida` o passo faz barulho
  // Chão. EMPURRA tem de ser maior que ATRITO, senão ninguém chega ao teto
  empurra: 5.5, atrito: 5.2,
  parada: 1.75,      // abaixo desta velocidade o atrito para de diminuir: é o que faz parar de vez, sem patinar
  // Ar: quase nenhuma força para a frente, mas virar o mouse junto com A ou D curva o pulo (air strafe)
  ar: 12, arTeto: 0.7,
  arMax: 1.22,       // no ar ninguém passa disto vezes a corrida da arma
  salto: 1.1,        // ao emendar um pulo, o que passar disto vezes a corrida se perde: bunny hop ajuda, mas não vira turbo
  pulo: 3.6,         // 66 cm de altura e 0,73 s no ar, com a gravidade de fisica/materiais.js
  pedido: 0.09,      // apertar pulo até este tempo antes de tocar o chão ainda vale
  borda: 0.08,       // e até este tempo depois de sair da beirada
  // Pouso: cansa as pernas, e o teto de velocidade cai até elas se recuperarem
  cansa: 0.023, cansaMax: 0.36, recupera: 0.6,
  agacha: 6,         // por segundo
};

const veloz = (v) => Math.hypot(v.x, v.z);

export function freia(vel, dt) {
  const s = veloz(vel); if (s < 1e-4) { vel.x = vel.z = 0; return; }
  const k = Math.max(0, s - Math.max(s, MOV.parada) * MOV.atrito * dt) / s; vel.x *= k; vel.z *= k;
}
/** Empurra na direção (x, z), de tamanho 1, até a velocidade NAQUELA direção chegar a `teto` */
export function acelera(vel, x, z, teto, forca, dt) {
  const falta = teto - (vel.x * x + vel.z * z); if (falta <= 0) return;
  const a = Math.min(falta, forca * dt); vel.x += x * a; vel.z += z * a;
}
/** No ar: igual, mas a curva só devolve velocidade até `max`. Quem já vinha mais rápido não é freado */
export function aceleraNoAr(vel, x, z, corrida, dt) {
  const antes = veloz(vel); acelera(vel, x, z, Math.min(MOV.arTeto, corrida), MOV.ar * corrida, dt);
  limita(vel, Math.max(antes, corrida * MOV.arMax));
}
export function limita(vel, max) { const s = veloz(vel); if (s > max) { vel.x *= max / s; vel.z *= max / s; } }

/** Quanto se anda em cada passo: passos curtos devagar, largos correndo, menores agachado */
export const tamanhoDoPasso = (v, crouch = 0) => lerp(0.75, 1.6, clamp(v / MOV.corrida, 0, 1.1)) * (1 - crouch * 0.25);

// O relógio dos pés. `passada` sobe 1 a cada passo e o pé toca o chão nos números inteiros (par = direito).
// Som, câmera, arma e pernas do boneco leem todos daqui, e por isso nunca saem do compasso.
export function anda(f, dt) {
  const v = veloz(f.vel), antes = Math.floor(f.passada);
  if (!f.ground) return;
  if (v < 0.25) { f.passada = damp(f.passada, antes + 0.5, 8, dt); return; } // parado: meio passo já dado, a saída não demora a soar
  f.passada += (v * dt) / tamanhoDoPasso(v, f.crouch);
  if (Math.floor(f.passada) !== antes) f.pisou = v;
}
