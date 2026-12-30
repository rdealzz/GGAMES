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
    this.jogando = () => false; // o jogo diz quando está em partida
    this.ctrlLivre = false; // em tela cheia o navegador entrega o Ctrl para o jogo
    this.soltei = false;
    this.toque = matchMedia('(pointer: coarse)').matches; // o que a pessoa está usando agora: dedo ou mouse
    const o = { signal };
    addEventListener('pointerdown', (e) => { this.toque = e.pointerType === 'touch' || (e.pointerType === 'pen' && this.toque); }, { signal, capture: true });
    addEventListener('keydown', (e) => {
      if (e.target.matches?.('input, select, textarea')) return;
      const botao = e.target.matches?.('button, a');
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) {
        // Botões focados continuam funcionando com Espaço e Tab.
        if (!botao) e.preventDefault();
      } else if (this.jogando() && !(botao && e.code === 'Enter') && !/^(F5|F11|F12|Escape)$/.test(e.code)) e.preventDefault(); // Ctrl + R, D, S, 1… não podem recarregar nem trocar de aba no meio da partida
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
    for (const t of ['mousedown', 'mouseup', 'auxclick']) addEventListener(t, (e) => { if (e.button > 2) e.preventDefault(); }, { signal, capture: true }); // botões laterais do mouse são "voltar" e "avançar" no navegador
    addEventListener('mousemove', (e) => {
      if (this.locked || this.freeLook) { this.dx += e.movementX; this.dy += e.movementY; }
    }, o);
    el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { signal, passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      if (this.locked) this.freeLook = false;
      const meu = this.soltei && !this.locked; this.soltei = false;
      if (meu) return; // quem soltou o mouse foi o jogo (loja, pausa): não é para pausar
      if (!this.locked && performance.now() < (this.trocaTela || 0) && this.jogando()) { this.lock(); return; } // entrar em tela cheia pode soltar o mouse
      this.onLockChange?.(this.locked);
    }, o);
  }
  async lock() {
    if (this.toque) return; // no toque não há mouse para prender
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
    if (document.pointerLockElement) { this.soltei = true; document.exitPointerLock(); }
  }
  down() { for (let i = 0; i < arguments.length; i++) if (this.keys.has(arguments[i])) return true; return false; } // chamadas dezenas de vezes por quadro: sem lista nem função nova a cada vez
  pressed() { for (let i = 0; i < arguments.length; i++) if (this.hits.has(arguments[i])) return true; return false; }
  endFrame() { this.hits.clear(); this.dx = this.dy = this.wheel = 0; }
}
