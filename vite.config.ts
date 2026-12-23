import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';

// One place for the version number: package.json. The update check compares it with the latest release tag.
const version = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

// Two build targets:
//  - default:   ordinary static site in dist/ (served by `npm run preview`, Tauri, or any local web server)
//  - portable:  one self-contained HTML file in dist-portable/ that opens by double-click (file://), fully offline
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'portable' ? [viteSingleFile()] : [])],
  define: { __PORTABLE__: JSON.stringify(mode === 'portable'), __APP_VERSION__: JSON.stringify(version) },
  build: {
    outDir: mode === 'portable' ? 'dist-portable' : 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: mode === 'portable' ? 100_000_000 : 4096,
  },
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30000 },
}));
