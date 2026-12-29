import * as THREE from 'three';
import { clamp } from '../../shared/util.js';
import { store } from '../../shared/store.js';
import { inv } from './skins.js';
import { WEAPONS } from './weapons.js';

// Controles de toque. O polegar esquerdo anda numa alavanca que nasce onde ele encosta; o resto da tela olha.
// Os botões entram no jogo como teclas e cliques, então as regras são as mesmas do computador.
const RAIO = 54, PASSO = 0.62; // px do meio até a borda da alavanca; até PASSO anda em silêncio, daí para fora corre
const ICO = {
  tiro: '<path d="M12 2.6c2.4 2 3.6 4.5 3.6 7.4v6.4H8.4V10c0-2.9 1.2-5.4 3.6-7.4ZM8.4 18.4h7.2v2.4H8.4z" fill="currentColor" stroke="none"/>',
  mirar: '<circle cx="12" cy="12" r="6.6"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
  golpe: '<path d="M4 20l4.6-4.6M7.4 12.2 18.8 3.4c1.6 4.4-.6 8.2-8 12.2Z"/>',
  faca: '<path d="M4 20l4.6-4.6M7.4 12.2 18.8 3.4c1.6 4.4-.6 8.2-8 12.2Z"/>',
  pular: '<path d="M12 16.5V4M6.5 9.5 12 4l5.5 5.5M5 20.5h14"/>',
  baixar: '<path d="M12 3.5v11.5M6.5 10.5 12 16l5.5-5.5M5 20.5h14"/>',
  recarga: '<path d="M19.6 12a7.6 7.6 0 1 1-2.3-5.4"/><path d="M19.7 3v4.5h-4.5"/>',
  granada: '<circle cx="11.5" cy="15" r="6"/><path d="M9.5 9V5h4v4M13.5 6h3.5l2 4"/>',
  fumaca: '<path d="M7 18.5a4.2 4.2 0 0 1-.5-8.4 5.6 5.6 0 0 1 10.8-1.3 4.9 4.9 0 0 1-.3 9.7Z"/>',
  pausa: '<path d="M8.5 5v14M15.5 5v14"/>',
  placar: '<path d="M5.5 20v-7M12 20V4.5M18.5 20V9.5"/>',
};
const botao = (k, nome) => `<button type="button" class="t-b t-${k}" data-b="${k}" aria-label="${nome}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg><i>${nome}</i></button>`;
const TECLA = { pular: 'Space', usar: 'KeyE' }, CLIQUE = { tiro: 0, mirar: 2 }, BATE = { faca: 'KeyV', recarga: 'KeyR', granada: 'Digit4', fumaca: 'Digit5' };
const o = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
const volta = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Preferências só do toque */
export const optToque = {
  get sens() { return store.get('rodada.toque.sens', 1); }, set sens(v) { store.set('rodada.toque.sens', v); },
  get ajuda() { return store.get('rodada.toque.ajuda', true); }, set ajuda(v) { store.set('rodada.toque.ajuda', v); },
  get sozinho() { return store.get('rodada.toque.sozinho', false); }, set sozinho(v) { store.set('rodada.toque.sozinho', v); },
};

export class Toque {
  /** acoes: pausa, loja (abre ou fecha), lojaAberta, vivo, clique (som) */
  constructor(input, on, acoes) {
    Object.assign(this, { input, acoes, x: 0, z: 0, manso: false, dispara: false, baixo: false, dedos: new Map(), mx: 0, my: 0, alvo: null, puxa: 0, vendo: 0 });
    const el = (this.el = document.createElement('div')); el.className = 't-tela';
    el.innerHTML = `<div class="t-anda" aria-hidden="true"><div class="t-pau"><i></i></div></div>
      <div class="t-cima"><button type="button" class="t-loja" data-b="loja">Comprar</button>${botao('placar', 'Placar')}${botao('pausa', 'Pausar')}</div>
      <div class="t-armas">${[1, 2, 3].map((n) => `<button type="button" data-g="${n}"><i class="u-sil"></i><span></span></button>`).join('')}</div>
      <button type="button" class="t-usar" data-b="usar" hidden></button>
      <div class="t-lado">${botao('fumaca', 'Fumaça')}${botao('faca', 'Facada')}${botao('mirar', 'Mirar')}${botao('granada', 'Granada')}${botao('tiro', 'Atirar')}${botao('recarga', 'Recarregar')}${botao('baixar', 'Agachar')}${botao('pular', 'Pular')}</div>`;
    this.q = Object.fromEntries([...el.querySelectorAll('[data-b]')].map((b) => [b.dataset.b, b]));
    this.armas = [...el.querySelectorAll('[data-g]')]; this.zona = el.firstElementChild; this.pau = this.zona.firstElementChild; this.bola = this.pau.firstElementChild;
    on(el, 'pointerdown', (e) => this.desce(e)); on(el, 'contextmenu', (e) => e.preventDefault());
    on(window, 'pointermove', (e) => this.move(e)); for (const t of ['pointerup', 'pointercancel']) on(window, t, (e) => this.sobe(e));
    on(window, 'blur', () => this.solta());
    on(el, 'click', (e) => { const b = e.target.closest('button'); if (b && e.detail === 0) { this.aperta(b, true); this.larga(b); } }); // leitor de tela e teclado
  }

  desce(e) {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    const b = e.target.closest('button');
    if (this.acoes.lojaAberta() && b !== this.q.pausa) { this.acoes.loja(); return; } // tocar fora fecha a loja
    const f = { b, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, t0: e.timeStamp, anda: !b && this.zona.contains(e.target) && ![...this.dedos.values()].some((q) => q.anda) };
    this.dedos.set(e.pointerId, f);
    if (b) this.aperta(b);
    else if (f.anda) {
      const r = this.zona.getBoundingClientRect(), m = RAIO + 10; f.bx = clamp(e.clientX, r.left + m, r.right - m); f.by = clamp(e.clientY, r.top + m, r.bottom - m); f.r = r;
      this.pau.classList.add('vivo'); this.alavanca(f);
    }
  }
  move(e) {
    const f = this.dedos.get(e.pointerId); if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y, dt = Math.max(4, e.timeStamp - f.t); f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp;
    if (f.anda) { this.alavanca(f); return; }
    // Devagar é fino, para acertar a mira; rápido vira o corpo inteiro num arrasto só
    const g = 2.1 + 2.1 * clamp((Math.hypot(dx, dy) / dt - 0.3) / 1.3, 0, 1); this.mx += dx * g; this.my += dy * g * 0.8;
  }
  sobe(e) {
    const f = this.dedos.get(e.pointerId); if (!f) return; this.dedos.delete(e.pointerId);
    if (f.b) this.larga(f.b);
    else if (f.anda) { this.x = this.z = 0; this.manso = this.dispara = false; this.pau.classList.remove('vivo', 'corre'); this.pau.style.translate = this.bola.style.translate = ''; }
    else if (!this.acoes.vivo() && e.type === 'pointerup' && Math.hypot(f.x - f.x0, f.y - f.y0) < 12) this.input.hits.add('Mouse0'); // caído: toque troca de companheiro
  }
  alavanca(f) {
    let x = f.x - f.bx, y = f.y - f.by; const l = Math.hypot(x, y);
    const longe = f.x - f.x0, alto = f.y0 - f.y; // o dedo saiu da borda, para a frente: corrida. Fica até ele voltar para o meio ou virar
    if (l > RAIO) { f.bx += x * (1 - RAIO / l); f.by += y * (1 - RAIO / l); x *= RAIO / l; y *= RAIO / l; } // a base vai atrás do polegar: inverter a direção é imediato
    const k = Math.min(1, l / RAIO), ativo = k > 0.16; this.x = ativo ? x / RAIO : 0; this.z = ativo ? -y / RAIO : 0; this.manso = k < PASSO; this.dispara = this.z > (this.dispara ? 0.6 : 0.8) && alto > (this.dispara ? RAIO : RAIO * 1.45) && Math.abs(longe) < alto * 1.2; this.pau.classList.toggle('corre', ativo && !this.manso);
    this.pau.style.translate = `${f.bx - f.r.left - this.pau.offsetLeft - this.pau.offsetWidth / 2}px ${f.by - f.r.top - this.pau.offsetTop - this.pau.offsetHeight / 2}px`; this.bola.style.translate = `${x}px ${y}px`;
  }

  aperta(b) {
    const k = b.dataset.b, i = this.input; b.classList.add('ap');
    if (b.dataset.g) { i.hits.add(+b.dataset.g === this.slot ? 'KeyF' : 'Digit' + b.dataset.g); return; } // tocar na arma que já está na mão inspeciona
    if (k === 'pausa') this.acoes.pausa(); else if (k === 'loja') this.acoes.loja();
    else if (k === 'placar') { if (!i.keys.delete('Tab')) i.keys.add('Tab'); }
    else if (k === 'baixar') this.baixo = !this.baixo;
    else if (BATE[k]) i.hits.add(BATE[k]);
    else if (k in CLIQUE) { i.buttons.add(CLIQUE[k]); i.hits.add('Mouse' + CLIQUE[k]); }
    else if (TECLA[k]) { i.keys.add(TECLA[k]); i.hits.add(TECLA[k]); if (k === 'pular') this.baixo = false; }
  }
  larga(b) { const k = b.dataset.b; b.classList.remove('ap'); if (k in CLIQUE) this.input.buttons.delete(CLIQUE[k]); if (TECLA[k]) this.input.keys.delete(TECLA[k]); }
  /** Solta tudo: pausa, fim de partida, troca de aplicativo */
  solta() {
    for (const [id, f] of [...this.dedos]) { this.dedos.delete(id); if (f.b) this.larga(f.b); }
    this.x = this.z = this.mx = this.my = this.vendo = this.puxa = 0; this.manso = this.dispara = this.baixo = false; this.alvo = null; this.input.keys.delete('Tab');
    this.pau.classList.remove('vivo', 'corre'); this.pau.style.translate = this.bola.style.translate = '';
  }

  /** Antes de ler a entrada: o arrasto vira movimento de mouse, com a ajuda na mira. `s` = radianos por pixel */
  olha(dt, p, game, s) {
    const i = this.input; i.dx += this.mx; i.dy += this.my; this.mx = this.my = 0; this.vendo = 0; this.slot = p.slot;
    if (!p.alive) { this.baixo = false; this.alvo = null; return; }
    if (p.rasteira) this.rasa = true; else if (this.rasa) this.rasa = this.baixo = false; // acabou a rasteira: levanta sozinho
    if (optToque.ajuda) this.ajuda(dt, p, game, s); else this.alvo = null;
    if (optToque.sozinho) { this.noAlvo = this.acerta(p, game) ? (this.noAlvo || 0) + dt : 0; this.vendo = this.noAlvo; }
  }
  // Perto de um inimigo à vista o olhar fica mais lento e acompanha parte do movimento dele. Não mira sozinho: sem o dedo na tela, nada acontece
  ajuda(dt, p, game, s) {
    const i = this.input; let alvo = null, menor = 1, ey = 0, ep = 0, gy = 0, gp = 0; p.eye(o);
    if (p.weapon.melee) { this.alvo = null; return; }
    for (const f of game.zumbis || game.fighters) {
      if (f === p || !f.alive || f.estado === 'brota' || !(game.zumbis || game.enemy(p, f))) continue;
      c.set(f.pos.x, f.pos.y + 1.3 - f.crouch * 0.45 - (f.deita || 0) * 0.2, f.pos.z); d.subVectors(c, o); const l = Math.hypot(d.x, d.z), yaw = Math.atan2(-d.x, -d.z), pit = Math.atan2(d.y, l), a = volta(yaw - p.yaw - p.punch.x), b = pit - p.pitch - p.punch.y, k = Math.hypot(a, b * 0.8) / (0.05 + 0.6 / Math.max(l, 1.5));
      if (k < menor && game.map.clear(o, c) && !game.smoked(o, c)) { menor = k; alvo = f; ey = a; ep = b; gy = yaw; gp = pit; }
    }
    const perto = 1 - menor, mexe = this.x || this.z || i.dx || i.dy || i.buttons.has(0);
    if (alvo) {
      i.dx *= 1 - 0.5 * perto; i.dy *= 1 - 0.5 * perto;
      if (alvo === this.alvo && mexe) { i.dx -= (volta(gy - this.gy) * 0.5 * perto) / s; i.dy -= ((gp - this.gp) * 0.5 * perto) / s; }
      if (this.puxa > 0) { const k = Math.min(1, dt * 9); i.dx -= (ey * k) / s; i.dy -= (ep * k) / s; } // ao levantar a mira, ela encosta no alvo
    }
    this.puxa -= dt; this.alvo = alvo; this.gy = gy; this.gp = gp;
  }
  /** O tiro, saindo agora, pegaria em alguém? */
  acerta(p, game) {
    const w = p.weapon; if (w.melee || (w.scope && !p.scoped)) return false;
    const y = p.yaw + p.punch.x, t = p.pitch + p.punch.y; p.eye(o); d.set(-Math.sin(y) * Math.cos(t), Math.sin(t), -Math.cos(y) * Math.cos(t)); const max = game.map.ray(o, d, 60).dist;
    return (game.zumbis || game.fighters).some((f) => { if (f === p || !f.alive || !(game.zumbis || game.enemy(p, f)) || f.safe > 0) return false; const h = f.hit(o, d, max); return h && !game.smoked(o, c.copy(o).addScaledVector(d, h.dist)); });
  }

  /** Mostra só o que serve agora */
  mostra({ p, facada, usar, loja }) {
    const some = (el, v) => { if (el.hidden !== v) { el.hidden = v; if (v) this.larga(el); } }, diz = (el, v) => { if (el.textContent !== v) el.textContent = v; }, q = this.q, w = p.weapon, g = p.gun;
    this.el.classList.toggle('caido', !p.alive); some(q.usar, !usar); if (usar) diz(q.usar, usar); some(q.loja, !loja); if (loja) diz(q.loja, loja);
    some(q.granada, !p.granada); some(q.fumaca, !p.fumaca); some(q.faca, !facada || p.slot === 3); some(q.recarga, !!w.melee);
    const faca = !!w.melee; if (faca !== this.faca) { this.faca = faca; q.mirar.querySelector('svg').innerHTML = faca ? ICO.golpe : ICO.mirar; q.mirar.ariaLabel = q.mirar.lastChild.textContent = faca ? 'Golpe forte' : 'Mirar'; }
    q.mirar.classList.toggle('usa', p.mira); q.baixar.classList.toggle('usa', this.baixo); q.placar.classList.toggle('usa', this.input.keys.has('Tab')); q.recarga.classList.toggle('pede', !faca && !p.reloading && g.ammo <= w.mag * 0.25 && g.reserve > 0);
    this.armas.forEach((b, i) => { const a = p.guns[i + 1], na = p.slot === i + 1; some(b, !a); if (!a) return; const s = 'u-sil sil-' + (a.id === 'faca' ? inv.knife : a.id); if (b.children[0].className !== s) { b.children[0].className = s; b.ariaLabel = WEAPONS[a.id].name; } diz(b.children[1], a.ammo === undefined ? '' : `${a.ammo} / ${a.reserve}`); b.classList.toggle('usa', na); });
  }
}
