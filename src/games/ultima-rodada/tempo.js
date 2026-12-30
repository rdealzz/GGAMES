// O relógio das regras anda sozinho: 128 passos iguais por segundo, em qualquer tela. A 30 ou a 240 quadros por segundo o pulo tem a mesma altura,
// o tiro a mesma cadência e o bot a mesma mira. A imagem quase nunca cai bem em cima de um passo: por isso cada um é desenhado entre onde estava e onde está
// (ver Fighter.poeNoQuadro). O movimento chega à tela com até 8 ms de atraso, e o olhar do mouse, que não passa por aqui, com nenhum.
export const TIQUE = 1 / 128;
export class Relogio {
  constructor() { this.zera(); }
  zera() { this.resto = 0; this.alfa = 1; }
  /** Soma o tempo do quadro e devolve quantos passos cabem. O que passar de 0,1 s é perdoado: melhor o jogo atrasar do que travar tentando alcançar */
  passos(dt) { this.resto = Math.min(this.resto + dt, 0.1); const n = Math.floor(this.resto / TIQUE + 1e-6); this.resto = Math.max(0, this.resto - n * TIQUE); this.alfa = this.resto / TIQUE; return n; }
}

// Serviço comprido sem travar a tela. Quem monta um mapa é um gerador que para (`yield`) a cada pedaço; aqui ele roda até gastar `ms` e devolve a vez ao navegador,
// que desenha, ouve o mouse e toca o som antes do pedaço seguinte. Se `vivo` disser que ninguém mais quer aquilo, para no meio e devolve null
const canal = new MessageChannel(), espera = []; canal.port1.onmessage = () => espera.shift()?.(); const vez = () => new Promise((ok) => { espera.push(ok); canal.port2.postMessage(0); });
export const deUmaVez = (servico) => { let r; do r = servico.next(); while (!r.done); return r.value; };
export async function emFatias(servico, ms, vivo) {
  for (;;) { const t = performance.now(); let r; do { r = servico.next(); if (r.done) return r.value ?? true; } while (performance.now() - t < ms()); await vez(); if (!vivo()) return null; }
}
