// Medidor de desempenho, aberto com F3 durante a partida. Fechado, custa uma comparação por quadro.
// Média de quadros por segundo esconde engasgo: por isso mostra também o p95 e o p99, o tempo dos quadros mais lentos.
const N = 240, L = 240, A = 56;
const pct = (v, k) => v[Math.min(v.length - 1, Math.floor(v.length * k))];

export class Perfil {
  constructor(shell) {
    this.shell = shell; this.aberto = false; this.quadros = new Float32Array(N); this.n = 0; this.partes = new Map(); this.t = 0; this.ordem = new Float32Array(N);
    const el = (this.el = document.createElement('div')); el.className = 'perfil'; el.hidden = true;
    this.txt = document.createElement('pre'); this.tela = document.createElement('canvas'); this.tela.width = L; this.tela.height = A; el.append(this.txt, this.tela); shell.el.append(el);
    addEventListener('keydown', (e) => { if (e.code !== 'F3') return; e.preventDefault(); if (!e.repeat) this.abre(!this.aberto); }, { signal: shell.abort.signal });
  }
  abre(sim) {
    this.aberto = sim; this.el.hidden = !sim; this.n = this.t = 0; this.partes.clear();
    this.shell.renderer.info.autoReset = !sim; // o quadro tem vários desenhos (sombra, cena, arma, acabamento): soma todos
  }
  /** Começo do quadro. `raw` é o tempo desde o quadro anterior, em segundos */
  comeca(raw) {
    if (!this.aberto) return;
    this.quadros[this.n++ % N] = raw * 1000; this.shell.renderer.info.reset(); this.atual = null; this.desde = performance.now();
    if ((this.t += raw) > 0.25) { this.t = 0; this.mostra(); }
  }
  /** Daqui até a próxima chamada, o tempo é da parte `nome`; sem nome, fecha a última */
  parte(nome) {
    if (!this.aberto) return;
    const t = performance.now(); if (this.atual) { const p = this.partes.get(this.atual) || { soma: 0 }; p.soma += (t - this.desde - p.soma) * 0.06; this.partes.set(this.atual, p); }
    this.atual = nome; this.desde = t;
    if (!nome) { const r = this.shell.renderer.info.render; this.chamadas = r.calls; this.tri = r.triangles; }
  }
  resumo() {
    const q = Math.min(this.n, N), v = this.ordem.subarray(0, q); v.set(this.quadros.subarray(0, q)); v.sort();
    return { p50: pct(v, 0.5), p95: pct(v, 0.95), p99: pct(v, 0.99), chamadas: this.chamadas, triangulos: this.tri, placa: this.shell.relogio.ms, partes: Object.fromEntries([...this.partes].map(([k, p]) => [k, p.soma])), memoria: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0 };
  }
  mostra() {
    if (this.n < 2) return; const r = this.resumo(), f = (x) => x.toFixed(1).padStart(5), i = this.shell.renderer.info.memory;
    this.txt.textContent = `quadro  p50 ${f(r.p50)}   p95 ${f(r.p95)}   p99 ${f(r.p99)} ms\nplaca  ${r.placa ? f(r.placa) + ' ms' : 'sem medida'}   nível ${this.shell.degrau}\n${Object.entries(r.partes).map(([k, v]) => `${k.padEnd(16)}${f(v)} ms`).join('\n')}\n${r.chamadas} desenhos   ${(r.triangulos / 1e6).toFixed(2)} M triângulos\n${i.geometries} malhas   ${i.textures} texturas${r.memoria ? `   ${r.memoria.toFixed(0)} MB` : ''}`;
    // Gráfico: cada coluna é um quadro; a linha é o prazo do alvo escolhido em Ajustes
    const x = this.tela.getContext('2d'), meta = 1000 / this.shell.alvo, k = A / (meta * 3), q = Math.min(this.n, N); x.clearRect(0, 0, L, A);
    for (let c = 0; c < q; c++) { const ms = this.quadros[(this.n - q + c) % N]; x.fillStyle = ms > meta * 1.9 ? '#ff5a3c' : ms > meta * 1.17 ? '#ffc24a' : '#57d38c'; x.fillRect(c, A - Math.min(A, ms * k), 1, A); }
    x.fillStyle = '#ffffff88'; x.fillRect(0, A - meta * k, L, 1);
  }
}
