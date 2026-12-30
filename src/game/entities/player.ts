import { playSe, playVoice } from '../../engine/audio/audio';
import type { InputState, Presses } from '../../engine/input';
import {
  AURA,
  AWAKEN,
  CHAR_SIZE,
  GRAB,
  HEAL_MOTION,
  PLAYER,
  PLAYER_FRAME,
  PLAYER_MOVES,
  GRAVITY,
  SP_MULT_PER_LV,
  WEAPONS,
  Z_MIN,
  type WeaponId,
} from '../config';
import type { Progress } from '../progress';
import type { DamageInfo, HitResult, Move, WorldBox } from '../types';
import type { World } from '../world';
import type { Foe } from './enemy';
import { Fighter, type Attack } from './fighter';

type ComboMove =
  | 'jab'
  | 'straight'
  | 'highKick'
  | 'upper'
  | 'backKick'
  | 'firePunch'
  | 'fireHigh'
  | 'fireBack'
  | 'shoryuken';
const COMBO: ComboMove[] = ['jab', 'straight', 'highKick', 'backKick'];
/** 覚醒中、素手のとき */
const FIRE_COMBO: ComboMove[] = ['firePunch', 'fireHigh', 'fireBack', 'shoryuken'];
/** 続けて次の段を出せる攻撃 */
const CHAINABLE = ['jab', 'straight', 'highKick', 'firePunch', 'fireHigh', 'fireBack'];
const CLASSIC_COMBO: ComboMove[] = ['jab', 'straight', 'upper'];
/** 方向キーの 2 度押しをダッシュとみなす間隔 */
const DOUBLE_TAP_FRAMES = 14;
const HURT_FRAMES = 16;
const SP_STATES = ['idle', 'walk', 'dash', 'hurt', 'attack', 'grab'];
/** 覚醒中に、体へ炎をまとう攻撃。ハイキックは武器を持っていても素足で蹴る */
const FLAME_MOVES = [...FIRE_COMBO, 'highKick', 'dashAtk'];
const WEAPON_MOVES = ['jab', 'straight', 'backKick', 'dashAtk'];
/** 行動の速さを変えない状態（変身の長さは演出に合わせて固定） */
const FIXED_SPEED = 'awaken';

export class Player extends Fighter {
  readonly kind = 'player';
  power: number;
  special: Move;
  skills: Progress['skills'];
  lives = PLAYER.lives;
  weapon: { type: WeaponId; dur: number } | null = null;
  /** 今の攻撃で振っている武器。途中で壊れても、振り終わるまで絵を変えない */
  swinging: WeaponId | null = null;
  /** 最後に食べた物と、食べる動きの残りフレーム。見た目だけに使う */
  meal: 'nikuman' | 'ramen' = 'nikuman';
  mealT = 0;
  gameOver = false;
  /** 闘気ゲージ */
  aura = 0;
  /** 覚醒の残りフレーム */
  awakeT = 0;

  /** 掴んでいる敵 */
  held: Foe | null = null;
  /** ガレージ強化で伸びる、必殺技の締めの倍率 */
  private finishBonus: number;
  private grabCool = 0;
  private knees = 0;
  /** 膝蹴りの残りフレーム */
  kneeT = 0;

  private comboStep = -1;
  private comboWindow = 0;
  /** 先行入力の残りフレーム */
  private buf = { atk: 0, jmp: 0, sp: 0 };
  private airAttackUsed = false;
  private airSpinUsed = false;

  /** 覚醒で速くなった分の、1 フレームに満たない端数 */
  private haste = 0;
  private clock = 0;
  private prevDx = 0;
  private lastTapDir = 0;
  private lastReleaseT = -99;
  private dashLatch = false;
  private dashing = false;

  constructor(
    x: number,
    z: number,
    progress: Progress,
    /** 現行版の技だけで動かす（scripts/verify-parity.mjs 用） */
    private readonly classic = false,
  ) {
    super('player', x, z);
    const { upgrades } = progress;
    this.maxHp = this.hp = PLAYER.hp + PLAYER.hpPerLv * upgrades.hp;
    this.power = PLAYER.atk + PLAYER.atkPerLv * upgrades.atk;
    this.special = { ...PLAYER_MOVES.special, mult: PLAYER_MOVES.special.mult + SP_MULT_PER_LV * upgrades.sp };
    this.finishBonus = SP_MULT_PER_LV * upgrades.sp;
    this.skills = progress.skills;
    this.hurtW = PLAYER.hurtW;
    this.hurtH = PLAYER.hurtH;
    this.lieTime = 36;
    if (!classic) this.size = CHAR_SIZE;
  }

  override canBeHit(): boolean {
    return !['sp', 'awaken'].includes(this.state) && super.canBeHit();
  }

  get awakened(): boolean {
    return this.awakeT > 0;
  }

  get canAwaken(): boolean {
    return this.aura >= AURA.max && !this.awakened && !this.dead;
  }

  /** 移動と行動の速さの倍率 */
  get tempo(): number {
    return this.awakened ? AWAKEN.speed : 1;
  }

  /** 覚醒中の炎の技を出している */
  get flaming(): boolean {
    return this.awakened && this.state === 'attack' && !this.swinging && FLAME_MOVES.includes(this.attack?.name ?? '');
  }

  /** 食べ物に触れた。歩きや攻撃は止めない */
  eat(meal: 'nikuman' | 'ramen'): void {
    this.meal = meal;
    this.mealT = HEAL_MOTION.total;
  }

  gainAura(amount: number): void {
    if (!this.awakened) this.aura = Math.min(AURA.max, this.aura + amount);
  }

  override hitBox(): WorldBox | null {
    const box = super.hitBox();
    if (box && this.weapon && this.attack && WEAPON_MOVES.includes(this.attack.name)) {
      const reach = WEAPONS[this.weapon.type].reach * this.size;
      if (this.face > 0) box.x1 += reach;
      else box.x0 -= reach;
    }
    if (box && this.awakened && this.attack?.name === 'tatsumaki') {
      box.x0 = this.x - AWAKEN.spinReach * this.size;
      box.x1 = this.x + AWAKEN.spinReach * this.size;
    }
    if (box && this.flaming) {
      if (this.face > 0) box.x1 = Math.max(box.x1, this.x + AWAKEN.kickReach * this.size);
      else box.x0 = Math.min(box.x0, this.x - AWAKEN.kickReach * this.size);
    }
    return box;
  }

  override takeHit(hit: DamageInfo): HitResult {
    if (this.awakened && this.hp > hit.dmg) {
      // 覚醒中はひるまない
      this.hp -= hit.dmg;
      this.flash = 4;
      return 'hit';
    }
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

    if (this.awakeT > 0 && this.state !== 'sp' && --this.awakeT === 0) world.onAwakenEnd(this);
    if (presses.awake && this.canAwaken && this.y === 0 && SP_STATES.includes(this.state)) this.awaken(world);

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
      playVoice('kick');
    }
    if (this.grabCool > 0) this.grabCool--;
    if (this.mealT > 0) this.mealT--;

    // 覚醒中は行動の時計だけを速く進める。位置は 1 フレームに 1 回動かし、滑らかさを保つ
    if (this.awakened && this.state !== FIXED_SPEED) this.haste += AWAKEN.speed - 1;
    else this.haste = 0;
    this.act(world, input);
    if (this.haste >= 1) {
      this.haste--;
      this.tick();
      this.act(world, input);
    }

    for (const key of ['atk', 'jmp', 'sp'] as const) if (this.buf[key] > 0) this.buf[key]--;
    if (this.comboWindow > 0) this.comboWindow--;
    else if (this.state !== 'attack') this.comboStep = -1;
    this.physics(world);
    this.advance();
  }

  override startAttack(move: Move, name = ''): void {
    super.startAttack(move, name);
    this.swinging = this.weapon && name !== 'highKick' && name !== 'rise' ? this.weapon.type : null;
  }

  private act(world: World, input: InputState): void {
    if (!this.updateDamageStates(world, HURT_FRAMES)) this.updateAction(world, input);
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
        this.jumping(input);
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
        if (this.attack!.name === 'special') this.spinning();
        else this.rushing(world);
        break;
      case 'awaken':
        this.vx = this.vz = 0;
        if (this.t === AWAKEN.burstAt) world.awakenWave(this);
        if (this.t >= AWAKEN.transform) this.setState('idle');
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
    const boost = this.tempo;
    const speed = (this.dashing ? PLAYER.dashX : PLAYER.spdX) * boost;
    if (this.buf.jmp) {
      this.buf.jmp = 0;
      this.vx = input.dx * speed;
      this.vz = input.dz * PLAYER.spdZ * 0.6;
      this.vy = PLAYER.jumpV * (this.awakened ? AWAKEN.jump : 1);
      this.y = 0.1;
      this.airAttackUsed = this.airSpinUsed = false;
      this.setState('jump');
      playSe('jump');
      return;
    }
    if (this.buf.atk) {
      this.buf.atk = 0;
      if (world.tryPickup(this)) this.setState('pickup');
      else if (this.dashing) {
        this.vx = this.face * 3.4 * boost;
        this.vz = 0;
        this.startAttack(PLAYER_MOVES.dashAtk, 'dashAtk');
        this.dashLatch = false;
        playSe('swing');
        playVoice('attack');
      } else this.nextCombo();
      return;
    }
    this.vx = input.dx * speed;
    this.vz = input.dz * PLAYER.spdZ * boost;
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
      const reach = (GRAB.dx + (foe.big ? 8 : 0)) * this.size;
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
    if (!foe || foe.dead || foe.state !== 'grabbed' || this.t > GRAB.hold * this.tempo) {
      this.release();
      this.setState('idle');
      return;
    }
    foe.x = this.x + this.face * (foe.big ? 27 : 20) * this.size;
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
      foe.x = this.x + dir * 16 * this.size;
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
    const combo = this.classic ? CLASSIC_COMBO : this.awakened && !this.weapon ? FIRE_COMBO : COMBO;
    this.comboStep = (this.comboStep + 1) % combo.length;
    const name = combo[this.comboStep];
    this.vx = this.face * 0.6 * this.tempo;
    this.vz = 0;
    this.startAttack(PLAYER_MOVES[name], name);
    this.comboWindow = 0;
    playSe(name === 'shoryuken' ? 'special' : 'swing');
    const kick = name === 'shoryuken' || /Kick|High|Back/.test(name);
    playVoice(kick && !this.swinging ? 'kick' : 'attack');
  }

  private attacking(): void {
    const attack = this.attack!;
    const { move, name, t } = attack;
    const chainable = CHAINABLE.includes(name);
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

  private jumping(input: InputState): void {
    if (this.attack?.name === 'tatsumaki') {
      this.tatsumaki(this.attack);
      return;
    }
    if (this.awakened && input.dx) {
      this.vx += (input.dx * PLAYER.spdX * this.tempo - this.vx) * AWAKEN.airControl;
    }
    if (!this.buf.atk || this.airAttackUsed) return;
    this.buf.atk = 0;
    this.airAttackUsed = true;
    // state は jump のまま攻撃判定だけを持たせる
    const name = this.classic ? 'jumpKick' : 'tatsumaki';
    this.attack = { move: PLAYER_MOVES[name], name, t: 0, hit: new Set() };
    playSe('swing');
    playVoice('kick');
  }

  /** 風に乗って浮いたまま前へ進む */
  private tatsumaki(attack: Attack): void {
    const { move, t } = attack;
    this.repeatHits(attack);
    const end = move.startup + move.active;
    if (t < end) {
      this.vx = this.face * 2.6 * this.tempo;
      // 重力を打ち消し、ゆっくり下がる（低いときは少し持ち上げる）
      const lift = this.y < 12 ? 0.5 : -0.3;
      this.vy = GRAVITY + Math.max(lift, Math.min(this.vy - GRAVITY, 1.2));
      if (t % 9 === 0) playSe('swing');
    } else if (t === end) {
      this.vx *= 0.5;
      this.attack = null;
    }
  }

  /** 多段技: 決まった間隔で当たった相手の記録を消す */
  private repeatHits({ move, t, hit }: Attack): void {
    const since = t - move.startup;
    if (move.every && since > 0 && since < move.active && since % move.every === 0) hit.clear();
  }

  private awaken(world: World): void {
    if (this.held) this.release();
    this.attack = null;
    this.comboStep = -1;
    this.aura = 0;
    this.awakeT = AWAKEN.frames;
    this.vx = this.vz = 0;
    this.setState('awaken');
    world.startCutin('awaken');
    playSe('awaken');
    playVoice('awaken');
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
    if (!this.awakened) this.hp = Math.max(1, this.hp - Math.round(this.maxHp * PLAYER.spCostRatio));
    this.vx = this.vz = 0;
    if (this.classic || this.y > 0) {
      playSe('special');
      this.startAttack(this.special, 'special');
      world.shake(2, 6);
      playVoice('kick');
    } else {
      const ultimate = this.awakened;
      playSe('special_omni_rush');
      if (ultimate) this.awakeT = Math.max(1, this.awakeT - AWAKEN.ultCost);
      this.startAttack(ultimate ? PLAYER_MOVES.ultRush : PLAYER_MOVES.rush, ultimate ? 'ultRush' : 'rush');
      world.startCutin(ultimate ? 'ultimate' : 'rush');
      playVoice('rush');
    }
    this.state = 'sp';
  }

  /** 百裂拳の連打から締めの一撃へ */
  private rushing(world: World): void {
    const attack = this.attack!;
    const { move, name, t } = attack;
    const rush = name === 'rush' || name === 'ultRush';
    this.vx = this.vz = 0;
    this.repeatHits(attack);
    if (t < move.startup + move.active + move.recovery) {
      if (rush && t % 5 === 0) playSe('swing');
      if (!rush && t === move.startup) world.onSpecialFinish(this, name === 'ultFinish');
      return;
    }
    if (rush) {
      const next = name === 'rush' ? 'rushFinish' : 'ultFinish';
      const base = PLAYER_MOVES[next];
      this.startAttack({ ...base, mult: base.mult + this.finishBonus }, next);
      this.state = 'sp';
      playVoice('finish');
      return;
    }
    this.attack = null;
    this.comboStep = -1;
    this.setState('idle');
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
    this.awakeT = 0;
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
      case 'awaken':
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
