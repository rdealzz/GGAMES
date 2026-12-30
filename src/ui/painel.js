import { BEBIDAS, ITENS, Z } from '../gameplay/zumbis.js';

// Informações na tela do modo zumbis: rodada, dinheiro, bebidas, efeitos e o que dá para usar com E
const COR_ITEM = { subita: '#ffd21f', dobro: '#c9f04b' }, NIVEIS = ['', 'I', 'II', 'III'];
const reais = (n) => '$ ' + n.toLocaleString('pt-BR');

export class Painel {
  constructor(hud) {
    this.hud = hud; hud.classList.add('horda'); const e = (this.el = document.createElement('div')); e.className = 'z-hud';
    e.innerHTML = '<div class="z-rodada"><span>Rodada</span><b>1</b><i></i></div><div class="z-dinheiro"><div class="z-bebidas"></div><b></b><div class="z-soma"></div></div><div class="z-uso" hidden aria-live="polite"><kbd>E</kbd><p><b></b><span></span></p><em></em></div><div class="z-efeitos"></div><div class="z-pega" aria-live="polite"></div><div class="z-clarao"></div>';
    hud.append(e); const $ = (s) => e.querySelector(s); this.q = { num: $('.z-rodada b'), resta: $('.z-rodada i'), rod: $('.z-rodada'), din: $('.z-dinheiro > b'), soma: $('.z-soma'), beb: $('.z-bebidas'), uso: $('.z-uso'), ef: $('.z-efeitos'), pega: $('.z-pega'), clarao: $('.z-clarao') }; this.mostra = 0; this.acum = 0; this.tAc = 0;
  }
  texto(el, v) { if (el.textContent !== String(v)) el.textContent = v; }
  // Soma os ganhos de um mesmo instante para não virar uma chuva de números
  pontos(n) { if (n < 0) { this.solta(n); return; } this.acum += n; this.tAc ||= 0.07; }
  solta(n) { const i = document.createElement('i'); i.textContent = (n > 0 ? '+' : '') + n.toLocaleString('pt-BR'); if (n < 0) i.className = 'gasto'; i.style.setProperty('--x', (Math.random() * 46).toFixed(0) + 'px'); i.style.setProperty('--y', (-18 - Math.random() * 30).toFixed(0) + 'px'); this.q.soma.append(i); setTimeout(() => i.remove(), 950); while (this.q.soma.children.length > 12) this.q.soma.firstChild.remove(); }
  pegou(t) { const p = this.q.pega; p.textContent = ITENS[t]; p.classList.remove('vai'); void p.offsetWidth; p.classList.add('vai'); }
  clarao() { const c = this.q.clarao; c.classList.remove('vai'); void c.offsetWidth; c.classList.add('vai'); }
  rodada(nevoa) { const r = this.q.rod; r.classList.toggle('nevoa', !!nevoa); r.classList.remove('vira'); void r.offsetWidth; r.classList.add('vira'); }

  update(j, dt) {
    const p = j.player, q = this.q; if (this.acum && (this.tAc -= dt) <= 0) { this.solta(this.acum); this.acum = this.tAc = 0; }
    this.mostra += (p.money - this.mostra) * Math.min(1, dt * 14); if (Math.abs(this.mostra - p.money) < 3) this.mostra = p.money; this.texto(q.din, reais(Math.round(this.mostra)));
    this.texto(q.num, Math.max(1, j.round)); const n = j.faltam + j.vivos; this.texto(q.resta, j.pausa > 0 ? (j.round ? 'Respire' : 'Prepare-se') : n === 1 ? 'Resta 1' : `Restam ${n}`);
    const bs = [...p.bebidas].join(); if (bs !== this.bs) { this.bs = bs; q.beb.innerHTML = [...p.bebidas].map((b) => `<i style="--c:${BEBIDAS[b].cor}" title="${BEBIDAS[b].nome}">${BEBIDAS[b].sigla}</i>`).join(''); }
    const ef = Object.entries(j.efeito).filter(([, t]) => t > 0).map(([k, t]) => [k, Math.ceil(t)]), es = ef.join(); if (es !== this.es) { this.es = es; q.ef.innerHTML = ef.map(([k, t]) => `<div style="--c:${COR_ITEM[k]};--k:${t / Z.efeito}" class="${t <= 5 ? 'fim' : ''}"><b>${k === 'dobro' ? '2x' : 'Um golpe'}</b><span>${t} s</span></div>`).join(''); }
    // Pedido de ação no centro
    const D = j.phase === 'live' ? j.descreve(j.perto) : null; q.uso.hidden = !D; if (!D) return;
    const s = [D.texto, D.sub, D.preco, D.pode, D.falta].join('|'); if (s === this.us) return; this.us = s; const [k, t, e] = q.uso.children; k.hidden = !D.pode && !D.falta; t.children[0].textContent = D.texto; t.children[1].textContent = D.falta ? `Faltam ${reais(D.preco - p.money)}` : D.sub || ''; e.textContent = D.preco ? reais(D.preco) : ''; q.uso.classList.toggle('falta', !!D.falta); q.uso.classList.toggle('nao', !D.pode);
  }
  arma(g) { return g.nivel ? `${g.w.name} ${NIVEIS[g.nivel]}` : g.w.name; }
  resumo(j) { const m = Math.floor(j.tempo / 60), s = String(Math.floor(j.tempo % 60)).padStart(2, '0'); return `<table><tbody>${[['Rodada', j.round], ['Zumbis derrubados', j.player.kills], ['Na cabeça', j.cabecas], ['Dinheiro ganho', reais(j.ganhos)], ['Tempo', `${m}:${s}`]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>`; }
  // Portões, máquinas e zumbis por perto no radar
  radar(x, map, j, k) {
    const p = j.player, P = (v, f) => { x.save(); x.translate((v.x + map.w2) * k, (v.z + map.d2) * k); x.rotate(-p.yaw); f(); x.restore(); };
    for (const it of map.itens) { if (it.tipo === 'caixa' && it !== j.caixa.local) continue; const c = it.tipo === 'bebida' ? BEBIDAS[it.id].cor : { gerador: j.luz ? '#4be08a' : '#ff5533', forja: '#ff9a3a', caixa: '#58d8ff' }[it.tipo] || '#fff4df'; P(it.pos, () => { x.fillStyle = c; x.strokeStyle = '#1d1a22'; x.lineWidth = 1.2; x.beginPath(); it.tipo === 'arma' || it.tipo === 'granada' ? x.rect(-2.2, -2.2, 4.4, 4.4) : x.arc(0, 0, 4.4, 0, 7); x.fill(); x.stroke(); }); }
    for (const it of j.itens) P(it.pos, () => { x.fillStyle = '#c9f04b'; x.beginPath(); for (let i = 0; i < 10; i++) x.lineTo(Math.sin(i * 0.628) * (i % 2 ? 2.6 : 6), -Math.cos(i * 0.628) * (i % 2 ? 2.6 : 6)); x.fill(); });
    for (const z of j.zumbis) { const d = Math.hypot(z.pos.x - p.pos.x, z.pos.z - p.pos.z); if (!z.alive || d > 18) continue; x.globalAlpha = Math.min(1, (18 - d) / 6); P(z.pos, () => { x.fillStyle = '#ff4a2e'; x.beginPath(); x.arc(0, 0, z.tipo === 'bruto' ? 5 : 3.1, 0, 7); x.fill(); }); x.globalAlpha = 1; }
  }
  dispose() { this.hud.classList.remove('horda'); this.el.remove(); }
}
