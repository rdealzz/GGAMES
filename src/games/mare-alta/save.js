import { store } from '../../shared/store.js';
import { CARS } from './cars.js';

// ─────────────────────────────────────────────────────────────
//  PROGRESSO: dinheiro, casas, veículos e personagem. Tudo fica guardado no navegador.
// ─────────────────────────────────────────────────────────────
export const CASAS = [
  { id: 'kitnet', nome: 'Kitnet do Mercado', bairro: 'Centro', nota: 'Pequena, em cima da loja. Boa para começar.', preco: 45000, vagas: 1 },
  { id: 'morro', nome: 'Casa do Morro', bairro: 'Ladeira do Morro', nota: 'Sobrado amarelo na ladeira, com a melhor vista da baía.', preco: 70000, vagas: 2 },
  { id: 'vila', nome: 'Casa de Vila', bairro: 'Rua da Igreja', nota: 'Térrea, com quintal e portão de ferro.', preco: 95000, vagas: 2 },
  { id: 'sobrado', nome: 'Sobrado da Praça', bairro: 'Rua da Feira', nota: 'Dois andares, varanda e garagem coberta.', preco: 165000, vagas: 3 },
  { id: 'praia', nome: 'Casa Pé na Areia', bairro: 'Orla Leste', nota: 'Atravessou a avenida, já está no mar.', preco: 320000, vagas: 4 },
  { id: 'cobertura', nome: 'Cobertura Maré', bairro: 'Avenida da Orla', nota: 'Último andar de frente para a praia.', preco: 420000, vagas: 5 },
  { id: 'mansao', nome: 'Mansão do Mirante', bairro: 'Alameda do Mirante', nota: 'Piscina, vidro por todo lado e garagem para a coleção.', preco: 690000, vagas: 9 },
];
export const casaDe = (id) => CASAS.find((c) => c.id === id);
export const PREMIOS = { orla: 18000, serra: 22000, areia: 14000, reta: 12000, descida: 16000, centro: 15000 };
export const premio = (id, lugar) => Math.round((PREMIOS[id] || 10000) * ([1, 0.6, 0.35][lugar - 1] ?? 0.1));
/** Quanto a corrida rendeu, linha por linha: colocação, recorde, derrapagem e corrida limpa */
export function rendeu(id, { place, recorde, drift = 0, batidas = 9 }) {
  const cheio = PREMIOS[id] || 10000, l = [[`${place}º lugar`, premio(id, place)]];
  if (recorde) l.push(['Recorde da pista', Math.round(cheio * 0.15)]);
  const d = Math.min(Math.round(drift) * 12, Math.round(cheio * 0.25)); if (d >= 100) l.push([`Derrapagem, ${Math.round(drift)} m`, d]);
  if (batidas === 0) l.push(['Sem nenhuma batida', Math.round(cheio * 0.15)]);
  return l;
}
export const reais = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');

const novo = () => ({ v: 1, grana: 60000, casas: [], frota: [], ativo: null, look: null, onde: null, extrato: [], livre: false, bicos: 0, cam: 0 });
export const save = novo();
let ouvinte = null;
export const aoMudar = (f) => (ouvinte = f);

export function carregar() {
  const g = store.get('mare.save', null);
  Object.assign(save, novo(), g?.v === 1 ? g : null);
  if (![0, 1, 2].includes(save.cam)) save.cam = 0;
  save.frota = save.frota.filter((f) => CARS.some((c) => c.id === f.id)); save.casas = save.casas.filter(casaDe);
  if (!save.frota.length) { const c = CARS[store.get('mare.car', 0)] || CARS[0]; save.frota = [{ id: c.id }]; save.ativo = c.id; } // quem já jogava continua com o carro que usava
  if (!save.frota.some((f) => f.id === save.ativo)) save.ativo = save.frota[0].id;
  for (const f of save.frota) if (!(Number.isFinite(f.pos?.x) && Number.isFinite(f.pos.z) && Number.isFinite(f.pos.h))) f.pos = null;
  return save;
}
export function guardar() { store.set('mare.save', save); ouvinte?.(); }

export const preco = (v) => (save.livre ? 0 : v);
export const vagas = () => save.casas.reduce((s, id) => s + casaDe(id).vagas, 0);
export const temVeiculo = (id) => save.frota.some((f) => f.id === id);
export const guardados = (casa) => save.frota.filter((f) => f.casa === casa);
// Primeira garagem com vaga livre
export const vagaLivre = () => save.casas.find((c) => guardados(c).length < casaDe(c).vagas) || null;

function mexer(valor, texto) { save.grana += valor; save.extrato.unshift([texto, valor]); save.extrato.length = Math.min(save.extrato.length, 30); }
export function ganhar(v, texto) { mexer(v, texto); guardar(); }
export function pagar(v, texto) { v = preco(v); if (save.grana < v) return false; if (v) mexer(-v, texto); guardar(); return true; }

export function comprarCasa(id) {
  const c = casaDe(id); if (save.casas.includes(id)) return 'Essa já é sua.'; if (save.grana < preco(c.preco)) return `Faltam ${reais(c.preco - save.grana)}.`;
  pagar(c.preco, c.nome); save.casas.push(id); for (const f of save.frota) if (!f.casa) f.casa = vagaLivre(); guardar(); return null;
}
export function venderCasa(id) {
  const c = casaDe(id), v = c.vagas; if (vagas() - v < save.frota.length - (save.casas.length === 1 ? 1 : 0)) return 'Tem veículo demais: venda um antes, ou compre outra garagem.';
  save.casas = save.casas.filter((x) => x !== id); for (const f of save.frota) if (f.casa === id) f.casa = f.pos = null; for (const f of save.frota) if (!f.casa) f.casa = vagaLivre();
  if (!save.livre) mexer(Math.round(c.preco * 0.8), 'Venda: ' + c.nome); guardar(); return null;
}
export function comprarVeiculo(spec, cor) {
  if (temVeiculo(spec.id)) return 'Esse já é seu.'; if (save.grana < preco(spec.preco)) return `Faltam ${reais(spec.preco - save.grana)}.`;
  const casa = vagaLivre(); if (!casa) return save.casas.length ? 'Suas garagens estão cheias. Compre outra casa.' : 'Você precisa de uma casa com garagem para ter outro veículo.';
  pagar(spec.preco, spec.name); save.frota.push({ id: spec.id, casa }); guardar(); void cor; return null;
}
export function venderVeiculo(spec) {
  if (save.frota.length < 2) return 'É o seu único veículo.'; if (save.ativo === spec.id) return 'Você está usando esse. Troque de veículo antes.';
  save.frota = save.frota.filter((f) => f.id !== spec.id); if (!save.livre) mexer(Math.round(spec.preco * 0.75), 'Venda: ' + spec.name); guardar(); return null;
}

// Código para levar o jogo a outro navegador
const CHAVES = ['mare.save', 'mare.mods', 'mare.conchas', ...['orla', 'serra', 'areia', 'reta', 'descida', 'centro'].map((r) => 'mare.tempo2.' + r)];
export const exportar = () => { guardar(); const o = {}; for (const k of CHAVES) { const v = store.get(k, null); if (v !== null) o[k] = v; } return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))); };
export function importar(codigo) {
  try {
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(codigo.trim()), (c) => c.charCodeAt(0)))), s = o['mare.save'];
    if (s?.v !== 1 || !Number.isFinite(s.grana) || !Array.isArray(s.frota) || !Array.isArray(s.casas)) return false;
    for (const k of CHAVES) if (k in o) store.set(k, o[k]);
    return true;
  } catch { return false; }
}
export function recomecar() { for (const k of CHAVES) store.set(k, null); Object.assign(save, novo()); }
