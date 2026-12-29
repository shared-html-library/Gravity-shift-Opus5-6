// 画面を撮る。例: node scripts/shot.ts 1280x800 "viewer.html=shots/a.png" "strip.html?s=run=shots/b.png"
import { chromium } from 'playwright-core';

const [size, ...jobs] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
await Promise.all(jobs.map(async (job) => {
  const cut = job.lastIndexOf('=');
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/404/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 900)); });
  // 例外が出たら待たずに終える
  const failed = new Promise<void>((done) => page.on('pageerror', (e) => { console.log('[例外]', job, e.message); done(); }));
  await page.goto(`http://127.0.0.1:5173/${job.slice(0, cut)}`);
  await Promise.race([failed, page.waitForFunction(() => document.title === 'ready', null, { timeout: 8000 }).catch(() => console.log('準備完了にならない', job))]);
  await page.screenshot({ path: job.slice(cut + 1) });
}));
await browser.close();
