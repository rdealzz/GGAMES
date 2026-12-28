import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// O build gera um único index.html com tudo embutido: dá para abrir em qualquer lugar.
export default defineConfig({ base: './', plugins: [viteSingleFile()] });
