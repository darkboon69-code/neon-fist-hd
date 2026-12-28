// 背景の見た目を確かめる：dist/ のステージを、カメラ位置を変えて撮影する
//   npm run build && node scripts/preview-stage.mjs <出力先> [ステージ番号]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
const [out = '.', id = '1'] = process.argv.slice(2);
const html = readFileSync('dist/index.html', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.route('**/*', (r) =>
  r.request().url() === 'http://g.test/' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.abort(),
);
await page.goto('http://g.test/');
await page.waitForFunction(() => window.__game?.sceneName === 'title');
const shots = await page.evaluate(async (stage) => {
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 60));
  const game = window.__game;
  const canvas = document.getElementById('game');
  const none = { atk: 0, jmp: 0, sp: 0, dash: 0, pause: 0, start: 0, awake: 0 };
  game.goto('stage', { id: stage });
  const { world } = game.scene;
  for (let i = 0; i < 150; i++) game.scene.update(none);
  const length = world.stage.length - 320;
  return [0, 0.25, 0.5, 0.75, 1].map((k) => {
    world.camX = k * length;
    world.player.x = world.camX + 120;
    game.scene.render(canvas.getContext('2d'));
    return canvas.toDataURL('image/png');
  });
}, Number(id));
shots.forEach((url, i) => writeFileSync(join(out, `stage${id}_${i}.png`), Buffer.from(url.split(',')[1], 'base64')));
await browser.close();
