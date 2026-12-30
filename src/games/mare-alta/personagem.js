import { BAIXOS, BARBAS, BLUSAS, CABECAS, CABELOS, CORES_ROUPA, COR_CABELO, ESTAMPAS, LOOK, OLHOS, PES, TRACOS, sortear } from '../../animation/boneco.js';

// Editor do personagem: cada mudança aparece na hora no boneco que está na rua.
const ABAS = [['corpo', 'Corpo'], ['rosto', 'Rosto'], ['cabelo', 'Cabelo'], ['roupa', 'Roupa'], ['extras', 'Acessórios']];
// ângulo, distância, altura do olhar
export const ENQUADRA = { corpo: [0.35, 3.3, 0.98], rosto: [0.28, 0.98, 1.6], cabelo: [0.62, 1.2, 1.62], roupa: [0.35, 2.9, 1.02], extras: [0.4, 1.5, 1.5] };
const PRETO = '#17181a', TONS_CALCA = ['#283759', '#2b4a78', '#202327', '#5b4a38', '#6f7a80', '#ece8df', '#23766f', '#8a2f2a'], TONS_PE = ['#ece8df', '#202327', '#80868b', '#6b4a30', '#9c3228', '#2f6a9c', '#d5ab42', '#3f7350'];

export function editor({ el, on, look, mudou, foco, sair, som }) {
  let L = structuredClone({ ...LOOK, ...look, tracos: { ...LOOK.tracos, ...look?.tracos } }), aba = 'corpo', espera = 0;
  const aplica = (rapido) => { clearTimeout(espera); espera = setTimeout(() => mudou(L), rapido ? 0 : 70); };
  const op = (k, v, n) => `<button data-k="${k}" data-v="${v}" aria-pressed="${String(L[k]) === String(v)}"><b>${n}</b></button>`, ops = (k, l) => `<div class="m-op tres">${l.map(([v, n]) => op(k, v, n)).join('')}</div>`;
  const cores = (k, l) => `<div class="m-cores">${l.map((c) => `<button class="cor" data-k="${k}" data-v="${c}" style="--c:${c}" aria-label="Cor ${c}" aria-pressed="${L[k] === c}"></button>`).join('')}${k === 'olhos' ? '' : `<label class="cor livre" title="Escolher outra cor"><input type="color" data-k="${k}" value="${L[k] || PRETO}" aria-label="Escolher outra cor"></label>`}</div>`;
  const faixa = (k, n, a, b, v = L[k]) => `<label class="m-faixa linha"><span>${n}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="0.02" value="${v ?? 0}"></label>`;
  const corpo = {
    corpo: () => `${ops('sexo', [['m', 'Masculino'], ['f', 'Feminino']])}<h3>Tom de pele</h3>${faixa('tom', 'Claro a escuro', 0, 1)}<h3>Físico</h3>${faixa('altura', 'Altura', 0.92, 1.08)}${faixa('forte', 'Músculos', -1, 1)}${faixa('peso', 'Peso', -1, 1.2)}${L.sexo === 'f' ? faixa('busto', 'Busto', -1, 1) : ''}${faixa('idade', 'Idade', 0, 1)}`,
    rosto: () => `<h3>Origem</h3>${['Europeia', 'Africana', 'Asiática'].map((n, i) => faixa('etnia.' + i, n, 0, 1, L.etnia[i])).join('')}<h3>Olhos</h3>${cores('olhos', OLHOS)}<h3>Traços</h3>${TRACOS.map(([k, n]) => faixa('tracos.' + k, n, -1, 1, L.tracos[k])).join('')}${faixa('tracos.sorriso', 'Sorriso', 0, 0.6, L.tracos.sorriso)}`,
    cabelo: () => `<h3>Corte</h3>${ops('cabelo', CABELOS[L.sexo])}<h3>Cor</h3>${cores('corCabelo', COR_CABELO)}${L.sexo === 'm' ? `<h3>Barba</h3>${ops('barba', BARBAS)}${L.barba === 'nada' ? '' : faixa('fio', 'Volume', 0, 1)}` : ''}<h3>Sobrancelha</h3>${ops('sobrancelha', [[0, 'Natural'], [1, 'Fina'], [2, 'Grossa']])}`,
    roupa: () => `<h3>Parte de cima</h3>${ops('blusa', BLUSAS[L.sexo])}${L.blusa === 'nu' ? '' : `${cores('corBlusa', CORES_ROUPA)}<h3>Estampa</h3>${ops('estampa', ESTAMPAS)}${+L.estampa ? cores('corBlusa2', CORES_ROUPA) : ''}`}${L.blusa.startsWith('vestido') ? '' : `<h3>Parte de baixo</h3>${ops('baixo', BAIXOS[L.sexo])}${cores('corBaixo', TONS_CALCA)}`}<h3>Calçado</h3>${ops('pes', PES)}${L.pes === 'nu' ? '' : cores('corPes', TONS_PE)}`,
    extras: () => `<h3>Cabeça</h3>${ops('cabeca', CABECAS)}${L.cabeca === 'nada' ? '' : cores('corCabeca', CORES_ROUPA)}<h3>Outros</h3><div class="m-op">${op('oculos', !L.oculos, L.oculos ? 'Tirar óculos escuros' : 'Usar óculos escuros')}${op('corrente', !L.corrente, L.corrente ? 'Tirar corrente' : 'Usar corrente')}</div>`,
  };
  const poe = (k, v) => {
    if (k.startsWith('etnia.')) { L.etnia[+k.slice(6)] = +v; const s = L.etnia.reduce((a, b) => a + b, 0) || 1; L.etnia = L.etnia.map((x) => x / s); return; } if (k.startsWith('tracos.')) { L.tracos[k.slice(7)] = +v; return; }
    if (k === 'oculos' || k === 'corrente') v = v === 'true'; else if (typeof LOOK[k] === 'number' || k === 'altura' || k === 'busto') v = +v; L[k] = v;
    if (k === 'sexo') { const tem = (l, x) => l.some((q) => q[0] === x); if (!tem(CABELOS[v], L.cabelo)) L.cabelo = CABELOS[v][0][0]; if (!tem(BLUSAS[v], L.blusa)) L.blusa = BLUSAS[v][0][0]; if (!tem(BAIXOS[v], L.baixo)) L.baixo = BAIXOS[v][0][0]; if (v === 'f') L.barba = 'nada'; }
  };
  const pinta = () => {
    const rol = el.querySelector('.m-corpo')?.scrollTop || 0;
    el.innerHTML = `<div class="m-garage m-oficina m-estilo"><header><h1>Personagem</h1></header><div class="m-abas cinco" role="tablist">${ABAS.map(([k, n]) => `<button role="tab" data-aba="${k}" aria-selected="${k === aba}">${n}</button>`).join('')}</div><div class="m-corpo">${corpo[aba]()}</div><button class="primary" data-sair>Pronto</button><button class="quiet" data-sorte>Sortear alguém</button></div>`;
    el.hidden = false; el.querySelector('.m-corpo').scrollTop = rol; foco(aba);
    for (const b of el.querySelectorAll('[data-aba]')) on(b, 'click', () => { aba = b.dataset.aba; som(); pinta(); el.querySelector('.m-corpo').scrollTop = 0; el.querySelector(`[data-aba=${aba}]`).focus({ preventScroll: true }); });
    for (const b of el.querySelectorAll('.m-corpo button')) on(b, 'click', () => { const { k, v } = b.dataset; poe(k, v); som(); aplica(true); pinta(); el.querySelector(`.m-corpo [data-k="${k}"][data-v="${v}"]`)?.focus({ preventScroll: true }); });
    for (const i of el.querySelectorAll('.m-corpo input')) on(i, 'input', () => { poe(i.dataset.k, i.value); aplica(); });
    on(el.querySelector('[data-sair]'), 'click', () => { clearTimeout(espera); mudou(L); sair(L); });
    on(el.querySelector('[data-sorte]'), 'click', () => { const s = sortear(Math.random); L = { ...structuredClone(LOOK), ...s, tracos: { ...LOOK.tracos, ...s.tracos } }; som(); aplica(true); pinta(); });
  };
  pinta();
}
