import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Two build targets:
//  - default:   ordinary static site in dist/ (served by `npm run preview`, Tauri, or any local web server)
//  - portable:  one self-contained HTML file in dist-portable/ that opens by double-click (file://), fully offline
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'portable' ? [viteSingleFile()] : [])],
  define: { __PORTABLE__: JSON.stringify(mode === 'portable'), __APP_VERSION__: JSON.stringify('0.1.0') },
  build: {
    outDir: mode === 'portable' ? 'dist-portable' : 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: mode === 'portable' ? 100_000_000 : 4096,
  },
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30000 },
}));
