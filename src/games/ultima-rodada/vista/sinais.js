import { clamp, wrapAngle } from '../../../shared/util.js';
import { MOV } from '../movimento.js';
import { ruido, segue } from './molas.js';

// O que a primeira pessoa sabe sobre quem segura a arma. É o único lugar que lê o Fighter: câmera, arma e mãos
// trabalham só com estes números, então dá para mexer nas regras do jogo sem mexer na animação, e o contrário.
export class Sinais {
  constructor() { this.t = Math.random() * 50; this.zera(null); }
  zera(f) {
    Object.assign(this, { quem: f, vida: f?.lives, yaw: f?.yaw || 0, pitch: f?.pitch || 0, passada: f?.passada || 0, pe: Math.floor(f?.passada || 0), vel: 0, lado: 0, frente: 0, giro: 0, sobe: 0, ritmo: 0, cheio: 0, embalo: 0, chao: true, ar: 0, vy: 0, agacha: f?.crouch || 0, desce: 0, trancoX: 0, trancoZ: 0, pisou: 0, folego: 0, ar01: 0.5, fase: 0, corre: 0, calmo: 0 });
    this.novo = true;
  }
  le(dt, f) {
    this.novo = false; if (this.quem !== f || this.vida !== f.lives) this.zera(f);
    this.t += dt; if (f.hopped) this.folego = Math.min(1, this.folego + 0.07); const c = Math.cos(f.yaw), s = Math.sin(f.yaw), v = f.vel, id = 1 / Math.max(dt, 1e-3);
    this.vel = Math.hypot(v.x, v.z); this.lado = v.x * c - v.z * s; this.frente = -v.x * s - v.z * c; this.vy = v.y; this.chao = f.ground;
    [this.trancoX, this.trancoZ] = f.tranco(); // tranco: a velocidade de agora menos a de instantes atrás
    // Giro da câmera em rad/s, medido no que ela virou: vale para mouse, toque, setas e para quem assiste a um companheiro
    this.giro = clamp(wrapAngle(f.yaw - this.yaw) * id, -40, 40); this.sobe = clamp((f.pitch - this.pitch) * id, -40, 40); this.yaw = f.yaw; this.pitch = f.pitch;
    this.desce = (f.crouch - this.agacha) * id; this.agacha = f.crouch; this.passada = f.passada;
    const pe = Math.floor(f.passada); this.pisou = pe !== this.pe && f.ground && this.vel > 0.4 ? 1 : 0; this.pe = pe; this.direito = pe % 2 === 0;
    // ritmo: 0 parado, 1 correndo de faca. cheio: fração da corrida com a arma que está na mão
    const r = f.ground ? clamp(this.vel / MOV.corrida, 0, 1.1) : 0; this.ritmo = segue(this.ritmo, r, 9, f.ground ? 3.4 : 6, dt); // arranca logo e assenta devagar
    this.cheio = clamp(this.vel / Math.max(1, f.corrida), 0, 1.2); this.ar = segue(this.ar, f.ground ? 0 : 1, 10, 7, dt);
    this.embalo = f.ground && this.cheio > 0.9 && this.frente > this.vel * 0.72 && f.crouch < 0.2 ? this.embalo + dt : 0;
    // Fôlego: correr e pular cansam, e a respiração acelera e fica mais funda. Volta em alguns segundos
    this.folego = clamp(this.folego + (this.cheio > 0.8 ? dt * 0.09 : -dt * 0.13), 0, 1);
    this.fase += dt / ((4.1 - 2.3 * this.folego) * (1 + 0.16 * ruido(this.t * 0.21, 3))); const b = this.fase - Math.floor(this.fase), u = b < 0.4 ? b / 0.4 : 1 - (b - 0.4) / 0.6; // puxa o ar mais rápido do que solta
    this.ar01 = u * u * (3 - 2 * u); this.fundo = 1 + this.folego * 1.5;
    this.calmo = this.vel > 0.3 || !f.ground || Math.abs(this.giro) + Math.abs(this.sobe) > 1.2 || f.crouch % 1 ? 0 : this.calmo + dt;
  }
}
