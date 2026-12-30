// Controles de toque: polegar esquerdo aponta o avião, direito atira. O motor anda sozinho; Pós acelera e Freio segura.
const ICO = {
  tiro: '<circle cx="12" cy="12" r="6"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>', missil: '<path d="M12 2.5c2 2 2.6 4 2.6 6.5v8H9.4V9c0-2.5.6-4.5 2.6-6.5ZM9.4 13 6 17v2.5h3.4M14.6 13 18 17v2.5h-3.4"/>', isca: '<path d="M12 3v7M12 14v7M3 12h7M14 12h7M6 6l3.5 3.5M14.5 14.5 18 18M18 6l-3.5 3.5M9.5 14.5 6 18"/>',
  pos: '<path d="M12 21c-4 0-6-2.6-6-5.6C6 11 10 9.5 10.5 3c4.5 2.5 7.5 7 7.5 11.7 0 3.7-2.3 6.3-6 6.3Z"/>', freio: '<path d="M4 7h16M4 12h16M4 17h16"/>', alvo: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="1.6"/>', arma: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>', pausa: '<path d="M8.5 5v14M15.5 5v14"/>', vista: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.6"/>',
};
const bt = (k, n) => `<button type="button" class="clt-b clt-${k}" data-b="${k}" aria-label="${n}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg><i>${n}</i></button>`;
export class Toque {
  constructor(on, acoes) {
    this.x = this.y = 0; this.seg = new Set(); this.bateu = new Set(); this.dedos = new Map(); const el = (this.el = document.createElement('div')); el.className = 'clt'; el.innerHTML = `<div class="clt-zona" aria-hidden="true"><div class="clt-pau"><i></i></div></div><div class="clt-cima">${bt('vista', 'Câmera')}${bt('pausa', 'Pausar')}</div><div class="clt-lado">${bt('isca', 'Iscas')}${bt('arma', 'Trocar')}${bt('alvo', 'Alvo')}${bt('missil', 'Míssil')}${bt('tiro', 'Canhão')}${bt('freio', 'Freio')}${bt('pos', 'Pós')}</div>`;
    this.pau = el.querySelector('.clt-pau'); this.bola = this.pau.firstElementChild; this.zona = el.firstElementChild;
    on(el, 'pointerdown', (e) => { if (e.pointerType === 'mouse') return; e.preventDefault(); const b = e.target.closest('button'); if (b) { const k = b.dataset.b; if (acoes[k]) { acoes[k](); return; } this.seg.add(k); this.bateu.add(k); b.classList.add('on'); this.dedos.set(e.pointerId, { k, b }); } else if (this.zona.contains(e.target) && ![...this.dedos.values()].some((d) => d.pau)) { this.dedos.set(e.pointerId, { pau: true, x: e.clientX, y: e.clientY }); this.pau.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;opacity:1`; } });
    on(window, 'pointermove', (e) => { const d = this.dedos.get(e.pointerId); if (!d?.pau) return; let x = (e.clientX - d.x) / 58, y = (e.clientY - d.y) / 58; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.x = x; this.y = y; this.bola.style.translate = `${x * 40}px ${y * 40}px`; });
    for (const t of ['pointerup', 'pointercancel']) on(window, t, (e) => { const d = this.dedos.get(e.pointerId); if (!d) return; this.dedos.delete(e.pointerId); if (d.pau) this.centro(); else { this.seg.delete(d.k); d.b.classList.remove('on'); } }); on(window, 'blur', () => this.solta()); on(el, 'contextmenu', (e) => e.preventDefault()); on(el, 'click', (e) => { const b = e.target.closest('button'); if (b && e.detail === 0) { const k = b.dataset.b; acoes[k] ? acoes[k]() : this.bateu.add(k); } });
  }
  centro() { this.x = this.y = 0; this.pau.style.opacity = ''; this.bola.style.translate = ''; }
  solta() { this.dedos.clear(); this.seg.clear(); this.centro(); for (const b of this.el.querySelectorAll('.on')) b.classList.remove('on'); }
}
