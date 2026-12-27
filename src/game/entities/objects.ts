// 戦わないもの: 壊せる小物・アイテム・エフェクト・地を走る衝撃波
import { GRAVITY, ITEMS, PROP_FRAME, type ItemDef, type ItemId } from '../config';
import type { PropType } from '../data/stages';
import type { HitSpec, WorldBox } from '../types';
import type { World } from '../world';

export class Prop {
  readonly kind = 'prop';
  readonly sheet = 'props';
  readonly face = 1;
  readonly y = 0;
  readonly hurtW: number;
  readonly hurtH = 50;
  hp = 2;
  flash = 0;
  invuln = 0;
  jitter = 0;
  /** 壊れてからのフレーム数（0 は未破壊） */
  broken = 0;
  remove = false;

  constructor(
    readonly type: PropType,
    readonly x: number,
    readonly z: number,
    readonly drop: ItemId,
  ) {
    this.hurtW = type === 'drum' ? 22 : 29;
  }

  get frame(): number {
    if (this.type === 'drum') return this.broken ? PROP_FRAME.drumBroken : PROP_FRAME.drum;
    return this.broken ? PROP_FRAME.crateBroken : PROP_FRAME.crate;
  }

  canBeHit(): boolean {
    return !this.broken && this.invuln <= 0;
  }

  hurtBox(): WorldBox {
    const half = this.hurtW / 2;
    return { x0: this.x - half, x1: this.x + half, y0: 0, y1: this.hurtH, z: this.z };
  }

  hit(world: World): void {
    this.hp--;
    this.flash = 4;
    this.invuln = 8;
    this.jitter = 6;
    if (this.hp <= 0) {
      this.broken = 1;
      world.onPropBroken(this);
    }
  }

  update(): void {
    if (this.invuln > 0) this.invuln--;
    if (this.flash > 0) this.flash--;
    if (this.jitter > 0) this.jitter--;
    if (this.broken && ++this.broken > 40) this.remove = true;
  }

  visible(): boolean {
    return !this.broken || (this.broken >> 2) % 2 === 0;
  }
}

export class Item {
  readonly kind = 'item';
  readonly sheet = 'props';
  readonly face = 1;
  readonly flash = 0;
  readonly def: ItemDef;
  y = 6;
  private vy = 2.2;
  t = 0;
  remove = false;

  constructor(
    readonly type: ItemId,
    readonly x: number,
    readonly z: number,
  ) {
    this.def = ITEMS[type];
  }

  get frame(): number {
    return this.def.frame;
  }

  update(): void {
    this.t++;
    if (this.y > 0 || this.vy > 0) {
      this.vy -= GRAVITY;
      this.y = Math.max(0, this.y + this.vy);
      if (this.y === 0) this.vy = 0;
    }
  }

  visible(): boolean {
    return true;
  }
}

export class Effect {
  t = 0;
  remove = false;

  constructor(
    readonly frame: number,
    readonly x: number,
    readonly z: number,
    readonly y: number,
    readonly life: number,
  ) {}

  update(): void {
    if (++this.t >= this.life) this.remove = true;
  }
}

export class Shockwave {
  readonly move: HitSpec = { mult: 1, kb: 2, down: true };
  t = 0;
  hit = false;
  remove = false;

  constructor(
    readonly owner: { power: number },
    public x: number,
    readonly z: number,
    readonly dir: number,
  ) {}

  box(): WorldBox {
    return { x0: this.x - 9, x1: this.x + 9, y0: 0, y1: 16, z: this.z };
  }

  update(world: World): void {
    this.x += this.dir * 2.6;
    if (++this.t % 5 === 0) world.dust(this.x, this.z);
    if (this.t > 75) this.remove = true;
  }
}
