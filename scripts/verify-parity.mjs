// 現行版（reference/）と dist/ に同じ乱数・同じ入力を与え、毎フレームのゲーム状態が
// 完全に一致するかを調べる。画面は HD 化で変わるため比べず、描画中に例外が出ないことだけを確かめる。
// 主人公の技は HD 版で変わったため、新版は classicRules（現行版の技）で動かす。
//   npm run build && npm run test:parity
// 仕様を意図的に変えたあとは一致しなくなる。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
}

const FRAMES = 20000;

// tough は毎フレーム体力を戻し、最後まで通す。continues はエンディングの分岐を変える
const SCENARIOS = [
  { name: 'STAGE 1', params: { id: 1 }, seed: 11 },
  { name: 'STAGE 1 初期状態', params: { id: 1 }, seed: 77, weak: true },
  { name: 'STAGE 2', params: { id: 2 }, seed: 22 },
  { name: 'STAGE 2 途中再開', params: { id: 2, startWave: 3, cont: true }, seed: 55 },
  { name: 'STAGE 3', params: { id: 3 }, seed: 33 },
  { name: 'STAGE 3 完走（隠しED）', params: { id: 3 }, seed: 34, tough: true },
  { name: 'STAGE 3 完走（通常ED）', params: { id: 3 }, seed: 35, tough: true, continues: 1 },
  { name: 'STAGE 3 HARD', params: { id: 3, hard: true }, seed: 44, tough: true },
  { name: 'SURVIVAL', params: { id: 'survival' }, seed: 66 },
  { name: 'SURVIVAL 長時間', params: { id: 'survival' }, seed: 67, tough: true },
];
const MUST_COVER =
  'jab straight upper dashAtk jumpKick special rise grab throw pickup hurt air lie getup dying ' +
  'bancho yojimbo sosui 第2形態 衝撃波 武器 膝蹴り 空中SP';

const reference = readFileSync('reference/neon_fist_brawler.html', 'utf8')
  // 参照されない攻撃 ID に乱数を使っており、乱数列がずれるため固定値にする
  .replace('id:Math.random()', 'id:0')
  // HD 版で絵に合わせて変えた呼び名
  .replaceAll('鉄パイプの番長', '番長')
  .replaceAll('二刀流の用心棒', '用心棒')
  // 舞台を小樽と札幌に変えたのに合わせた、ステージ名・実績名・エンディングの文
  .replaceAll('ネオン商店街', '小樽運河')
  .replaceAll('商店街の掃除屋', '運河の掃除屋')
  .replaceAll('湾岸コンテナ倉庫', '小樽駅前')
  .replaceAll('紅蓮ビル屋上', '札幌 大通公園')
  .replaceAll('屋上に朝の風', '公園に朝の風')
  .replaceAll('階段を降りた', '歩き出した');
const current = readFileSync('dist/index.html', 'utf8');

/** ページ内で実行する。実時間のループを止め、1 フレームずつ手動で進める */
function runScenario({ params, seed, weak, tough, continues = 0, frames }) {
  const game = window.__game;
  game.classicRules = true;
  const input = window.__input;
  const makeRandom = (s) => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const botRandom = makeRandom(seed * 7919);

  game.goto('title');
  const p = game.progress;
  Object.assign(p.upgrades, weak ? { hp: 0, atk: 0, sp: 0 } : { hp: 4, atk: 4, sp: 4 });
  Object.assign(p.skills, { airSpin: !weak, rise: !weak, bigThrow: seed % 2 === 0 });
  Object.assign(p, { credits: 0, runContinues: continues, best: {}, codex: {}, achievements: {} });
  Object.assign(p.stats, { kills: 0, maxCombo: 0, throws: 0, continues: 0, playFrames: 0 });
  Object.assign(p.survival, { bestWave: 0, bestScore: 0 });
  localStorage.clear();

  Math.random = makeRandom(seed);
  game.goto('stage', params);
  const ctx = document.getElementById('game').getContext('2d');
  const states = [];
  let rendered = 0;
  const seen = new Set();
  const num = (v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
  const fighter = (f) =>
    [f.type || 'player', f.x, f.y, f.z, f.vx, f.vy, f.vz, f.hp, f.state, f.t, f.frame, f.face, f.invuln, f.flash]
      .map(num)
      .join();

  for (let i = 0; i < frames && game.sceneName === 'stage'; i++) {
    const w = game.scene.world;
    const me = w.player;
    // 敵に近づいて多彩な技を出す簡易ボット
    const foes = w.enemies();
    let near = null;
    for (const f of foes) if (!near || Math.abs(f.x - me.x) < Math.abs(near.x - me.x)) near = f;
    if (i % 4 === 0) {
      if (near) {
        const dx = near.x - me.x;
        input.dx = Math.abs(dx) > 26 || botRandom() < 0.3 ? Math.sign(dx) : botRandom() < 0.1 ? -Math.sign(dx) : 0;
        input.dz = Math.abs(near.z - me.z) > 5 ? Math.sign(near.z - me.z) : 0;
      } else {
        const item = w.items.find((o) => Math.abs(o.x - me.x) < 90);
        input.dx = item ? Math.sign(Math.round((item.x - me.x) / 8)) : 1;
        input.dz = item ? Math.sign(Math.round((item.z - me.z) / 4)) : [0, 0, 1, -1][Math.floor(botRandom() * 4)];
      }
      if (me.held) input.dx = botRandom() < 0.5 ? me.face : 0;
      input.held.dash = botRandom() < 0.15;
    }
    const hit = (chance) => (botRandom() < chance ? 1 : 0);
    const presses = {
      atk: hit(i % 600 < 200 ? 0.03 : 0.16),
      jmp: hit(0.012),
      sp: hit(weak ? 0.002 : 0.008),
      dash: 0,
      pause: 0,
      start: 0,
    };
    if (tough) me.hp = me.maxHp;
    game.scene.update(presses);
    seen.add(me.state);
    if (me.attack) seen.add(me.attack.name);
    if (me.weapon) seen.add('武器');
    if (me.state === 'sp' && me.y > 0) seen.add('空中SP');
    if (me.held && me.t < 10 && me.held.flash > 0) seen.add('膝蹴り');
    if (w.boss) seen.add(w.boss.type);
    if (w.boss?.form > 1) seen.add('第2形態');
    if (w.hazards.length) seen.add('衝撃波');
    if (game.sceneName !== 'stage') break;
    states.push(
      [
        ...w.fighters.map(fighter),
        ...w.props.map((o) => `${o.type},${o.x},${o.hp},${o.broken}`),
        ...w.items.map((o) => `${o.type},${num(o.x)},${num(o.y)}`),
        ...w.effects.map((o) => `${o.frame},${num(o.x)},${num(o.y)},${o.t}`),
        ...w.hazards.map((o) => `wave,${num(o.x)}`),
        [w.camX, w.score, w.combo, w.hitstop, w.shakeX, w.shakeY, w.creditsEarned, w.throws, w.director.phase]
          .map(num)
          .join(),
        me.weapon ? `${me.weapon.type}${me.weapon.dur}` : '-',
        document.getElementById('banner').textContent,
      ].join('|'),
    );
    if (i % 20 === 0) {
      game.scene.render(ctx);
      rendered++;
    }
  }
  const { savedAt, ...progress } = game.progress;
  return {
    states,
    rendered,
    scene: game.sceneName,
    ui: document.getElementById('ui').innerText,
    progress: JSON.stringify(progress),
    seen: [...seen],
  };
}

async function openGame(browser, html) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && r.url() !== 'http://game.test/') errors.push(`外部通信: ${r.url()}`);
  });
  await page.route('**/*', (route) =>
    route.request().url() === 'http://game.test/'
      ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
      : route.abort(),
  );
  await page.goto('http://game.test/');
  await page.waitForFunction(() => window.__game?.sceneName === 'title' && window.__game.scene);
  await page.evaluate(() => (window.requestAnimationFrame = () => 0));
  return { page, errors };
}

const browser = await playwright.chromium.launch();
const covered = new Set();
let failed = false;

/** 新旧のページを 1 組開いて 1 シナリオを比較し、報告する行を返す */
async function compare(scenario) {
  const [ref, cur] = await Promise.all([openGame(browser, reference), openGame(browser, current)]);
  const args = { ...scenario, frames: FRAMES };
  const [a, b] = await Promise.all([ref, cur].map(({ page }) => page.evaluate(runScenario, args)));
  const problems = [];
  const at = a.states.findIndex((s, i) => s !== b.states[i]);
  if (at >= 0) problems.push(`状態が ${at} フレーム目で不一致\n  現行: ${a.states[at]}\n  新版: ${b.states[at]}`);
  if (a.states.length !== b.states.length) problems.push(`長さが違う: ${a.states.length} / ${b.states.length}`);
  for (const key of ['scene', 'ui', 'progress']) {
    if (a[key] !== b[key]) problems.push(`${key} が不一致\n  現行: ${a[key]}\n  新版: ${b[key]}`);
  }
  problems.push(...ref.errors.map((e) => `現行版のエラー: ${e}`), ...cur.errors.map((e) => `新版のエラー: ${e}`));
  b.seen.forEach((s) => covered.add(s));
  failed ||= problems.length > 0;
  await Promise.all([ref.page.close(), cur.page.close()]);
  const count = `${b.states.length} フレーム / 描画 ${b.rendered} 回`;
  const title = b.ui.split('\n')[0];
  return [`${problems.length ? 'NG' : 'OK'} ${scenario.name}: ${count} → ${b.scene} ${title}`, ...problems];
}

// 1 シナリオで 2 ページ使うため、同時に走らせるのは CPU 数の半分まで
const queue = [...SCENARIOS];
const workers = Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, async () => {
  for (let scenario = queue.shift(); scenario; scenario = queue.shift()) {
    console.log((await compare(scenario)).join('\n  '));
  }
});
await Promise.all(workers);

const missing = MUST_COVER.split(' ').filter((s) => !covered.has(s));
console.log(missing.length ? `NG 一度も通っていない動作: ${missing.join(' ')}` : 'OK 主要な動作をすべて通過');
failed ||= missing.length > 0;
await browser.close();
process.exit(failed ? 1 : 0);
