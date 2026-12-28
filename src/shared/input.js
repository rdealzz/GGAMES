// Teclado e mouse. `down` = segurando; `pressed` = apertou neste quadro.
export class Input {
  constructor(el, signal) {
    this.el = el;
    this.keys = new Set();
    this.hits = new Set();
    this.buttons = new Set();
    this.dx = this.dy = this.wheel = 0;
    this.locked = false;
    this.freeLook = false; // usado quando o navegador recusa prender o mouse
    this.onLockChange = null;
    const o = { signal };
    addEventListener('keydown', (e) => {
      if (e.target.matches?.('input, select')) return;
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) {
        // Botões focados continuam funcionando com Espaço e Tab.
        if (!e.target.matches?.('button, a')) e.preventDefault();
      }
      if (!e.repeat) this.hits.add(e.code);
      this.keys.add(e.code);
    }, o);
    addEventListener('keyup', (e) => this.keys.delete(e.code), o);
    addEventListener('blur', () => { this.keys.clear(); this.buttons.clear(); }, o);
    el.addEventListener('mousedown', (e) => {
      this.buttons.add(e.button);
      this.hits.add('Mouse' + e.button);
    }, o);
    addEventListener('mouseup', (e) => this.buttons.delete(e.button), o);
    el.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    addEventListener('mousemove', (e) => {
      if (this.locked || this.freeLook) { this.dx += e.movementX; this.dy += e.movementY; }
    }, o);
    el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { signal, passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      this.onLockChange?.(this.locked);
    }, o);
  }
  async lock() {
    if (!this.el.requestPointerLock) { this.freeLook = true; return; }
    try {
      await this.el.requestPointerLock();
      this.freeLook = false;
    } catch (e) {
      // SecurityError/NotSupported: página embutida sem permissão. Outros erros são passageiros
      // (ex.: clicar cedo demais depois do Esc): o próximo clique no jogo tenta de novo.
      this.freeLook = true;
    }
  }
  unlock() {
    this.freeLook = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  pressed(...codes) { return codes.some((c) => this.hits.has(c)); }
  endFrame() { this.hits.clear(); this.dx = this.dy = this.wheel = 0; }
}
