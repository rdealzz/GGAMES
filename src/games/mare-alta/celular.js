import { bindDisplay, displaySettings } from '../../shared/opcoes.js';
import { clamp, formatTime } from '../../shared/util.js';
import { CARS } from './cars.js';
import { CASAS, casaDe, comprarCasa, comprarVeiculo, exportar, guardados, guardar, importar, PREMIOS, preco, reais, recomecar, save, temVeiculo, vagas, venderCasa, venderVeiculo } from './save.js';

// ─────────────────────────────────────────────────────────────
//  CELULAR: mapa com GPS, imóveis, garagem, loja, corridas, banco e ajustes.
//  `api` é o que o jogo deixa o aparelho fazer (ver index.js).
// ─────────────────────────────────────────────────────────────
const g = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const IC = {
  mapa: g('<path d="M12 21s6.5-6 6.5-11A6.5 6.5 0 0 0 5.5 10c0 5 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
  imoveis: g('<path d="M4 11.5 12 4.500l8 7"/><path d="M6 10v9.500h12V10"/><path d="M10 19.500v-5h4v5"/>'),
  garagem: g('<path d="M4 15.500v-3l1.9-4.600A2 2 0 0 1 7.8 6.600h8.400a2 2 0 0 1 1.9 1.300l1.9 4.600v3a1.5 1.5 0 0 1-1.5 1.500h-13A1.5 1.5 0 0 1 4 15.500z"/><path d="M4.5 12.300h15M7.3 14.700h.01M16.7 14.700h.01M6 17v1.800M18 17v1.8"/>'),
  loja: g('<path d="M5 8.500h14l-1 11H6z"/><path d="M9 11V7a3 3 0 0 1 6 0v4"/>'),
  corridas: g('<path d="M6 21V4"/><path d="M6 4.500c4-2 7 2 12 0v9c-5 2-8-2-12 0"/>'),
  estilo: g('<circle cx="12" cy="8" r="3.7"/><path d="M4.8 20c.7-4 3.6-6 7.2-6s6.5 2 7.2 6"/>'),
  banco: g('<rect x="3.5" y="6.5" width="17" height="11.5" rx="2.2"/><path d="M3.5 10.300h17M7 14.700h3.5"/>'),
  ajustes: g('<path d="M4 7.500h9M17 7.500h3M4 16.500h3M11 16.500h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>'),
  volta: g('<path d="m14.5 5-7 7 7 7"/>'), segue: g('<path d="m9.5 6 6 6-6 6"/>'),
};
const APPS = [['mapa', 'Mapa', '#1e8f5a'], ['imoveis', 'Imóveis', '#0a6cff'], ['garagem', 'Garagem', '#3a3f47'], ['loja', 'Veículos', '#e0452f'], ['corridas', 'Corridas', '#f09a1a'], ['estilo', 'Personagem', '#8b52d6'], ['banco', 'Banco', '#0e8c93'], ['ajustes', 'Ajustes', '#80868f']];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const metros = (d) => (d < 950 ? `${Math.max(10, Math.round(d / 10) * 10)} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);

export class Celular {
  constructor(pai, on, api) {
    Object.assign(this, { api, on, pilha: [], aberto: false, confirma: null, vista: { x: 0, z: 200, k: 0.26 } });
    this.el = document.createElement('div'); this.el.className = 'cel'; this.el.hidden = true; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Celular');
    this.el.innerHTML = `<div class="cel-corpo"><div class="cel-tela"><div class="cel-topo"><time></time><i></i><span>${g('<path d="M3 17v2M8 13.500V19M13 10v9M18 6v13" stroke-width="2.6"/>')}<b></b></span></div><div class="cel-app"></div><button class="cel-barra" aria-label="Tela inicial"></button></div></div>`;
    pai.append(this.el); this.app = this.el.querySelector('.cel-app');
    on(this.el.querySelector('.cel-barra'), 'click', () => (this.pilha.length > 1 ? this.abre() : this.fecha()));
    on(this.app, 'click', (e) => { const b = e.target.closest('[data-f]'); if (b && !b.disabled) { api.toque(); this.faz(b.dataset.f, b.dataset.v, b); } });
  }
  hora() { this.el.querySelector('time').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  /** Abre na tela inicial, ou direto num app: abre('imoveis', 'vila') */
  abre(app, arg) {
    this.pilha = [['inicio']]; if (app) { this.pilha.push([app]); if (arg !== undefined) this.pilha.push([app, arg]); }
    if (!this.aberto) { this.aberto = true; this.el.hidden = false; void this.el.offsetWidth; this.el.classList.add('sobe'); this.api.abriu(); } this.hora(); this.pinta();
  }
  fecha() { if (!this.aberto) return; this.aberto = false; this.el.classList.remove('sobe'); setTimeout(() => { if (!this.aberto) this.el.hidden = true; }, 260); document.activeElement?.blur(); this.api.fechou(); }
  volta() { if (this.pilha.length > 1) { this.pilha.pop(); this.pinta(); } else this.fecha(); }
  vai(...t) { this.pilha.push(t); this.pinta(); }
  recado(t) { this.app.querySelector('.cel-recado')?.remove(); const p = document.createElement('p'); p.className = 'cel-recado'; p.role = 'status'; p.textContent = t; this.app.append(p); setTimeout(() => p.remove(), 3200); }

  pinta(manter) {
    const [app, arg] = this.pilha.at(-1), rol = manter ? this.app.querySelector('.cel-rola')?.scrollTop : 0; this.confirma = null; this.mapa = null; this.api.soltaFotos();
    this.app.className = 'cel-app cel-' + app; this.app.innerHTML = this['tela_' + app](arg); const r = this.app.querySelector('.cel-rola'); if (r) r.scrollTop = rol || 0;
    if (app === 'mapa') this.ligaMapa(); if (app === 'ajustes') this.ligaAjustes();
    for (const i of this.app.querySelectorAll('[data-foto]')) this.api.foto(i.dataset.foto, (u) => { i.style.backgroundImage = `url(${u})`; i.classList.add('veio'); });
    if (!manter) { this.app.tabIndex = -1; (this.app.querySelector('[data-foco]') || this.app).focus({ preventScroll: true }); }
  }
  topo(t) { return `<header><button data-f="volta" aria-label="Voltar">${IC.volta}</button><h2${t.length > 13 ? ' class="longo"' : ''}>${t}</h2><span>${reais(save.grana)}</span></header>`; }
  foto(id, cls = '') { return `<i class="foto ${cls}" data-foto="${id}"></i>`; }

  tela_inicio() {
    const p = this.api.perto(), v = CARS.find((c) => c.id === save.ativo);
    return `<i class="cel-fundo" data-foto="fundo"></i><div class="cel-casa"><div class="cel-wid"><button data-f="app" data-v="banco"><span>Saldo</span><b>${reais(save.grana)}</b></button><button data-f="rota" data-v="${p.id}"><span>Mais perto</span><b>${esc(p.nome)}</b><small>${metros(p.d)}</small></button></div>
      <div class="cel-icones">${APPS.map(([id, n, c]) => `<button data-f="app" data-v="${id}"><i style="--c:${c}">${IC[id]}</i>${n}</button>`).join('')}</div>
      <button class="cel-carro" data-f="app" data-v="garagem">${this.foto('carro:' + v.id)}<span><b>${v.name}</b>${save.casas.length ? `${save.frota.length} de ${vagas()} vagas usadas` : 'Ainda sem garagem'}</span></button></div>`;
  }

  // ── Mapa ──
  tela_mapa() {
    const L = this.api.lugares(), s = this.alvo && L.find((l) => l.id === this.alvo), gps = this.api.gps();
    const ficha = s ? `<div class="cel-ficha"><div><b>${esc(s.nome)}</b><span>${esc(s.nota)}, a ${metros(s.d)}</span></div><button class="azul" data-f="rota" data-v="${s.id}">Traçar rota</button><button data-f="carona" data-v="${s.id}" ${save.grana < preco(40) ? 'disabled' : ''}>Ir de carona${save.livre ? '' : ' (R$ 40)'}</button></div>`
      : `<div class="cel-ficha lista">${gps ? `<button class="gps" data-f="semrota"><b>Parar rota</b><span>${esc(gps.nome)}</span></button>` : ''}${L.map((l) => `<button data-f="lugar" data-v="${l.id}"><i style="--c:${l.cor}"></i><b>${esc(l.nome)}</b><span>${metros(l.d)}</span></button>`).join('')}</div>`;
    return `${this.topo('Mapa')}<canvas class="cel-mapa" aria-label="Mapa da cidade"></canvas>${ficha}`;
  }
  ligaMapa() {
    const c = this.app.querySelector('canvas'), P = this.api.posicao(), v = this.vista, on = this.on; if (!this.jaViu || !this.alvo) { v.x = P.x; v.z = P.z; this.jaViu = true; }
    const s = this.alvo && this.api.lugares().find((l) => l.id === this.alvo); if (s) { v.x = (P.x + s.x) / 2; v.z = (P.z + s.z) / 2; v.k = clamp(230 / Math.max(120, Math.hypot(P.x - s.x, P.z - s.z)), 0.13, 0.9); }
    this.mapa = c; const pts = new Map(); let andou = 0;
    on(c, 'pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); andou = 0; });
    on(c, 'pointermove', (e) => { const a = pts.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; if (pts.size === 2) { const o = [...pts.entries()].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); v.k = clamp(v.k * (d1 / (d0 || 1)), 0.1, 1.6); } else { v.x -= dx / v.k; v.z -= dy / v.k; } andou += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.clientX, e.clientY]); this.desenha(); });
    const solta = (e) => { if (pts.delete(e.pointerId) && andou < 8 && e.type === 'pointerup') { const r = c.getBoundingClientRect(), x = v.x + (e.clientX - r.left - r.width / 2) / v.k, z = v.z + (e.clientY - r.top - r.height * 0.42) / v.k; const m = this.api.lugares().map((l) => [Math.hypot(l.x - x, l.z - z), l]).sort((a, b) => a[0] - b[0])[0]; if (m[0] * v.k < 24) { this.alvo = m[1].id; this.pinta(); } else if (this.alvo) { this.alvo = null; this.pinta(); } } };
    on(c, 'pointerup', solta); on(c, 'pointercancel', solta); on(c, 'wheel', (e) => { e.preventDefault(); v.k = clamp(v.k * (e.deltaY < 0 ? 1.18 : 0.85), 0.1, 1.6); this.desenha(); }); this.desenha();
  }
  // Serra em cima e mar embaixo; a seta aponta para onde você está virado
  desenha() {
    const c = this.mapa; if (!c?.isConnected) return; const D = Math.min(2, devicePixelRatio || 1), W = Math.round(c.clientWidth * D), H = Math.round(c.clientHeight * D); if (!W) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const x = c.getContext('2d'), v = this.vista, { img, HALF, SIZE } = this.api.mapa, P = this.api.posicao(), gps = this.api.gps(), mx = c.clientWidth / v.k / 2, my = c.clientHeight / v.k;
    v.x = clamp(v.x, Math.min(0, mx - HALF), Math.max(0, HALF - mx)); v.z = clamp(v.z, my * 0.42 - HALF, Math.max(0, HALF - my * 0.58)); // a vista não passa da borda do mapa
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#2a78a0'; x.fillRect(0, 0, W, H);
    x.translate(W / 2, H * 0.42); x.scale(v.k * D, v.k * D); x.translate(-v.x, -v.z); x.imageSmoothingQuality = 'high'; x.drawImage(img, -HALF, -HALF, SIZE, SIZE); const px = 1 / v.k;
    if (gps?.pts?.length) { x.beginPath(); x.moveTo(P.x, P.z); for (const p of gps.pts) x.lineTo(p.x, p.z); x.lineJoin = x.lineCap = 'round'; x.lineWidth = 7 * px; x.strokeStyle = '#ffffff'; x.stroke(); x.lineWidth = 4.4 * px; x.strokeStyle = '#0a6cff'; x.stroke(); }
    for (const l of this.api.lugares()) { const s = (l.id === this.alvo ? 9 : 6) * px; x.beginPath(); x.arc(l.x, l.z, s, 0, 7); x.fillStyle = l.cor; x.fill(); x.lineWidth = 2 * px; x.strokeStyle = '#fff'; x.stroke(); }
    x.translate(P.x, P.z); x.rotate(-P.h); x.scale(px, px); x.beginPath(); x.moveTo(0, 12); x.lineTo(8, -8); x.lineTo(0, -3.5); x.lineTo(-8, -8); x.closePath(); x.fillStyle = '#0a6cff'; x.fill(); x.lineWidth = 2.4; x.strokeStyle = '#fff'; x.stroke();
  }

  // ── Imóveis ──
  tela_imoveis(id) {
    if (!id) return `${this.topo('Imóveis')}<div class="cel-rola">${CASAS.map((c) => `<button class="cartao" data-f="ver" data-v="${c.id}">${this.foto('casa:' + c.id)}<span><b>${c.nome}</b><small>${c.bairro}, ${c.vagas} ${c.vagas > 1 ? 'vagas' : 'vaga'}</small><em>${save.casas.includes(c.id) ? 'Sua casa' : save.livre ? 'Livre' : reais(c.preco)}</em></span></button>`).join('')}</div>`;
    const c = casaDe(id), meu = save.casas.includes(id), falta = preco(c.preco) - save.grana, L = guardados(id);
    return `${this.topo(c.nome)}<div class="cel-rola">${this.foto('casa:' + id, 'grande')}<h3>${meu ? 'Sua casa' : save.livre ? 'Livre' : reais(c.preco)}</h3><p>${c.nota}</p><dl><div><dt>Endereço</dt><dd>${c.bairro}</dd></div><div><dt>Garagem</dt><dd>${c.vagas} ${c.vagas > 1 ? 'veículos' : 'veículo'}</dd></div>${meu ? `<div><dt>Guardados aqui</dt><dd>${L.length ? L.map((f) => CARS.find((k) => k.id === f.id).name).join(', ') : 'Nenhum'}</dd></div>` : ''}</dl>
      ${meu ? '' : `<button class="azul" data-f="comprarcasa" data-v="${id}" ${falta > 0 ? 'disabled' : ''}>${falta > 0 ? `Faltam ${reais(falta)}` : 'Comprar'}</button>`}<button data-f="rota" data-v="casa:${id}">Traçar rota</button><button data-f="carona" data-v="casa:${id}">Ir de carona${save.livre ? '' : ' (R$ 40)'}</button>${meu ? `<button class="perigo" data-f="vendercasa" data-v="${id}">Vender por ${reais(c.preco * 0.8)}</button>` : ''}</div>`;
  }
  // ── Veículos ──
  barras(s) { return `<ul class="cel-barras">${[['Velocidade', (s.top - 36) / 34], ['Arrancada', (s.accel - 5) / 9], ['Curva', (s.grip - 0.9) / 1], ['Areia', s.offroad]].map(([n, v]) => `<li><span>${n}</span><i><em style="width:${clamp(v, 0.04, 1) * 100}%"></em></i></li>`).join('')}</ul>`; }
  tela_loja(id) {
    if (!id) return `${this.topo('Veículos')}<div class="cel-rola">${[...CARS].sort((a, b) => a.preco - b.preco).map((c) => `<button class="cartao" data-f="ver" data-v="${c.id}">${this.foto('carro:' + c.id)}<span><b>${c.name}</b><small>${c.note}</small><em>${temVeiculo(c.id) ? 'Já é seu' : save.livre ? 'Livre' : reais(c.preco)}</em></span></button>`).join('')}</div>`;
    const c = CARS.find((k) => k.id === id), meu = temVeiculo(id), falta = preco(c.preco) - save.grana, cor = (this.cor ??= {})[id] || c.color, sem = !meu && save.frota.length >= Math.max(1, vagas());
    return `${this.topo(c.name)}<div class="cel-rola">${this.foto(`carro:${id}:${cor}`, 'grande')}<h3>${meu ? 'Já é seu' : save.livre ? 'Livre' : reais(c.preco)}</h3><p>${c.note}</p>${meu ? '' : `<div class="cel-cores">${c.colors.map((k) => `<button data-f="cor" data-v="${k}" style="--c:${k}" aria-label="Cor ${k}" aria-pressed="${k === cor}"></button>`).join('')}</div>`}${this.barras(c.stats)}
      ${meu ? '<button data-f="app" data-v="garagem">Ver na garagem</button>' : sem ? `<p class="nota">${save.casas.length ? 'Suas garagens estão cheias.' : 'Para ter outro veículo você precisa de uma casa com garagem.'}</p><button class="azul" data-f="app" data-v="imoveis">Ver imóveis</button>` : `<button class="azul" data-f="comprarcarro" data-v="${id}" ${falta > 0 ? 'disabled' : ''}>${falta > 0 ? `Faltam ${reais(falta)}` : 'Comprar'}</button>`}</div>`;
  }
  tela_garagem(id) {
    if (!id) return `${this.topo('Garagem')}<div class="cel-rola">${save.frota.map((f) => { const c = CARS.find((k) => k.id === f.id); return `<button class="cartao" data-f="ver" data-v="${f.id}">${this.foto('carro:' + f.id)}<span><b>${c.name}</b><small>${this.api.parado(f) || (f.casa ? casaDe(f.casa).nome : 'Na rua, sem garagem')}</small><em>${f.id === save.ativo ? 'Em uso' : 'Guardado'}</em></span></button>`; }).join('')}<button data-f="app" data-v="loja">Comprar outro veículo</button></div>`;
    const f = save.frota.find((x) => x.id === id), c = CARS.find((k) => k.id === id), uso = id === save.ativo; if (!f) return this.tela_garagem();
    return `${this.topo(c.name)}<div class="cel-rola">${this.foto('carro:' + id, 'grande')}<h3>${uso ? 'Em uso' : 'Guardado'}</h3><p>${this.api.parado(f) ? 'Está estacionado na cidade, onde você deixou. ' : ''}${f.casa ? 'A vaga dele fica em ' + casaDe(f.casa).nome + '.' : 'Compre uma casa para ele ter uma garagem.'}</p>${this.barras(this.api.numeros(c))}<button class="azul" data-f="trazer" data-v="${id}">${uso ? 'Trazer até aqui' : 'Usar este, trazer até aqui'}</button>${uso ? '' : `<button class="perigo" data-f="vendercarro" data-v="${id}">Vender por ${reais(c.preco * 0.75)}</button>`}</div>`;
  }
  // ── Corridas, banco e ajustes ──
  tela_corridas() { return `${this.topo('Corridas')}<div class="cel-rola">${this.api.corridas().map((r) => `<section class="bloco"><h3>${r.nome}</h3><p>${r.nota}</p><dl><div><dt>1º lugar</dt><dd>${reais(PREMIOS[r.id])}</dd></div><div><dt>Recorde</dt><dd>${r.tempo ? formatTime(r.tempo) : 'Nenhum ainda'}</dd></div></dl><div class="dois"><button class="azul" data-f="largar" data-v="${r.id}">Largar agora</button><button data-f="rota" data-v="corrida:${r.id}">Traçar rota</button></div></section>`).join('')}</div>`; }
  tela_banco() { return `${this.topo('Banco')}<div class="cel-rola"><div class="cel-saldo"><span>Saldo</span><b>${reais(save.grana)}</b><small>Corridas pagam prêmio e cada concha achada vale R$ 2.500.</small></div><h3>Extrato</h3>${save.extrato.length ? `<ol class="cel-extrato">${save.extrato.map(([t, v]) => `<li><span>${esc(t)}</span><b class="${v > 0 ? 'mais' : ''}">${v > 0 ? '+ ' : '− '}${reais(Math.abs(v))}</b></li>`).join('')}</ol>` : '<p>Nada por aqui ainda. Vença uma corrida para receber o primeiro prêmio.</p>'}</div>`; }
  tela_ajustes() {
    return `${this.topo('Ajustes')}<div class="cel-rola"><section class="bloco"><label>Volume<input name="vol" type="range" min="0" max="1" step="0.05" value="${this.api.audio.volume}"></label>${displaySettings()}</section>
      <section class="bloco"><label>Modo livre<input name="livre" type="checkbox" ${save.livre ? 'checked' : ''}></label><p>Casas e veículos ficam de graça.</p></section>
      <section class="bloco"><h3>Seu progresso</h3><p>Fica salvo neste navegador. Para levar a outro, copie o código e cole lá.</p><textarea rows="3" spellcheck="false" aria-label="Código do progresso"></textarea><div class="dois"><button data-f="copiar">Copiar código</button><button data-f="colar">Usar código colado</button></div><button class="perigo" data-f="zerar">Recomeçar do zero</button></section></div>`;
  }
  ligaAjustes() { const q = (n) => this.app.querySelector(`[name=${n}]`); this.on(q('vol'), 'input', (e) => this.api.audio.setVolume(+e.target.value)); this.on(q('livre'), 'change', (e) => { save.livre = e.target.checked; guardar(); }); bindDisplay(this.app, this.on); }

  // Ação perigosa ou cara pede um segundo toque no mesmo botão
  certeza(b, texto) { if (this.confirma === b) return true; if (this.confirma) this.confirma.textContent = this.confirma.dataset.era; b.dataset.era = b.textContent; b.textContent = texto; this.confirma = b; return false; }
  faz(f, v, b) {
    const [app] = this.pilha.at(-1), A = this.api, fim = (erro, ok) => { if (erro) return this.recado(erro); A.compra(); this.pinta(true); this.recado(ok); };
    if (f === 'volta') { if (app === 'mapa' && this.alvo) { this.alvo = null; this.pinta(); } else this.volta(); }
    else if (f === 'app') { if (v === 'estilo') { this.fecha(); A.estilo(); } else { this.alvo = null; this.vai(v); } }
    else if (f === 'ver') this.vai(app, v);
    else if (f === 'lugar') { this.alvo = v; this.pinta(); }
    else if (f === 'rota') { A.irPara(v); this.alvo = v; this.pilha = [['inicio'], ['mapa']]; this.pinta(); this.recado('Rota traçada. Siga a linha azul no minimapa.'); }
    else if (f === 'semrota') { A.semRota(); this.pinta(true); }
    else if (f === 'carona') { const e = A.carona(v); if (e) this.recado(e); else this.fecha(); }
    else if (f === 'cor') { this.cor[this.pilha.at(-1)[1]] = v; this.pinta(true); }
    else if (f === 'comprarcasa') { if (this.certeza(b, 'Toque de novo para confirmar')) fim(comprarCasa(v), `${casaDe(v).nome} agora é sua.`); }
    else if (f === 'vendercasa') { if (this.certeza(b, 'Toque de novo para vender')) fim(venderCasa(v), 'Casa vendida.'); }
    else if (f === 'comprarcarro') { if (this.certeza(b, 'Toque de novo para confirmar')) { const c = CARS.find((k) => k.id === v); fim(comprarVeiculo(c), `${c.name} está na sua garagem.`); if (temVeiculo(v)) A.pintou(c, this.cor[v] || c.color); } }
    else if (f === 'vendercarro') { if (this.certeza(b, 'Toque de novo para vender')) { const e = venderVeiculo(CARS.find((k) => k.id === v)); if (!e) this.pilha.pop(); fim(e, 'Veículo vendido.'); } }
    else if (f === 'trazer') { const e = A.trazer(v); if (e) this.recado(e); else this.fecha(); }
    else if (f === 'largar') { this.fecha(); A.largar(v); }
    else if (f === 'copiar') { const t = this.app.querySelector('textarea'); t.value = exportar(); t.select(); navigator.clipboard?.writeText(t.value).then(() => this.recado('Código copiado.'), () => this.recado('Copie o código selecionado.')); }
    else if (f === 'colar') { if (importar(this.app.querySelector('textarea').value)) A.recarregar(); else this.recado('Esse código não é válido. Cole ele inteiro no campo acima.'); }
    else if (f === 'zerar') { if (this.certeza(b, 'Toque de novo para apagar tudo')) { recomecar(); A.recarregar(); } }
  }
}
