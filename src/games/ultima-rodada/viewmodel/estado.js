import { clamp, wrapAngle } from '../../../shared/util.js';
import { GUN_INFO, noOlho } from '../medidas.js';
import { MOV } from '../movimento.js';
import { inv } from '../skins.js';

/** A pintura que quem joga escolheu para a arma */
export const minha = (id) => ({ skin: inv.skin(id), knife: id === 'faca' ? inv.knife : undefined });
const aparencia = (f) => (f.gun.pintura ? { skin: f.gun.pintura } : f.isPlayer || !f.skins ? minha(f.gun.id) : f.skins(f.gun.id));

// O que a arma em primeira pessoa precisa saber de quem a segura, lido uma vez por quadro.
// É a única porta entre as regras (Fighter) e o resto desta pasta: daqui para a frente ninguém pergunta nada ao jogador nem à câmera.
export class Estado {
  constructor() { this.t = 0; this.quem = null; this.girou = this.inclinou = this.arrancoLado = this.arrancoFrente = this.lado = this.frente = this.yaw = this.pitch = 0; }
  /** Quem segura a arma mudou de lugar de repente (nasceu, começou a rodada): o próximo quadro não conta como movimento */
  esquece() { this.quem = null; }
  le(f, dt) {
    const w = f.weapon, info = GUN_INFO[f.gun.id], c = Math.cos(f.yaw), s = Math.sin(f.yaw), lado = f.vel.x * c - f.vel.z * s, frente = -f.vel.x * s - f.vel.z * c;
    if ((this.outro = this.quem !== f)) { this.quem = f; this.yaw = f.yaw; this.pitch = f.pitch; this.lado = lado; this.frente = frente; } // outros olhos: nada disto é movimento
    this.t += dt;
    // A arma
    this.id = f.gun.id; this.info = info; this.look = aparencia(f); this.luneta = !!w.scope; this.bomba = !!info.bomba;
    this.classe = w.scope ? 'sniper' : info.hold; this.faca = info.hold === 'knife'; this.pistola = info.hold === 'pistol';
    this.municao = f.gun.ammo; this.recarga = f.rec; this.duracao = f.rec?.t || w.reload; this.falta = f.reloading; // falta: segundos até acabar a recarga, 0 fora dela
    this.ads = f.ads; this.mira = noOlho(f.isPlayer ? f.ads : 0); // quanto da arma já está no olho
    // A vista: quão depressa vira, em rad/s (+ para a esquerda, + para cima). Vem do ângulo, e não do mouse: vale igual em qualquer sensibilidade, na luneta, no toque e no controle
    const h = Math.max(dt, 1e-3); this.girou = wrapAngle(f.yaw - this.yaw) / h; this.inclinou = (f.pitch - this.pitch) / h; this.yaw = f.yaw; this.pitch = f.pitch;
    this.desvioX = f.punch.x; this.desvioY = f.punch.y; // para onde o recuo levou a mira (coice.js)
    // O corpo. lado, frente: velocidade vista por quem olha. arranco: quanto ela mudou neste quadro
    this.arrancoLado = lado - this.lado; this.arrancoFrente = frente - this.frente; this.lado = lado; this.frente = frente;
    this.chao = f.ground; this.agachado = f.crouch; this.passada = f.passada; this.velY = f.vel.y; this.corrida = clamp(Math.hypot(f.vel.x, f.vel.z) / MOV.corrida, 0, 1);
    return this;
  }
}
