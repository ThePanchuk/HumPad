import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `--mode artifact`: ein einziges JS-Bundle (ohne nachgeladene Teile) für das
// Handy-Artefakt, siehe scripts/build-artifact.mjs.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: { port: 3050, strictPort: true },
  build:
    mode === 'artifact'
      ? { outDir: 'dist-artifact', chunkSizeWarningLimit: 1500, rolldownOptions: { output: { codeSplitting: false } } }
      : { chunkSizeWarningLimit: 1500 },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
}));
