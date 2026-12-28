// PS2 素材の全クリップを、等速と 1/4 の速さで並べた動画（WebM）と、コマの一覧画像にする。
// 背景は明るい灰色と暗い紺の 2 種類。黄色い横線が足元、縦線が基準点。
//   npm run build && node scripts/preview-clips.mjs <出力先> [組の名前...]
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
const [out = '.', ...only] = process.argv.slice(2);
const SECONDS = 4;
const html = readFileSync('dist/index.html', 'utf8');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();

async function open() {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.route('**/*', (r) =>
    r.request().url() === 'http://g.test/' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.abort(),
  );
  await page.goto('http://g.test/');
  await page.waitForFunction(() => window.__game?.sceneName === 'title');
  return page;
}

/** ページ内: 動画の 1 コマと、一覧画像を描く関数を用意する */
async function prepare(set) {
  window.requestAnimationFrame = () => 0;
  const { open, shots, draw } = window.__clips;
  await open([set]);
  const list = shots(set);
  const [W, H, FOOT] = [130, 112, 100];
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const ground = (x, y, w, dark) => {
    g.fillStyle = dark ? '#12162f' : '#b4b4b4';
    g.fillRect(x, y, w, H);
    g.fillStyle = '#f0c800';
    g.fillRect(x, y + FOOT, w, 0.5);
    g.fillRect(x + w / 2, y + FOOT - 4, 0.5, 10);
  };
  const label = (text, x, y) => {
    g.font = '6px sans-serif';
    g.lineWidth = 1.5;
    g.strokeStyle = '#000';
    g.strokeText(text, x + 3, y + 8);
    g.fillStyle = '#fff';
    g.fillText(text, x + 3, y + 8);
  };
  const resize = (w, h, scale) => {
    canvas.width = Math.ceil((w * scale) / 2) * 2;
    canvas.height = Math.ceil((h * scale) / 2) * 2;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.imageSmoothingQuality = 'high';
  };
  // 動画: 1 クリップにつき 2 枠（灰色＝等速、紺＝1/4 の速さ）
  const pairs = 4;
  window.__start = () => resize(W * 2 * pairs, H * Math.ceil(list.length / pairs), 1.5);
  window.__frame = (i) => {
    list.forEach((shot, k) => {
      const [x, y] = [(k % pairs) * W * 2, Math.floor(k / pairs) * H];
      for (const slow of [0, 1]) {
        const t = Math.floor((slow ? i / 4 : i) % shot.length);
        ground(x + slow * W, y, W, slow);
        draw(g, set, shot.frames[t], x + slow * W + W / 2, y + FOOT);
        label(`${shot.name} ${slow ? 'x1/4' : 'x1'}  ${shot.frames[t]}`, x + slow * W, y);
      }
    });
    return canvas.toDataURL('image/jpeg', 0.9);
  };
  // 一覧: 1 行に 1 クリップ。コマの下に見せるフレーム数を書く
  const rows = list.map((s) => {
    const runs = [];
    for (const f of s.frames) if (runs.at(-1)?.[0] === f) runs.at(-1)[1]++; else runs.push([f, 1]);
    return [s.name, runs.slice(0, 10)];
  });
  const cols = Math.max(...rows.map(([, runs]) => runs.length));
  resize(W * cols, H * rows.length, 2);
  g.fillRect(0, 0, W * cols, H * rows.length);
  rows.forEach(([name, runs], r) =>
    runs.forEach(([frame, count], c) => {
      ground(c * W, r * H, W, (r + c) % 2);
      draw(g, set, frame, c * W + W / 2, r * H + FOOT);
      label(`${c ? '' : `[${name}] `}${frame} ×${count}`, c * W, r * H);
    }),
  );
  return { sheet: canvas.toDataURL('image/png'), clips: list.length };
}

const bytes = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');

async function record(set) {
  const page = await open();
  const { sheet, clips } = await page.evaluate(prepare, set);
  writeFileSync(join(out, `clips_${set}.png`), bytes(sheet));
  await page.evaluate(() => window.__start());
  const args = ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '60', '-i', '-'];
  const ffmpeg = spawn('ffmpeg', [...args, '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '5', '-b:v', '4M', join(out, `clips_${set}.webm`)], { stdio: ['pipe', 'inherit', 'inherit'] }); // prettier-ignore
  const closed = once(ffmpeg, 'close');
  for (let i = 0; i < SECONDS * 60; i++) {
    if (!ffmpeg.stdin.write(bytes(await page.evaluate((n) => window.__frame(n), i)))) await once(ffmpeg.stdin, 'drain');
  }
  ffmpeg.stdin.end();
  const [code] = await closed;
  if (code) throw new Error(`ffmpeg: ${code}`);
  await page.close();
  console.log(`${set}: ${clips} クリップ`);
}

const first = await open();
const ready = await first.evaluate(() => window.__clips.sets());
await first.close();
const queue = ready.filter((s) => !only.length || only.includes(s));
if (!queue.length) console.log('PS2 素材のそろった組がまだありません（assets/ps2/ に入れて npm run build:ps2）');
await Promise.all(
  Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, async () => {
    for (let set = queue.shift(); set; set = queue.shift()) await record(set);
  }),
);
await browser.close();
