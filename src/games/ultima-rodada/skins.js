import * as THREE from 'three';
import { store } from '../../shared/store.js';
import { LUVAS } from './luvas.js';
import { ART, H, W } from './pinturas.js';
import { WEAPONS } from './weapons.js';

// f: [rugosidade, metal, verniz]; glow: o quanto a tinta acende; lados: tem texto, então não espelha do lado direito
export const SKINS = {
  original: { name: 'Original' }, jardim: { name: 'Jardim Tropical', f: [0.42, 0.1] }, arcade: { name: 'Fliperama', f: [0.36, 0.05], lados: 1 }, baralho: { name: 'Carta do Sol', f: [0.36, 0.35] },
  grafite: { name: 'Muro da Orla', f: [0.36, 0.2], lados: 1 }, geada: { name: 'Geada', f: [0.24, 0.45] }, degrade: { name: 'Pôr do Sol', f: [0.2, 0.8] }, esmeralda: { name: 'Esmeralda', f: [0.18, 0.75] },
  marmore: { name: 'Mármore Quente', f: [0.2, 0.75] }, constelacao: { name: 'Constelação', f: [0.32, 0.3], glow: 0.9 }, onda: { name: 'Ressaca Noturna', f: [0.32, 0.25] }, serpente: { name: 'Serpente do Mar', f: [0.42, 0.1] },
  prototipo: { name: 'Protótipo', f: [0.34, 0.05, 0.6], lados: 1 }, dragao: { name: 'Dragão Dourado', f: [0.3, 0.45] }, arara: { name: 'Arara', f: [0.4, 0.05] }, vulcao: { name: 'Vulcão', f: [0.55, 0.2, 0.2], glow: 1.1 },
  neon: { name: 'Avenida Neon', f: [0.3, 0.2], lados: 1, glow: 1 }, tigre: { name: 'Tigre', f: [0.34, 0.2] }, cerejeira: { name: 'Cerejeira', f: [0.36, 0.1] }, caveiras: { name: 'Festa das Caveiras', f: [0.38, 0.1] },
  damasco: { name: 'Aço Damasco', f: [0.3, 1, 0.35] }, ouro: { name: 'Ouro Lavrado', f: [0.26, 1, 0.5] }, carbono: { name: 'Fibra de Carbono', f: [0.32, 0.35], lados: 1 }, circuito: { name: 'Circuito', f: [0.42, 0.25, 0.6], glow: 0.8 },
  duna: { name: 'Camuflagem Duna', f: [0.78, 0, 0] }, digital: { name: 'Camuflagem Digital', f: [0.78, 0, 0] },
};
/** Só saem da Forja: não aparecem no inventário nem nos bots */
export const FORJADAS = { forja1: { name: 'Forja I', f: [0.3, 0.6], glow: 1.1 }, forja2: { name: 'Forja II', f: [0.26, 0.7], glow: 1.5 }, forja3: { name: 'Forja III', f: [0.22, 0.8], glow: 2 } };
export const KNIVES = { tatica: { name: 'Tática' }, garra: { name: 'Karambit' }, asa: { name: 'Butterfly' }, baioneta: { name: 'Baioneta M9' }, cacadora: { name: 'Bowie' } };
export const GLOVES = LUVAS;

const tx = {};
function art(id) { const c = document.createElement('canvas'); c.width = W; c.height = H; ART[id](c.getContext('2d')); return c; }
/** Um quadrado da pintura, já pequeno: serve para a amostra redonda do inventário sem desenhar a tela inteira */
export function amostra(id, x, lado, [a, b, t] = [620, 200, 620]) { x.save(); x.scale(lado / t, lado / t); x.translate(-a, -b); ART[id](x); x.restore(); }
const tons = {};
/** Cor média da pintura: de longe, é só o que se vê dela */
export function tomDaSkin(id) {
  if (tons[id]) return tons[id]; const c = document.createElement('canvas'), n = 16; c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(skinTexture(id).image, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, t = new THREE.Color(0, 0, 0), k = new THREE.Color(); for (let i = 0; i < d.length; i += 4) t.add(k.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace)); return (tons[id] = t.multiplyScalar(1 / (n * n)));
}
export function skinTexture(id) {
  if (tx[id]) return tx[id];
  const t = new THREE.CanvasTexture(art(id));
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8;
  return (tx[id] = t);
}
// O que o jogador escolheu fica salvo no navegador
export const inv = {
  get all() { return store.get('rodada.inventario', { knife: 'tatica', glove: 'padrao' }); },
  skin(id) { const s = this.all[id]; return SKINS[s] ? s : 'original'; },
  get knife() { return KNIVES[this.all.knife] ? this.all.knife : 'tatica'; },
  get glove() { return GLOVES[this.all.glove] ? this.all.glove : 'padrao'; },
  get vitrine() { const v = this.all.vitrine; return v === 'faca' || WEAPONS[v] ? v : 'falcao'; },
  set(k, v) { store.set('rodada.inventario', { ...this.all, [k]: v }); },
};
