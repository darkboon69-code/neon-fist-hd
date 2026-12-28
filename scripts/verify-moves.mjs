// HD 版で加えた技・覚醒・操作・音声が仕様どおり動くかを、dist/index.html を実際に動かして調べる。
//   npm run build && npm run test:moves
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
}
const html = readFileSync('dist/index.html', 'utf8');
const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let failed = false;
const check = (name, ok, detail = '') => {
  failed ||= !ok;
  console.log(`${ok ? 'OK' : 'NG'} ${name}${detail === '' ? '' : `: ${detail}`}`);
};

async function open(options = {}) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, ...options });
  page.on('pageerror', (e) => check('ページのエラー', false, e.message));
  await page.route('**/*', (r) =>
    r.request().url() === 'http://game.test/'
      ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
      : r.abort(),
  );
  await page.goto('http://game.test/');
  await page.waitForFunction(() => window.__game?.sceneName === 'title');
  return page;
}

/** 1 フレームずつ進めて技を調べる */
async function rules() {
  const page = await open();
  const r = await page.evaluate(async () => {
    window.requestAnimationFrame = () => 0;
    await new Promise((done) => setTimeout(done, 60));
    const game = window.__game;
    const input = window.__input;
    const ctx = document.getElementById('game').getContext('2d');
    let n = 0;
    const step = (press = {}) => {
      game.scene.update({ atk: 0, jmp: 0, sp: 0, dash: 0, awake: 0, pause: 0, start: 0, ...press });
      if (n++ % 3 === 0) game.scene.render(ctx);
    };
    /** 敵を 1 人、動かない的として目の前に置く */
    const setup = (hp = 9000) => {
      game.goto('stage', { id: 1 });
      const w = game.scene.world;
      input.dx = 1;
      for (let i = 0; i < 900 && !w.enemies().length; i++) step();
      input.dx = 0;
      const me = w.player;
      const foe = w.enemies()[0];
      w.fighters = [me, foe];
      for (const f of [foe]) Object.assign(f, { hp, maxHp: hp, update() {}, canBeHit: () => true });
      foe.takeHit = (hit) => {
        foe.hp -= hit.dmg;
        foe.hits = (foe.hits ?? 0) + 1;
        foe.last = hit;
        return 'hit';
      };
      Object.assign(me, { x: w.camX + 120, z: 140, vx: 0, vz: 0, state: 'idle', t: 0, face: 1, invuln: 0 });
      Object.assign(foe, { x: me.x + 26, z: 140, y: 0, hits: 0 });
      return { w, me, foe };
    };
    const until = (cond, max, press) => {
      let i = 0;
      while (!cond() && i++ < max) step(typeof press === 'function' ? press(i) : press);
      return i;
    };
    const out = {};

    {
      const { me } = setup();
      const seen = [];
      until(
        () => seen.length >= 5,
        400,
        (i) => {
          const name = me.attack?.name;
          if (name && me.attack.t <= 1 && (seen.at(-1) !== name || seen.length === 0)) seen.push(name);
          return { atk: i % 4 === 0 ? 1 : 0 };
        },
      );
      out.combo = seen.slice(0, 5).join(' ');
    }
    {
      const { me, foe } = setup();
      foe.x = me.x + 60;
      const x = me.x;
      step({ jmp: 1 });
      for (let i = 0; i < 8; i++) step();
      step({ atk: 1 });
      const name = me.attack?.name;
      until(
        () => me.state !== 'jump',
        200,
        () => ((foe.x = me.x + 16), {}),
      );
      out.tatsumaki = { name, hits: foe.hits, moved: Math.round(me.x - x) };
    }
    {
      const { me, foe, w } = setup();
      const hp = me.hp;
      step({ sp: 1 });
      const cutin = w.cutin?.kind;
      const names = new Set();
      until(
        () => me.state === 'idle',
        400,
        () => (me.attack && names.add(me.attack.name), {}),
      );
      out.rush = { cutin, names: [...names].join(' '), hits: foe.hits, cost: hp - me.hp, max: me.maxHp };
    }
    {
      const { me, foe, w } = setup();
      const gain = (fn) => {
        const before = me.aura;
        fn();
        return me.aura - before;
      };
      me.aura = 0;
      out.gauge = {
        hit: gain(() => {
          step({ atk: 1 });
          until(() => foe.hits > 0, 60);
        }),
        kill: gain(() => w.countKill(Object.assign(foe, { killCounted: false }))),
        hurt: gain(() => w.enemyHitsPlayer({ x: me.x + 20, power: 5 }, { mult: 1, kb: 1 }, me.hurtBox())),
      };
      until(() => me.state === 'idle' && !me.attack, 100);
      me.aura = 99;
      step({ awake: 1 });
      const early = me.awakened;
      me.aura = 100;
      foe.hits = 0;
      step({ awake: 1 });
      const start = me.awakeT;
      const guard = me.canBeHit();
      let frames = 0;
      until(
        () => me.state !== 'awaken',
        200,
        () => (w.cutin || w.hitstop || frames++, {}),
      );
      out.awaken = { early, start, guard, frames, pushed: foe.hits, launch: foe.last.launch };

      // 威力・速度・ひるみ
      foe.x = me.x + 26;
      const damage = () => {
        foe.hits = 0;
        me.attack = null;
        me.comboStep = -1;
        me.setState('idle');
        w.combo = 0;
        step({ atk: 1 });
        until(() => foe.hits > 0, 60);
        const { dmg } = foe.last;
        until(() => me.state === 'idle', 100);
        return dmg;
      };
      const strong = damage();
      foe.x = me.x + 200;
      input.dx = 1;
      step();
      step();
      const fast = me.vx;
      input.dx = 0;
      step();
      const hp = me.hp;
      w.enemyHitsPlayer({ x: me.x + 20, power: 5 }, { mult: 1, kb: 3, down: true }, me.hurtBox());
      const armor = { state: me.state, lost: hp - me.hp };
      // 超必殺技
      foe.x = me.x + 30;
      until(() => !w.hitstop, 40);
      foe.hits = 0;
      const [hp2, t2] = [me.hp, me.awakeT];
      step({ sp: 1 });
      const kind = w.cutin?.kind;
      const names = new Set();
      until(
        () => me.state === 'idle',
        500,
        () => (me.attack && names.add(me.attack.name), {}),
      );
      out.ultimate = { kind, names: [...names].join(' '), hits: foe.hits, hp: hp2 - me.hp, time: t2 - me.awakeT };
      until(() => !me.awakened, 1500);
      out.ended = { aura: me.aura };
      foe.x = me.x + 26;
      const weak = damage();
      foe.x = me.x + 200;
      input.dx = 1;
      step();
      step();
      out.power = { strong, weak, fast, slow: me.vx, armor };
      input.dx = 0;
    }
    return out;
  });
  check('4 段コンボの順番', r.combo === 'jab straight highKick upper jab', r.combo);
  check('竜巻旋風脚は 3〜4 回当たる', r.tatsumaki.name === 'tatsumaki' && [3, 4].includes(r.tatsumaki.hits), JSON.stringify(r.tatsumaki)); // prettier-ignore
  check('竜巻旋風脚で前へ進む', r.tatsumaki.moved > 70, `${r.tatsumaki.moved}`);
  check('百裂拳は連打から締めへ', r.rush.names === 'rush rushFinish' && r.rush.hits >= 7, JSON.stringify(r.rush));
  check('百裂拳の HP 消費は 12%', r.rush.cost === Math.round(r.rush.max * 0.12), `${r.rush.cost}`);
  check('ゲージは命中 +4・撃破 +15・被弾 +6', JSON.stringify(r.gauge) === '{"hit":4,"kill":15,"hurt":6}', JSON.stringify(r.gauge)); // prettier-ignore
  check('ゲージ 99% では覚醒しない', !r.awaken.early);
  check('覚醒は 18 秒', r.awaken.start === 1080, `${r.awaken.start} フレーム`);
  check('変身は約 0.8 秒で無敵', !r.awaken.guard && Math.abs(r.awaken.frames - 48) <= 2, `${r.awaken.frames} フレーム`);
  check('変身の衝撃波で敵が吹き飛ぶ', r.awaken.pushed === 1 && r.awaken.launch > 0);
  check('攻撃力 1.5 倍', Math.abs((r.power.strong + 0.8) / (r.power.weak + 0.8) - 1.5) < 0.1, `${r.power.weak} → ${r.power.strong}`); // prettier-ignore
  check('移動速度 1.25 倍', Math.abs(r.power.fast / r.power.slow - 1.25) < 0.01, `${r.power.slow} → ${r.power.fast}`);
  check('覚醒中はひるまない', r.power.armor.state !== 'air' && r.power.armor.lost > 0, JSON.stringify(r.power.armor));
  check('超必殺技は HP を使わず覚醒時間を使う', r.ultimate.kind === 'ultimate' && r.ultimate.hits >= 13 && r.ultimate.hp === 0 && r.ultimate.time >= 300, JSON.stringify(r.ultimate)); // prettier-ignore
  check('覚醒が終わるとゲージは 0 から', r.ended.aura === 0, `${r.ended.aura}`);
  await page.close();
}

/** 実時間で動かし、キーボード・タッチ・音声を調べる */
async function controls() {
  const page = await open({ hasTouch: true });
  const cdp = await page.context().newCDPSession(page);
  const player = (key) => page.evaluate((k) => window.__game.scene.world.player[k], key);
  const start = async () => {
    await page.evaluate(() => {
      window.__game.goto('stage', { id: 1 });
      window.__game.scene.world.player.aura = 100;
    });
    await page.waitForTimeout(150);
  };
  await page.mouse.click(5, 5); // 最初の操作で音声が使えるようになる
  await page.waitForFunction(() => window.__audio().state === 'running');
  await page.waitForTimeout(600);
  const { files } = await page.evaluate(() => window.__audio());
  check('ボイス 6 本を内蔵', files.filter((f) => f.startsWith('voice_')).length === 6, files.join(' '));

  await start();
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(150);
  check('E キーで覚醒', (await player('awakeT')) > 0);
  check('覚醒ボイスは最優先', (await page.evaluate(() => window.__audio().voice)) === 5);
  await page.waitForTimeout(1600);
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(80);
  check('覚醒ボイスを通常攻撃の声がさえぎらない', (await page.evaluate(() => window.__audio().voice)) === 5);

  await start();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(80);
  await page.keyboard.down('ShiftLeft');
  await page.waitForTimeout(120);
  const dash = await player('state');
  check('移動中の Shift はダッシュのまま', dash === 'dash' && (await player('awakeT')) === 0, dash);
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(80);
  await page.keyboard.press('ShiftLeft');
  await page.waitForTimeout(100);
  check('止まって Shift で覚醒', (await player('awakeT')) > 0);

  await start();
  const button = page.locator('#btn-awake');
  check('ゲージ満タンで覚醒ボタンが出る', await button.isVisible());
  const boxes = await page.evaluate(() =>
    ['atk', 'jmp', 'sp', 'dash', 'awake'].map((b) => {
      const r = document.getElementById(`btn-${b}`).getBoundingClientRect();
      return { b, x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 };
    }),
  );
  const awake = boxes.pop();
  const touching = boxes.filter((o) => Math.hypot(o.x - awake.x, o.y - awake.y) < o.r + awake.r);
  check('覚醒ボタンが他のボタンと重ならない', !touching.length, touching.map((o) => o.b).join());
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: awake.x, y: awake.y, id: 1 }] });
  await page.waitForTimeout(100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  check('覚醒ボタンで覚醒', (await player('awakeT')) > 0);
  check('覚醒後はボタンが消える', !(await button.isVisible()));
  await page.waitForTimeout(1600);
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(200);
  check(
    '覚醒中の SP は超必殺技',
    (await page.evaluate(() => window.__game.scene.world.player.attack?.name)) === 'ultRush',
  );
  await page.close();
}

await Promise.all([rules(), controls()]);
await browser.close();
process.exit(failed ? 1 : 0);
