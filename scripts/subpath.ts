// dist を GitHub Pages と同じ「/リポジトリ名/」の下で配る確認用サーバー(このPC内のみ): node scripts/subpath.ts 4180
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
const base = '/Gravity-shift-Opus5-6/', root = normalize(process.argv[3] ?? 'dist');
const type: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url!, 'http://x').pathname);
  const f = normalize(join(root, p.slice(base.length) || 'index.html'));
  if (!p.startsWith(base) || !f.startsWith(join(root, '/')) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': type[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r);
}).listen(Number(process.argv[2] ?? 4180), '127.0.0.1');
