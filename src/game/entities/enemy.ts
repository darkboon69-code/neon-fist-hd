import { playSe } from '../../engine/audio/audio';
import { ENEMY_FRAME } from '../config';
import { ENEMIES, type EnemyDef, type EnemyId } from '../data/enemies';
import { randomRange } from '../random';
import type { DamageInfo, HitResult, Move } from '../types';
import type { World } from '../world';
import type { Boss } from './boss';
import { Fighter } from './fighter';
import type { Player } from './player';

export type Foe = Enemy | Boss;

const DOWN_STATES = ['lie', 'air', 'getup', 'dying'];
const HURT_FRAMES = 18;

export class Enemy extends Fighter {
  readonly kind = 'enemy';
  readonly isBoss = false;
  readonly finalForm = true;
  readonly form = 1;
  readonly forms = 1;
  readonly d: EnemyDef;
  readonly name: string;
  power: number;
  def: number;
  score: number;
  credits: number;
  killCounted = false;
  /** 攻撃役に選ばれている（同時に攻める人数を絞るため） */
  engaged = false;
  /** 投げられて飛んでいる間、巻き込んだ相手を記録する */
  thrown: { hit: Set<unknown> } | null = null;

  private speed: number;
  private cool: number;
  /** 待機位置のばらつき */
  private slot: number;
  private poise = 0;
  /** 攻撃後に離れる残りフレーム */
  retreatT = 0;
  /** 予備動作の後に出す技。予備動作の絵を技ごとに変えるため、始めに決めておく */
  next: Move | null = null;
  private evadeCool = 0;

  constructor(
    readonly type: EnemyId,
    x: number,
    z: number,
    overrides: { hp?: number; atk?: number } = {},
  ) {
    const d = ENEMIES[type];
    super(d.sheet, x, z);
    this.d = d;
    this.name = d.name;
    this.maxHp = this.hp = overrides.hp || d.hp;
    this.power = overrides.atk || d.atk;
    this.def = d.def;
    this.speed = randomRange(...d.speed);
    this.score = d.score;
    this.credits = d.credits;
    this.hurtW = d.hurtW;
    this.hurtH = d.hurtH;
    this.cool = randomRange(30, 80);
    this.slot = randomRange(-1, 1);
    this.lieTime = 46;
    this.face = -1;
  }

  get big(): boolean {
    return !!this.d.big;
  }

  canBeGrabbed(): boolean {
    if (this.dead || this.y > 0 || this.invuln > 0) return false;
    if (!['idle', 'walk', 'hurt', 'windup'].includes(this.state)) return false;
    return !this.d.grabBelow || this.hp <= this.maxHp * this.d.grabBelow;
  }

  override takeHit(hit: DamageInfo): HitResult {
    if (!this.d.poise || this.state === 'grabbed') return super.takeHit(hit);
    // 巨漢はダメージが蓄積するまで吹き飛ばず、攻撃中は怯まない
    this.poise += hit.dmg;
    if (this.hp - hit.dmg <= 0 || this.poise >= this.d.poise) {
      this.poise = 0;
      return super.takeHit({ ...hit, down: true, launch: Math.min(hit.launch || 2.2, 2.8) });
    }
    if (this.state === 'windup' || this.state === 'attack') {
      this.hp -= hit.dmg;
      this.flash = 4;
      return 'hit';
    }
    return super.takeHit({ ...hit, launch: 0, kb: hit.kb * 0.5 });
  }

  update(world: World): void {
    if (this.poise > 0) this.poise -= 0.12;
    if (this.evadeCool > 0) this.evadeCool--;
    if (this.retreatT > 0) this.retreatT--;
    if (!this.updateDamageStates(world, HURT_FRAMES)) this.updateAction(world);
    if (this.state !== 'air') this.thrown = null;
    if (this.cool > 0) this.cool--;
    this.physics(world);
    this.advance();
  }

  private updateAction(world: World): void {
    const { player } = world;
    switch (this.state) {
      case 'idle':
      case 'walk':
        if (!this.tryEvade(player)) this.think(player, world);
        break;
      case 'windup':
        this.vx = this.vz = 0;
        if (this.t >= this.d.windup) this.beginAttack();
        break;
      case 'attack':
        this.attacking(world);
        break;
      case 'evade':
        if (this.y === 0) {
          this.vx = 0;
          this.cool = Math.min(this.cool, 20);
          this.setState('idle');
        }
        break;
      case 'grabbed':
        this.vx = this.vz = 0;
        if (player.held !== this) this.setState('idle');
        break;
    }
  }

  private pickMove(): Move {
    let roll = Math.random();
    return (this.d.moves.find(([weight]) => (roll -= weight) < 0) || this.d.moves[0])[1];
  }

  private beginAttack(): void {
    const move = this.next ?? this.pickMove();
    this.next = null;
    this.startAttack(move);
    this.vx = this.face * (move.lunge || 0);
    if (move.leap) {
      this.vx = this.face * move.leap[0];
      this.vy = move.leap[1];
      this.y = 0.1;
    }
    playSe('swing');
  }

  private attacking(world: World): void {
    const { move, t } = this.attack!;
    if (move.shake && t === move.startup) world.shake(...move.shake);
    const finished = move.leap ? this.y === 0 && this.t > 2 : t >= move.startup + move.active + move.recovery;
    if (!finished) return;
    this.attack = null;
    this.cool = randomRange(...this.d.cool);
    this.retreatT = this.d.retreat || 0;
    if (move.leap) {
      // 飛び蹴りの着地は長めの隙にする
      this.vx = 0;
      this.setState('hurt');
      this.t = -8;
    } else this.setState('idle');
  }

  private tryEvade(player: Player): boolean {
    if (!this.d.evade || this.evadeCool > 0 || !player.attack || player.attack.t > 2) return false;
    if (Math.abs(player.x - this.x) > 56 || Math.abs(player.z - this.z) > 16) return false;
    this.evadeCool = 45;
    if (Math.random() > this.d.evade) return false;
    this.setState('evade');
    this.vx = Math.sign(this.x - player.x || 1) * 2.8;
    this.vz = 0;
    this.vy = 2;
    this.y = 0.1;
    this.invuln = 10;
    return true;
  }

  private think(player: Player, world: World): void {
    const side = this.x < player.x ? -1 : 1;
    const playerDown = player.dead || DOWN_STATES.includes(player.state);
    const attacking = this.engaged && !playerDown && this.retreatT <= 0;
    const gap = attacking ? this.d.stand * this.size : 76 + this.slot * 16 + (this.retreatT > 0 ? 20 : 0);
    const dx = player.x + side * gap - this.x;
    const dz = (attacking ? player.z : player.z + this.slot * 22) - this.z;
    this.vx = Math.abs(dx) > 3 ? Math.sign(dx) * this.speed : 0;
    this.vz = Math.abs(dz) > 2 ? Math.sign(dz) * this.speed * 0.65 : 0;
    this.face = player.x > this.x ? 1 : -1;
    this.state = this.vx || this.vz ? 'walk' : 'idle';
    const inRange = Math.abs(player.x - this.x) < this.d.range * this.size && Math.abs(player.z - this.z) < 6;
    if (attacking && this.cool <= 0 && inRange) {
      this.vx = this.vz = 0;
      // 現行版は予備動作の後に抽選する。乱数の順番を合わせるため、classic では今のままにする
      this.next = world.classic ? null : this.pickMove();
      this.setState('windup');
    }
  }

  protected override pickFrame(): number {
    const F = ENEMY_FRAME;
    const alt = (this.t >> 3) % 2;
    switch (this.state) {
      case 'walk':
        if (this.engaged) return alt ? F.approach : F.walk1;
        return alt ? F.walk1 : F.walk2;
      case 'windup':
        return F.windup;
      case 'attack':
        return this.attack!.move.frame;
      case 'evade':
      case 'getup':
        return F.guard;
      case 'grabbed':
        return F.stun;
      case 'hurt':
        return this.hurtCount >= 3 ? F.stun : F.hurt;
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
