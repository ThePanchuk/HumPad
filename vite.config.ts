import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `--mode artifact`: ein einziges JS-Bundle (ohne nachgeladene Teile) für das
// Handy-Artefakt, siehe scripts/build-artifact.mjs.
// Der Web-Build läuft auf thepanchuk.com unter /humpad/ (Unterprojekt der Portfolio-Seite);
// Dev-Server und Artefakt bleiben beim Wurzelpfad.
// `--mode desktop`: Build für die Electron-Hülle in desktop/app (relative Pfade, siehe desktop/main.cjs).
// `--mode itch`: Browser-Version für itch.io nach dist-itch/ (relative Pfade, siehe scripts/build-itch.mjs).
export default defineConfig(({ command, mode, isPreview }) => ({
  plugins: [react()],
  base: mode === 'desktop' || mode === 'itch' ? './' : (command === 'build' || isPreview) && mode !== 'artifact' ? '/humpad/' : '/',
  server: { port: 3050, strictPort: true },
  build:
    mode === 'artifact'
      ? { outDir: 'dist-artifact', chunkSizeWarningLimit: 1500, rolldownOptions: { output: { codeSplitting: false } } }
      : mode === 'desktop'
        ? { outDir: 'desktop/app', emptyOutDir: true, chunkSizeWarningLimit: 1500 }
        : mode === 'itch'
          ? { outDir: 'dist-itch', emptyOutDir: true, chunkSizeWarningLimit: 1500 }
          : { chunkSizeWarningLimit: 1500 },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
}));
