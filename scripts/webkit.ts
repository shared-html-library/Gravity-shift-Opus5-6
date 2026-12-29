// iPhoneのSafariに近い WebKit で、起動から遊ぶところまで確かめる: node scripts/webkit.ts URL
import { webkit, devices } from 'playwright-core';
const b = await webkit.launch();
const c = await b.newContext({ ...devices['iPhone 14'] });
const p = await c.newPage(); p.setDefaultTimeout(12000);
const bad: string[] = [];
p.on('console', (m) => { if (m.type() === 'error') bad.push(m.text().slice(0, 400)); }); p.on('pageerror', (e) => bad.push(e.message));
p.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
await p.goto(`${process.argv[2]}?debug`);
await p.waitForFunction(() => document.body.dataset.ready === '1').catch(() => bad.push('起動しない'));
await p.waitForTimeout(800); await p.screenshot({ path: 'shots/wk-title.png' });
if (!bad.length) { await p.locator('#title [data-cmd=start]').tap(); await p.waitForTimeout(2200); await p.screenshot({ path: 'shots/wk-play.png' }); }
console.log('WebKit', b.version(), bad.length ? bad : '誤りなし', await p.evaluate(() => (window as any).__sound?.ctx?.state));
await b.close();
