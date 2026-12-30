import * as THREE from 'three';
import { LEVE } from '../../../shared/leve.js';
import { GUN_INFO } from '../medidas.js';
import { buildView, maos } from '../models.js';
import { Arma } from './arma.js';
import { Bracos } from './bracos.js';
import { Camadas } from './camadas.js';
import { Controle } from './controle.js';
import { Desenho } from './desenho.js';
import { Estado, minha } from './estado.js';
import { GiroDaFaca } from './faca.js';
import { Lente } from './lente.js';
import { Luz } from './luz.js';
import { perfil } from './perfis.js';
import { Postura } from './postura.js';

const BOCA = new THREE.Vector3(), SEM_CLARAO = Infinity;

// A arma em primeira pessoa. É a única coisa desta pasta que o jogo conhece: recebe o que acontece (tiro, pouso, troca) e
// a cada quadro passa o estado de um em um:
//   Estado → Controle (gesto e peças) + Camadas (movimento procedural) → Postura → Arma → Faca → Bracos;  Lente e Luz à parte
export class ViewModel {
  /** constroi(id, look) e veste() fazem a arma e as mãos; os testes passam versões sem malha */
  constructor({ constroi = buildView, veste = maos } = {}) {
    this.veste = veste; this.scene = new THREE.Scene(); this.estado = new Estado(); this.controle = new Controle(); this.camadas = new Camadas(); this.lente = new Lente(); this.arma = new Arma(constroi); this.postura = new Postura(this.arma.raiz); this.giro = new GiroDaFaca(); this.bracos = new Bracos();
    this.scene.add(this.arma.raiz); this.luz = new Luz(this.scene); this.desenho = new Desenho({ cena: this.scene, lente: this.lente, arma: this.arma, bracos: this.bracos, luz: this.luz });
    this.molas = { x: 0, y: 0, tranco: 0 }; this.sente = (queda, torce) => { this.camadas.uma.queda.empurra(queda); this.camadas.uma.recuo.empurra(torce); };
  }
  // ── Preparo
  /** Monta tudo antes da partida para não travar na primeira troca */
  prepare() {
    this.vesteMaos(); this.arma.vistas = {}; for (const id of Object.keys(GUN_INFO)) this.get(id, minha(id));
    this.bracos.maos.afinada = null; if (LEVE.on) for (const v of Object.values(this.arma.vistas)) this.desenho.afina(v, true);
  }
  vesteMaos() { this.bracos.veste(this.veste(), this.scene); }
  /** Deixa pronta uma arma com a pintura `look` */
  get(id, look) { return this.arma.pega(id, look); }
  use(mapa) { this.luz.usa(mapa); }
  proporcao(a) { this.lente.proporcao(a); }

  // ── O que acontece com quem segura
  set(id, look) { if (!this.arma.poe(id, look)) return; this.bracos.segura(id, look.knife); this.equip(); }
  equip() { this.controle.saca(); }
  /** Facada rápida: a faca aparece já no golpe, sem ser sacada */
  facada(look) { this.set('faca', look); this.controle.pronta(); }
  inspect() { this.controle.inspeciona(); }
  fire(w, forte) {
    if (w.melee) { this.controle.golpeia(forte); return; }
    this.controle.dispara(); this.camadas.uma.atraso.empurra(this.camadas.uma.recuo.dispara(w.kick, this.impulsos.tiro)); this.arma.dispara(w.mudo);
  }
  /** v: a força do pouso (Fighter.landed) */
  land(v) { const p = this.impulsos.pouso; this.sente(-Math.min(p.maxQueda, v * p.queda), (Math.random() < 0.5 ? -1 : 1) * Math.min(p.maxTorce, v * p.torce)); }
  jump() { this.camadas.uma.queda.empurra(this.impulsos.pulo); }
  get impulsos() { return (this.perfil || perfil('faca', 'knife')).impulsos; } // antes do primeiro quadro ainda não há arma na mão

  // ── Quadro a quadro
  /** f: de quem são os olhos. dx, dy: o mouse. A câmera do jogo só interessa à luz */
  update(dt, f, dx, dy, camera, bateSol) {
    const { controle: C, camadas: K, arma, luz } = this, E = this.estado.le(f, dt, dx, dy); this.set(E.id, E.look);
    const p = (this.perfil = perfil(E.id, E.classe)); K.liga(p); K.passo(dt, E); C.passo(dt, E, p, this.sente);
    this.postura.poe(p, K, C.desvio, E.mira); this.lente.ajusta(p, E.mira); arma.mexe(C, p, E.faca); this.giro.passo(dt, arma.pecas, E.faca, arma.knife, C.saque, C.olhar);
    const m = this.molas; m.x = K.uma.atraso.X.x; m.y = K.uma.atraso.Y.x; m.tranco = K.uma.recuo.Z.x; this.bracos.passo(dt, E, C, arma, p, this.giro.abre, m); this.bracos.mostra(this.visivel, E.faca);
    luz.passo(dt, camera, bateSol, BOCA.set(0, 0.06, E.info.muzzle - 0.05).add(arma.raiz.position), E.faca ? SEM_CLARAO : C.tiro, arma.brilho);
  }
  get visivel() { return this.arma.raiz.visible; }
  set visivel(v) { this.arma.raiz.visible = v; this.bracos.mostra(v, this.estado.faca); }
  get olhando() { return this.controle.olhando; }

  // ── Desenho
  get cam() { return this.lente.cam; }
  get views() { return this.arma.vistas; }
  get flashMat() { return this.arma.clarao.material; }
  get sunDir() { return this.luz.direcao; }
  aquece(r) { this.desenho.aquece(r); }
  comTudo(faz) { return this.desenho.comTudo(faz); }
  leve(sim) { this.desenho.leve(sim); }
  filtro(r, nivel) { this.desenho.filtro(r, nivel); }
  marca(r) { this.desenho.marca(r); }
  render(r) { this.desenho.render(r); }
  /** capricha: sombra da arma refeita todo quadro. vez: nos níveis baixos, se este quadro já fez a sombra do mapa */
  sombra(capricha, vez) { this.desenho.capricha = capricha; this.desenho.vezSombra = vez; }
}
