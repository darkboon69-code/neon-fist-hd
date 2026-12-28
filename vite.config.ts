import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Vite は <link rel="icon"> をインライン化しないため、%ICON% を data URI に置き換える */
function inlineIcon(): Plugin {
  return {
    name: 'inline-icon',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const png = readFileSync(new URL('./src/assets/icon.png', import.meta.url)).toString('base64');
        return html.replaceAll('%ICON%', `data:image/png;base64,${png}`);
      },
    },
  };
}

export default defineConfig({
  root: 'src',
  base: './',
  plugins: [inlineIcon(), viteSingleFile()],
  build: { outDir: '../dist', emptyOutDir: true, target: ['es2020', 'safari15'] },
});
