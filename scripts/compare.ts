// 元のゲームの画面を撮る(比較用): node scripts/compare.ts
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const srv = spawn(process.execPath, ['scripts/subpath.ts', '4181', 'reference/original'], { stdio: 'inherit' });
await new Promise((ok) => setTimeout(ok, 700));
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => console.log('例外', e.message));
  await p.goto('http://127.0.0.1:4181/Gravity-shift-Opus5-6/', { timeout: 20000 });
  await p.waitForTimeout(3000); await p.screenshot({ path: 'shots/old-title.png' });
  await p.locator('#btn-start').click(); await p.waitForTimeout(900); await p.screenshot({ path: 'shots/old-select.png' });
  await p.locator('#stage-list > *').nth(0).click(); await p.waitForTimeout(1800);
  await p.keyboard.down('ArrowRight'); await p.waitForTimeout(700); await p.screenshot({ path: 'shots/old-run.png' });
  await p.keyboard.press('Space'); await p.waitForTimeout(120); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(260); await p.screenshot({ path: 'shots/old-flip.png' });
  await p.keyboard.up('ArrowRight'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(600); await p.screenshot({ path: 'shots/old-pause.png' });
  await p.reload(); await p.waitForTimeout(2000); await p.locator('#btn-start').click(); await p.waitForTimeout(800); await p.locator('#stage-list > *').nth(1).click(); await p.waitForTimeout(1800);
  await p.keyboard.down('ArrowRight'); for (let i = 0; i < 6; i++) { await p.waitForTimeout(550); await p.screenshot({ path: `shots/old-s2-${i}.png` }); if (i % 2) await p.keyboard.press('Space'); }
} finally { await b.close(); srv.kill(); }
