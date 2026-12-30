import { clamp } from '../../shared/util.js';
import { Mola } from './mola.js';

/** O tamanho do coice que se vê, na arma e na câmera, a partir do `kick` da ficha */
export const forca = (w) => clamp(w.kick * 48, 0.5, 2.3);

/** Tranco da câmera por tiro: sacode a vista e volta. O recuo de verdade já entra por f.punch; isto é o soco no ombro */
export class Tranco {
  constructor() { this.cima = new Mola(30, 0.5); this.gira = new Mola(24, 0.42); this.tras = new Mola(26, 0.6); }
  tiro(w) { const p = forca(w); this.cima.bate(0.075 * p); this.gira.bate((Math.random() < 0.5 ? -1 : 1) * (0.10 + Math.random() * 0.12) * p); this.tras.bate(p); for (const m of [this.cima, this.gira, this.tras]) m.v = clamp(m.v, -5, 5); }
  passo(dt) { this.cima.passo(dt); this.gira.passo(dt); this.tras.passo(dt); }
  zera() { this.cima.zera(); this.gira.zera(); this.tras.zera(); }
}
