import { defineConfig } from 'vite';
import path from 'path';
import { builtinModules } from 'module';
import fs from 'fs';

/**
 * Optional Gemini API key baked into the build so fresh installs work without setup.
 * Source: ANSWERIFY_GEMINI_KEY env var, or the first line of embedded-api-key.txt.
 * Note: anything shipped inside the app can be extracted from the installer.
 */
function readEmbeddedKey(): string {
  if (process.env.ANSWERIFY_GEMINI_KEY) {
    return process.env.ANSWERIFY_GEMINI_KEY.trim();
  }
  const keyFile = path.resolve(__dirname, 'embedded-api-key.txt');
  if (fs.existsSync(keyFile)) {
    return fs.readFileSync(keyFile, 'utf8').split(/\r?\n/)[0].trim();
  }
  return '';
}

export default defineConfig({
  define: {
    __EMBEDDED_GEMINI_KEY__: JSON.stringify(readEmbeddedKey()),
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
      '@main': path.resolve(__dirname, 'src/main'),
    },
  },
  build: {
    target: 'node22',
    outDir: 'dist/main',
    emptyOutDir: true,
    lib: {
      entry: path.resolve(__dirname, 'src/main/index.ts'),
      formats: ['cjs'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      external: [
        'electron',
        '@google/genai',
        ...builtinModules,
        ...builtinModules.map((m) => `node:${m}`),
      ],
    },
    sourcemap: true,
  },
});
