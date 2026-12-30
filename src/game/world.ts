// ステージ 1 回分の状態と、当たり判定・スコア・カメラの更新
import { playBgm, playSe, playVoice } from '../engine/audio/audio';
import type { InputState, Presses } from '../engine/input';
import {
  AURA,
  AWAKEN,
  CHAR_SIZE,
  COMBO,
  GRAB,
  GRAB_HITS,
  HARD,
  HIT_DEPTH,
  PLAYER,
  PROP_FRAME,
  VIEW_W,
  WEAPONS,
} from './config';
import { BOSSES, type BossId, type FoeId } from './data/enemies';
import type { AnyStage } from './data/stages';
import { StageDirector, SurvivalDirector } from './director';
import type { Foe } from './entities/enemy';
import type { Boss } from './entities/boss';
import { Effect, Item, Prop, Shockwave } from './entities/objects';
import { Player } from './entities/player';
import type { CodexRecord, Progress } from './progress';
import type { HitSpec, WorldBox } from './types';

export interface StageResult {
  stageId: AnyStage['id'];
  cleared: boolean;
  retired: boolean;
  score: number;
  frames: number;
  kills: number;
  maxCombo: number;
  hpRatio: number;
  livesLost: number;
  credits: number;
  hard: boolean;
  codex: Partial<Record<FoeId, CodexRecord>>;
  throws: number;
  waveIdx: number;
  survivalWave: number;
}

/** 演出側に渡す出来事。ゲームの進行には影響しない */
export type VisualEvent =
  | {
      type: 'hit';
      x: number;
      y: number;
      z: number;
      dir: number;
      heavy: boolean;
      target: 'foe' | 'player' | 'prop';
      dmg: number;
    }
  | { type: 'ko'; x: number; z: number; boss: boolean }
  | { type: 'awaken'; x: number; z: number }
  | { type: 'awakenEnd'; x: number; z: number }
  | { type: 'finish'; x: number; z: number; dir: number; ultimate: boolean };

/** 時間を止めて見せる演出 */
export interface Cutin {
  kind: 'rush' | 'ultimate' | 'awaken';
  t: number;
  life: number;
}
const CUTIN_FRAMES = { rush: 18, ultimate: 34, awaken: 24 };

const CLEAR_FRAMES = 150;
/** 体の高さのこの割合より下に当たったら、腹に被弾した絵にする */
const LOW_HIT = 0.6;

export interface WorldHooks {
  banner(text: string, sub: string, frames: number): void;
  onFinish(result: StageResult): void;
}

const overlaps = (a: WorldBox, b: WorldBox) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
/** 奥行きも含めて当たっているか */
const connects = (hit: WorldBox, hurt: WorldBox, depth = HIT_DEPTH) =>
  Math.abs(hurt.z - hit.z) <= depth && overlaps(hit, hurt);

export class World {
  readonly hard: boolean;
  /** 現行版の技と乱数の順番で動かす（scripts/verify-parity.mjs 用） */
  readonly classic: boolean;
  readonly player: Player;
  readonly director: StageDirector;
  fighters: (Player | Foe)[];
  props: Prop[];
  items: Item[] = [];
  effects: Effect[] = [];
  hazards: Shockwave[] = [];
  /** 直近の update で起きた出来事 */
  events: VisualEvent[] = [];
  boss: Boss | null = null;
  /** 最後に殴った敵（HUD 表示用） */
  target: Foe | null = null;
  targetT = 0;

  camX: number;
  shakeX = 0;
  shakeY = 0;
  private shakeAmp = 0;
  private shakeT = 0;
  hitstop = 0;
  cutin: Cutin | null = null;

  frames = 0;
  score = 0;
  combo = 0;
  maxCombo = 0;
  private comboT = 0;
  kills = 0;
  throws = 0;
  creditsEarned = 0;
  livesLost = 0;
  private codex: Partial<Record<FoeId, CodexRecord>> = {};
  private extraEvery: number;
  private nextExtra: number;
  private endT = -1;
  private endKind: 'clear' | 'over' | 'retire' | null = null;

  constructor(
    readonly stage: AnyStage,
    readonly progress: Progress,
    readonly hooks: WorldHooks,
    opts: { hard?: boolean; startWave?: number; classic?: boolean } = {},
  ) {
    this.hard = !!opts.hard;
    this.classic = !!opts.classic;
    const startWave = opts.startWave || 0;
    const startX = startWave > 0 ? stage.waves[startWave - 1].at! : 0;
    this.camX = startX;
    this.player = new Player(startX + 60, 140, progress, opts.classic);
    this.fighters = [this.player];
    this.props = stage.props.filter((p) => p.x > startX).map((p) => new Prop(p.type, p.x, p.z, p.drop));
    this.extraEvery = PLAYER.extraLifeEvery * (stage.survival ? 3 : 1);
    this.nextExtra = this.extraEvery;
    this.director = stage.survival ? new SurvivalDirector(this, stage) : new StageDirector(this, stage, startWave);
    hooks.banner(stage.name, stage.title, 100);
  }

  get cleared(): boolean {
    return this.endKind === 'clear';
  }

  /** クリアしてからのフレーム数。クリア前は -1 */
  get clearedFor(): number {
    return this.cleared ? CLEAR_FRAMES - this.endT : -1;
  }

  /** 倒されていない敵 */
  enemies(): Foe[] {
    return this.foes().filter((f) => !f.dead);
  }

  private foes(): Foe[] {
    return this.fighters.filter((f): f is Foe => f.kind === 'enemy');
  }

  addEnemy(foe: Foe, scale = 1): void {
    if (!this.classic) foe.size = CHAR_SIZE;
    const hp = scale * (this.hard ? HARD.hp : 1);
    const atk = (1 + (scale - 1) * 0.6) * (this.hard ? HARD.atk : 1);
    foe.maxHp = foe.hp = Math.round(foe.hp * hp);
    foe.power *= atk;
    this.codexOf(foe.type).seen = true;
    this.fighters.push(foe);
    if (foe.isBoss) {
      foe.scale = { hp, atk };
      this.boss = foe;
    }
  }

  private codexOf(id: FoeId): CodexRecord {
    return (this.codex[id] ??= { seen: false, kills: 0 });
  }

  update(input: InputState, presses: Presses): void {
    this.frames++;
    this.events = [];
    if (this.shakeT > 0) {
      this.shakeT--;
      this.shakeX = Math.round((Math.random() * 2 - 1) * this.shakeAmp);
      this.shakeY = Math.round((Math.random() * 2 - 1) * this.shakeAmp * 0.5);
    } else this.shakeX = this.shakeY = 0;
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }

    if (this.cutin) {
      if (++this.cutin.t >= this.cutin.life) this.cutin = null;
      return;
    }

    this.updateBounds();
    this.assignAttackers();
    for (const f of this.fighters) {
      if (f.kind === 'player') f.update(this, input, presses);
      else f.update(this);
    }
    for (const list of [this.props, this.items, this.effects, this.hazards]) for (const o of list) o.update(this);
    this.resolveCombat();
    this.resolveHazards();
    this.collectAutoItems();
    this.fighters = this.fighters.filter((f) => !f.remove || f === this.player);
    this.props = this.props.filter((o) => !o.remove);
    this.items = this.items.filter((o) => !o.remove);
    this.effects = this.effects.filter((o) => !o.remove);
    this.hazards = this.hazards.filter((o) => !o.remove);
    this.updateCamera();
    this.director.update();

    if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;
    if (this.targetT > 0) this.targetT--;
    if (this.player.gameOver && this.endT < 0) {
      this.endT = 110;
      this.endKind = 'over';
      playBgm('jingle_over', { then: 'bgm_title' });
      this.hooks.banner('GAME OVER', '', 110);
    }
    if (this.endT > 0 && --this.endT === 0) this.finish();
  }

  private updateBounds(): void {
    const { player, camX, director } = this;
    const locked = director.phase !== 'scroll';
    player.minX = camX + 14;
    player.maxX = locked ? camX + VIEW_W - 14 : Math.min(director.camLimit() + VIEW_W - 14, this.stage.length - 14);
    for (const foe of this.foes()) {
      foe.minX = camX - 70;
      foe.maxX = camX + VIEW_W + 70;
    }
  }

  private updateCamera(): void {
    if (this.director.phase !== 'scroll') return;
    const goal = this.player.x - 130;
    if (goal > this.camX) this.camX = Math.min(this.director.camLimit(), this.camX + Math.min(3.2, goal - this.camX));
  }

  /** 近い順に攻撃役を決める。ボス戦では 1 人、通常は 2 人まで */
  private assignAttackers(): void {
    const { player } = this;
    const distance = (f: Foe) => Math.abs(f.x - player.x) + Math.abs(f.z - player.z) * 2;
    const max = this.boss && !this.boss.dead ? 1 : 2;
    this.enemies()
      .filter((f) => !f.isBoss)
      .sort((a, b) => distance(a) - distance(b))
      .forEach((f, i) => {
        f.engaged = i < max || f.state === 'windup' || f.state === 'attack';
      });
  }

  private resolveCombat(): void {
    this.resolvePlayerAttack();
    const { player } = this;
    for (const foe of this.foes()) {
      const box = foe.hitBox();
      if (!box || !foe.attack || foe.attack.hit.has(player) || !player.canBeHit()) continue;
      if (!connects(box, player.hurtBox())) continue;
      foe.attack.hit.add(player);
      this.enemyHitsPlayer(foe, foe.attack.move, box);
    }
    for (const foe of this.foes()) if (foe.thrown && foe.state === 'air') this.resolveThrown(foe, foe.thrown.hit);
  }

  private resolvePlayerAttack(): void {
    const { player } = this;
    const box = player.hitBox();
    const { attack } = player;
    if (!box || !attack) return;
    for (const foe of this.foes()) {
      if (!foe.canBeHit() || attack.hit.has(foe) || !connects(box, foe.hurtBox(), attack.move.depth)) continue;
      attack.hit.add(foe);
      this.playerHitsEnemy(foe, attack.move, box);
    }
    for (const prop of this.props) {
      if (!prop.canBeHit() || attack.hit.has(prop) || !connects(box, prop.hurtBox(), attack.move.depth)) continue;
      attack.hit.add(prop);
      prop.hit(this);
      this.hitFx(box, prop, false, player.face);
      this.hitstop = Math.max(this.hitstop, 3);
      playSe(prop.broken ? 'break' : 'hit');
    }
  }

  /** 投げた敵が周りを巻き込む */
  private resolveThrown(thrown: Foe, alreadyHit: Set<unknown>): void {
    const { bigThrow } = this.player.skills;
    const spec: HitSpec = bigThrow ? { ...GRAB_HITS.thrown, mult: 1.6 } : GRAB_HITS.thrown;
    const range = bigThrow ? GRAB.splashPlus : GRAB.splash;
    for (const foe of this.foes()) {
      if (alreadyHit.has(foe) || !foe.canBeHit() || foe.y > 40) continue;
      if (Math.abs(foe.x - thrown.x) > range || Math.abs(foe.z - thrown.z) > HIT_DEPTH) continue;
      alreadyHit.add(foe);
      this.playerHitsEnemy(foe, spec, foe.hurtBox(), Math.sign(thrown.vx) || 1);
    }
  }

  private resolveHazards(): void {
    const { player } = this;
    for (const wave of this.hazards) {
      if (wave.hit || !player.canBeHit()) continue;
      const box = wave.box();
      if (!connects(box, player.hurtBox())) continue;
      wave.hit = true;
      this.enemyHitsPlayer({ x: wave.x - wave.dir * 4, power: wave.owner.power }, wave.move, box);
    }
  }

  kneeEnemy(player: Player, foe: Foe): void {
    const k = player.size;
    const box = { x0: foe.x - 10 * k, x1: foe.x + 6 * k, y0: 26 * k, y1: 42 * k, z: foe.z };
    this.playerHitsEnemy(foe, GRAB_HITS.knee, box, player.face);
    if (foe.hp > 0) {
      foe.vx = 0;
      foe.setState('grabbed');
    } else player.held = null;
  }

  throwEnemy(_player: Player, foe: Foe, dir: number): void {
    this.throws++;
    foe.thrown = { hit: new Set([foe]) };
    this.playerHitsEnemy(foe, GRAB_HITS.throw, foe.hurtBox(), dir);
  }

  startCutin(kind: Cutin['kind']): void {
    this.cutin = { kind, t: 0, life: CUTIN_FRAMES[kind] };
  }

  /** 覚醒の衝撃波で周りの敵を吹き飛ばす */
  awakenWave(player: Player): void {
    this.events.push({ type: 'awaken', x: player.x, z: player.z });
    this.shake(...AWAKEN.wave.shake);
    playSe('break');
    for (const foe of this.foes()) {
      if (foe.canBeHit() && Math.abs(foe.x - player.x) < AWAKEN.waveRange)
        this.playerHitsEnemy(foe, AWAKEN.wave, foe.hurtBox());
    }
  }

  onAwakenEnd(player: Player): void {
    this.events.push({ type: 'awakenEnd', x: player.x, z: player.z });
  }

  onSpecialFinish(player: Player, ultimate: boolean): void {
    this.events.push({ type: 'finish', x: player.x, z: player.z, dir: player.face, ultimate });
    if (ultimate) this.shake(8, 24);
    else this.shake(4, 12);
    playSe('hitHeavy');
  }

  private comboMult(): number {
    return this.combo >= 10 ? COMBO.mult10 : this.combo >= 5 ? COMBO.mult5 : 1;
  }

  private playerHitsEnemy(foe: Foe, move: HitSpec, box: WorldBox, dir = foe.x >= this.player.x ? 1 : -1): void {
    const { player } = this;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboT = COMBO.timeout;

    const weapon = player.attack ? player.weapon : null;
    const bonus = weapon ? WEAPONS[weapon.type].bonus : 0;
    const dmg = Math.max(
      1,
      Math.round(
        (player.power * (player.awakened ? AWAKEN.atk : 1) * move.mult + bonus - foe.def * 0.4) * this.comboMult(),
      ),
    );
    const result = foe.takeHit({ dmg, dir, kb: move.kb, launch: move.launch || 0, down: false });
    const heavy = !!move.finisher;
    const stop = move.stop ?? (heavy ? 6 : 3);
    this.hitstop = Math.max(this.hitstop, player.awakened ? Math.ceil(stop * AWAKEN.stop) : stop);
    player.gainAura(move.aura ?? AURA.hit);
    if (move.shake) this.shake(...move.shake);
    this.hitFx(box, foe, heavy, dir, dmg);
    playSe(heavy ? 'hitHeavy' : 'hit');
    this.addScore(dmg * 10);
    this.target = foe;
    this.targetT = 240;

    if (weapon && result !== 'guard' && --weapon.dur <= 0) {
      player.weapon = null;
      this.flashBanner('BROKEN!', 40);
    }
    if (foe.hp <= 0 && !foe.killCounted && foe.finalForm) this.countKill(foe);
  }

  private countKill(foe: Foe): void {
    foe.killCounted = true;
    this.kills++;
    this.codexOf(foe.type).kills++;
    this.creditsEarned += foe.credits;
    this.player.gainAura(AURA.kill);
    this.addScore(foe.score);
    this.events.push({ type: 'ko', x: foe.x, z: foe.z, boss: foe.isBoss });
    playSe('ko');
    if (foe.isBoss) {
      playVoice('ko');
      this.shake(4, 10);
    }
  }

  private enemyHitsPlayer(source: { x: number; power: number }, move: HitSpec, box: WorldBox): void {
    const { player } = this;
    const heavy = !!move.down;
    const dmg = Math.max(1, Math.round(source.power * move.mult));
    const dir = player.x >= source.x ? 1 : -1;
    player.takeHit({ dmg, dir, kb: move.kb, launch: 0, down: heavy });
    this.combo = 0;
    this.comboT = 0;
    this.hitstop = Math.max(this.hitstop, heavy ? 6 : 3);
    if (heavy) this.shake(2, 5);
    player.gainAura(AURA.hurt);
    this.hitFx(box, player, heavy, dir, dmg);
    playSe('hurt');
  }

  /** 攻撃とやられ判定が重なった中心に火花を出す */
  private hitFx(box: WorldBox, target: Player | Foe | Prop, heavy: boolean, dir: number, dmg = 0): void {
    const hurt = target.hurtBox();
    const x = (Math.max(box.x0, hurt.x0) + Math.min(box.x1, hurt.x1)) / 2;
    let y = (Math.max(box.y0, hurt.y0) + Math.min(box.y1, hurt.y1)) / 2;
    if (target.kind === 'prop') y = Math.min(y, 26);
    else target.hurtLow = y - target.y < target.hurtH * LOW_HIT;
    const kind = target.kind === 'enemy' ? 'foe' : target.kind;
    this.events.push({ type: 'hit', x, y, z: target.z, dir, heavy, target: kind, dmg });
    this.effects.push(
      heavy
        ? new Effect(PROP_FRAME.blast, x, target.z + 0.5, y - 17, 12)
        : new Effect(PROP_FRAME.flash, x, target.z + 0.5, y - 15, 7),
    );
  }

  dust(x: number, z: number): void {
    this.effects.push(new Effect(PROP_FRAME.dust, x, z + 0.4, 0, 14));
  }

  shake(amp: number, frames: number): void {
    this.shakeAmp = Math.max(this.shakeT > 0 ? this.shakeAmp : 0, amp);
    this.shakeT = Math.max(this.shakeT, frames);
  }

  addScore(points: number): void {
    this.score += points;
    while (this.score >= this.nextExtra) {
      this.nextExtra += this.extraEvery;
      this.player.lives++;
      this.flashBanner('1UP!', 60);
      playSe('pickup');
    }
  }

  flashBanner(text: string, frames: number): void {
    this.hooks.banner(text, '', frames);
  }

  onPropBroken(prop: Prop): void {
    this.dust(prop.x, prop.z);
    this.addScore(300);
    this.items.push(new Item(prop.drop, prop.x, prop.z + 1));
  }

  /** 足元の武器を拾う（現行版の技では食べ物も）。拾ったら true */
  tryPickup(player: Player): boolean {
    let found: Item | null = null;
    let nearest = Infinity;
    for (const item of this.items) {
      if (item.def.auto || item.y > 2 || (item.def.heal && !this.classic)) continue;
      const dx = Math.abs(item.x - player.x);
      const dz = Math.abs(item.z - player.z);
      if (dx < 18 && dz < 10 && dx + dz < nearest) {
        found = item;
        nearest = dx + dz;
      }
    }
    if (!found) return false;
    const { heal, weapon } = found.def;
    if (heal) this.healPlayer(heal);
    if (weapon) {
      if (player.weapon) this.items.push(new Item(player.weapon.type, player.x - player.face * 10, player.z));
      player.weapon = { type: weapon, dur: WEAPONS[weapon].dur };
      this.flashBanner(WEAPONS[weapon].name, 40);
    }
    found.remove = true;
    this.addScore(100);
    playSe('pickup');
    return true;
  }

  private healPlayer(ratio: number): void {
    const { player } = this;
    player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * ratio));
    this.flashBanner(`HP +${Math.round(ratio * 100)}%`, 40);
  }

  /** 触れるだけで取れる物。食べ物は、HP が減っているときだけ取る（満タンなら残しておける） */
  private collectAutoItems(): void {
    const { player } = this;
    if (player.dead) return;
    if (!this.classic) this.collectFood();
    for (const item of this.items) {
      if (!item.def.auto || item.remove || player.y >= 20) continue;
      if (Math.abs(item.x - player.x) >= 14 || Math.abs(item.z - player.z) >= 9) continue;
      item.remove = true;
      this.creditsEarned += item.def.credits || 0;
      this.addScore(item.def.score || 0);
      playSe('pickup');
    }
  }

  private collectFood(): void {
    const { player } = this;
    for (const item of this.items) {
      const { heal } = item.def;
      // 出てきた物が見えるよう、地面に落ちるまでは取らない
      if (!heal || item.remove || item.y > 0 || player.y >= 20) continue;
      if (player.hp <= 0 || player.hp >= player.maxHp) return;
      if (Math.abs(item.x - player.x) >= 18 || Math.abs(item.z - player.z) >= 10) continue;
      item.remove = true;
      this.healPlayer(heal);
      player.eat(item.type === 'ramen' ? 'ramen' : 'nikuman');
      this.addScore(100);
      playSe('pickup');
    }
  }

  onBossIntro(id: BossId): void {
    playBgm('bgm_boss');
    this.hooks.banner('WARNING', BOSSES[id].jp, 120);
  }

  onStageClear(): void {
    this.endT = CLEAR_FRAMES;
    this.endKind = 'clear';
    this.hooks.banner('STAGE CLEAR!', '', CLEAR_FRAMES);
    playBgm('jingle_clear', { then: 'bgm_title' });
  }

  retire(): void {
    this.endKind = 'retire';
    this.finish();
  }

  private finish(): void {
    this.hooks.onFinish({
      stageId: this.stage.id,
      cleared: this.endKind === 'clear',
      retired: this.endKind === 'retire',
      score: this.score,
      frames: this.frames,
      kills: this.kills,
      maxCombo: this.maxCombo,
      hpRatio: this.player.hp / this.player.maxHp,
      livesLost: this.livesLost,
      credits: Math.round(this.creditsEarned * (this.hard ? HARD.credits : 1)),
      hard: this.hard,
      codex: this.codex,
      throws: this.throws,
      waveIdx: this.director.waveIdx,
      survivalWave: this.director.survivalWave,
    });
  }
}
