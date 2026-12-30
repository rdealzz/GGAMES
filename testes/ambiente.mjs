// O bastante de navegador para as regras do jogo rodarem no Node, sem tela: arquivo de malha vira texto e canvas não desenha
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
const arquivo = /\?url$|\.(bin|glb|png|jpg|ktx2|css|woff2)$/;
registerHooks({ load(url, ctx, segue) {
  if (arquivo.test(url)) return { format: 'module', source: `export default ${JSON.stringify(url)}`, shortCircuit: true };
  if (url.endsWith('.json')) return { format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true };
  const r = segue(url, ctx); if (url.includes('/src/') && r.source) { const s = r.source.toString(); if (s.includes('import.meta.glob')) r.source = s.replaceAll('import.meta.glob', '(() => ({}))'); } return r; // import.meta.glob só existe no Vite
} });
globalThis.document ??= { createElement: () => ({ style: {}, getContext: () => new Proxy({}, { get: () => () => ({ width: 0, addColorStop() {} }), set: () => true }) }) };
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
