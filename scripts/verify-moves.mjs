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
    // 画面に描かれた文字を記録する
    const drawn = new Set();
    const fillText = ctx.fillText.bind(ctx);
    ctx.fillText = (text, ...rest) => (drawn.add(text), fillText(text, ...rest));
    const look = (f) => window.__look(f)?.name;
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
      // 4 段目の絵の流れ
      const { me, foe } = setup();
      const poses = [];
      until(
        () => me.attack?.name === 'backKick',
        200,
        (i) => ({ atk: i % 4 === 0 ? 1 : 0 }),
      );
      foe.hits = 0;
      until(
        () => me.attack?.name !== 'backKick',
        90,
        () => (poses.at(-1) !== look(me) && poses.push(look(me)), {}),
      );
      out.finisher = { poses: poses.join(' '), hits: foe.hits, launch: foe.last.launch };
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
    {
      // 全方位: 背後・手前・奥の敵にも当たる
      const reach = (awake, dx, dz) => {
        const { me, foe } = setup();
        if (awake) me.awakeT = 1000;
        Object.assign(foe, { x: me.x + dx, z: 140 + dz });
        drawn.clear();
        const poses = [];
        step({ sp: 1 });
        until(
          () => me.state === 'idle',
          400,
          () => (poses.at(-1) !== look(me) && poses.push(look(me)), {}),
        );
        return {
          hits: foe.hits,
          launch: foe.last?.launch ?? 0,
          names: [...drawn].filter((s) => /百裂/.test(s)),
          poses,
        };
      };
      const at = [[40, 0], [-40, 0], [10, -28], [-10, 28]]; // prettier-ignore
      out.omni = at.map(([x, z]) => reach(false, x, z));
      out.omniAwake = at.map(([x, z]) => reach(true, x, z));
    }
    {
      // 覚醒の速さとジャンプの高さ
      const measure = (awake) => {
        const { me, foe } = setup();
        foe.x = me.x + 200;
        const reset = () => (awake && (me.awakeT = 1000), until(() => me.state === 'idle', 60));
        const time = (press, done) => (reset(), step(press), until(done, 400) + 1);
        const jab = time({ atk: 1 }, () => !me.attack);
        until(() => me.comboStep < 0, 40);
        reset();
        input.dx = 1;
        step();
        step();
        input.dx = 0;
        const walk = me.vx;
        reset();
        let top = 0;
        step({ jmp: 1 });
        const air = until(
          () => me.state !== 'jump',
          200,
          () => ((top = Math.max(top, me.y)), {}),
        );
        reset();
        me.setState('lie');
        const rise = until(() => me.state === 'idle', 100);
        reset();
        step({ jmp: 1 });
        for (let i = 0; i < 8; i++) step();
        step({ atk: 1 });
        const kick = until(() => !me.attack, 100);
        return { jab, walk, top, air, rise, kick };
      };
      out.tempo = { normal: measure(false), awake: measure(true) };
    }
    {
      // 竜巻旋風脚の回転と、背後への判定
      const spin = (awake) => {
        const { me, foe } = setup();
        if (awake) me.awakeT = 1000;
        const poses = [];
        step({ jmp: 1 });
        for (let i = 0; i < 8; i++) step();
        step({ atk: 1 });
        until(
          () => !me.attack,
          100,
          () => {
            foe.x = me.x - 30;
            const l = window.__look(me);
            const pose = `${l.name}${l.sx === 1 ? '' : l.sx}`;
            if (poses.at(-1) !== pose) poses.push(pose);
            return {};
          },
        );
        return { hits: foe.hits, poses };
      };
      out.spin = { normal: spin(false), awake: spin(true) };
    }
    {
      // 覚醒中のコンボは炎の蹴り。足先の届く距離まで当たり、武器を持つと武器の攻撃になる
      const combo = (weapon) => {
        const { me, foe } = setup();
        me.awakeT = 1000;
        if (weapon) me.weapon = { type: 'pipe', dur: 99 };
        const poses = {};
        const reached = new Set();
        until(
          () => Object.keys(poses).length >= 4 && !me.attack,
          300,
          (i) => {
            foe.x = me.x + 50;
            if (me.attack) {
              (poses[me.attack.name] ??= new Set()).add(look(me));
              if (me.attack.hit.has(foe)) reached.add(me.attack.name);
            }
            return { atk: i % 4 === 0 && Object.keys(poses).length < 4 ? 1 : 0 };
          },
        );
        return {
          poses: Object.values(poses)
            .map((p) => [...p].sort().join('+'))
            .join(' '),
          reached: reached.size,
        };
      };
      // 昇竜拳は、前後・手前・奥のどの敵も 1 回だけ打ち上げる
      const shoryuken = ([dx, dz]) => {
        const { me, foe } = setup();
        Object.assign(me, { awakeT: 1000, comboStep: 2, comboWindow: 16 });
        Object.assign(foe, { x: me.x + dx, z: 140 + dz });
        step({ atk: 1 });
        const { name } = me.attack;
        until(() => !me.attack, 100);
        return { name, hits: foe.hits, launch: foe.last?.launch ?? 0 };
      };
      const carry = (type) => {
        const { me, foe } = setup();
        foe.x = me.x + 250;
        Object.assign(me, { awakeT: 1000, weapon: { type, dur: 99 } });
        const poses = [look(me)];
        input.dx = 1;
        for (let i = 0; i < 30; i++) {
          step();
          if (poses.at(-1) !== look(me)) poses.push(look(me));
        }
        input.dx = 0;
        return poses.join(' ');
      };
      out.carry = { pipe: carry('pipe'), bokken: carry('bokken') };
      out.shoryuken = [[60, 0], [-60, 0], [10, -28], [-10, 28]].map(shoryuken); // prettier-ignore
      out.flame = { bare: combo(false), pipe: combo(true) };
    }
    {
      // 歩き・武器・回復
      const { me, foe, w } = setup();
      foe.x = me.x + 250;
      const walkPoses = () => {
        const poses = [look(me)];
        input.dx = 1;
        me.t = 0;
        for (let i = 0; i < 34; i++) {
          step();
          if (poses.at(-1) !== look(me)) poses.push(look(me));
        }
        input.dx = 0;
        step();
        me.x = w.camX + 100;
        return poses.join(' ');
      };
      const take = (drop) => {
        me.hp = 10;
        w.onPropBroken({ x: me.x, z: me.z, drop });
        for (let i = 0; i < 40; i++) step();
        step({ atk: 1 });
        w.items = []; // 持ち替えで落とした武器を拾い直さないようにする
      };
      out.walk = { bare: walkPoses() };
      for (const type of ['pipe', 'bokken']) {
        take(type);
        until(() => me.state === 'idle', 60);
        out.walk[type] = walkPoses();
        const poses = [];
        step({ atk: 1 });
        until(
          () => !me.attack,
          60,
          () => (poses.at(-1) !== look(me) && poses.push(look(me)), {}),
        );
        out.walk[type + 'Attack'] = poses.join(' ');
        until(() => me.comboStep < 0, 60);
      }
      for (const type of ['nikuman', 'ramen']) {
        // ボタンを押さず、歩いて触れるだけで回復する。足は止まらない
        const touch = (hp, dash) => {
          w.items = [];
          Object.assign(me, { hp, x: w.camX + 100, mealT: 0 });
          w.onPropBroken({ x: me.x + 60, z: me.z, drop: type });
          for (let i = 0; i < 40; i++) step();
          const early = me.hp !== hp;
          input.dx = 1;
          input.held.dash = dash;
          let stopped = false;
          const frames = until(
            () => !w.items.length,
            60,
            () => ((stopped ||= !['walk', 'dash'].includes(me.state) && me.x > w.camX + 105), {}),
          );
          step();
          stopped ||= !['walk', 'dash'].includes(me.state);
          input.dx = 0;
          input.held.dash = false;
          return {
            early,
            taken: !w.items.length,
            frames,
            stopped,
            gained: Math.round(((me.hp - hp) / me.maxHp) * 100),
          };
        };
        const walk = touch(10, false);
        const poses = [];
        until(
          () => me.mealT <= 0,
          90,
          () => (poses.at(-1) !== look(me) && poses.push(look(me)), {}),
        );
        const dash = touch(10, true);
        const full = touch(me.maxHp, false);
        out[type] = { poses: poses.join(' '), walk, dash, full };
      }
      w.items = [];
      Object.assign(me, { hp: 10, x: w.camX + 100, mealT: 0 });
      w.onPropBroken({ x: me.x, z: me.z, drop: 'nikuman' });
      until(() => me.hp > 10, 60);
      step({ atk: 1 });
      out.cancel = me.attack?.name;
      // 倒されて飛んでいる間は回復しない
      w.items = [];
      for (let i = 0; i < 90; i++) step();
      Object.assign(me, { hp: 0, y: 5, vy: 0, state: 'air' });
      w.onPropBroken({ x: me.x, z: me.z, drop: 'ramen' });
      for (let i = 0; i < 40; i++) step();
      out.downed = { hp: me.hp, left: w.items.length };
    }
    {
      // 敵 7 種の歩き・ダウン・起き上がり（左右とも）
      out.foes = ['grunt', 'heavy', 'knife', 'speed', 'bancho', 'yojimbo', 'sosui'].map((type) => {
        const isBoss = ['bancho', 'yojimbo', 'sosui'].includes(type);
        const base = {
          kind: 'enemy',
          type,
          isBoss,
          hp: 10,
          lieTime: 40,
          vy: 0,
          t: 0,
          flash: 0,
          sheet: 'grunt',
          frame: 0,
        };
        const poses = [];
        for (let t = 0; t < 48; t++) {
          const name = look({ ...base, face: 1, state: 'walk', t });
          if (poses.at(-1) !== name) poses.push(name);
        }
        const flips = [1, -1].map((face) => window.__look({ ...base, face, state: 'lie' }).flip).join();
        const rest = [['air', 0], ['lie', 5], ['dying', 5], ['getup', 5]].map(([state, t]) => look({ ...base, face: 1, state, t })); // prettier-ignore
        return { type, walk: poses.slice(0, 5).join(' '), rest: rest.join(' '), flips };
      });
    }
    return out;
  });
  check('4 段コンボの順番', r.combo === 'jab straight highKick backKick jab', r.combo);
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
  check('移動速度 1.3 倍', Math.abs(r.power.fast / r.power.slow - 1.3) < 0.01, `${r.power.slow} → ${r.power.fast}`);
  check('覚醒中はひるまない', r.power.armor.state !== 'air' && r.power.armor.lost > 0, JSON.stringify(r.power.armor));
  check('超必殺技は HP を使わず覚醒時間を使う', r.ultimate.kind === 'ultimate' && r.ultimate.hits >= 13 && r.ultimate.hp === 0 && r.ultimate.time >= 300, JSON.stringify(r.ultimate)); // prettier-ignore
  check('覚醒が終わるとゲージは 0 から', r.ended.aura === 0, `${r.ended.aura}`);

  const [omni, omniAwake] = [r.omni, r.omniAwake].map((list) => list.map((o) => o.hits));
  check('八三次百裂拳！ は前後・手前・奥に当たる', omni.every((h) => h >= 8) && r.omni.every((o) => o.launch > 0), omni.join(' ')); // prettier-ignore
  check(
    '超八三次百裂拳！ も全方位で、ヒット数が多い',
    omniAwake.every((h, i) => h > omni[i]),
    omniAwake.join(' '),
  );
  const names = (list) => [...new Set(list.flatMap((o) => o.names))].join(' ');
  check('通常の技名の表示', names(r.omni) === '八三次百裂拳！', names(r.omni));
  check('覚醒の技名の表示', names(r.omniAwake) === '超八三次百裂拳！', names(r.omniAwake));
  const flow = r.omni[0].poses.join(' ');
  // 主人公の PS2 素材がそろっていれば、コマの名前と順番が変わる
  const cells = Object.keys(JSON.parse(readFileSync('src/assets/ps2/cells.json', 'utf8')));
  const ps2 = cells.some((k) => k.startsWith('player/'));
  const ps2Awaken = cells.some((k) => k.startsWith('awaken/'));
  const rush = ps2
    ? /^omniCharge1 omniCharge2 (omniRush1 omniRush2 omniRush3 omniRush4 )+(omniRush[1-3] )*omniFinish1 omniFinish2/
    : /^omniCharge (omniRush[AB] )+omniCharge omniFinish/;
  check('気合溜め → ラッシュ A/B → 衝撃波', rush.test(flow), flow);

  const { normal, awake } = r.tempo;
  const ratio = (key) => normal[key] / awake[key];
  for (const [key, label] of [
    ['jab', '攻撃'],
    ['rise', 'ダウンからの復帰'],
    ['kick', '竜巻旋風脚'],
  ])
    // prettier-ignore
    check(`覚醒中は${label}が速い`, ratio(key) >= 1.2 && ratio(key) <= 1.42, `${normal[key]} → ${awake[key]} フレーム`);
  check('覚醒中はジャンプが高い', awake.top / normal.top > 1.35 && awake.air > normal.air, `${normal.top.toFixed(0)} → ${awake.top.toFixed(0)}`); // prettier-ignore
  const turn = (n) => [...Array.from({ length: n }, (_, i) => `tatsumaki${i + 1}`), 'tatsumaki1'].join(' ');
  const count = ps2 ? 8 : 4;
  // 覚醒中は時間が 1.3 倍で進むので、コマを 1 枚飛ばすことがある。逆戻りせず、全部のコマが出ればよい
  const turns = (poses, n) => {
    const at = poses.map((p) => Number(p.replace(/tatsumaki|fireSpin/, '')));
    return new Set(at).size === n && at.every((v, i) => !i || [1, 2].includes((v - at[i - 1] + n) % n));
  };
  const spins = r.spin.normal.poses.slice(0, count + 1).join(' ');
  check(`竜巻旋風脚は ${count} コマで一回転`, spins === turn(count), spins);
  check(
    '覚醒の竜巻旋風脚も回転する',
    ps2Awaken ? turns(r.spin.awake.poses, 8) : r.spin.awake.poses.join(' ').startsWith(turn(4)),
    r.spin.awake.poses.join(' '),
  );
  check('竜巻旋風脚は背後にも当たる', r.spin.normal.hits >= 3 && r.spin.awake.hits >= 3, `${r.spin.normal.hits} / ${r.spin.awake.hits}`); // prettier-ignore

  // 攻撃を連打すると硬直の途中で次の段へ移るので、1・2 段目の 4 枚目までは進まない
  const kicks = ps2Awaken
    ? 'firePunch1+firePunch2+firePunch3 fireHigh1+fireHigh2+fireHigh3 fireBack1+fireBack2+fireBack3+fireBack4 shoryuken1+shoryuken2+shoryuken3+shoryuken4+shoryuken5+shoryuken6+shoryuken7+shoryuken8'
    : 'awakenStraight kick3 kick4 awakenUpper';
  check('覚醒中の 4 段コンボは パンチ・ハイキック・後ろ回し蹴り・昇竜拳', r.flame.bare.poses === kicks && r.flame.bare.reached === 4, JSON.stringify(r.flame.bare)); // prettier-ignore
  check('昇竜拳は範囲攻撃', r.shoryuken.every((o) => o.name === 'shoryuken' && o.hits === 1 && o.launch > 0), JSON.stringify(r.shoryuken)); // prettier-ignore
  const swing = ps2Awaken ? 'pipeSwing1+pipeSwing2+pipeSwing3' : 'pipeSwing+pipeWindup';
  check(
    '覚醒中も武器を持てば武器の攻撃',
    r.flame.pipe.poses === [swing, swing, ps2Awaken ? 'fireHigh1+fireHigh2+fireHigh3' : 'kick3', swing].join(' '),
    r.flame.pipe.poses,
  );
  for (const w of ['pipe', 'bokken'])
    check(`覚醒中に ${w} を持った待機と歩き`, r.carry[w].startsWith(`${w}Idle${ps2Awaken ? '1' : ''} ${w}Walk1 ${w}Walk2 ${w}Walk3 ${w}Walk${ps2Awaken ? '4' : '2'}`), r.carry[w]); // prettier-ignore
  const steps = ps2 ? 'walk1 walk2 walk3 walk4 walk5 walk6 walk7 walk8 walk1' : 'walk1 walk2 walk3 walk4 walk1';
  check(`歩きは ${count} コマ`, r.walk.bare.includes(steps), r.walk.bare);
  for (const w of ['pipe', 'bokken']) {
    check(
      `${w} を持った歩き`,
      r.walk[w].includes(`${w}Walk1 ${w}Walk2 ${w}Walk3 ${w}Walk${ps2 ? '4' : '2'}`),
      r.walk[w],
    );
    check(
      `${w} の攻撃`,
      r.walk[`${w}Attack`] === (ps2 ? `${w}Swing1 ${w}Swing2 ${w}Swing3` : `${w}Windup ${w}Swing`),
      r.walk[`${w}Attack`],
    );
  }
  for (const [item, eat, gain] of [
    ['nikuman', 'eatNikuman', 35],
    ['ramen', 'eatRamen', 70],
  ]) {
    // prettier-ignore
    const { poses, walk, dash, full } = r[item];
    for (const [label, o] of [
      ['歩いて', walk],
      ['ダッシュで', dash],
    ])
      // prettier-ignore
      check(`${item} は${label}触れただけで回復`, o.taken && !o.early && !o.stopped && o.gained === gain, JSON.stringify(o));
    check(`${item} は HP 満タンなら残る`, !full.taken && full.gained === 0, JSON.stringify(full));
    check(`${item} を食べる絵`, (ps2 ? `${eat}1 ${eat}2 ${eat}3 healed1 healed2` : `${eat} healed`) === poses.replace(/^\w*Walk\d /, ''), poses); // prettier-ignore
  }
  check('回復の直後でも、すぐ攻撃できる', r.cancel === 'jab', r.cancel);
  check('倒された後は回復しない', r.downed.hp === 0 && r.downed.left === 1, JSON.stringify(r.downed));
  check('締めの後ろ回し蹴りは、絵が 1 コマ目から順に出て吹き飛ばす', (ps2 ? r.finisher.poses === [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `backKick${i}`).join(' ') : true) && r.finisher.hits === 1 && r.finisher.launch > 0, JSON.stringify(r.finisher)); // prettier-ignore
  for (const f of r.foes)
    check(`${f.type} の歩き・ダウン・起き上がり`, f.walk.startsWith('walk1 walk2 walk3 walk2') && f.rest === 'down down down getup' && f.flips === 'false,true', `${f.walk} / ${f.rest}`); // prettier-ignore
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
  const sounds = () => page.evaluate(() => window.__audio().se);
  check('覚醒の効果音', (await sounds()).includes('awaken:file') && !(await sounds()).includes('special'));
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
  check('百裂拳の効果音', (await sounds()).includes('special_omni_rush:file') && !(await sounds()).includes('special'));

  await start();
  await page.keyboard.press('KeyX');
  await page.waitForTimeout(120);
  check('ジャンプの効果音', (await sounds()).at(-1) === 'jump:file', (await sounds()).at(-1));
  await page.waitForTimeout(900);
  // 設定画面でサウンドを切ると、同じ操作をしても鳴らない
  await page.keyboard.press('KeyP');
  await page.getByRole('button', { name: '設定' }).click();
  await page.getByRole('button', { name: 'サウンド: ON' }).click();
  const muted = await page.getByRole('button', { name: 'サウンド: OFF' }).isVisible();
  const before = (await sounds()).join();
  await start();
  await page.keyboard.press('KeyX');
  await page.waitForTimeout(120);
  const jumped = (await player('state')) === 'jump';
  check('サウンド OFF では鳴らない', muted && jumped && (await sounds()).join() === before);
  await page.close();
}

/** PS2 素材のコマ割り。素材がなくても調べられる部分だけを見る */
async function clips() {
  const sheets = JSON.parse(readFileSync('docs/ps2/sheets.json', 'utf8')).filter((s) => s.kind === 'cells');
  const page = await open();
  const r = await page.evaluate((sheets) => {
    window.requestAnimationFrame = () => 0;
    const { clips, frameIndex } = window.__clips;
    const out = { missing: [], unused: [], stride: [], attack: [] };
    for (const [set, list] of Object.entries(clips)) {
      const have = new Set(sheets.filter((s) => s.set === set).flatMap((s) => s.frames));
      const used = new Set();
      for (const [name, clip] of Object.entries(list)) {
        for (const f of clip.frames) (used.add(f), have.has(f) || out.missing.push(`${set}/${f}`));
        if (clip.kind === 'stride') {
          const order = [];
          for (let odo = 0; odo < clip.length; odo += 0.5) order.push(frameIndex(clip, { odo }));
          const runs = order.filter((v, i) => v !== order[i - 1]).join();
          if (runs !== clip.frames.map((_, i) => i).join()) out.stride.push(`${set}/${name}: ${runs}`);
        }
        if (clip.kind === 'attack') {
          const move = { startup: 4, active: 5, recovery: 20 };
          const at = Array.from({ length: 29 }, (_, t) => frameIndex(clip, { t, move }));
          const last = clip.frames.length - 1;
          const lead = clip.lead ?? 1; // 発生で見せる枚数
          const ok = at.slice(0, 4).every((i) => i < lead) && at.slice(4, 9).every((i) => i >= lead) && at[4] === lead;
          // 連打の蹴りは、最後のコマまで見せてから膝を引いた 1 枚目に戻る
          const ends = clip.flurry ? at.includes(last) && at[28] === 0 : at[28] === last;
          if (!ok || !ends) out.attack.push(`${set}/${name}: ${at.join('')}`);
        }
      }
      for (const f of have) if (!used.has(f)) out.unused.push(`${set}/${f}`);
    }
    const jab = clips.player.jab;
    const counts = [0, 0, 0, 0];
    for (let t = 0; t < 15; t++) counts[frameIndex(jab, { t, move: { startup: 3, active: 3, recovery: 9 } })]++;
    out.jab = counts.join('・');

    // 予備動作の始めに決めた技を、そのまま出すか。現行版の技では決めずに置く
    const none = { atk: 0, jmp: 0, sp: 0, dash: 0, awake: 0, pause: 0, start: 0 };
    const plan = (classic) => {
      const game = window.__game;
      game.classicRules = classic;
      const seen = { windups: 0, planned: 0, kept: 0, attacks: 0, kinds: new Set() };
      for (const id of [1, 2]) {
        game.goto('stage', { id });
        const w = game.scene.world;
        const before = new Map();
        for (let i = 0; i < 5000; i++) {
          w.player.hp = w.player.maxHp;
          window.__input.dx = w.enemies().length ? 0 : 1;
          game.scene.update(none);
          for (const f of w.enemies()) {
            if (f.isBoss) continue;
            const old = before.get(f);
            if (f.state === 'windup' && old?.state !== 'windup') {
              seen.windups++;
              if (f.next) seen.planned++;
            }
            if (f.state === 'attack' && old?.state === 'windup') {
              seen.attacks++;
              if (f.attack.move === old.next) seen.kept++;
              seen.kinds.add(`${f.type}/${f.attack.move.clip}`);
            }
            before.set(f, { state: f.state, next: f.next });
          }
        }
      }
      game.classicRules = false;
      return { ...seen, kinds: seen.kinds.size };
    };
    out.plan = plan(false);
    out.classic = plan(true);
    return out;
  }, sheets);
  check('コマ割りの絵が、すべて sheets.json にある', !r.missing.length, r.missing.join(' '));
  // 覚醒の立ち技・竜巻・百裂拳は、炎の技の絵（L01〜L06）に替えた
  // ナイフの描かれていない飛び退きと、体の細い起き上がりは、同じ組の別の絵で代える
  const retired = /^(awaken\/(kick[A-D]|tatsumaki|omni[A-Z][a-z]+)\d|knife\/retreat[13]|heavy\/getup2)$/;
  const unused = r.unused.filter((name) => !retired.test(name));
  check('sheets.json の絵を、すべて使っている', !unused.length, unused.join(' '));
  check('歩きは一巡で全コマが順に出る', !r.stride.length, r.stride.join(' / '));
  check('打撃は、判定の間ずっと命中の絵', !r.attack.length, r.attack.join(' / '));
  check('ジャブの割り当ては 3・3・4・5', r.jab === '3・3・4・5', r.jab);
  const { plan, classic } = r;
  check('予備動作の始めに技が決まる', plan.windups > 10 && plan.planned === plan.windups, JSON.stringify(plan));
  check('決めた技をそのまま出す', plan.attacks > 10 && plan.kept === plan.attacks && plan.kinds >= 4);
  check('現行版の技では、予備動作の後に決める', classic.windups > 10 && classic.planned === 0, JSON.stringify(classic));
  await page.close();
}

await Promise.all([rules(), controls(), clips()]);
await browser.close();
process.exit(failed ? 1 : 0);
