import { store } from '../../shared/store.js';
import { asasDe } from './aerofolio.js';
import { ACABAMENTOS, visualPadrao } from './carModel.js';
import { RODAS } from './rodas.js';

// Peças de desempenho. Cada nível soma nos números do carro.
export const PERF = {
  motor: { nome: 'Motor', niveis: ['Original', 'Remapeado', 'Preparado', 'De corrida'], soma: { top: 1.4, accel: 0.28 } },
  turbo: { nome: 'Turbo', niveis: ['Sem', 'Simples', 'Biturbo', 'Big turbo'], soma: { top: 0.9, accel: 0.36 } },
  cambio: { nome: 'Câmbio', niveis: ['Original', 'Curto', 'Sequencial', 'De corrida'], soma: { accel: 0.26, top: 0.3 } },
  freios: { nome: 'Freios', niveis: ['Originais', 'Esportivos', 'Ventilados', 'Cerâmica'], soma: { freio: 0.08 } },
  peso: { nome: 'Alívio de peso', niveis: ['Nenhum', 'Leve', 'Médio', 'Extremo'], soma: { accel: 0.2, grip: 0.025, freio: 0.02 } },
};
export const PNEUS = {
  rua: { nome: 'Rua', nota: 'Equilibrado' }, esporte: { nome: 'Esportivo', nota: 'Mais curva no asfalto', grip: 0.09, offroad: -0.08 },
  slick: { nome: 'Slick', nota: 'Gruda no asfalto, sofre na areia', grip: 0.19, offroad: -0.28 }, terra: { nome: 'Terra', nota: 'Voa na areia e na grama', grip: -0.05, offroad: 0.3 }, drift: { nome: 'Drift', nota: 'Traseira solta', grip: -0.16, drift: 1 },
};
export const KITS = [{ id: 'original', nome: 'Original' }, { id: 'pista', nome: 'Pista' }, { id: 'largo', nome: 'Largo' }, { id: 'total', nome: 'Largo de pista' }];

const all = () => store.get('mare.mods', {});
export const modsDe = (spec) => { const m = all()[spec.id] || {}; return { visual: { ...visualPadrao(spec), ...m.visual }, perf: { motor: 0, turbo: 0, cambio: 0, freios: 0, peso: 0, pneus: 'rua', ...m.perf } }; };
export const guardarMods = (spec, m) => { const a = all(); a[spec.id] = m; store.set('mare.mods', a); };
export const zerarMods = (spec) => { const a = all(); delete a[spec.id]; store.set('mare.mods', a); };

// Números finais do carro, somando peças, pneus, altura e asa
export function numeros(spec, m) {
  const s = { ...spec.stats, freio: 1, drift: 0 };
  for (const [k, p] of Object.entries(PERF)) for (const [q, v] of Object.entries(p.soma)) s[q] += v * (m.perf[k] || 0);
  const t = PNEUS[m.perf.pneus] || PNEUS.rua, v = m.visual, h = v.altura || 0;
  s.grip += (t.grip || 0) - h * 0.9 + (v.kit === 'largo' || v.kit === 'total' ? 0.04 : 0) + (v.kit === 'pista' || v.kit === 'total' ? 0.03 : 0) - Math.max(0, (v.cambagem || 0) - 3) * 0.012;
  s.offroad += (t.offroad || 0) + h * 2.4;
  s.drift = t.drift || 0;
  const asa = { gt: [0.05, 0.8], dupla: [0.07, 1.4], alta: [0.025, 0.3], baixa: [0.02, 0.2] }[v.asa]; if (asa) { s.grip += asa[0]; s.top -= asa[1]; }
  s.offroad = Math.min(1, Math.max(0.1, s.offroad));
  return s;
}

const CORES_RODA = [['original', null], ['Preta', '#0c0d0e'], ['Grafite', '#3a3d42'], ['Prata', '#b9bec3'], ['Branca', '#e4e6e8'], ['Dourada', '#b08a45'], ['Bronze', '#7a4f2e'], ['Vermelha', '#a8141c'], ['Azul', '#1c4fa0'], ['Verde', '#3f7d4a'], ['Rosa', '#d8508c']];
const CORES_PINCA = ['#c81f1a', '#e0b020', '#1d4fae', '#26282b', '#d8792a', '#3aa14e', '#e4e6e8', '#d8508c'];
const EXTRAS = ['#0b0c0e', '#e6e8ea', '#c1121f', '#1486de', '#0c3fb0', '#e3a51c', '#e8761f', '#2f6f62', '#7d8a58', '#5a1f8a', '#e0559a', '#4a0e1c', '#8c9096', '#36c2b4'];
const ABAS = [['pintura', 'Pintura'], ['kit', 'Kit'], ['asa', 'Aerofólio'], ['rodas', 'Rodas'], ['suspensao', 'Suspensão'], ['perf', 'Desempenho']];
export const FOCO = { pintura: [0.7, 6.4, 1.5, 0], kit: [0.55, 5.6, 1.0, 0.6], asa: [2.62, 5.4, 1.7, -0.9], rodas: [1.25, 4.1, 0.75, 0.9], suspensao: [1.57, 6.2, 0.75, 0], perf: [0.35, 5.8, 1.35, 0.8] }; // ângulo, distância, altura, para onde olha

// Painel da oficina. `mudou` recebe as mudanças na hora; `sair` volta para a rua.
export function painelOficina({ el, on, spec, barras, mudou, foco, sair, som }) {
  const m = modsDe(spec); let aba = 'pintura';
  const v = m.visual, p = m.perf, abas = spec.moto ? ABAS.filter(([k]) => k === 'pintura' || k === 'rodas' || k === 'perf') : spec.picape ? ABAS.map((a) => (a[0] === 'asa' ? ['asa', 'Caçamba'] : a)) : ABAS;
  const op = (k, val, nome, nota = '') => `<button data-k="${k}" data-v="${val}" aria-pressed="${String((k in v ? v[k] : p[k]) ?? 'original') === String(val)}"><b>${nome}</b>${nota ? `<span>${nota}</span>` : ''}</button>`;
  const cor = (k, c, nome = c) => `<button class="cor" data-k="${k}" data-v="${c}" style="--c:${c}" aria-label="${nome}" aria-pressed="${v[k] === c}"></button>`;
  const corpo = {
    pintura: () => `<h3>Cor</h3><div class="m-cores">${[...new Set([...spec.colors, ...EXTRAS])].map((c) => cor('cor', c)).join('')}<label class="cor livre" title="Escolher outra cor"><input type="color" data-k="cor" value="${v.cor}" aria-label="Escolher outra cor"></label></div><h3>Acabamento</h3><div class="m-op">${ACABAMENTOS.map((a) => op('acabamento', a.id, a.nome)).join('')}</div>`,
    kit: () => `<h3>Kit de carroceria</h3><div class="m-op">${op('kit', 'original', 'Original', 'Como saiu de fábrica')}${spec.picape ? '' : op('kit', 'pista', 'Pista', 'Lábio, aletas, saias e difusor de carbono')}${op('kit', 'largo', 'Largo', 'Para-lamas parafusados e tala maior')}${spec.picape ? '' : op('kit', 'total', 'Largo de pista', 'Tudo junto')}</div>`,
    asa: () => `<h3>${spec.picape ? 'Caçamba' : 'Aerofólio'}</h3><div class="m-op">${asasDe(spec).map((a) => op('asa', a.id, a.nome)).join('')}</div>`,
    rodas: () => `${spec.moto ? '' : `<h3>Modelo</h3><div class="m-op">${op('roda', 'original', 'De fábrica')}${Object.entries(RODAS).filter(([, r]) => r).map(([k, r]) => op('roda', k, r.nome)).join('')}</div>`}<h3>Cor da roda</h3><div class="m-cores">${CORES_RODA.map(([n, c]) => (c ? cor('corRoda', c, n) : `<button class="cor vazia" data-k="corRoda" data-v="" aria-label="Cor original" aria-pressed="${!v.corRoda}">orig.</button>`)).join('')}</div>${spec.moto ? '' : `<h3>Pinça de freio</h3><div class="m-cores">${CORES_PINCA.map((c) => cor('pinca', c)).join('')}</div>`}`,
    suspensao: () => `<h3>Altura</h3><label class="m-faixa"><span>Baixa: mais curva no asfalto. Alta: melhor na areia.</span><input type="range" data-k="altura" min="-0.07" max="${spec.picape ? 0.15 : 0.09}" step="0.005" value="${v.altura}"></label><h3>Cambagem</h3><label class="m-faixa"><span>Inclina as rodas para dentro. Muita cambagem tira aderência.</span><input type="range" data-k="cambagem" min="0" max="9" step="0.5" value="${v.cambagem}"></label>`,
    perf: () => `${Object.entries(PERF).map(([k, q]) => `<div class="m-nivel"><h3>${q.nome}</h3><span>${q.niveis[p[k]]}</span><div>${q.niveis.map((n, i) => `<button data-k="${k}" data-v="${i}" aria-label="${q.nome}: ${n}" aria-pressed="${p[k] === i}" class="${p[k] >= i ? 'cheio' : ''}">${i}</button>`).join('')}</div></div>`).join('')}<h3>Pneus</h3><div class="m-op">${Object.entries(PNEUS).map(([k, q]) => op('pneus', k, q.nome, q.nota)).join('')}</div>`,
  };
  const put = (k, val) => {
    if (k === 'altura' || k === 'cambagem') v[k] = +val; else if (k in PERF) p[k] = +val; else if (k === 'pneus') p.pneus = val; else v[k] = val || null;
    guardarMods(spec, m); mudou(m, k); el.querySelector('.m-stats').innerHTML = barras(numeros(spec, m), spec.stats);
  };
  const draw = () => {
    const top = el.querySelector('.m-corpo')?.scrollTop || 0;
    el.innerHTML = `<div class="m-garage m-oficina"><header><h1>Oficina</h1><p>${spec.name}</p></header><div class="m-abas" role="tablist">${abas.map(([k, n]) => `<button role="tab" data-aba="${k}" aria-selected="${k === aba}">${n}</button>`).join('')}</div><div class="m-corpo">${corpo[aba]()}</div><ul class="m-stats">${barras(numeros(spec, m), spec.stats)}</ul><button class="primary" data-sair>Voltar para a rua</button><button class="quiet" data-zerar>Voltar tudo ao original</button></div>`;
    el.querySelector('.m-corpo').scrollTop = top; el.hidden = false; foco(aba);
    for (const b of el.querySelectorAll('[data-aba]')) on(b, 'click', () => { aba = b.dataset.aba; som(); draw(); el.querySelector('.m-corpo').scrollTop = 0; el.querySelector(`[data-aba=${aba}]`).focus({ preventScroll: true }); });
    for (const b of el.querySelectorAll('.m-corpo button')) on(b, 'click', () => { const { k, v: val } = b.dataset; put(k, val); som(k in PERF); draw(); el.querySelector(`.m-corpo [data-k="${k}"][data-v="${val}"]`)?.focus({ preventScroll: true }); });
    for (const i of el.querySelectorAll('.m-corpo input')) on(i, 'input', () => put(i.dataset.k, i.value));
    on(el.querySelector('[data-sair]'), 'click', sair);
    on(el.querySelector('[data-zerar]'), 'click', () => { zerarMods(spec); const n = modsDe(spec); Object.assign(v, n.visual); Object.assign(p, n.perf); mudou(m); som(true); draw(); });
  };
  draw();
}
