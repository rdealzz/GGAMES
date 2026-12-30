// O que roda dentro da página para tools/medir.mjs. `noNavegador` vai inteira para lá: não pode usar nada de fora dela.
export const CASOS = {
  porto: { nome: 'Mata-mata no Porto', mapa: 'porto', modo: 'mata' },
  vila: { nome: 'Mata-mata na Vila', mapa: 'vila', modo: 'mata' },
  estacao: { nome: 'Mata-mata na Estação', mapa: 'estacao', modo: 'mata' },
  zumbis: { nome: 'Zumbis, 24 vivos', mapa: 'quarentena', modo: 'zumbis' },
};

export function noNavegador({ qualidade, mapa, modo }) {
  const poe = (k, v) => localStorage.setItem('ggames:' + k, JSON.stringify(v));
  poe('quality', qualidade); poe('cheia', false); poe('rodada.modo', modo); if (modo !== 'zumbis') poe('rodada.mapa', mapa);
  // Sorteio com semente: as duas versões veem a mesma partida
  const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const semente = (s) => { Math.random = rng(s); }; semente(7);

  // ── Conta o que vai para a placa ──
  const G = WebGL2RenderingContext.prototype, C = { fase: 'telas' }, soma = (tri) => { C[C.fase] = (C[C.fase] || 0) + 1; C[C.fase + '_tri'] = (C[C.fase + '_tri'] || 0) + tri; }, tri = (m, c) => (m === 4 ? c / 3 : m === 5 || m === 6 ? c - 2 : 0);
  const troca = (k, f, de = G) => { const v = de[k]; de[k] = function (...a) { f.call(this, a); if (C.seco && k.startsWith('draw')) return; return v.apply(this, a); }; };
  troca('drawElements', (a) => soma(tri(a[0], a[1]))); troca('drawArrays', (a) => soma(tri(a[0], a[2]))); troca('drawElementsInstanced', (a) => soma(tri(a[0], a[1]) * a[4])); troca('drawArraysInstanced', (a) => soma(tri(a[0], a[2]) * a[3])); troca('drawRangeElements', (a) => soma(tri(a[0], a[3])));
  { // vários pedaços num pedido só: conta como um desenho, com os triângulos de todos
    const x = G.getExtension; G.getExtension = function (n) { const e = x.call(this, n); if (n === 'WEBGL_multi_draw' && e && !e.contado) { e.contado = true; const v = e.multiDrawElementsWEBGL; e.multiDrawElementsWEBGL = function (...a) { let t = 0; for (let i = 0; i < a[6]; i++) t += a[1][a[2] + i]; soma(tri(a[0], t)); if (!C.seco) v.apply(this, a); }; } return e; };
  }
  const M = (window.__M_ = { tex: new Map(), buf: new Map(), rb: new Map() }), preso = { 0x0de1: null, 0x8513: null, 0x806f: null, 0x8c1a: null, 0x8892: null, 0x8893: null, rb: null }; let unidade = 0; const texU = {};
  const BPP = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x8229: 1, 0x822b: 2, 0x822d: 2, 0x822f: 4, 0x8cac: 4, 0x81a6: 4, 0x81a5: 2, 0x88f0: 4, 0x8c3a: 4, 0x8d62: 2, 0x1908: 4, 0x1907: 4, 0x1903: 1, 0x8051: 4, 0x8e8c: 1, 0x8e8d: 1, 0x8e8e: 1, 0x8e8f: 1, 0x9278: 1, 0x93b0: 1, 0x83f3: 1, 0x83f1: 0.5, 0x8230: 8, 0x822e: 4 };
  troca('activeTexture', (a) => { unidade = a[0]; }); troca('bindTexture', (a) => { texU[unidade + ':' + a[0]] = a[1]; });
  const alvo = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t), pega = (t) => texU[unidade + ':' + alvo(t)], anota = (t, n, v) => { const x = pega(t); if (x) { const m = M.tex.get(x) || {}; m[n] = v; M.tex.set(x, m); } };
  troca('texStorage2D', ([t, l, f, w, h]) => { let s = 0; for (let i = 0; i < l; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i); anota(t, 'st', s * (BPP[f] || 4) * (t === 0x8513 ? 6 : 1)); const m = M.tex.get(pega(t)); if (m) Object.defineProperty(m, 'nota', { value: `${w}x${h} 0x${f.toString(16)} mips${l}`, configurable: true }); });
  troca('texStorage3D', ([t, l, f, w, h, d]) => { let s = 0; for (let i = 0; i < l; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i) * (t === 0x806f ? Math.max(1, d >> i) : d); anota(t, 'st', s * (BPP[f] || 4)); });
  troca('texImage2D', (a) => { const [t, l, f] = a, fonte = a.length > 6 ? null : a[5], w = fonte ? fonte.width || fonte.videoWidth : a[3], h = fonte ? fonte.height || fonte.videoHeight : a[4]; anota(t, 'i' + t + l, w * h * (BPP[f] || 4)); });
  troca('generateMipmap', ([t]) => { const x = pega(t), m = x && M.tex.get(x); if (m && !m.st) m.mip = Object.entries(m).filter(([k]) => /^i/.test(k) && k.endsWith('0')).reduce((s, [, v]) => s + v / 3, 0); });
  troca('deleteTexture', (a) => M.tex.delete(a[0]));
  troca('bindBuffer', (a) => { preso[a[0]] = a[1]; }); troca('bufferData', (a) => { const b = preso[a[0]]; if (b) M.buf.set(b, typeof a[1] === 'number' ? a[1] : a[1]?.byteLength || 0); }); troca('deleteBuffer', (a) => M.buf.delete(a[0]));
  troca('bindRenderbuffer', (a) => { preso.rb = a[1]; }); troca('renderbufferStorage', (a) => preso.rb && M.rb.set(preso.rb, a[2] * a[3] * (BPP[a[1]] || 4))); troca('renderbufferStorageMultisample', (a) => preso.rb && M.rb.set(preso.rb, a[1] * a[3] * a[4] * (BPP[a[2]] || 4))); troca('deleteRenderbuffer', (a) => M.rb.delete(a[0]));

  const quadros = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); requestAnimationFrame(f); }), espera = (ms) => new Promise((ok) => setTimeout(ok, ms)), media = (l) => l.reduce((a, b) => a + b, 0) / l.length, heap = () => performance.memory.usedJSHeapSize;
  /** Menor de várias medidas: é a que sofreu menos interferência do resto da máquina */
  const crono = (n, faz, vezes = 7) => { let m = 1e9; for (let k = 0; k < vezes; k++) { const t = performance.now(); faz(); m = Math.min(m, performance.now() - t); } return m / n; };

  window.__medir = async () => {
    const g = window.__game, out = {}, t0 = performance.now(); semente(11); await g.newGame(); out.partida_s = (performance.now() - t0) / 1000;
    const { shell, map, camera } = g, R = shell.renderer; g.toggleBuy(false); await espera(300);
        out.tex_mb = ([...M.tex.values()].reduce((s, m) => s + Object.values(m).reduce((a, b) => a + b, 0), 0) + [...M.rb.values()].reduce((a, b) => a + b, 0)) / 1048576; out.buf_mb = [...M.buf.values()].reduce((a, b) => a + b, 0) / 1048576;
    R.setPixelRatio(1); R.setSize(160, 90, false); shell.post.samples = 0; shell.post.resize(160, 90); shell.resize = shell.applyLevel = () => {}; shell.govern = () => {}; await quadros(4);
    C.seco = true; // daqui em diante os pedidos são contados, mas não desenhados: o que se mede é o processador, sem a placa no caminho
    gc(); await espera(50); gc(); out.heap_mb = heap() / 1048576;

    // ── Regras, sem desenhar ──
    const V = camera.position.constructor, r = rng(5), livre = () => map.point(map.open[Math.floor(r() * map.open.length)]), raios = Array.from({ length: 4096 }, () => { const o = livre(); o.y = 0.3 + r() * 1.5; const a = r() * 6.283, p = (r() - 0.5) * 0.7; return [o, new V(-Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p))]; });
    window.__cego = true; let x = 0; out.ray_ns = crono(raios.length * 8, () => { for (let k = 0; k < 8; k++) for (const [o, d] of raios) x += map.ray(o, d, 150).dist; }) * 1e6;
    out.overlaps_ns = crono(raios.length * 16, () => { for (let k = 0; k < 16; k++) for (const [o] of raios) x += map.overlaps(o, 0.34, 1.8) ? 1 : 0; }) * 1e6;
    const pares = Array.from({ length: 40 }, () => [livre(), livre()]); out.path_us = crono(pares.length, () => { for (const [a, b] of pares) x += map.path(a, b).length; }) * 1e3;
    { // partida só de regras, com os mesmos sorteios
      semente(21); let J; if (modo === 'zumbis') J = g.game; else { J = new g.Game(map, () => {}, 'normal', modo); J.begin(); J.player.safe = 1e9; }
      const antes = J.emit; if (modo === 'zumbis') { J.player.vidaMax = J.player.hp = 1e9; J.round = 7; J.pausa = 0; J.proxima(); J.faltam = 24; J.ritmo = 0.05; for (let i = 0; i < 128 * 14; i++) J.step(1 / 128); }
      for (let i = 0; i < 256; i++) J.step(1 / 128);
      const N = 768; const uma = () => { for (let i = 0; i < N; i++) { J.time = 200; J.step(1 / 128); } }; if (modo === 'zumbis') J.faltam = 0;
      semente(22); const l = []; for (let k = 0; k < 9; k++) { const t = performance.now(); uma(); l.push((performance.now() - t) / N); } out.passo_us = l.sort((a, b) => a - b)[4] * 1e3;
      gc(); const h = heap(); uma(); out.passo_lixo = Math.max(0, heap() - h) / N; J.emit = antes;
    }
    window.__cego = false;

    // ── Quadro inteiro ──
    const J = g.game, p = J.player; p.vidaMax = p.hp = 1e9; p.safe = 1e9; if (modo === 'zumbis') { for (const z of J.zumbis) z.hp = 1e9; }
    window.__dt = 1 / 60; semente(31);
    const poses = Array.from({ length: 16 }, () => ({ p: livre(), yaw: r() * 6.283, pitch: (r() - 0.5) * 0.25 })), elenco = J.fighters.filter((f) => f !== p), casas = elenco.map(() => livre()), passo = J.step; J.step = () => {}; J.time = 200;
    elenco.forEach((f, i) => { f.pos.copy(casas[i]); f.vel.set(0, 0, 0); f.yaw = r() * 6.283; });
    const S = R.shadowMap, fs = S.render, fr = R.render; let dentro = 0;
    S.render = function (...a) { const v = C.fase; C.fase = C.fase === 'sonda' ? 'sonda' : 'sombra'; fs.apply(this, a); C.fase = v; };
    R.render = function (c, cam) { const v = C.fase; if (!dentro) C.fase = cam === camera || cam === g.vm.cam ? 'cena' : c === g.scene ? 'sonda' : 'telas'; dentro++; fr.call(this, c, cam); dentro--; C.fase = v; };
    const zera = () => { for (const k of Object.keys(C)) if (k !== 'fase' && k !== 'seco') C[k] = 0; }, tot = {}; let nq = 0;
    for (const q of poses) { p.pos.copy(q.p); p.vel.set(0, 0, 0); p.yaw = q.yaw; p.pitch = q.pitch; await quadros(2); zera(); await quadros(4); nq += 4; for (const k of ['cena', 'sombra', 'sonda', 'telas']) { tot[k] = (tot[k] || 0) + (C[k] || 0); tot[k + '_tri'] = (tot[k + '_tri'] || 0) + (C[k + '_tri'] || 0); } }
    for (const k of ['cena', 'sombra', 'sonda']) { out[k] = tot[k] / nq; if (k !== 'sonda') out[k + '_tri'] = tot[k + '_tri'] / nq / 1000; }
    out.total = (tot.cena + tot.sombra + tot.sonda + tot.telas) / nq; out.total_tri = (tot.cena_tri + tot.sombra_tri + tot.sonda_tri + tot.telas_tri) / nq / 1000;

    // Tempo e lixo do quadro com a partida andando, sem tocar em nada
    J.step = passo; semente(41); p.pos.copy(poses[0].p); const cpu = [], lixo = []; const raf = window.requestAnimationFrame; let ult = 0;
    window.requestAnimationFrame = (f) => raf((t) => { const h = heap(), a = performance.now(); f(t); const b = performance.now(), d = heap() - h; if (/govern|frame/.test(f.toString())) { cpu.push(b - a); if (d >= 0) lixo.push(d); } });
    await quadros(30); cpu.length = lixo.length = 0; gc(); const l0 = performance.now(); while (cpu.length < 420 && performance.now() - l0 < 15000) { J.time = 200; if (cpu.length % 20 === 0) { p.yaw += 0.7; } await quadros(1); }
    window.requestAnimationFrame = raf; cpu.sort((a, b) => a - b); out.cpu_ms = cpu[cpu.length >> 1]; out.cpu_p95 = cpu[Math.floor(cpu.length * 0.95)]; out.lixo_kb = media(lixo) / 1024; out.quadros = cpu.length;
    out.x = x > 0; return out;
  };
}
