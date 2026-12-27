import { playSe, playVoice } from '../../engine/audio/audio';
import type { InputState, Presses } from '../../engine/input';
import { GRAB, PLAYER, PLAYER_FRAME, PLAYER_MOVES, SP_MULT_PER_LV, WEAPONS, Z_MIN, type WeaponId } from '../config';
import type { Progress } from '../progress';
import type { DamageInfo, HitResult, Move, WorldBox } from '../types';
import type { World } from '../world';
import type { Foe } from './enemy';
import { Fighter } from './fighter';

const COMBO = ['jab', 'straight', 'upper'] as const;
/** 方向キーの 2 度押しをダッシュとみなす間隔 */
const DOUBLE_TAP_FRAMES = 14;
const HURT_FRAMES = 16;
const SP_STATES = ['idle', 'walk', 'dash', 'hurt', 'attack', 'grab'];
const WEAPON_MOVES = ['jab', 'straight', 'dashAtk'];

export class Player extends Fighter {
  readonly kind = 'player';
  power: number;
  special: Move;
  skills: Progress['skills'];
  lives = PLAYER.lives;
  weapon: { type: WeaponId; dur: number } | null = null;
  gameOver = false;

  /** 掴んでいる敵 */
  held: Foe | null = null;
  private grabCool = 0;
  private knees = 0;
  private kneeT = 0;

  private comboStep = -1;
  private comboWindow = 0;
  /** 先行入力の残りフレーム */
  private buf = { atk: 0, jmp: 0, sp: 0 };
  private airAttackUsed = false;
  private airSpinUsed = false;

  private clock = 0;
  private prevDx = 0;
  private lastTapDir = 0;
  private lastReleaseT = -99;
  private dashLatch = false;
  private dashing = false;

  constructor(x: number, z: number, progress: Progress) {
    super('player', x, z);
    const { upgrades } = progress;
    this.maxHp = this.hp = PLAYER.hp + PLAYER.hpPerLv * upgrades.hp;
    this.power = PLAYER.atk + PLAYER.atkPerLv * upgrades.atk;
    this.special = { ...PLAYER_MOVES.special, mult: PLAYER_MOVES.special.mult + SP_MULT_PER_LV * upgrades.sp };
    this.skills = progress.skills;
    this.hurtW = PLAYER.hurtW;
    this.hurtH = PLAYER.hurtH;
    this.lieTime = 36;
  }

  override canBeHit(): boolean {
    return this.state !== 'sp' && super.canBeHit();
  }

  override hitBox(): WorldBox | null {
    const box = super.hitBox();
    if (box && this.weapon && this.attack && WEAPON_MOVES.includes(this.attack.name)) {
      const { reach } = WEAPONS[this.weapon.type];
      if (this.face > 0) box.x1 += reach;
      else box.x0 -= reach;
    }
    return box;
  }

  override takeHit(hit: DamageInfo): HitResult {
    this.release();
    const result = super.takeHit(hit);
    this.comboStep = -1;
    this.buf.atk = this.buf.jmp = 0;
    return result;
  }

  update(world: World, input: InputState, presses: Presses): void {
    this.clock++;
    if (presses.atk) this.buf.atk = 8;
    if (presses.jmp) this.buf.jmp = 6;
    if (presses.sp) this.buf.sp = 8;
    this.detectDoubleTap(input.dx);
    this.dashing = (input.held.dash || this.dashLatch) && input.dx !== 0;

    if (this.buf.sp) {
      if (SP_STATES.includes(this.state) && this.y === 0) this.doSpecial(world);
      else if (this.state === 'jump' && this.skills.airSpin && !this.airSpinUsed) {
        this.airSpinUsed = true;
        this.doSpecial(world);
      }
    }
    if (this.state === 'lie' && this.skills.rise && this.hp > 0 && this.t > 6 && this.buf.atk) {
      this.buf.atk = 0;
      this.startAttack(PLAYER_MOVES.rise, 'rise');
      this.invuln = 24;
      this.vx = 0;
      playSe('special');
    }
    if (this.grabCool > 0) this.grabCool--;

    if (!this.updateDamageStates(world, HURT_FRAMES)) this.updateAction(world, input);

    for (const key of ['atk', 'jmp', 'sp'] as const) if (this.buf[key] > 0) this.buf[key]--;
    if (this.comboWindow > 0) this.comboWindow--;
    else if (this.state !== 'attack') this.comboStep = -1;
    this.physics(world);
    this.advance();
  }

  private updateAction(world: World, input: InputState): void {
    switch (this.state) {
      case 'idle':
      case 'walk':
      case 'dash':
        this.ground(world, input);
        break;
      case 'attack':
        this.attacking();
        break;
      case 'jump':
        this.jumping();
        break;
      case 'grab':
        this.grabbing(world, input);
        break;
      case 'throw':
        this.vx = this.vz = 0;
        if (this.t >= 16) this.setState('idle');
        break;
      case 'land':
        if (this.t >= 4) this.setState('idle');
        break;
      case 'pickup':
        this.vx = this.vz = 0;
        if (this.t >= 10) this.setState('idle');
        break;
      case 'sp':
        this.spinning();
        break;
    }
  }

  private detectDoubleTap(dx: number): void {
    if (
      dx !== 0 &&
      this.prevDx === 0 &&
      dx === this.lastTapDir &&
      this.clock - this.lastReleaseT <= DOUBLE_TAP_FRAMES
    ) {
      this.dashLatch = true;
    }
    if (dx === 0 && this.prevDx !== 0) {
      this.lastTapDir = this.prevDx;
      this.lastReleaseT = this.clock;
      this.dashLatch = false;
    }
    if (dx !== 0 && this.prevDx !== 0 && dx !== this.prevDx) this.dashLatch = false;
    this.prevDx = dx;
  }

  private ground(world: World, input: InputState): void {
    const speed = this.dashing ? PLAYER.dashX : PLAYER.spdX;
    if (this.buf.jmp) {
      this.buf.jmp = 0;
      this.vx = input.dx * speed;
      this.vz = input.dz * PLAYER.spdZ * 0.6;
      this.vy = PLAYER.jumpV;
      this.y = 0.1;
      this.airAttackUsed = this.airSpinUsed = false;
      this.setState('jump');
      playSe('jump');
      return;
    }
    if (this.buf.atk) {
      this.buf.atk = 0;
      if (world.tryPickup(this)) {
        this.setState('pickup');
      } else if (this.dashing) {
        this.vx = this.face * 3.4;
        this.vz = 0;
        this.startAttack(PLAYER_MOVES.dashAtk, 'dashAtk');
        this.dashLatch = false;
        playSe('swing');
      } else this.nextCombo();
      return;
    }
    this.vx = input.dx * speed;
    this.vz = input.dz * PLAYER.spdZ;
    if (input.dx) this.face = input.dx;
    // 歩行アニメを続けるため、state を変えても t は戻さない
    this.state = input.dx || input.dz ? (this.dashing ? 'dash' : 'walk') : 'idle';
    if (input.dx && !this.dashing && this.grabCool <= 0) this.tryGrab(world);
  }

  private tryGrab(world: World): void {
    let target: Foe | null = null;
    let nearest = Infinity;
    for (const foe of world.enemies()) {
      const dist = (foe.x - this.x) * this.face;
      const reach = GRAB.dx + (foe.big ? 8 : 0);
      if (dist < 0 || dist > reach || Math.abs(foe.z - this.z) > GRAB.dz || dist >= nearest || !foe.canBeGrabbed())
        continue;
      target = foe;
      nearest = dist;
    }
    if (!target) return;
    this.held = target;
    target.attack = null;
    target.vx = target.vz = 0;
    target.setState('grabbed');
    this.vx = this.vz = 0;
    this.knees = this.kneeT = 0;
    this.comboStep = -1;
    this.setState('grab');
    playSe('pickup');
  }

  private release(): void {
    if (this.held?.state === 'grabbed') this.held.setState('idle');
    this.held = null;
    this.grabCool = GRAB.cooldown;
  }

  private grabbing(world: World, input: InputState): void {
    const foe = this.held;
    this.vx = this.vz = 0;
    if (!foe || foe.dead || foe.state !== 'grabbed' || this.t > GRAB.hold) {
      this.release();
      this.setState('idle');
      return;
    }
    foe.x = this.x + this.face * (foe.big ? 27 : 20);
    foe.z = Math.max(this.z - 0.2, Z_MIN);
    foe.face = -this.face;
    if (this.kneeT > 0) {
      this.kneeT--;
      return;
    }
    if (!this.buf.atk) return;
    this.buf.atk = 0;
    if (input.dx || input.dz || this.knees >= GRAB.knees) {
      const dir = input.dx || this.face;
      this.face = dir;
      foe.x = this.x + dir * 16;
      this.held = null;
      this.grabCool = GRAB.cooldown;
      this.setState('throw');
      world.throwEnemy(this, foe, dir);
    } else {
      this.knees++;
      this.kneeT = 12;
      this.t = 0;
      world.kneeEnemy(this, foe);
    }
  }

  private nextCombo(): void {
    this.comboStep = (this.comboStep + 1) % COMBO.length;
    const name = COMBO[this.comboStep];
    this.vx = this.face * 0.6;
    this.vz = 0;
    this.startAttack(PLAYER_MOVES[name], name);
    this.comboWindow = 0;
    playSe('swing');
  }

  private attacking(): void {
    const attack = this.attack!;
    const { move, name, t } = attack;
    const chainable = name === 'jab' || name === 'straight';
    if (name !== 'dashAtk') this.vx *= 0.7;
    if (this.buf.atk && chainable && t >= move.startup + move.active) {
      this.buf.atk = 0;
      this.nextCombo();
    } else if (t >= move.startup + move.active + move.recovery) {
      this.attack = null;
      if (chainable) this.comboWindow = 16;
      else this.comboStep = -1;
      this.setState('idle');
    }
  }

  private jumping(): void {
    if (!this.buf.atk || this.airAttackUsed) return;
    this.buf.atk = 0;
    this.airAttackUsed = true;
    // state は jump のまま攻撃判定だけを持たせる
    this.attack = { move: PLAYER_MOVES.jumpKick, name: 'jumpKick', t: 0, hit: new Set() };
    playSe('swing');
  }

  protected override onLand(world: World): void {
    if (this.state !== 'jump') {
      super.onLand(world);
      return;
    }
    this.attack = null;
    this.vx = 0;
    this.vz = 0;
    this.setState('land');
    world.dust(this.x, this.z);
  }

  private doSpecial(world: World): void {
    this.buf.sp = 0;
    if (this.held) this.release();
    this.hp = Math.max(1, this.hp - Math.round(this.maxHp * PLAYER.spCostRatio));
    this.vx = this.vz = 0;
    this.startAttack(this.special, 'special');
    this.state = 'sp';
    world.shake(2, 6);
    playSe('special');
    playVoice('special');
  }

  private spinning(): void {
    const { move, t } = this.attack!;
    if (this.y === 0) this.vx = this.vz = 0;
    if (this.t % 5 === 0) this.face = -this.face;
    if (t >= move.startup + move.active + move.recovery) {
      this.attack = null;
      this.comboStep = -1;
      this.setState(this.y > 0 ? 'jump' : 'idle');
      this.airAttackUsed = true;
    }
  }

  protected override onDefeated(world: World): void {
    if (this.lives > 0) {
      this.lives--;
      world.livesLost++;
      this.hp = this.maxHp;
      this.invuln = 120;
      this.setState('getup');
      world.flashBanner('REVIVE!', 60);
    } else {
      this.dead = true;
      this.gameOver = true;
      this.setState('dying');
    }
  }

  protected override updateDamageStates(world: World, hurtTime: number): boolean {
    // 主人公は倒れても画面から消さない
    return this.state === 'dying' || super.updateDamageStates(world, hurtTime);
  }

  protected override pickFrame(): number {
    const F = PLAYER_FRAME;
    switch (this.state) {
      case 'walk':
        return (this.t >> 3) % 2 ? F.walk1 : F.walk2;
      case 'dash':
        return (this.t >> 2) % 2 ? F.dash : F.walk1;
      case 'attack':
        return this.attack ? this.attack.move.frame : F.idle;
      case 'jump':
        return this.attack ? F.jumpKick : F.dash;
      case 'sp':
        return F.spin;
      case 'pickup':
      case 'getup':
        return F.grab;
      case 'grab':
        return this.kneeT > 5 ? F.walk1 : F.grab;
      case 'throw':
        return F.straight;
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
