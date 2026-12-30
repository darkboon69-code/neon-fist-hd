import { playSe } from '../../engine/audio/audio';
import { BOSS_FRAME, VIEW_W } from '../config';
import { BOSS_ATTACKS, BOSS_WINDUP, BOSSES, type BossDef, type BossId, type BossMoveId } from '../data/enemies';
import { randomRange } from '../random';
import type { DamageInfo, HitResult, Move } from '../types';
import type { World } from '../world';
import { Fighter } from './fighter';
import { Shockwave } from './objects';
import type { Player } from './player';

const HURT_FRAMES = 10;
/** 被弾しても動作が止まらない状態 */
const ARMORED_STATES = ['attack', 'windup', 'charge', 'chargeWindup', 'backstep'];
const CHARGE_SPEED = 3.4;

export class Boss extends Fighter {
  readonly kind = 'enemy';
  readonly isBoss = true;
  readonly big = false;
  readonly d: BossDef;
  readonly name: string;
  power: number;
  def: number;
  score: number;
  credits: number;
  killCounted = false;
  thrown: { hit: Set<unknown> } | null = null;
  form = 1;
  forms: number;
  /** 難易度・ウェーブによる倍率。第 2 形態にも掛ける */
  scale = { hp: 1, atk: 1 };

  private speed: number;
  private cool = 60;
  private poise = 0;
  private reinforced = false;
  /** 予備動作の後に出す技 */
  next: Exclude<BossMoveId, 'kick'> = 'swing';
  private chargeDist = 0;

  constructor(
    readonly type: BossId,
    x: number,
    z: number,
  ) {
    const d = BOSSES[type];
    super(d.sheet, x, z);
    this.d = d;
    this.name = d.name;
    this.forms = d.forms || 1;
    this.maxHp = this.hp = d.hp;
    this.power = d.power;
    this.def = d.def;
    this.speed = d.speed;
    this.score = d.score;
    this.credits = d.credits;
    this.hurtW = d.hurtW;
    this.hurtH = d.hurtH;
    this.lieTime = 54;
    this.face = -1;
  }

  canBeGrabbed(): boolean {
    return false;
  }

  get finalForm(): boolean {
    return this.form >= this.forms;
  }

  override takeHit(hit: DamageInfo): HitResult {
    if (this.state === 'guard' && hit.dir === -this.face) {
      this.hp = Math.max(1, this.hp - Math.max(1, Math.round(hit.dmg * 0.2)));
      this.flash = 2;
      return 'guard';
    }
    this.poise += hit.dmg + (hit.launch ? 12 : 0);
    if (this.hp - hit.dmg <= 0 || this.poise >= this.d.poise) {
      this.poise = 0;
      super.takeHit({ ...hit, down: true, launch: hit.launch || 2.4 });
      return 'down';
    }
    this.hp -= hit.dmg;
    this.flash = 4;
    if (!ARMORED_STATES.includes(this.state)) {
      this.attack = null;
      if (Math.random() < this.d.guard && this.state !== 'hurt') {
        this.setState('guard');
        return 'hit';
      }
      this.vx = hit.dir * hit.kb * 0.4;
      this.face = -hit.dir;
      this.setState('hurt');
    }
    return 'hit';
  }

  protected override onDefeated(world: World): void {
    if (this.finalForm) {
      super.onDefeated(world);
      return;
    }
    this.form++;
    this.maxHp = this.hp = Math.round(this.d.hp2! * this.scale.hp);
    this.power = this.d.power2! * this.scale.atk;
    this.speed = this.d.speed2!;
    this.poise = 0;
    this.reinforced = false;
    this.cool = 70;
    this.setState('getup');
    world.shake(4, 12);
    world.hooks.banner('FINAL FORM', '総帥、本気になる', 90);
    playSe('special');
  }

  update(world: World): void {
    if (!this.updateDamageStates(world, HURT_FRAMES)) this.updateAction(world);
    if (this.poise > 0) this.poise -= 0.15;
    if (this.cool > 0) this.cool--;
    if (!this.reinforced && this.hp > 0 && this.hp <= this.maxHp / 2) {
      this.reinforced = true;
      world.director.spawnReinforcement();
    }
    this.physics(world);
    if (this.state === 'lie' && this.t === 0) world.shake(3, 6);
    this.advance();
  }

  private updateAction(world: World): void {
    switch (this.state) {
      case 'idle':
      case 'walk':
        this.think(world.player);
        break;
      case 'guard':
        this.vx = this.vz = 0;
        if (this.t >= 36) this.setState('idle');
        break;
      case 'taunt':
        this.vx = this.vz = 0;
        if (this.t >= 50) this.setState('idle');
        break;
      case 'windup':
        this.vx = this.vz = 0;
        if (this.t >= BOSS_WINDUP[this.next] * this.d.windup) {
          this.swing(this.next === 'twin' ? BOSS_ATTACKS.twin1 : BOSS_ATTACKS[this.next]);
        }
        break;
      case 'chargeWindup':
        this.vx = this.vz = 0;
        if (this.t >= 22) {
          this.startAttack(BOSS_ATTACKS.charge);
          this.state = 'charge';
          this.chargeDist = 0;
          playSe('swing');
        }
        break;
      case 'charge':
        this.charging(world);
        break;
      case 'attack':
        this.attacking(world);
        break;
      case 'backstep':
        if (this.y === 0) {
          this.vx = 0;
          this.setState('idle');
        }
        break;
    }
  }

  private swing(move: Move): void {
    this.startAttack(move);
    this.vx = this.face * (move.lunge || 0);
    playSe(move.spin ? 'special' : 'swing');
  }

  private charging(world: World): void {
    this.vx = this.face * CHARGE_SPEED;
    this.chargeDist += CHARGE_SPEED;
    if (this.t % 6 === 0) world.dust(this.x - this.face * 13, this.z);
    const atEdge = this.face > 0 ? this.x >= world.camX + VIEW_W - 20 : this.x <= world.camX + 20;
    if (this.chargeDist > 200 || atEdge) {
      this.attack = null;
      this.vx = 0;
      this.cool = randomRange(40, 70);
      this.setState('idle');
    }
  }

  private attacking(world: World): void {
    const attack = this.attack!;
    const { move, t } = attack;
    if (move.spin) {
      if (t % 5 === 0) this.face = -this.face;
      if (t < move.startup + move.active) {
        this.vx = Math.sign(world.player.x - this.x) * 1.3;
        // 回転の後半でもう一度当たるようにする
        if (t === move.startup + 12) attack.hit.clear();
      }
    }
    if (t === move.startup) {
      if (move.shake) world.shake(...move.shake);
      if (move.frame === BOSS_FRAME.slam) world.dust(this.x + this.face * 34, this.z);
      if (move.wave) {
        for (const dir of [1, -1]) world.hazards.push(new Shockwave(this, this.x + dir * 24, this.z, dir));
        playSe('hitHeavy');
      }
    }
    if (t < move.startup + move.active + move.recovery) return;
    if (move === BOSS_ATTACKS.twin1) {
      this.swing(BOSS_ATTACKS.twin2);
      return;
    }
    this.attack = null;
    this.cool = randomRange(...this.d.cool);
    if (this.d.backstep && Math.random() < this.d.backstep) {
      this.setState('backstep');
      this.vx = -this.face * 3;
      this.vy = 2.2;
      this.y = 0.1;
    } else this.setState(Math.random() < 0.15 ? 'taunt' : 'idle');
  }

  private pickMove(dist: number): BossMoveId {
    const weights = (this.form > 1 && this.d.moves2) || this.d.moves;
    const options = (Object.entries(weights) as [BossMoveId, number][]).filter(
      ([id]) => id !== 'kick' || dist < 42 * this.size,
    );
    let roll = Math.random() * options.reduce((sum, [, w]) => sum + w, 0);
    return (options.find(([, w]) => (roll -= w) < 0) || options[0])[0];
  }

  private think(player: Player): void {
    const dx = player.x - this.x;
    const dist = Math.abs(dx);
    const dz = player.z - this.z;
    this.face = dx > 0 ? 1 : -1;
    const playerDown = player.dead || ['lie', 'air', 'getup', 'dying'].includes(player.state);
    if (this.cool <= 0 && !playerDown) {
      if (dist > 105 && Math.abs(dz) < 10 && Math.random() < 0.6) {
        this.vx = this.vz = 0;
        if (this.form > 1 && this.d.moves2?.quake && Math.random() < 0.5) {
          this.next = 'quake';
          this.setState('windup');
        } else this.setState('chargeWindup');
        return;
      }
      if (dist < 57 * this.size && Math.abs(dz) < 8) {
        this.vx = this.vz = 0;
        const id = this.pickMove(dist);
        if (id === 'kick') this.swing(BOSS_ATTACKS.kick);
        else {
          this.next = id;
          this.setState('windup');
        }
        return;
      }
    }
    const goal = player.x - Math.sign(dx || 1) * 45 * this.size;
    this.vx = Math.abs(goal - this.x) > 4 ? Math.sign(goal - this.x) * this.speed : 0;
    this.vz = Math.abs(dz) > 2 ? Math.sign(dz) * this.speed * 0.72 : 0;
    this.state = this.vx || this.vz ? 'walk' : 'idle';
  }

  protected override pickFrame(): number {
    const F = BOSS_FRAME;
    switch (this.state) {
      case 'walk':
        return (this.t >> 3) % 2 ? F.walk1 : F.walk2;
      case 'windup':
        return F.raise;
      case 'chargeWindup':
        return (this.t >> 2) % 2 ? F.charge : F.taunt;
      case 'charge':
        return F.charge;
      case 'attack':
        return this.attack!.move.frame;
      case 'guard':
      case 'getup':
      case 'backstep':
        return F.guard;
      case 'taunt':
        return F.taunt;
      case 'hurt':
        return F.hurt;
      case 'air':
        return this.vy > 0 ? F.hurt : F.down;
      case 'lie':
      case 'dying':
        return F.down;
      default:
        return F.idle;
    }
  }
}
