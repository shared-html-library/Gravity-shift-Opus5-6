import { defineConfig } from 'vite';

// GitHub Pages では応答の見出しを付けられないので、ビルド時にページの中へ書く。
// 読み込みも通信も同じ場所だけに限り、万一ほかのコードが紛れても外へ送れないようにする。
// blob: は3Dモデルの中の画像、data: は背景の文様、style の unsafe-inline は画面の部品の style 属性に使う
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'",
  "connect-src 'self' blob:", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'",
].join('; ');

// GitHub Pages の /リポジトリ名/ の下でも動くよう、相対パスで出力する
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  plugins: [{
    name: 'csp', apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head' },
    ],
  }],
});
