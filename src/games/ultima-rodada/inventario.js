import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { damp } from '../../shared/util.js';
import { GLOVES, KNIVES, SKINS, art, inv } from './skins.js';
import { TILT, buildGun, buildView } from './models.js';
import { WEAPONS } from './weapons.js';

const SLOTS = [['faca', 'Faca'], ['vento', 'Vento 9'], ['trovao', 'Trovão 50'], ['brisa', 'Brisa'], ['falcao', 'Falcão'], ['marreta', 'Marreta'], ['arpao', 'Arpão'], ['luvas', 'Luvas']];
const thumbs = {};
function thumb(id) {
  if (thumbs[id]) return thumbs[id];
  const c = document.createElement('canvas'); c.width = 200; c.height = 112;
  const x = c.getContext('2d');
  if (id === 'original') { const g = x.createLinearGradient(0, 0, 200, 112); g.addColorStop(0, '#6d7176'); g.addColorStop(1, '#2c2f33'); x.fillStyle = g; x.fillRect(0, 0, 200, 112); } else x.drawImage(art(id), 420, 180, 1100, 616, 0, 0, 200, 112);
  return (thumbs[id] = c.toDataURL('image/jpeg', 0.85));
}

// Vitrine: a peça gira devagar e dá para virar arrastando
export class Inventario {
  constructor(renderer) {
    const sc = (this.scene = new THREE.Scene());
    const bg = document.createElement('canvas'); bg.width = 512; bg.height = 256;
    const x = bg.getContext('2d'), gr = x.createRadialGradient(300, 90, 10, 300, 110, 330); gr.addColorStop(0, '#6d6478'); gr.addColorStop(0.5, '#3a3444'); gr.addColorStop(1, '#1d1a22'); x.fillStyle = gr; x.fillRect(0, 0, 512, 256);
    sc.background = new THREE.CanvasTexture(bg); sc.background.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.03); sc.environment = this.env.texture; sc.environmentIntensity = 0.75; pm.dispose();
    const key = new THREE.DirectionalLight(0xfff1dd, 3.2), rim = new THREE.DirectionalLight(0x7fd8ff, 2.2), rose = new THREE.DirectionalLight(0xff7a4a, 1.4);
    key.position.set(1.5, 2.5, 3); rim.position.set(-3, 1.5, -2); rose.position.set(3, -1, -1.5); sc.add(key, rim, rose);
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.01, 20);
    this.holder = new THREE.Group(); sc.add(this.holder);
    this.slot = 'marreta'; this.ry = 0.5; this.rx = 0.12; this.vy = 0; this.zoom = 1; this.idle = 9;
  }
  rebuild() {
    this.holder.clear();
    let o;
    if (this.slot === 'luvas') { o = buildView('vento', { skin: inv.skin('vento') }); o.position.set(-0.01, 0.06, -0.12); this.size = 0.34; }
    else {
      const knife = this.slot === 'faca';
      o = buildGun(this.slot, false, { skin: inv.skin(this.slot), knife: inv.knife });
      const b = o.userData.box, c = b.getCenter(new THREE.Vector3());
      o.position.copy(c).negate();
      if (knife) { const g = new THREE.Group(); g.add(o); g.rotation.x = -TILT + Math.PI / 2 - 0.6; o = g; }
      this.size = Math.max(b.max.z - b.min.z, (b.max.y - b.min.y) * (knife ? 1.35 : 1.7));
    }
    this.holder.add(o);
    this.pop = 1;
  }
  html() {
    const isKnife = this.slot === 'faca', glove = this.slot === 'luvas', cur = glove ? inv.glove : inv.skin(this.slot);
    const chips = glove ? Object.entries(GLOVES).map(([k, g]) => `<button data-skin="${k}" aria-pressed="${k === cur}"><i style="background:linear-gradient(135deg,${g.c[0]} 55%,${g.c[1]} 55%)"></i>${g.name}</button>`) : Object.entries(SKINS).map(([k, s]) => `<button data-skin="${k}" aria-pressed="${k === cur}"><i style="background-image:url(${thumb(k)})"></i>${s.name}</button>`);
    return `<div class="u-inv"><nav><h2>Inventário</h2>${SLOTS.map(([k, n]) => `<button data-slot="${k}" aria-pressed="${k === this.slot}">${n}</button>`).join('')}<button class="primary" data-close>Pronto</button></nav>
      <div class="u-drag" title="Arraste para girar"></div>
      <section><h3>${glove ? 'Luvas' : isKnife ? 'Faca ' + KNIVES[inv.knife].name : WEAPONS[this.slot].name}<span>${(glove ? GLOVES : SKINS)[cur].name}</span></h3>
      ${isKnife ? `<div class="u-models">${Object.entries(KNIVES).map(([k, n]) => `<button data-knife="${k}" aria-pressed="${k === inv.knife}">${n.name}</button>`).join('')}</div>` : ''}
      <div class="u-skins">${chips.join('')}</div></section></div>`;
  }
  open(el, on, close) {
    const draw = () => {
      const top = el.querySelector('.u-skins')?.scrollLeft || 0;
      el.innerHTML = this.html(); el.hidden = false;
      el.querySelector('.u-skins').scrollLeft = top;
      for (const b of el.querySelectorAll('[data-slot]')) on(b, 'click', () => { this.slot = b.dataset.slot; this.ry = 0.5; this.idle = 9; this.t = 0; this.rebuild(); draw(); el.querySelector(`[data-slot=${this.slot}]`).focus(); });
      for (const b of el.querySelectorAll('[data-skin]')) on(b, 'click', () => { inv.set(this.slot === 'luvas' ? 'glove' : this.slot, b.dataset.skin); this.rebuild(); draw(); el.querySelector(`[data-skin=${b.dataset.skin}]`).focus({ preventScroll: true }); });
      for (const b of el.querySelectorAll('[data-knife]')) on(b, 'click', () => { inv.set('knife', b.dataset.knife); this.rebuild(); draw(); el.querySelector(`[data-knife=${b.dataset.knife}]`).focus(); });
      on(el.querySelector('[data-close]'), 'click', close);
      const d = el.querySelector('.u-drag');
      on(d, 'pointerdown', (e) => { d.setPointerCapture(e.pointerId); this.drag = true; });
      on(d, 'pointerup', () => { this.drag = false; });
      on(d, 'pointermove', (e) => { if (!this.drag) return; this.ry += e.movementX * 0.009; this.rx = Math.max(-1.2, Math.min(1.2, this.rx + e.movementY * 0.007)); this.idle = 0; });
      on(d, 'wheel', (e) => { this.zoom = Math.max(0.55, Math.min(1.5, this.zoom + Math.sign(e.deltaY) * 0.08)); e.preventDefault(); });
    };
    this.rebuild(); draw();
  }
  update(dt, w, h) {
    this.idle += dt;
    this.t = (this.t || 0) + dt;
    if (!this.drag && this.idle > 3) { this.ry = damp(this.ry, 0.45 + Math.sin(this.t * 0.6) * 0.5, 1.5, dt); this.rx = damp(this.rx, 0.12, 2, dt); }
    this.pop = damp(this.pop, 0, 8, dt);
    this.holder.rotation.set(this.rx, this.slot === 'luvas' ? 0.5 + Math.sin(this.ry) * 0.6 : this.ry + Math.PI / 2 - 0.3 + this.pop * 0.9, 0, 'XYZ');
    this.cam.aspect = w / h;
    // Abre espaço para a lista à esquerda e as pinturas embaixo
    const wide = w > 760, d = this.size * this.zoom * (wide ? Math.max(1.25, 3.4 / this.cam.aspect) : 4.4 / Math.max(0.6, this.cam.aspect));
    this.cam.setViewOffset(w, h, wide ? -w * 0.09 : 0, h * (wide ? 0.13 : 0.1), w, h);
    this.cam.position.set(0, 0, d * 1.55);
    this.cam.updateProjectionMatrix();
  }
  dispose() { this.env.dispose(); }
}
