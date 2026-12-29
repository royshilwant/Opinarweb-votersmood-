import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://localhost:5001',
        changeOrigin: true
      }
    }
  },
  preview: {
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://localhost:5001',
        changeOrigin: true
      }
    }
  },
  build: {
    // Inline small assets (< 16 kB) as base64 data URIs to save CDN requests
    assetsInlineLimit: 16384,
    cssCodeSplit: false, // Emit a single index-[hash].css file
    rollupOptions: {
      output: {
        // Merge all JS modules into a single hashed bundle
        inlineDynamicImports: true,
        entryFileNames: 'assets/index-[hash].js',
        assetFileNames: (assetInfo) => {
          const names = assetInfo.names || (assetInfo.name ? [assetInfo.name] : []);
          if (names.some((n) => n === 'style.css')) {
            return 'assets/index-[hash][extname]';
          }
          return 'assets/[name]-[hash][extname]';
        }
      }
    }
  }
});
