// 見た目だけの演出: 火花・衝撃波リング・攻撃の軌跡・残像・天候・カメラのズームと暗転。
// World を読むだけで書き換えないため、ここを変えてもゲームの進行は変わらない。
import { perf } from '../../engine/perf';
import { BOSS_FRAME, CHAR_SIZE, VIEW_H, VIEW_W } from '../config';
import type { Attack } from '../entities/fighter';
import type { Foe } from '../entities/enemy';
import type { Player } from '../entities/player';
import type { VisualEvent, World } from '../world';
import { drawText } from '../../engine/text';
import { lookOf, type Look } from './looks';
import { seededRandom } from './random';
import { HORIZON } from './paint';
import { THEMES } from './themes';

type Ctx = CanvasRenderingContext2D;

interface Particle {
  kind: 'spark' | 'ember' | 'steam' | 'debris' | 'cloth';
  /** 画面に出す位置（ステージ座標の x と、z - 高さ） */
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  t: number;
  size: number;
  color: string;
}
interface Ring {
  x: number;
  y: number;
  t: number;
  life: number;
  radius: number;
  /** 縦のつぶれ具合。1 で正円、小さいほど地面に寝る */
  flat: number;
  color: string;
}
interface SlashShape {
  /** 足元からの中心の位置 */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** 振り始めと振り終わりの角度（右向き・ラジアン） */
  from: number;
  to: number;
  width: number;
  life: number;
}
interface Slash extends SlashShape {
  owner: Player | Foe;
  face: number;
  t: number;
  color: string;
}
interface Popup {
  x: number;
  y: number;
  t: number;
  text: string;
  color: string;
  scale: number;
}
/** 超必殺技の、画面を横切る紅蓮の波 */
interface Beam {
  x: number;
  y: number;
  t: number;
}
interface Ghost {
  owner: Player | Foe;
  look: Look;
  x: number;
  y: number;
  z: number;
  color: string;
  t: number;
}

export const GHOST_LIFE = 14;
const POPUP_LIFE = 34;
const BEAM_LIFE = 34;
const CLOTH = ['#b8322c', '#e4cfa0', '#8e2422', '#d8b98a'];
const PARTICLE_MAX = [40, 70, 130, 240];
const RAIN_COUNT = [20, 45, 80, 150];

const PLAYER_SLASHES: Record<string, SlashShape> = {
  jab: { cx: 4, cy: 50, rx: 30, ry: 5, from: -1.5, to: 0.3, width: 3, life: 7 },
  highKick: { cx: 2, cy: 46, rx: 44, ry: 32, from: 1.3, to: -0.75, width: 10, life: 13 },
  straight: { cx: 4, cy: 47, rx: 37, ry: 7, from: -1.7, to: 0.4, width: 4.5, life: 8 },
  upper: { cx: 4, cy: 44, rx: 27, ry: 34, from: 1.35, to: -1.5, width: 9, life: 12 },
  backKick: { cx: 2, cy: 53, rx: 42, ry: 13, from: 2.7, to: -0.1, width: 9, life: 12 },
  dashAtk: { cx: 2, cy: 38, rx: 36, ry: 17, from: -1.4, to: 1.1, width: 8, life: 12 },
  jumpKick: { cx: 0, cy: 28, rx: 38, ry: 17, from: -1.1, to: 0.9, width: 7, life: 13 },
  rise: { cx: 0, cy: 24, rx: 35, ry: 13, from: -3.1, to: 2.6, width: 8, life: 13 },
};
/** 武器を振る軌跡（PS2 素材には軌跡が描き込まれていない） */
const WEAPON_SLASHES: Record<string, SlashShape> = {
  pipe: { cx: 6, cy: 52, rx: 54, ry: 11, from: -1.2, to: 0.6, width: 7, life: 10 },
  bokken: { cx: 4, cy: 48, rx: 56, ry: 42, from: -2.1, to: 0.45, width: 9, life: 11 },
};
/** 覚醒の蹴りの PS2 素材で、蹴り足の腰と足先の位置（右向き） */
const FLAME_LEG: Record<string, [hipX: number, hipY: number, footX: number, footY: number]> = {
  kickA2: [8, 38, 35, 43],
  kickB2: [8, 36, 39, 26],
  kickB3: [8, 38, 35, 43],
  kickB4: [8, 44, 39, 62],
  kickC2: [8, 38, 35, 43],
  kickC3: [8, 42, 40, 54],
  kickD2: [8, 42, 40, 53],
};
/** 蹴り足を引いた後、炎が消えるまでの長さ */
const FLAME_FADE = 7;
const FLAME_COLORS = ['#ff3a1a', '#ff8a2a', '#ffd04a'];
const BOSS_SWING: SlashShape = { cx: 2, cy: 44, rx: 50, ry: 33, from: -2, to: 1.15, width: 11, life: 12 };
const HEAVY_SWING: SlashShape = { cx: 4, cy: 44, rx: 40, ry: 24, from: -1.7, to: 1, width: 8, life: 11 };

export class Vfx {
  time = 0;
  /** 背景を暗くする強さ（0〜1） */
  dim = 0;
  /** 画面全体の光（0〜1） */
  flash = 0;
  zoom = 1;
  focus = { x: VIEW_W / 2, y: VIEW_H / 2 };
  /** コンボ表示の弾み（1 → 0） */
  comboPop = 0;
  ghosts: Ghost[] = [];

  private rnd = seededRandom(20260101);
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private slashes: Slash[] = [];
  /** 蹴り足の炎が消えるまでの残りと、その位置 */
  private flameT = 0;
  private flameLeg = FLAME_LEG.kickA2;
  private seen = new WeakSet<Attack>();
  private popups: Popup[] = [];
  private beams: Beam[] = [];
  private punch = 0;
  private hold = 0;
  private lastCombo = 0;

  update(world: World): void {
    this.time++;
    for (const e of world.events) this.onEvent(world, e);
    if (world.combo > this.lastCombo) this.comboPop = 1;
    this.lastCombo = world.combo;
    this.comboPop *= 0.84;

    // ヒットストップ中は動きの演出も止めて、衝撃を強調する
    if (world.hitstop === 0) this.advance(world);
    this.updateCamera(world);
  }

  private advance(world: World): void {
    for (const p of this.particles) {
      p.t++;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= p.kind === 'spark' ? 0.9 : 0.98;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
    for (const list of [this.rings, this.slashes, this.ghosts, this.popups, this.beams]) for (const o of list) o.t++;
    this.rings = this.rings.filter((r) => r.t < r.life);
    this.slashes = this.slashes.filter((s) => s.t < s.life);
    this.ghosts = this.ghosts.filter((g) => g.t < GHOST_LIFE);
    this.popups = this.popups.filter((p) => p.t < POPUP_LIFE);
    this.beams = this.beams.filter((b) => b.t < BEAM_LIFE);
    for (const f of world.fighters) {
      this.trackAttack(f);
      this.leaveGhost(f);
    }
    this.emitAmbient(world);
  }

  private onEvent(world: World, e: VisualEvent): void {
    if (e.type === 'awaken') {
      this.tearJacket(e.x, e.z);
      this.flash = 0.7;
      this.zoomTo(world, e.x, e.z - 36 * CHAR_SIZE, 0.16);
      this.ring(e.x, e.z, 150, 34, '#ff5a2a', 0.27);
      this.ring(e.x, e.z - 36 * CHAR_SIZE, 110, 26, '#ffc24a', 1);
      this.burst(e.x, e.z - 36 * CHAR_SIZE, 40, '#ff9a3c', 5, 0);
      return;
    }
    if (e.type === 'awakenEnd') {
      this.ring(e.x, e.z - 34 * CHAR_SIZE, 40, 18, '#ffb43a', 1);
      return;
    }
    if (e.type === 'finish') {
      const y = e.z - 40 * CHAR_SIZE;
      this.flash = e.ultimate ? 0.85 : 0.4;
      this.zoomTo(world, e.x, y, e.ultimate ? 0.18 : 0.12);
      this.ring(e.x, y, e.ultimate ? 170 : 80, e.ultimate ? 32 : 22, '#ffb43a', 1);
      this.ring(e.x, e.z, e.ultimate ? 240 : 100, e.ultimate ? 38 : 24, '#ff3a2a', 0.25);
      this.burst(e.x, y, e.ultimate ? 70 : 34, '#ff8a3c', e.ultimate ? 6.5 : 4.6, 0);
      if (e.ultimate) {
        this.beams.push({ x: e.x, y, t: 0 });
        // 遅れて広がる黄金の輪と、足元から噴き上がる炎
        this.ring(e.x, y, 120, 44, '#ffe070', 1);
        this.ring(e.x, e.z, 170, 48, '#ffd04a', 0.25);
        this.flames(e.x, e.z, 46, 130);
      }
      return;
    }
    if (e.type === 'ko') {
      const y = e.z - 34 * CHAR_SIZE;
      this.ring(e.x, e.z, e.boss ? 120 : 52, e.boss ? 34 : 20, '#ff5a3c', 0.26);
      this.burst(e.x, y, e.boss ? 46 : 14, '#ffb45a', 3.4, 0);
      if (e.boss) {
        this.flash = 0.8;
        this.zoomTo(world, e.x, y, 0.16);
      }
      return;
    }
    const y = e.z - e.y;
    if (e.target === 'prop') {
      this.burst(e.x, y, 7, '#e0b080', 2.2, e.dir, 'debris');
      return;
    }
    if (e.dmg) this.popup(e);
    const color = e.target === 'player' ? '#ff4a5a' : e.heavy ? '#ffc24a' : '#aef4ff';
    this.burst(e.x, y, e.heavy ? 20 : 8, color, e.heavy ? 3.8 : 2.6, e.dir);
    this.ring(e.x, y, e.heavy ? 34 : 15, e.heavy ? 15 : 9, color, 1);
    if (e.heavy) {
      this.ring(e.x, e.z, 44, 18, color, 0.25);
      this.flash = Math.max(this.flash, 0.16);
      this.zoomTo(world, e.x, y, 0.055);
    }
  }

  private popup({ x, y, z, dmg, heavy, target }: Extract<VisualEvent, { type: 'hit' }>): void {
    if (perf.level === 0) return;
    // 連打の数字が重ならないよう、出す位置を散らす
    const color = target === 'player' ? '#ff5a6a' : heavy ? '#ffd84a' : '#ffffff';
    this.popups.push({
      x: x + (this.rnd() - 0.5) * 18,
      y: z - y - 14 - this.rnd() * 10,
      t: 0,
      text: String(dmg),
      color,
      scale: heavy ? 2 : 1.3,
    });
    if (this.popups.length > 24) this.popups.shift();
  }

  /** チェック柄のジャケットが破れて飛び散る */
  private tearJacket(x: number, z: number): void {
    const { rnd } = this;
    for (let i = 0; i < 40; i++) {
      const angle = rnd() * Math.PI * 2;
      const v = 1.6 + rnd() * 3.6;
      this.particles.push({
        kind: 'cloth',
        x: x + (rnd() - 0.5) * 18,
        y: z - 42 + (rnd() - 0.5) * 22,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 1.4,
        gravity: 0.075,
        life: 60 + rnd() * 50,
        t: 0,
        size: 2 + rnd() * 3.4,
        color: CLOTH[i % CLOTH.length],
      });
    }
  }

  private zoomTo(world: World, x: number, y: number, amount: number): void {
    if (amount < this.punch) return;
    this.punch = amount;
    this.focus.x = Math.min(VIEW_W, Math.max(0, x - world.camX));
    this.focus.y = Math.min(VIEW_H, Math.max(0, y));
  }

  private updateCamera(world: World): void {
    const { player } = world;
    const special = player.state === 'sp';
    this.dim += ((special ? 1 : 0) - this.dim) * (special ? 0.35 : 0.12);
    this.flash *= 0.8;
    this.punch *= 0.9;
    this.hold += ((special ? 0.07 : 0) - this.hold) * 0.18;
    if (special && this.punch < 0.03) {
      // 必殺技の間は主人公へゆっくり寄る
      this.focus.x += (player.x - world.camX - this.focus.x) * 0.25;
      this.focus.y += (player.z - player.y - 36 * CHAR_SIZE - this.focus.y) * 0.25;
    }
    // 背景の拡大は GPU の弱い端末で特に重いため、処理が追いつかないときは省く
    this.zoom = perf.level < 2 ? 1 : 1 + Math.min(0.18, this.punch + this.hold);
  }

  /** 攻撃判定が出た瞬間に軌跡を出す */
  private trackAttack(f: Player | Foe): void {
    const { attack } = f;
    if (!attack || this.seen.has(attack) || attack.t < attack.move.startup) return;
    this.seen.add(attack);
    if (f.kind === 'player') {
      if (attack.name === 'rush' || attack.name === 'ultRush') return;
      if (attack.name === 'special') {
        this.ring(f.x, f.z, 70, 24, '#ff3a4a', 0.28);
        this.ring(f.x, f.z - f.y - 34 * CHAR_SIZE, 62, 20, '#ffc24a', 0.34);
        this.burst(f.x, f.z - f.y - 30 * CHAR_SIZE, 26, '#ff6a3c', 3.6, 0);
        return;
      }
      if (attack.name.endsWith('Finish')) return;
      const weapon = f.state === 'attack' ? f.swinging : null;
      if (weapon || f.flameKicking) {
        // 今までの絵には軌跡と炎が描き込まれている。PS2 素材の蹴りの炎は flameKick で描く
        if (!lookOf(f)?.ps2 || (f.flameKicking && attack.name !== 'dashAtk')) return;
        if (weapon) {
          this.slash(f, WEAPON_SLASHES[weapon], f.awakened ? '#ffb43a' : '#d8f4ff');
          return;
        }
      }
      const shape = PLAYER_SLASHES[attack.name];
      if (shape) this.slash(f, shape, f.awakened || attack.move.finisher ? '#ffb43a' : '#7ff0ff');
    } else if (f.isBoss || f.big) {
      if (attack.move.box.w > 40 && attack.move.frame !== BOSS_FRAME.charge)
        this.slash(f, f.isBoss ? BOSS_SWING : HEAVY_SWING, '#ff4a4a');
      if (attack.move.shake) this.ring(f.x + f.face * 34, f.z, 56, 20, '#ff7a4a', 0.24);
    }
  }

  /** 覚醒の蹴り。足にまとう炎の位置を覚え、火の粉を散らす */
  private flameKick(p: Player): void {
    const leg = p.flameKicking ? FLAME_LEG[lookOf(p)?.name ?? ''] : undefined;
    if (!leg) {
      this.flameT = Math.max(0, this.flameT - 1);
      return;
    }
    this.flameT = FLAME_FADE;
    this.flameLeg = leg;
    const { rnd } = this;
    const [, , footX, footY] = leg;
    for (let i = 0; i < 2; i++) {
      const x = p.x + p.face * (footX - rnd() * 10) * CHAR_SIZE;
      const y = p.z - p.y - (footY + (rnd() - 0.5) * 8) * CHAR_SIZE;
      this.add({ kind: 'ember', x, y, vx: -p.face * (0.4 + rnd() * 1.4), vy: -0.6 - rnd() * 1.4, gravity: 0, life: 10 + rnd() * 10, size: 0.7 + rnd() * 1.1, color: FLAME_COLORS[(rnd() * 3) | 0] }); // prettier-ignore
    }
  }

  private slash(owner: Player | Foe, shape: SlashShape, color: string): void {
    this.slashes.push({ ...shape, owner, face: owner.face, t: 0, color });
  }

  private leaveGhost(f: Player | Foe): void {
    if (perf.level < 2 || this.time % 3) return;
    let color = '';
    if (f.kind === 'player') {
      if (f.state === 'sp') color = '#ff3a4a';
      else if (f.attack?.name === 'tatsumaki') color = f.awakened ? '#ff7a2a' : '#5fe0ff';
      else if (f.state === 'dash' || f.attack?.name === 'dashAtk') color = '#2ff3ff';
      else if (f.attack?.name === 'jumpKick' || f.attack?.name === 'backKick') color = '#ff2fa8';
    } else if (f.state === 'charge' || f.state === 'backstep' || f.thrown) color = '#ff5a3c';
    else if (f.state === 'evade' || (f.attack?.move.leap && f.y > 0)) color = '#a06bff';
    if (!color) return;
    // ほとんど動いていないときは重なって塗りつぶしに見えるため残さない
    const crowded = this.ghosts.some((g) => g.owner === f && Math.hypot(g.x - f.x, g.z - g.y - f.z + f.y) < 5);
    if (crowded) return;
    const look = lookOf(f);
    if (look) this.ghosts.push({ owner: f, look, x: f.x, y: f.y, z: f.z, color, t: 0 });
  }

  /** 蒸気・火の粉・必殺技の闘気 */
  private emitAmbient(world: World): void {
    const theme = THEMES[world.stage.bg];
    const { rnd } = this;
    if (perf.level > 0 && this.time % 9 === 0) {
      const first = Math.ceil((world.camX - 30) / theme.steamEvery);
      for (let x = first * theme.steamEvery; x < world.camX + VIEW_W + 30; x += theme.steamEvery) {
        this.add({ kind: 'steam', x: x + rnd() * 8, y: HORIZON + 6, vx: 0.12 + rnd() * 0.12, vy: -0.32 - rnd() * 0.2, gravity: 0, life: 110, size: 7 + rnd() * 5, color: '#fff' }); // prettier-ignore
      }
    }
    if (theme.embers && this.time % 5 === 0) {
      this.add({ kind: 'ember', x: world.camX + rnd() * VIEW_W, y: VIEW_H, vx: 0.2 + rnd() * 0.5, vy: -0.6 - rnd() * 0.7, gravity: 0, life: 190, size: 0.5 + rnd() * 0.7, color: '#ff8a3c' }); // prettier-ignore
    }
    const { player } = world;
    if (player.attack?.name === 'tatsumaki' && this.time % 7 === 0) {
      this.ring(player.x, player.z - player.y - 26 * CHAR_SIZE, 40, 15, player.awakened ? '#ff9a3c' : '#aef4ff', 0.3);
    }
    if (player.attack?.name === 'tatsumaki' && player.awakened) {
      // 炎の竜巻: 体のまわりを回る火の粉
      const y = player.z - player.y;
      this.flames(player.x, y - 6, 3, 60);
      if (this.time % 4 === 0) this.ring(player.x, y - 40, 34, 12, '#ff5a2a', 0.3);
    }
    if (player.mealT > 0 && this.time % 3 === 0) {
      this.add({ kind: 'ember', x: player.x + (rnd() - 0.5) * 44, y: player.z - rnd() * 30, vx: 0, vy: -0.8 - rnd() * 0.6, gravity: 0, life: 30, size: 0.8 + rnd(), color: rnd() < 0.5 ? '#9affb0' : '#fff0a0' }); // prettier-ignore
    }
    this.flameKick(player);
    if (player.attack && player.state === 'sp' && player.attack.name !== 'special') this.punches(player);
    const aura = player.state === 'sp' || player.state === 'awaken' ? 3 : player.awakened && this.time % 2 ? 1 : 0;
    if (aura) {
      for (let i = 0; i < aura; i++) {
        this.add({ kind: 'ember', x: player.x + (rnd() - 0.5) * 60, y: player.z - player.y - rnd() * 20, vx: 0, vy: -1.4 - rnd() * 1.6, gravity: 0, life: 26, size: 1 + rnd() * 1.4, color: rnd() < 0.5 ? '#ff3a4a' : '#ffb43a' }); // prettier-ignore
      }
    }
  }

  /** 連打の拳圧。全方位へ無数の筋を飛ばす */
  private punches(p: Player): void {
    if (!p.attack || p.attack.move.every === undefined || p.attack.t < p.attack.move.startup) return;
    const { rnd } = this;
    const color = p.awakened ? '#ffb43a' : '#ffe0a0';
    const chest = p.z - 42 * CHAR_SIZE;
    for (let i = 0; i < (p.awakened ? 6 : 4); i++) {
      const angle = rnd() * Math.PI * 2;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const from = 20 + rnd() * 18;
      const v = 5 + rnd() * 5;
      this.add({
        kind: 'spark',
        x: p.x + cos * from,
        y: chest + sin * from * 0.8,
        vx: cos * v,
        vy: sin * v * 0.7,
        gravity: 0,
        life: 8 + rnd() * 5,
        size: 1 + rnd() * 1.6,
        color,
      });
    }
    if (this.time % (p.awakened ? 2 : 3) === 0) {
      const angle = rnd() * Math.PI * 2;
      this.ring(p.x + Math.cos(angle) * 46, chest + Math.sin(angle) * 30, p.awakened ? 18 : 13, 8, color, 1);
    }
    if (p.awakened && this.time % 8 === 0) this.ring(p.x, p.z, 84, 16, '#ff5a2a', 0.27);
  }

  /** 立ちのぼる炎の粒 */
  private flames(x: number, y: number, count: number, width: number): void {
    const { rnd } = this;
    for (let i = 0; i < count; i++) {
      this.add({ kind: 'ember', x: x + (rnd() - 0.5) * width, y: y - rnd() * 50, vx: (rnd() - 0.5) * 1.6, vy: -1.2 - rnd() * 2.4, gravity: 0, life: 18 + rnd() * 16, size: 1.2 + rnd() * 1.8, color: FLAME_COLORS[(rnd() * 3) | 0] }); // prettier-ignore
    }
  }

  private add(p: Omit<Particle, 't'>): void {
    if (this.particles.length < PARTICLE_MAX[perf.level]) this.particles.push({ ...p, t: 0 });
  }

  private burst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    dir: number,
    kind: 'spark' | 'debris' = 'spark',
  ): void {
    const { rnd } = this;
    for (let i = 0; i < count; i++) {
      // dir があるときは殴った方向へ偏らせる
      const angle = dir ? (rnd() - 0.5) * 2.3 + (dir < 0 ? Math.PI : 0) : rnd() * Math.PI * 2;
      const v = speed * (0.35 + rnd() * 0.9);
      this.add({ kind, x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.5, gravity: kind === 'debris' ? 0.18 : 0.07, life: 12 + rnd() * 16, size: 0.6 + rnd() * 0.9, color: rnd() < 0.3 ? '#ffffff' : color }); // prettier-ignore
    }
  }

  private ring(x: number, y: number, radius: number, life: number, color: string, flat: number): void {
    this.rings.push({ x, y, t: 0, life, radius, flat, color });
  }

  /** キャラクターの後ろに敷く、地面の輪と蒸気 */
  drawBehind(g: Ctx, camX: number, offY: number): void {
    g.save();
    g.translate(-camX, offY);
    this.drawSteam(g);
    g.globalCompositeOperation = 'lighter';
    this.drawRings(g, true);
    g.restore();
  }

  drawFront(g: Ctx, world: World, camX: number, offY: number): void {
    g.save();
    g.translate(-camX, offY);
    g.globalCompositeOperation = 'lighter';
    for (const b of this.beams) drawBeam(g, b, camX);
    if (this.flameT) drawFlameLeg(g, world.player, this.flameLeg, this.flameT / FLAME_FADE, this.time);
    for (const s of this.slashes) drawSlash(g, s);
    this.drawRings(g, false);
    this.drawSparks(g);
    g.globalCompositeOperation = 'source-over';
    this.drawCloth(g);
    for (const p of this.popups) {
      const k = p.t / POPUP_LIFE;
      g.globalAlpha = Math.min(1, (1 - k) * 2.5);
      const pop = 1 + Math.max(0, 1 - p.t / 6) * 0.6;
      drawText(g, p.text, p.x, p.y - 16 * (1 - (1 - k) ** 2), {
        color: p.color,
        scale: p.scale * pop,
        align: 'center',
      });
    }
    g.globalAlpha = 1;
    g.restore();
    this.drawRain(g, world, camX);
  }

  private drawSteam(g: Ctx): void {
    const puff = steamSprite();
    for (const p of this.particles) {
      if (p.kind !== 'steam') continue;
      const k = p.t / p.life;
      const r = p.size * (1 + k * 2.6);
      g.globalAlpha = 0.2 * Math.sin(Math.PI * k);
      g.drawImage(puff, p.x - r, p.y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }

  private drawRings(g: Ctx, ground: boolean): void {
    for (const r of this.rings) {
      if (r.flat < 1 !== ground) continue;
      const k = r.t / r.life;
      const radius = r.radius * (1 - (1 - k) ** 3) + 2;
      g.strokeStyle = r.color;
      for (const [width, alpha] of [
        [5, 0.22],
        [1.6, 0.85],
      ]) {
        // prettier-ignore
        g.globalAlpha = alpha * (1 - k);
        g.lineWidth = width * (1 - k * 0.7);
        g.beginPath();
        g.ellipse(r.x, r.y, radius, radius * r.flat, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  private drawCloth(g: Ctx): void {
    for (const p of this.particles) {
      if (p.kind !== 'cloth') continue;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.t * 0.17 * (p.size - 3.4) + p.size * 7);
      // 裏返りながら舞う
      g.scale(1, Math.cos(p.t * 0.23 + p.size * 5));
      g.globalAlpha = Math.min(1, (p.life - p.t) / 16);
      const s = p.size;
      g.fillStyle = p.color;
      g.beginPath();
      g.moveTo(-s, -s * 0.7);
      g.lineTo(s * 0.8, -s);
      g.lineTo(s, s * 0.5);
      g.lineTo(s * 0.1, s * 0.8);
      g.lineTo(-s * 0.8, s * 0.6);
      g.fill();
      g.fillStyle = 'rgba(250,230,190,0.7)';
      g.fillRect(-s * 0.7, -s * 0.2, s * 1.5, s * 0.28);
      g.fillRect(-s * 0.1, -s * 0.7, s * 0.28, s * 1.4);
      g.restore();
    }
    g.globalAlpha = 1;
  }

  private drawSparks(g: Ctx): void {
    g.lineCap = 'round';
    for (const p of this.particles) {
      if (p.kind === 'steam' || p.kind === 'cloth') continue;
      const k = 1 - p.t / p.life;
      g.globalAlpha = k;
      if (p.kind === 'ember') {
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(p.x + Math.sin(p.t * 0.09 + p.size * 9) * 2, p.y, p.size * (0.5 + k * 0.5), 0, Math.PI * 2);
        g.fill();
      } else {
        g.strokeStyle = p.color;
        g.lineWidth = p.size * (p.kind === 'debris' ? 1.8 : 1);
        const tail = p.kind === 'debris' ? 0.6 : 2.2;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.vx * tail, p.y - p.vy * tail);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  /** 雨は位置を時刻から計算し、粒子として管理しない */
  private drawRain(g: Ctx, world: World, camX: number): void {
    const theme = THEMES[world.stage.bg];
    const count = Math.round(RAIN_COUNT[perf.level] * theme.rain);
    if (!count) return;
    g.strokeStyle = theme.rainColor;
    // 奥・手前の 2 段に分け、まとめて 1 回で描く
    for (const [depth, width, length, speed] of [
      [0.7, 0.35, 7, 6.5],
      [1.25, 0.65, 14, 10],
    ]) {
      // prettier-ignore
      g.lineWidth = width;
      g.beginPath();
      for (let i = 0; i < count / 2; i++) {
        const span = VIEW_W + 60;
        const fall = VIEW_H + 40;
        const y = (((i * 73.7) % fall) + this.time * speed * (1 + (i % 5) * 0.06)) % fall;
        const x = i * 47.3 * depth - camX * depth - y * 0.18;
        const sx = (((x % span) + span) % span) - 20;
        g.moveTo(sx, y - 20);
        g.lineTo(sx - length * 0.18, y - 20 + length);
      }
      g.stroke();
    }
    // 路面に跳ねる波紋
    g.lineWidth = 0.4;
    g.beginPath();
    for (let i = 0; i < count / 7; i++) {
      const cycle = 22 + (i % 5) * 4;
      const phase = this.time + i * 13;
      const k = (phase % cycle) / cycle;
      const n = Math.floor(phase / cycle) * 31 + i * 97;
      const wx = (((n * 53.9 - camX) % VIEW_W) + VIEW_W) % VIEW_W;
      const wy = HORIZON + 10 + ((n * 29.3) % (VIEW_H - HORIZON - 14));
      if (k > 0.6) continue;
      g.moveTo(wx + 1 + k * 5, wy);
      g.ellipse(wx, wy, 1 + k * 5, 0.4 + k * 1.5, 0, 0, Math.PI * 2);
    }
    g.stroke();
  }
}

/** 画面を横切る紅蓮の波。太さが広がってから細く消える */
function drawBeam(g: Ctx, b: Beam, camX: number): void {
  const k = b.t / BEAM_LIFE;
  const half = 40 * Math.min(1, b.t / 5) * (1 - k) ** 0.7;
  const grad = g.createLinearGradient(0, b.y - half, 0, b.y + half);
  grad.addColorStop(0, 'rgba(255,30,20,0)');
  grad.addColorStop(0.3, 'rgba(255,80,20,0.75)');
  grad.addColorStop(0.5, 'rgba(255,244,200,0.95)');
  grad.addColorStop(0.7, 'rgba(255,80,20,0.75)');
  grad.addColorStop(1, 'rgba(255,30,20,0)');
  g.globalAlpha = 1 - k * 0.6;
  g.fillStyle = grad;
  g.beginPath();
  for (let i = 0; i <= 20; i++) {
    const x = camX - 10 + i * 17;
    g.lineTo(x, b.y - half * (0.8 + 0.2 * Math.sin(i * 1.7 + b.t * 0.9)));
  }
  for (let i = 20; i >= 0; i--) {
    const x = camX - 10 + i * 17;
    g.lineTo(x, b.y + half * (0.8 + 0.2 * Math.sin(i * 2.1 - b.t * 0.8)));
  }
  g.fill();
  g.globalAlpha = 1;
}

/** 三日月形の軌跡。先端へ向かって太くなり、時間とともに後ろから消える */
/** 蹴り足にまとう炎。腿から足先へ向かうほど大きく、後ろ上へなびく */
function drawFlameLeg(g: Ctx, p: Player, leg: readonly number[], power: number, time: number): void {
  const [hipX, hipY, footX, footY] = leg;
  const TONGUES = 9;
  g.save();
  g.translate(p.x, p.z - p.y);
  g.scale(p.face * CHAR_SIZE, CHAR_SIZE);
  for (const [size, color] of [
    [1, 'rgba(255,58,20,0.5)'],
    [0.68, 'rgba(255,130,30,0.6)'],
    [0.36, 'rgba(255,214,110,0.75)'],
  ] as const) {
    g.fillStyle = color;
    g.globalAlpha = power;
    for (let i = 0; i < TONGUES; i++) {
      const along = 0.3 + (0.75 * i) / (TONGUES - 1);
      const x = hipX + (footX - hipX) * along;
      const y = -(hipY + (footY - hipY) * along);
      const flicker = 0.75 + 0.25 * Math.sin(time * 1.7 + i * 2.3);
      const w = (2.5 + along * 3.5) * size * (0.4 + 0.6 * power);
      const h = (6 + along * 16) * size * flicker * power;
      const lean = h * (0.75 + 0.25 * Math.sin(time * 0.9 + i));
      g.beginPath();
      g.moveTo(x + w, y + w * 0.4);
      g.quadraticCurveTo(x + w * 0.9, y - h * 0.45, x - lean, y - h);
      g.quadraticCurveTo(x - w * 0.9, y - h * 0.35, x - w, y + w * 0.4);
      g.quadraticCurveTo(x, y + w * 1.4, x + w, y + w * 0.4);
      g.fill();
    }
  }
  g.restore();
}

function drawSlash(g: Ctx, s: Slash): void {
  const k = s.t / s.life;
  const head = Math.min(1, 0.35 + k * 1.9);
  const tail = Math.max(0, k * 1.5 - 0.5);
  if (tail >= head) return;
  const STEPS = 14;
  const at = (i: number) => s.from + (s.to - s.from) * (tail + ((head - tail) * i) / STEPS);
  g.save();
  g.translate(s.owner.x, s.owner.z - s.owner.y);
  g.scale(s.face * CHAR_SIZE, CHAR_SIZE);
  g.translate(s.cx, -s.cy);
  for (const [grow, alpha, color] of [
    [1.5, 0.28, s.color],
    [1, 0.6, s.color],
    [0.4, 0.9, '#ffffff'],
  ] as const) {
    // prettier-ignore
    g.globalAlpha = alpha * (1 - k * k);
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i <= STEPS; i++) {
      const a = at(i);
      g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * s.rx, Math.sin(a) * s.ry);
    }
    for (let i = STEPS; i >= 0; i--) {
      const a = at(i);
      const inner = s.width * grow * Math.sin(Math.PI * (i / STEPS) ** 1.6);
      g.lineTo(Math.cos(a) * (s.rx - inner), Math.sin(a) * Math.max(0, s.ry - inner * 0.8));
    }
    g.fill();
  }
  g.restore();
}

let steam: HTMLCanvasElement | null = null;
function steamSprite(): HTMLCanvasElement {
  if (steam) return steam;
  steam = document.createElement('canvas');
  steam.width = steam.height = 64;
  const g = steam.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(210,215,240,1)');
  grad.addColorStop(1, 'rgba(210,215,240,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return steam;
}
