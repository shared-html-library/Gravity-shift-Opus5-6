import { defineConfig } from 'vite';

// GitHub Pages の /リポジトリ名/ の下でも動くよう、相対パスで出力する
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
