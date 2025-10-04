import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [],
  build: {
    rollupOptions: {
      input: {
        background: 'src/background.ts',
        content: 'src/content.ts',
        popup: 'src/popup.ts',
      },
      output: {
        // Ensure proper chunk naming for Chrome extension
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[ext]',
        dir: 'dist'
      }
    },
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
  },
  publicDir: 'public',
  server: {
    port: 5173,
    strictPort: true,
  },
})