import * as THREE from 'three';
import { Arena } from '../src/gameplay/arena.js';
import { Game } from '../src/gameplay/game.js';
import { TICK } from '../src/engine/passos.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const MAPAS = ['porto', 'vila', 'estacao', 'quarentena'];
const guardadas = {};
export const arena = (id = 'porto') => (guardadas[id] ??= new Arena(id));

/** Sorteio com semente enquanto `faz` roda: a mesma partida sai igual toda vez */
export function semente(s, faz) {
  const antes = Math.random;
  Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return faz(); } finally { Math.random = antes; }
}
/** Partida só com o jogador, num lugar aberto */
export function sozinho({ mapa = 'porto', arma = null, emit = () => {} } = {}) {
  const g = new Game(arena(mapa), emit, 'normal', 'mata');
  g.begin(); g.brains.length = 0; g.fighters = [g.player];
  const p = g.player; p.guns = { 2: p.guns[2], 3: p.guns[3] }; p.slot = 3;
  if (arma) g.buy(arma);
  const livre = arena(mapa).zones.T[Math.floor(arena(mapa).zones.T.length / 2)];
  p.respawn(livre, 0); p.slot = arma ? p.guns[1]?.id === arma ? 1 : 2 : 3; p.safe = 0;
  return { g, p };
}
export const passos = (s, faz) => { const n = Math.round(s / TICK); for (let i = 0; i < n; i++) faz(TICK, i); };
