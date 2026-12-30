import { clamp } from '../../../shared/util.js';
import { GUN_INFO, noOlho } from '../medidas.js';
import { MOV } from '../movimento.js';
import { inv } from '../skins.js';

/** A pintura que quem joga escolheu para a arma */
export const minha = (id) => ({ skin: inv.skin(id), knife: id === 'faca' ? inv.knife : undefined });
const aparencia = (f) => (f.gun.pintura ? { skin: f.gun.pintura } : f.isPlayer || !f.skins ? minha(f.gun.id) : f.skins(f.gun.id));

// O que a arma em primeira pessoa precisa saber de quem a segura, lido uma vez por quadro.
// É a única porta entre as regras (Fighter) e o resto desta pasta: daqui para a frente ninguém pergunta nada ao jogador nem à câmera.
export class Estado {
  constructor() { this.t = 0; }
  /** dx, dy: quanto o mouse andou neste quadro */
  le(f, dt, dx, dy) {
    const w = f.weapon, info = GUN_INFO[f.gun.id], c = Math.cos(f.yaw), s = Math.sin(f.yaw), [tx, tz] = f.tranco();
    this.dt = dt; this.t += dt; this.dx = dx; this.dy = dy;
    // A arma
    this.id = f.gun.id; this.info = info; this.look = aparencia(f); this.luneta = !!w.scope; this.bomba = !!info.bomba;
    this.classe = w.scope ? 'sniper' : info.hold; this.faca = info.hold === 'knife'; this.pistola = info.hold === 'pistol';
    this.municao = f.gun.ammo; this.recarga = f.rec; this.duracao = f.rec?.t || w.reload; this.falta = f.reloading; // falta: segundos até acabar a recarga, 0 fora dela
    this.ads = f.ads; this.mira = noOlho(f.isPlayer ? f.ads : 0); // quanto da arma já está no olho
    // O corpo. lado, frente: velocidade vista por quem olha. trancoLado, trancoFrente: arranque (+) e freada (-) nesses eixos
    this.chao = f.ground; this.agachado = f.crouch; this.passada = f.passada; this.velY = f.vel.y; this.corrida = clamp(Math.hypot(f.vel.x, f.vel.z) / MOV.corrida, 0, 1);
    this.lado = f.vel.x * c - f.vel.z * s; this.frente = -f.vel.x * s - f.vel.z * c; this.trancoLado = tx; this.trancoFrente = tz;
    return this;
  }
}
