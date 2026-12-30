import type { SheetId } from '../../assets/atlas';
import { GRAVITY, Z_MAX, Z_MIN } from '../config';
import type { DamageInfo, HitResult, Move, WorldBox } from '../types';
import type { World } from '../world';

export interface Attack<T = unknown> {
  move: Move;
  name: string;
  t: number;
  /** すでに当てた相手 */
  hit: Set<T>;
}

/** 主人公・雑魚・ボスに共通する移動、被弾、ダウンの処理 */
export class Fighter {
  y = 0;
  vx = 0;
  vz = 0;
  vy = 0;
  face = 1;
  state = 'idle';
  /** 今の state に入ってからのフレーム数 */
  t = 0;
  frame = 0;
  hp = 1;
  maxHp = 1;
  invuln = 0;
  flash = 0;
  attack: Attack | null = null;
  hurtW = 16;
  hurtH = 50;
  dead = false;
  remove = false;
  lieTime = 40;
  /** 当たり判定と間合いの倍率。描く大きさ（CHAR_SIZE）に合わせる */
  size = 1;
  minX = -Infinity;
  maxX = Infinity;
  hurtCount = 0;
  // ここから 3 つは絵を選ぶためだけに使い、ゲームの判断には使わない
  /** 進んだ距離の合計。後ずさりでは減る */
  odo = 0;
  /** 技を出したときの向き。回転技で裏返しながら進む face の代わりに使う */
  aim = 1;
  /** 最後の被弾が腹より下だった */
  hurtLow = false;

  constructor(
    readonly sheet: SheetId,
    public x: number,
    public z: number,
  ) {}

  setState(state: string): void {
    this.state = state;
    this.t = 0;
  }

  startAttack(move: Move, name = ''): void {
    this.attack = { move, name, t: 0, hit: new Set() };
    this.aim = this.face;
    this.setState('attack');
  }

  /** 攻撃の持続中だけ矩形を返す */
  hitBox(): WorldBox | null {
    if (!this.attack) return null;
    const { move, t } = this.attack;
    if (t < move.startup || t >= move.startup + move.active) return null;
    const [ox, oy, w, h] = [move.box.ox, move.box.oy, move.box.w, move.box.h].map((v) => v * this.size);
    const x0 = this.face > 0 ? this.x + ox : this.x - ox - w;
    return { x0, x1: x0 + w, y0: this.y + oy, y1: this.y + oy + h, z: this.z };
  }

  hurtBox(): WorldBox {
    const half = (this.hurtW * this.size) / 2;
    return { x0: this.x - half, x1: this.x + half, y0: this.y, y1: this.y + this.hurtH * this.size, z: this.z };
  }

  canBeHit(): boolean {
    return !this.dead && this.invuln <= 0 && !['lie', 'getup', 'dying'].includes(this.state);
  }

  takeHit(hit: DamageInfo): HitResult {
    this.hp = Math.max(0, this.hp - hit.dmg);
    this.flash = 4;
    this.attack = null;
    this.face = -hit.dir;
    this.hurtCount++;
    const airborne = this.y > 0 || this.state === 'air';
    if (this.hp <= 0 || hit.launch || hit.down || airborne) {
      this.vx = hit.dir * Math.max(1.2, hit.kb);
      this.vy = hit.launch || (airborne ? 2 : 2.6);
      this.y = Math.max(this.y, 0.1);
      this.setState('air');
    } else {
      this.vx = hit.dir * hit.kb;
      this.setState('hurt');
    }
    return 'hit';
  }

  protected physics(world: World): void {
    this.x += this.vx;
    this.z += this.vz;
    this.odo += Math.hypot(this.vx, this.vz) * (this.vx * this.face < 0 ? -1 : 1);
    if (this.y > 0 || this.vy > 0) {
      this.vy -= GRAVITY;
      this.y += this.vy;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.onLand(world);
      }
    }
    if (this.y === 0 && this.state !== 'walk' && this.state !== 'dash') this.vx *= 0.82;
    this.z = Math.min(Z_MAX, Math.max(Z_MIN, this.z));
    if (this.x < this.minX) {
      this.x = this.minX;
      if (this.state === 'air') this.vx = Math.abs(this.vx) * 0.5;
    }
    if (this.x > this.maxX) {
      this.x = this.maxX;
      if (this.state === 'air') this.vx = -Math.abs(this.vx) * 0.5;
    }
    if (this.invuln > 0) this.invuln--;
    if (this.flash > 0) this.flash--;
  }

  protected onLand(world: World): void {
    if (this.state !== 'air') return;
    world.dust(this.x, this.z);
    this.setState('lie');
    this.vx *= 0.4;
  }

  /** 被弾・ダウン系の状態を進める。処理したら true */
  protected updateDamageStates(world: World, hurtTime: number): boolean {
    switch (this.state) {
      case 'hurt':
        if (this.t >= hurtTime) {
          this.setState('idle');
          this.hurtCount = 0;
        }
        return true;
      case 'air':
        return true;
      case 'lie':
        if (this.t >= this.lieTime) {
          if (this.hp <= 0) this.onDefeated(world);
          else this.setState('getup');
        }
        return true;
      case 'getup':
        if (this.t >= 10) {
          this.invuln = 45;
          this.hurtCount = 0;
          this.setState('idle');
        }
        return true;
      case 'dying':
        if (this.t >= 40) this.remove = true;
        return true;
      default:
        return false;
    }
  }

  protected onDefeated(_world: World): void {
    this.dead = true;
    this.setState('dying');
  }

  /** 点滅表示 */
  visible(): boolean {
    if (this.state === 'dying') return (this.t >> 2) % 2 === 0;
    return this.invuln > 0 ? (this.invuln >> 2) % 2 === 0 : true;
  }

  /** 状態を 1 フレーム進める共通の後処理 */
  protected advance(): void {
    this.tick();
    this.frame = this.pickFrame();
  }

  protected tick(): void {
    if (this.attack) this.attack.t++;
    this.t++;
  }

  protected pickFrame(): number {
    return 0;
  }
}
