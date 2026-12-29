// 画面を撮る。例: node scripts/shot.ts "viewer.html?mend=3" shots/a.png 1280x800
import { chromium } from 'playwright-core';

const [path, out, size = '1280x800'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width, height } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 900)); });
page.on('pageerror', (e) => console.log('[例外]', e.message));
await page.goto(`http://127.0.0.1:5173/${path}`);
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 }).catch(() => console.log('準備完了にならない'));
await page.screenshot({ path: out });
await browser.close();
