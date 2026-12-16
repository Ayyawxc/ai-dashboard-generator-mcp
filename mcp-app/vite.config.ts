import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
const INPUT = process.env.INPUT;
if (!INPUT) throw new Error('INPUT environment variable is not set');
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { outDir: 'dist', emptyOutDir: true, cssCodeSplit: false, assetsInlineLimit: 10000000,
    rollupOptions: { input: INPUT } }
});
