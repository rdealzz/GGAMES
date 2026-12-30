import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` separa os arquivos: na internet o menu abre na hora, cada jogo baixa só o que usa e o navegador guarda tudo para a próxima vez.
// `npm run arquivo` embute tudo num único index.html, para abrir com dois cliques, sem internet.
export default defineConfig(({ mode }) => (mode === 'arquivo' ? { base: './', plugins: [viteSingleFile()], build: { outDir: 'dist-arquivo' } } : { base: './' }));
